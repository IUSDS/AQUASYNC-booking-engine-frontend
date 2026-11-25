import { clockNow, commit, getState } from './store'
import { entry, fail } from './audit'
import { del, get, patch, post } from './http'
import { CONNECTED, canStore } from './source'
import { saveCrewRules } from './crewRules'
import { forgetItem } from './flows'
import { refusalSentence } from '../domain/removal'
import { money } from '../domain/money'
import { lookup } from '../domain/bookings'
import { CREW_ROLES } from '../domain/yachts'
import { OFFERING_STATUS } from '../domain/status'
import { choosable } from '../domain/fleetSetup'
import { apiInstant } from '../domain/time'
import {
  RETIRE_INSTEAD,
  discardableDrafts,
  eligibility,
  generationPreview,
  nextOfferingStatuses,
  offeringDeleteProblem,
  offeringReadiness,
  upcomingOnOffering,
} from '../domain/catalog'
import { uniqueId } from '../lib/ids'

/**
 * Catalog actions — offerings (PRD §11.3 Screens 8–9) — the Booking Engine's
 * `/v2/admin/offerings` when the console is connected (api/source.js), the
 * store when it isn't. Tour types are in api/tourTypes.js.
 *
 * Same contract as the other action modules: validate, apply, answer `{ ok }`
 * or `{ ok: false, error }` with a sentence to show, audit every change.
 *
 * Two promises are kept here. Nothing a customer already bought changes when
 * the catalog does: a booking keeps its price, its terms, its length and the
 * answers it gave. And stopping sales — pausing or retiring — never cancels
 * anything; bookings already sold still sail, and flagging them for
 * re-accommodation is a separate, deliberate choice (PRD §4 Principle 5).
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['experiences'][number]} Experience
 * @typedef {State['offerings'][number]} OfferingRecord
 * @typedef {import('./audit').Result} Result
 * @typedef {Result & { id?: string, warning?: string }} SaveResult
 * @typedef {import('../domain/experiences').CrewRule} CrewRule
 */

/* ---------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------- */

/** @param {string} id */
const findExperience = (id) => getState().experiences.find((x) => x.id === id)
/** @param {string} id */
const findOffering = (id) => getState().offerings.find((o) => o.id === id)

/**
 * @param {string} id
 * @param {(o: OfferingRecord) => OfferingRecord} update
 */
function updateOffering(id, update) {
  commit((s) => ({ ...s, offerings: s.offerings.map((o) => (o.id === id ? update(o) : o)) }))
}

const isCount = (/** @type {unknown} */ n, min = 0) => Number.isInteger(n) && /** @type {number} */ (n) >= min

/**
 * Why a list of resource requirements can't be saved, or null.
 *
 * @param {State} s
 * @param {{ resourceId: string, quantity: number, per: string, mandatory: boolean }[]} list
 */
export function requirementsProblem(s, list) {
  for (const r of list) {
    const resource = s.resources.find((x) => x.id === r.resourceId)
    if (!resource) return 'Choose resources from the inventory.'
    if (resource.status !== 'active') return `${resource.name} is retired. Choose another resource.`
    if (!isCount(r.quantity, 1) || r.quantity > 50) return `${resource.name}: the quantity is a whole number from 1 to 50.`
    if (r.per !== 'booking' && r.per !== 'guest') return `${resource.name}: choose per booking or per guest.`
  }
  if (new Set(list.map((r) => r.resourceId)).size !== list.length) return 'Each resource appears once.'
  return null
}
const isMonthDay = (/** @type {unknown} */ md) => {
  if (typeof md !== 'string' || !/^\d{2}-\d{2}$/.test(md)) return false
  const [m, d] = md.split('-').map(Number)
  return m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(2024, m, 0)).getUTCDate()
}

/**
 * Crew rules, as a tour type or an offering sets them.
 *
 * @param {CrewRule[]} rules
 * @returns {string | null}
 */
export function crewProblem(rules) {
  for (const r of rules) {
    if (!CREW_ROLES.includes(r.role)) return 'Choose a role for every crew line.'
    if (!isCount(r.count, 1) || r.count > 4) return `${r.role}: between 1 and 4 people.`
    if (r.aboveGuests !== null && !isCount(r.aboveGuests, 1)) return `${r.role}: the guest threshold must be a whole number.`
    if (r.aboveMinutes !== null && (!isCount(r.aboveMinutes, 30) || r.aboveMinutes > 1440)) return `${r.role}: the trip-length threshold must be between 30 minutes and 24 hours.`
  }
  const keys = rules.map((r) => `${r.role}:${r.aboveGuests ?? ''}:${r.aboveMinutes ?? ''}`)
  if (new Set(keys).size !== keys.length) return 'Each role and condition can appear once — raise the count instead.'
  return null
}

/**
 * Photos: exactly one hero, every one described.
 *
 * @param {Experience['media']} media
 * @returns {string | null}
 */
function mediaProblem(media) {
  if (media.length && media.filter((m) => m.hero).length !== 1) return 'Mark exactly one photo as the hero.'
  const undescribed = media.findIndex((m) => !m.alt.trim())
  if (undescribed >= 0) return `Photo ${undescribed + 1} needs alt text — it is what a screen reader says instead.`
  return null
}

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

const OFFERINGS = '/v2/admin/offerings'

/** @param {number | null | undefined} lat @param {number | null | undefined} lng */
const point = (lat, lng) => (lat === null || lat === undefined || lng === null || lng === undefined ? null : { lat, lng })

/**
 * An offering as the store keeps it. What the API doesn't keep — its own
 * rate, words, photos, crew and resources — is "none"; its operating season
 * runs between two dates.
 *
 * @param {any} r
 * @returns {OfferingRecord}
 */
const offeringFromApi = (r) =>
  /** @type {OfferingRecord} */ ({
    id: r.id,
    yachtId: r.yacht_id,
    experienceId: r.tour_type_id,
    status: r.status === 'archived' || r.status === 'retired' ? 'retired' : r.status,
    capacityOverride: r.capacity_override ?? null,
    priceOverride: null,
    minParty: r.min_party_size ?? null,
    maxParty: r.max_party_size ?? null,
    crewOverrides: [],
    resourceRequirements: null,
    departurePoint: null,
    departureMarinaId: r.departure_marina_id ?? null,
    coordinates: point(r.departure_latitude, r.departure_longitude),
    season: r.operating_season_starts_on && r.operating_season_ends_on ? { from: r.operating_season_starts_on, to: r.operating_season_ends_on } : null,
    headline: r.headline ?? '',
    description: '',
    media: [],
    cancellationPolicyId: r.cancellation_policy_id ?? null,
    depositPolicyId: r.deposit_policy_id ?? null,
    publishedAt: apiInstant(r.published_at),
    audit: [],
  })

/** @param {OfferingRecord} record */
function keepOffering(record) {
  // Its crew lines are the crew module's, read beside it — they stay.
  commit((s) => ({ ...s, offerings: s.offerings.some((o) => o.id === record.id) ? s.offerings.map((o) => (o.id === record.id ? { ...record, crewOverrides: o.crewOverrides } : o)) : [...s.offerings, record] }))
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, offerings: { status, error } } }))
}

/**
 * Read every offering, connected — once per page load and on "Try again".
 * The list leaves out each one's policies, so each is read on its own too.
 */
export async function loadOfferings() {
  if (!CONNECTED || getState().sync.offerings?.status === 'loading') return
  setSync('loading')
  const list = await get(OFFERINGS)
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.offerings
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent the offerings in a shape this console doesn’t read.')
  const full = await Promise.all(rows.map((/** @type {any} */ r) => get(`${OFFERINGS}/${r.id}`)))
  const failed = full.find((r) => !r.ok)
  if (failed && !failed.ok) return setSync('error', failed.error)
  commit((s) => ({ ...s, offerings: full.map((r) => offeringFromApi(/** @type {any} */ (r).data)), sync: { ...s.sync, offerings: { status: 'ready', error: null } } }))
}

/* ---------------------------------------------------------------------------
   Offerings
--------------------------------------------------------------------------- */

/**
 * A fresh draft offering record.
 *
 * @param {State} s
 * @param {string} yachtId
 * @param {string} experienceId
 * @param {string} action
 */
function draftOffering(s, yachtId, experienceId, action) {
  return {
    id: uniqueId(`${yachtId}-${experienceId}`, s.offerings.map((o) => o.id)),
    yachtId,
    experienceId,
    status: 'draft',
    capacityOverride: null,
    priceOverride: null,
    minParty: null,
    maxParty: null,
    crewOverrides: [],
    resourceRequirements: null,
    departurePoint: null,
    season: null,
    headline: '',
    description: '',
    media: [],
    cancellationPolicyId: null,
    depositPolicyId: null,
    audit: [entry(s, action)],
  }
}

/**
 * Why this yacht can't have this experience as a new offering, or null.
 *
 * @param {State} s
 * @param {string} yachtId
 * @param {string} experienceId
 */
function pairProblem(s, yachtId, experienceId) {
  const yacht = lookup(s).yachts.get(yachtId)
  const x = findExperience(experienceId)
  if (!yacht || !x) return 'That yacht or experience no longer exists.'
  if (yacht.status === 'retired') return `${yacht.name} is retired.`
  if (x.status === 'retired') return `${x.name} is retired.`
  if (s.offerings.some((o) => o.yachtId === yachtId && o.experienceId === experienceId)) return `${yacht.name} already has ${x.name}.`
  const eligible = eligibility(yacht, x)
  return eligible.ok ? null : `${eligible.text} for ${x.name}.`
}

/**
 * Pair a yacht with an experience as a draft offering (PRD §11.3 Screen 8 —
 * "toggle a cell to create an offering"). Refused when the yacht can't host
 * it at all; anything fixable is left to the activation checklist. Connected,
 * the booking service fills in the capacity (the hull's ceiling) and a
 * headline.
 *
 * @param {string} yachtId
 * @param {string} experienceId
 * @returns {Promise<SaveResult>}
 */
export async function createOffering(yachtId, experienceId) {
  const s = getState()
  const problem = pairProblem(s, yachtId, experienceId)
  if (problem) return fail(problem)

  if (CONNECTED) {
    const created = await post(OFFERINGS, { yacht_id: yachtId, tour_type_id: experienceId, status: 'draft' })
    if (!created.ok) return created
    keepOffering(offeringFromApi(created.data))
    return { ok: true, id: created.data.id }
  }
  const record = draftOffering(s, yachtId, experienceId, 'Draft offering created')
  commit((st) => ({ ...st, offerings: [...st.offerings, record] }))
  return { ok: true, id: record.id }
}

/**
 * Create a draft for every eligible pair not yet offered (onboarding's
 * "generate, then prune"). Connected, one at a time; one the API refuses
 * stops the rest, and says how many were made.
 *
 * @returns {Promise<SaveResult & { created?: number }>}
 */
export async function generateOfferings() {
  const s = getState()
  const { create } = generationPreview(s)
  if (!create.length) return fail('Every eligible pairing already has an offering.')

  if (CONNECTED) {
    let made = 0
    for (const { yacht, experience } of create) {
      const created = await post(OFFERINGS, { yacht_id: yacht.id, tour_type_id: experience.id, status: 'draft' })
      if (!created.ok) {
        return { ok: false, error: `${experience.name} on ${yacht.name}: ${created.error}${made ? ` The ${made} before it were created.` : ''}`, created: made }
      }
      keepOffering(offeringFromApi(created.data))
      made++
    }
    return { ok: true, created: made }
  }

  /** @type {OfferingRecord[]} */
  const records = []
  for (const { yacht, experience } of create) {
    const draft = draftOffering({ ...s, offerings: [...s.offerings, ...records] }, yacht.id, experience.id, 'Draft offering generated from the matrix')
    records.push(/** @type {any} */ (draft))
  }
  commit((st) => ({ ...st, offerings: [...st.offerings, ...records] }))
  return { ok: true, created: records.length }
}

/**
 * Delete draft offerings nothing uses (the "prune" half) — one
 * `DELETE /v2/admin/offerings/{id}` each, connected. Anything scheduled,
 * priced, quoted or sold is kept. One the booking service refuses is kept
 * and named; the rest still go.
 *
 * @param {string[]} ids
 * @returns {Promise<Result & { removed?: number, warning?: string }>}
 */
export async function discardOfferings(ids) {
  const s = getState()
  const allowed = new Set(discardableDrafts(s).map((o) => o.id))
  const removing = ids.filter((id) => allowed.has(id))
  if (!removing.length) return fail('Only draft offerings nothing uses can be deleted.')
  /** @type {string[]} */
  const gone = []
  /** @type {string[]} */
  const refused = []
  for (const id of removing) {
    const r = await discardOffering(id)
    if (r.ok) gone.push(id)
    else refused.push(r.error)
  }
  if (!gone.length) return fail(refused[0] ?? 'Nothing was deleted.')
  return {
    ok: true,
    removed: gone.length,
    warning: refused.length ? `${refused.length} kept: ${refused[0]}${refused.length > 1 ? ` (and ${refused.length - 1} more)` : ''}` : undefined,
  }
}

const isDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)

/**
 * Save an offering's own settings (PRD §11.3 Screen 9). `null` on any field
 * means "inherit from the tour type".
 *
 * The capacity can never pass the yacht's insured limit, and can't drop below
 * a party already booked. Connected, a value the booking service holds can be
 * changed but not taken back to the tour type's or the yacht's.
 *
 * @param {string} id
 * @param {Pick<OfferingRecord, 'capacityOverride' | 'priceOverride' | 'minParty' | 'maxParty' | 'crewOverrides' | 'departurePoint' | 'season' | 'headline' | 'description' | 'media' | 'cancellationPolicyId' | 'depositPolicyId' | 'resourceRequirements'> & { departureMarinaId?: string | null }} input
 * @returns {Promise<SaveResult>}
 */
export async function saveOffering(id, input) {
  const s = getState()
  const o = lookup(s).resolvedOfferings.get(id)
  if (!o) return fail('This offering no longer exists.')
  const record = /** @type {OfferingRecord & { departureMarinaId?: string | null }} */ (findOffering(id))
  const ceiling = o.yacht.capacity
  const extras = canStore('offeringExtras')

  if (input.capacityOverride !== null) {
    if (!isCount(input.capacityOverride, 1)) return fail('Capacity is a whole number of guests, at least 1.')
    if (input.capacityOverride > ceiling) {
      return fail(`${o.yacht.name} is insured for ${ceiling} guests. No offering can take more — there is no override for this limit.`)
    }
  }
  const seats = Math.min(input.capacityOverride ?? o.experience.defaultCapacity, ceiling)
  if (input.minParty !== null && !isCount(input.minParty, 1)) return fail('The minimum party is a whole number, at least 1.')
  if (input.maxParty !== null && (!isCount(input.maxParty, 1) || input.maxParty > seats)) return fail(`The largest party is between 1 and the capacity of ${seats}.`)
  if ((input.minParty ?? 1) > (input.maxParty ?? seats)) return fail('The minimum party can’t be above the largest party.')
  const maxParty = Math.min(input.maxParty ?? seats, seats)
  const tooBig = upcomingOnOffering(s, id).find((v) => v.guests > maxParty)
  if (tooBig) return fail(`${tooBig.id} has ${tooBig.guests} guests on ${tooBig.dateLabel}. Rebook that party before lowering this offering to ${maxParty}.`)

  const crew = crewProblem(input.crewOverrides)
  if (crew) return fail(crew)
  if (extras) {
    if (input.priceOverride && !(input.priceOverride.amount_cents > 0)) return fail('Enter a rate above zero, or leave it blank to use the tour type’s.')
    if (o.status === 'active' && !input.priceOverride && !o.experience.defaultPrice) return fail('This offering is on sale, so it needs a rate. The tour type has no default to fall back on.')
    const resources = input.resourceRequirements ? requirementsProblem(s, input.resourceRequirements) : null
    if (resources) return fail(resources)
    const media = mediaProblem(input.media)
    if (media) return fail(media)
  }
  if (canStore('recurringSeason')) {
    if (input.season && (!isMonthDay(input.season.from) || !isMonthDay(input.season.to))) return fail('Pick a real start and end day for the season.')
    if (input.season && input.season.from === input.season.to) return fail('A season of one day would sell nothing else — widen it, or make it year-round.')
  } else if (input.season) {
    if (!isDate(input.season.from) || !isDate(input.season.to)) return fail('Pick the first and last dates it sells.')
    if (input.season.to < input.season.from) return fail('The season closes before it opens.')
  }
  // An archived policy or marina can stay where it already is, but not be newly chosen.
  if (input.cancellationPolicyId !== null && !choosable(s.cancellationPolicies, record.cancellationPolicyId).some((p) => p.id === input.cancellationPolicyId)) return fail('Choose a cancellation policy from the library.')
  if (input.depositPolicyId !== null && !choosable(s.depositPolicies, record.depositPolicyId).some((p) => p.id === input.depositPolicyId)) return fail('Choose a deposit policy from the library.')
  if (input.headline.trim().length > 255) return fail('Keep the headline under 255 characters.')

  if (CONNECTED) {
    const marinaId = input.departureMarinaId ?? null
    if (marinaId && !choosable(s.marinas, record.departureMarinaId).some((m) => m.id === marinaId)) return fail('Choose a marina from the list.')
    // The booking service keeps these once set: they can change, not go back to inheriting.
    const kept = /** @type {[unknown, unknown, string][]} */ ([
      [record.capacityOverride, input.capacityOverride, 'The capacity'],
      [record.maxParty, input.maxParty, 'The largest party'],
      [record.departureMarinaId, marinaId, 'The departure marina'],
      [record.season, input.season, 'The operating season'],
      [record.cancellationPolicyId, input.cancellationPolicyId, 'The cancellation policy'],
      [record.depositPolicyId, input.depositPolicyId, 'The deposit policy'],
    ]).find(([had, has]) => had !== null && had !== undefined && (has === null || has === undefined))
    if (kept) return fail(`${kept[2]} can’t go back to inheriting once this offering has its own — change it instead.`)

    /** @type {Record<string, unknown>} */
    const body = {
      capacity_override: input.capacityOverride,
      min_party_size: input.minParty ?? 1,
      max_party_size: input.maxParty,
      operating_season_starts_on: input.season?.from ?? null,
      operating_season_ends_on: input.season?.to ?? null,
      departure_marina_id: marinaId,
      // Empty goes as empty: the API skips a null.
      headline: input.headline.trim(),
      cancellation_policy_id: input.cancellationPolicyId,
      deposit_policy_id: input.depositPolicyId,
    }
    /** @type {Record<string, unknown>} */
    const was = {
      capacity_override: record.capacityOverride,
      min_party_size: record.minParty ?? 1,
      max_party_size: record.maxParty,
      operating_season_starts_on: record.season?.from ?? null,
      operating_season_ends_on: record.season?.to ?? null,
      departure_marina_id: record.departureMarinaId ?? null,
      headline: record.headline,
      cancellation_policy_id: record.cancellationPolicyId,
      deposit_policy_id: record.depositPolicyId,
    }
    const changes = Object.fromEntries(Object.entries(body).filter(([key, value]) => value !== was[key]))
    if (Object.keys(changes).length) {
      const saved = await patch(`${OFFERINGS}/${id}`, changes)
      if (!saved.ok) return saved
      keepOffering(offeringFromApi(saved.data))
    }
    // Its crew lines are the API's crew requirements, saved line by line.
    const crewSaved = await saveCrewRules('offering', id, record.crewOverrides ?? [], input.crewOverrides)
    if (!crewSaved.ok && Object.keys(changes).length) return { ...crewSaved, error: `The offering was saved, but not its crew: ${crewSaved.error}`, discard: true }
    return crewSaved
  }

  updateOffering(id, (x) => ({
    ...x,
    capacityOverride: input.capacityOverride,
    priceOverride: input.priceOverride ? money(input.priceOverride.amount_cents) : null,
    minParty: input.minParty,
    maxParty: input.maxParty,
    crewOverrides: input.crewOverrides,
    resourceRequirements: input.resourceRequirements === undefined ? (x.resourceRequirements ?? null) : input.resourceRequirements,
    departurePoint: input.departurePoint?.trim() || null,
    season: input.season,
    headline: input.headline.trim(),
    description: input.description.trim(),
    media: input.media,
    cancellationPolicyId: input.cancellationPolicyId,
    depositPolicyId: input.depositPolicyId,
    audit: [...x.audit, entry(s, 'Offering settings updated')],
  }))
  return { ok: true }
}

/**
 * Move an offering through its lifecycle (SDD §3.6). Activating is held to the
 * checklist. Pausing or retiring stops new sales immediately and leaves every
 * booking in place; raising re-accommodation tasks on retirement is a choice
 * made in the same dialog, never a side effect. Connected, retiring is the
 * API's archive, and there's no pause.
 *
 * @param {string} id
 * @param {{ status: keyof typeof OFFERING_STATUS, reason: string, flagBookings?: boolean }} input
 * @returns {Promise<SaveResult & { flagged?: number }>}
 */
export async function changeOfferingStatus(id, { status, reason, flagBookings = false }) {
  const s = getState()
  const o = lookup(s).resolvedOfferings.get(id)
  if (!o) return fail('This offering no longer exists.')
  if (!nextOfferingStatuses(o.status).includes(/** @type {any} */ (status))) {
    return fail(`This offering can’t move from ${OFFERING_STATUS[o.status]} to ${OFFERING_STATUS[status]}.`)
  }
  if (status === 'active') {
    const readiness = offeringReadiness(s, o)
    if (!readiness.ready) return fail(`${o.name} can’t go on sale yet. ${readiness.checks.filter((c) => !c.ok).map((c) => c.detail).join(' ')}`)
  }
  if (status !== 'active' && canStore('catalogHistory') && !reason.trim()) return fail('Say why — it is recorded against the offering.')

  if (CONNECTED) {
    const saved = await patch(`${OFFERINGS}/${id}`, { status: status === 'retired' ? 'archived' : status })
    if (!saved.ok) return saved
    keepOffering(offeringFromApi(saved.data))
    return { ok: true, flagged: 0, warning: typeof saved.data.warning === 'string' ? saved.data.warning : undefined }
  }

  const upcoming = status === 'retired' && flagBookings ? upcomingOnOffering(s, id).filter((v) => !v.booking.flag) : []
  const at = clockNow()
  commit((st) => ({
    ...st,
    offerings: st.offerings.map((x) =>
      x.id === id
        ? { ...x, status, audit: [...x.audit, entry(st, `${OFFERING_STATUS[status]} · ${OFFERING_STATUS[x.status]} → ${OFFERING_STATUS[status]}`, reason.trim() || undefined)] }
        : x,
    ),
    bookings: upcoming.length
      ? st.bookings.map((b) =>
          upcoming.some((v) => v.id === b.id)
            ? {
                ...b,
                flag: { kind: 'reaccommodation', reason: `${o.name} is retired: ${reason.trim()}`, raisedAt: at, source: { type: 'offering', id } },
                audit: [...b.audit, { ...entry(st, 'Re-accommodation task raised · offering retired'), actor: 'System' }],
              }
            : b,
        )
      : st.bookings,
  }))
  return { ok: true, flagged: upcoming.length }
}

/**
 * Delete a draft offering nothing uses — never scheduled, priced, quoted or
 * sold (`DELETE /v2/admin/offerings/{id}`, connected). Anything else is
 * retired, and the refusal says what uses it — worked out from the store
 * first, and checked again by the booking service. A deleted offering also
 * leaves any booking flow it was an item in.
 *
 * @param {string} id
 * @returns {Promise<Result & { flows?: string[] }>}
 */
export async function discardOffering(id) {
  const s = getState()
  const o = lookup(s).resolvedOfferings.get(id)
  if (!o) return fail('This offering no longer exists.')
  const problem = offeringDeleteProblem(s, id)
  if (problem) return fail(problem)

  if (CONNECTED) {
    const gone = await del(`${OFFERINGS}/${id}`)
    // Already gone — deleted from another screen — is what was wanted.
    if (!gone.ok && gone.code !== 'NOT_FOUND') {
      return { ...gone, error: refusalSentence(gone, { name: o.name, noun: 'offering', instead: RETIRE_INSTEAD, statusLabel: (st) => (st === 'archived' ? 'retired' : st) }) }
    }
  }
  commit((st) => ({ ...st, offerings: st.offerings.filter((x) => x.id !== id) }))
  const { flows } = forgetItem(id, o.headline || o.name)
  return { ok: true, flows }
}
