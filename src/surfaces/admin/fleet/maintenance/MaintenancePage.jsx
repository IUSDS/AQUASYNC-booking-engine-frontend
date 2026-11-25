import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel } from '../../../../ui/Panel'
import { Tabs } from '../../../../ui/Tabs'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { StatStrip } from '../../../../ui/StatStrip'
import { EmptyState } from '../../../../ui/EmptyState'
import { Field, Select } from '../../../../ui/Field'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { allYachts, isLive } from '../../../../domain/bookings'
import { blackoutView, lastService, serviceDue, windowView } from '../../../../domain/fleet'
import { MAINTENANCE_KINDS, blockOn, isOpenWindow, windowDays, windowLabel, windowState } from '../../../../domain/yachts'
import { formatMoney } from '../../../../domain/money'
import { formatCalendarDate } from '../../../../domain/time'
import { canDeleteWindow, cancelMaintenance, deleteMaintenance, deleteServiceEntry, liftBlackout } from '../../../../api/fleet'
import { canStore, loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { fleetPermissions } from '../permissions'
import { FleetTabs } from '../FleetTabs'
import { MaintenanceDialog } from './MaintenanceDialog'
import { ServiceDialog } from './ServiceDialog'
import { BlackoutDialog } from './BlackoutDialog'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { liveParams } from '../../../../lib/url'

const VIEWS = [
  { path: '', label: 'Maintenance windows' },
  { path: 'blackouts', label: 'Blackouts' },
  { path: 'log', label: 'Service log' },
]

/**
 * @typedef {{ kind: 'maintenance'|'editWindow'|'signoff'|'cancelWindow'|'deleteWindow'|'blackout'|'editBlackout'|'lift'|'log'|'deleteLog', record?: any } | null} DialogState
 */

/**
 * Maintenance & blackouts (PRD §11.3 Screen 5, §13.5).
 *
 * The screen's first job is a promise, made where it can be seen: blocking a
 * hull or a date never cancels anyone — it turns each overlapping booking into
 * a task. Windows, blackouts and the service log are three views of the same
 * question — when can't this hull sail, and why.
 */
export function MaintenancePage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const perms = fleetPermissions(state.session.role)
  const today = state.workspace.today
  const yachtFilter = params.get('yacht') ?? ''

  // "Schedule maintenance" on a yacht's profile lands here with the dialog open.
  const [dialog, setDialog] = useState(() => {
    const intent = params.get('new')
    return /** @type {DialogState} */ (intent === 'maintenance' || intent === 'blackout' || intent === 'log' ? { kind: intent } : null)
  })
  useEffect(() => {
    if (!params.get('new')) return
    setParams(
      () => {
        const next = liveParams()
        next.delete('new')
        return next
      },
      { replace: true },
    )
  }, [params, setParams])

  const yachts = allYachts(state)
  const windows = useMemo(
    () =>
      state.maintenance
        .filter((m) => !yachtFilter || m.yachtId === yachtFilter)
        .map((m) => windowView(state, m)),
    [state, yachtFilter],
  )
  const blackouts = useMemo(
    () =>
      state.blackouts
        .filter((b) => !yachtFilter || b.yachtIds.includes(yachtFilter))
        .map((b) => blackoutView(state, b))
        .sort((a, b) => a.blackout.from.localeCompare(b.blackout.from)),
    [state, yachtFilter],
  )
  const log = state.serviceLog
    .filter((e) => !yachtFilter || e.yachtId === yachtFilter)
    .sort((a, b) => b.date.localeCompare(a.date))

  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/fleet/maintenance" replace />

  const open = windows.filter((w) => w.window.status === 'scheduled').sort((a, b) => a.window.from.localeCompare(b.window.from))
  const closed = windows.filter((w) => w.window.status !== 'scheduled').sort((a, b) => b.window.from.localeCompare(a.window.from))
  const blockedToday = yachts.filter((y) => y.status !== 'retired' && (blockOn(state, y.id, today) || ['maintenance', 'offline', 'seasonal_layup'].includes(y.status)))
  const awaiting = state.bookings.filter((b) => b.flag && isLive(b))
  const due = serviceDue(state)
  const openCount = state.maintenance.filter((m) => isOpenWindow(m, today)).length

  const loads = /** @type {const} */ ([['maintenance', 'Maintenance & blackouts'], ['yachts', 'Yachts']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')
  const close = () => setDialog(null)
  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }
  const setYacht = (/** @type {string} */ id) => {
    setParams(
      () => {
        const next = liveParams()
        if (id) next.set('yacht', id)
        else next.delete('yacht')
        return next
      },
      { replace: true },
    )
  }
  const suffix = yachtFilter ? `?yacht=${yachtFilter}` : ''

  return (
    <>
      <PageHeader
        eyebrow="Fleet & team"
        title="Maintenance & blackouts"
        sub="When each hull can’t sail, and why. Block dates for work or closures — the bookings they touch become tasks for a person."
        actions={
          perms.maintain && (
            <>
              <Button onClick={() => setDialog({ kind: 'log' })}>
                <Icon name="book" size={16} />
                Log service
              </Button>
              <Button onClick={() => setDialog({ kind: 'blackout' })}>
                <Icon name="calendar" size={16} />
                Add blackout
              </Button>
              <Button variant="primary" onClick={() => setDialog({ kind: 'maintenance' })}>
                <Icon name="plus" size={16} />
                Schedule maintenance
              </Button>
            </>
          )
        }
      />

      <FleetTabs openWindows={openCount} className="mb-6" />

      {waiting ? (
        <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />
      ) : (
        <>
          <StatStrip
            items={[
              { label: 'Out of service today', value: blockedToday.length, hint: blockedToday.map((y) => y.name).join(', ') || 'Every hull can sail' },
              { label: 'Scheduled windows', value: open.length, hint: open[0] ? `Next: ${open[0].yacht?.name}, ${windowLabel(open[0].window)}` : 'Nothing booked in' },
              {
                label: 'Awaiting re-accommodation',
                value: awaiting.length,
                hint: awaiting.length ? 'Bookings flagged by a window, blackout or status' : 'No open tasks',
                tone: awaiting.length ? 'alert' : 'default',
              },
              { label: 'Service due in 30 days', value: due.length, hint: due.map((d) => d.yacht.name).join(', ') || 'Nothing due' },
            ]}
          />

          <Notice title="Nothing here cancels a booking" className="mb-6">
            A window or blackout stops new bookings on its days. Every existing booking it overlaps becomes a re-accommodation task — staff rebook it or cancel with the operator refund, and the reason stays on the record.
            {awaiting.length > 0 && (
              <>
                {' '}
                <Link to="/bookings?flagged=1" className="font-semibold underline">
                  Review {awaiting.length} flagged booking{awaiting.length === 1 ? '' : 's'}
                </Link>
              </>
            )}
          </Notice>

          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <Tabs
              label="Maintenance views"
              items={VIEWS.map((v) => ({
                key: v.path || 'windows',
                label: v.label,
                to: `/fleet/maintenance${v.path ? `/${v.path}` : ''}${suffix}`,
                end: true,
                count: v.path === '' ? open.length : v.path === 'blackouts' ? blackouts.filter((b) => b.blackout.status === 'active' && b.blackout.to >= today).length : undefined,
              }))}
            />
            <Field label="Yacht" className="w-[220px] max-[600px]:w-full">
              <Select value={yachtFilter} onChange={(e) => setYacht(e.target.value)}>
                <option value="">All yachts</option>
                {yachts.map((y) => (
                  <option key={y.id} value={y.id}>{y.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          {view === '' && (
            <>
              <Panel>
                <WindowsTable
                  rows={open}
                  today={today}
                  canAct={perms.maintain}
                  canDelete={(w) => canDeleteWindow(state, w)}
                  onAct={(kind, record) => setDialog({ kind, record })}
                  empty={
                    <EmptyState
                      icon="wrench"
                      title="No maintenance scheduled"
                      action={perms.maintain ? <Button onClick={() => setDialog({ kind: 'maintenance' })}>Schedule maintenance</Button> : undefined}
                    >
                      Block a hull for a service, a haul-out or a survey. The bookings it would touch are listed before you save.
                    </EmptyState>
                  }
                />
              </Panel>
              {closed.length > 0 && (
                <Panel>
                  <h2 className="px-[25px] pt-5 pb-1 text-[13px] font-semibold text-ink-soft max-[600px]:px-4">History</h2>
                  <WindowsTable rows={closed} today={today} canAct={false} onAct={() => {}} />
                </Panel>
              )}
            </>
          )}

          {view === 'blackouts' && (
            <Panel>
              {blackouts.length ? (
                <Table label="Blackouts">
                  <thead>
                    <tr>
                      <Th>Closure</Th>
                      <Th>Dates</Th>
                      <Th>Yachts</Th>
                      <Th>Status</Th>
                      <Th>Bookings</Th>
                      {perms.maintain && <Th align="right"><span className="sr-only">Actions</span></Th>}
                    </tr>
                  </thead>
                  <tbody>
                    {blackouts.map(({ blackout: b, yachts: ys, affected, awaiting: waiting }) => {
                      const status = b.status === 'lifted' ? 'Lifted' : today < b.from ? 'Upcoming' : today <= b.to ? 'In effect' : 'Completed'
                      const whole = ys.length === yachts.filter((y) => y.status !== 'draft' && y.status !== 'retired').length
                      return (
                        <tr key={b.id} className="hover:bg-row-hover/70">
                          <Td>
                            <span className="font-medium">{b.name}</span>
                            {b.reason !== b.name && <CellSub>{b.status === 'lifted' ? `Lifted: ${b.liftedReason}` : b.reason || '—'}</CellSub>}
                          </Td>
                          <Td className="whitespace-nowrap">
                            {windowLabel(b)}
                            <CellSub>{windowDays(b)} day{windowDays(b) === 1 ? '' : 's'} · all day</CellSub>
                          </Td>
                          <Td>{/** @type {any} */ (b).fleetWide ? 'Every yacht' : whole && canStore('blackoutDetails') ? 'Whole fleet' : ys.map((y) => y?.name).join(', ')}</Td>
                          <Td><StatusBadge status={status} /></Td>
                          <Td><AffectedCell count={affected.length} awaiting={waiting} /></Td>
                          {perms.maintain && (
                            <Td align="right" className="whitespace-nowrap">
                              {b.status === 'active' && b.to >= today && (
                                <span className="inline-flex gap-1.5">
                                  <Button size="small" onClick={() => setDialog({ kind: 'editBlackout', record: b })}>Edit</Button>
                                  <Button size="small" onClick={() => setDialog({ kind: 'lift', record: b })}>Lift</Button>
                                </span>
                              )}
                            </Td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </Table>
              ) : (
                <EmptyState
                  icon="calendar"
                  title="No blackouts"
                  action={perms.maintain ? <Button onClick={() => setDialog({ kind: 'blackout' })}>Add blackout</Button> : undefined}
                >
                  Close dates that aren’t about a hull — holidays, harbour closures, private events.
                </EmptyState>
              )}
            </Panel>
          )}

          {view === 'log' && (
            <>
              {due.length > 0 && (
                <div className="mb-5 grid gap-2.5">
                  {due.map((d) => (
                    <Notice
                      key={d.yacht.id}
                      tone={d.dueInDays !== null && d.dueInDays <= 0 ? 'critical' : 'warning'}
                      title={`${d.yacht.name} ${d.dueInDays !== null && d.dueInDays < 0 ? 'is overdue for service' : d.dueInDays === 0 ? 'is due for service today' : `is due for service in ${d.dueInDays} days`}`}
                    >
                      Set by the last entry: “{d.last?.work}”.
                      {state.maintenance.some((m) => m.yachtId === d.yacht.id && isOpenWindow(m, today))
                        ? ' A window is already scheduled.'
                        : ' No window scheduled yet.'}
                    </Notice>
                  ))}
                </div>
              )}
              <Panel>
                {log.length ? (
                  <Table label="Service log">
                    <thead>
                      <tr>
                        <Th>Date</Th>
                        <Th>Yacht</Th>
                        <Th>Work</Th>
                        <Th align="right">Cost</Th>
                        <Th align="right">Engine hours</Th>
                        <Th>Next due</Th>
                        {perms.maintain && <Th align="right"><span className="sr-only">Actions</span></Th>}
                      </tr>
                    </thead>
                    <tbody>
                      {log.map((e) => {
                        const y = yachts.find((x) => x.id === e.yachtId)
                        const latest = lastService(state, e.yachtId).last?.id === e.id
                        return (
                          <tr key={e.id} className="hover:bg-row-hover/70">
                            <Td className="whitespace-nowrap">{formatCalendarDate(e.date, 'medium')}</Td>
                            <Td>
                              <Link to={`/fleet/${e.yachtId}`} className="font-medium hover:text-accent hover:underline">{y?.name}</Link>
                            </Td>
                            <Td className="min-w-[260px]">
                              {e.work}
                              <CellSub>
                                {[e.vendor, e.windowId ? 'From a maintenance window' : 'Logged directly', `by ${e.recordedBy}`].filter(Boolean).join(' · ')}
                              </CellSub>
                            </Td>
                            <Td align="right" className="tabular-nums">{e.cost ? formatMoney(e.cost, { cents: true }) : '—'}</Td>
                            <Td align="right" className="tabular-nums">{e.engineHours?.toLocaleString('en-US') ?? '—'}</Td>
                            <Td className="whitespace-nowrap">
                              {e.nextServiceDue ? formatCalendarDate(e.nextServiceDue, 'medium') : '—'}
                              {latest && e.nextServiceDue && <CellSub>Current</CellSub>}
                            </Td>
                            {perms.maintain && (
                              <Td align="right">
                                <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'deleteLog', record: e })} aria-label={`Delete the ${formatCalendarDate(e.date, 'medium')} entry for ${y?.name}`}>
                                  Delete
                                </Button>
                              </Td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </Table>
                ) : (
                  <EmptyState icon="book" title="No service logged" action={perms.maintain ? <Button onClick={() => setDialog({ kind: 'log' })}>Log service</Button> : undefined}>
                    Record work as it’s done — vendor, cost, engine hours and when it’s next due.
                  </EmptyState>
                )}
              </Panel>
            </>
          )}
        </>
      )}

      {(dialog?.kind === 'maintenance' || dialog?.kind === 'editWindow') && (
        <MaintenanceDialog state={state} record={dialog.record} yachtId={yachtFilter} onClose={close} onDone={done} />
      )}
      {(dialog?.kind === 'signoff' || dialog?.kind === 'log') && (
        <ServiceDialog state={state} record={dialog.record} yachtId={yachtFilter} onClose={close} onDone={done} />
      )}
      {(dialog?.kind === 'blackout' || dialog?.kind === 'editBlackout') && (
        <BlackoutDialog state={state} record={dialog.record} onClose={close} onDone={done} />
      )}
      {dialog?.kind === 'cancelWindow' && (
        <ReasonDialog
          title="Cancel this window?"
          description={`${yachts.find((y) => y.id === dialog.record.yachtId)?.name} · ${windowLabel(dialog.record)}`}
          notice="The dates open for booking again. The window stays in the history with your reason. Bookings it flagged keep their task until staff close it — each one will say the cause has gone."
          label="Why is the work off?"
          askReason={canStore('maintenanceDetails')}
          confirmLabel="Cancel window"
          onConfirm={(reason) => cancelMaintenance(dialog.record.id, { reason })}
          onClose={close}
          onDone={() => done('Maintenance window cancelled')}
        />
      )}
      {dialog?.kind === 'deleteWindow' && (
        <ReasonDialog
          title="Delete this window?"
          description={`${yachts.find((y) => y.id === dialog.record.yachtId)?.name} · ${windowLabel(dialog.record)}`}
          notice="For a window scheduled by mistake: it hasn’t started, so it can go for good and the dates open for booking again. To keep it in the yacht’s history, cancel it instead."
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete window"
          confirmVariant="destructive"
          onConfirm={() => deleteMaintenance(dialog.record.id)}
          onClose={close}
          onDone={() => done('Maintenance window deleted')}
        />
      )}
      {dialog?.kind === 'deleteLog' && (
        <ReasonDialog
          title="Delete this service entry?"
          description={`${yachts.find((y) => y.id === dialog.record.yachtId)?.name} · ${formatCalendarDate(dialog.record.date, 'medium')} · ${dialog.record.work}`}
          notice={`For an entry made in error — the wrong yacht, or logged twice. It can’t be undone.${dialog.record.windowId ? ' The maintenance window it signed off stays completed.' : ''}`}
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete entry"
          confirmVariant="destructive"
          onConfirm={() => deleteServiceEntry(dialog.record.id)}
          onClose={close}
          onDone={() => done('Service entry deleted')}
        />
      )}
      {dialog?.kind === 'lift' && (
        <ReasonDialog
          title={`Lift ${dialog.record.name}?`}
          description={windowLabel(dialog.record)}
          notice={canStore('blackoutDetails') ? 'The dates open for booking again. The blackout stays on record with your reason.' : 'The dates open for booking again. The booking service doesn’t keep a lifted blackout.'}
          label="Why is it lifted?"
          askReason={canStore('blackoutDetails')}
          confirmLabel="Lift blackout"
          onConfirm={(reason) => liftBlackout(dialog.record.id, { reason })}
          onClose={close}
          onDone={() => done('Blackout lifted')}
        />
      )}
    </>
  )
}

/**
 * @param {{
 *   rows: ReturnType<typeof windowView>[],
 *   today: string,
 *   canAct: boolean,
 *   canDelete?: (w: any) => boolean,
 *   onAct: (kind: 'editWindow'|'signoff'|'cancelWindow'|'deleteWindow', record: any) => void,
 *   empty?: import('react').ReactNode,
 * }} props
 */
function WindowsTable({ rows, today, canAct, canDelete = () => false, onAct, empty }) {
  if (!rows.length) return empty ?? null
  return (
    <Table label="Maintenance windows">
      <thead>
        <tr>
          <Th>Yacht</Th>
          <Th>Dates</Th>
          <Th>Work</Th>
          <Th>Status</Th>
          <Th>Bookings</Th>
          {canAct && <Th align="right"><span className="sr-only">Actions</span></Th>}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ window: w, yacht, affected, awaiting }) => {
          const label = windowState(w, today)
          return (
            <tr key={w.id} className="hover:bg-row-hover/70">
              <Td>
                <Link to={`/fleet/${w.yachtId}`} className="font-medium hover:text-accent hover:underline">{yacht?.name}</Link>
                <CellSub>{MAINTENANCE_KINDS[/** @type {keyof typeof MAINTENANCE_KINDS} */ (w.kind)]}</CellSub>
              </Td>
              <Td className="whitespace-nowrap">
                {windowLabel(w)}
                <CellSub>
                  {windowDays(w)} day{windowDays(w) === 1 ? '' : 's'}
                  {w.blocksBookings ? ' · blocks bookings' : ' · doesn’t block bookings'}
                </CellSub>
              </Td>
              <Td className="min-w-[240px]">
                {w.reason}
                <CellSub>
                  {w.status === 'cancelled'
                    ? `Cancelled: ${w.cancelledReason}`
                    : w.status === 'completed'
                      ? `Signed off ${formatCalendarDate(w.completedOn, 'medium')}${w.vendor ? ` · ${w.vendor}` : ''}`
                      : w.vendor || (w.createdBy ? `Added by ${w.createdBy}` : '')}
                </CellSub>
              </Td>
              <Td><StatusBadge status={label} /></Td>
              <Td>
                {w.status === 'cancelled' ? <span className="text-sm text-muted">—</span> : <AffectedCell count={affected.length} awaiting={awaiting} yachtId={w.yachtId} from={w.from} to={w.to} />}
              </Td>
              {canAct && (
                <Td align="right" className="whitespace-nowrap">
                  <span className="inline-flex gap-1.5">
                    <Button size="small" onClick={() => onAct('editWindow', w)}>Edit</Button>
                    {w.from <= today && (
                      <Button size="small" variant={label === 'Awaiting sign-off' ? 'primary' : 'default'} onClick={() => onAct('signoff', w)}>
                        Sign off
                      </Button>
                    )}
                    <Button size="small" variant="danger" onClick={() => onAct('cancelWindow', w)}>Cancel</Button>
                    {canDelete(w) && <Button size="small" variant="danger" onClick={() => onAct('deleteWindow', w)}>Delete</Button>}
                  </span>
                </Td>
              )}
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}

/** @param {{ count: number, awaiting: number, yachtId?: string, from?: string, to?: string }} props */
function AffectedCell({ count, awaiting, yachtId, from, to }) {
  if (!count) return <span className="text-sm text-muted">None</span>
  const href = yachtId ? `/bookings?yacht=${yachtId}&from=${from}&to=${to}` : '/bookings?flagged=1'
  return (
    <Link to={href} className="text-sm font-medium text-accent hover:underline">
      {count} booking{count === 1 ? '' : 's'}
      {awaiting > 0 && <CellSub>{awaiting} to re-accommodate</CellSub>}
    </Link>
  )
}
