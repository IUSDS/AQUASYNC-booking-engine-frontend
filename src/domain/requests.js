import { isLive } from './bookings'

/**
 * Guests' requests on a booking — today, to move the trip, asked in My Trips.
 * Apart from `domain/portal.js` because the dashboard reads it, and the
 * dashboard ships with the console shell.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 */

/** The reschedule request still waiting for the office, if any. @param {State['bookings'][number]} b */
export function openRequest(b) {
  return (b.requests ?? []).find((r) => r.kind === 'reschedule' && r.state === 'open') ?? null
}

/**
 * Live bookings with a reschedule request the office hasn't answered — a
 * task on the dashboard. A trip cancelled since needs no reply.
 *
 * @param {State} s
 */
export function openRequests(s) {
  return s.bookings.filter((b) => isLive(b) && openRequest(b))
}
