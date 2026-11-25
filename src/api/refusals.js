import { inUseSentence, refusalCounts, withoutEndpoints } from '../domain/removal'

/**
 * A delete the booking service refused, in the console's words — for the
 * fleet records (regions, marinas, fleets, categories, amenities, pickup
 * points, yachts and their papers, maintenance, resources). The wording and
 * the names of the API's counts live in domain/removal.js, shared with the
 * catalog's deletes.
 *
 * The API refuses with a 409 whose body counts what still points at the
 * record (`{ yachts: 3, marinas: 1 }`) beside a sentence that ends with the
 * way out — naming its own endpoint, which means nothing on a screen. So the
 * counts become the sentence, and the endpoint is taken out of anything else.
 *
 * @typedef {import('./http').HttpFailure} HttpFailure
 */

/**
 * @param {HttpFailure} r the refused DELETE
 * @param {string} what how the sentence names the record — "Sea Breeze", "This window"
 * @param {string} instead the way out, in the console's words — "Archive it instead."
 * @returns {HttpFailure}
 */
export function deleteRefusal(r, what, instead) {
  const sentence = r.status === 409 ? inUseSentence(what, refusalCounts(r.problem), instead) : null
  return { ...r, error: sentence ?? withoutEndpoints(r.error) }
}

/**
 * Whether a DELETE's answer means the record is gone: deleted now, or — a
 * 404 — already gone (another tab, another person). Either way the store
 * should forget it.
 *
 * @param {import('./http').HttpResult} r
 */
export const isGone = (r) => r.ok || r.code === 'NOT_FOUND'
