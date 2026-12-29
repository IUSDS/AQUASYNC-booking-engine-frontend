import { getState } from './store'
import { fail } from './audit'
import { get, post, put } from './http'
import { hydrateBooking, lineFromApi } from './bookingRecords'
import { lineToApi } from './liveBookings'
import { money } from '../domain/money'
import { apiInstant, localDate, minutesBetween, zonedInstant } from '../domain/time'
import { lookup, offeringFor } from '../domain/bookings'
import { slotFor } from '../domain/slots'

/**
 * Moving a booking — another date, time or yacht, or a different party — in the
 * Booking Engine API.
 *
 * The booking stays the same record: its reference, payments, documents and
 * extras stay, and its crew move with it (a crew member who'd be on two boats
 * at once stops the whole move). The API checks the new trip the way it checks
 * any sale, and says why when it can't run.
 *
 * It doesn't price the move. A new price is a second call, to replace the
 * booking's lines, so a move can succeed and its price fail: `moveBooking` and
 * `priceMove` are apart so the dialog can say so and try the price again.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {import('./audit').Result} Result
 */

export const MOVE_REASONS = /** @type {const} */ ({
  customer_request: 'The customer asked',
  weather: 'Weather',
  operational_issue: 'An operational problem',
  yacht_unavailable: 'The yacht isn’t available',
  upgrade: 'An upgrade',
  other: 'Something else',
})

/** @param {string} id */
const find = (id) => getState().bookings.find((b) => b.id === id)

/**
 * @typedef {{ yachtId: string, date: string, time: string, guests: number }} Move
 */

/**
 * The trip a move asks for, as the API takes it. A move that keeps the trip and
 * changes only the party names the departure it's already on.
 *
 * @param {State} s
 * @param {Booking} b
 * @param {Move} move
 */
function target(s, b, { yachtId, date, time, guests }) {
  const yacht = lookup(s).yachts.get(yachtId)
  const offering = yachtId === b.yachtId ? { id: b.offeringId } : offeringFor(s, yachtId, b.experienceId)
  if (!yacht || !offering?.id) return { ok: /** @type {const} */ (false), error: 'That yacht doesn’t run this trip.' }
  if (!date || !time) return { ok: /** @type {const} */ (false), error: 'Choose the date and time.' }
  if (!Number.isInteger(guests) || guests < 1) return { ok: /** @type {const} */ (false), error: 'Enter how many guests, at least one.' }
  const startsAt = zonedInstant(date, time, yacht.timezone)
  const minutes = minutesBetween(b.starts_at, b.ends_at)
  const same = yachtId === b.yachtId && Date.parse(startsAt) === Date.parse(b.starts_at)
  const slot = slotFor(s, offering.id, startsAt)
  const availabilityId = same && b.api.availabilityId ? b.api.availabilityId : slot && slot.status !== 'cancelled' ? slot.id : null
  return {
    ok: /** @type {const} */ (true),
    offeringId: offering.id,
    availabilityId,
    date: localDate(startsAt, yacht.timezone),
    minutes,
    body: { ...(availabilityId ? { availability_id: availabilityId } : { offering_id: offering.id, starts_at: startsAt, duration_minutes: minutes }), party_size: guests },
  }
}

/**
 * Whether a move would work, without making it.
 *
 * @param {string} id
 * @param {Move} move
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ ok: true, bookable: boolean, unchanged: boolean, message: string, newDeparture: boolean } | { ok: false, error: string, code?: string }>}
 */
export async function previewMove(id, move, signal) {
  const s = getState()
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  const to = target(s, b, move)
  if (!to.ok) return to
  const r = await post(`/v2/bookings/${b.api.id}/reschedule/preview`, to.body, { signal })
  if (!r.ok) return r
  return {
    ok: true,
    bookable: Boolean(r.data?.bookable),
    unchanged: r.data?.reason_code === 'NO_CHANGE',
    message: r.data?.reason_detail ?? '',
    newDeparture: Boolean(r.data?.proposed?.creates_new_departure),
  }
}

/**
 * What the moved trip costs at today's rates, with the variant, add-ons, codes
 * and gratuity the booking was first priced with — those are on the quote it
 * was made from. Lines changed by hand since aren't on it, so `byHand` says when
 * the booking no longer costs what that quote said, and `extras` whether the
 * choices could be read at all.
 *
 * @param {string} id
 * @param {Move} move
 * @param {AbortSignal} [signal]
 */
export async function moveCost(id, move, signal) {
  const s = getState()
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  const to = target(s, b, move)
  if (!to.ok) return to
  const quote = b.api.quoteId ? await get(`/v2/quotes/${b.api.quoteId}`, { signal }) : null
  const q = quote?.ok ? quote.data : null
  const variant = to.offeringId === b.offeringId ? (q?.variant_id ?? null) : null
  const r = await post(
    '/v2/admin/pricing/preview',
    {
      ...(to.availabilityId ? { availability_id: to.availabilityId } : { offering_id: to.offeringId, trip_date: to.date, duration_minutes: to.minutes, ...(variant ? { variant_id: variant } : {}) }),
      party_size: move.guests,
      booking_date: s.workspace.today,
      add_ons: q?.add_on_selection ?? [],
      ...(q?.discount_code ? { discount_code: q.discount_code } : {}),
      credit_codes: q?.credit_codes ?? [],
      ...(q?.gratuity_percent ? { gratuity_percent: q.gratuity_percent } : {}),
      ...(q?.pickup_location_id ? { pickup_location_id: q.pickup_location_id } : {}),
      ...(b.customerId ? { customer_id: b.customerId } : {}),
    },
    { signal },
  )
  if (!r.ok) return r
  const currency = r.data?.currency ?? b.price.total.currency
  return {
    ok: /** @type {const} */ (true),
    lines: /** @type {ReturnType<typeof lineFromApi>[]} */ ((r.data?.lines ?? []).map((/** @type {any} */ l) => lineFromApi(l, currency))),
    total: money(r.data?.totals?.total_cents ?? 0, currency),
    extras: Boolean(q),
    byHand: Boolean(q) && (q.total_cents ?? 0) !== b.price.total.amount_cents,
  }
}

/**
 * Move the booking. Its price stays as it was.
 *
 * @param {string} id
 * @param {Move} move
 * @param {{ reason: string, note: string }} why
 * @returns {Promise<Result>}
 */
export async function moveBooking(id, move, { reason, note }) {
  const s = getState()
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  const to = target(s, b, move)
  if (!to.ok) return to
  if (reason === 'other' && !note.trim()) return fail('Say why in the note — “something else” needs one.')
  if (note.trim().length > 1000) return fail('Keep the note under 1,000 characters.')
  const r = await post(`/v2/bookings/${b.api.id}/reschedule`, { ...to.body, ...(reason ? { reason } : {}), ...(note.trim() ? { note: note.trim() } : {}) })
  if (!r.ok) return fail(r.error)
  // A move made on a time the calendar didn't have adds a departure, and either way both trips' seats changed.
  await Promise.all([hydrateBooking(b.api.id), import('./calendar').then((m) => m.refreshDepartures())])
  return { ok: true }
}

/**
 * Put the moved trip's price on the booking. The deposit stays what it was,
 * or the whole total if that's now less.
 *
 * @param {string} id
 * @param {ReturnType<typeof lineFromApi>[]} lines
 * @param {number} totalCents
 * @returns {Promise<Result>}
 */
export async function priceMove(id, lines, totalCents) {
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  const r = await put(`/v2/bookings/${b.api.id}/price-lines`, { price_lines: lines.map(lineToApi), deposit_due_cents: Math.min(b.api.money?.deposit ?? 0, totalCents) })
  if (!r.ok) return fail(r.error)
  await hydrateBooking(b.api.id)
  return { ok: true }
}

/**
 * Every move a booking has made, newest first.
 *
 * @param {{ uuid: string }} query `at` in the query only makes it read again after a move.
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readMoves({ uuid }, { signal } = {}) {
  const r = await get(`/v2/bookings/${uuid}/reschedules`, { signal })
  if (!r.ok) return r
  const s = getState()
  const side = (/** @type {any} */ x, /** @type {'from' | 'to'} */ way) => ({
    yachtId: x[`${way}_yacht_id`] ?? '',
    startsAt: apiInstant(x[`${way}_starts_at`]) ?? '',
    guests: x[`${way}_party_size`] ?? null,
  })
  return {
    ...r,
    data: (r.data?.reschedules ?? [])
      .map((/** @type {any} */ x, /** @type {number} */ i) => ({
        id: x.id ?? String(i),
        from: side(x, 'from'),
        to: side(x, 'to'),
        reason: MOVE_REASONS[/** @type {keyof typeof MOVE_REASONS} */ (x.reason)] ?? '',
        note: x.note ?? '',
        at: apiInstant(x.moved_at) ?? '',
        by: x.moved_by ? (s.staff.find((u) => u.id === x.moved_by)?.name ?? 'Staff') : '',
      }))
      .reverse(),
  }
}
