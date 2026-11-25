import { daysBetween, formatCalendarDate } from './time'

/**
 * Crew rules that need no bookings (PRD §11.3 Screens 24–25, SDD §4.6, §7.9):
 * what each role must hold, whether a certificate is still good on a date,
 * where someone is qualified and how high they rank there, and when they're
 * away. `domain/bookings.js` adds what needs bookings — overlaps and daily
 * hours — and `domain/crewViews.js` builds the screens' rows.
 *
 * Certificate expiry is enforced, not reported (SDD §4.6): a mandatory
 * certificate that expires before the trip date makes the person ineligible
 * for that trip, on its own.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['crew'][number]} CrewMember
 * @typedef {CrewMember['certificates'][number]} Certificate
 * @typedef {State['crewUnavailability'][number]} Unavailability
 */

/**
 * The certificates and papers a crew member can hold. The first five decide
 * what roles they can crew (`ROLE_CERTIFICATES`). The rest are the papers a
 * captain is hired on, as the booking service lists them
 * (`GET /v2/admin/crew-certification-kinds`, keyed by its codes): a CPR card
 * is the console's "First aid & CPR". `expires: false` papers — a CV, a
 * résumé — never lapse and ground nobody; `papers` ones need no number.
 *
 * @type {Record<string, { label: string, short: string, note: string, maxGuests?: number, expires?: false, papers?: true }>}
 */
export const CERTIFICATE_KINDS = {
  uscg_master: { label: 'USCG Master', short: 'Master', note: 'Captain’s licence for any number of passengers.' },
  uscg_oupv: { label: 'USCG OUPV (six-pack)', short: 'OUPV', note: 'Captain’s licence for up to 6 paying passengers.', maxGuests: 6 },
  stcw: { label: 'STCW Basic Safety', short: 'STCW', note: 'Sea survival, fire-fighting and first aid at sea.' },
  first_aid: { label: 'First aid & CPR', short: 'First aid', note: 'Required of every captain.' },
  food_handler: { label: 'Food handler', short: 'Food handler', note: 'For hosts serving food and drink.' },
  mmc: { label: 'Merchant Mariner Credential (MMC)', short: 'MMC', note: 'The U.S. Coast Guard credential a captain’s licence is endorsed on.', papers: true },
  state_drivers_license: { label: 'State driver’s license', short: 'Driver’s license', note: 'For crew who drive guests or the trailer.', papers: true },
  drug_consortium_certificate: { label: 'Drug consortium certificate', short: 'Drug consortium', note: 'Membership of a random drug-testing consortium.', papers: true },
  cv: { label: 'CV', short: 'CV', note: 'Kept on file. It never expires and doesn’t decide what they can crew.', expires: false, papers: true },
  resume: { label: 'Résumé', short: 'Résumé', note: 'Kept on file. It never expires and doesn’t decide what they can crew.', expires: false, papers: true },
}

/** The booking service's own kind for each of the console's that has one — the rest go by their name. */
export const API_KIND_CODES = /** @type {Record<string, string>} */ ({
  first_aid: 'cpr_certificate',
  mmc: 'mmc',
  state_drivers_license: 'state_drivers_license',
  drug_consortium_certificate: 'drug_consortium_certificate',
  cv: 'cv',
  resume: 'resume',
})

/**
 * What each role must hold on the trip date. A captain needs a licence — a
 * Master's, or an OUPV for six passengers or fewer — and first aid. Mates and
 * deckhands need STCW.
 */
export const ROLE_CERTIFICATES = {
  Captain: { licence: ['uscg_master', 'uscg_oupv'], all: ['first_aid'] },
  Mate: { licence: [], all: ['stcw'] },
  Deckhand: { licence: [], all: ['stcw'] },
  Host: { licence: [], all: [] },
}

export const EMPLOYMENT = {
  staff: 'Staff',
  contractor: 'Contractor',
  owner_operator: 'Owner-operator',
}

export const UNAVAILABILITY_KINDS = {
  time_off: 'Time off',
  sickness: 'Sickness',
  training: 'Training',
  other_work: 'Other work',
}

/** One word for a grid cell. */
export const AWAY_SHORT = { time_off: 'Off', sickness: 'Sick', training: 'Training', other_work: 'Away' }

/** Warnings go out 60, 30 and 7 days before a certificate expires (PRD Screen 24). */
export const CERTIFICATE_STEPS = [60, 30, 7]

/** The expiry of a certificate that never expires — the booking service can hold one. */
export const NEVER = '9999-12-31'

/** Time between two trips for travel and turnaround, so nobody is double-booked across marinas. */
export const CREW_TRAVEL_MINUTES = 30

/* ---------------------------------------------------------------------------
   Certificates
--------------------------------------------------------------------------- */

/**
 * Where a certificate stands today: expired, or inside the 7 / 30 / 60-day
 * warning, or valid.
 *
 * @param {Pick<Certificate, 'expiresOn'>} cert
 * @param {string} today
 */
export function certificateStatus(cert, today) {
  if (cert.expiresOn === NEVER) return { key: /** @type {const} */ ('valid'), days: Infinity, label: 'Doesn’t expire', badge: 'Valid' }
  const days = daysBetween(today, cert.expiresOn)
  if (days < 0) return { key: /** @type {const} */ ('expired'), days, label: `Expired ${formatCalendarDate(cert.expiresOn, 'medium')}`, badge: 'Certificate expired' }
  const step = [...CERTIFICATE_STEPS].sort((a, b) => a - b).find((n) => days <= n)
  if (step) return { key: /** @type {const} */ (`d${step}`), days, label: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`, badge: 'Certificate expiring' }
  return { key: /** @type {const} */ ('valid'), days, label: `Valid to ${formatCalendarDate(cert.expiresOn, 'medium')}`, badge: 'Valid' }
}

/**
 * A certificate kind's details by its code.
 *
 * @param {string} kind
 * @returns {{ label: string, short: string, note: string, maxGuests?: number }}
 */
export const kindOf = (kind) => CERTIFICATE_KINDS[kind] ?? { label: kind, short: kind, note: '' }

/** Whether a kind of certificate lapses — a CV doesn't; one the console doesn't know may. @param {string} kind */
export const kindExpires = (kind) => CERTIFICATE_KINDS[kind]?.expires !== false

/** @param {CrewMember} person @param {string} kind */
const held = (person, kind) => person.certificates.filter((c) => c.kind === kind).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0] ?? null

/**
 * Why this person can't take this role on this trip — role held, licence,
 * certificates valid on the date — or null.
 *
 * @param {CrewMember} person
 * @param {string} role
 * @param {{ date: string, guests: number }} trip
 */
export function roleProblem(person, role, { date, guests }) {
  if (!person.roles.includes(role)) return `Doesn’t work as a ${role.toLowerCase()}`
  const rules = ROLE_CERTIFICATES[/** @type {keyof typeof ROLE_CERTIFICATES} */ (role)] ?? { licence: [], all: [] }
  if (rules.licence.length) {
    const licences = rules.licence.map((k) => held(person, k)).filter((c) => c !== null)
    if (!licences.length) return 'Holds no captain’s licence'
    const usable = licences.filter((c) => c.expiresOn >= date)
    if (!usable.length) {
      const latest = licences.sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0]
      return `${kindOf(latest.kind).label} expired ${formatCalendarDate(latest.expiresOn, 'medium')}`
    }
    if (!usable.some((c) => guests <= (kindOf(c.kind).maxGuests ?? Infinity))) {
      return `OUPV licence covers up to 6 passengers — this trip has ${guests}`
    }
  }
  for (const kind of rules.all) {
    const cert = held(person, kind)
    const label = kindOf(kind).label
    if (!cert) return `No ${label} on file`
    if (cert.expiresOn < date) return `${label} expired ${formatCalendarDate(cert.expiresOn, 'medium')}`
  }
  return null
}

/**
 * The certificates a role needs that this person holds, soonest to expire
 * first — what an assignment's warning reads from.
 *
 * @param {CrewMember} person
 * @param {string} role
 */
export function roleCertificates(person, role) {
  const rules = ROLE_CERTIFICATES[/** @type {keyof typeof ROLE_CERTIFICATES} */ (role)] ?? { licence: [], all: [] }
  return person.certificates
    .filter((c) => rules.licence.includes(c.kind) || rules.all.includes(c.kind))
    .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))
}

/**
 * "STCW Basic Safety expires in 6 days" for the first of a person's role
 * certificates inside the 60-day window, or null.
 *
 * @param {CrewMember} person
 * @param {string} today
 * @param {string} [role]
 */
export function certificateWarning(person, today, role) {
  const certs = role ? roleCertificates(person, role) : [...person.certificates].sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))
  for (const c of certs) {
    const st = certificateStatus(c, today)
    if (st.key !== 'valid' && st.key !== 'expired') return `${kindOf(c.kind).label} ${st.label.toLowerCase()}`
  }
  return null
}

/** The licence or main certificate to show beside a name. @param {CrewMember} person */
export function headlineCertificate(person) {
  const order = ['uscg_master', 'uscg_oupv', 'stcw', 'food_handler', 'first_aid']
  const c = [...person.certificates].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0]
  return c ? kindOf(c.kind).label : 'No certificates'
}

/* ---------------------------------------------------------------------------
   Qualifications, time off
--------------------------------------------------------------------------- */

/**
 * The person's rank on a yacht — 1 is the regular crew, 2 the first back-up —
 * or null if they aren't checked out on it.
 *
 * @param {CrewMember} person
 * @param {string} yachtId
 */
export const priorityOn = (person, yachtId) => person.qualifications.find((q) => q.yachtId === yachtId)?.priority ?? null

/** @param {number | null} p */
export const priorityLabel = (p) => (p === 1 ? 'Regular' : p === 2 ? 'First back-up' : p ? `Back-up ${p - 1}` : 'Not checked out')

/**
 * The time-off window that covers any part of a date range, if any.
 *
 * @param {Unavailability[]} list
 * @param {string} crewId
 * @param {string} from YYYY-MM-DD
 * @param {string} [to]
 */
export function awayOn(list, crewId, from, to = from) {
  return list.find((u) => u.crewId === crewId && u.from <= to && from <= u.to) ?? null
}

/** "Time off · Sep 24–27". @param {Unavailability} u */
export function awayLabel(u) {
  const dates = u.from === u.to ? formatCalendarDate(u.from, 'medium') : `${formatCalendarDate(u.from, 'short')} – ${formatCalendarDate(u.to, 'medium')}`
  return `${UNAVAILABILITY_KINDS[/** @type {keyof typeof UNAVAILABILITY_KINDS} */ (u.kind)] ?? 'Away'} · ${dates}`
}

/** "Captain", "Captain · Mate". @param {CrewMember} person */
export const rolesLabel = (person) => person.roles.join(' · ')

/** Hours as "8 h", "7.5 h". @param {number} minutes */
export const hoursLabel = (minutes) => {
  const h = minutes / 60
  return `${Number.isInteger(h) ? h : h.toFixed(1)} h`
}
