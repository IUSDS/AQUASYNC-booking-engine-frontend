import { del } from './http'
import { withoutEndpoints } from '../domain/removal'

/**
 * Deleting a row on the Booking Engine API (integration/apis/delete_endpoints.md)
 * — the schedule, crew and pricing deletes.
 *
 * A guarded delete removes a row only while nothing uses it; otherwise the
 * API answers 409 with the counts and the way out in one sentence — "This
 * season is still in use: 2 rate card entries. Archive it instead (PATCH
 * /admin/seasons/… with status: archived)." Staff never see request paths,
 * so the bracketed one is taken out (domain/removal.js, shared with the fleet
 * and catalog deletes) and the rest is shown as it is.
 */

/**
 * DELETE a path, with a refusal in words fit to show. `conflict` is true when
 * the API refused because something still uses the row (or its status), so
 * a screen can offer the archive beside it.
 *
 * @param {string} path
 * @param {import('./http').RequestOptions} [options]
 * @returns {Promise<import('./http').HttpSuccess | (import('./http').HttpFailure & { conflict?: boolean })>}
 */
export async function deleteRow(path, options) {
  const r = await del(path, options)
  if (r.ok) return r
  return { ...r, error: withoutEndpoints(String(r.error ?? '')), conflict: r.status === 409 }
}
