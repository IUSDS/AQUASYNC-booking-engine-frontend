import { formatMoney, money } from './money'
import { formatDuration } from './time'
import { FAMILIES } from './families'
import { categoryIdsByName } from './fleetSetup'
import { canStore } from '../api/source'

/**
 * Experience (tour type) rules — what a tour type means, on its own and laid
 * over a yacht (SDD §5, PRD §11.3 Screens 6–7).
 *
 * A tour type is defined once per company and reused across the fleet. It
 * decides how a trip is priced (basis), how it runs (mode, duration, variants,
 * buffers, crew), what the guest gets and is asked (add-ons, documents,
 * questions), and when it may be sold (governance). Where it meets a yacht,
 * the stricter of the two wins: turnaround is floored by the tour type,
 * setup and breakdown take the longer, and crew roles merge per role.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['experiences'][number]} Experience
 * @typedef {Experience['variants'][number]} Variant
 * @typedef {{ role: string, count: number, aboveGuests: number | null, aboveMinutes: number | null }} CrewRule
 *
 * @typedef {{
 *   mode: 'exclusive'|'shared', basis: keyof typeof BASIS, durationMinutes: number,
 *   defaultCapacity: number, defaultPrice: import('./money').Money | null,
 *   variants: Variant[], crewRequirements: CrewRule[], addons: string[],
 *   questions: Experience['questions'], bookingWindowDays: number, cutoffMinutes: number,
 *   onlineBooking: boolean, cancellationPolicyId: string, depositPolicyId: string, weatherPolicyId: string,
 *   eligibleCategories?: string[],
 *   setupMinutes?: number | null, breakdownMinutes?: number | null, minTurnaroundMinutes?: number | null,
 * }} ExperienceTemplate
 */

/** Pricing bases (PRD Screen 7 "Commercial"). The suffix is what follows a price. */
export const BASIS = {
  per_charter: { label: 'Per charter', suffix: 'per charter', description: 'One price for the whole vessel.' },
  per_person: { label: 'Per person', suffix: 'per person', description: 'Each guest pays; seats are counted.' },
  per_hour: { label: 'Per hour', suffix: 'per hour', description: 'The rate times the trip’s length in hours.' },
  per_person_min: { label: 'Per person, with a minimum', suffix: 'per person', description: 'Each guest pays, with a minimum number billed.' },
}

export const MODES = {
  exclusive: { label: 'Private', long: 'Private · whole vessel', description: 'One party has the yacht. The hull is blocked, with setup and turnaround.' },
  shared: { label: 'Shared', long: 'Shared · per seat', description: 'Several parties share a departure. Seats are counted up to the capacity.' },
}

export const QUESTION_TYPES = {
  text: 'Short text',
  choice: 'Choice',
  number: 'Number',
  date: 'Date',
  yes_no: 'Yes / no',
}

/* ---------------------------------------------------------------------------
   Words
--------------------------------------------------------------------------- */

/**
 * "$1,900 per charter", "$95 per person (6 minimum)".
 *
 * @param {import('./money').Money | null} price
 * @param {Pick<Experience, 'basis' | 'minimumGuests'>} x
 */
export function priceLabel(price, x) {
  if (!price) return 'No price set'
  const basis = BASIS[/** @type {keyof typeof BASIS} */ (x.basis)]
  const min = x.basis === 'per_person_min' && x.minimumGuests ? ` · ${x.minimumGuests} minimum` : ''
  return `${formatMoney(price)} ${basis?.suffix ?? ''}${min}`
}

/**
 * "4 hours", "4–6 hours", "90 minutes – 2 hours".
 *
 * @param {Pick<Experience, 'durationMinutes' | 'variants'>} x
 */
export function durationLabel(x) {
  const lengths = [...new Set((x.variants.length ? x.variants : [{ durationMinutes: x.durationMinutes }]).map((v) => v.durationMinutes))].sort(
    (a, b) => a - b,
  )
  if (lengths.length === 1) return formatDuration(lengths[0])
  const [low, high] = [lengths[0], lengths[lengths.length - 1]]
  // Whole hours read as a range of one unit: "4–6 hours", not "4 hours – 6 hours".
  if (low % 60 === 0 && high % 60 === 0) return `${low / 60}–${high / 60} hours`
  return `${formatDuration(low)} – ${formatDuration(high)}`
}

/** "24-hour", "90-minute" — an online cutoff, as it reads before "cutoff". @param {number} minutes */
export const cutoffLabel = (minutes) => (minutes % 60 === 0 ? `${minutes / 60}-hour` : `${minutes}-minute`)

/** "8:00–10:30 AM" for a start band, or null when any time is allowed. @param {Variant} v */
export function startBandLabel(v) {
  if (!v.startFrom || !v.startTo) return null
  const fmt = (/** @type {string} */ t) => {
    const [h, m] = t.split(':').map(Number)
    const suffix = h < 12 ? 'AM' : 'PM'
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`
  }
  return `${fmt(v.startFrom)} – ${fmt(v.startTo)}`
}

/* ---------------------------------------------------------------------------
   Variants and length
--------------------------------------------------------------------------- */

/**
 * The variant a trip runs as. An experience with variants always has one:
 * a missing or unknown id falls back to the first.
 *
 * @param {Pick<Experience, 'variants'>} x
 * @param {string | null | undefined} variantId
 */
export function variantFor(x, variantId) {
  if (!x.variants.length) return null
  return x.variants.find((v) => v.id === variantId) ?? x.variants[0]
}

/**
 * The guest-facing length of a trip (SDD §5.5 "variant → tour type").
 *
 * @param {Pick<Experience, 'durationMinutes' | 'variants'>} x
 * @param {string | null | undefined} variantId
 */
export function tripMinutes(x, variantId) {
  return variantFor(x, variantId)?.durationMinutes ?? x.durationMinutes
}

/**
 * Whether a local start time sits inside the variant's permitted band.
 *
 * @param {Variant | null} v
 * @param {string} time "HH:MM"
 */
export function inStartBand(v, time) {
  if (!v?.startFrom || !v.startTo) return true
  return time >= v.startFrom && time <= v.startTo
}

/* ---------------------------------------------------------------------------
   Buffers and crew — the tour type laid over the yacht
--------------------------------------------------------------------------- */

/**
 * Setup, breakdown and turnaround for this experience on this yacht, each with
 * the layer that set it (SDD §5.4): turnaround is the yacht's, floored by the
 * tour type's minimum; setup and breakdown take the longer of the two.
 *
 * @param {import('./yachts').Yacht} yacht
 * @param {Pick<Experience, 'setupMinutes' | 'breakdownMinutes' | 'minTurnaroundMinutes' | 'name'> | null | undefined} x
 */
export function tripBuffers(yacht, x) {
  const pick = (/** @type {{ minutes: number, inherited: boolean }} */ own, /** @type {number | null | undefined} */ fromTour) =>
    fromTour !== null && fromTour !== undefined && fromTour > own.minutes
      ? { minutes: fromTour, inherited: false, source: x?.name ?? 'experience' }
      : { ...own, source: own.inherited ? 'company default' : yacht.name }
  return {
    setup: pick(yacht.buffers.setup, x?.setupMinutes),
    breakdown: pick(yacht.buffers.breakdown, x?.breakdownMinutes),
    turnaround: pick(yacht.buffers.turnaround, x?.minTurnaroundMinutes),
  }
}

/**
 * The crew a trip needs, merged per role (SDD §4.6): the yacht's baseline,
 * then the tour type, then the offering. The most specific layer that defines
 * a role wins for that role, so a wedding can add a host on top of the yacht's
 * captain-plus-mate without restating them.
 *
 * @param {{ crewRequirements: { role: string, count: number, aboveGuests?: number | null, aboveMinutes?: number | null }[] }} yacht
 * @param {{ crewRequirements: CrewRule[] } | null | undefined} experience
 * @param {{ crewOverrides: CrewRule[] } | null | undefined} offering
 * @returns {(CrewRule & { source: 'yacht' | 'experience' | 'offering' })[]}
 */
export function mergeCrew(yacht, experience, offering) {
  /** @type {Map<string, (CrewRule & { source: 'yacht' | 'experience' | 'offering' })[]>} */
  const byRole = new Map()
  const layer = (/** @type {any[]} */ rules, /** @type {'yacht'|'experience'|'offering'} */ source) => {
    /** @type {Map<string, any[]>} */
    const grouped = new Map()
    for (const r of rules) grouped.set(r.role, [...(grouped.get(r.role) ?? []), r])
    for (const [role, list] of grouped) {
      byRole.set(
        role,
        list.map((r) => ({ role, count: r.count, aboveGuests: r.aboveGuests ?? null, aboveMinutes: r.aboveMinutes ?? null, source })),
      )
    }
  }
  layer(yacht.crewRequirements, 'yacht')
  layer(experience?.crewRequirements ?? [], 'experience')
  layer(offering?.crewOverrides ?? [], 'offering')
  return [...byRole.values()].flat()
}

/**
 * Whether a crew rule applies to a trip of this size and length.
 *
 * @param {CrewRule} r
 * @param {number} guests
 * @param {number} minutes
 */
export function ruleApplies(r, guests, minutes) {
  if (r.aboveGuests && guests <= r.aboveGuests) return false
  if (r.aboveMinutes && minutes <= r.aboveMinutes) return false
  return true
}

/** "Always", "Above 12 guests", "Trips over 5 h". @param {CrewRule} r */
export function ruleCondition(r) {
  if (r.aboveGuests) return `Above ${r.aboveGuests} guests`
  if (r.aboveMinutes) return `Trips over ${formatDuration(r.aboveMinutes)}`
  return 'Every trip'
}

/* ---------------------------------------------------------------------------
   Add-ons and questions
--------------------------------------------------------------------------- */

/**
 * The add-ons this experience may offer, each on its terms here — the price,
 * the most a booking can buy and the notice it needs, where the tour type
 * sets its own (the API's "effective" terms). A fishing charter never offers
 * wedding flowers (SDD §5.9), and only an active add-on sells.
 *
 * @param {State} s
 * @param {Pick<Experience, 'addons'> | null | undefined} x
 */
export function permittedAddons(s, x) {
  if (!x) return []
  return x.addons
    .map((link) => {
      const own = s.addons.find((a) => a.id === link.addonId)
      if (!own || own.status !== 'active') return null
      const price = link.priceOverride ?? own.price
      const addon = { ...own, price, maxQuantity: link.maxQuantity ?? own.maxQuantity, leadMinutes: link.leadMinutes ?? own.leadMinutes }
      return { addon, price, required: link.required, preselected: link.preselected || link.required, overridden: Boolean(link.priceOverride) }
    })
    .filter((a) => a !== null)
}

/**
 * The add-ons that go on a trip: what was chosen, limited to what the
 * experience permits, with every required add-on present at least once.
 *
 * @param {State} s
 * @param {Pick<Experience, 'addons'> | null | undefined} x
 * @param {{ addonId: string, quantity: number }[]} chosen
 */
export function tripAddons(s, x, chosen) {
  const permitted = permittedAddons(s, x)
  return permitted
    .map(({ addon, price, required }) => {
      const qty = chosen.find((c) => c.addonId === addon.id)?.quantity ?? 0
      return { addonId: addon.id, quantity: required ? Math.max(1, qty) : qty, addon: { ...addon, price } }
    })
    .filter((a) => a.quantity > 0)
}

/** Questions still asked of new bookings. @param {Pick<Experience, 'questions'> | null | undefined} x */
export const liveQuestions = (x) => (x?.questions ?? []).filter((q) => !q.archived)

/* ---------------------------------------------------------------------------
   Publishing
--------------------------------------------------------------------------- */

/**
 * What stands between a draft and the catalog (SDD §5.12, PRD Screen 7 design
 * note: "duration, capacity basis, cancellation policy, a description and at
 * least one image"). Each check names the tab that fixes it.
 *
 * @param {Experience} x
 * @param {State} s
 */
export function experienceReadiness(x, s) {
  const cancellation = s.cancellationPolicies.some((p) => p.id === x.cancellationPolicyId)
  const deposit = s.depositPolicies.some((p) => p.id === x.depositPolicyId)
  const weather = s.weatherPolicies.some((p) => p.id === x.weatherPolicyId)
  const termsProblem = !cancellation ? 'Choose a cancellation policy.' : !deposit ? 'Choose a deposit policy.' : null
  const described = x.description.trim().length >= 40
  const photosDescribed = !canStore('photoDetails') || x.media.every((m) => m.alt.trim())
  const checks = [
    {
      id: 'commercial',
      tab: '',
      ok: Boolean(BASIS[/** @type {keyof typeof BASIS} */ (x.basis)] && x.defaultCapacity > 0 && !termsProblem),
      label: canStore('tourTypePricing') ? 'Pricing basis, capacity and terms' : canStore('defaultCapacity') ? 'Capacity and terms' : 'Cancellation and deposit terms',
      detail: termsProblem ?? (x.defaultCapacity > 0 ? null : 'Set a default capacity.'),
    },
    {
      id: 'operational',
      tab: 'operational',
      ok: x.durationMinutes > 0 && Boolean(MODES[/** @type {keyof typeof MODES} */ (x.mode)]),
      label: 'Duration and charter mode',
      detail: x.durationMinutes > 0 ? null : 'Set how long the trip lasts.',
    },
    // Every family template sets one, so this only shows if a policy was removed from the library.
    ...(weather || !canStore('weatherPolicies') ? [] : [{ id: 'weather', tab: 'governance', ok: false, label: 'A weather policy', detail: 'Choose what happens when weather cancels a trip.' }]),
    {
      id: 'description',
      tab: 'experience',
      ok: described,
      label: 'A description customers can read',
      detail: described ? null : 'Write at least a couple of sentences about the trip.',
    },
    {
      id: 'media',
      tab: 'experience',
      ok: x.media.length > 0 && photosDescribed,
      label: canStore('photoDetails') ? 'At least one photo, described' : 'At least one photo',
      detail: !x.media.length ? 'Add a photo — it leads the experience on the booking site.' : photosDescribed ? null : 'Every photo needs alt text.',
    },
  ]
  return { checks, ready: checks.every((c) => c.ok), missing: checks.filter((c) => !c.ok).length }
}

/**
 * A new draft from a family template (PRD §13.11 — "tour types created from
 * the nine seeded experience families, then edited").
 *
 * @param {State} s
 * @param {keyof typeof FAMILIES} family
 * @param {string} name
 * @param {string} id
 */
export function draftFromFamily(s, family, name, id) {
  const t = FAMILIES[family].template
  /** The template's policy where the library has it, else the library's first — none in an empty one. @param {{ id: string }[]} list @param {string} id */
  const known = (list, id) => (list.some((p) => p.id === id) ? id : (list[0]?.id ?? null))
  return {
    id,
    name,
    family,
    status: /** @type {const} */ ('draft'),
    basis: t.basis,
    minimumGuests: null,
    defaultCapacity: t.defaultCapacity,
    defaultPrice: t.defaultPrice ? money(t.defaultPrice.amount_cents) : null,
    cancellationPolicyId: known(s.cancellationPolicies, t.cancellationPolicyId),
    depositPolicyId: known(s.depositPolicies, t.depositPolicyId),
    weatherPolicyId: known(s.weatherPolicies, t.weatherPolicyId),
    durationMinutes: t.durationMinutes,
    variants: t.variants.map((v) => ({ ...v })),
    mode: t.mode,
    setupMinutes: t.setupMinutes ?? null,
    breakdownMinutes: t.breakdownMinutes ?? null,
    minTurnaroundMinutes: t.minTurnaroundMinutes ?? null,
    crewRequirements: t.crewRequirements.map((r) => ({ ...r })),
    resourceRequirements: [],
    damageHold: null,
    summary: '',
    description: '',
    itinerary: '',
    media: [],
    addons: t.addons
      .filter((a) => s.addons.some((x) => x.id === a))
      .map((addonId) => ({ addonId, priceOverride: null, required: false, preselected: false, maxQuantity: null, leadMinutes: null })),
    documents: { agreement: true, waiver: true, briefing: true },
    questions: t.questions.map((q) => ({ ...q })),
    bookingWindowDays: t.bookingWindowDays,
    cutoffMinutes: t.cutoffMinutes,
    onlineBooking: t.onlineBooking,
    // A family names its categories; the draft takes the tenant's categories by those names.
    eligibleCategoryIds: categoryIdsByName(s, t.eligibleCategories ?? []),
    minAge: null,
    safetyNotes: '',
    audit: [],
  }
}
