import { contactOf, isLive, lookup } from './bookings'
import { certificateStatus, kindOf } from './crew'
import { daysBetween, localDate } from './time'

/**
 * The crew app (PRD §12): a captain's or crew member's own trips, offers and
 * certificates — on a phone, often without signal. Everything here is read
 * for one person; crew never see prices or other people's work.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {Booking['assignments'][number]} Assignment
 */

/** Trips that have happened, or can't any more. */
const DONE = new Set(['completed', 'no_show', 'cancelled_by_customer', 'cancelled_by_operator', 'rebooked'])

/**
 * One assignment, with what the app shows about its trip.
 *
 * @param {State} s
 * @param {Booking} b
 * @param {Assignment} a
 */
export function tripCard(s, b, a) {
  const l = lookup(s)
  const yacht = l.yachts.get(b.yachtId) ?? null
  const experience = l.experiences.get(b.experienceId) ?? null
  return {
    booking: b,
    assignment: a,
    yacht,
    experience,
    date: localDate(b.starts_at, b.timezone),
    minutes: Math.round((Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60000),
    guests: b.guests.length,
    marina: yacht?.marina ?? '',
    lead: contactOf(b, s)?.name ?? null,
  }
}

/** @typedef {ReturnType<typeof tripCard>} TripCard */

/**
 * Everything the app shows one crew member: today's trips, offers waiting
 * for an answer, what's coming, and recent answers — including offers that
 * were withdrawn, so nobody wonders where one went.
 *
 * @param {State} s
 * @param {string} crewId
 */
export function myWork(s, crewId) {
  const today = s.workspace.today
  /** @type {TripCard[]} */
  const all = []
  for (const b of s.bookings) {
    for (const a of b.assignments) if (a.crewId === crewId) all.push(tripCard(s, b, a))
  }
  all.sort((x, y) => x.booking.starts_at.localeCompare(y.booking.starts_at))
  const accepted = all.filter((t) => (t.assignment.state === 'accepted' || t.assignment.state === 'completed') && !DONE.has(t.booking.status) || (t.assignment.state === 'completed' && t.date === today))
  return {
    today: accepted.filter((t) => t.date === today),
    upcoming: accepted.filter((t) => t.date > today),
    offers: all.filter((t) => t.assignment.state === 'offered' && isLive(t.booking) && t.date >= today),
    answered: all
      .filter((t) => ['accepted', 'declined', 'released'].includes(t.assignment.state) && t.date >= today)
      .sort((x, y) => (y.assignment.at ?? '').localeCompare(x.assignment.at ?? '')),
    past: all.filter((t) => t.assignment.state === 'completed' && t.date < today).reverse(),
  }
}

/**
 * Why an offer the crew member can no longer answer went away, in words a
 * person would use (PRD §12.2 Screen 3 design note).
 *
 * @param {State} s
 * @param {TripCard} t
 */
export function offerFate(s, t) {
  const a = t.assignment
  if (a.state === 'accepted') return { label: 'Accepted', text: 'You’re on this trip.' }
  if (a.state === 'declined') return { label: 'Declined', text: 'You declined this trip.' }
  if (a.state === 'released') {
    const other = t.booking.assignments.find((x) => x.role === a.role && x.crewId !== a.crewId && (x.state === 'accepted' || x.state === 'offered'))
    const role = a.role.toLowerCase()
    if (other) return { label: 'Withdrawn', text: `This trip has been assigned to another ${role}.` }
    if (!isLive(t.booking)) return { label: 'Withdrawn', text: 'This trip was cancelled.' }
    return { label: 'Withdrawn', text: `The office withdrew this ${role} offer.` }
  }
  return { label: 'Offered', text: 'Waiting for your answer.' }
}

/**
 * The weather call (PRD §12.2 Screen 4): the booking's weather terms set a
 * decision window before departure. Before it, the call is still to come;
 * after it with no call made, the trip goes ahead. The platform never calls a
 * trip off on its own.
 *
 * @param {Booking} b
 * @param {string} now
 */
export function weatherCall(b, now) {
  const hours = b.terms?.weather?.decisionHours ?? null
  if (b.cancellation?.by === 'operator_weather') return { label: 'Called off for weather', tone: 'critical', due: null }
  if (!hours) return { label: 'No weather window on this trip', tone: 'neutral', due: null }
  const due = new Date(Date.parse(b.starts_at) - hours * 3600000).toISOString()
  if (now < due) return { label: 'Weather call still to come', tone: 'warning', due }
  return { label: 'Going ahead — no weather call made', tone: 'success', due }
}

/**
 * The crew member's own certificates that need attention, worst first.
 *
 * @param {State['crew'][number]} person
 * @param {string} today
 */
export function myCertificateAlerts(person, today) {
  return person.certificates
    .map((c) => ({ certificate: c, kind: kindOf(c.kind), status: certificateStatus(c, today), days: daysBetween(today, c.expiresOn) }))
    .filter((x) => x.status.key !== 'valid')
    .sort((a, b) => a.days - b.days)
}

/**
 * What a crew member may see of a booking's answers: what matters aboard —
 * dietary needs, accessibility, swimming, the emergency contact — never price
 * or payment.
 *
 * @param {State} s
 * @param {Booking} b
 */
export function opsAnswers(s, b) {
  const experience = lookup(s).experiences.get(b.experienceId)
  const questions = experience?.questions ?? []
  return questions
    .filter((q) => !q.perGuest && b.answers[q.id])
    .map((q) => ({ label: q.label, answer: b.answers[q.id] }))
}

/** Is this person the trip's captain (who marks departure and return)? @param {Assignment} a */
export const isCaptain = (a) => a.role === 'Captain'
