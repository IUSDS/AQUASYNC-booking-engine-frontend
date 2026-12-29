import { get } from './http'

/** Why someone can't take a trip, as the Booking Engine API's codes read. */
const REASONS = /** @type {Record<string, string>} */ ({
  inactive: 'Not on the roster now',
  certificate_expired: 'A certificate will have lapsed',
  unavailable: 'Away that day',
  assigned_elsewhere: 'On another trip then',
  over_daily_limit: 'Would go over their hours that day',
})

/**
 * Who the booking service says can fill a role on a booking, by crew id. It
 * checks every trip there is, including ones this console hasn't read.
 *
 * @param {{ uuid: string, role: string }} query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readCandidates({ uuid, role }, { signal } = {}) {
  const r = await get(`/v2/admin/bookings/${uuid}/crew-candidates`, { signal })
  if (!r.ok) return r
  const mine = (r.data?.roles ?? []).find((/** @type {any} */ x) => x.role?.toLowerCase() === role.toLowerCase())
  return {
    ...r,
    data: Object.fromEntries(
      (mine?.candidates ?? []).map((/** @type {any} */ c) => [c.crew_member_id, { ok: Boolean(c.eligible), problem: c.eligible ? '' : (REASONS[c.reason] ?? 'Can’t take this trip'), priority: c.priority ?? null }]),
    ),
  }
}
