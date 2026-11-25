import { clockNow, commit, getState, newId } from './store'
import { entry, fail } from './audit'
import { del, get, patch, post } from './http'
import { deleteRefusal, isGone } from './refusals'
import { CONNECTED, canStore } from './source'
import { RESOURCE_KINDS, contentions, resourceUsers } from '../domain/resources'
import { checkOthers, choosable, fullSet, otherIds } from '../domain/fleetSetup'
import { apiInstant, formatCalendarDate } from '../domain/time'
import { slug, uniqueId } from '../lib/ids'
import { listJoin } from '../lib/text'

/**
 * Resources (PRD §11.3 Screen 26, SDD §4.8): the scarce things a charter
 * needs that are neither the boat nor a person — tenders, water toys, slips.
 * The Booking Engine's `/v2/admin/resources` when the console is connected.
 *
 * A resource can serve one region or every region. Connected, the API keeps
 * its name, kind, quantity, region and whether it's in use; its unit, the
 * turnaround it's tied up for after a trip, a staff note and units out of
 * service are the sample workspace's alone, and the connected console
 * doesn't offer them (`canStore('resourceDetails')`).
 *
 * Since November 2026 a resource can serve regions besides its home one
 * (`otherRegionIds`, the API's `region_ids` — the whole set, home first) and be
 * limited to some yachts (`yachtIds`). The two are checked together: with both,
 * a yacht must be on the list and operate in one of the regions; with
 * neither, it's the whole company's. The booking service applies that when it
 * prices and books; the console says it where the resource is set up.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['resources'][number]} Resource
 * @typedef {import('./audit').Result} Result
 */

const STALE = 'Someone else changed this after you opened it. Load the latest before saving.'
const isDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)

/**
 * @param {string} id
 * @param {(r: Resource, s: State) => Resource} update
 */
function updateResource(id, update) {
  commit((s) => ({ ...s, resources: s.resources.map((r) => (r.id === id ? update(r, s) : r)) }))
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, resources: { status, error } } }))
}

/** `archived` is the API's word for a resource taken out of the inventory. @param {any} r @param {Resource | null} [kept] */
const fromApi = (r, kept = null) => /** @type {Resource} */ ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  unit: kept?.unit ?? '',
  quantity: r.quantity_owned ?? 0,
  bufferMinutes: kept?.bufferMinutes ?? 0,
  status: r.status === 'archived' ? 'retired' : 'active',
  note: kept?.note ?? '',
  outOfService: kept?.outOfService ?? [],
  regionId: r.region_id ?? null,
  otherRegionIds: otherIds(r.region_id, r.region_ids),
  yachtIds: [...new Set(/** @type {string[]} */ (r.yacht_ids ?? []))].sort(),
  updatedAt: apiInstant(r.updated_at),
  audit: kept?.audit ?? [],
})

/** Read the inventory from the API, connected. */
export async function loadResources() {
  if (!CONNECTED || getState().sync.resources?.status === 'loading') return
  setSync('loading')
  const list = await get('/v2/admin/resources')
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.resources
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent the resources in a shape this console doesn’t read.')
  commit((s) => ({ ...s, resources: rows.map((r) => fromApi(r)), sync: { ...s.sync, resources: { status: 'ready', error: null } } }))
}

/**
 * Add or edit a resource. Its quantity can't drop below what upcoming trips
 * already hold at their busiest — record units out of service instead, which
 * flags the trips it leaves short.
 *
 * @param {string | null} id
 * @param {{
 *   name: string, kind: string, unit: string, quantity: number, bufferMinutes: number, note: string, regionId: string | null,
 *   otherRegionIds?: string[], yachtIds?: string[],
 * }} input
 * @param {string | null} [openedAt]
 * @returns {Promise<Result>}
 */
export async function saveResource(id, input, openedAt = null) {
  const s = getState()
  const current = id ? s.resources.find((r) => r.id === id) : null
  if (id && !current) return fail('This resource no longer exists.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  const name = input.name.trim()
  if (!name) return fail('Name the resource.')
  if (name.length > 255) return fail('Keep the name under 255 characters.')
  if (s.resources.some((r) => r.id !== id && r.name.trim().toLowerCase() === name.toLowerCase())) return fail(`There is already a resource called “${name}”.`)
  if (!RESOURCE_KINDS[/** @type {keyof typeof RESOURCE_KINDS} */ (input.kind)]) return fail('Choose what kind of resource it is.')
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 500) return fail('Quantity is a whole number from 1 to 500.')
  if (!Number.isInteger(input.bufferMinutes) || input.bufferMinutes < 0 || input.bufferMinutes > 480) return fail('Turnaround is between 0 and 480 minutes.')
  const regionId = input.regionId || null
  if (regionId && !choosable(s.regions, current?.regionId).some((r) => r.id === regionId)) return fail('Choose a region from the list.')
  // The API keeps a region once set: a resource can move region, not lose one.
  if (current?.regionId && !regionId) return fail('The region can’t be removed once it’s set — change it instead.')
  const otherRegionIds = otherIds(regionId, input.otherRegionIds ?? current?.otherRegionIds)
  const yachtIds = [...new Set(input.yachtIds ?? current?.yachtIds ?? [])].sort()
  const others = checkOthers(s.regions, otherRegionIds, current?.otherRegionIds ?? [], 'region')
  if (others) return fail(others)
  if (!regionId && otherRegionIds.length) return fail('Choose its home region first — the others are added to it.')
  if (yachtIds.some((y) => !s.yachts.some((x) => x.id === y))) return fail('Choose each yacht from the list.')
  if (current && input.quantity < current.quantity) {
    const trial = { ...s, resources: s.resources.map((r) => (r.id === id ? { ...r, quantity: input.quantity } : r)) }
    const short = contentions(trial).filter((c) => c.resource.id === id)
    const before = contentions(s).filter((c) => c.resource.id === id).length
    if (short.length > before) return fail(`${short[0].held} ${current.unit}s are booked ${short[0].when}. Keep at least ${short[0].held}, or record units out of service instead.`)
  }

  if (CONNECTED) {
    const body = { name, kind: input.kind, quantity_owned: input.quantity, region_id: regionId, region_ids: fullSet(regionId, otherRegionIds), yacht_ids: yachtIds }
    const was = current
      ? { name: current.name, kind: current.kind, quantity_owned: current.quantity, region_id: current.regionId, region_ids: fullSet(current.regionId, current.otherRegionIds), yacht_ids: [...(current.yachtIds ?? [])].sort() }
      : null
    const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b)
    const changes = was ? Object.fromEntries(Object.entries(body).filter(([k, v]) => !same(v, was[/** @type {keyof typeof was} */ (k)]))) : body
    // The regions are one set with the home in it: moving the home re-sends the set.
    if (was && 'region_id' in changes) changes.region_ids = body.region_ids
    if (current && !Object.keys(changes).length) return { ok: true, id: current.id }
    const saved = current ? await patch(`/v2/admin/resources/${current.id}`, changes) : await post('/v2/admin/resources', Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null)))
    if (!saved.ok) return saved
    const record = fromApi(saved.data, current)
    commit((st) => ({ ...st, resources: current ? st.resources.map((r) => (r.id === record.id ? record : r)) : [...st.resources, record] }))
    return { ok: true, id: record.id }
  }

  const at = clockNow()
  const record = { name, kind: input.kind, unit: input.unit.trim() || name.toLowerCase(), quantity: input.quantity, bufferMinutes: input.bufferMinutes, note: input.note.trim(), regionId, otherRegionIds, yachtIds }
  if (!current) {
    const newId_ = uniqueId(slug(name), s.resources.map((r) => r.id))
    commit((st) => ({ ...st, resources: [...st.resources, { id: newId_, ...record, status: 'active', outOfService: [], updatedAt: at, audit: [entry(st, 'Added to the inventory')] }] }))
    return { ok: true, id: newId_ }
  }
  updateResource(current.id, (r, st) => ({
    ...r,
    ...record,
    updatedAt: at,
    audit: [...r.audit, entry(st, current.quantity !== input.quantity ? `Quantity ${current.quantity} → ${input.quantity}` : 'Details updated')],
  }))
  return { ok: true, id: current.id }
}

/**
 * Retire a resource, or bring it back. Refused while a tour type, offering or
 * add-on still needs it. Connected, the API reports the offerings that stop
 * selling when it's archived — passed back as `warning`.
 *
 * @param {string} id
 * @param {{ status: 'active'|'retired', reason: string }} input
 * @returns {Promise<Result & { warning?: string }>}
 */
export async function setResourceStatus(id, { status, reason }) {
  const s = getState()
  const resource = s.resources.find((r) => r.id === id)
  if (!resource) return fail('This resource no longer exists.')
  if (resource.status === status) return { ok: true }
  if (status === 'retired') {
    if (canStore('resourceDetails') && !reason.trim()) return fail('Say why it’s retired.')
    const users = resourceUsers(s, id)
    const names = [...users.experiences.map((x) => x.name), ...users.addons.map((a) => a.name)]
    if (names.length || users.offerings.length) return fail(`${listJoin(names.length ? names : ['An offering'])} still ${names.length === 1 ? 'needs' : 'need'} it. Remove ${names.length === 1 ? 'that' : 'those'} first.`)
  }

  if (CONNECTED) {
    const saved = await patch(`/v2/admin/resources/${id}`, { status: status === 'retired' ? 'archived' : 'active' })
    if (!saved.ok) return saved
    updateResource(id, (r) => fromApi(saved.data, r))
    const affected = saved.data.affected_offerings?.length ?? 0
    return affected ? { ok: true, warning: `${affected} offering${affected === 1 ? '' : 's'} stopped selling — nothing booked was cancelled.` } : { ok: true }
  }

  updateResource(id, (r, st) => ({ ...r, status, updatedAt: clockNow(), audit: [...r.audit, entry(st, status === 'retired' ? 'Retired' : 'Back in the inventory', reason.trim() || undefined)] }))
  return { ok: true }
}

/**
 * What still uses a resource, as far as the console can see — the API's list:
 * a tour type's or offering's requirement, an add-on, or a trip it was put on.
 *
 * @param {State} s
 * @param {string} id
 * @returns {string[]}
 */
export function resourceUses(s, id) {
  const users = resourceUsers(s, id)
  const trips = s.bookings.filter((b) => (b.resources ?? []).some((r) => r.resourceId === id)).length
  const n = (/** @type {number} */ count, /** @type {string} */ one, /** @type {string} */ many) => (count ? `${count} ${count === 1 ? one : many}` : '')
  return [
    n(users.experiences.length + users.offerings.length, 'resource requirement', 'resource requirements'),
    n(users.addons.length, 'add-on', 'add-ons'),
    n(trips, 'trip it was put on', 'trips it was put on'),
  ].filter(Boolean)
}

/**
 * Delete a resource added by mistake. Only one nothing requires and no trip
 * was given (`resourceUses`); otherwise it's retired. Its other regions and
 * yachts go with it.
 *
 * @param {string} id
 * @returns {Promise<Result>}
 */
export async function deleteResource(id) {
  const s = getState()
  const resource = s.resources.find((r) => r.id === id)
  if (!resource) return fail('This resource no longer exists.')
  const uses = resourceUses(s, id)
  if (uses.length) return fail(`${resource.name} is still in use: ${uses.join(', ')}. Retire it instead.`)
  if (CONNECTED) {
    const gone = await del(`/v2/admin/resources/${id}`)
    if (!isGone(gone)) return deleteRefusal(/** @type {any} */ (gone), resource.name, 'Retire it instead.')
  }
  commit((st) => ({ ...st, resources: st.resources.filter((r) => r.id !== id) }))
  return { ok: true, id }
}

/**
 * Units away for repair or hire. Trips this leaves short are reported back —
 * they keep their allocation, and the screen shows the contention.
 *
 * @param {string} resourceId
 * @param {{ from: string, to: string, count: number, reason: string }} input
 * @returns {Result & { short?: number }}
 */
export function addOutOfService(resourceId, input) {
  if (!canStore('resourceDetails')) return fail('Units out of service aren’t kept by the booking service yet.')
  const s = getState()
  const resource = s.resources.find((r) => r.id === resourceId)
  if (!resource) return fail('This resource no longer exists.')
  if (!isDate(input.from) || !isDate(input.to) || input.to < input.from) return fail('Choose the first and last day it’s away.')
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > resource.quantity) return fail(`Between 1 and ${resource.quantity} ${resource.unit}s can be away.`)
  if (!input.reason.trim()) return fail('Say why — repair, hire, lost.')
  const before = contentions(s).filter((c) => c.resource.id === resourceId).length
  const record = { id: newId('oos'), from: input.from, to: input.to, count: input.count, reason: input.reason.trim() }
  updateResource(resourceId, (r, st) => ({
    ...r,
    outOfService: [...r.outOfService, record],
    updatedAt: clockNow(),
    audit: [...r.audit, entry(st, `${input.count} out of service · ${formatCalendarDate(input.from, 'medium')} – ${formatCalendarDate(input.to, 'medium')}`, input.reason.trim())],
  }))
  const after = contentions(getState()).filter((c) => c.resource.id === resourceId).length
  return { ok: true, id: record.id, short: Math.max(0, after - before) }
}

/** Units back early. @param {string} resourceId @param {string} oosId @returns {Result} */
export function endOutOfService(resourceId, oosId) {
  const s = getState()
  const resource = s.resources.find((r) => r.id === resourceId)
  const record = resource?.outOfService.find((o) => o.id === oosId)
  if (!resource || !record) return fail('This entry no longer exists.')
  updateResource(resourceId, (r, st) => ({
    ...r,
    outOfService: r.outOfService.filter((o) => o.id !== oosId),
    updatedAt: clockNow(),
    audit: [...r.audit, entry(st, `${record.count} back in service`)],
  }))
  return { ok: true }
}

/**
 * The departures drawing on a resource in a window, from the API — what a
 * departure the API calls short of it is competing with. Connected only; the
 * sample workspace works this out from its own bookings (`contentions`).
 *
 * @param {string} id
 * @param {string} from ISO instant
 * @param {string} to ISO instant
 * @returns {Promise<{ ok: true, departures: { id: string, startsAt: string, endsAt: string, quantity: number }[] } | { ok: false, error: string }>}
 */
export async function resourceUsage(id, from, to) {
  const r = await get(`/v2/admin/resources/${id}/usage`, { query: { from, to } })
  if (!r.ok) return r
  return {
    ok: true,
    departures: (r.data?.departures ?? []).map((/** @type {any} */ d) => ({ id: d.availability_id, startsAt: apiInstant(d.starts_at), endsAt: apiInstant(d.ends_at), quantity: d.quantity })),
  }
}
