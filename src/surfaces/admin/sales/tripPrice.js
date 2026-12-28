import { getState } from '../../../api/store'
import { CONNECTED } from '../../../api/source'
import { lookup } from '../../../domain/bookings'
import { zonedInstant } from '../../../domain/time'

/**
 * What the booking engine would charge for a trip on a proposal, all in —
 * the same figure the booking form would show. Loaded when asked for, so the
 * sales pages don't carry the pricing code.
 *
 * @param {{ offeringId: string, date: string, time: string, guests: number, customerId: string | null }} trip
 * @returns {Promise<{ ok: true, cents: number } | { ok: false, error: string }>}
 */
export async function tripPrice({ offeringId, date, time, guests, customerId }) {
  const s = getState()
  const o = lookup(s).resolvedOfferings.get(offeringId)
  if (!o) return { ok: false, error: 'That trip is no longer in your catalog.' }
  if (CONNECTED) {
    const { previewPrice } = await import('../../../api/liveBookings')
    const r = await previewPrice({ yachtId: o.yachtId, experienceId: o.experienceId, date, time, guests, customerId })
    return r.ok ? { ok: true, cents: r.total.amount_cents } : { ok: false, error: r.error }
  }
  const { priceTrip } = await import('../../../api/bookings')
  const priced = priceTrip(s, { yachtId: o.yachtId, experienceId: o.experienceId, startsAt: zonedInstant(date, time, o.yacht.timezone), guests, customerId })
  return priced ? { ok: true, cents: priced.total.amount_cents } : { ok: false, error: 'There’s no price for that trip.' }
}
