import { crewCommitments, crewEligibility, crewSlots, isLive, lookup, tripFor } from './bookings'
import { ROLE_CERTIFICATES, awayOn, certificateStatus, kindOf, priorityOn, roleProblem } from './crew'
import { contentions, heldDuring, usableOn } from './resources'
import { addDays, daysBetween, localDate, minutesBetween, zonedInstant } from './time'

/**
 * Crew & resources selectors (PRD §11.3 Screens 24–26): the rows the board,
 * the roster, the certificate tracker, the availability grid and the
 * inventory read. Each answer comes with its consequence in words, because
 * "a trip that cannot be staffed is loud, not silent" (PRD §13.6).
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['crew'][number]} CrewMember
 * @typedef {State['bookings'][number]} Booking
 */

/* ---------------------------------------------------------------------------
   Assignment board (Screen 25)
--------------------------------------------------------------------------- */

/**
 * Trips between two dates with the roles each needs, who fills them, and
 * anything wrong with the people already on them — soonest first.
 *
 * @param {State} s
 * @param {{ from: string, to: string, yachtId?: string }} range
 */
export function boardTrips(s, { from, to, yachtId = '' }) {
  const l = lookup(s)
  const today = s.workspace.today
  return s.bookings
    .filter((b) => isLive(b) && b.status !== 'in_progress' && (!yachtId || b.yachtId === yachtId))
    .filter((b) => {
      const d = localDate(b.starts_at, b.timezone)
      return d >= from && d <= to && b.ends_at > s.workspace.now
    })
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((b) => {
      const date = localDate(b.starts_at, b.timezone)
      const slots = crewSlots(b, s).map((slot) => {
        const check = slot.person ? crewEligibility(s, slot.person, tripFor(b, slot.role)) : null
        return { ...slot, conflict: check?.problems[0] ?? null, warning: check?.warnings.find((w) => !/back-up/i.test(w)) ?? null }
      })
      const open = slots.filter((x) => !x.assignment)
      const waiting = slots.filter((x) => x.assignment?.state === 'offered')
      const days = daysBetween(today, date)
      const urgency = open.length ? (days <= 2 ? 'critical' : days <= 7 ? 'warning' : 'calm') : slots.some((x) => x.conflict) ? 'critical' : 'calm'
      return {
        booking: b,
        date,
        yacht: l.yachts.get(b.yachtId) ?? null,
        experience: l.experiences.get(b.experienceId) ?? null,
        customer: l.customers.get(b.customerId) ?? null,
        slots,
        open: open.length,
        waiting: waiting.length,
        proposed: slots.filter((x) => x.assignment?.state === 'proposed').length,
        conflicts: slots.filter((x) => x.conflict).length,
        urgency: /** @type {'critical'|'warning'|'calm'} */ (urgency),
        days,
      }
    })
}

/**
 * Each person's week as the board's people panel shows it: trips and hours
 * in the range, whether they're away today, and their worst certificate.
 *
 * @param {State} s
 * @param {{ from: string, to: string }} range
 */
export function crewLoad(s, { from, to }) {
  const today = s.workspace.today
  return s.crew
    .filter((c) => c.status === 'active')
    .map((c) => {
      const trips = crewCommitments(s, c.id).filter(({ booking: b }) => {
        const d = localDate(b.starts_at, b.timezone)
        return d >= from && d <= to
      })
      const minutes = trips.reduce((n, { booking: b }) => n + minutesBetween(b.starts_at, b.ends_at), 0)
      return {
        person: c,
        trips: trips.length,
        minutes,
        awayToday: awayOn(s.crewUnavailability, c.id, today),
        awayInRange: s.crewUnavailability.filter((u) => u.crewId === c.id && u.from <= to && from <= u.to),
        certificate: worstCertificate(c, today),
      }
    })
}

/* ---------------------------------------------------------------------------
   Roster, certificates (Screen 24)
--------------------------------------------------------------------------- */

/**
 * The certificate most in need of attention: expired, then soonest to expire.
 *
 * @param {CrewMember} person
 * @param {string} today
 */
export function worstCertificate(person, today) {
  const ranked = person.certificates
    .map((c) => ({ cert: c, status: certificateStatus(c, today) }))
    .sort((a, b) => a.cert.expiresOn.localeCompare(b.cert.expiresOn))
  return ranked[0] ?? null
}

/**
 * The roster: one row per person with what a manager scans for.
 *
 * @param {State} s
 */
export function rosterRows(s) {
  const l = lookup(s)
  const today = s.workspace.today
  return [...s.crew]
    .sort((a, b) => Number(a.status !== 'active') - Number(b.status !== 'active') || a.name.localeCompare(b.name))
    .map((c) => {
      const upcoming = crewCommitments(s, c.id)
        .filter(({ booking: b }) => b.ends_at > s.workspace.now)
        .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
      const blocked = c.roles.map((role) => roleProblem(c, role, { date: today, guests: 1 })).filter(Boolean)
      return {
        person: c,
        next: upcoming[0] ?? null,
        upcoming: upcoming.length,
        away: awayOn(s.crewUnavailability, c.id, today),
        certificate: worstCertificate(c, today),
        blocked: blocked.length === c.roles.length ? blocked[0] : null,
        yachts: c.qualifications.map((q) => ({ yacht: l.yachts.get(q.yachtId), priority: q.priority })).filter((q) => q.yacht),
      }
    })
}

/**
 * Every certificate on the roster, soonest to expire first, with what its
 * expiry does: the upcoming trips the person can no longer crew because of it.
 *
 * @param {State} s
 */
export function certificateRows(s) {
  const today = s.workspace.today
  return s.crew
    .filter((c) => c.status === 'active')
    .flatMap((c) =>
      c.certificates.map((cert) => {
        const status = certificateStatus(cert, today)
        // Trips after the expiry that need this certificate for the role held.
        const affected = crewCommitments(s, c.id).filter(({ booking: b, assignment: a }) => {
          const date = localDate(b.starts_at, b.timezone)
          const needs = ROLE_CERTIFICATES[/** @type {keyof typeof ROLE_CERTIFICATES} */ (a.role)]
          const relevant = needs && (needs.licence.includes(cert.kind) || needs.all.includes(cert.kind))
          return relevant && date > cert.expiresOn && roleProblem(c, a.role, { date, guests: b.guests.length }) !== null
        })
        return { person: c, cert, kind: kindOf(cert.kind), status, affected: affected.map((x) => x.booking) }
      }),
    )
    .sort((a, b) => a.cert.expiresOn.localeCompare(b.cert.expiresOn))
}

/* ---------------------------------------------------------------------------
   Availability (Screen 24)
--------------------------------------------------------------------------- */

/**
 * A grid of people × days: away (and why), on trips (how many hours), or free.
 *
 * @param {State} s
 * @param {string} from
 * @param {number} days
 */
export function availabilityGrid(s, from, days) {
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i))
  return {
    dates,
    rows: s.crew
      .filter((c) => c.status === 'active')
      .map((c) => {
        const commitments = crewCommitments(s, c.id)
        return {
          person: c,
          cells: dates.map((date) => {
            const away = awayOn(s.crewUnavailability, c.id, date)
            const trips = commitments.filter(({ booking: b }) => localDate(b.starts_at, b.timezone) === date)
            const minutes = trips.reduce((n, { booking: b }) => n + minutesBetween(b.starts_at, b.ends_at), 0)
            return { date, away, trips: trips.map((t) => t.booking), minutes, over: minutes > c.maxDailyHours * 60 }
          }),
        }
      }),
  }
}

/* ---------------------------------------------------------------------------
   Resources (Screen 26)
--------------------------------------------------------------------------- */

/**
 * The inventory with today's picture and the next two weeks' busiest moment.
 *
 * @param {State} s
 */
export function resourceRows(s) {
  const today = s.workspace.today
  const tz = s.workspace.timezone
  const clashes = contentions(s)
  return s.resources.map((r) => {
    const days = Array.from({ length: 14 }, (_, i) => {
      const date = addDays(today, i)
      const window = { from: zonedInstant(date, '00:00', tz), to: zonedInstant(addDays(date, 1), '00:00', tz) }
      const { peak, holds } = heldDuring(s, r, window)
      return { date, usable: usableOn(r, date), held: peak, bookings: [...new Set(holds.map((h) => h.booking.id))] }
    })
    return {
      resource: r,
      outToday: r.quantity - usableOn(r, today),
      usableToday: usableOn(r, today),
      heldToday: days[0].held,
      peak: days.reduce((best, d) => (d.held > best.held ? d : best), days[0]),
      days,
      contentions: clashes.filter((c) => c.resource.id === r.id),
    }
  })
}

/**
 * The header figures for Crew & resources.
 *
 * @param {State} s
 */
export function crewSummary(s) {
  const today = s.workspace.today
  const week = boardTrips(s, { from: today, to: addDays(today, 6) })
  const certs = certificateRows(s)
  return {
    active: s.crew.filter((c) => c.status === 'active').length,
    total: s.crew.length,
    unstaffed: week.filter((t) => t.open > 0),
    awaiting: week.reduce((n, t) => n + t.waiting, 0),
    conflicts: week.filter((t) => t.conflicts > 0),
    certIssues: certs.filter((c) => c.status.key === 'expired' || c.status.key === 'd7' || c.status.key === 'd30'),
    awayToday: s.crew.filter((c) => c.status === 'active' && awayOn(s.crewUnavailability, c.id, today)),
    contentions: contentions(s),
  }
}

/** Yachts a person is checked out on, best rank first. @param {State} s @param {CrewMember} person */
export function qualificationsOf(s, person) {
  const l = lookup(s)
  return [...l.yachtList]
    .filter((y) => y.status !== 'retired')
    .map((y) => ({ yacht: y, priority: priorityOn(person, y.id) }))
}
