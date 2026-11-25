import { clockNow, commit, getState, newId, updateBooking } from './store'
import { fail } from './audit'
import { markDeparted, markReturned } from './dock'
import { crewEligibility, lookup, tripFor } from '../domain/bookings'
import { offerFate, tripCard } from '../domain/crewApp'

/**
 * Crew app actions (PRD §12). Every action is the signed-in crew member's
 * own, in their name. Without signal an action is queued, shown in a visible
 * log, and checked again when it syncs — so an offer withdrawn meanwhile is
 * reported, not silently accepted (Screen 7 "conflict-safe retry").
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 * @typedef {{ kind: 'accept' | 'decline', bookingId: string, assignmentId: string, reason?: string } | { kind: 'depart', bookingId: string } | { kind: 'return', bookingId: string, report?: string }} CrewAction
 */

/** The sample workspace's crew password — the sign-in page says so. */
export const SAMPLE_PASSWORD = 'aquasync'

/** @param {State} s */
const me = (s) => (s.crewSession ? s.crew.find((c) => c.id === s.crewSession?.crewId) ?? null : null)

/**
 * Sign in to the crew app. A wrong email and a wrong password get the same
 * answer, so nobody can find out who's on the roster.
 *
 * @param {{ email: string, password: string }} input
 * @returns {Result}
 */
export function signInCrew({ email, password }) {
  const s = getState()
  const person = s.crew.find((c) => c.email.toLowerCase() === email.trim().toLowerCase())
  if (!email.trim() || !password) return fail('Enter your email and password.')
  if (!person || password !== SAMPLE_PASSWORD) return fail('That email and password don’t match. Check both, or reset your password.')
  if (person.status !== 'active') return fail('Your crew account is switched off. Call the office.')
  commit((st) => ({ ...st, crewSession: { crewId: person.id, signedInAt: clockNow() } }))
  return { ok: true }
}

/** @returns {Result} */
export function signOutCrew() {
  commit((s) => ({ ...s, crewSession: null }))
  return { ok: true }
}

/**
 * Ask for a password reset. Says the same whether or not the email is on a
 * roster.
 *
 * @param {string} email
 * @returns {Result}
 */
export function requestPasswordReset(email) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return fail('Enter the email you sign in with.')
  return { ok: true }
}

/**
 * No signal on the dock: queue actions instead of sending them. A stand-in
 * for the device losing its connection, so the offline behaviour can be seen.
 *
 * @param {boolean} offline
 */
export function setSimulatedOffline(offline) {
  commit((s) => ({ ...s, crewDevice: { ...s.crewDevice, offline } }))
}

/**
 * Answer an offer. Accepting checks again that you can take it — a
 * certificate can lapse, another trip can be booked — and an offer the office
 * has withdrawn says so in words.
 *
 * @param {string} bookingId
 * @param {string} assignmentId
 * @param {{ response: 'accepted' | 'declined', reason: string }} input
 * @returns {Result}
 */
export function respondToOffer(bookingId, assignmentId, { response, reason }) {
  const s = getState()
  const person = me(s)
  if (!person) return fail('Sign in again to answer offers.')
  const b = s.bookings.find((x) => x.id === bookingId)
  const a = b?.assignments.find((x) => x.id === assignmentId && x.crewId === person.id)
  if (!b || !a) return fail('This offer isn’t yours any more.')
  if (a.state !== 'offered') return fail(offerFate(s, tripCard(s, b, a)).text)
  if (response === 'accepted') {
    const check = crewEligibility(s, person, tripFor(b, a.role))
    if (!check.ok) return fail(`You can’t take this one: ${check.problems[0].charAt(0).toLowerCase()}${check.problems[0].slice(1)}. Call the office.`)
  }
  const at = clockNow()
  updateBooking(bookingId, (x) => ({
    ...x,
    assignments: x.assignments.map((y) => (y.id === assignmentId ? { ...y, state: response, at } : y)),
    audit: [
      ...x.audit,
      { id: newId('audit'), at, actor: person.name, action: `${a.role} offer ${response} in the crew app`, ...(reason.trim() ? { reason: reason.trim() } : {}) },
    ],
  }))
  return { ok: true }
}

/**
 * The captain marks the boat away. Every party on the departure goes.
 *
 * @param {string} bookingId
 * @returns {Result}
 */
export function captainDepart(bookingId) {
  const s = getState()
  const person = me(s)
  if (!person) return fail('Sign in again.')
  const b = s.bookings.find((x) => x.id === bookingId)
  if (!b) return fail('This trip no longer exists.')
  if (!b.assignments.some((a) => a.crewId === person.id && a.role === 'Captain' && a.state === 'accepted')) return fail('Only the trip’s captain marks the boat away.')
  const shared = lookup(s).experiences.get(b.experienceId)?.mode === 'shared'
  const parties = shared ? s.bookings.filter((x) => x.offeringId === b.offeringId && x.starts_at === b.starts_at && ['confirmed', 'checked_in'].includes(x.status)) : [b]
  return markDeparted(parties.map((x) => x.id), { actor: person.name })
}

/**
 * The captain marks the boat back. Anything damaged is reported, not
 * charged — the hold waits for the dock to inspect.
 *
 * @param {string} bookingId
 * @param {{ report: string }} input
 * @returns {Result}
 */
export function captainReturn(bookingId, { report }) {
  const s = getState()
  const person = me(s)
  if (!person) return fail('Sign in again.')
  const b = s.bookings.find((x) => x.id === bookingId)
  if (!b) return fail('This trip no longer exists.')
  if (!b.assignments.some((a) => a.crewId === person.id && a.role === 'Captain' && a.state === 'accepted')) return fail('Only the trip’s captain marks the boat back.')
  const shared = lookup(s).experiences.get(b.experienceId)?.mode === 'shared'
  const parties = shared ? s.bookings.filter((x) => x.offeringId === b.offeringId && x.starts_at === b.starts_at && x.status === 'in_progress') : [b]
  return markReturned(parties.map((x) => ({ bookingId: x.id, report: report.trim() || null })), { actor: person.name })
}

/**
 * The crew member's own contact details and photo.
 *
 * @param {{ phone: string, photo: string | null }} input
 * @returns {Result}
 */
export function updateMyProfile({ phone, photo }) {
  const s = getState()
  const person = me(s)
  if (!person) return fail('Sign in again.')
  if (phone.replace(/\D/g, '').length < 7) return fail('Enter a phone number the office can reach you on.')
  if (photo && photo.length > 400000) return fail('That photo is too large — use one under 300 KB.')
  commit((st) => ({
    ...st,
    crew: st.crew.map((c) => (c.id === person.id ? { ...c, phone: phone.trim(), photo, audit: [...c.audit, { id: newId('audit'), at: clockNow(), actor: person.name, action: 'Updated their own details in the crew app' }] } : c)),
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Offline: queue, then sync
--------------------------------------------------------------------------- */

/**
 * @param {CrewAction} action
 * @returns {Result}
 */
function perform(action) {
  if (action.kind === 'accept' || action.kind === 'decline') return respondToOffer(action.bookingId, action.assignmentId, { response: action.kind === 'accept' ? 'accepted' : 'declined', reason: action.reason ?? '' })
  if (action.kind === 'depart') return captainDepart(action.bookingId)
  return captainReturn(action.bookingId, { report: action.report ?? '' })
}

/**
 * Do it now if there's signal; otherwise queue it to sync later.
 *
 * @param {CrewAction} action
 * @returns {Result & { queued?: boolean }}
 */
export function crewAct(action) {
  const s = getState()
  if (!me(s)) return fail('Sign in again.')
  if (s.crewDevice.offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    commit((st) => ({ ...st, crewQueue: [...st.crewQueue, { ...action, id: newId('q'), queuedAt: clockNow(), crewId: /** @type {string} */ (st.crewSession?.crewId) }] }))
    return { ok: true, queued: true }
  }
  return perform(action)
}

/**
 * Send everything queued, in order, each checked again as it goes. What no
 * longer applies is reported in the sync log rather than forced through.
 *
 * @returns {{ ok: true, synced: number, conflicts: number }}
 */
export function syncQueue() {
  const s = getState()
  const queue = s.crewQueue.filter((q) => q.crewId === s.crewSession?.crewId)
  let synced = 0
  let conflicts = 0
  /** @type {{ id: string, at: string, kind: string, bookingId: string, outcome: 'synced' | 'conflict', message: string }[]} */
  const log = []
  for (const q of queue) {
    const r = perform(q)
    const at = clockNow()
    if (r.ok) synced++
    else conflicts++
    log.push({ id: newId('sync'), at, kind: q.kind, bookingId: q.bookingId, outcome: r.ok ? 'synced' : 'conflict', message: r.ok ? 'Sent' : r.error })
  }
  commit((st) => ({ ...st, crewQueue: st.crewQueue.filter((q) => !queue.includes(q)), crewSyncLog: [...log, ...st.crewSyncLog].slice(0, 20) }))
  return { ok: true, synced, conflicts }
}
