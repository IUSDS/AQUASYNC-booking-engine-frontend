import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { CheckList } from '../../../../ui/CheckList'
import { TIMEZONES } from '../../../../domain/yachts'
import { zoneLabel } from '../../../../domain/time'
import {
  AMENITY_GROUPS, HULL_TYPES, PROPULSIONS, choosable, formatCoordinates, isArchived, otherIds, resolveFleet, setupUses, toSlug,
} from '../../../../domain/fleetSetup'
import { deleteSetup, saveSetup, setArchived } from '../../../../api/fleetSetup'
import { CONNECTED, canStore } from '../../../../api/source'
import { listJoin } from '../../../../lib/text'
import { money, parseAmount, toAmountInput } from '../../../../domain/money'

/**
 * @typedef {import('../../../../api/store').WorkspaceState} State
 * @typedef {import('../../../../api/fleetSetup').Kind} Kind
 * @typedef {{ state: State, draft: any, set: (patch: object) => void, record: any }} FormProps
 */

/** Every zone `Intl` knows, after the common ones. */
const ALL_ZONES = (Intl.supportedValuesOf?.('timeZone') ?? []).filter((z) => !TIMEZONES.includes(z))

/** Both blank is "not set"; one blank is a half point, which the rule refuses. @param {string} lat @param {string} lng */
function toPoint(lat, lng) {
  if (lat.trim() === '' && lng.trim() === '') return null
  return { lat: lat.trim() === '' ? NaN : Number(lat), lng: lng.trim() === '' ? NaN : Number(lng) }
}

/** @param {{ lat: number, lng: number } | null | undefined} c */
const pointDraft = (c) => ({ lat: c ? String(c.lat) : '', lng: c ? String(c.lng) : '' })

/**
 * Each kind's words, form values and the way back to what the save takes.
 * Numbers are edited as text, so "27." survives while someone types "27.3".
 */
const SPECS = {
  region: {
    collection: /** @type {const} */ ('regions'),
    noun: 'region',
    archiveNote: 'It stays on the fleets and marinas that have it, but can’t be chosen for another.',
    /** @param {any} r */
    draft: (r) => ({ name: r?.name ?? '', timezone: r?.timezone ?? '', ...pointDraft(r?.coordinates) }),
    /** @param {any} d */
    input: (d) => ({ name: d.name, timezone: d.timezone || null, coordinates: toPoint(d.lat, d.lng) }),
    Form: RegionForm,
  },
  marina: {
    collection: /** @type {const} */ ('marinas'),
    noun: 'marina',
    archiveNote: 'It stays the home marina of any fleet that has it, but can’t be chosen for another.',
    /** @param {any} r */
    draft: (r) => ({ name: r?.name ?? '', regionId: r?.regionId ?? '', ...pointDraft(r?.coordinates) }),
    /** @param {any} d */
    input: (d) => ({ name: d.name, regionId: d.regionId || null, coordinates: toPoint(d.lat, d.lng) }),
    Form: MarinaForm,
  },
  fleet: {
    collection: /** @type {const} */ ('fleets'),
    noun: 'fleet',
    archiveNote: 'An archived fleet can’t be chosen for a yacht. Move its yachts to another fleet first — one with yachts in it can’t be archived.',
    /** @param {any} r */
    draft: (r) => ({ name: r?.name ?? '', code: r?.code ?? '', regionId: r?.regionId ?? '', otherRegionIds: r?.otherRegionIds ?? [], homeMarinaId: r?.homeMarinaId ?? '' }),
    /** @param {any} d */
    input: (d) => ({ name: d.name, code: d.code, regionId: d.regionId || null, otherRegionIds: otherIds(d.regionId || null, d.otherRegionIds), homeMarinaId: d.homeMarinaId || null }),
    Form: FleetForm,
  },
  category: {
    collection: /** @type {const} */ ('yachtCategories'),
    noun: 'category',
    archiveNote: 'Yachts and experiences that have it keep it, but it can’t be chosen for another.',
    /** @param {any} r */
    draft: (r) => ({
      name: r?.name ?? '', slug: r?.slug ?? '', slugEdited: Boolean(r), hullType: r?.hullType ?? '', propulsion: r?.propulsion ?? '',
      displayOrder: String(r?.displayOrder ?? 0), icon: r?.icon ?? '',
    }),
    /** @param {any} d */
    input: (d) => ({
      name: d.name, slug: d.slug, hullType: d.hullType || null, propulsion: d.propulsion || null,
      displayOrder: d.displayOrder.trim() === '' ? NaN : Number(d.displayOrder), icon: d.icon,
    }),
    Form: CategoryForm,
  },
  amenity: {
    collection: /** @type {const} */ ('amenityVocabulary'),
    noun: 'amenity',
    archiveNote: 'Yachts that list it keep it, but it can’t be added to another.',
    /** @param {any} r */
    draft: (r) => ({ name: r?.name ?? '', group: r?.group ?? '', icon: r?.icon ?? '', filterable: r?.filterable ?? true }),
    /** @param {any} d */
    input: (d) => ({ name: d.name, group: d.group || null, icon: d.icon, filterable: d.filterable }),
    Form: AmenityForm,
  },
  pickup: {
    collection: /** @type {const} */ ('pickups'),
    noun: 'pickup point',
    archiveNote: 'Guests can no longer be met there. Restore it to offer it again.',
    /** @param {any} r */
    draft: (r) => ({
      name: r?.name ?? '', regionId: r?.regionId ?? '', address: r?.address ?? '', ...pointDraft(r?.coordinates),
      surcharge: r ? toAmountInput(r.surcharge) : '0', travelMinutes: String(r?.travelMinutes ?? 0),
    }),
    /** @param {any} d */
    input: (d) => ({
      name: d.name, regionId: d.regionId || null, address: d.address, coordinates: toPoint(d.lat, d.lng),
      // An unreadable amount becomes −1, which the rule refuses in words.
      surcharge: money(d.surcharge.trim() ? (parseAmount(d.surcharge) ?? -1) : 0),
      travelMinutes: d.travelMinutes.trim() === '' ? NaN : Number(d.travelMinutes),
    }),
    Form: PickupForm,
  },
}

/**
 * Add or edit a region, marina, fleet, category, amenity or pickup point, and
 * archive or restore one. Connected, the save goes to the booking service and the button waits
 * for it; what it refuses comes back in its own words.
 *
 * @param {{ kind: Kind, id: string | null, state: State, onClose: () => void, onDone: (message: string) => void }} props
 */
export function SetupDialog({ kind, id, state, onClose, onDone }) {
  const spec = SPECS[kind]
  /** @type {any} */
  const record = id ? (state[spec.collection].find((r) => r.id === id) ?? null) : null
  const [draft, setDraft] = useState(() => spec.draft(record))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(/** @type {'save' | 'archive' | 'delete' | null} */ (null))
  const [confirming, setConfirming] = useState(false)
  const set = (/** @type {object} */ patch) => setDraft((/** @type {any} */ d) => ({ ...d, ...patch }))
  const { Form } = spec

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy('save')
    setError(null)
    const result = await saveSetup(kind, id, spec.input(draft))
    setBusy(null)
    if (!result.ok) return setError(result.error)
    onDone(record ? `${draft.name.trim()} saved` : `${draft.name.trim()} added`)
  }

  const archive = async () => {
    const archiving = !isArchived(record)
    setBusy('archive')
    setError(null)
    const result = await setArchived(kind, record.id, archiving)
    setBusy(null)
    if (!result.ok) return setError(result.error)
    onDone(`${record.name} ${archiving ? 'archived' : 'restored'}`)
  }

  // Optional chaining: the compiler memoises this on what it reads, and a new record's dialog has none.
  const remove = async () => {
    if (!record) return
    setBusy('delete')
    setError(null)
    const result = await deleteSetup(kind, record?.id)
    setBusy(null)
    setConfirming(false)
    if (!result.ok) return setError(result.error)
    onDone(`${record?.name} deleted`)
  }
  // What the console can see pointing at it. Connected, a pickup point's bookings are known only to the booking service.
  const uses = record ? setupUses(state, kind, record.id) : []

  if (id && !record) {
    return (
      <Modal open onClose={onClose} title={`Edit ${spec.noun}`}>
        <Notice tone="warning">This {spec.noun} no longer exists.</Notice>
      </Modal>
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={record ? `Edit ${record.name}` : `New ${spec.noun}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="setup-form" disabled={busy !== null}>
            {busy === 'save' ? 'Saving…' : record ? 'Save' : `Add ${spec.noun}`}
          </Button>
        </>
      }
    >
      <form id="setup-form" onSubmit={submit} className="grid gap-4">
        <Form state={state} draft={draft} set={set} record={record} />
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
      {record && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-line px-4 py-3">
          <p className="min-w-0 flex-1 text-xs text-muted">{isArchived(record) ? `Archived. Restore it to choose it again.` : spec.archiveNote}</p>
          <Button size="small" variant={isArchived(record) ? 'default' : 'danger'} onClick={archive} disabled={busy !== null}>
            {busy === 'archive' ? 'Saving…' : `${isArchived(record) ? 'Restore' : 'Archive'} ${spec.noun}`}
          </Button>
        </div>
      )}
      {record && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-line px-4 py-3" data-delete-row>
          {confirming ? (
            <>
              <p className="min-w-0 flex-1 text-xs text-ink-soft">Delete {record.name} for good? It can’t be undone.</p>
              <Button size="small" onClick={() => setConfirming(false)} disabled={busy !== null}>
                Keep it
              </Button>
              <Button size="small" variant="destructive" onClick={remove} disabled={busy !== null}>
                {busy === 'delete' ? 'Deleting…' : `Delete ${spec.noun}`}
              </Button>
            </>
          ) : (
            <>
              <p className="min-w-0 flex-1 text-xs text-muted">
                {uses.length
                  ? `Used by ${listJoin(uses)}, so it can’t be deleted — archive it instead.`
                  : `Made by mistake? Nothing ${CONNECTED ? 'the console can see ' : ''}uses it yet, so it can be deleted for good.`}
              </p>
              <Button size="small" variant="danger" onClick={() => setConfirming(true)} disabled={busy !== null || uses.length > 0}>
                Delete {spec.noun}
              </Button>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}

/** @param {{ draft: any, set: FormProps['set'], hint?: string }} props */
function PointFields({ draft, set, hint }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <Field label="Latitude" hint={hint}>
        <Input type="number" inputMode="decimal" step="any" min={-90} max={90} value={draft.lat} onChange={(e) => set({ lat: e.target.value })} placeholder="27.3364" />
      </Field>
      <Field label="Longitude">
        <Input type="number" inputMode="decimal" step="any" min={-180} max={180} value={draft.lng} onChange={(e) => set({ lng: e.target.value })} placeholder="-82.5307" />
      </Field>
    </div>
  )
}

/** @param {FormProps} props */
function RegionForm({ state, draft, set, record }) {
  const now = state.workspace.now
  const known = !draft.timezone || TIMEZONES.includes(draft.timezone) || ALL_ZONES.includes(draft.timezone)
  return (
    <>
      <Field label="Region name" required>
        <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" autoFocus placeholder="e.g. Sarasota Bay" />
      </Field>
      <Field label="Time zone" hint="Departures for fleets in this region are shown in this zone, with its label.">
        <Select value={draft.timezone} onChange={(e) => set({ timezone: e.target.value })}>
          {!record?.timezone && <option value="">The company’s · {state.workspace.timezone}</option>}
          {!known && <option value={draft.timezone}>{draft.timezone}</option>}
          <optgroup label="Common">
            {TIMEZONES.map((z) => (
              <option key={z} value={z}>
                {z} ({zoneLabel(now, z)})
              </option>
            ))}
          </optgroup>
          <optgroup label="Every zone">
            {ALL_ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </optgroup>
        </Select>
      </Field>
      <PointFields draft={draft} set={set} hint="The region’s default point: sunset is worked out here when a fleet’s home marina has no position." />
    </>
  )
}

/** @param {FormProps} props */
function MarinaForm({ state, draft, set, record }) {
  const regions = choosable(state.regions, draft.regionId)
  return (
    <>
      <Field label="Marina name" required>
        <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" autoFocus placeholder="e.g. Marina Jack, Sarasota" />
      </Field>
      <Field label="Region">
        <Select value={draft.regionId} onChange={(e) => set({ regionId: e.target.value })}>
          {!record?.regionId && <option value="">No region</option>}
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <PointFields draft={draft} set={set} hint="Sunset-anchored departures from this marina are worked out for this point." />
    </>
  )
}

/** @param {FormProps} props */
function FleetForm({ state, draft, set, record }) {
  const regions = choosable(state.regions, draft.regionId)
  const marinas = choosable(state.marinas, record?.homeMarinaId ?? null)
  const regionName = (/** @type {string | null} */ regionId) => state.regions.find((r) => r.id === regionId)?.name
  const gives = resolveFleet({ ...(record ?? {}), id: record?.id ?? '', regionId: draft.regionId || null, homeMarinaId: draft.homeMarinaId || null }, state)
  return (
    <>
      <div className={canStore('fleetCodes') ? 'grid grid-cols-[1fr_140px] gap-4 max-[600px]:grid-cols-1' : undefined}>
        <Field label="Fleet name" required>
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" autoFocus placeholder="e.g. Sarasota Sportfish" />
        </Field>
        {canStore('fleetCodes') && (
          <Field label="Code" hint="Short, unique.">
            <Input value={draft.code} onChange={(e) => set({ code: e.target.value })} maxLength={64} autoComplete="off" spellCheck={false} placeholder="e.g. SRQ" />
          </Field>
        )}
      </div>
      <Field label="Region">
        <Select value={draft.regionId} onChange={(e) => set({ regionId: e.target.value })}>
          {!record?.regionId && <option value="">No region</option>}
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <CheckList
        legend="Also operates in"
        options={choosable(state.regions, record?.otherRegionIds ?? [])
          .filter((r) => r.id !== draft.regionId)
          .map((r) => ({ id: r.id, label: r.name, sub: isArchived(r) ? 'Archived' : undefined }))}
        value={otherIds(draft.regionId || null, draft.otherRegionIds)}
        onChange={(next) => set({ otherRegionIds: next })}
        empty="Add another region in Regions to run this fleet in more than one."
        hint="One fleet across several operating areas, instead of a copy per area. Its time zone and sunset point still come from the region above. A new yacht in the fleet starts with all of these; yachts already in it keep their own."
      />
      <Field label="Home marina">
        <Select value={draft.homeMarinaId} onChange={(e) => set({ homeMarinaId: e.target.value })}>
          {!record?.homeMarinaId && <option value="">No home marina</option>}
          {marinas.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
              {regionName(m.regionId) ? ` · ${regionName(m.regionId)}` : ''}
              {isArchived(m) ? ' · archived' : ''}
            </option>
          ))}
        </Select>
      </Field>
      <p className="rounded-xl bg-accent-wash/45 px-4 py-3 text-[13px] text-ink-soft">
        Its yachts’ departures show in {gives.timezone} ({zoneLabel(state.workspace.now, gives.timezone)})
        {gives.timezoneFrom === 'company' ? ', the company’s zone' : ', from the region'}.{' '}
        {gives.coordinates
          ? `Sunset is worked out at ${formatCoordinates(gives.coordinates)}${gives.coordinatesFrom === 'region' ? ', the region’s default point' : ', the home marina'}.`
          : 'Sunset-anchored trips can’t be scheduled until the home marina or region has a position.'}
      </p>
    </>
  )
}

/** @param {FormProps} props */
function CategoryForm({ draft, set, record }) {
  return (
    <>
      <Field label="Category name" required>
        <Input
          value={draft.name}
          onChange={(e) => set({ name: e.target.value, ...(draft.slugEdited ? {} : { slug: toSlug(e.target.value) }) })}
          autoComplete="off"
          autoFocus
          placeholder="e.g. Luxury motor yacht"
        />
      </Field>
      {canStore('categoryDetails') && <CategoryDetails draft={draft} set={set} record={record} />}
    </>
  )
}

/** What only the sample workspace keeps about a category. @param {Pick<FormProps, 'draft' | 'set' | 'record'>} props */
function CategoryDetails({ draft, set, record }) {
  return (
    <>
      <Field label="Slug" hint="How the booking site’s filters and links name it. Unique.">
        <Input value={draft.slug} onChange={(e) => set({ slug: e.target.value, slugEdited: true })} autoComplete="off" spellCheck={false} className="font-mono text-[13px]" />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Hull">
          <Select value={draft.hullType} onChange={(e) => set({ hullType: e.target.value })}>
            {!record?.hullType && <option value="">Not set</option>}
            {HULL_TYPES.map((h) => (
              <option key={h.value} value={h.value}>
                {h.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Propulsion">
          <Select value={draft.propulsion} onChange={(e) => set({ propulsion: e.target.value })}>
            {!record?.propulsion && <option value="">Not set</option>}
            {PROPULSIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-[120px_1fr] gap-4">
        <Field label="Order" hint="Lowest first.">
          <Input type="number" inputMode="numeric" min={0} step={1} value={draft.displayOrder} onChange={(e) => set({ displayOrder: e.target.value })} />
        </Field>
        <Field label="Icon" hint="A name from the booking site’s icon set.">
          <Input value={draft.icon} onChange={(e) => set({ icon: e.target.value })} maxLength={64} autoComplete="off" spellCheck={false} placeholder="e.g. motor-yacht" />
        </Field>
      </div>
    </>
  )
}

/** @param {FormProps} props */
function AmenityForm({ draft, set, record }) {
  return (
    <>
      <Field label="Amenity name" required>
        <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" autoFocus placeholder="e.g. Snorkel gear" />
      </Field>
      {canStore('amenityDetails') && (
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Group" hint="Where it’s listed on a yacht’s profile.">
            <Select value={draft.group} onChange={(e) => set({ group: e.target.value })}>
              {!record?.group && <option value="">Not grouped</option>}
              {AMENITY_GROUPS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Icon" hint="A name from the booking site’s icon set.">
            <Input value={draft.icon} onChange={(e) => set({ icon: e.target.value })} maxLength={64} autoComplete="off" spellCheck={false} placeholder="e.g. snorkel" />
          </Field>
        </div>
      )}
      <Checkbox
        label="Customers can filter by it"
        description="On the booking site’s yacht search."
        checked={draft.filterable}
        onChange={(e) => set({ filterable: e.target.checked })}
      />
    </>
  )
}

/** @param {FormProps} props */
function PickupForm({ state, draft, set, record }) {
  const regions = choosable(state.regions, draft.regionId)
  return (
    <>
      <Field label="Pickup point name" required hint="As guests will see it when they choose where to be met.">
        <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" autoFocus placeholder="e.g. Ritz-Carlton beach dock" />
      </Field>
      <Field label="Region">
        <Select value={draft.regionId} onChange={(e) => set({ regionId: e.target.value })}>
          {!record?.regionId && <option value="">No region</option>}
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Address" hint="Where the guest goes. Up to 500 characters.">
        <Textarea rows={2} value={draft.address} maxLength={500} onChange={(e) => set({ address: e.target.value })} />
      </Field>
      <PointFields draft={draft} set={set} hint="Where the boat comes alongside, for directions." />
      <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
        <Field label="Pickup charge" hint="Added to a booking that’s met here. 0 for none.">
          <MoneyInput value={draft.surcharge} onChange={(e) => set({ surcharge: e.target.value })} placeholder="0" />
        </Field>
        <Field label="Time to get there · minutes" hint="From the home marina, 0 to 1,440.">
          <Input type="number" inputMode="numeric" min={0} max={1440} step={5} value={draft.travelMinutes} onChange={(e) => set({ travelMinutes: e.target.value })} />
        </Field>
      </div>
    </>
  )
}
