import { clockNow, commit, getState } from './store'
import { fail } from './audit'
import { del, get, patch, post } from './http'
import { CONNECTED } from './source'
import { deleteRefusal, isGone } from './refusals'
import {
  DELETE_INSTEAD, checkAmenity, checkArchiveFleet, checkCategory, checkDeleteSetup, checkFleet, checkMarina, checkPickup, checkRegion, fullSet, isArchived, otherIds,
} from '../domain/fleetSetup'
import { money } from '../domain/money'
import { apiInstant } from '../domain/time'
import { slug, uniqueId } from '../lib/ids'

/**
 * Fleet setup's actions (PRD §11.3 Screen 3): regions, marinas, fleets, yacht
 * categories, amenities and pickup points — the Booking Engine's
 * `/v2/admin/regions`, `/marinas`, `/fleets`, `/yacht-categories`,
 * `/amenities` and `/pickup-locations`. The first module that reads and
 * writes the API when the console is connected (api/source.js).
 *
 * Connected, `loadFleetSetup` reads all four lists, and a save goes to the API
 * first: the record it sends back is what the store keeps, so the screen shows
 * what was saved rather than what was meant. On the sample workspace the same
 * rules run (domain/fleetSetup.js) and the record goes straight to the store.
 *
 * A save sends only what changed. The API keeps no audit trail for these
 * records and takes no actor on them, so neither does this module.
 *
 * A fleet's regions are its home (`region_id`) and, since November 2026, the
 * others it also operates in. The API reads and writes the whole set as
 * `region_ids`, home first — so whenever either changes, both are sent.
 *
 * `deleteSetup` removes a record made by mistake. The API refuses (409) while
 * anything points at it; archiving is the way out then.
 *
 * @typedef {import('./audit').Result} Result
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('../domain/fleetSetup').Coordinates} Coordinates
 * @typedef {'region' | 'marina' | 'fleet' | 'category' | 'amenity' | 'pickup'} Kind
 */

/** @param {number | null | undefined} lat @param {number | null | undefined} lng @returns {Coordinates | null} */
const point = (lat, lng) => (lat === null || lat === undefined || lng === null || lng === undefined ? null : { lat, lng })

/** Trimmed, and null when empty — the API's "not set". @param {string | null | undefined} text */
const text = (text) => text?.trim() || null

/** A reference record's status and dates, as the store keeps them. @param {any} r */
const kept = (r) => ({
  status: r.status ?? 'active',
  createdAt: apiInstant(r.created_at),
  updatedAt: apiInstant(r.updated_at),
})

/**
 * Each resource once: where it lives, how its rows read, what a save sends,
 * and the rule a save must pass.
 */
const KINDS = {
  region: {
    collection: /** @type {const} */ ('regions'),
    path: '/v2/admin/regions',
    list: 'regions',
    noun: 'region',
    /** @param {any} r */
    fromApi: (r) => ({ id: r.id, name: r.name, timezone: r.timezone ?? null, coordinates: point(r.default_latitude, r.default_longitude), ...kept(r) }),
    /** @param {any} x */
    clean: (x) => ({ name: x.name.trim(), timezone: text(x.timezone), coordinates: x.coordinates ?? null }),
    /** @param {any} x */
    toApi: (x) => ({ name: x.name, timezone: x.timezone, default_latitude: x.coordinates?.lat ?? null, default_longitude: x.coordinates?.lng ?? null }),
    check: checkRegion,
  },
  marina: {
    collection: /** @type {const} */ ('marinas'),
    path: '/v2/admin/marinas',
    list: 'marinas',
    noun: 'marina',
    /** @param {any} r */
    fromApi: (r) => ({ id: r.id, name: r.name, regionId: r.region_id ?? null, coordinates: point(r.latitude, r.longitude), archivedAt: apiInstant(r.archived_at) ?? null, ...kept(r) }),
    /** @param {any} x */
    clean: (x) => ({ name: x.name.trim(), regionId: x.regionId || null, coordinates: x.coordinates ?? null }),
    /** @param {any} x */
    toApi: (x) => ({ name: x.name, region_id: x.regionId, latitude: x.coordinates?.lat ?? null, longitude: x.coordinates?.lng ?? null }),
    check: checkMarina,
  },
  fleet: {
    collection: /** @type {const} */ ('fleets'),
    path: '/v2/admin/fleets',
    list: 'fleets',
    noun: 'fleet',
    /** @param {any} r */
    fromApi: (r) => ({
      id: r.id, name: r.name, code: r.code ?? null, regionId: r.region_id ?? null, otherRegionIds: otherIds(r.region_id, r.region_ids),
      homeMarinaId: r.home_marina_id ?? null, operatingSeasonId: r.operating_season_id ?? null, archivedAt: apiInstant(r.archived_at) ?? null, ...kept(r),
    }),
    /** @param {any} x */
    clean: (x) => ({
      name: x.name.trim(), code: text(x.code), regionId: x.regionId || null, otherRegionIds: otherIds(x.regionId || null, x.otherRegionIds),
      homeMarinaId: x.homeMarinaId || null,
    }),
    /** @param {any} x */
    toApi: (x) => ({ name: x.name, code: x.code, region_id: x.regionId, region_ids: fullSet(x.regionId, x.otherRegionIds), home_marina_id: x.homeMarinaId }),
    check: checkFleet,
  },
  category: {
    collection: /** @type {const} */ ('yachtCategories'),
    path: '/v2/admin/yacht-categories',
    list: 'yacht_categories',
    noun: 'category',
    /** @param {any} r */
    fromApi: (r) => ({
      id: r.id, name: r.name, slug: r.slug ?? null, hullType: r.hull_type ?? null, propulsion: r.propulsion ?? null,
      displayOrder: r.display_order ?? 0, icon: r.icon ?? null, archivedAt: apiInstant(r.archived_at) ?? null, ...kept(r),
    }),
    /** @param {any} x */
    clean: (x) => ({ name: x.name.trim(), slug: text(x.slug), hullType: x.hullType || null, propulsion: x.propulsion || null, displayOrder: x.displayOrder, icon: text(x.icon) }),
    /** @param {any} x */
    toApi: (x) => ({ name: x.name, slug: x.slug, hull_type: x.hullType, propulsion: x.propulsion, display_order: x.displayOrder, icon: x.icon }),
    check: checkCategory,
  },
  amenity: {
    collection: /** @type {const} */ ('amenityVocabulary'),
    path: '/v2/admin/amenities',
    list: 'amenities',
    noun: 'amenity',
    /** @param {any} r */
    fromApi: (r) => ({
      id: r.id, name: r.name, group: r.amenity_group ?? null, icon: r.icon ?? null, filterable: r.is_filterable ?? true,
      archivedAt: apiInstant(r.archived_at) ?? null, ...kept(r),
    }),
    /** @param {any} x */
    clean: (x) => ({ name: x.name.trim(), group: x.group || null, icon: text(x.icon), filterable: Boolean(x.filterable) }),
    /** @param {any} x */
    toApi: (x) => ({ name: x.name, amenity_group: x.group, icon: x.icon, is_filterable: x.filterable }),
    check: checkAmenity,
  },
  pickup: {
    collection: /** @type {const} */ ('pickups'),
    path: '/v2/admin/pickup-locations',
    list: 'pickup_locations',
    noun: 'pickup point',
    /** @param {any} r */
    fromApi: (r) => ({
      id: r.id, name: r.name, regionId: r.region_id ?? null, address: r.address ?? '', coordinates: point(r.latitude, r.longitude),
      surcharge: money(r.surcharge_cents ?? 0), travelMinutes: r.travel_time_minutes ?? 0,
      ...kept(r), status: r.is_active === false ? 'archived' : 'active',
    }),
    /** @param {any} x */
    clean: (x) => ({
      name: x.name.trim(), regionId: x.regionId || null, address: x.address.trim(), coordinates: x.coordinates ?? null,
      surcharge: x.surcharge, travelMinutes: x.travelMinutes,
    }),
    /** @param {any} x */
    toApi: (x) => ({
      name: x.name, region_id: x.regionId, address: x.address || null, latitude: x.coordinates?.lat ?? null, longitude: x.coordinates?.lng ?? null,
      surcharge_cents: x.surcharge.amount_cents, travel_time_minutes: x.travelMinutes,
    }),
    check: checkPickup,
    // The API keeps a pickup point's state as a flag, not a status.
    /** @param {'active' | 'archived'} status */
    statusBody: (status) => ({ is_active: status === 'active' }),
  },
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, fleetSetup: { status, error } } }))
}

/**
 * Read all six lists from the API, connected — once per page load, and
 * again on "Try again". The lists land together or not at all, so a fleet is
 * never shown without the region and marina it points at.
 */
export async function loadFleetSetup() {
  if (!CONNECTED || getState().sync.fleetSetup?.status === 'loading') return
  setSync('loading')
  const kinds = Object.values(KINDS)
  const results = await Promise.all(kinds.map((k) => get(k.path)))
  const failed = results.find((r) => !r.ok)
  if (failed && !failed.ok) return setSync('error', failed.error)
  const lists = results.map((r, i) => (r.ok ? r.data?.[kinds[i].list] : null))
  if (lists.some((l) => !Array.isArray(l))) return setSync('error', 'The booking service sent fleet setup in a shape this console doesn’t read.')
  commit((s) => ({
    ...s,
    ...Object.fromEntries(kinds.map((k, i) => [k.collection, lists[i].map(k.fromApi)])),
    sync: { ...s.sync, fleetSetup: { status: 'ready', error: null } },
  }))
}

/** Add a record to its list, or replace the one with its id. @param {keyof State} collection @param {{ id: string }} record */
function put(collection, record) {
  commit((s) => {
    const list = /** @type {{ id: string }[]} */ (s[collection])
    const next = list.some((r) => r.id === record.id) ? list.map((r) => (r.id === record.id ? record : r)) : [...list, record]
    return { ...s, [collection]: next }
  })
}

/**
 * Create a record (no id) or save changes to one.
 *
 * @param {Kind} kind
 * @param {string | null} id
 * @param {any} raw the form's values: see the `…Input` types in domain/fleetSetup.js
 * @returns {Promise<Result>}
 */
export async function saveSetup(kind, id, raw) {
  const k = KINDS[kind]
  const s = getState()
  /** @type {any} */
  const before = id ? (s[k.collection].find((r) => r.id === id) ?? null) : null
  if (id && !before) return fail(`This ${k.noun} no longer exists.`)
  const input = k.clean(raw)
  const problem = k.check(s, input, before)
  if (problem) return fail(problem)

  const body = k.toApi(input)
  /** @type {Record<string, unknown>} */
  const was = before ? k.toApi(before) : {}
  // Lists (a fleet's regions) are compared by what's in them, not by identity.
  const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => (Array.isArray(a) || Array.isArray(b) ? JSON.stringify(a ?? []) === JSON.stringify(b ?? []) : a === b)
  const changes = before ? Object.fromEntries(Object.entries(body).filter(([key, value]) => !same(value, was[key]))) : body
  // The API takes a fleet's regions as one set with the home in it: moving the home re-sends the set.
  if (before && kind === 'fleet' && ('region_id' in changes || 'region_ids' in changes)) Object.assign(changes, { region_id: body.region_id, region_ids: body.region_ids })
  if (before && !Object.keys(changes).length) return { ok: true, id: before.id }

  if (CONNECTED) {
    const saved = before ? await patch(`${k.path}/${before.id}`, changes) : await post(k.path, body)
    if (!saved.ok) return saved
    put(k.collection, k.fromApi(saved.data))
    return { ok: true, id: saved.data.id }
  }

  const now = clockNow()
  const record = before
    ? { ...before, ...input, updatedAt: now }
    : {
        ...input,
        ...(kind === 'fleet' ? { operatingSeasonId: null } : {}),
        id: uniqueId(slug(input.name), s[k.collection].map((r) => r.id)),
        status: 'active',
        ...(kind === 'region' || kind === 'pickup' ? {} : { archivedAt: null }),
        createdAt: now,
        updatedAt: now,
      }
  put(k.collection, record)
  return { ok: true, id: record.id }
}

/**
 * Archive a record, or bring one back. Archived, it stays on whatever already
 * points at it but can't be newly chosen. A fleet can't be archived while
 * yachts are in it — the API refuses that too, naming them.
 *
 * @param {Kind} kind
 * @param {string} id
 * @param {boolean} archived
 * @returns {Promise<Result>}
 */
export async function setArchived(kind, id, archived) {
  const k = KINDS[kind]
  const s = getState()
  /** @type {any} */
  const before = s[k.collection].find((r) => r.id === id)
  if (!before) return fail(`This ${k.noun} no longer exists.`)
  if (isArchived(before) === archived) return { ok: true, id }
  if (archived && kind === 'fleet') {
    const problem = checkArchiveFleet(s, id)
    if (problem) return fail(problem)
  }
  const status = archived ? 'archived' : 'active'

  if (CONNECTED) {
    const saved = await patch(`${k.path}/${id}`, 'statusBody' in k ? k.statusBody(status) : { status })
    if (!saved.ok) return saved
    put(k.collection, k.fromApi(saved.data))
    return { ok: true, id }
  }

  const now = clockNow()
  put(k.collection, { ...before, status, ...('archivedAt' in before ? { archivedAt: archived ? now : null } : {}), updatedAt: now })
  return { ok: true, id }
}

/**
 * Delete a region, marina, fleet, category, amenity or pickup point made by
 * mistake. Only one nothing points at — otherwise it's archived. Connected,
 * the booking service decides: it counts what still uses the record, and a
 * pickup point's bookings are only known to it.
 *
 * @param {Kind} kind
 * @param {string} id
 * @returns {Promise<Result>}
 */
export async function deleteSetup(kind, id) {
  const k = KINDS[kind]
  /** @type {any} */
  const before = getState()[k.collection].find((r) => r.id === id)
  if (!before) return fail(`This ${k.noun} no longer exists.`)
  const problem = checkDeleteSetup(getState(), kind, id, before.name)
  if (problem) return fail(problem)
  if (CONNECTED) {
    const gone = await del(`${k.path}/${id}`)
    if (!isGone(gone)) return deleteRefusal(/** @type {import('./http').HttpFailure} */ (gone), before.name, DELETE_INSTEAD[kind])
  }
  commit((s) => ({ ...s, [k.collection]: /** @type {{ id: string }[]} */ (s[k.collection]).filter((r) => r.id !== id) }))
  return { ok: true, id }
}
