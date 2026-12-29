import { getState } from './store'
import { fail } from './audit'
import { get, post } from './http'
import { hydrateBooking, roleIn, statusLabel } from './bookingRecords'
import { money } from '../domain/money'
import { apiInstant } from '../domain/time'

/**
 * The day sheet as the Booking Engine API draws it: every departure on one
 * local date, with its bookings, crew and what each party owes.
 *
 * The API records a trip leaving and coming back. It has no check-in, so who
 * has arrived isn't known here.
 *
 * @typedef {import('./audit').Result} Result
 */

/** @param {any} m */
const moneyIn = (m) => ({ total: money(m?.total_cents ?? 0, m?.currency ?? 'usd'), paid: money(m?.paid_cents ?? 0, m?.currency ?? 'usd'), balance: money(m?.balance_cents ?? 0, m?.currency ?? 'usd') })

/** @param {any} d */
function departureFromApi(d) {
  return {
    id: /** @type {string} */ (d.availability_id),
    yachtId: /** @type {string} */ (d.yacht_id),
    experienceId: /** @type {string} */ (d.tour_type_id),
    startsAt: /** @type {string} */ (apiInstant(d.starts_at)),
    endsAt: /** @type {string} */ (apiInstant(d.ends_at)),
    timezone: /** @type {string} */ (d.timezone),
    guests: Number(d.guests ?? 0),
    balance: moneyIn(d.money).balance,
    parties: /** @type {any[]} */ (d.bookings ?? []).map((b) => ({
      uuid: /** @type {string} */ (b.booking_id),
      reference: /** @type {string} */ (b.reference ?? b.booking_id),
      name: b.customer_name ?? '',
      phone: b.customer_phone ?? '',
      guests: Number(b.party_size ?? 0),
      status: /** @type {string} */ (b.status),
      statusLabel: statusLabel(b.status),
      notes: b.notes ?? '',
      balance: moneyIn(b.money).balance,
    })),
    crew: /** @type {any[]} */ (d.crew ?? []).map((c) => ({ id: c.crew_member_id, name: c.full_name ?? '', role: roleIn(c.role ?? 'crew'), accepted: c.status === 'accepted' })),
  }
}

/** @typedef {ReturnType<typeof departureFromApi>} SheetDeparture */

/**
 * @param {{ date: string, yachtId: string }} query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readDaySheet({ date, yachtId }, { signal } = {}) {
  const r = await get('/v2/admin/day-sheet', { query: { date, yacht_id: yachtId }, signal })
  return r.ok ? { ...r, data: { date: r.data?.date ?? date, departures: /** @type {SheetDeparture[]} */ ((r.data?.departures ?? []).map(departureFromApi)) } } : r
}

/**
 * Mark every party on a departure as away, or back. Each booking is its own
 * record, so they go one at a time and a refusal says whose it was; the ones
 * before it are done, and trying again carries on from there.
 *
 * @param {SheetDeparture} departure
 * @param {'in_progress' | 'completed'} to
 * @returns {Promise<Result>}
 */
export async function sailDeparture(departure, to) {
  const from = to === 'in_progress' ? 'confirmed' : 'in_progress'
  const known = (/** @type {string} */ uuid) => getState().bookings.find((b) => b.api?.id === uuid)?.status
  for (const p of departure.parties) {
    if (p.status !== from) continue
    const now = known(p.uuid)
    if (now === to || now === 'completed') continue
    const r = await post(`/v2/bookings/${p.uuid}/status`, { status: to })
    if (!r.ok) return fail(`${p.reference} (${p.name}): ${r.error}`)
    await hydrateBooking(p.uuid)
  }
  return { ok: true }
}
