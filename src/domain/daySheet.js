import { contactOf, crewEligibility, crewSlots, documentStatus, lookup, outstanding, tripFor } from './bookings'
import { BOOKING_STATUS } from './status'
import { formatMoney } from './money'
import { formatCalendarDate, localDate } from './time'
import { listJoin } from '../lib/text'

/**
 * The dock's day (PRD §11.3 Screens 27–29, §13.7, SDD §6.4): every departure
 * on a date with the parties sailing on it, and — for each party — exactly
 * what stands between them and the boat.
 *
 * Check-in needs the trip to be today in the marina's zone (SDD: "requires
 * the trip to be today in the resolved zone"), every required document
 * signed, the balance settled, the crew confirmed and eligible, a damage hold
 * authorized where the tour type asks for one, and at least one guest here.
 * Each of those is a blocker the dock can usually clear on the spot: sign on
 * the tablet, take the balance, authorize the hold.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {{ id: 'date'|'status'|'documents'|'balance'|'crew'|'hold'|'party', text: string }} Blocker
 */

/** Statuses that appear on a day sheet: still sailing, or how the day ended. */
const ON_SHEET = new Set(['confirmed', 'checked_in', 'in_progress', 'completed', 'no_show'])

/** Crew counts as confirmed once accepted (or already done). */
const CONFIRMED = new Set(['accepted', 'completed'])

/** Statuses of a party that has boarded, or has been and gone. */
const ABOARD = new Set(['checked_in', 'in_progress', 'completed'])

/**
 * Every party on the same departure as `b` that is still sailing — itself
 * alone for a private charter.
 *
 * @param {State} s
 * @param {Booking} b
 */
function shipmates(s, b) {
  if (lookup(s).experiences.get(b.experienceId)?.mode !== 'shared') return [b]
  return s.bookings.filter((x) => x.offeringId === b.offeringId && x.starts_at === b.starts_at && ON_SHEET.has(x.status) && x.status !== 'no_show')
}

/**
 * Whose assignments crew the departure. On a shared trip the crew sails with
 * every party, whichever booking it was staffed through, so a second party
 * isn't told it has no captain.
 *
 * @param {State} s
 * @param {Booking} b
 */
function crewHolder(s, b) {
  return shipmates(s, b).find((x) => x.assignments.some((a) => a.state !== 'declined' && a.state !== 'released')) ?? b
}

/**
 * Where one party stands for check-in. `arrived` is the guests ticked as here
 * (all of them when not given); `holdAuthorized` overrides the booking's own
 * record while the dock is mid-way through authorizing.
 *
 * @param {State} s
 * @param {Booking} b
 * @param {{ arrived?: string[] | null, holdAuthorized?: boolean | null }} [draft]
 */
export function checkInPicture(s, b, { arrived = null, holdAuthorized = null } = {}) {
  const l = lookup(s)
  const date = localDate(b.starts_at, b.timezone)
  const today = date === s.workspace.today
  const docs = documentStatus(b)
  const unsigned = docs.waiversRequired ? b.guests.filter((g) => g.waiver !== 'signed') : []
  const owed = outstanding(b)
  const experience = l.experiences.get(b.experienceId) ?? null
  // No damage-hold step when the module is off (Settings · Plan & modules).
  const holdAmount = s.workspace.modules?.damageHolds === false ? null : (experience?.damageHold ?? null)
  const held = holdAuthorized ?? (b.damageHold?.state === 'authorized' || b.damageHold?.state === 'released' || b.damageHold?.state === 'captured')
  const holder = crewHolder(s, b)
  const aboard = shipmates(s, b).reduce((n, x) => n + x.guests.length, 0)
  const crew = crewSlots(holder, s).map((slot) => {
    if (!slot.assignment || !slot.person) return { ...slot, problem: `No ${slot.role.toLowerCase()} assigned` }
    if (!CONFIRMED.has(slot.assignment.state)) return { ...slot, problem: `${slot.person.name} hasn’t accepted the ${slot.role.toLowerCase()} offer` }
    if (b.status !== 'confirmed') return { ...slot, problem: null }
    const check = crewEligibility(s, slot.person, { ...tripFor(holder, slot.role), guests: aboard })
    return { ...slot, problem: check.ok ? null : `${slot.person.name} can’t be ${slot.role.toLowerCase()} — ${check.problems[0].charAt(0).toLowerCase()}${check.problems[0].slice(1)}` }
  })
  const here = arrived ?? b.checkIn?.arrived ?? b.guests.map((g) => g.id)

  /** @type {Blocker[]} */
  const blockers = []
  if (!today) blockers.push({ id: 'date', text: `This trip is on ${formatCalendarDate(date, 'weekday')} — check-in opens on the day` })
  if (b.status !== 'confirmed') blockers.push({ id: 'status', text: `${b.id} is ${BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)].toLowerCase()}` })
  if (!docs.agreementSigned) blockers.push({ id: 'documents', text: 'Charter agreement unsigned' })
  if (unsigned.length) blockers.push({ id: 'documents', text: `${unsigned.length} waiver${unsigned.length === 1 ? '' : 's'} unsigned` })
  if (owed.amount_cents > 0) blockers.push({ id: 'balance', text: `Balance ${formatMoney(owed, { cents: true })} outstanding` })
  for (const c of crew.filter((x) => x.problem)) blockers.push({ id: 'crew', text: /** @type {string} */ (c.problem) })
  if (holdAmount && !held) blockers.push({ id: 'hold', text: `Damage hold of ${formatMoney(holdAmount)} not authorized` })
  if (!here.length) blockers.push({ id: 'party', text: 'Nobody ticked as here' })

  return {
    date,
    today,
    docs,
    unsigned,
    owed,
    crew,
    holdAmount,
    held,
    arrived: here,
    blockers,
    canCheckIn: blockers.length === 0,
    summary: blockers.length ? `Check-in is blocked: ${listJoin(blockers.map((x, i) => (i === 0 ? x.text : x.text.charAt(0).toLowerCase() + x.text.slice(1))))}.` : 'Ready for check-in',
  }
}

/**
 * The day-sheet label for a party: its check-in state in words.
 *
 * @param {State} s
 * @param {Booking} b
 */
export function dockState(s, b) {
  if (b.status === 'checked_in') return { label: 'Checked in', tone: 'active' }
  if (b.status === 'in_progress') return { label: 'In progress', tone: 'active' }
  if (b.status === 'completed') return { label: 'Completed', tone: 'success' }
  if (b.status === 'no_show') return { label: 'No-show', tone: 'critical' }
  const picture = checkInPicture(s, b)
  const real = picture.blockers.filter((x) => x.id !== 'date')
  if (!real.length) return { label: 'Ready for check-in', tone: 'success' }
  const first = real[0]
  return {
    label: first.id === 'balance' ? 'Balance due' : first.id === 'documents' ? 'Documents pending' : first.id === 'crew' ? 'Captain needed' : first.id === 'hold' ? 'Hold needed' : 'Check-in blocked',
    tone: 'warning',
  }
}

/**
 * Every departure on a date, earliest first. A shared trip is one departure
 * with each party on it; a private charter is one departure with one party.
 *
 * @param {State} s
 * @param {string} date
 * @param {{ yachtId?: string }} [filter]
 */
export function departuresOn(s, date, { yachtId = '' } = {}) {
  const l = lookup(s)
  const bookings = s.bookings
    .filter((b) => ON_SHEET.has(b.status) && localDate(b.starts_at, b.timezone) === date && (!yachtId || b.yachtId === yachtId))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id))
  /** @type {Map<string, Booking[]>} */
  const groups = new Map()
  for (const b of bookings) {
    const experience = l.experiences.get(b.experienceId)
    const key = experience?.mode === 'shared' ? `${b.offeringId}@${b.starts_at}` : b.id
    groups.set(key, [...(groups.get(key) ?? []), b])
  }
  return [...groups.entries()].map(([key, parties]) => {
    const first = parties[0]
    const yacht = l.yachts.get(first.yachtId) ?? null
    const experience = l.experiences.get(first.experienceId) ?? null
    const sailing = parties.filter((b) => b.status !== 'no_show')
    const crew = crewSlots(crewHolder(s, sailing[0] ?? first), s)
    const rows = parties.map((b) => ({
      booking: b,
      /** The lead guest as the booking recorded them. */
      customer: contactOf(b, s),
      state: dockState(s, b),
      picture: checkInPicture(s, b),
    }))
    const waiting = sailing.filter((b) => b.status === 'confirmed')
    return {
      key,
      starts_at: first.starts_at,
      ends_at: parties.reduce((latest, b) => (b.ends_at > latest ? b.ends_at : latest), first.ends_at),
      timezone: first.timezone,
      yacht,
      experience,
      shared: experience?.mode === 'shared',
      crew,
      parties: rows,
      booked: sailing.reduce((n, b) => n + b.guests.length, 0),
      aboard: parties.filter((b) => ABOARD.has(b.status)).reduce((n, b) => n + (b.checkIn?.arrived.length ?? b.guests.length), 0),
      owed: rows.reduce((n, r) => n + (r.booking.status === 'confirmed' ? r.picture.owed.amount_cents : 0), 0),
      /** The parties the boat waits for, and the ones that are aboard. */
      waiting,
      checkedIn: sailing.filter((b) => b.status === 'checked_in'),
      departed: parties.some((b) => b.status === 'in_progress' || b.status === 'completed'),
      returned: sailing.length > 0 && sailing.every((b) => b.status === 'completed'),
      sailing,
    }
  })
}

/** @typedef {ReturnType<typeof departuresOn>[number]} Departure */

/**
 * What can happen to a departure next, from the dock: send it off once every
 * party still expected is checked in, or bring it back once it has left. The
 * reason says why the button isn't there yet.
 *
 * @param {Departure} d
 * @param {string} today
 */
export function departureStep(d, today) {
  const date = localDate(d.starts_at, d.timezone)
  if (d.returned) return { step: /** @type {const} */ ('done'), reason: 'Back at the dock' }
  if (d.sailing.some((b) => b.status === 'in_progress')) return { step: /** @type {const} */ ('return'), reason: '' }
  if (!d.sailing.length) return { step: /** @type {const} */ ('none'), reason: 'Nobody sailed' }
  if (date !== today) return { step: /** @type {const} */ ('none'), reason: date > today ? 'Sails on another day' : 'Not checked in on the day' }
  if (d.waiting.length) {
    return {
      step: /** @type {const} */ ('none'),
      reason: d.checkedIn.length ? `Waiting for ${d.waiting.length} more ${d.waiting.length === 1 ? 'party' : 'parties'}` : 'Departs once checked in',
    }
  }
  return { step: /** @type {const} */ ('depart'), reason: '' }
}

/**
 * The middle value of a list of numbers, or null for an empty list.
 *
 * @param {number[]} values
 */
function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

/**
 * The day in numbers, for the strip above the sheet. Check-in time per party
 * is the dock's success metric (PRD §13.7), so the median is kept.
 *
 * @param {Departure[]} departures
 */
export function daySummary(departures) {
  const parties = departures.flatMap((d) => d.parties)
  return {
    departures: departures.length,
    guests: departures.reduce((n, d) => n + d.booked, 0),
    parties: parties.filter((p) => p.booking.status !== 'no_show').length,
    ready: parties.filter((p) => p.state.label === 'Ready for check-in').length,
    blocked: parties.filter((p) => p.state.tone === 'warning'),
    aboard: parties.filter((p) => ABOARD.has(p.booking.status)).length,
    owed: parties.reduce((n, p) => n + (p.booking.status === 'confirmed' ? p.picture.owed.amount_cents : 0), 0),
    medianSeconds: median(parties.map((p) => p.booking.checkIn?.seconds).filter((x) => typeof x === 'number')),
  }
}

/**
 * Seconds as the dock reads them: "48 s", "1 min 42 s".
 *
 * @param {number} seconds
 */
export function formatSeconds(seconds) {
  const m = Math.floor(seconds / 60)
  const r = Math.round(seconds % 60)
  return m ? `${m} min${r ? ` ${r} s` : ''}` : `${r} s`
}

/**
 * Find a party from what the dock typed or scanned: a booking reference, a
 * check-in code from the confirmation email (`AQSYNC:AQ-1048`), a guest's
 * name or the last digits of the lead guest's phone. Today's parties first.
 *
 * @param {State} s
 * @param {string} query
 * @param {string} date
 */
export function lookupParty(s, query, date) {
  const raw = query.trim()
  if (!raw) return []
  const ref = raw.match(/[A-Z]{2,5}-\d{3,}/i)?.[0]?.toUpperCase()
  const candidates = s.bookings.filter((b) => ON_SHEET.has(b.status))
  if (ref) return candidates.filter((b) => b.id === ref)
  const q = raw.toLowerCase()
  const digits = raw.replace(/\D/g, '')
  return candidates
    .filter((b) => {
      const c = contactOf(b, s)
      const names = [c?.name ?? '', ...b.guests.map((g) => g.name ?? '')].join(' ').toLowerCase()
      return (digits.length < raw.length && names.includes(q)) || (digits.length >= 4 && (c?.phone ?? '').replace(/\D/g, '').endsWith(digits))
    })
    .sort((a, b) => Number(localDate(b.starts_at, b.timezone) === date) - Number(localDate(a.starts_at, a.timezone) === date) || a.starts_at.localeCompare(b.starts_at))
    .slice(0, 8)
}

/**
 * The passenger manifest for the departure a booking sails on (PRD §11.3
 * Screen 29): everyone aboard — every party on a shared trip — with each
 * guest's details and answers, the booking answers that matter at sea
 * (emergency contact first), signature status, equipment and crew.
 *
 * @param {State} s
 * @param {string} bookingId
 */
export function manifestFor(s, bookingId) {
  const b = s.bookings.find((x) => x.id === bookingId)
  if (!b || !ON_SHEET.has(b.status)) return null
  const departure = departuresOn(s, localDate(b.starts_at, b.timezone)).find((d) => d.parties.some((p) => p.booking.id === bookingId))
  if (!departure) return null
  const l = lookup(s)
  const experience = departure.experience
  const parties = departure.parties.filter((p) => p.booking.status !== 'no_show')
  const answered = (/** @type {{ id: string }} */ q) => parties.some((p) => p.booking.answers[q.id] || p.booking.guests.some((g) => g.answers[q.id]))
  const asked = experience?.questions.filter((q) => !q.archived || answered(q)) ?? []
  const perGuest = asked.filter((q) => q.perGuest)
  // The emergency contact leads: it is what the manifest is for.
  const perBooking = asked.filter((q) => !q.perGuest).sort((a, b) => Number(b.id === 'emergency') - Number(a.id === 'emergency'))
  const crew = departure.crew.filter((slot) => slot.person && slot.assignment && slot.assignment.state !== 'declined' && slot.assignment.state !== 'released')

  return {
    departure,
    perGuest,
    perBooking,
    crew,
    parties: parties.map((p) => {
      const x = p.booking
      const arrived = ABOARD.has(x.status) && x.checkIn ? new Set(x.checkIn.arrived) : null
      return {
        ...p,
        agreement: x.documents.find((d) => d.name === 'Charter agreement') ?? null,
        guests: x.guests.map((g) => ({ ...g, present: arrived ? arrived.has(g.id) : null })),
        addons: x.addons.map((a) => ({ name: l.addons.get(a.addonId)?.name ?? 'A removed add-on', quantity: a.quantity })),
        equipment: (x.resources ?? []).map((r) => {
          const resource = s.resources.find((y) => y.id === r.resourceId)
          return { name: resource?.name ?? 'A removed resource', quantity: r.quantity }
        }),
      }
    }),
    guests: parties.reduce((n, p) => n + p.booking.guests.length, 0),
    present: parties.every((p) => ABOARD.has(p.booking.status) && p.booking.checkIn)
      ? parties.reduce((n, p) => n + (p.booking.checkIn?.arrived.length ?? 0), 0)
      : null,
  }
}

/**
 * Damage holds still authorised on trips that are over — left for the dock
 * by a captain who reported damage from the crew app. Each waits for someone
 * to inspect the boat and release the hold or charge part of it.
 *
 * @param {State} s
 */
export function holdsToSettle(s) {
  const l = lookup(s)
  return s.bookings
    .filter((b) => b.status === 'completed' && b.damageHold?.state === 'authorized')
    .map((b) => ({
      booking: b,
      hold: /** @type {NonNullable<typeof b.damageHold>} */ (b.damageHold),
      customer: contactOf(b, s),
      yacht: l.yachts.get(b.yachtId) ?? null,
      date: localDate(b.starts_at, b.timezone),
    }))
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
}
