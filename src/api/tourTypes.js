import { commit, getState } from './store'
import { entry, fail } from './audit'
import { del, get, patch, post } from './http'
import { CONNECTED, canStore } from './source'
import { saveCrewRules } from './crewRules'
import { galleryFromApi, galleryProblem, saveGallery } from './gallery'
import { crewProblem, requirementsProblem } from './catalog'
import { money } from '../domain/money'
import { lookup } from '../domain/bookings'
import { BASIS, MODES, QUESTION_TYPES, draftFromFamily, experienceReadiness } from '../domain/experiences'
import { FAMILIES } from '../domain/families'
import { choosable } from '../domain/fleetSetup'
import { noticeWords } from '../domain/addons'
import { EXPERIENCE_STATUS } from '../domain/status'
import { RETIRE_INSTEAD, eligibility, experienceDeleteProblem, nextExperienceStatuses, upcomingOnOffering } from '../domain/catalog'
import { refusalSentence } from '../domain/removal'
import { apiInstant } from '../domain/time'
import { listJoin } from '../lib/text'
import { slug, uniqueId } from '../lib/ids'

/**
 * Tour types (PRD §11.3 Screens 6–7, SDD §3.5, §5) — the experience
 * builder's actions. The Booking Engine's `/v2/admin/tour-types` and what
 * hangs off it — variants, photos, the add-ons it offers, the resources it
 * takes — when the console is connected (api/source.js); the store when not.
 *
 * Each action checks the console's rules and the API's first, then saves.
 * A tab that takes several calls says, if one fails, what had saved, and the
 * tour type is read back so the form starts again from what the API holds
 * (`discard: true`).
 *
 * Where the API has no place for something — a pricing basis and default
 * rate (it prices on rate cards), questions, documents, a weather policy,
 * pausing, crew — the connected console doesn't offer it (`canStore`). Its
 * cutoff and minimum lead time both close online sales before a departure,
 * so the console shows the stricter as one "minimum notice" and saves both.
 *
 * Two promises are kept either way. Nothing a customer already bought changes
 * when a tour type does, and stopping sales never cancels anything (PRD §4
 * Principle 5).
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['experiences'][number]} Experience
 * @typedef {Experience['addons'][number]} AddonLink
 * @typedef {import('./audit').Result & { id?: string, discard?: boolean, warning?: string }} SaveResult
 */

const isCount = (/** @type {unknown} */ n, min = 0) => Number.isInteger(n) && /** @type {number} */ (n) >= min
const isTime = (/** @type {unknown} */ t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)

/** Up to 30 days, the API's longest trip. */
const MAX_MINUTES = 43200

/** @param {string} id */
const findExperience = (id) => getState().experiences.find((x) => x.id === id)

/**
 * @param {string} id
 * @param {(x: Experience) => Experience} update
 */
function updateExperience(id, update) {
  commit((s) => ({ ...s, experiences: s.experiences.map((x) => (x.id === id ? update(x) : x)) }))
}

/** @param {Experience} record */
function keep(record) {
  // Its crew lines are the crew module's, read beside it — they stay.
  commit((s) => ({
    ...s,
    experiences: s.experiences.some((x) => x.id === record.id)
      ? s.experiences.map((x) => (x.id === record.id ? { ...record, crewRequirements: x.crewRequirements } : x))
      : [...s.experiences, record],
  }))
}

/** Upcoming live bookings of an experience, across every yacht. @param {State} s @param {string} experienceId */
function upcomingOnExperience(s, experienceId) {
  return lookup(s)
    .offeringList.filter((o) => o.experienceId === experienceId)
    .flatMap((o) => upcomingOnOffering(s, o.id))
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
}

/** What a failed step of a several-call save says, and whether the form starts again. @param {string} error @param {boolean} wrote */
const partial = (error, wrote) => /** @type {SaveResult} */ ({ ok: false, error: wrote ? `${error} The changes before it were saved — the tab shows the tour type as it now is.` : error, discard: wrote })

/** Only the entries of `body` that differ from `was`. @param {Record<string, unknown>} body @param {Record<string, unknown>} was */
const changed = (body, was) => Object.fromEntries(Object.entries(body).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k])))

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

const TOUR_TYPES = '/v2/admin/tour-types'
const links = (/** @type {string} */ id) => `/v2/admin/catalog/tour-types/${id}/add-ons`

/** @param {any} v */
const variantFromApi = (v) => ({
  id: v.id,
  label: v.label,
  durationMinutes: v.duration_minutes,
  startFrom: v.start_band_from ?? null,
  startTo: v.start_band_to ?? null,
  priceModifierPercent: 0,
  minGuests: v.min_party_size ?? null,
})

/** @param {any} l @returns {AddonLink} */
const linkFromApi = (l) => ({
  addonId: l.add_on_id,
  priceOverride: l.price_override_cents === null || l.price_override_cents === undefined ? null : money(l.price_override_cents),
  required: Boolean(l.is_required),
  preselected: Boolean(l.is_default),
  maxQuantity: l.max_quantity_override ?? null,
  leadMinutes: l.lead_time_override_minutes ?? null,
})

/** A link's terms as the API takes them. @param {AddonLink} l */
const linkToApi = (l) => ({
  is_required: l.required,
  is_default: l.required || l.preselected,
  price_override_cents: l.priceOverride?.amount_cents ?? null,
  max_quantity_override: l.maxQuantity,
  lead_time_override_minutes: l.leadMinutes,
})

/**
 * A tour type as the store keeps it, from the API's row and what hangs off
 * it. What the API doesn't keep is filled with "none".
 *
 * @param {any} row @param {any[]} variants @param {any[]} media @param {any[]} addOns @param {any[]} requirements
 * @returns {Experience}
 */
function tourTypeFromApi(row, variants, media, addOns, requirements) {
  return /** @type {Experience} */ ({
    id: row.id,
    name: row.name,
    family: row.family ?? '',
    status: row.status === 'archived' ? 'retired' : row.status,
    basis: 'per_charter',
    minimumGuests: null,
    defaultCapacity: row.default_capacity ?? 1,
    defaultPrice: null,
    cancellationPolicyId: row.cancellation_policy_id ?? null,
    depositPolicyId: row.deposit_policy_id ?? null,
    weatherPolicyId: null,
    durationMinutes: row.duration_minutes,
    variants: [...variants].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(variantFromApi),
    mode: row.charter_mode ?? 'exclusive',
    setupMinutes: row.setup_minutes ?? 0,
    breakdownMinutes: row.breakdown_minutes ?? 0,
    minTurnaroundMinutes: row.min_turnaround_minutes ?? 0,
    crewRequirements: [],
    resourceRequirements: requirements.map((r) => ({ id: r.id, resourceId: r.resource_id, quantity: r.quantity ?? 1, per: 'booking', mandatory: r.is_mandatory ?? true })),
    damageHold: null,
    summary: '',
    description: row.description ?? '',
    itinerary: '',
    media: galleryFromApi(media, '/v2/tour-type-media'),
    addons: addOns.filter((l) => l.status === 'active').map(linkFromApi),
    // Add-ons it no longer offers. Offering one again re-activates the API's link rather than adding a second.
    retiredAddonIds: addOns.filter((l) => l.status !== 'active').map((l) => l.add_on_id),
    documents: { agreement: false, waiver: false, briefing: false },
    questions: [],
    bookingWindowDays: row.booking_window_days ?? 120,
    cutoffMinutes: Math.max(row.cutoff_minutes ?? 0, row.min_lead_time_minutes ?? 0),
    onlineBooking: true,
    eligibleCategoryIds: row.eligible_category_ids ?? [],
    minAge: null,
    safetyNotes: '',
    publishedAt: apiInstant(row.published_at),
    audit: [],
  })
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, tourTypes: { status, error } } }))
}

/* ---------------------------------------------------------------------------
   Loading
--------------------------------------------------------------------------- */

/** One tour type's variants, photos and add-on links. @param {any} row @param {any[]} requirements */
async function loadDetails(row, requirements) {
  const [variants, media, addOns] = await Promise.all([get(`${TOUR_TYPES}/${row.id}/variants`), get(`${TOUR_TYPES}/${row.id}/media`), get(links(row.id))])
  for (const r of [variants, media, addOns]) if (!r.ok) return r
  const lists = [variants.ok && variants.data?.variants, media.ok && media.data?.media, addOns.ok && addOns.data?.add_ons]
  if (lists.some((l) => !Array.isArray(l))) return fail('The booking service sent a tour type in a shape this console doesn’t read.')
  const own = requirements.filter((r) => r.tour_type_id === row.id)
  return { ok: /** @type {const} */ (true), record: tourTypeFromApi(row, lists[0], lists[1], lists[2], own) }
}

/**
 * Read every tour type and what hangs off it, connected — once per page load
 * and on "Try again". All of it or none: a checklist that says "no photo"
 * because one call failed would be a lie.
 */
export async function loadTourTypes() {
  if (!CONNECTED || getState().sync.tourTypes?.status === 'loading') return
  setSync('loading')
  const [list, requirements] = await Promise.all([get(TOUR_TYPES), get('/v2/admin/resource-requirements')])
  for (const r of [list, requirements]) if (!r.ok) return setSync('error', r.error)
  const rows = list.ok ? list.data?.tour_types : null
  const needs = requirements.ok ? requirements.data?.resource_requirements : null
  if (!Array.isArray(rows) || !Array.isArray(needs)) return setSync('error', 'The booking service sent the tour types in a shape this console doesn’t read.')
  const details = await Promise.all(rows.map((row) => loadDetails(row, needs)))
  const failed = details.find((d) => !d.ok)
  if (failed && !failed.ok) return setSync('error', failed.error)
  commit((s) => ({
    ...s,
    experiences: details.map((d) => /** @type {{ record: Experience }} */ (d).record),
    sync: { ...s.sync, tourTypes: { status: 'ready', error: null } },
  }))
}

/** Read one tour type back and keep it — after a save that took several calls. @param {string} id */
async function reload(id) {
  const [row, requirements] = await Promise.all([get(`${TOUR_TYPES}/${id}`), get('/v2/admin/resource-requirements', { query: { tour_type_id: id } })])
  if (!row.ok || !requirements.ok || !Array.isArray(requirements.data?.resource_requirements)) return
  const loaded = await loadDetails(row.data, requirements.data.resource_requirements)
  if (loaded.ok) keep(/** @type {{ record: Experience }} */ (loaded).record)
}

/* ---------------------------------------------------------------------------
   Creating
--------------------------------------------------------------------------- */

/**
 * Start a tour type from one of the nine families (PRD §13.11). It is a draft
 * until the publish checklist passes. Connected, the family's length, mode,
 * buffers, window and variants go to the API; its policies don't — the
 * company's own library is chosen from on the Commercial tab.
 *
 * @param {{ family: keyof typeof FAMILIES, name: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function createExperience({ family, name }) {
  const s = getState()
  const clean = name.trim()
  if (!FAMILIES[family]) return fail('Choose what kind of experience this is.')
  if (!clean) return fail('Give the experience a name.')
  if (clean.length > 255) return fail('Keep the name under 255 characters.')
  if (s.experiences.some((x) => x.name.toLowerCase() === clean.toLowerCase())) return fail(`There is already an experience called ${clean}.`)

  if (!CONNECTED) {
    const id = uniqueId(slug(clean), s.experiences.map((x) => x.id))
    const record = { ...draftFromFamily(s, family, clean, id), audit: [entry(s, `Draft created from the ${FAMILIES[family].label} family`)] }
    commit((st) => ({ ...st, experiences: [...st.experiences, record] }))
    return { ok: true, id }
  }

  const t = draftFromFamily(s, family, clean, '')
  const created = await post(TOUR_TYPES, {
    name: clean,
    family,
    duration_minutes: t.durationMinutes,
    // The booking service sells whole yachts only (it refuses `shared`), so a new trip is private whatever its family suggests.
    charter_mode: 'exclusive',
    default_capacity: Math.min(t.defaultCapacity, 500),
    setup_minutes: t.setupMinutes ?? 0,
    breakdown_minutes: t.breakdownMinutes ?? 0,
    min_turnaround_minutes: t.minTurnaroundMinutes ?? 0,
    booking_window_days: Math.min(t.bookingWindowDays, 1095),
    cutoff_minutes: t.cutoffMinutes,
    min_lead_time_minutes: t.cutoffMinutes,
    eligible_category_ids: t.eligibleCategoryIds.length ? t.eligibleCategoryIds : null,
    status: 'draft',
  })
  if (!created.ok) return created
  const id = created.data.id
  const variants = []
  for (const [i, v] of t.variants.entries()) {
    const made = await post(`${TOUR_TYPES}/${id}/variants`, { label: v.label, duration_minutes: v.durationMinutes, start_band_from: v.startFrom, start_band_to: v.startTo, min_party_size: v.minGuests, sort_order: i })
    if (!made.ok) {
      keep(tourTypeFromApi(created.data, variants, [], [], []))
      return { ok: true, id, warning: `its ${v.label} variant didn’t save: ${made.error}` }
    }
    variants.push(made.data)
  }
  keep(tourTypeFromApi(created.data, variants, [], [], []))
  return { ok: true, id }
}

/* ---------------------------------------------------------------------------
   Commercial
--------------------------------------------------------------------------- */

/**
 * Save the Commercial tab: basis, default capacity and rate, terms.
 * Connected, it's the capacity and the two policies — pricing lives on the
 * API's rate cards.
 *
 * @param {string} id
 * @param {Pick<Experience, 'basis' | 'minimumGuests' | 'defaultCapacity' | 'defaultPrice' | 'cancellationPolicyId' | 'depositPolicyId'> & { damageHold?: import('../domain/money').Money | null }} input
 * @returns {Promise<SaveResult>}
 */
export async function saveCommercial(id, input) {
  const s = getState()
  const x = findExperience(id)
  if (!x) return fail('This experience no longer exists.')
  const pricing = canStore('tourTypePricing')
  if (pricing && !BASIS[/** @type {keyof typeof BASIS} */ (input.basis)]) return fail('Choose how this experience is priced.')
  if (pricing && input.basis === 'per_person_min' && !isCount(input.minimumGuests, 2)) return fail('Set the minimum number of guests billed — at least 2.')
  if (!isCount(input.defaultCapacity, 1) || input.defaultCapacity > 500) return fail('Default capacity is a whole number of guests, from 1 to 500.')
  if (pricing && input.defaultPrice && !(input.defaultPrice.amount_cents > 0)) return fail('Enter a default rate above zero, or leave it blank.')
  if (canStore('damageHold') && input.damageHold && !(input.damageHold.amount_cents > 0)) return fail('Enter a damage hold above zero, or leave it blank for none.')
  // An archived policy can stay where it already is, but not be newly chosen.
  const cancellations = choosable(s.cancellationPolicies, x.cancellationPolicyId)
  const deposits = choosable(s.depositPolicies, x.depositPolicyId)
  if (input.cancellationPolicyId || !CONNECTED || x.status === 'published') {
    if (!cancellations.some((p) => p.id === input.cancellationPolicyId)) return fail('Choose a cancellation policy from the library.')
  }
  if (input.depositPolicyId || !CONNECTED || x.status === 'published') {
    if (!deposits.some((p) => p.id === input.depositPolicyId)) return fail('Choose a deposit policy from the library.')
  }
  if (x.cancellationPolicyId && !input.cancellationPolicyId) return fail('The cancellation policy can’t be removed once it’s set — choose another instead.')
  if (x.depositPolicyId && !input.depositPolicyId) return fail('The deposit policy can’t be removed once it’s set — choose another instead.')

  const offerings = lookup(s).offeringList.filter((o) => o.experienceId === id)
  if (pricing && !input.defaultPrice) {
    const inheriting = offerings.filter((o) => o.status === 'active' && !o.priceOverride)
    if (inheriting.length) {
      return fail(`${listJoin(inheriting.map((o) => o.yacht.name))} sell${inheriting.length === 1 ? 's' : ''} at this default rate. Give ${inheriting.length === 1 ? 'that offering' : 'those offerings'} their own rate first, or keep a default.`)
    }
  }
  for (const o of offerings.filter((o) => o.capacityOverride === null)) {
    const seats = Math.min(input.defaultCapacity, o.yacht.capacity)
    const tooBig = upcomingOnOffering(s, o.id).find((v) => v.guests > seats)
    if (tooBig) {
      return fail(`${tooBig.id} has ${tooBig.guests} guests on ${o.yacht.name} (${tooBig.dateLabel}). Set that offering’s own capacity, or rebook the party, before lowering the default to ${input.defaultCapacity}.`)
    }
  }

  if (CONNECTED) {
    const changes = changed(
      { default_capacity: input.defaultCapacity, cancellation_policy_id: input.cancellationPolicyId, deposit_policy_id: input.depositPolicyId },
      { default_capacity: x.defaultCapacity, cancellation_policy_id: x.cancellationPolicyId, deposit_policy_id: x.depositPolicyId },
    )
    if (!Object.keys(changes).length) return { ok: true }
    const saved = await patch(`${TOUR_TYPES}/${id}`, changes)
    if (!saved.ok) return saved
    updateExperience(id, (e) => ({ ...e, defaultCapacity: saved.data.default_capacity, cancellationPolicyId: saved.data.cancellation_policy_id ?? null, depositPolicyId: saved.data.deposit_policy_id ?? null }))
    return { ok: true }
  }

  const changes = [
    input.basis !== x.basis && `basis ${BASIS[/** @type {keyof typeof BASIS} */ (x.basis)].label.toLowerCase()} → ${BASIS[/** @type {keyof typeof BASIS} */ (input.basis)].label.toLowerCase()}`,
    input.defaultCapacity !== x.defaultCapacity && `capacity ${x.defaultCapacity} → ${input.defaultCapacity}`,
    (input.defaultPrice?.amount_cents ?? null) !== (x.defaultPrice?.amount_cents ?? null) && 'default rate',
    input.cancellationPolicyId !== x.cancellationPolicyId && 'cancellation policy',
    input.depositPolicyId !== x.depositPolicyId && 'deposit policy',
    input.minimumGuests !== x.minimumGuests && 'minimum guests',
    input.damageHold !== undefined && (input.damageHold?.amount_cents ?? null) !== (x.damageHold?.amount_cents ?? null) && 'damage hold',
  ].filter(Boolean)
  if (!changes.length) return { ok: true }

  updateExperience(id, (e) => ({
    ...e,
    basis: input.basis,
    minimumGuests: input.basis === 'per_person_min' ? input.minimumGuests : null,
    defaultCapacity: input.defaultCapacity,
    defaultPrice: input.defaultPrice ? money(input.defaultPrice.amount_cents) : null,
    cancellationPolicyId: input.cancellationPolicyId,
    depositPolicyId: input.depositPolicyId,
    damageHold: input.damageHold === undefined ? (e.damageHold ?? null) : input.damageHold ? money(input.damageHold.amount_cents) : null,
    audit: [...e.audit, entry(s, `Commercial settings updated · ${changes.join(', ')}`)],
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Operational
--------------------------------------------------------------------------- */

/**
 * Why a tour type's variants can't be saved, or null. Connected, a start band
 * or a minimum party the API holds can be changed but not taken away.
 *
 * @param {Experience} x
 * @param {Experience['variants']} variants
 */
function variantsProblem(x, variants) {
  const labels = variants.map((v) => v.label.trim().toLowerCase())
  if (labels.some((l) => !l)) return 'Every variant needs a name — “Morning”, “6 hours”.'
  if (variants.some((v) => v.label.trim().length > 64)) return 'Keep variant names under 64 characters.'
  if (new Set(labels).size !== labels.length) return 'Two variants have the same name.'
  for (const v of variants) {
    if (!isCount(v.durationMinutes, 15) || v.durationMinutes > MAX_MINUTES) return `${v.label}: the length is between 15 minutes and 30 days.`
    if (Boolean(v.startFrom) !== Boolean(v.startTo)) return `${v.label}: give both ends of the start band, or neither.`
    if (v.startFrom && (!isTime(v.startFrom) || !isTime(v.startTo) || v.startFrom >= /** @type {string} */ (v.startTo))) return `${v.label}: the start band runs from an earlier time to a later one.`
    if (canStore('tourTypePricing') && (!Number.isFinite(v.priceModifierPercent) || v.priceModifierPercent < -90 || v.priceModifierPercent > 300)) return `${v.label}: the price change is between −90% and +300%.`
    if (v.minGuests !== null && (!isCount(v.minGuests, 1) || v.minGuests > 500)) return `${v.label}: the minimum party is a whole number from 1 to 500.`
    const before = CONNECTED && v.id ? x.variants.find((b) => b.id === v.id) : null
    if (before?.startFrom && !v.startFrom) return `${v.label}: the start band can’t be removed once it’s set — change it instead.`
    if (before && before.minGuests !== null && v.minGuests === null) return `${v.label}: the minimum party can’t be removed once it’s set — change it instead.`
  }
  return null
}

/**
 * Save the Operational tab: length and variants, mode, buffers, crew and
 * resources.
 *
 * Bookings already made keep their times and length; a variant still used by
 * an upcoming booking can't be removed, and a tour type with upcoming
 * bookings can't switch between private and shared.
 *
 * @param {string} id
 * @param {Pick<Experience, 'durationMinutes' | 'variants' | 'mode' | 'setupMinutes' | 'breakdownMinutes' | 'minTurnaroundMinutes' | 'crewRequirements' | 'resourceRequirements'>} input
 * @returns {Promise<SaveResult>}
 */
export async function saveOperational(id, input) {
  const s = getState()
  const x = findExperience(id)
  if (!x) return fail('This experience no longer exists.')
  if (!isCount(input.durationMinutes, 15) || input.durationMinutes > MAX_MINUTES) return fail('The trip lasts between 15 minutes and 30 days.')
  if (!MODES[/** @type {keyof typeof MODES} */ (input.mode)]) return fail('Choose private or shared.')
  // Since November 2026 the booking service sells whole yachts only: a shared trip already on file keeps its guests, but nothing becomes shared.
  if (CONNECTED && input.mode === 'shared' && x.mode !== 'shared') return fail('The booking service sells whole yachts only, so this trip stays private.')
  const variants = variantsProblem(x, input.variants)
  if (variants) return fail(variants)
  for (const key of /** @type {const} */ (['setupMinutes', 'breakdownMinutes', 'minTurnaroundMinutes'])) {
    const value = input[key]
    if (value !== null && (!isCount(value) || value > 1440)) return fail('Setup, breakdown and turnaround are whole minutes between 0 and 1,440.')
  }
  const crew = crewProblem(input.crewRequirements)
  if (crew) return fail(crew)
  const resources = requirementsProblem(s, input.resourceRequirements ?? [])
  if (resources) return fail(resources)

  const upcoming = upcomingOnExperience(s, id)
  if (input.mode !== x.mode && upcoming.length) {
    return fail(`${upcoming.length} upcoming booking${upcoming.length === 1 ? ' was' : 's were'} sold as ${MODES[/** @type {keyof typeof MODES} */ (x.mode)].label.toLowerCase()}. Create a separate ${MODES[/** @type {keyof typeof MODES} */ (input.mode)].label.toLowerCase()} experience instead.`)
  }
  const kept = new Set(input.variants.map((v) => v.id).filter(Boolean))
  const dropped = x.variants.filter((v) => !kept.has(v.id))
  const inUse = dropped.map((v) => ({ v, b: upcoming.find((u) => u.booking.variantId === v.id) })).find((d) => d.b)
  if (inUse?.b) return fail(`${inUse.b.id} is booked as ${inUse.v.label} on ${inUse.b.dateLabel}. Keep that variant until it has sailed.`)

  if (CONNECTED) {
    const saved = await saveOperationalToApi(x, input, dropped)
    if (!saved.ok) return saved
    // Its crew lines are the API's crew requirements, saved line by line after the rest.
    const crew = await saveCrewRules('tour_type', id, x.crewRequirements ?? [], input.crewRequirements)
    return crew.ok ? saved : { ...crew, error: `The rest was saved, but not the crew: ${crew.error}`, discard: true }
  }

  const taken = input.variants.map((v) => v.id).filter(Boolean)
  const saved = input.variants.map((v) => {
    const vid = v.id || uniqueId(slug(v.label), taken)
    if (!v.id) taken.push(vid)
    return { ...v, id: vid, label: v.label.trim(), startFrom: v.startFrom || null, startTo: v.startTo || null }
  })
  updateExperience(id, (e) => ({
    ...e,
    durationMinutes: input.durationMinutes,
    variants: saved,
    mode: input.mode,
    setupMinutes: input.setupMinutes,
    breakdownMinutes: input.breakdownMinutes,
    minTurnaroundMinutes: input.minTurnaroundMinutes,
    crewRequirements: input.crewRequirements,
    resourceRequirements: input.resourceRequirements ?? e.resourceRequirements ?? [],
    audit: [...e.audit, entry(s, 'Operational settings updated')],
  }))
  return { ok: true }
}

/**
 * The Operational tab, connected: the tour type's own fields, then its
 * variants (removed, changed, added), then its resources — and the tour type
 * read back, whatever happened.
 *
 * @param {Experience} x
 * @param {Parameters<typeof saveOperational>[1]} input
 * @param {Experience['variants']} dropped
 * @returns {Promise<SaveResult>}
 */
async function saveOperationalToApi(x, input, dropped) {
  let wrote = false
  /** @param {string | null} error */
  const finish = async (error) => {
    if (wrote) await reload(x.id)
    return error ? partial(error, wrote) : /** @type {SaveResult} */ ({ ok: true })
  }

  const own = changed(
    {
      duration_minutes: input.durationMinutes,
      charter_mode: input.mode,
      setup_minutes: input.setupMinutes ?? 0,
      breakdown_minutes: input.breakdownMinutes ?? 0,
      min_turnaround_minutes: input.minTurnaroundMinutes ?? 0,
    },
    {
      duration_minutes: x.durationMinutes,
      charter_mode: x.mode,
      setup_minutes: x.setupMinutes ?? 0,
      breakdown_minutes: x.breakdownMinutes ?? 0,
      min_turnaround_minutes: x.minTurnaroundMinutes ?? 0,
    },
  )
  if (Object.keys(own).length) {
    const saved = await patch(`${TOUR_TYPES}/${x.id}`, own)
    if (!saved.ok) return finish(saved.error)
    wrote = true
  }

  // Removed first, so a label freed by one can be taken by another.
  for (const v of dropped) {
    const removed = await del(`/v2/admin/tour-type-variants/${v.id}`)
    if (!removed.ok) return finish(`${v.label}: ${removed.error}`)
    wrote = true
  }
  for (const [index, v] of input.variants.entries()) {
    const body = { label: v.label.trim(), duration_minutes: v.durationMinutes, start_band_from: v.startFrom || null, start_band_to: v.startTo || null, min_party_size: v.minGuests, sort_order: index }
    const before = v.id ? x.variants.find((b) => b.id === v.id) : null
    if (!before) {
      const made = await post(`${TOUR_TYPES}/${x.id}/variants`, body)
      if (!made.ok) return finish(`${body.label}: ${made.error}`)
      wrote = true
      continue
    }
    const was = { label: before.label, duration_minutes: before.durationMinutes, start_band_from: before.startFrom, start_band_to: before.startTo, min_party_size: before.minGuests, sort_order: x.variants.indexOf(before) }
    const changes = changed(body, was)
    if (!Object.keys(changes).length) continue
    const saved = await patch(`/v2/admin/tour-type-variants/${v.id}`, changes)
    if (!saved.ok) return finish(`${body.label}: ${saved.error}`)
    wrote = true
  }

  const resources = getState().resources
  const named = (/** @type {string} */ resourceId) => resources.find((r) => r.id === resourceId)?.name ?? 'A resource'
  const wanted = input.resourceRequirements ?? []
  for (const r of x.resourceRequirements.filter((b) => !wanted.some((w) => w.resourceId === b.resourceId))) {
    const removed = await del(`/v2/admin/resource-requirements/${/** @type {any} */ (r).id}`)
    if (!removed.ok) return finish(`${named(r.resourceId)}: ${removed.error}`)
    wrote = true
  }
  for (const r of wanted) {
    const before = x.resourceRequirements.find((b) => b.resourceId === r.resourceId)
    if (!before) {
      const made = await post('/v2/admin/resource-requirements', { resource_id: r.resourceId, tour_type_id: x.id, quantity: r.quantity, is_mandatory: r.mandatory })
      if (!made.ok) return finish(`${named(r.resourceId)}: ${made.error}`)
      wrote = true
      continue
    }
    const changes = changed({ quantity: r.quantity, is_mandatory: r.mandatory }, { quantity: before.quantity, is_mandatory: before.mandatory })
    if (!Object.keys(changes).length) continue
    const saved = await patch(`/v2/admin/resource-requirements/${/** @type {any} */ (before).id}`, changes)
    if (!saved.ok) return finish(`${named(r.resourceId)}: ${saved.error}`)
    wrote = true
  }
  return finish(null)
}

/* ---------------------------------------------------------------------------
   Guest experience
--------------------------------------------------------------------------- */

/**
 * Why the add-ons offered can't be saved, or null — the API's rules for an
 * attachment, run before anything is sent.
 *
 * @param {State} s
 * @param {Experience} x
 * @param {AddonLink[]} wanted
 * @param {{ mode: string, bookingWindowDays: number }} trip
 */
function linksProblem(s, x, wanted, trip) {
  for (const link of wanted) {
    const addon = s.addons.find((a) => a.id === link.addonId)
    if (!addon) return 'An add-on in the list no longer exists.'
    const before = x.addons.find((l) => l.addonId === link.addonId)
    if (!before && addon.status !== 'draft' && addon.status !== 'active') return `${addon.name} is ${addon.status} — make it active before offering it.`
    if (link.priceOverride && !(link.priceOverride.amount_cents >= 0)) return 'Add-on prices can’t be negative.'
    if (link.maxQuantity !== null && (!isCount(link.maxQuantity, 1) || link.maxQuantity < (addon.minQuantity ?? 0))) {
      return `${addon.name}: the most a booking can buy here is a whole number, at least ${Math.max(1, addon.minQuantity ?? 0)}.`
    }
    if (link.leadMinutes !== null && !isCount(link.leadMinutes)) return `${addon.name}: the notice is a whole number of minutes.`
    if (link.required && (addon.minQuantity ?? 0) < 1) return `${addon.name} can’t be required while a booking can buy none of it — set its least per booking to 1 first.`
    if (addon.extendsMinutes && link.required) return `${addon.name} lengthens the trip, so it can’t be required — make the trip longer instead.`
    if (addon.extendsMinutes && trip.mode === 'shared') return `${addon.name} lengthens the trip, and on a shared trip one party’s extra time would be everyone’s.`
    const lead = link.leadMinutes ?? addon.leadMinutes
    if (lead > trip.bookingWindowDays * 1440) return `${addon.name} needs ${noticeWords(lead)} notice — longer than the ${trip.bookingWindowDays}-day booking window, so no departure could take it.`
    if (CONNECTED && before) {
      if (before.priceOverride && !link.priceOverride) return `${addon.name}: the price here can’t be cleared once it’s set — set it to ${addon.name}’s own price instead.`
      if (before.maxQuantity !== null && link.maxQuantity === null) return `${addon.name}: the most per booking here can’t be cleared once it’s set — change it instead.`
      if (before.leadMinutes !== null && link.leadMinutes === null) return `${addon.name}: the notice here can’t be cleared once it’s set — change it instead.`
    }
  }
  return null
}

/**
 * Save the Experience tab: copy, photos, add-ons, documents, questions.
 *
 * A question a booking has already answered is archived rather than deleted,
 * so the answer keeps its label on that booking. Connected, it's the
 * description, the photos and the add-ons offered.
 *
 * @param {string} id
 * @param {Pick<Experience, 'summary' | 'description' | 'itinerary' | 'media' | 'addons' | 'documents' | 'questions'>} input
 * @returns {Promise<SaveResult>}
 */
export async function saveGuestExperience(id, input) {
  const s = getState()
  const x = findExperience(id)
  if (!x) return fail('This experience no longer exists.')
  const media = galleryProblem(input.media)
  if (media) return fail(media)
  const links = linksProblem(s, x, input.addons, x)
  if (links) return fail(links)
  const live = canStore('bookingQuestions') ? input.questions.filter((q) => !q.archived) : []
  for (const q of live) {
    if (!q.label.trim()) return fail('Every question needs its wording.')
    if (!QUESTION_TYPES[/** @type {keyof typeof QUESTION_TYPES} */ (q.type)]) return fail(`“${q.label}”: choose an answer type.`)
    if (q.type === 'choice' && (q.options ?? []).filter((o) => o.trim()).length < 2) return fail(`“${q.label}”: a choice needs at least two options.`)
  }
  const draft = { ...x, ...input }
  if (x.status === 'published' && !experienceReadiness(draft, s).ready) {
    return fail(`A published experience needs its description and at least one described photo. ${canStore('pausedTourTypes') ? 'Pause it' : 'Take it back to a draft'} first if you’re reworking the page.`)
  }

  if (CONNECTED) return saveGuestExperienceToApi(x, input)

  // Keep answered questions, marked archived, so old bookings can still label them.
  const answered = (/** @type {string} */ qid) =>
    s.bookings.some((b) => b.experienceId === id && (b.answers[qid] || b.guests.some((g) => g.answers[qid])))
  const keptIds = new Set(input.questions.map((q) => q.id).filter(Boolean))
  const archived = x.questions.filter((q) => !keptIds.has(q.id) && answered(q.id)).map((q) => ({ ...q, archived: true }))
  const taken = [...x.questions.map((q) => q.id)]
  const questions = input.questions.map((q) => {
    const qid = q.id || uniqueId(slug(q.label).slice(0, 24), taken)
    if (!q.id) taken.push(qid)
    return { ...q, id: qid, label: q.label.trim(), options: q.type === 'choice' ? (q.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined }
  })

  updateExperience(id, (e) => ({
    ...e,
    summary: input.summary.trim(),
    description: input.description.trim(),
    itinerary: input.itinerary.trim(),
    media: input.media.map((m) => ({ ...m, caption: m.caption.trim(), alt: m.alt.trim() })),
    addons: input.addons.map((l) => ({ ...l, preselected: l.required || l.preselected })),
    documents: input.documents,
    questions: [...questions, ...archived],
    audit: [...e.audit, entry(s, `Guest experience updated · ${questions.length} question${questions.length === 1 ? '' : 's'}, ${input.addons.length} add-on${input.addons.length === 1 ? '' : 's'}`)],
  }))
  return { ok: true }
}

/**
 * The Experience tab, connected: the description, the add-ons offered
 * (removed, changed, added — or offered again), then the photos.
 *
 * @param {Experience} x
 * @param {Parameters<typeof saveGuestExperience>[1]} input
 * @returns {Promise<SaveResult>}
 */
async function saveGuestExperienceToApi(x, input) {
  let wrote = false
  /** @type {string[]} */
  const warnings = []
  /** @param {string | null} error */
  const finish = async (error) => {
    if (wrote) await reload(x.id)
    if (error) return partial(error, wrote)
    return /** @type {SaveResult} */ ({ ok: true, warning: warnings.length ? warnings.join(' ') : undefined })
  }
  const addons = getState().addons
  const named = (/** @type {string} */ addonId) => addons.find((a) => a.id === addonId)?.name ?? 'An add-on'

  const description = input.description.trim()
  if (description !== x.description) {
    // An empty description goes as empty — the API skips a null.
    const saved = await patch(`${TOUR_TYPES}/${x.id}`, { description })
    if (!saved.ok) return finish(saved.error)
    wrote = true
  }

  for (const link of x.addons.filter((l) => !input.addons.some((w) => w.addonId === l.addonId))) {
    const removed = await del(`${links(x.id)}/${link.addonId}`)
    if (!removed.ok) return finish(`${named(link.addonId)}: ${removed.error}`)
    wrote = true
  }
  for (const [index, link] of input.addons.entries()) {
    const before = x.addons.find((l) => l.addonId === link.addonId)
    const terms = linkToApi(link)
    let saved
    if (before) {
      const changes = changed(terms, linkToApi(before))
      if (!Object.keys(changes).length) continue
      saved = await patch(`${links(x.id)}/${link.addonId}`, changes)
    } else if ((x.retiredAddonIds ?? []).includes(link.addonId)) {
      // Offered before and taken off: the API keeps that link, so it's switched back on.
      saved = await patch(`${links(x.id)}/${link.addonId}`, { ...terms, status: 'active' })
    } else {
      saved = await post(links(x.id), { add_on_id: link.addonId, ...terms, sort_order: index })
    }
    if (!saved.ok) return finish(`${named(link.addonId)}: ${saved.error}`)
    wrote = true
    if (Array.isArray(saved.data?.warnings)) warnings.push(...saved.data.warnings.filter((/** @type {unknown} */ w) => typeof w === 'string'))
  }

  const photos = await saveGallery({
    before: x.media,
    media: input.media,
    list: `${TOUR_TYPES}/${x.id}/media`,
    item: '/v2/admin/tour-type-media',
    fileBase: '/v2/tour-type-media',
    keep: (gallery) => updateExperience(x.id, (e) => ({ ...e, media: gallery })),
  })
  if (!photos.ok) return finish(photos.error)
  return finish(null)
}

/* ---------------------------------------------------------------------------
   Governance
--------------------------------------------------------------------------- */

/**
 * Save the Governance tab: when it may be sold, weather, eligibility, safety.
 *
 * Narrowing the eligible categories can't strand a yacht that already runs
 * the experience — retire that offering first.
 *
 * @param {string} id
 * @param {Pick<Experience, 'bookingWindowDays' | 'cutoffMinutes' | 'onlineBooking' | 'weatherPolicyId' | 'eligibleCategoryIds' | 'minAge' | 'safetyNotes'>} input
 * @returns {Promise<SaveResult>}
 */
export async function saveGovernance(id, input) {
  const s = getState()
  const x = findExperience(id)
  if (!x) return fail('This experience no longer exists.')
  if (!isCount(input.bookingWindowDays, 1) || input.bookingWindowDays > 1095) return fail('The booking window is between 1 and 1,095 days.')
  if (!isCount(input.cutoffMinutes) || input.cutoffMinutes > MAX_MINUTES) return fail('Minimum notice is between 0 minutes and 30 days.')
  if (canStore('weatherPolicies') && !s.weatherPolicies.some((p) => p.id === input.weatherPolicyId)) return fail('Choose a weather policy from the library.')
  // An archived category can stay where it already is, but not be newly chosen.
  const offered = new Set(choosable(s.yachtCategories, x.eligibleCategoryIds).map((c) => c.id))
  if (input.eligibleCategoryIds.some((c) => !offered.has(c))) return fail('Choose categories from the list.')
  if (canStore('guestRules') && input.minAge !== null && (!isCount(input.minAge) || input.minAge > 21)) return fail('Minimum age is between 0 and 21, or blank.')
  // An add-on that needs more notice than the window allows could never be sold on it.
  const late = x.addons
    .map((l) => ({ addon: s.addons.find((a) => a.id === l.addonId), lead: l.leadMinutes }))
    .find(({ addon, lead }) => addon && (lead ?? addon.leadMinutes) > input.bookingWindowDays * 1440)
  if (late?.addon) return fail(`${late.addon.name} needs ${noticeWords(late.lead ?? late.addon.leadMinutes)} notice — more than a ${input.bookingWindowDays}-day window allows. Lengthen the window, or change its notice here.`)

  const stranded = lookup(s)
    .offeringList.filter((o) => o.experienceId === id && o.status !== 'retired' && o.status !== 'draft')
    .filter((o) => !eligibility(o.yacht, { ...x, eligibleCategoryIds: input.eligibleCategoryIds }).ok)
  if (stranded.length) {
    const names = stranded.map((o) => `${o.yacht.name} (${o.yacht.category})`)
    return fail(`${listJoin(names)} ${stranded.length === 1 ? 'runs' : 'run'} this experience. Retire ${stranded.length === 1 ? 'that offering' : 'those offerings'} first, or keep ${stranded.length === 1 ? 'its category' : 'their categories'} eligible.`)
  }

  if (CONNECTED) {
    const changes = changed(
      { booking_window_days: input.bookingWindowDays, cutoff_minutes: input.cutoffMinutes, min_lead_time_minutes: input.cutoffMinutes, eligible_category_ids: [...input.eligibleCategoryIds].sort() },
      { booking_window_days: x.bookingWindowDays, cutoff_minutes: x.cutoffMinutes, min_lead_time_minutes: x.cutoffMinutes, eligible_category_ids: [...x.eligibleCategoryIds].sort() },
    )
    // Both close online sales before a departure; the console keeps them as one.
    if ('cutoff_minutes' in changes || 'min_lead_time_minutes' in changes) Object.assign(changes, { cutoff_minutes: input.cutoffMinutes, min_lead_time_minutes: input.cutoffMinutes })
    if (!Object.keys(changes).length) return { ok: true }
    const saved = await patch(`${TOUR_TYPES}/${id}`, changes)
    if (!saved.ok) return saved
    updateExperience(id, (e) => ({
      ...e,
      bookingWindowDays: saved.data.booking_window_days,
      cutoffMinutes: Math.max(saved.data.cutoff_minutes ?? 0, saved.data.min_lead_time_minutes ?? 0),
      eligibleCategoryIds: saved.data.eligible_category_ids ?? [],
    }))
    return { ok: true }
  }

  updateExperience(id, (e) => ({
    ...e,
    bookingWindowDays: input.bookingWindowDays,
    cutoffMinutes: input.cutoffMinutes,
    onlineBooking: input.onlineBooking,
    weatherPolicyId: input.weatherPolicyId,
    eligibleCategoryIds: input.eligibleCategoryIds,
    minAge: input.minAge,
    safetyNotes: input.safetyNotes.trim(),
    audit: [...e.audit, entry(s, 'Governance updated')],
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Lifecycle
--------------------------------------------------------------------------- */

/**
 * Move a tour type through its lifecycle (SDD §3.5). Publishing is held to the
 * checklist. Pausing or retiring stops every offering of it selling; bookings
 * already sold are untouched. Connected, retiring is the API's archive, and
 * unpublishing takes it back to a draft.
 *
 * @param {string} id
 * @param {{ status: keyof typeof EXPERIENCE_STATUS, reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function changeExperienceStatus(id, { status, reason }) {
  const s = getState()
  const x = findExperience(id)
  if (!x) return fail('This experience no longer exists.')
  if (!nextExperienceStatuses(x.status).includes(/** @type {any} */ (status))) {
    return fail(`${x.name} can’t move from ${EXPERIENCE_STATUS[x.status]} to ${EXPERIENCE_STATUS[status]}.`)
  }
  const publishing = status === 'published'
  if (publishing) {
    const readiness = experienceReadiness(x, s)
    if (!readiness.ready) return fail(`${x.name} isn’t ready to publish. ${readiness.checks.filter((c) => !c.ok).map((c) => c.detail).join(' ')}`)
  } else if (canStore('catalogHistory') && !reason.trim()) {
    return fail('Say why — it is recorded against the experience.')
  }

  if (CONNECTED) {
    const saved = await patch(`${TOUR_TYPES}/${id}`, { status: status === 'retired' ? 'archived' : status })
    if (!saved.ok) return saved
    updateExperience(id, (e) => ({ ...e, status: saved.data.status === 'archived' ? 'retired' : saved.data.status, publishedAt: apiInstant(saved.data.published_at) }))
    return { ok: true, warning: typeof saved.data.warning === 'string' ? saved.data.warning : undefined }
  }

  updateExperience(id, (e) => ({
    ...e,
    status,
    audit: [...e.audit, entry(s, `${EXPERIENCE_STATUS[status]} · ${EXPERIENCE_STATUS[e.status]} → ${EXPERIENCE_STATUS[status]}`, reason.trim() || undefined)],
  }))
  return { ok: true }
}

/**
 * Delete a draft tour type nothing uses (`DELETE /v2/admin/tour-types/{id}`,
 * connected) — one made by mistake. Its variants and its add-on and document
 * links go with it. Anything that sells, schedules, prices or requires it
 * keeps it, and it's retired instead: the refusal says what uses it, worked
 * out from the store first and checked again by the booking service.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function deleteExperience(id) {
  const s = getState()
  const x = findExperience(id)
  if (!x) return fail('This experience no longer exists.')
  const problem = experienceDeleteProblem(s, id)
  if (problem) return fail(problem)

  if (CONNECTED) {
    const gone = await del(`${TOUR_TYPES}/${id}`)
    // Already gone — deleted from another screen — is what was wanted.
    if (!gone.ok && gone.code !== 'NOT_FOUND') {
      const statusLabel = (/** @type {string} */ st) => EXPERIENCE_STATUS[/** @type {keyof typeof EXPERIENCE_STATUS} */ (st === 'archived' ? 'retired' : st)] ?? st
      return { ...gone, error: refusalSentence(gone, { name: x.name, noun: 'experience', instead: RETIRE_INSTEAD, statusLabel }) }
    }
  }
  commit((st) => ({ ...st, experiences: st.experiences.filter((e) => e.id !== id), documentLinks: st.documentLinks.filter((l) => l.tourTypeId !== id) }))
  return { ok: true }
}
