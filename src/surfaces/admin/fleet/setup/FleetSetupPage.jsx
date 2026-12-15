import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Tabs } from '../../../../ui/Tabs'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { isOpenWindow } from '../../../../domain/yachts'
import { listJoin } from '../../../../lib/text'
import { formatMoney } from '../../../../domain/money'
import { formatDuration, zoneLabel } from '../../../../domain/time'
import {
  AMENITY_GROUPS, HULL_TYPES, PROPULSIONS, categoriesInOrder, formatCoordinates, isArchived, isTimeZone, optionLabel, resolveFleet,
} from '../../../../domain/fleetSetup'
import { CONNECTED, canStore, hasRealData } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { fleetPermissions } from '../permissions'
import { FleetTabs } from '../FleetTabs'
import { SetupDialog } from './SetupDialogs'

/**
 * @typedef {import('../../../../api/store').WorkspaceState} State
 * @typedef {import('../../../../api/fleetSetup').Kind} Kind
 */

const VIEWS = /** @type {const} */ ([
  { path: '', kind: 'fleet', label: 'Fleets', noun: 'fleet' },
  { path: 'marinas', kind: 'marina', label: 'Marinas', noun: 'marina' },
  { path: 'regions', kind: 'region', label: 'Regions', noun: 'region' },
  { path: 'categories', kind: 'category', label: 'Yacht categories', noun: 'category' },
  { path: 'amenities', kind: 'amenity', label: 'Amenities', noun: 'amenity' },
  { path: 'pickups', kind: 'pickup', label: 'Pickup points', noun: 'pickup point' },
])

/** Active records first, then archived, each in name order. @template {{ name: string, status: string }} T @param {T[]} list */
const inUseFirst = (list) => [...list].sort((a, b) => Number(isArchived(a)) - Number(isArchived(b)) || a.name.localeCompare(b.name))

/** @param {{ status: string }} r */
const Status = ({ r }) => <StatusBadge status={isArchived(r) ? 'Archived' : 'Active'} />

/**
 * Fleet setup (PRD §11.3 Screen 3 "fleet groupings with region and home
 * marina defaults"): the places and kinds behind every yacht, the company's
 * list of amenities yachts pick from, and the pickup points guests can be met
 * at.
 *
 * A fleet groups yachts and points at a region and a home marina; those give
 * its yachts their time zone and the point sunset is worked out for. Each row
 * says what it gives and what uses it, so an edit's reach is visible before
 * it's made. A record in use is archived; one made by mistake, that nothing
 * uses yet, can be deleted from its dialog.
 *
 * Connected to the API, these four lists are the first live module: they're
 * read from the booking service when the console opens and every save goes
 * straight to it.
 */
export function FleetSetupPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const perms = fleetPermissions(state.session.role)
  const [dialog, setDialog] = useState(/** @type {{ kind: Kind, id: string | null } | null} */ (null))

  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/fleet/setup" replace />

  const sync = state.sync.fleetSetup
  // Connected, nothing is added or counted until the lists are in: a check against lists not yet loaded proves nothing.
  const ready = !CONNECTED || sync?.status === 'ready'
  const counts = {
    fleet: state.fleets.length,
    marina: state.marinas.length,
    region: state.regions.length,
    category: state.yachtCategories.length,
    amenity: state.amenityVocabulary.length,
    pickup: state.pickups.length,
  }
  const openWindows = state.maintenance.filter((m) => isOpenWindow(m, state.workspace.today)).length
  const edit = perms.setUp && ready ? (/** @type {Kind} */ kind, /** @type {string | null} */ id) => setDialog({ kind, id }) : null

  return (
    <>
      <PageHeader
        eyebrow="Fleet & team"
        title="Fleet setup"
        sub="The places and kinds behind every yacht. A fleet’s region sets the time zone its departures show in; its home marina is where sunset is worked out."
        actions={
          edit && (
            <Button variant="primary" onClick={() => edit(current.kind, null)}>
              <Icon name="plus" size={16} />
              New {current.noun}
            </Button>
          )
        }
      />

      <FleetTabs openWindows={openWindows} className="mb-6" />

      {CONNECTED && (
        <Notice className="mb-6" title="Live from the booking service">
          These lists are read from the booking service when the console opens, and every save goes straight to it.
        </Notice>
      )}

      <Tabs
        label="Fleet setup"
        className="mb-6"
        items={VIEWS.map((v) => ({ key: v.kind, label: v.label, to: `/fleet/setup${v.path ? `/${v.path}` : ''}`, end: true, count: ready ? counts[v.kind] : undefined }))}
      />

      {!ready ? (
        <ModuleLoad state={sync?.status === 'error' ? 'error' : 'loading'} error={sync?.error} label="Fleet setup" />
      ) : current.kind === 'fleet' ? (
        <FleetsView state={state} edit={edit} />
      ) : current.kind === 'marina' ? (
        <MarinasView state={state} edit={edit} />
      ) : current.kind === 'region' ? (
        <RegionsView state={state} edit={edit} />
      ) : current.kind === 'category' ? (
        <CategoriesView state={state} edit={edit} />
      ) : current.kind === 'amenity' ? (
        <AmenitiesView state={state} edit={edit} />
      ) : (
        <PickupsView state={state} edit={edit} />
      )}

      {dialog && (
        <SetupDialog
          kind={dialog.kind}
          id={dialog.id}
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

/**
 * @typedef {{ state: State, edit: ((kind: Kind, id: string | null) => void) | null }} ViewProps
 */

/** @param {ViewProps} props */
function PickupsView({ state, edit }) {
  const pickups = inUseFirst(state.pickups)
  return (
    <Panel>
      <PanelHead title="Pickup points" sub="Where guests can be met besides the marina — a hotel dock, a beach — with what a pickup there adds and how long the boat takes to get there." />
      {pickups.length ? (
        <Table label="Pickup points">
          <thead>
            <tr>
              <Th>Pickup point</Th>
              <Th>Region</Th>
              <Th align="right">Charge</Th>
              <Th align="right">Time to get there</Th>
              <Th>Position</Th>
              <Th>Status</Th>
              <EditHead edit={edit} />
            </tr>
          </thead>
          <tbody>
            {pickups.map((p) => {
              const region = state.regions.find((r) => r.id === p.regionId)
              return (
                <tr key={p.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[220px]">
                    <span className="font-medium">{p.name}</span>
                    {p.address && <CellSub>{p.address}</CellSub>}
                  </Td>
                  <Td>{region?.name ?? <span className="text-muted">No region</span>}</Td>
                  <Td align="right" className="tabular-nums">
                    {p.surcharge.amount_cents ? formatMoney(p.surcharge) : <span className="text-muted">None</span>}
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {p.travelMinutes ? formatDuration(p.travelMinutes) : <span className="text-muted">At the marina</span>}
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">{p.coordinates ? formatCoordinates(p.coordinates) : <span className="text-muted">Not set</span>}</Td>
                  <Td>
                    <Status r={p} />
                  </Td>
                  <EditCell kind="pickup" id={p.id} name={p.name} edit={edit} />
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="ship" title="No pickup points yet" action={edit && <Button onClick={() => edit('pickup', null)}>New pickup point</Button>}>
          Add the places guests can be met — a hotel dock, a public pier — with any charge for a pickup there.
        </EmptyState>
      )}
    </Panel>
  )
}

/** @param {{ kind: Kind, id: string, name: string, edit: ViewProps['edit'] }} props */
function EditCell({ kind, id, name, edit }) {
  if (!edit) return null
  return (
    <Td align="right">
      <Button size="small" onClick={() => edit(kind, id)} aria-label={`Edit ${name}`}>
        Edit
      </Button>
    </Td>
  )
}

/** @param {{ edit: ViewProps['edit'] }} props */
const EditHead = ({ edit }) =>
  edit && (
    <Th align="right">
      <span className="sr-only">Actions</span>
    </Th>
  )

/** @param {ViewProps} props */
function FleetsView({ state, edit }) {
  const fleets = inUseFirst(state.fleets).map((f) => resolveFleet(f, state))
  const yachtsKnown = hasRealData('yachts')
  const now = state.workspace.now
  return (
    <Panel>
      <PanelHead title="Fleets" sub="Groups of yachts. A yacht takes its region and home marina from its fleet unless it sets its own." />
      {fleets.length ? (
        <Table label="Fleets">
          <thead>
            <tr>
              <Th>Fleet</Th>
              <Th>Region</Th>
              <Th>Home marina</Th>
              {yachtsKnown && <Th align="right">Yachts</Th>}
              <Th>Status</Th>
              <EditHead edit={edit} />
            </tr>
          </thead>
          <tbody>
            {fleets.map((f) => {
              const yachts = state.yachts.filter((y) => y.fleetId === f.id && y.status !== 'retired').length
              return (
                <tr key={f.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[180px]">
                    <span className="font-medium">{f.name}</span>
                    {f.code && <CellSub>Code {f.code}</CellSub>}
                  </Td>
                  <Td className="min-w-[170px]">
                    {f.regionName || <span className="text-muted">No region</span>}
                    {f.otherRegionNames.length > 0 && <CellSub>Also {listJoin(f.otherRegionNames)}</CellSub>}
                    <CellSub>
                      {f.timezone} ({zoneLabel(now, f.timezone)}){f.timezoneFrom === 'company' ? ' · the company’s zone' : ''}
                    </CellSub>
                  </Td>
                  <Td className="min-w-[190px]">
                    {f.marinaName || <span className="text-muted">No home marina</span>}
                    <CellSub>
                      {f.coordinates
                        ? `Sunset at ${formatCoordinates(f.coordinates)}${f.coordinatesFrom === 'region' ? ' · the region’s point' : ''}`
                        : 'No point for sunset'}
                    </CellSub>
                  </Td>
                  {yachtsKnown && (
                    <Td align="right" className="tabular-nums">
                      {yachts}
                    </Td>
                  )}
                  <Td>
                    <Status r={f} />
                  </Td>
                  <EditCell kind="fleet" id={f.id} name={f.name} edit={edit} />
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="ship" title="No fleets yet" action={edit && <Button onClick={() => edit('fleet', null)}>New fleet</Button>}>
          A fleet groups yachts — say, by marina or by kind of trip — and gives them a region and a home marina.
        </EmptyState>
      )}
    </Panel>
  )
}

/** @param {ViewProps} props */
function MarinasView({ state, edit }) {
  const marinas = inUseFirst(state.marinas)
  return (
    <Panel>
      <PanelHead title="Marinas" sub="Where the boats are kept. A marina’s position is what sunset-anchored departures are worked out for." />
      {marinas.length ? (
        <Table label="Marinas">
          <thead>
            <tr>
              <Th>Marina</Th>
              <Th>Region</Th>
              <Th>Position</Th>
              <Th>Home of</Th>
              <Th>Status</Th>
              <EditHead edit={edit} />
            </tr>
          </thead>
          <tbody>
            {marinas.map((m) => {
              const region = state.regions.find((r) => r.id === m.regionId)
              const homeOf = state.fleets.filter((f) => f.homeMarinaId === m.id).map((f) => f.name)
              return (
                <tr key={m.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[200px] font-medium">{m.name}</Td>
                  <Td>{region?.name ?? <span className="text-muted">No region</span>}</Td>
                  <Td className="whitespace-nowrap tabular-nums">{m.coordinates ? formatCoordinates(m.coordinates) : <span className="text-muted">Not set</span>}</Td>
                  <Td className="min-w-[150px]">{homeOf.length ? listJoin(homeOf) : <span className="text-muted">No fleet</span>}</Td>
                  <Td>
                    <Status r={m} />
                  </Td>
                  <EditCell kind="marina" id={m.id} name={m.name} edit={edit} />
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="ship" title="No marinas yet" action={edit && <Button onClick={() => edit('marina', null)}>New marina</Button>}>
          Add the marinas your boats are kept at, with their position, so sunset trips leave at the right time.
        </EmptyState>
      )}
    </Panel>
  )
}

/** @param {ViewProps} props */
function RegionsView({ state, edit }) {
  const regions = inUseFirst(state.regions)
  const now = state.workspace.now
  return (
    <Panel>
      <PanelHead title="Regions" sub="Where the boats operate. A region sets the time zone its fleets’ departures show in, and a default point for sunset." />
      {regions.length ? (
        <Table label="Regions">
          <thead>
            <tr>
              <Th>Region</Th>
              <Th>Time zone</Th>
              <Th>Default point</Th>
              <Th>Used by</Th>
              <Th>Status</Th>
              <EditHead edit={edit} />
            </tr>
          </thead>
          <tbody>
            {regions.map((r) => {
              const fleets = state.fleets.filter((f) => f.regionId === r.id || (f.otherRegionIds ?? []).includes(r.id)).length
              const marinas = state.marinas.filter((m) => m.regionId === r.id).length
              const used = [fleets && `${fleets} fleet${fleets === 1 ? '' : 's'}`, marinas && `${marinas} marina${marinas === 1 ? '' : 's'}`].filter(Boolean)
              return (
                <tr key={r.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[180px] font-medium">{r.name}</Td>
                  <Td className="whitespace-nowrap">
                    {r.timezone && isTimeZone(r.timezone) ? (
                      <>
                        {r.timezone} <span className="text-muted">({zoneLabel(now, r.timezone)})</span>
                      </>
                    ) : r.timezone ? (
                      <span className="text-status-critical-fg">{r.timezone} isn’t a time zone · the company’s is used</span>
                    ) : (
                      <span className="text-muted">The company’s · {state.workspace.timezone}</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">{r.coordinates ? formatCoordinates(r.coordinates) : <span className="text-muted">Not set</span>}</Td>
                  <Td>{used.length ? used.join(' · ') : <span className="text-muted">Nothing yet</span>}</Td>
                  <Td>
                    <Status r={r} />
                  </Td>
                  <EditCell kind="region" id={r.id} name={r.name} edit={edit} />
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="ship" title="No regions yet" action={edit && <Button onClick={() => edit('region', null)}>New region</Button>}>
          A region is an operating area — Sarasota Bay, the Keys — with the time zone its trips run in.
        </EmptyState>
      )}
    </Panel>
  )
}

/** @param {ViewProps} props */
function CategoriesView({ state, edit }) {
  const categories = [...categoriesInOrder(state.yachtCategories.filter((c) => !isArchived(c))), ...categoriesInOrder(state.yachtCategories.filter(isArchived))]
  const yachtsKnown = hasRealData('yachts')
  const details = canStore('categoryDetails')
  return (
    <Panel>
      <PanelHead title="Yacht categories" sub="What kind of boat each yacht is. Experiences choose which categories they can run on; the booking site filters by them." />
      {categories.length ? (
        <Table label="Yacht categories">
          <thead>
            <tr>
              {details && <Th align="right">Order</Th>}
              <Th>Category</Th>
              {details && <Th>Hull</Th>}
              {details && <Th>Propulsion</Th>}
              {yachtsKnown && <Th align="right">Yachts</Th>}
              <Th>Status</Th>
              <EditHead edit={edit} />
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id} className="hover:bg-row-hover/70">
                {details && (
                  <Td align="right" className="w-16 tabular-nums">
                    {c.displayOrder}
                  </Td>
                )}
                <Td className="min-w-[190px]">
                  <span className="font-medium">{c.name}</span>
                  {c.slug && <CellSub>{c.slug}</CellSub>}
                </Td>
                {details && <Td>{optionLabel(HULL_TYPES, c.hullType) || <span className="text-muted">—</span>}</Td>}
                {details && <Td>{optionLabel(PROPULSIONS, c.propulsion) || <span className="text-muted">—</span>}</Td>}
                {yachtsKnown && (
                  <Td align="right" className="tabular-nums">
                    {state.yachts.filter((y) => y.categoryId === c.id && y.status !== 'retired').length}
                  </Td>
                )}
                <Td>
                  <Status r={c} />
                </Td>
                <EditCell kind="category" id={c.id} name={c.name} edit={edit} />
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="ship" title="No categories yet" action={edit && <Button onClick={() => edit('category', null)}>New category</Button>}>
          Add the kinds of boat you run — motor yacht, sailing catamaran, sportfish — so experiences can say which they run on.
        </EmptyState>
      )}
    </Panel>
  )
}

/** @param {ViewProps} props */
function AmenitiesView({ state, edit }) {
  const amenities = inUseFirst(state.amenityVocabulary)
  const yachtsKnown = hasRealData('yachts')
  return (
    <Panel>
      <PanelHead title="Amenities" sub="What can be aboard, named once for the whole fleet. Yachts pick from this list; the booking site filters by the ones marked for it. Amenities never change a price." />
      {amenities.length ? (
        <Table label="Amenities">
          <thead>
            <tr>
              <Th>Amenity</Th>
              {canStore('amenityDetails') && <Th>Group</Th>}
              <Th>Booking site filter</Th>
              {yachtsKnown && <Th align="right">Yachts</Th>}
              <Th>Status</Th>
              <EditHead edit={edit} />
            </tr>
          </thead>
          <tbody>
            {amenities.map((a) => (
              <tr key={a.id} className="hover:bg-row-hover/70">
                <Td className="min-w-[200px]">
                  <span className="font-medium">{a.name}</span>
                  {a.icon && <CellSub>Icon {a.icon}</CellSub>}
                </Td>
                {canStore('amenityDetails') && <Td>{optionLabel(AMENITY_GROUPS, a.group) || <span className="text-muted">—</span>}</Td>}
                <Td>{a.filterable ? 'Yes' : <span className="text-muted">No</span>}</Td>
                {yachtsKnown && (
                  <Td align="right" className="tabular-nums">
                    {state.yachts.filter((y) => y.status !== 'retired' && y.amenities.some((x) => x.amenityId === a.id)).length}
                  </Td>
                )}
                <Td>
                  <Status r={a} />
                </Td>
                <EditCell kind="amenity" id={a.id} name={a.name} edit={edit} />
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="ship" title="No amenities yet" action={edit && <Button onClick={() => edit('amenity', null)}>New amenity</Button>}>
          Add what can be aboard — air conditioning, paddleboards, a grill — once, so every yacht and the booking site use the same words.
        </EmptyState>
      )}
    </Panel>
  )
}
