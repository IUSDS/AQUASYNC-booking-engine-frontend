import { crewCandidates } from '../../../domain/bookings'

/**
 * What to send with the booking: the chosen captain, or the reason.
 *
 * @param {import('../../../api/store').WorkspaceState} state
 * @param {{ id: string, yachtId: string, experienceId: string, starts_at: string, ends_at: string, timezone: string, guests: number } | null} trip
 * @param {{ captainId: string | null, override: string }} value
 */
export function captainInput(state, trip, value) {
  if (!trip) return { captainId: null, captainOverride: '' }
  const best = value.captainId === null ? (crewCandidates(state, { ...trip, role: 'Captain' }).find((c) => c.ok)?.person.id ?? '') : value.captainId
  return best ? { captainId: best, captainOverride: '' } : { captainId: null, captainOverride: value.override }
}
