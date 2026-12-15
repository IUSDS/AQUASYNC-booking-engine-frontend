import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useToast } from '../../../../hooks/useToast'
import { RESOURCE_KINDS, peakInUse, plural, requirementLabel, resourceUsers } from '../../../../domain/resources'
import { resourceRows } from '../../../../domain/crewViews'
import { formatCalendarDate } from '../../../../domain/time'
import { deleteResource, endOutOfService, resourceUsage, resourceUses, setResourceStatus } from '../../../../api/resources'
import { Select } from '../../../../ui/Field'
import { choosable } from '../../../../domain/fleetSetup'
import { listJoin } from '../../../../lib/text'
import { CONNECTED, canStore, loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { OutOfServiceDialog, ResourceDialog } from './ResourceDialogs'
import { cx } from '../../../../lib/cx'
import { BookingLink } from '../../../../components/BookingLink'

/**
 * Resources (PRD §11.3 Screen 26): what the company owns that isn't a boat
 * or a person, how much of it every trip takes, and — first, because it
 * needs a person — any window where more is booked than can be used ("8
 * paddleboards owned, 3 at the repair shop, 6 booked this morning").
 *
 * Connected, the bookings that draw on a resource are the booking service's,
 * which the console doesn't hold yet — so it asks it what each is committed
 * to over the next seven days. Units out of service aren't kept there.
 *
 * With more than one region, a Region filter shows what serves yachts there:
 * resources kept for it (home or any other region), and the whole company's.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, perms: import('../permissions').CrewPermissions }} props
 */
export function ResourcesView({ state, perms }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {{ kind: 'edit', id: string | null } | { kind: 'out' | 'retire' | 'delete', id: string } | null} */ (null))
  const [regionFilter, setRegionFilter] = useState('')
  const regions = choosable(state.regions)
  /** @param {{ regionId: string | null, otherRegionIds?: string[] }} r */
  const servesRegion = (r) => !regionFilter || !r.regionId || r.regionId === regionFilter || (r.otherRegionIds ?? []).includes(regionFilter)
  const rows = resourceRows(state).filter((row) => servesRegion(row.resource))
  const active = rows.filter((r) => r.resource.status === 'active')
  const retired = rows.filter((r) => r.resource.status !== 'active')
  const clashes = rows.flatMap((r) => r.contentions)
  const done = (/** @type {string} */ m) => {
    setDialog(null)
    toast(m)
  }
  const target = dialog && dialog.kind !== 'edit' ? state.resources.find((r) => r.id === dialog.id) : null
  const details = canStore('resourceDetails')
  const usage = useApiUsage(active.map((r) => r.resource.id), state.workspace.now)
  const regionName = (/** @type {string | null} */ id) => (id ? (state.regions.find((g) => g.id === id)?.name ?? 'One region') : 'Every region')
  /** "Miami + Sarasota · only Wanderlust and Serenity" @param {{ regionId: string | null, otherRegionIds?: string[], yachtIds?: string[] }} r */
  const reach = (r) => {
    const where = [regionName(r.regionId), ...(r.otherRegionIds ?? []).map((id) => state.regions.find((g) => g.id === id)?.name ?? 'another region')].join(' + ')
    const which = (r.yachtIds ?? []).map((id) => state.yachts.find((y) => y.id === id)?.name ?? 'a yacht no longer listed')
    return which.length ? `${where} · only ${listJoin(which)}` : where
  }

  const load = loadState(state, 'resources')
  if (load !== 'ready') return <ModuleLoad state={load} error={state.sync.resources?.error} label="Resources" />

  return (
    <>
      {clashes.length > 0 &&
        clashes.map((c) => (
          <Notice
            key={`${c.resource.id}-${c.date}`}
            tone="critical"
            className="mb-3"
            title={`${c.resource.name}: ${c.held} booked, ${c.usable} usable — ${c.when}`}
          >
            {c.resource.quantity} owned{c.resource.quantity - c.usable > 0 ? `, ${c.resource.quantity - c.usable} out of service` : ''}. Held by{' '}
            {c.bookingIds.map((id, i) => (
              <span key={id}>
                {i > 0 && ', '}
                <BookingLink bookingId={id} tab="crew" className="font-semibold underline-offset-2 hover:underline">
                  {id}
                </BookingLink>
              </span>
            ))}
            . Bring units back into service, hire more, or move a trip — nothing is taken away from a booking on its own.
          </Notice>
        ))}

      <Panel className={cx(clashes.length > 0 && 'mt-5')}>
        <PanelHead
          title="Inventory"
          sub="Shared across the fleet. A trip holds what it needs for its length plus the resource’s turnaround."
          action={
            <span className="flex shrink-0 items-center gap-2 max-[600px]:flex-col max-[600px]:items-end">
              {regions.length > 1 && (
                <Select aria-label="Region" value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className="h-9 w-[180px] py-0 text-[13px]">
                  <option value="">Every region</option>
                  {regions.map((g) => (
                    <option key={g.id} value={g.id}>
                      Serving {g.name}
                    </option>
                  ))}
                </Select>
              )}
              {perms.inventory && (
                <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'edit', id: null })}>
                  <Icon name="plus" size={15} />
                  Add resource
                </Button>
              )}
            </span>
          }
        />
        {active.length ? (
          <Table label="Resources">
            <thead>
              <tr>
                <Th>Resource</Th>
                <Th align="right">Owned</Th>
                {CONNECTED ? (
                  <Th>Next 7 days</Th>
                ) : (
                  <>
                    <Th>Today</Th>
                    <Th>Busiest, next 14 days</Th>
                  </>
                )}
                <Th>Used by</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {active.map(({ resource: r, outToday, usableToday, heldToday, peak, contentions: cs }) => {
                const users = resourceUsers(state, r.id)
                return (
                  <tr key={r.id} className="align-top hover:bg-row-hover/70">
                    <Td className="min-w-[200px]">
                      <span className="font-medium">{r.name}</span>
                      <CellSub>
                        {RESOURCE_KINDS[/** @type {keyof typeof RESOURCE_KINDS} */ (r.kind)]}
                        {r.bufferMinutes ? ` · ${r.bufferMinutes} min turnaround` : ''}
                        {` · ${reach(r)}`}
                      </CellSub>
                      {r.note && <CellSub>{r.note}</CellSub>}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {r.quantity}
                      {outToday > 0 && <CellSub>{outToday} out today</CellSub>}
                    </Td>
                    {CONNECTED ? (
                      <Td className="whitespace-nowrap tabular-nums">
                        <UsageCell usage={usage[r.id]} owned={r.quantity} />
                      </Td>
                    ) : (
                      <>
                        <Td className="whitespace-nowrap tabular-nums">
                          <span className={cx(heldToday > usableToday && 'font-semibold text-status-critical-fg')}>
                            {heldToday} of {usableToday}
                          </span>
                          <CellSub>{heldToday > usableToday ? 'Over-booked' : `${usableToday - heldToday} free at the busiest time`}</CellSub>
                        </Td>
                        <Td className="whitespace-nowrap tabular-nums">
                          {peak.held ? (
                            <>
                              <span className={cx(peak.held > peak.usable && 'font-semibold text-status-critical-fg')}>
                                {peak.held} of {peak.usable}
                              </span>
                              <CellSub>{formatCalendarDate(peak.date, 'weekday')}</CellSub>
                            </>
                          ) : (
                            <span className="text-muted">Nothing booked</span>
                          )}
                        </Td>
                      </>
                    )}
                    <Td className="min-w-[200px]">
                      {users.experiences.map((x) => {
                        const req = (x.resourceRequirements ?? []).find((q) => q.resourceId === r.id)
                        return (
                          <span key={x.id} className="block">
                            <Link to={`/experiences/${x.id}/operational`} className="hover:text-accent hover:underline">
                              {x.name}
                            </Link>
                            {req && <span className="text-xs text-muted"> · {requirementLabel(req, r)}</span>}
                          </span>
                        )
                      })}
                      {users.addons.map((a) => (
                        <span key={a.id} className="block">
                          {a.name}
                          <span className="text-xs text-muted"> · add-on, {a.unitsPer ?? 1} {plural(r, a.unitsPer ?? 1)} each</span>
                        </span>
                      ))}
                      {users.offerings.length > 0 && <span className="block text-xs text-muted">{users.offerings.length} offering{users.offerings.length === 1 ? '' : 's'} with their own list</span>}
                      {!users.experiences.length && !users.addons.length && !users.offerings.length && <span className="text-muted">Nothing yet</span>}
                      {cs.length > 0 && <StatusBadge status="Over-booked" className="mt-1" />}
                    </Td>
                    <Td align="right" className="whitespace-nowrap">
                      <span className="inline-flex flex-wrap justify-end gap-1.5">
                        {perms.outOfService && details && (
                          <Button size="small" onClick={() => setDialog({ kind: 'out', id: r.id })}>
                            Out of service
                          </Button>
                        )}
                        {perms.inventory && (
                          <>
                            <Button size="small" onClick={() => setDialog({ kind: 'edit', id: r.id })}>
                              Edit
                            </Button>
                            <Button size="small" onClick={() => setDialog({ kind: 'retire', id: r.id })}>
                              Retire
                            </Button>
                            {!resourceUses(state, r.id).length && (
                              <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'delete', id: r.id })}>
                                Delete
                              </Button>
                            )}
                          </>
                        )}
                      </span>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="grid" title={regionFilter ? 'Nothing serves this region' : 'Nothing in the inventory'}>
            {regionFilter
              ? 'No resource is kept for it, and none is shared by the whole company. Edit a resource to add this region to it.'
              : 'Add the tenders, water toys, slips and gear your trips share — then say which tour types need them.'}
          </EmptyState>
        )}
      </Panel>

      {active.length > 0 && !CONNECTED && (
        <Panel>
          <PanelHead title="Next two weeks" sub="Most held at once each day, out of what’s usable that day." />
          <div className="overflow-x-auto px-[25px] pb-6 max-[600px]:px-4">
            <table className="w-full min-w-[860px] table-fixed border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="w-[170px] text-left font-medium text-muted">Resource</th>
                  {active[0].days.map((d) => (
                    <th key={d.date} className="text-center font-medium text-muted">
                      <span className="block">{formatCalendarDate(d.date, 'dow')}</span>
                      <span className="block tabular-nums">{d.date.slice(8)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {active.map(({ resource: r, days }) => (
                  <tr key={r.id}>
                    <th scope="row" className="truncate text-left font-medium">
                      {r.name}
                    </th>
                    {days.map((d) => (
                      <td
                        key={d.date}
                        title={d.bookings.length ? `${d.bookings.join(', ')} · ${d.held} of ${d.usable}` : `${d.usable} usable`}
                        className={cx(
                          'h-10 rounded-md text-center tabular-nums',
                          d.held > d.usable ? 'bg-status-critical-bg font-semibold text-status-critical-fg' : d.held ? 'bg-accent-wash text-accent' : d.usable < r.quantity ? 'bg-[#fdf1d6] text-[#7a5410]' : 'bg-[#f7f9fc] text-muted',
                        )}
                      >
                        {d.held ? `${d.held}/${d.usable}` : d.usable < r.quantity ? `${d.usable}` : ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted">Blue: in use · amber: fewer usable than owned · red: more booked than usable.</p>
          </div>
        </Panel>
      )}

      {details && active.some(({ resource: r }) => r.outOfService.some((o) => o.to >= state.workspace.today)) && (
        <Panel>
          <PanelHead title="Out of service" sub="Units away for repair, hire or replacement. They come back on their own after the last day." />
          <ul className="divide-y divide-line-soft/70">
            {active.flatMap(({ resource: r }) =>
              r.outOfService
                .filter((o) => o.to >= state.workspace.today)
                .map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-[25px] py-3.5 text-[13px] max-[600px]:px-4">
                    <span>
                      <span className="font-medium">
                        {o.count} {plural(r, o.count)}
                      </span>{' '}
                      · {formatCalendarDate(o.from, 'medium')} – {formatCalendarDate(o.to, 'medium')}
                      <span className="block text-xs text-muted">{o.reason}</span>
                    </span>
                    {perms.outOfService && (
                      <Button
                        size="small"
                        onClick={() => {
                          const res = endOutOfService(r.id, o.id)
                          toast(res.ok ? `${o.count} ${plural(r, o.count)} back in service` : res.error)
                        }}
                      >
                        Back in service
                      </Button>
                    )}
                  </li>
                )),
            )}
          </ul>
        </Panel>
      )}

      {retired.length > 0 && (
        <Panel>
          <PanelHead title="Retired" />
          <ul className="divide-y divide-line-soft/70">
            {retired.map(({ resource: r }) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-[25px] py-3.5 text-[13px] max-[600px]:px-4">
                <span>
                  <span className="font-medium">{r.name}</span>
                  {r.note && <span className="block text-xs text-muted">{r.note}</span>}
                </span>
                {perms.inventory && (
                  <span className="inline-flex gap-1.5">
                    <Button
                      size="small"
                      onClick={async () => {
                        const res = await setResourceStatus(r.id, { status: 'active', reason: '' })
                        toast(res.ok ? `${r.name} is back in the inventory` : res.error)
                      }}
                    >
                      Bring back
                    </Button>
                    {!resourceUses(state, r.id).length && (
                      <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'delete', id: r.id })}>
                        Delete
                      </Button>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {dialog?.kind === 'edit' && <ResourceDialog state={state} resource={dialog.id ? (state.resources.find((r) => r.id === dialog.id) ?? null) : null} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'out' && target && <OutOfServiceDialog state={state} resource={target} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'delete' && target && (
        <ReasonDialog
          title={`Delete ${target.name}?`}
          notice={`For a resource added by mistake: nothing requires it and no trip was given it, so it can go for good${(target.otherRegionIds?.length || target.yachtIds?.length) ? ', with its regions and yachts' : ''}. It can’t be undone — to keep its history, retire it instead.`}
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete resource"
          confirmVariant="destructive"
          onConfirm={() => deleteResource(target.id)}
          onClose={() => setDialog(null)}
          onDone={() => done(`${target.name} deleted`)}
        />
      )}
      {dialog?.kind === 'retire' && target && (
        <ReasonDialog
          title={`Retire ${target.name}?`}
          notice="It leaves the inventory. Trips that hold it keep their allocation; tour types and add-ons that need it must stop first."
          tone="warning"
          label="Why?"
          confirmLabel="Retire"
          askReason={details}
          onConfirm={(reason) => setResourceStatus(target.id, { status: 'retired', reason })}
          onClose={() => setDialog(null)}
          onDone={(result) => done(`${target.name} retired${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`)}
        />
      )}
    </>
  )
}

/**
 * Connected, what the booking service says each resource is committed to
 * over the next seven days. Asked once per set of resources.
 *
 * @param {string[]} ids
 * @param {string} now
 */
function useApiUsage(ids, now) {
  const [usage, setUsage] = useState(/** @type {Record<string, Awaited<ReturnType<typeof resourceUsage>>>} */ ({}))
  const key = ids.join(',')
  useEffect(() => {
    if (!CONNECTED || !key) return
    let current = true
    const to = new Date(Date.parse(now) + 7 * 86400000).toISOString()
    Promise.all(key.split(',').map(async (id) => /** @type {const} */ ([id, await resourceUsage(id, now, to)]))).then((entries) => {
      if (current) setUsage(Object.fromEntries(entries))
    })
    return () => {
      current = false
    }
  }, [key, now])
  return usage
}

/** @param {{ usage: Awaited<ReturnType<typeof resourceUsage>> | undefined, owned: number }} props */
function UsageCell({ usage, owned }) {
  if (!usage) return <span className="text-muted">Asking…</span>
  if (!usage.ok) return <span className="text-muted">Couldn’t load</span>
  if (!usage.departures.length) return <span className="text-muted">Nothing booked</span>
  const peak = peakInUse(usage.departures)
  return (
    <>
      <span className={cx(peak > owned && 'font-semibold text-status-critical-fg')}>
        Up to {peak} of {owned} at once
      </span>
      <CellSub>
        {usage.departures.length} departure{usage.departures.length === 1 ? '' : 's'}
      </CellSub>
    </>
  )
}
