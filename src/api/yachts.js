import { clockNow, commit, getState, newId } from './store'
import { entry, fail } from './audit'
import { del, get, patch, post, put, request } from './http'
import { fileProblem, form, galleryFromApi, galleryProblem, saveGallery } from './gallery'
import { CONNECTED, canStore } from './source'
import { saveCrewRules } from './crewRules'
import { flagBookings } from './fleet'
import { lookup } from '../domain/bookings'
import { nextStatuses, statusImpact, upcomingOn } from '../domain/fleet'
import { CERTIFICATE_KINDS, FUEL_POLICIES, GUEST_TEXT_LIMIT, blankSpecs, certificateLabel, guestCeiling, statusPhrase } from '../domain/yachts'
import { YACHT_STATUS } from '../domain/status'
import { checkOthers, choosable, fullSet, isTimeZone, otherIds, toSlug } from '../domain/fleetSetup'
import { deleteRefusal, isGone } from './refusals'
import { apiInstant, formatCalendarDate } from '../domain/time'

/**
 * Yacht profiles (PRD §11.3 Screens 3–4) — the hull, its specification,
 * photos, amenities and certificates, and its lifecycle. The Booking Engine's
 * `/v2/admin/yachts` and what hangs off it when the console is connected
 * (api/source.js); the store when it isn't.
 *
 * Each action checks the console's rules and the API's first — so a form can
 * say what's wrong without a round trip — then saves. Connected, the record
 * the API sends back is what the store keeps.
 *
 * Where the API has no place for something (out-of-service statuses, setup
 * and breakdown minutes, crew requirements, history, photo categories), the
 * connected console doesn't offer it: see `canStore`.
 *
 * The rule kept from the sample workspace (PRD §4 Principle 5): taking a hull
 * out of service never cancels, moves or deletes a booking — it raises a
 * re-accommodation task on each affected trip.
 *
 * Since November 2026 a yacht also operates in regions besides its home one
 * (`otherRegionIds`) and departs from marinas besides its home marina
 * (`otherMarinaIds`) — the API's `region_ids` and `marina_ids`, each the whole
 * set with the home first. A new yacht starts with its fleet's regions. These
 * say where it can be offered; they don't let it be in two places at once.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['yachts'][number]} YachtRecord
 * @typedef {YachtRecord['certificates'][number]} Certificate
 * @typedef {import('./audit').Result} Result
 * @typedef {Result & { discard?: boolean, warning?: string }} SaveResult
 */

/* ---------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------- */

/** Fleet pages a yacht's id would hide behind: /fleet/maintenance, /fleet/setup. */
const RESERVED = new Set(['maintenance', 'setup'])

/** What the API stores as a certificate's file. */
const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const DOCUMENT_MAX_MB = 25

const isWholeNumber = (/** @type {unknown} */ n) => Number.isInteger(n) && /** @type {number} */ (n) >= 0
const isDate = (/** @type {string} */ d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '')

/** @param {string} id */
const findYacht = (id) => getState().yachts.find((y) => y.id === id)

/**
 * @param {string} id
 * @param {(y: YachtRecord) => YachtRecord} update
 */
function updateYacht(id, update) {
  commit((s) => ({ ...s, yachts: s.yachts.map((y) => (y.id === id ? update(y) : y)) }))
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, yachts: { status, error } } }))
}

/** A slug that isn't taken yet — the sample workspace's ids. @param {State} s @param {string} name */
function sampleId(s, name) {
  const base = toSlug(name) || 'yacht'
  let id = base
  for (let n = 2; RESERVED.has(id) || s.yachts.some((y) => y.id === id); n++) id = `${base}-${n}`
  return id
}

/**
 * Why a fleet or category can't go on a yacht, or null. One that's archived
 * stays on a yacht that already has it, but can't be newly chosen.
 *
 * @param {State} s
 * @param {{ fleetId: string, categoryId: string }} input
 * @param {YachtRecord | null} y
 */
function placementProblem(s, input, y) {
  if (!choosable(s.fleets, y?.fleetId).some((f) => f.id === input.fleetId)) return 'Choose the fleet this yacht sails with.'
  if (!input.categoryId) return 'Choose a category.'
  if (!choosable(s.yachtCategories, y?.categoryId).some((c) => c.id === input.categoryId)) return 'Choose a category from the list.'
  return null
}

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

/** Specification fields, the console's name beside the API's (§4.3). */
const SPEC_FIELDS = /** @type {const} */ ([
  ['lengthFt', 'length_ft'], ['beamFt', 'beam_ft'], ['draftFt', 'draft_ft'], ['displacementLb', 'displacement_lb'], ['airDraftFt', 'air_draft_ft'],
  ['builder', 'builder'], ['model', 'model'], ['year', 'year_built'], ['refitYear', 'year_refit'], ['flagState', 'flag_state'],
  ['engineMake', 'engine_make'], ['engineCount', 'engine_count'], ['horsepower', 'horsepower_total'], ['fuel', 'fuel_type'],
  ['fuelCapacityGal', 'fuel_capacity_gal'], ['cruiseKnots', 'cruising_speed_kts'], ['maxKnots', 'max_speed_kts'], ['rangeNm', 'range_nm'],
  ['cabins', 'cabins'], ['berths', 'berths'], ['heads', 'heads'], ['showers', 'showers'], ['waterCapacityGal', 'water_capacity_gal'],
  ['insuredCapacity', 'insured_max_guests'], ['certifiedCapacity', 'uscg_certified_capacity'], ['minCrew', 'min_crew'],
  ['lifeJacketsAdult', 'life_jacket_count'], ['lifeJacketsChild', 'child_life_jacket_count'],
  ['fuelPolicy', 'fuel_policy'], ['smokingAllowed', 'smoking_allowed'], ['petsAllowed', 'pets_allowed'], ['shoesPolicy', 'shoes_policy'],
  ['accessibility', 'accessibility_notes'],
])

/** The API's specification as the console's — blanks where it states nothing. @param {any} spec */
function specsFromApi(spec) {
  const specs = /** @type {Record<string, any>} */ (blankSpecs())
  if (!spec) return /** @type {YachtRecord['specs']} */ (specs)
  for (const [mine, theirs] of SPEC_FIELDS) if (spec[theirs] !== null && spec[theirs] !== undefined) specs[mine] = spec[theirs]
  return /** @type {YachtRecord['specs']} */ (specs)
}

/**
 * The console's specification as the API takes it — the whole of it, since a
 * save replaces it. 0 and '' are "not stated", which the API spells null.
 *
 * @param {YachtRecord['specs']} specs
 * @param {string} hullId
 * @param {string} registration
 */
function specsToApi(specs, hullId, registration) {
  /** @type {Record<string, unknown>} */
  const body = { hull_id: hullId.trim() || null, registration_number: registration.trim() || null }
  for (const [mine, theirs] of SPEC_FIELDS) {
    const value = /** @type {Record<string, unknown>} */ (specs)[mine]
    body[theirs] = typeof value === 'boolean' ? value : value === 0 || value === '' || value === undefined ? null : value
  }
  return body
}

/** The guest limit the API derives from a specification: the lower of the limits it states (§4.3). @param {YachtRecord['specs']} specs */
const derivedCapacity = (specs) => Math.min(...[specs.insuredCapacity, specs.certifiedCapacity].filter((n) => n > 0)) || null

/** @param {any} block @returns {Certificate['file']} */
const fileFromApi = (block) => (block?.has_file ? { name: block.filename ?? 'Document', type: block.content_type ?? '', size: block.byte_size ?? 0 } : null)

/** @param {any} d @returns {Certificate} */
const certificateFromApi = (d) => ({
  id: d.id,
  kind: d.kind,
  reference: d.reference ?? '',
  issuer: d.issuing_body ?? '',
  mandatory: d.is_mandatory ?? true,
  issuedOn: d.issued_on ?? null,
  expires: d.expires_on ?? null,
  // The list doesn't say whether a file is attached; `loadCertificateFiles` asks when the tab opens.
  file: d.file ? fileFromApi(d.file) : undefined,
  createdAt: apiInstant(d.created_at),
})

/** @param {any[]} amenities @returns {YachtRecord['amenities']} */
const amenitiesFromApi = (amenities) => amenities.map((a) => ({ amenityId: a.amenity_id, quantity: a.quantity ?? null, note: a.note ?? '' }))

/** The yacht row's own fields. `archived` is the API's word for a hull it has retired. @param {any} row */
const rowFields = (row) => ({
  name: row.name,
  slug: row.slug ?? null,
  fleetId: row.fleet_id ?? null,
  categoryId: row.category_id ?? null,
  regionId: row.region_id ?? null,
  otherRegionIds: otherIds(row.region_id, row.region_ids),
  homeMarinaId: row.home_marina_id ?? null,
  otherMarinaIds: otherIds(row.home_marina_id, row.marina_ids),
  timezoneOverride: row.timezone ?? null,
  capacityMax: row.capacity_max_guests ?? null,
  status: row.status === 'archived' ? 'retired' : row.status,
})

/**
 * A yacht as the store keeps it, from the API's row and what hangs off it.
 *
 * @param {any} row
 * @param {any} spec null when it has none yet
 * @param {any[]} documents
 * @param {any[]} amenities
 * @param {any[]} media
 * @returns {YachtRecord}
 */
function yachtFromApi(row, spec, documents, amenities, media) {
  return /** @type {YachtRecord} */ ({
    id: row.id,
    ...rowFields(row),
    hullId: spec?.hull_id ?? '',
    registration: spec?.registration_number ?? '',
    specs: specsFromApi(spec),
    media: galleryFromApi(media, '/v2/yacht-media'),
    amenities: amenitiesFromApi(amenities),
    certificates: documents.map(certificateFromApi),
    crewRequirements: [],
    requireQualification: false,
    turnaround: { setupMinutes: null, breakdownMinutes: null, turnaroundMinutes: row.turnaround_minutes ?? 0 },
    audit: [],
  })
}

/* ---------------------------------------------------------------------------
   Loading
--------------------------------------------------------------------------- */

/** One yacht's specification, documents, amenities and photos. @param {any} row */
async function loadDetails(row) {
  const base = `/v2/admin/yachts/${row.id}`
  const [spec, documents, amenities, media] = await Promise.all([
    get(`${base}/specification`),
    get(`${base}/documents`),
    get(`${base}/amenities`),
    get(`${base}/media`),
  ])
  // A yacht with no specification yet answers "not found".
  if (!spec.ok && spec.code !== 'NOT_FOUND') return spec
  for (const r of [documents, amenities, media]) if (!r.ok) return r
  const lists = [documents.ok && documents.data?.documents, amenities.ok && amenities.data?.amenities, media.ok && media.data?.media]
  if (lists.some((l) => !Array.isArray(l))) return fail('The booking service sent a yacht in a shape this console doesn’t read.')
  return { ok: /** @type {const} */ (true), record: yachtFromApi(row, spec.ok ? spec.data : null, lists[0], lists[1], lists[2]) }
}

/**
 * Read every yacht and what hangs off it from the API, connected — once per
 * page load and again on "Try again". All of it or none of it: a fleet card
 * that says "insurance missing" because one call failed would be a lie.
 */
export async function loadYachts() {
  if (!CONNECTED || getState().sync.yachts?.status === 'loading') return
  setSync('loading')
  const list = await get('/v2/admin/yachts')
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.yachts
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent the yachts in a shape this console doesn’t read.')
  const details = await Promise.all(rows.map(loadDetails))
  const failed = details.find((d) => !d.ok)
  if (failed && !failed.ok) return setSync('error', failed.error)
  commit((s) => ({
    ...s,
    yachts: details.map((d) => /** @type {{ record: YachtRecord }} */ (d).record),
    sync: { ...s.sync, yachts: { status: 'ready', error: null } },
  }))
}

/* ---------------------------------------------------------------------------
   Yacht profiles
--------------------------------------------------------------------------- */

/**
 * Add a yacht as a draft (PRD §11.3 Screen 3 "Add yacht"). A draft is never
 * bookable; it becomes active only through the publish checklist. The API
 * needs the insured guest limit from the start — no offering may exceed it.
 *
 * @param {{ name: string, fleetId: string, categoryId: string, insuredCapacity: number, builder: string, model: string, lengthFt: number | null }} input
 * @returns {Promise<SaveResult>}
 */
export async function createYacht(input) {
  const s = getState()
  const name = input.name.trim()
  if (!name) return fail('Give the yacht a name.')
  if (name.length > 255) return fail('Keep the name under 255 characters.')
  if (s.yachts.some((y) => y.name.toLowerCase() === name.toLowerCase())) return fail(`There is already a yacht called ${name}.`)
  const misplaced = placementProblem(s, input, null)
  if (misplaced) return fail(misplaced)
  if (!Number.isInteger(input.insuredCapacity) || input.insuredCapacity < 1 || input.insuredCapacity > 500) {
    return fail('Enter the insured guest limit from the policy — a whole number from 1 to 500.')
  }
  if (input.lengthFt !== null && (!Number.isFinite(input.lengthFt) || input.lengthFt <= 0)) return fail('The length is a number of feet above 0.')

  const specs = {
    ...blankSpecs(),
    insuredCapacity: input.insuredCapacity,
    lengthFt: input.lengthFt ?? 0,
    builder: input.builder.trim(),
    model: input.model.trim(),
    minCrew: 1,
  }

  if (CONNECTED) {
    const created = await post('/v2/admin/yachts', { name, fleet_id: input.fleetId, category_id: input.categoryId, capacity_max_guests: input.insuredCapacity })
    if (!created.ok) return created
    const spec = await put(`/v2/admin/yachts/${created.data.id}/specification`, specsToApi(specs, '', ''))
    const record = yachtFromApi(created.data, spec.ok ? spec.data : null, [], [], [])
    commit((st) => ({ ...st, yachts: [...st.yachts, record] }))
    return spec.ok
      ? { ok: true, id: record.id }
      : { ok: true, id: record.id, warning: `${name} was added, but its specification didn’t save: ${spec.error}` }
  }

  const id = sampleId(s, name)
  /** @type {YachtRecord} */
  const record = {
    id,
    name,
    slug: id,
    fleetId: input.fleetId,
    categoryId: input.categoryId,
    hullId: '',
    registration: '',
    regionId: null,
    // As the API does, a new yacht starts with its fleet's other regions too.
    otherRegionIds: otherIds(null, s.fleets.find((f) => f.id === input.fleetId)?.otherRegionIds),
    homeMarinaId: null,
    otherMarinaIds: [],
    timezoneOverride: null,
    capacityMax: null,
    status: 'draft',
    specs,
    media: [],
    amenities: [],
    certificates: [],
    crewRequirements: [{ role: 'Captain', count: 1, aboveGuests: null }],
    requireQualification: true,
    turnaround: { setupMinutes: null, breakdownMinutes: null, turnaroundMinutes: null },
    audit: [entry(s, 'Draft profile created')],
  }
  commit((st) => ({ ...st, yachts: [...st.yachts, record] }))
  return { ok: true, id }
}

/**
 * @typedef {{
 *   name: string, slug: string, hullId: string, registration: string, categoryId: string, fleetId: string,
 *   regionId: string, homeMarinaId: string, timezoneOverride: string,
 *   otherRegionIds?: string[], otherMarinaIds?: string[],
 * }} IdentityInput
 */

/**
 * Save the Identity tab. The yacht row and, for the hull ID and registration,
 * its specification — two saves to the API, so a failure in the second says
 * what did save.
 *
 * @param {string} id
 * @param {IdentityInput} input
 * @returns {Promise<SaveResult>}
 */
export async function saveIdentity(id, input) {
  const s = getState()
  const y = findYacht(id)
  if (!y) return fail('This yacht no longer exists.')
  const name = input.name.trim()
  const slug = input.slug.trim()
  const hullId = input.hullId.trim()
  const registration = input.registration.trim()
  const regionId = input.regionId || null
  const homeMarinaId = input.homeMarinaId || null
  const timezoneOverride = input.timezoneOverride || null
  const otherRegionIds = otherIds(regionId, input.otherRegionIds ?? y.otherRegionIds)
  const otherMarinaIds = otherIds(homeMarinaId, input.otherMarinaIds ?? y.otherMarinaIds)
  if (!name) return fail('A yacht needs a name.')
  if (name.length > 255) return fail('Keep the name under 255 characters.')
  if (s.yachts.some((o) => o.id !== id && o.name.toLowerCase() === name.toLowerCase())) {
    return fail(`There is already a yacht called ${name}.`)
  }
  if (slug && toSlug(slug) !== slug) return fail('The slug is lower-case letters, numbers and hyphens — like sea-breeze.')
  if (slug && s.yachts.some((o) => o.id !== id && o.slug === slug)) return fail(`Another yacht already uses the slug ${slug}.`)
  if (hullId.length > 64 || registration.length > 64) return fail('Keep the hull ID and registration under 64 characters.')
  const misplaced = placementProblem(s, input, y)
  if (misplaced) return fail(misplaced)
  if (regionId && !choosable(s.regions, y.regionId).some((r) => r.id === regionId)) return fail('Choose a region from the list.')
  if (homeMarinaId && !choosable(s.marinas, y.homeMarinaId).some((m) => m.id === homeMarinaId)) return fail('Choose a home marina from the list.')
  if (timezoneOverride && !isTimeZone(timezoneOverride)) return fail('Choose a time zone from the list.')
  const others = checkOthers(s.regions, otherRegionIds, y.otherRegionIds ?? [], 'region') ?? checkOthers(s.marinas, otherMarinaIds, y.otherMarinaIds ?? [], 'marina')
  if (others) return fail(others)
  // The API keeps these once set: an edit can change them but not take them away.
  for (const [before, after, label] of /** @type {const} */ ([
    [y.slug, slug, 'The slug'],
    [y.regionId, regionId, 'The yacht’s own region'],
    [y.homeMarinaId, homeMarinaId, 'The yacht’s own home marina'],
    [y.timezoneOverride, timezoneOverride, 'The yacht’s own time zone'],
  ])) {
    if (before && !after) return fail(`${label} can’t be removed once it’s set — change it instead.`)
  }

  const before = lookup(s).yachts.get(id)
  const after = lookup({ ...s, yachts: s.yachts.map((x) => (x.id === id ? { ...x, fleetId: input.fleetId, regionId, homeMarinaId, timezoneOverride } : x)) }).yachts.get(id)
  if (before && after && after.timezone !== before.timezone && upcomingOn(s, id).length) {
    return fail(
      `${before.name} has upcoming bookings sold in ${before.timezone}. Changing its time zone would move their local times — rebook them first, or keep the zone.`,
    )
  }

  /** @type {[string, unknown, unknown, string][]} console field, before, after, the API's field */
  const fields = [
    ['name', y.name, name, 'name'],
    ['slug', y.slug, slug || null, 'slug'],
    ['fleetId', y.fleetId, input.fleetId, 'fleet_id'],
    ['categoryId', y.categoryId, input.categoryId, 'category_id'],
    ['regionId', y.regionId, regionId, 'region_id'],
    ['homeMarinaId', y.homeMarinaId, homeMarinaId, 'home_marina_id'],
    ['timezoneOverride', y.timezoneOverride, timezoneOverride, 'timezone'],
  ]
  const changed = fields.filter(([, was, now]) => was !== now)
  // Each set is the home plus the others, and is sent whole whenever either part moves.
  const regionsMoved = changed.some(([mine]) => mine === 'regionId') || otherRegionIds.join() !== otherIds(y.regionId, y.otherRegionIds).join()
  const marinasMoved = changed.some(([mine]) => mine === 'homeMarinaId') || otherMarinaIds.join() !== otherIds(y.homeMarinaId, y.otherMarinaIds).join()
  const papersChanged = hullId !== y.hullId || registration !== y.registration
  if (!changed.length && !regionsMoved && !marinasMoved && !papersChanged) return { ok: true }

  if (CONNECTED) {
    let row = null
    if (changed.length || regionsMoved || marinasMoved) {
      const body = {
        ...Object.fromEntries(changed.map(([, , now, theirs]) => [theirs, now])),
        ...(regionsMoved ? { region_ids: fullSet(regionId, otherRegionIds) } : {}),
        ...(marinasMoved ? { marina_ids: fullSet(homeMarinaId, otherMarinaIds) } : {}),
      }
      const saved = await patch(`/v2/admin/yachts/${id}`, body)
      if (!saved.ok) return saved
      row = saved.data
      const fromRow = rowFields(row)
      updateYacht(id, (x) => ({ ...x, ...fromRow, turnaround: { ...x.turnaround, turnaroundMinutes: row.turnaround_minutes ?? x.turnaround.turnaroundMinutes } }))
    }
    if (papersChanged) {
      const saved = await put(`/v2/admin/yachts/${id}/specification`, specsToApi(y.specs, hullId, registration))
      if (!saved.ok) {
        return row ? { ...saved, discard: true, error: `Everything else saved, but not the hull ID and registration: ${saved.error}` } : saved
      }
      updateYacht(id, (x) => ({ ...x, hullId: saved.data.hull_id ?? '', registration: saved.data.registration_number ?? '', specs: specsFromApi(saved.data) }))
    }
    return { ok: true }
  }

  const names = { name: `name ${y.name} → ${name}`, slug: 'slug', fleetId: 'fleet', categoryId: 'category', regionId: 'region', homeMarinaId: 'home marina', timezoneOverride: 'time zone' }
  const changes = [
    ...changed.map(([mine]) => names[/** @type {keyof typeof names} */ (mine)]),
    regionsMoved && !changed.some(([mine]) => mine === 'regionId') && 'other regions',
    marinasMoved && !changed.some(([mine]) => mine === 'homeMarinaId') && 'other marinas',
    hullId !== y.hullId && 'hull ID',
    registration !== y.registration && 'registration',
  ].filter(Boolean)
  updateYacht(id, (x) => ({
    ...x,
    name,
    slug: slug || null,
    hullId,
    registration,
    categoryId: input.categoryId,
    fleetId: input.fleetId,
    regionId,
    otherRegionIds,
    homeMarinaId,
    otherMarinaIds,
    timezoneOverride,
    audit: [...x.audit, entry(s, `Identity updated · ${changes.join(', ')}`)],
  }))
  return { ok: true }
}

/** Measurements: decimals, 0 for "not stated". */
const MEASURES = /** @type {const} */ (['lengthFt', 'beamFt', 'draftFt', 'airDraftFt', 'cruiseKnots', 'maxKnots'])
/** Counts: whole numbers, 0 for "not stated". */
const COUNTS = /** @type {const} */ ([
  'displacementLb', 'engineCount', 'horsepower', 'fuelCapacityGal', 'rangeNm', 'cabins', 'berths', 'heads', 'showers', 'waterCapacityGal',
  'insuredCapacity', 'certifiedCapacity', 'minCrew', 'lifeJacketsAdult', 'lifeJacketsChild',
])

/**
 * Save the Specifications tab. The guest ceiling cannot drop below a party
 * already booked — those guests were promised a seat. Connected, the API
 * also refuses one below an offering that sells above it, naming them.
 *
 * @param {string} id
 * @param {YachtRecord['specs']} specs
 * @returns {Promise<SaveResult>}
 */
export async function saveSpecifications(id, specs) {
  const s = getState()
  const y = findYacht(id)
  if (!y) return fail('This yacht no longer exists.')
  for (const key of COUNTS) if (!isWholeNumber(specs[key])) return fail('Counts must be whole numbers, zero or more.')
  for (const key of MEASURES) if (!Number.isFinite(specs[key]) || specs[key] < 0) return fail('Measurements must be numbers, zero or more.')
  for (const key of /** @type {const} */ (['year', 'refitYear'])) {
    if (specs[key] && (!Number.isInteger(specs[key]) || specs[key] < 1800 || specs[key] > 2100)) return fail('Years are between 1800 and 2100.')
  }
  if (specs.year && specs.refitYear && specs.refitYear < specs.year) return fail('A refit can’t be before the yacht was built.')
  if (specs.insuredCapacity > 500 || specs.certifiedCapacity > 500) return fail('Guest limits go up to 500.')
  if ([specs.builder, specs.model, specs.engineMake, specs.shoesPolicy].some((t) => t.trim().length > 255)) return fail('Keep text fields under 255 characters.')
  if (specs.flagState.trim().length > 64) return fail('Keep the flag state under 64 characters.')
  if ([specs.description, specs.guidelines].some((t) => t.trim().length > GUEST_TEXT_LIMIT)) {
    return fail(`Keep the description and guest guidelines under ${GUEST_TEXT_LIMIT} characters each.`)
  }
  if (specs.fuel.length > 32) return fail('Keep the fuel type under 32 characters.')
  if (specs.fuelPolicy !== null && !(specs.fuelPolicy in FUEL_POLICIES)) return fail('Choose a fuel policy from the list.')
  if (specs.maxKnots && specs.cruiseKnots > specs.maxKnots) return fail('Cruising speed can’t be above top speed.')
  if (y.status !== 'draft' && specs.insuredCapacity < 1) {
    return fail('A published yacht needs an insured guest limit. Take it out of service first if the policy has lapsed.')
  }
  const ceiling = guestCeiling({ ...y, specs }).value
  const lifeJackets = specs.lifeJacketsAdult + specs.lifeJacketsChild
  if (ceiling && lifeJackets && lifeJackets < ceiling + specs.minCrew) {
    return fail(`${lifeJackets} life jackets isn’t enough for ${ceiling} guests and ${specs.minCrew} crew.`)
  }
  const tooBig = upcomingOn(s, id).find((v) => v.guests > ceiling)
  if (tooBig && y.status !== 'draft') {
    return fail(
      `${tooBig.id} has ${tooBig.guests} guests on ${tooBig.dateLabel}. Reduce that party or rebook it before lowering the guest limit to ${ceiling}.`,
    )
  }
  const clean = {
    ...specs,
    builder: specs.builder.trim(),
    model: specs.model.trim(),
    engineMake: specs.engineMake.trim(),
    flagState: specs.flagState.trim(),
    shoesPolicy: specs.shoesPolicy.trim(),
    accessibility: specs.accessibility.trim(),
    description: specs.description.trim(),
    guidelines: specs.guidelines.trim(),
  }

  if (CONNECTED) {
    const saved = await put(`/v2/admin/yachts/${id}/specification`, specsToApi(clean, y.hullId, y.registration))
    if (!saved.ok) return saved
    const next = specsFromApi(saved.data)
    // The API sets the yacht's guest limit from what the specification states.
    updateYacht(id, (x) => ({ ...x, specs: next, capacityMax: derivedCapacity(next) ?? x.capacityMax }))
    return { ok: true }
  }

  const before = guestCeiling(y).value
  updateYacht(id, (x) => ({
    ...x,
    specs: clean,
    audit: [
      ...x.audit,
      entry(s, before !== ceiling ? `Specifications updated · guest limit ${before} → ${ceiling}` : 'Specifications updated'),
    ],
  }))
  return { ok: true }
}

/**
 * @typedef {import('../components/MediaEditor').Photo} Photo
 */

/**
 * Save the Media tab: exactly one hero, every photo described.
 *
 * Connected, the gallery is the API's: new photos upload, removed ones are
 * deleted, and captions, alt text, order and the hero are written to the
 * ones that stay — then the gallery is read back, so what shows is what the
 * API holds. If one step fails, the steps before it stand; the tab says so
 * and shows the gallery as it now is.
 *
 * @param {string} id
 * @param {Photo[]} media
 * @returns {Promise<SaveResult>}
 */
export async function saveMedia(id, media) {
  const s = getState()
  const y = findYacht(id)
  if (!y) return fail('This yacht no longer exists.')
  const problem = galleryProblem(media)
  if (problem) return fail(problem)

  if (!CONNECTED) {
    updateYacht(id, (x) => ({
      ...x,
      media: media.map((m) => ({ ...m, caption: m.caption.trim(), alt: m.alt.trim() })),
      audit: [...x.audit, entry(s, `Media updated · ${media.length} photo${media.length === 1 ? '' : 's'}`)],
    }))
    return { ok: true }
  }
  return saveGallery({
    before: y.media,
    media,
    list: `/v2/admin/yachts/${id}/media`,
    item: '/v2/admin/yacht-media',
    fileBase: '/v2/yacht-media',
    keep: (gallery) => updateYacht(id, (x) => ({ ...x, media: gallery })),
  })
}

/**
 * Save the Amenities tab. An amenity already on the yacht may stay after it's
 * archived; a newly added one must be in use (the API's rule). A quantity is
 * for counting — "2 paddleboards" — and blank otherwise.
 *
 * @param {string} id
 * @param {YachtRecord['amenities']} amenities
 * @returns {Promise<SaveResult>}
 */
export async function saveAmenities(id, amenities) {
  const s = getState()
  const y = findYacht(id)
  if (!y) return fail('This yacht no longer exists.')
  if (amenities.some((a) => a.quantity !== null && (!Number.isInteger(a.quantity) || a.quantity < 1))) return fail('Quantities start at 1, or stay blank.')
  if (amenities.some((a) => a.note.trim().length > 255)) return fail('Keep notes under 255 characters.')
  const offered = new Set(choosable(s.amenityVocabulary, y.amenities.map((a) => a.amenityId)).map((a) => a.id))
  if (amenities.some((a) => !offered.has(a.amenityId))) return fail('Choose amenities from the company’s list.')
  const clean = amenities.map((a) => ({ ...a, note: a.note.trim() }))

  if (CONNECTED) {
    const saved = await put(`/v2/admin/yachts/${id}/amenities`, {
      amenities: clean.map((a) => ({ amenity_id: a.amenityId, quantity: a.quantity, note: a.note || null })),
    })
    if (!saved.ok) return saved
    updateYacht(id, (x) => ({ ...x, amenities: amenitiesFromApi(saved.data?.amenities ?? []) }))
    return { ok: true }
  }

  updateYacht(id, (x) => ({
    ...x,
    amenities: clean,
    audit: [...x.audit, entry(s, `Amenities updated · ${amenities.length} listed`)],
  }))
  return { ok: true }
}

/**
 * Save the Crew requirements tab. Connected, they're the API's crew
 * requirements, line by line, and the API only ever offers crew checked out
 * on the yacht — so there's no switch for that.
 *
 * @param {string} id
 * @param {{ crewRequirements: YachtRecord['crewRequirements'], requireQualification: boolean }} input
 * @returns {Promise<SaveResult>}
 */
export async function saveCrewRequirements(id, { crewRequirements, requireQualification }) {
  const s = getState()
  const y = lookup(s).yachts.get(id)
  if (!y) return fail('This yacht no longer exists.')
  if (!crewRequirements.some((r) => r.role === 'Captain' && !r.aboveGuests && r.count >= 1)) {
    return fail('Every trip needs a captain. Keep at least one captain with no guest threshold.')
  }
  for (const r of crewRequirements) {
    if (!Number.isInteger(r.count) || r.count < 1 || r.count > 4) return fail(`${r.role}: between 1 and 4 people.`)
    if (r.aboveGuests !== null && (!Number.isInteger(r.aboveGuests) || r.aboveGuests < 1 || (y.capacity && r.aboveGuests >= y.capacity))) {
      return fail(`${r.role}: the guest threshold must be between 1 and ${Math.max(1, y.capacity - 1)}.`)
    }
  }
  const roles = crewRequirements.map((r) => `${r.role}:${r.aboveGuests ?? 0}`)
  if (new Set(roles).size !== roles.length) return fail('Each role and threshold can appear once — raise the count instead.')

  if (CONNECTED) return saveCrewRules('yacht', id, s.yachts.find((x) => x.id === id)?.crewRequirements ?? [], crewRequirements)

  updateYacht(id, (x) => ({
    ...x,
    crewRequirements,
    requireQualification,
    audit: [...x.audit, entry(s, 'Crew requirements updated')],
  }))
  return { ok: true }
}

/**
 * Save the Turnaround tab. `null` means "use the company default" — on the
 * sample workspace. Connected, the API keeps the turnaround only, as a value
 * of its own.
 *
 * @param {string} id
 * @param {YachtRecord['turnaround']} turnaround
 * @returns {Promise<SaveResult>}
 */
export async function saveTurnaround(id, turnaround) {
  const s = getState()
  const y = findYacht(id)
  if (!y) return fail('This yacht no longer exists.')
  for (const value of Object.values(turnaround)) {
    if (value !== null && (!isWholeNumber(value) || value > 240)) return fail('Use whole minutes between 0 and 240.')
  }

  if (CONNECTED) {
    const minutes = turnaround.turnaroundMinutes
    if (minutes === null) return fail('Enter the turnaround in minutes.')
    if (minutes === y.turnaround.turnaroundMinutes) return { ok: true }
    const saved = await patch(`/v2/admin/yachts/${id}`, { turnaround_minutes: minutes })
    if (!saved.ok) return saved
    updateYacht(id, (x) => ({ ...x, turnaround: { ...x.turnaround, turnaroundMinutes: saved.data.turnaround_minutes ?? minutes } }))
    return { ok: true }
  }

  updateYacht(id, (x) => ({
    ...x,
    turnaround,
    audit: [...x.audit, entry(s, 'Turnaround updated')],
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Lifecycle
--------------------------------------------------------------------------- */

/**
 * Move a yacht through its lifecycle (Screen 4 "Status & lifecycle").
 *
 * Leaving service flags every upcoming booking for re-accommodation and
 * nothing more; the offerings stay as they are and simply stop resolving.
 * Returning to service — or publishing a draft — is held to the publish
 * checklist. Connected, the API checks publishing too, and when a retired
 * hull stops offerings selling it says which — passed back as `warning`.
 *
 * @param {string} id
 * @param {{ status: keyof typeof YACHT_STATUS, reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function changeYachtStatus(id, { status, reason }) {
  const s = getState()
  const y = lookup(s).yachts.get(id)
  if (!y) return fail('This yacht no longer exists.')
  if (!nextStatuses(y.status).includes(status)) return fail(`${y.name} can’t move from ${YACHT_STATUS[y.status]} to ${YACHT_STATUS[status]}.`)
  const publishing = y.status === 'draft' && status === 'active'
  const reasoned = canStore('yachtHistory')
  if (reasoned && !publishing && !reason.trim()) return fail('Say why — it is recorded against the yacht and every affected booking.')

  const impact = statusImpact(s, y, status)
  if (impact.blocked) {
    return fail(`${y.name} isn’t ready to take bookings. ${impact.blocked.checks.filter((c) => !c.ok).map((c) => c.detail).join(' ')}`)
  }

  if (CONNECTED) {
    const saved = await patch(`/v2/admin/yachts/${id}`, { status })
    if (!saved.ok) return saved
    updateYacht(id, (x) => ({ ...x, ...rowFields(saved.data) }))
    const affected = saved.data.affected_offerings?.length ?? 0
    return affected
      ? { ok: true, warning: `${affected} offering${affected === 1 ? '' : 's'} stopped selling — nothing booked was cancelled.` }
      : { ok: true }
  }

  const label = YACHT_STATUS[status]
  const action = publishing ? 'Published · Draft → Active' : `Status changed · ${YACHT_STATUS[y.status]} → ${label}`
  commit((st) => {
    const bookings = impact.toFlag.length
      ? flagBookings(
          st,
          impact.toFlag.map((v) => v.id),
          `${y.name} is ${statusPhrase(status)}: ${reason.trim()}`,
          { type: 'yacht_status', id: y.id },
          `Re-accommodation task raised · ${y.name} ${statusPhrase(status)}`,
        )
      : st.bookings
    return {
      ...st,
      bookings,
      yachts: st.yachts.map((x) =>
        x.id === id ? { ...x, status, audit: [...x.audit, entry(st, action, reason.trim() || undefined)] } : x,
      ),
    }
  })
  return { ok: true }
}

/**
 * What keeps a draft yacht from being deleted, as far as the console can see —
 * the API's list (SDD §7.1): anything sold, scheduled, booked, blocked,
 * maintained, certified, photographed or crewed on it, or a resource limited
 * to it. Its specification, amenities and other regions and marinas go with
 * it. On the sample workspace a yacht's crew requirements are part of its
 * profile, so they don't count here; connected the booking service counts its
 * own.
 *
 * @param {State} s
 * @param {string} id
 * @returns {string[]} "2 offerings", "1 photo" — empty when nothing does
 */
export function yachtUses(s, id) {
  const y = s.yachts.find((x) => x.id === id)
  if (!y) return []
  const n = (/** @type {number} */ count, /** @type {string} */ one, /** @type {string} */ many) => (count ? `${count} ${count === 1 ? one : many}` : '')
  return [
    n(s.offerings.filter((o) => o.yachtId === id).length, 'offering', 'offerings'),
    n(s.slots.filter((x) => /** @type {any} */ (x).yachtId === id).length, 'departure', 'departures'),
    n(s.bookings.filter((b) => b.yachtId === id).length, 'booking', 'bookings'),
    n(s.blackouts.filter((b) => !(/** @type {any} */ (b).fleetWide) && b.yachtIds.includes(id)).length, 'blackout', 'blackouts'),
    n(s.maintenance.filter((m) => m.yachtId === id).length, 'maintenance window', 'maintenance windows'),
    n(s.serviceLog.filter((l) => l.yachtId === id).length, 'service log entry', 'service log entries'),
    n(y.certificates.length, 'certificate', 'certificates'),
    n(y.media.length, 'photo', 'photos'),
    n(s.crew.filter((c) => c.qualifications.some((q) => q.yachtId === id)).length, 'crew member checked out on it', 'crew members checked out on it'),
    n(s.resources.filter((r) => (/** @type {any} */ (r).yachtIds ?? []).includes(id)).length, 'resource limited to it', 'resources limited to it'),
  ].filter(Boolean)
}

/**
 * Delete a draft yacht added by mistake (`DELETE /admin/yachts/{id}`). Only a
 * draft, and only one nothing hangs off yet (`yachtUses`) — a yacht that has
 * sailed, or is set up to, is retired instead and its history kept.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function deleteYacht(id) {
  const s = getState()
  const y = findYacht(id)
  if (!y) return fail('This yacht no longer exists.')
  if (y.status !== 'draft') return fail(`Only a draft yacht can be deleted; ${y.name} is ${String(YACHT_STATUS[y.status]).toLowerCase()}. Retire it instead — its history stays readable.`)
  const uses = yachtUses(s, id)
  if (uses.length) return fail(`${y.name} is still in use: ${uses.join(', ')}. Remove those first, or retire it instead.`)
  if (CONNECTED) {
    const gone = await del(`/v2/admin/yachts/${id}`)
    if (!isGone(gone)) return deleteRefusal(/** @type {any} */ (gone), y.name, 'Remove those first, or retire it instead — its history stays readable.')
  }
  commit((st) => ({ ...st, yachts: st.yachts.filter((x) => x.id !== id) }))
  return { ok: true, id }
}

/* ---------------------------------------------------------------------------
   Certificates (§7.4)
--------------------------------------------------------------------------- */

/**
 * @typedef {{ kind: string, reference: string, issuer: string, mandatory: boolean, issuedOn: string, expires: string }} CertificateInput
 */

/** A kind as the API groups on it: "Flag state cert" → "flag_state_cert". @param {string} kind */
const kindKey = (kind) => (kind in CERTIFICATE_KINDS ? kind : toSlug(kind).replace(/-/g, '_'))

/** @param {CertificateInput} input @param {Certificate | null} before */
function certificateProblem(input, before) {
  const kind = kindKey(input.kind)
  if (!kind) return 'Say what the certificate is.'
  if (kind.length > 64) return 'Keep the kind under 64 characters.'
  if (input.reference.trim().length > 128) return 'Keep the number under 128 characters.'
  if (input.issuer.trim().length > 255) return 'Keep the issuer under 255 characters.'
  if (input.issuedOn && !isDate(input.issuedOn)) return 'Enter the issue date as a date.'
  if (input.expires && !isDate(input.expires)) return 'Enter the expiry date as a date.'
  if (input.issuedOn && input.expires && input.expires < input.issuedOn) return 'It can’t expire before it was issued.'
  // The API keeps a value once set; a certificate that was wrong is corrected, not blanked.
  if (before) {
    for (const [had, has, label] of /** @type {const} */ ([
      [before.reference, input.reference.trim(), 'The number'],
      [before.issuer, input.issuer.trim(), 'The issuer'],
      [before.issuedOn, input.issuedOn, 'The issue date'],
      [before.expires, input.expires, 'The expiry date'],
    ])) {
      if (had && !has) return `${label} can’t be removed once it’s set — correct it instead.`
    }
  }
  return null
}

/**
 * Record a certificate — a new one, or the renewal of one on file (a renewal
 * is a new certificate; the old one stays as history and stops counting). A
 * file is optional: PDF, JPEG or PNG, up to 25 MB.
 *
 * @param {string} yachtId
 * @param {CertificateInput} input
 * @param {File | null} file
 * @returns {Promise<SaveResult>}
 */
export async function addCertificate(yachtId, input, file) {
  const s = getState()
  const y = findYacht(yachtId)
  if (!y) return fail('This yacht no longer exists.')
  const problem = certificateProblem(input, null) ?? (file ? fileProblem(file, DOCUMENT_TYPES, DOCUMENT_MAX_MB, 'PDF, JPEG or PNG') : null)
  if (problem) return fail(problem)
  const kind = kindKey(input.kind)
  const fields = {
    kind,
    reference: input.reference.trim() || null,
    issuing_body: input.issuer.trim() || null,
    is_mandatory: input.mandatory,
    issued_on: input.issuedOn || null,
    expires_on: input.expires || null,
  }
  const label = certificateLabel(kind)

  if (CONNECTED) {
    const saved = file
      ? await post(`/v2/admin/yachts/${yachtId}/documents/upload`, form({ file, ...fields }))
      : await post(`/v2/admin/yachts/${yachtId}/documents`, Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null)))
    if (!saved.ok) return saved
    const record = { ...certificateFromApi(saved.data), file: saved.data.file ? fileFromApi(saved.data.file) : null }
    updateYacht(yachtId, (x) => ({ ...x, certificates: [...x.certificates, record] }))
    return { ok: true, id: record.id }
  }

  /** @type {Certificate} */
  const record = {
    id: newId(`${yachtId}-cert`),
    kind,
    reference: fields.reference ?? '',
    issuer: fields.issuing_body ?? '',
    mandatory: input.mandatory,
    issuedOn: fields.issued_on,
    expires: fields.expires_on,
    file: file ? { name: file.name, type: file.type, size: file.size, url: URL.createObjectURL(file) } : null,
    createdAt: clockNow(),
  }
  const renewed = y.certificates.some((c) => c.kind === kind)
  updateYacht(yachtId, (x) => ({
    ...x,
    certificates: [...x.certificates, record],
    audit: [...x.audit, entry(s, `${label} ${renewed ? 'renewed' : 'added'}${record.expires ? ` · expires ${formatCalendarDate(record.expires, 'medium')}` : ''}`)],
  }))
  return { ok: true, id: record.id }
}

/**
 * Correct a certificate's details — a typo in the number, the wrong date.
 * A renewal isn't a correction: record the new certificate instead.
 *
 * @param {string} yachtId
 * @param {string} certId
 * @param {CertificateInput} input
 * @returns {Promise<SaveResult>}
 */
export async function updateCertificate(yachtId, certId, input) {
  const s = getState()
  const y = findYacht(yachtId)
  const before = y?.certificates.find((c) => c.id === certId)
  if (!y || !before) return fail('This certificate no longer exists.')
  const problem = certificateProblem(input, before)
  if (problem) return fail(problem)
  const next = {
    kind: kindKey(input.kind),
    reference: input.reference.trim(),
    issuer: input.issuer.trim(),
    mandatory: input.mandatory,
    issuedOn: input.issuedOn || null,
    expires: input.expires || null,
  }
  /** @type {[keyof typeof next, string][]} */
  const fields = [['kind', 'kind'], ['reference', 'reference'], ['issuer', 'issuing_body'], ['mandatory', 'is_mandatory'], ['issuedOn', 'issued_on'], ['expires', 'expires_on']]
  const changed = fields.filter(([mine]) => next[mine] !== before[mine])
  if (!changed.length) return { ok: true, id: certId }

  if (CONNECTED) {
    const saved = await patch(`/v2/admin/yachts/${yachtId}/documents/${certId}`, Object.fromEntries(changed.map(([mine, theirs]) => [theirs, next[mine]])))
    if (!saved.ok) return saved
    updateYacht(yachtId, (x) => ({
      ...x,
      certificates: x.certificates.map((c) => (c.id === certId ? { ...certificateFromApi(saved.data), file: c.file } : c)),
    }))
    return { ok: true, id: certId }
  }

  updateYacht(yachtId, (x) => ({
    ...x,
    certificates: x.certificates.map((c) => (c.id === certId ? { ...c, ...next } : c)),
    audit: [...x.audit, entry(s, `${certificateLabel(next.kind)} corrected`)],
  }))
  return { ok: true, id: certId }
}

/**
 * Attach a scan to a certificate, or replace a bad one. PDF, JPEG or PNG, up
 * to 25 MB.
 *
 * @param {string} yachtId
 * @param {string} certId
 * @param {File} file
 * @returns {Promise<SaveResult>}
 */
export async function attachCertificateFile(yachtId, certId, file) {
  const s = getState()
  const cert = findYacht(yachtId)?.certificates.find((c) => c.id === certId)
  if (!cert) return fail('This certificate no longer exists.')
  const problem = fileProblem(file, DOCUMENT_TYPES, DOCUMENT_MAX_MB, 'PDF, JPEG or PNG')
  if (problem) return fail(problem)

  if (CONNECTED) {
    const saved = await put(`/v2/admin/yacht-documents/${certId}/file`, form({ file }))
    if (!saved.ok) return saved
    updateYacht(yachtId, (x) => ({ ...x, certificates: x.certificates.map((c) => (c.id === certId ? { ...c, file: fileFromApi(saved.data) } : c)) }))
    return { ok: true, id: certId }
  }

  if (cert.file?.url) URL.revokeObjectURL(cert.file.url)
  updateYacht(yachtId, (x) => ({
    ...x,
    certificates: x.certificates.map((c) => (c.id === certId ? { ...c, file: { name: file.name, type: file.type, size: file.size, url: URL.createObjectURL(file) } } : c)),
    audit: [...x.audit, entry(s, `${certificateLabel(cert.kind)} scan attached`)],
  }))
  return { ok: true, id: certId }
}

/**
 * Remove a certificate's scan and keep the record — an expired policy is
 * history worth keeping even once the paper is gone.
 *
 * @param {string} yachtId
 * @param {string} certId
 * @returns {Promise<SaveResult>}
 */
export async function removeCertificateFile(yachtId, certId) {
  const s = getState()
  const cert = findYacht(yachtId)?.certificates.find((c) => c.id === certId)
  if (!cert?.file) return fail('This certificate has no file to remove.')

  if (CONNECTED) {
    const removed = await del(`/v2/admin/yacht-documents/${certId}/file`)
    if (!removed.ok) return removed
  } else if (cert.file.url) {
    URL.revokeObjectURL(cert.file.url)
  }
  updateYacht(yachtId, (x) => ({
    ...x,
    certificates: x.certificates.map((c) => (c.id === certId ? { ...c, file: null } : c)),
    audit: CONNECTED ? x.audit : [...x.audit, entry(s, `${certificateLabel(cert.kind)} scan removed`)],
  }))
  return { ok: true, id: certId }
}

/**
 * Delete a certificate recorded by mistake — against the wrong yacht, or
 * twice — with its file. An expired certificate isn't a mistake: renew it, and
 * it stays as history. Connected: `DELETE /admin/yachts/{id}/documents/{doc}`
 * (since November 2026), which removes the stored file too.
 *
 * @param {string} yachtId
 * @param {string} certId
 * @returns {Promise<SaveResult>}
 */
export async function deleteCertificate(yachtId, certId) {
  const s = getState()
  const cert = findYacht(yachtId)?.certificates.find((c) => c.id === certId)
  if (!cert) return fail('This certificate no longer exists.')
  if (CONNECTED) {
    const gone = await del(`/v2/admin/yachts/${yachtId}/documents/${certId}`)
    if (!isGone(gone)) return deleteRefusal(/** @type {any} */ (gone), 'This certificate', '')
  } else if (cert.file?.url) {
    URL.revokeObjectURL(cert.file.url)
  }
  updateYacht(yachtId, (x) => ({
    ...x,
    certificates: x.certificates.filter((c) => c.id !== certId),
    audit: CONNECTED ? x.audit : [...x.audit, entry(s, `${certificateLabel(cert.kind)} deleted${cert.reference ? ` · ${cert.reference}` : ''}`)],
  }))
  return { ok: true, id: certId }
}

/**
 * Connected, ask which of a yacht's certificates have a file — the list
 * doesn't say. Called when the Certificates tab opens; asks once per
 * certificate.
 *
 * @param {string} yachtId
 */
export async function loadCertificateFiles(yachtId) {
  if (!CONNECTED) return
  const unknown = findYacht(yachtId)?.certificates.filter((c) => c.file === undefined) ?? []
  if (!unknown.length) return
  const answers = await Promise.all(unknown.map((c) => get(`/v2/admin/yacht-documents/${c.id}/file-info`)))
  /** @type {Map<string, Certificate['file']>} */
  const files = new Map()
  answers.forEach((r, i) => {
    if (r.ok) files.set(unknown[i].id, fileFromApi(r.data))
  })
  if (!files.size) return
  updateYacht(yachtId, (x) => ({ ...x, certificates: x.certificates.map((c) => (files.has(c.id) ? { ...c, file: files.get(c.id) } : c)) }))
}

/**
 * A URL a browser can show the certificate's file at. Connected, the file
 * needs the tenant header, so it's fetched and handed back as an object URL —
 * the caller revokes it when done.
 *
 * @param {Certificate} cert
 * @returns {Promise<{ ok: true, url: string, revoke: boolean } | { ok: false, error: string }>}
 */
export async function certificateFileUrl(cert) {
  if (!CONNECTED) return cert.file?.url ? { ok: true, url: cert.file.url, revoke: false } : fail('This certificate has no file.')
  const r = await request('GET', `/v2/admin/yacht-documents/${cert.id}/file`, { as: 'blob' })
  if (!r.ok) return r
  return { ok: true, url: URL.createObjectURL(r.data), revoke: true }
}
