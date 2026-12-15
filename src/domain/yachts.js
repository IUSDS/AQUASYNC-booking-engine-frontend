import { addMinutes, daysBetween, formatCalendarDate, formatDateRange } from './time'
import { formatLength } from './units'
import { categoryName, isTimeZone, otherIds, resolveFleet } from './fleetSetup'
import { CONNECTED, canStore } from '../api/source'

/**
 * Yacht rules — what a yacht record means, without reference to bookings.
 *
 * A stored yacht carries only what an operator typed. Everything that is
 * inherited or derived is resolved here, never stored beside it:
 *  - the guest ceiling is the lower of the insured and certified limits
 *    (PRD §4 Principle 4, Screen 4 design note), so there is nothing to
 *    override and nowhere to override it;
 *  - region and home marina fall back to the yacht's fleet; the region gives
 *    the time zone and the marina the point sunset is worked out for
 *    (domain/fleetSetup.js);
 *  - the category is stored as an id and read as the tenant's name for it;
 *  - setup, breakdown and turnaround fall back to the company default, and each
 *    resolved value says where it came from (PRD §4 Principle 3).
 *
 * `domain/bookings.js` builds its lookups from `resolveYacht`, so every screen
 * that reads `yacht.capacity`, `yacht.marina`, `yacht.timezone` or
 * `yacht.category` gets the resolved answer.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['yachts'][number]} YachtRecord
 * @typedef {ReturnType<typeof resolveYacht>} Yacht
 */

export const PHOTO_CATEGORIES = ['Exterior', 'Interior', 'Cabin', 'Deck', 'Experience']

/** The roles crew work. Connected, the booking service's own set, which adds chefs and divemasters. */
export const CREW_ROLES = CONNECTED ? ['Captain', 'Mate', 'Deckhand', 'Chef', 'Divemaster', 'Host'] : ['Captain', 'Mate', 'Deckhand', 'Host']

/** Zones an operator in the Americas is likely to run in. The list grows with the tenant base. */
export const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Puerto_Rico',
  'Pacific/Honolulu',
]

/**
 * The three certificates every yacht must hold before it can be published
 * (Screen 4 design note), then the optional ones. A kind is free text to the
 * API — an operator can record any other paper under a name of their own.
 */
export const CERTIFICATE_KINDS = {
  registration: { label: 'Registration', mandatory: true },
  insurance: { label: 'Insurance', mandatory: true },
  survey: { label: 'Survey', mandatory: true },
  coi: { label: 'Certificate of inspection', mandatory: false },
  radio: { label: 'Ship radio licence', mandatory: false },
}

/** "insurance" → "Insurance"; "flag_state_cert" → "Flag state cert". @param {string} kind */
export function certificateLabel(kind) {
  const known = CERTIFICATE_KINDS[/** @type {keyof typeof CERTIFICATE_KINDS} */ (kind)]
  if (known) return known.label
  const words = kind.replace(/[_-]+/g, ' ').trim()
  return words ? words[0].toUpperCase() + words.slice(1) : 'Certificate'
}

/** What a yacht's fuel costs a customer (the API's three). */
export const FUEL_POLICIES = {
  included: 'Included in the charter rate',
  metered: 'Metered — charged for what’s used',
  guest_pays: 'Guest pays for fuel',
}

export const FUEL_TYPES = ['Diesel', 'Gasoline', 'Electric', 'Hybrid']

/**
 * Every specification field, unset — the API's whole specification (§4.3),
 * so nothing it holds has nowhere to go. Numbers are 0 and text '' when not
 * stated; the fuel policy is one of `FUEL_POLICIES` or null.
 *
 * `description` and `guidelines` are what the booking widget tells guests
 * about the yacht. The API keeps neither yet (`canStore('yachtGuestInfo')`).
 */
export const blankSpecs = () => ({
  lengthFt: 0, beamFt: 0, draftFt: 0, displacementLb: 0, airDraftFt: 0,
  builder: '', model: '', year: 0, refitYear: 0, flagState: '',
  engineMake: '', engineCount: 0, horsepower: 0, fuel: '', fuelCapacityGal: 0, cruiseKnots: 0, maxKnots: 0, rangeNm: 0,
  cabins: 0, berths: 0, heads: 0, showers: 0, waterCapacityGal: 0,
  insuredCapacity: 0, certifiedCapacity: 0, minCrew: 0, lifeJacketsAdult: 0, lifeJacketsChild: 0,
  fuelPolicy: /** @type {string | null} */ (null), petsAllowed: false, smokingAllowed: false, shoesPolicy: '', accessibility: '',
  description: '', guidelines: '',
})

/** The most a yacht's description or guest guidelines may run to. */
export const GUEST_TEXT_LIMIT = 2000

/**
 * Whose photograph it is. A library photo (`file`) is stock imagery standing
 * in for the boat; anything uploaded is the operator's own.
 *
 * @param {{ file: string | null } | null} photo
 */
export const photoProvenance = (photo) => (!photo ? 'No photo yet' : photo.file ? 'Representative photography' : 'Operator’s photo')

/** A certificate this close to expiry is flagged (the crew rule: 60 / 30 / 7). */
export const CERTIFICATE_WARNING_DAYS = 60

/* ---------------------------------------------------------------------------
   Resolution
--------------------------------------------------------------------------- */

/**
 * The guest ceiling and why it is what it is.
 *
 * @param {YachtRecord} y
 */
export function guestCeiling(y) {
  const insured = y.specs.insuredCapacity || 0
  const certified = y.specs.certifiedCapacity || 0
  // A yacht added through the API carries the limit it was created with until its specification states one.
  if (!insured && !certified && y.capacityMax) {
    return {
      value: y.capacityMax,
      source: 'yacht',
      explanation: `Set to ${y.capacityMax} guests when the yacht was added. State the insured guest limit to confirm it.`,
    }
  }
  if (!insured) return { value: 0, source: 'insured', explanation: 'Set the insured guest limit to make this yacht bookable.' }
  if (certified && certified < insured) {
    return {
      value: certified,
      source: 'certified',
      explanation: `Certified for ${certified} guests, below the insured limit of ${insured}. The lower figure applies.`,
    }
  }
  return {
    value: insured,
    source: 'insured',
    explanation: certified
      ? `Insured for ${insured} guests (certified for ${certified}). The lower figure applies.`
      : `Insured for ${insured} guests.`,
  }
}

/**
 * Setup, breakdown and turnaround, each with its source.
 *
 * @param {YachtRecord} y
 * @param {State['workspace']['defaults']} defaults
 */
export function yachtBuffers(y, defaults) {
  /** @param {'setupMinutes'|'breakdownMinutes'|'turnaroundMinutes'} key */
  const resolve = (key) => {
    const own = y.turnaround[key]
    return own === null || own === undefined
      ? { minutes: defaults[key], inherited: true }
      : { minutes: own, inherited: false }
  }
  return {
    setup: resolve('setupMinutes'),
    breakdown: resolve('breakdownMinutes'),
    turnaround: resolve('turnaroundMinutes'),
  }
}

/**
 * A yacht with everything inherited or derived filled in.
 *
 * @param {YachtRecord} y
 * @param {State} s
 */
export function resolveYacht(y, s) {
  const record = s.fleets.find((f) => f.id === y.fleetId)
  const fleet = record ? resolveFleet(record, s) : null
  const regionId = y.regionId ?? fleet?.regionId ?? null
  const marinaId = y.homeMarinaId ?? fleet?.homeMarinaId ?? null
  const otherRegionIds = otherIds(regionId, y.otherRegionIds)
  const otherMarinaIds = otherIds(marinaId, y.otherMarinaIds)
  const region = s.regions.find((r) => r.id === regionId) ?? null
  const marina = s.marinas.find((m) => m.id === marinaId) ?? null
  const category = categoryName(s, y.categoryId)
  const ceiling = guestCeiling(y)
  const buffers = yachtBuffers(y, s.workspace.defaults)
  return {
    ...y,
    fleet,
    category,
    capacity: ceiling.value,
    ceiling,
    regionId,
    regionName: region?.name ?? '',
    /** Every region it operates in — its home first — for "yachts in Sarasota". */
    regionIds: regionId ? [regionId, ...otherRegionIds] : otherRegionIds,
    otherRegionNames: otherRegionIds.map((id) => s.regions.find((r) => r.id === id)?.name ?? '').filter(Boolean),
    marinaId,
    marina: marina?.name ?? '',
    /** Every marina it departs from, its home first. */
    marinaIds: marinaId ? [marinaId, ...otherMarinaIds] : otherMarinaIds,
    otherMarinaNames: otherMarinaIds.map((id) => s.marinas.find((m) => m.id === id)?.name ?? '').filter(Boolean),
    /** The zone its trips are shown in: its own, else its region's, else the company's (yacht → region → company). */
    timezone: y.timezoneOverride || (region?.timezone && isTimeZone(region.timezone) ? region.timezone : null) || s.workspace.timezone,
    /** Where sunset is worked out for its trips: its home marina, else its region's default point. */
    coordinates: marina?.coordinates ?? region?.coordinates ?? null,
    model: [y.specs.builder, y.specs.model].filter(Boolean).join(' '),
    /** "65′ Lagoon · Catamaran" — the line under a yacht's name everywhere. */
    subtitle: [y.specs.lengthFt ? `${formatLength(y.specs.lengthFt, s.workspace.measurement)} ${y.specs.builder}`.trim() : y.specs.builder, category]
      .filter(Boolean)
      .join(' · '),
    buffers,
    turnaroundMinutes: buffers.turnaround.minutes,
    hero: y.media.find((m) => m.hero) ?? y.media[0] ?? null,
  }
}

/**
 * A status as it reads in a sentence: "Azure is in maintenance", "Serenity is
 * in seasonal layup".
 */
const STATUS_PHRASE = {
  draft: 'a draft',
  active: 'in service',
  maintenance: 'in maintenance',
  offline: 'offline',
  seasonal_layup: 'in seasonal layup',
  retired: 'retired',
}

/** @param {string} status */
export const statusPhrase = (status) => STATUS_PHRASE[/** @type {keyof typeof STATUS_PHRASE} */ (status)] ?? status

/** Yachts that can carry a booking at all: not a draft, not retired. @param {{ status: string }} y */
export const isInFleet = (y) => y.status !== 'draft' && y.status !== 'retired'

/**
 * The stretch of time a trip takes the hull out of use: setup before the
 * guests board, breakdown after they leave, then turnaround before the next
 * trip's setup can start (PRD Screen 11 — "setup → guest window → breakdown →
 * turnaround").
 *
 * The buffers are the trip's own — the yacht's, lengthened where the
 * experience needs more (see `tripBuffers` in domain/experiences.js).
 *
 * @param {{ starts_at: string, ends_at: string }} trip
 * @param {{ setup: { minutes: number }, breakdown: { minutes: number }, turnaround: { minutes: number } }} buffers
 */
export function occupiedWindow(trip, buffers) {
  const { setup, breakdown, turnaround } = buffers
  return {
    from: addMinutes(trip.starts_at, -setup.minutes),
    to: addMinutes(trip.ends_at, breakdown.minutes + turnaround.minutes),
  }
}

/* ---------------------------------------------------------------------------
   Certificates
--------------------------------------------------------------------------- */

/**
 * @param {{ expires?: string | null } | null | undefined} cert
 * @param {string} today
 * @returns {{ state: 'missing'|'expired'|'expiring'|'valid', label: string, days: number | null }}
 */
export function certificateState(cert, today) {
  if (!cert) return { state: 'missing', label: 'Missing', days: null }
  // The API's rule: a certificate with no expiry date doesn't expire.
  if (!cert.expires) return { state: 'valid', label: 'Valid', days: null }
  const days = daysBetween(today, cert.expires)
  if (days < 0) return { state: 'expired', label: 'Expired', days }
  if (days <= CERTIFICATE_WARNING_DAYS) return { state: 'expiring', label: 'Expiring', days }
  return { state: 'valid', label: 'Valid', days }
}

/**
 * The certificate of a kind that counts — the one that lasts longest. A
 * renewal is a new certificate, not an edit (the API's rule), so the one it
 * replaced stays on the yacht as history and stops counting.
 *
 * @param {Pick<YachtRecord, 'certificates'>} y
 * @param {string} kind
 */
export function currentCertificate(y, kind) {
  /** @type {YachtRecord['certificates'][number] | null} */
  let best = null
  for (const c of y.certificates) {
    if (c.kind !== kind) continue
    if (!best) best = c
    else if (!c.expires !== !best.expires) best = c.expires ? best : c
    else if ((c.expires ?? '') !== (best.expires ?? '')) best = (c.expires ?? '') > (best.expires ?? '') ? c : best
    else if ((c.createdAt ?? '') > (best.createdAt ?? '')) best = c
  }
  return best
}

/**
 * Every kind on file or required, each with the certificate that counts and
 * the ones it replaced — required kinds first, then the rest by name.
 *
 * @param {Pick<YachtRecord, 'certificates'>} y
 */
export function certificateKinds(y) {
  const required = Object.entries(CERTIFICATE_KINDS).filter(([, m]) => m.mandatory).map(([kind]) => kind)
  const others = [...new Set(y.certificates.map((c) => c.kind))]
    .filter((k) => !required.includes(k))
    .sort((a, b) => certificateLabel(a).localeCompare(certificateLabel(b)))
  return [...required, ...others].map((kind) => {
    const current = currentCertificate(y, kind)
    return {
      kind,
      label: certificateLabel(kind),
      required: required.includes(kind),
      current,
      history: y.certificates
        .filter((c) => c.kind === kind && c !== current)
        .sort((a, b) => (b.expires ?? '9999').localeCompare(a.expires ?? '9999')),
    }
  })
}

/**
 * Certificate problems worth showing on a fleet card, most serious first.
 *
 * @param {Pick<YachtRecord, 'certificates'>} y
 * @param {string} today
 */
export function certificateWarnings(y, today) {
  /** @type {{ kind: string, tone: 'critical'|'warning', text: string }[]} */
  const warnings = []
  for (const { kind, label, required, current } of certificateKinds(y)) {
    const { state, days } = certificateState(current, today)
    if (state === 'missing' && required) warnings.push({ kind, tone: 'critical', text: `${label} missing` })
    if (state === 'expired') {
      warnings.push({ kind, tone: required || current?.mandatory ? 'critical' : 'warning', text: `${label} expired ${formatCalendarDate(current?.expires ?? '', 'medium')}` })
    }
    if (state === 'expiring') {
      warnings.push({ kind, tone: 'warning', text: `${label} expires in ${days} day${days === 1 ? '' : 's'}` })
    }
  }
  return warnings.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'critical' ? -1 : 1))
}

/* ---------------------------------------------------------------------------
   Publishing
--------------------------------------------------------------------------- */

/**
 * What stands between a draft and the booking site (Screen 4 design note:
 * "publishing is blocked until category, capacity, and mandatory certificates
 * are valid"). Each check names the tab that fixes it.
 *
 * @param {Yacht} y
 * @param {string} today
 */
export function publishReadiness(y, today) {
  // Registration, insurance and survey on file and in date — and, the API's rule, no paper marked mandatory expired.
  const badCerts = certificateKinds(y).filter(({ required, current }) => {
    const { state } = certificateState(current, today)
    return (required && state === 'missing') || (state === 'expired' && (required || current?.mandatory))
  })
  const captains = y.crewRequirements.find((r) => r.role === 'Captain' && !r.aboveGuests)
  const described = canStore('photoDetails')
  const photosWithoutAlt = described ? y.media.filter((m) => !m.alt.trim()).length : 0

  const checks = [
    {
      id: 'identity',
      tab: '',
      ok: Boolean(y.name.trim() && y.category && y.hullId.trim()),
      label: 'Name, category and hull ID',
      detail: !y.hullId.trim() ? 'Add the hull identification number.' : !y.category ? 'Choose a category.' : null,
    },
    {
      id: 'capacity',
      tab: 'specifications',
      ok: y.capacity > 0 && y.ceiling.source !== 'yacht',
      label: 'Insured guest limit',
      detail: y.capacity > 0 && y.ceiling.source !== 'yacht' ? null : 'Enter the insured guest limit from the policy.',
    },
    {
      id: 'certificates',
      tab: 'certificates',
      ok: badCerts.length === 0,
      label: 'Registration, insurance and survey valid',
      detail: badCerts.length
        ? `${badCerts.map((k) => k.label).join(', ')} ${badCerts.length === 1 ? 'is' : 'are'} missing or expired.`
        : null,
    },
    {
      id: 'crew',
      tab: 'crew',
      ok: Boolean(captains && captains.count >= 1),
      label: 'A captain on every trip',
      detail: captains ? null : 'Require at least one captain.',
    },
    {
      id: 'media',
      tab: 'media',
      ok: y.media.length > 0 && y.media.some((m) => m.hero) && photosWithoutAlt === 0,
      label: described ? 'A hero photo, every photo described' : 'A cover photo',
      detail: !y.media.length
        ? described
          ? 'Add at least one photo and mark it as the hero.'
          : 'Add at least one photo. The first is the cover.'
        : photosWithoutAlt
          ? `${photosWithoutAlt} photo${photosWithoutAlt === 1 ? ' needs' : 's need'} alt text.`
          : !y.media.some((m) => m.hero)
            ? 'Mark one photo as the hero.'
            : null,
    },
  ]
  return { checks, ready: checks.every((c) => c.ok), missing: checks.filter((c) => !c.ok).length }
}

/* ---------------------------------------------------------------------------
   Crew requirements
--------------------------------------------------------------------------- */

/**
 * The crew a trip of this size needs — "Captain", "Captain + mate".
 *
 * @param {Pick<YachtRecord, 'crewRequirements'>} y
 * @param {number} guests
 */
export function crewFor(y, guests) {
  const roles = y.crewRequirements.filter((r) => !r.aboveGuests || guests > r.aboveGuests)
  if (!roles.length) return 'No crew set'
  return roles
    .map((r, i) => {
      const name = i === 0 ? r.role : r.role.toLowerCase()
      return r.count > 1 ? `${r.count} ${name}s` : name
    })
    .join(' + ')
}

/**
 * The baseline, stated as a sentence per rule: "Mate required above 12 guests".
 *
 * @param {Pick<YachtRecord, 'crewRequirements'>} y
 */
export function crewSummary(y) {
  const base = y.crewRequirements.filter((r) => !r.aboveGuests)
  const extra = y.crewRequirements.filter((r) => r.aboveGuests)
  const baseText = crewFor({ crewRequirements: base }, 0)
  return extra.length
    ? `${baseText} + ${extra.map((r) => `${r.role.toLowerCase()} above ${r.aboveGuests}`).join(', ')}`
    : baseText
}

/* ---------------------------------------------------------------------------
   Maintenance windows and blackouts
--------------------------------------------------------------------------- */

export const MAINTENANCE_KINDS = {
  scheduled: 'Scheduled service',
  unscheduled: 'Unscheduled repair',
  haul_out: 'Haul-out',
  survey: 'Survey',
  owner_use: 'Owner use',
}

/**
 * What kind of work a window is. The booking service keeps no kind, so a
 * connected window is maintenance and nothing narrower.
 *
 * @param {{ kind: string }} w
 */
export const maintenanceLabel = (w) =>
  (canStore('maintenanceDetails') && MAINTENANCE_KINDS[/** @type {keyof typeof MAINTENANCE_KINDS} */ (w.kind)]) || 'Maintenance'

/**
 * A window's state for display. Only `scheduled`, `completed` and `cancelled`
 * are stored; "in progress" and "awaiting sign-off" follow from the dates.
 *
 * @param {{ status: string, from: string, to: string }} w
 * @param {string} today
 */
export function windowState(w, today) {
  if (w.status === 'completed') return 'Completed'
  if (w.status === 'cancelled') return 'Cancelled'
  if (today < w.from) return 'Scheduled'
  if (today <= w.to) return 'In progress'
  return 'Awaiting sign-off'
}

/** @param {{ status: string, to: string }} w @param {string} today */
export const isOpenWindow = (w, today) => w.status === 'scheduled' && w.to >= today

/**
 * @param {{ from: string, to: string }} a
 * @param {{ from: string, to: string }} b
 */
export const rangesOverlap = (a, b) => a.from <= b.to && b.from <= a.to

/** "Sep 11–14" or "Sep 29". @param {{ from: string, to: string }} w */
export function windowLabel(w) {
  return w.from === w.to ? formatCalendarDate(w.from, 'short') : formatDateRange(w.from, w.to)
}

/** @param {{ from: string, to: string }} w */
export function windowDays(w) {
  return daysBetween(w.from, w.to) + 1
}

/**
 * What stops this hull sailing on this local date, if anything. Only a
 * scheduled window that blocks bookings counts: a completed window released
 * the hull early, and a cancelled one never took it.
 *
 * @param {State} s
 * @param {string} yachtId
 * @param {string} date
 * @returns {{ type: 'maintenance', record: State['maintenance'][number] } | { type: 'blackout', record: State['blackouts'][number] } | null}
 */
export function blockOn(s, yachtId, date) {
  const window = s.maintenance.find(
    (m) => m.yachtId === yachtId && m.blocksBookings && m.status === 'scheduled' && date >= m.from && date <= m.to,
  )
  if (window) return { type: 'maintenance', record: window }
  const blackout = s.blackouts.find(
    (b) => b.status === 'active' && b.yachtIds.includes(yachtId) && date >= b.from && date <= b.to,
  )
  if (blackout) return { type: 'blackout', record: blackout }
  return null
}
