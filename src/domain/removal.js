import { listJoin } from '../lib/text'

/**
 * Deleting a catalog record (integration/apis/delete_endpoints.md). The
 * booking service deletes only a draft nothing uses yet: anything a booking,
 * a price or a schedule points at is retired or archived instead, so history
 * is never erased. These say why one can't go — in the same words whether the
 * console worked it out from the store first or the booking service refused
 * it, so the sample workspace and a connected console read alike.
 */

/** What each of the API's reference counts is called, one and many — every area's, so one list serves them all. */
const WORDS = /** @type {Record<string, [string, string]>} */ ({
  yachts: ['yacht', 'yachts'],
  fleets: ['fleet', 'fleets'],
  marinas: ['marina', 'marinas'],
  pickup_locations: ['pickup point', 'pickup points'],
  resources: ['resource', 'resources'],
  fleet_regions: ['fleet that also operates there', 'fleets that also operate there'],
  yacht_regions: ['yacht that also operates there', 'yachts that also operate there'],
  resource_regions: ['resource also kept for it', 'resources also kept for it'],
  yacht_marinas: ['yacht that also departs from it', 'yachts that also depart from it'],
  tour_types: ['tour type', 'tour types'],
  vessel_reservations: ['vessel reservation', 'vessel reservations'],
  blackouts: ['blackout', 'blackouts'],
  maintenance_windows: ['maintenance window', 'maintenance windows'],
  maintenance_logs: ['service log entry', 'service log entries'],
  documents: ['certificate', 'certificates'],
  crew_qualifications: ['crew member checked out on it', 'crew members checked out on it'],
  resource_yachts: ['resource limited to it', 'resources limited to it'],
  add_ons: ['add-on', 'add-ons'],
  assignments: ['trip assignment', 'trip assignments'],
  offerings: ['offering', 'offerings'],
  departures: ['departure', 'departures'],
  schedule_templates: ['schedule', 'schedules'],
  bookings: ['booking', 'bookings'],
  quotes: ['quote', 'quotes'],
  rate_cards: ['rate card', 'rate cards'],
  resource_requirements: ['resource requirement', 'resource requirements'],
  crew_requirements: ['crew requirement', 'crew requirements'],
  photos: ['photo', 'photos'],
  fee_rules: ['fee', 'fees'],
  tax_rules: ['tax', 'taxes'],
  discounts: ['discount limited to it', 'discounts limited to it'],
  attachments: ['experience that offers it', 'experiences that offer it'],
})

/** The fields of a refusal that aren't counts. */
const NOT_COUNTS = new Set(['status', 'code', 'detail', 'current_status'])

/**
 * The counts a 409 carries — one key per reason — and nothing else.
 *
 * @param {Record<string, unknown> | undefined} problem
 * @returns {Record<string, number>}
 */
export function refusalCounts(problem) {
  /** @type {Record<string, number>} */
  const counts = {}
  for (const [key, value] of Object.entries(problem ?? {})) if (!NOT_COUNTS.has(key) && typeof value === 'number' && value > 0) counts[key] = value
  return counts
}

/** The API's sentence without the endpoint it suggests: "Archive it instead (PATCH /admin/…)." reads "Archive it instead." @param {string} sentence */
export const withoutEndpoints = (sentence) =>
  sentence.replace(/\s*\((?:PATCH|POST|PUT|DELETE|GET)\s[^)]*\)/g, '').replace(/\s+([;.,])/g, '$1').trim()

/**
 * "2 departures and 1 schedule", in the order given; null when nothing uses it.
 *
 * @param {Record<string, number>} counts
 */
function usesPhrase(counts) {
  const parts = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => {
      const [one, many] = WORDS[key] ?? [key.replaceAll('_', ' '), key.replaceAll('_', ' ')]
      return `${n} ${n === 1 ? one : many}`
    })
  return parts.length ? listJoin(parts) : null
}

/**
 * "Sunset cruise is still in use: 1 offering. Retire it instead." — or null
 * when the counts are all zero.
 *
 * @param {string} name
 * @param {Record<string, number>} counts keyed as the API keys them
 * @param {string} instead the non-destructive way out
 */
export function inUseSentence(name, counts, instead) {
  const uses = usesPhrase(counts)
  return uses ? `${name} is still in use: ${uses}. ${instead}` : null
}

/**
 * @param {string} noun "tour type", "offering", "add-on"
 * @param {string} status as the console names it
 * @param {string} instead
 */
export const draftOnlySentence = (noun, status, instead) => `Only a draft ${noun} can be deleted; this one is ${status.toLowerCase()}. ${instead}`

/**
 * The booking service's refusal of a delete, in the console's words: its
 * counts when it sent them (a `409` carries one key per reason), its status
 * rule when that was it, else its own sentence without the API path it
 * suggests ("Archive it instead (PATCH /admin/…)" reads "Archive it instead.").
 *
 * @param {import('../api/http').HttpFailure} result
 * @param {{ name: string, noun: string, instead: string, statusLabel: (apiStatus: string) => string }} words
 */
export function refusalSentence(result, { name, noun, instead, statusLabel }) {
  const p = result.problem ?? {}
  if (typeof p.current_status === 'string') return draftOnlySentence(noun, statusLabel(p.current_status), instead)
  return inUseSentence(name, refusalCounts(p), instead) ?? withoutEndpoints(result.error)
}
