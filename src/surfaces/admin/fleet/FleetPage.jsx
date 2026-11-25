import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Tabs } from '../../../ui/Tabs'
import { Notice } from '../../../ui/Notice'
import { StatStrip } from '../../../ui/StatStrip'
import { EmptyState } from '../../../ui/EmptyState'
import { Panel } from '../../../ui/Panel'
import { Field, Select } from '../../../ui/Field'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { fleetGroups, fleetSummary } from '../../../domain/fleet'
import { isOpenWindow } from '../../../domain/yachts'
import { choosable } from '../../../domain/fleetSetup'
import { liveParams } from '../../../lib/url'
import { loadState } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { fleetPermissions } from './permissions'
import { FleetTabs } from './FleetTabs'
import { YachtCard } from './components/YachtCard'
import { AddYachtDialog } from './components/AddYachtDialog'

const SUB = 'One vessel, many experiences. The hulls behind every booking — their limits, papers and time off the water.'

const VIEWS = [
  { key: 'all', label: 'All yachts', test: () => true },
  { key: 'service', label: 'In service', test: (/** @type {{ status: string }} */ y) => y.status === 'active' },
  { key: 'out', label: 'Out of service', test: (/** @type {{ status: string }} */ y) => ['maintenance', 'offline', 'seasonal_layup'].includes(y.status) },
  { key: 'draft', label: 'Drafts', test: (/** @type {{ status: string }} */ y) => y.status === 'draft' },
]

/**
 * Fleet & yacht list (PRD §11.3 Screen 3).
 *
 * Yachts are grouped by fleet, because the fleet is where region, marina and
 * zone defaults come from. Each card leads with the photo and the guest limit
 * and then says only what needs attention. Retired hulls leave the working
 * grid but stay reachable, history intact.
 *
 * With more than one region, a Region filter narrows the grid to the yachts
 * operating there — its home region or any other it's in (November 2026), as
 * the API's own `?region_id=` does.
 */
export function FleetPage() {
  const state = useWorkspace()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const perms = fleetPermissions(state.session.role)
  const today = state.workspace.today

  const { groups, retired, cards } = useMemo(() => fleetGroups(state), [state])
  const summary = useMemo(() => fleetSummary(state), [state])
  const openWindows = state.maintenance.filter((m) => isOpenWindow(m, today)).length

  const load = loadState(state, 'yachts')
  if (load !== 'ready') {
    return (
      <>
        <PageHeader eyebrow="Fleet & team" title="Fleet & yachts" sub={SUB} />
        <FleetTabs openWindows={openWindows} className="mb-6" />
        <ModuleLoad state={load} error={state.sync.yachts?.error} label="Yachts" />
      </>
    )
  }

  const view = VIEWS.find((v) => v.key === params.get('view')) ?? VIEWS[0]
  const regions = choosable(state.regions)
  const region = regions.find((r) => r.id === params.get('region')) ?? null
  const inRegion = (/** @type {{ regionIds: string[] }} */ y) => !region || y.regionIds.includes(region.id)
  const visible = groups
    .map((g) => ({ ...g, cards: g.cards.filter((c) => view.test(c.yacht) && inRegion(c.yacht)) }))
    .filter((g) => g.cards.length)
  /** @param {Record<string, string>} patch */
  const setFilter = (patch) => {
    const next = liveParams()
    for (const [k, v] of Object.entries(patch)) {
      if (v && !(k === 'view' && v === 'all')) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  return (
    <>
      <PageHeader
        eyebrow="Fleet & team"
        title="Fleet & yachts"
        sub={SUB}
        actions={
          <>
            <Button as={Link} to="/fleet/maintenance">
              <Icon name="wrench" size={16} />
              Maintenance & blackouts
            </Button>
            {perms.addYacht && (
              <Button variant="primary" onClick={() => setAdding(true)}>
                <Icon name="plus" size={16} />
                Add yacht
              </Button>
            )}
          </>
        }
      />

      <FleetTabs openWindows={openWindows} className="mb-6" />

      <StatStrip
        items={[
          { label: 'Yachts', value: summary.total, hint: `${summary.active} in service` },
          { label: 'Out of service', value: summary.outOfService, hint: 'Maintenance, offline or laid up' },
          { label: 'Draft profiles', value: summary.drafts, hint: 'Not bookable until published' },
          {
            label: 'Need attention',
            value: summary.flagged + summary.certIssues,
            hint: [
              summary.flagged && `${summary.flagged} to re-accommodate`,
              summary.certIssues && `${summary.certIssues} certificate${summary.certIssues === 1 ? '' : 's'}`,
            ]
              .filter(Boolean)
              .join(' · ') || 'Nothing outstanding',
            tone: summary.flagged + summary.certIssues ? 'alert' : 'default',
          },
        ]}
      />

      {summary.flagged > 0 && (
        <Notice
          tone="warning"
          className="mb-6"
          title={`${summary.flagged} booking${summary.flagged === 1 ? ' is' : 's are'} waiting to be re-accommodated`}
          action={
            <Button size="small" as={Link} to="/bookings?flagged=1">
              Review bookings
            </Button>
          }
        >
          A hull went out of service or a window was blocked over them. Nothing was cancelled — each needs a rebook or an operator cancellation.
        </Notice>
      )}

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <Tabs
          label="Show"
          value={view.key}
          onChange={(key) => setFilter({ view: key })}
          items={VIEWS.map((v) => ({
            key: v.key,
            label: v.label,
            count: cards.filter((c) => c.yacht.status !== 'retired' && v.test(c.yacht) && inRegion(c.yacht)).length,
          }))}
        />
        {regions.length > 1 && (
          <Field label="Region" className="w-[220px] max-[600px]:w-full">
            <Select value={region?.id ?? ''} onChange={(e) => setFilter({ region: e.target.value })}>
              <option value="">Every region</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>

      {visible.length === 0 && !cards.length ? (
        <Panel>
          <EmptyState
            icon="ship"
            title="No yachts yet"
            action={
              perms.addYacht ? (
                <Button variant="primary" onClick={() => setAdding(true)}>
                  Add yacht
                </Button>
              ) : undefined
            }
          >
            Each yacht starts as a draft and becomes bookable once it passes the publish checklist. Set up fleets and categories first in Fleet setup.
          </EmptyState>
        </Panel>
      ) : visible.length === 0 ? (
        <Panel>
          <EmptyState
            icon="ship"
            title={view.key === 'draft' && !region ? 'No draft profiles' : 'No yachts here'}
            action={view.key !== 'all' || region ? <Button onClick={() => setParams({}, { replace: true })}>Show all yachts</Button> : undefined}
          >
            {region ? `No yacht${view.key === 'all' ? '' : ' here'} operates in ${region.name}. A yacht’s Identity tab sets the regions it operates in.` : view.key === 'draft' ? 'Every yacht is published. New yachts start here until they pass the publish checklist.' : 'Try another view.'}
          </EmptyState>
        </Panel>
      ) : (
        visible.map(({ fleet, cards: shown }) => (
          <section key={fleet.id} aria-labelledby={`fleet-${fleet.id}`} className="mb-9">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id={`fleet-${fleet.id}`} className="font-display text-[21px] font-[550] tracking-[-0.5px]">
                {fleet.name}
              </h2>
              <p className="text-xs text-muted">
                {[fleet.regionName, fleet.marinaName && `home marina ${fleet.marinaName}`, `${shown.length} yacht${shown.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-4 max-[1250px]:grid-cols-2 max-[700px]:grid-cols-1">
              {shown.map((card) => (
                <YachtCard key={card.yacht.id} card={card} today={today} />
              ))}
            </div>
          </section>
        ))
      )}

      {retired.length > 0 && view.key === 'all' && (
        <details className="mb-6 rounded-panel border border-white/60 bg-white/55 px-6 py-4">
          <summary className="cursor-pointer text-sm font-medium text-ink-soft">
            Retired · {retired.length} yacht{retired.length === 1 ? '' : 's'}
          </summary>
          <ul className="mt-3 grid gap-2 text-sm">
            {retired.map(({ yacht }) => (
              <li key={yacht.id}>
                <Link to={`/fleet/${yacht.id}`} className="font-medium text-accent hover:underline">
                  {yacht.name}
                </Link>{' '}
                <span className="text-muted">· {yacht.subtitle} · history kept</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {adding && (
        <AddYachtDialog
          state={state}
          onClose={() => setAdding(false)}
          onCreated={(id, name, warning) => {
            setAdding(false)
            toast(warning ?? `${name} created as a draft`)
            navigate(`/fleet/${id}`)
          }}
        />
      )}
    </>
  )
}
