import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { Checkbox, Field, Select } from '../../../../ui/Field'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { allYachts, lookup } from '../../../../domain/bookings'
import { discardableDrafts, generationPreview, pairState } from '../../../../domain/catalog'
import { EXPERIENCE_STATUS } from '../../../../domain/status'
import { MODES, durationLabel } from '../../../../domain/experiences'
import { statusPhrase } from '../../../../domain/yachts'
import { choosable, resolveFleet } from '../../../../domain/fleetSetup'
import { createOffering } from '../../../../api/catalog'
import { loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { catalogPermissions } from '../permissions'
import { CatalogTabs } from '../CatalogTabs'
import { MatrixCell } from './MatrixCell'
import { GenerateDialog } from './GenerateDialog'
import { DiscardDraftsDialog } from './DiscardDraftsDialog'
import { liveParams } from '../../../../lib/url'

const STICKY = 'sticky left-0 z-10 bg-[#fbfcfe]'

/**
 * The offering matrix (PRD §11.3 Screen 8) — the conceptual heart of setup:
 * which yachts run which experiences. Yachts down, experiences across, one
 * cell per pairing.
 *
 * It teaches the model as it's used: an empty cell means "not sellable", a
 * blocked cell says why inline, and a cell that looks sold but isn't selling
 * names the reason. For larger fleets, rows group by fleet and can be filtered
 * to one; the yacht column stays pinned while the matrix scrolls sideways.
 */
export function OfferingsPage() {
  const state = useWorkspace()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState(/** @type {'generate' | 'discard' | null} */ (null))
  const perms = catalogPermissions(state.session.role)

  const fleetFilter = params.get('fleet') ?? ''
  const showRetired = params.get('retired') === '1'
  const setParam = (/** @type {string} */ key, /** @type {string | null} */ value) => {
    setParams(
      () => {
        const next = liveParams()
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const experiences = state.experiences.filter((x) => showRetired || x.status !== 'retired')
  const yachts = allYachts(state).filter((y) => y.status !== 'retired' && (!fleetFilter || y.fleetId === fleetFilter))
  const groups = state.fleets
    .filter((f) => !fleetFilter || f.id === fleetFilter)
    .map((fleet) => ({ fleet: resolveFleet(fleet, state), yachts: yachts.filter((y) => y.fleetId === fleet.id) }))
    .filter((g) => g.yachts.length)

  const offerings = lookup(state).offeringList
  const selling = offerings.filter((o) => o.selling).length
  const toGenerate = useMemo(() => generationPreview(state).create.length, [state])
  const discardable = useMemo(() => discardableDrafts(state).length, [state])

  const create = async (/** @type {string} */ yachtId, /** @type {string} */ experienceId, /** @type {string} */ label) => {
    const result = await createOffering(yachtId, experienceId)
    toast(result.ok ? `${label} created as a draft` : result.error)
  }
  // The matrix pairs live yachts and tour types, so it waits for all three.
  const loads = /** @type {const} */ ([['offerings', 'Offerings'], ['yachts', 'Yachts'], ['tourTypes', 'Tour types']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')

  return (
    <>
      <PageHeader
        eyebrow="Fleet & team"
        title="Offerings"
        sub="The intersection of a yacht and an experience — the thing a customer actually buys. Only active offerings are sellable."
        actions={
          perms.create && (
            <>
              {discardable > 0 && (
                <Button onClick={() => setDialog('discard')}>
                  <Icon name="close" size={15} />
                  Delete drafts
                </Button>
              )}
              <Button variant="primary" onClick={() => setDialog('generate')} disabled={!toGenerate || Boolean(waiting)}>
                <Icon name="grid" size={16} />
                Generate draft pairs
              </Button>
            </>
          )
        }
      />

      <CatalogTabs
        experiences={state.experiences.filter((x) => x.status !== 'retired').length}
        addons={state.addons.filter((a) => a.status !== 'archived').length}
        offerings={offerings.filter((o) => o.status !== 'retired').length}
        className="mb-6"
      />

      {waiting ? (
        <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />
      ) : (
        <>
          <Notice className="mb-5" title={`${selling} offering${selling === 1 ? '' : 's'} on sale`}>
            {perms.create ? 'Open a cell to set its capacity, rate and crew; an empty cell can be offered straight from here.' : 'Open a cell to see its capacity, rate and crew.'} A blocked cell says why it can’t be offered.
          </Notice>

          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <Legend />
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Fleet" className="w-[200px] max-[600px]:w-full">
                <Select value={fleetFilter} onChange={(e) => setParam('fleet', e.target.value || null)}>
                  <option value="">All fleets</option>
                  {choosable(state.fleets, fleetFilter).map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </Select>
              </Field>
              <Checkbox label="Show retired experiences" checked={showRetired} onChange={(e) => setParam('retired', e.target.checked ? '1' : null)} className="py-2.5" />
            </div>
          </div>

          <Panel>
            <div role="region" aria-label="Offering matrix" tabIndex={0} className="overflow-x-auto focus-visible:outline-offset-[-3px]">
              <table className="w-full border-separate border-spacing-0 text-left">
                <thead>
                  <tr>
                    <th scope="col" className={`${STICKY} min-w-[190px] border-b border-line px-5 py-4 text-[11px] font-[550] tracking-[0.8px] text-head uppercase max-[600px]:min-w-[128px] max-[600px]:px-3`}>
                      Yacht
                    </th>
                    {experiences.map((x) => (
                      <th key={x.id} scope="col" className="min-w-[160px] border-b border-line px-2 py-4 align-bottom">
                        <Link to={`/experiences/${x.id}`} className="block text-[13px] font-semibold text-ink hover:text-accent hover:underline">
                          {x.name}
                        </Link>
                        <span className="mt-0.5 block text-[11px] font-normal text-muted">
                          {MODES[/** @type {keyof typeof MODES} */ (x.mode)]?.label} · {durationLabel(x)}
                        </span>
                        {x.status !== 'published' && (
                          <StatusBadge status={EXPERIENCE_STATUS[/** @type {keyof typeof EXPERIENCE_STATUS} */ (x.status)]} className="mt-1.5" />
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                {groups.map(({ fleet, yachts: rows }) => (
                  <tbody key={fleet.id}>
                    <tr>
                      <th colSpan={experiences.length + 1} scope="colgroup" className="bg-[#f3f6fa] px-5 py-2.5 text-xs font-semibold text-ink-soft">
                        {fleet.name}
                        <span className="font-normal text-muted">{fleet.regionName && ` · ${fleet.regionName}`} · {rows.length} yacht{rows.length === 1 ? '' : 's'}</span>
                      </th>
                    </tr>
                    {rows.map((y) => {
                      const hasAny = offerings.some((o) => o.yachtId === y.id)
                      return (
                        <tr key={y.id}>
                          <th scope="row" className={`${STICKY} border-b border-line-soft/70 px-5 py-3 align-middle max-[600px]:px-3`}>
                            <Link to={`/fleet/${y.id}`} className="text-sm font-semibold text-ink hover:text-accent hover:underline">
                              {y.name}
                            </Link>
                            <span className="mt-0.5 block text-xs font-normal text-muted">
                              {y.capacity ? `Insured: ${y.capacity} guests` : 'No guest limit yet'}
                              {y.status !== 'active' && ` · ${y.status === 'draft' ? 'draft profile' : statusPhrase(y.status)}`}
                            </span>
                            {!hasAny && (
                              <span className="mt-1 block max-w-[180px] text-[11px] leading-snug font-normal text-status-warning-fg">
                                No offerings yet — pair it with an experience to make it sellable.
                              </span>
                            )}
                          </th>
                          {experiences.map((x) => (
                            <td key={x.id} className="border-b border-line-soft/70 px-2 py-3 align-middle">
                              <MatrixCell
                                cell={pairState(state, y, x)}
                                yachtName={y.name}
                                experienceName={x.name}
                                canCreate={perms.create}
                                onCreate={() => create(y.id, x.id, `${x.name} on ${y.name}`)}
                              />
                            </td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          </Panel>
        </>
      )}

      {dialog === 'generate' && (
        <GenerateDialog
          state={state}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null)
            toast(message)
          }}
        />
      )}
      {dialog === 'discard' && (
        <DiscardDraftsDialog
          state={state}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null)
            toast(message)
          }}
        />
      )}
    </>
  )
}

/** What each cell style means — in words, beside the swatch. */
function Legend() {
  const items = [
    { label: 'Active', className: 'border-accent/35 bg-accent-wash/70' },
    { label: 'Draft', className: 'border-dashed border-accent/40 bg-white' },
    { label: 'Paused or retired', className: 'border-line bg-[#f1f4f8]' },
    { label: 'Not offered', className: 'border-dashed border-hairline bg-white/60' },
    { label: 'Not eligible', className: 'border-line bg-[#f3f5f8]' },
  ]
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted" aria-label="Legend">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`inline-block h-3.5 w-5 rounded-md border ${i.className}`} />
          {i.label}
        </li>
      ))}
    </ul>
  )
}
