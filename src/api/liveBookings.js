import { commit, getState } from './store'
import { fail } from './audit'
import { del, get, newIdempotencyKey, patch, post, put } from './http'
import { saveCustomerOnline } from './customers'
import { recordPaymentOnline } from './livePayments'
import { signPage } from './widgetPublic'
import {
  BOOKING_QUOTE_NOTE,
  CANCEL_REASONS,
  bookedFromNote,
  documentFromApi,
  hydrateBooking,
  keepBooking,
  keepQuote,
  lineFromApi,
  refreshCrew,
  refreshDocuments,
} from './bookingRecords'
import { money, formatMoney } from '../domain/money'
import { addDays, addMinutes, zonedInstant } from '../domain/time'
import { crewEligibility, lookup, offeringFor, tripFor } from '../domain/bookings'
import { tripAddons, tripMinutes } from '../domain/experiences'
import { slotFor } from '../domain/slots'
import { listJoin } from '../lib/text'

/**
 * Booking actions against the Booking Engine API — what api/bookings.js does
 * on the sample workspace, the way the API does it.
 *
 * The API prices a trip (`/admin/pricing/preview`, `/quotes`), and a booking
 * is made against a quote: it takes the quote's lines, deposit and currency,
 * and the API refuses one without (`QUOTE_REQUIRED`) or with lines of its own.
 * A booking is made on hold — the seats are taken — and then confirmed, which
 * is where the API stops a trip that still needs its crew or a document
 * signed. Either refusal leaves it on hold, and the operator is told what's
 * missing.
 *
 * Payments and refunds are in api/livePayments.js, and moving a booking in
 * api/reschedule.js.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {import('./audit').Result} Result
 * @typedef {import('./http').HttpFailure} HttpFailure
 */

const BOOKINGS = '/v2/bookings'

/** @param {string} id */
const find = (id) => getState().bookings.find((b) => b.id === id || b.api?.id === id)

/** A time for the API: UTC with a Z — it stores the clock time and drops any other offset. @param {string} iso */
const z = (iso) => new Date(iso).toISOString()

/** @param {string} t */
const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1)

/**
 * The departure a trip is sold on: one the calendar has at that time, else
 * the offering and the time, which the API makes a departure for.
 *
 * @param {State} s
 * @param {{ offeringId: string, startsAt: string, minutes: number }} trip
 */
function departure(s, { offeringId, startsAt, minutes }) {
  const slot = slotFor(s, offeringId, startsAt)
  return slot && slot.status !== 'cancelled'
    ? { availability_id: slot.id }
    : { offering_id: offeringId, starts_at: z(startsAt), duration_minutes: minutes }
}

/**
 * A price line as the API takes it: a discount or credit goes in negative,
 * and every line keeps its order (`sort_order` left out is written as nothing).
 *
 * @param {{ kind: string, label: string, amount: import('../domain/money').Money, api?: any }} l
 * @param {number} i
 */
export function lineToApi(l, i) {
  const kind = l.api?.kind ?? (['base', 'addon', 'fee', 'tax', 'gratuity', 'discount', 'credit'].includes(l.kind) ? l.kind : 'base')
  const cents = kind === 'discount' || kind === 'credit' ? -Math.abs(l.amount.amount_cents) : l.amount.amount_cents
  const same = l.api && (l.api.unit_amount_cents ?? null) !== null && Math.abs(l.api.unit_amount_cents * l.api.quantity) === Math.abs(cents)
  return {
    label: l.label.trim(),
    amount_cents: cents,
    kind,
    basis: l.api?.basis ?? 'flat',
    quantity: same ? l.api.quantity : 1,
    unit_amount_cents: same ? l.api.unit_amount_cents : cents,
    taxable: l.api?.taxable ?? true,
    sort_order: l.api?.sort_order ?? i * 10,
  }
}

/**
 * A pricing refusal in the operator's words.
 *
 * @param {HttpFailure} r
 */
function priceProblem(r) {
  if (r.code === 'NO_RATE_CARD') return 'There’s no rate card in force for this trip on today’s date. Publish one in Pricing first.'
  if (r.code === 'NO_MATCHING_ENTRY') return 'The rate card in force has no price for this date, party or length. Add a rule that covers it in Pricing.'
  if (r.code === 'AMBIGUOUS_RATE') return 'Two rate-card rules price this trip equally. Make one more specific in Pricing.'
  return r.error
}

/**
 * What the booking service would charge for a trip today, line by line —
 * without writing anything. The new-booking form shows it, so the price on
 * screen is the one the booking is made at.
 *
 * @param {{
 *   yachtId: string, experienceId: string, variantId?: string | null, date: string, time: string, guests: number,
 *   addons?: { addonId: string, quantity: number }[], discountCode?: string, creditCode?: string, customerId?: string | null,
 * }} trip
 * @param {AbortSignal} [signal]
 */
export async function previewPrice(trip, signal) {
  const s = getState()
  const priced = pricingBody(s, trip)
  if (!priced.ok) return priced
  const r = await post('/v2/admin/pricing/preview', priced.body, { signal })
  if (!r.ok) return { ok: /** @type {const} */ (false), error: priceProblem(r), code: r.code }
  const currency = r.data?.currency ?? 'usd'
  const raw = r.data?.lines ?? []
  return {
    ok: /** @type {const} */ (true),
    lines: raw.map((/** @type {any} */ l) => lineFromApi(l, currency)),
    raw,
    total: money(r.data?.totals?.total_cents ?? 0, currency),
    deposit: r.data?.deposit?.due_now_cents ?? 0,
    balanceDueAt: r.data?.deposit?.balance_due_at ?? null,
    rateCard: r.data?.explain?.rate_card_name ?? null,
  }
}

/**
 * The pricing body both the preview and a quote take.
 *
 * @param {State} s
 * @param {Parameters<typeof previewPrice>[0]} trip
 */
function pricingBody(s, { yachtId, experienceId, variantId = null, date, time, guests, addons = [], discountCode = '', creditCode = '', customerId = null }) {
  const yacht = lookup(s).yachts.get(yachtId)
  const experience = lookup(s).experiences.get(experienceId)
  const offering = offeringFor(s, yachtId, experienceId)
  if (!yacht || !experience) return { ok: /** @type {const} */ (false), error: 'Choose a yacht and an experience.' }
  if (!offering) return { ok: /** @type {const} */ (false), error: `${yacht.name} doesn’t run ${experience.name}.` }
  const startsAt = zonedInstant(date, time, yacht.timezone)
  const minutes = tripMinutes(experience, variantId)
  const where = departure(s, { offeringId: offering.id, startsAt, minutes })
  return {
    ok: /** @type {const} */ (true),
    startsAt,
    offering,
    minutes,
    where,
    body: {
      ...('availability_id' in where ? { availability_id: where.availability_id } : { offering_id: offering.id, trip_date: date, duration_minutes: minutes, ...(variantId ? { variant_id: variantId } : {}) }),
      party_size: guests,
      booking_date: s.workspace.today,
      add_ons: tripAddons(s, experience, addons).map((a) => ({ add_on_id: a.addonId, quantity: a.quantity })),
      ...(discountCode.trim() ? { discount_code: discountCode.trim() } : {}),
      credit_codes: creditCode.trim() ? [creditCode.trim()] : [],
      ...(customerId ? { customer_id: customerId } : {}),
    },
  }
}

/**
 * What a refused confirmation means, and what the operator does about it.
 *
 * @param {HttpFailure} r
 * @param {string} ref
 */
function confirmProblem(r, ref) {
  if (r.code === 'REQUIRED_DOCUMENTS_PENDING') {
    const docs = /** @type {any[]} */ (r.problem?.outstanding ?? [])
    const names = docs.map((d) => `the ${d.name ?? d.template_code}${d.status === 'declined' ? ' (declined)' : ''}`)
    return {
      kind: /** @type {const} */ ('documents'),
      message: `${ref} stays on hold until ${names.length ? listJoin(names) : 'its documents'} ${names.length === 1 ? 'is' : 'are'} signed. Share the signing link, or sign at the dock, from Documents.`,
    }
  }
  if (r.problem?.reason_code === 'CREW_NOT_ASSIGNED') {
    const short = /** @type {any[]} */ (r.problem?.shortfalls ?? [])
    const roles = short.map((x) => `${x.needed - x.assigned > 1 ? `${x.needed - x.assigned} ` : 'a '}${x.role}${x.needed - x.assigned > 1 ? 's' : ''}`)
    return {
      kind: /** @type {const} */ ('crew'),
      message: `${ref} stays on hold: it needs ${roles.length ? listJoin(roles) : 'its crew'} before it’s confirmed. Assign them from Crew, or confirm without and say why.`,
    }
  }
  if (r.code === 'PAYMENT_CHECK_REQUIRED') {
    return {
      kind: /** @type {const} */ ('payment'),
      message: `${ref} stays on hold until someone records where its payment stands. Confirm it from the booking and say whether it’s paid.`,
    }
  }
  return { kind: /** @type {const} */ ('other'), message: r.error }
}

/**
 * What a staff member found when they checked a booking's payment. The API
 * confirms nothing until someone has said (`PAYMENT_CHECK_REQUIRED`); any of
 * the three clears it, pending included.
 */
export const PAYMENT_REVIEWS = /** @type {const} */ ({
  payment_received: 'Payment received',
  partially_paid: 'Partially paid',
  payment_pending: 'Payment pending',
})

/**
 * @typedef {{ status: keyof typeof PAYMENT_REVIEWS, notes?: string }} PaymentReview
 */

/**
 * Record where a booking's payment stands. It's a judgement, not money: the
 * ledger is untouched, and the staff member signed in is kept as who checked.
 *
 * @param {Booking} b
 * @param {PaymentReview} review
 */
function recordPaymentCheck(b, { status, notes = '' }) {
  return post(`${BOOKINGS}/${b.api.id}/payment-check`, { payment_status: status, ...(notes.trim() ? { notes: notes.trim().slice(0, 1000) } : {}) })
}

/**
 * Put a captain on a booking, as part of making or confirming it.
 *
 * @param {Booking} b
 * @param {string} crewId
 */
async function offerCaptain(b, crewId) {
  const r = await post(`/v2/admin/bookings/${b.api.id}/assignments`, { assignee_id: crewId, role: 'captain', status: 'offered' })
  return r.ok ? r : { ...r, error: crewProblem(r) }
}

/**
 * Confirm a booking on hold: record where its payment stands, put the
 * captain chosen on it, or give the reason it goes without, then ask the API
 * to confirm — which it refuses while the crew it needs isn't assigned, a
 * document isn't signed, or nobody has said where the payment stands.
 *
 * @param {string} id
 * @param {{ captainId?: string | null, captainOverride?: string, payment?: PaymentReview | null }} [input]
 * @returns {Promise<Result & { held?: boolean, reason?: 'documents' | 'crew' | 'payment' | 'other' }>}
 */
export async function confirmBooking(id, { captainId = null, captainOverride = '', payment = null } = {}) {
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  if (b.status !== 'held') return fail(`${b.id} isn’t on hold.`)
  if (payment) {
    const checked = await recordPaymentCheck(b, payment)
    if (!checked.ok) return fail(checked.error)
  }
  if (captainId) {
    const offered = await offerCaptain(b, captainId)
    if (!offered.ok) return fail(offered.error)
  }
  const r = await post(`${BOOKINGS}/${b.api.id}/status`, { status: 'confirmed', ...(captainOverride.trim() ? { crew_override_reason: captainOverride.trim().slice(0, 255) } : {}) })
  await hydrateBooking(b.api.id)
  if (!r.ok) {
    const why = confirmProblem(r, b.id)
    return { ok: false, error: why.message, held: true, reason: why.kind }
  }
  return { ok: true, id: b.id }
}

/** The comp line: the whole price taken off as a credit. @param {number} total */
const compLine = (total) => ({ label: 'Complimentary', amount_cents: -total, kind: 'credit', basis: 'flat', quantity: 1, unit_amount_cents: -total, taxable: false, sort_order: 9000 })

/**
 * Take the whole price off a booking just made at its quote's price: the lines
 * it was booked with, a Complimentary credit for their total, and no deposit.
 * The API books only at a quoted price, so a comp is free from this step on.
 *
 * @param {Booking} booking
 * @param {any} made The API's answer, with the lines it booked.
 */
async function compBooking(booking, made) {
  const lines = /** @type {any[]} */ (made.price_lines ?? []).map((l, i) => ({
    label: l.label,
    amount_cents: l.amount_cents,
    kind: l.kind,
    basis: l.basis ?? 'flat',
    quantity: Number(l.quantity ?? 1) || 1,
    unit_amount_cents: l.unit_amount_cents ?? l.amount_cents,
    taxable: l.taxable ?? true,
    sort_order: l.sort_order ?? i * 10,
  }))
  const total = lines.reduce((n, l) => n + l.amount_cents, 0)
  if (total <= 0) return { ok: /** @type {const} */ (true) }
  const r = await put(`${BOOKINGS}/${booking.api.id}/price-lines`, { price_lines: [...lines, compLine(total)], deposit_due_cents: 0 })
  if (!r.ok) return r
  keepBooking(r.data)
  return { ok: /** @type {const} */ (true) }
}

/**
 * A staff booking or quote, made in the booking service (PRD §11.3 Screen 21).
 *
 * A quote is priced by the service and kept until it expires; nothing is
 * held. A booking is quoted the same way first — the API books nothing
 * without a quote — then made on hold against that quote, which brings its
 * lines and deposit, and confirmed unless the operator chose to keep it on
 * hold. That quote is only the booking's price, not an offer anyone sent
 * (`purpose: booking`): it lapses in an hour and the quotes list leaves it
 * out. A comp is quoted free (`complimentary_reason`) when the service allows
 * this staff member to; otherwise it's booked at the quoted price and then
 * made free. A new customer is added first. When the first instalment was taken
 * with the booking (`taken`), it's recorded before the booking is confirmed.
 *
 * @param {import('./bookings').ManualBooking & { settlement: string, method?: string }} input
 * @returns {Promise<Result & { warning?: string }>}
 */
export async function createBookingOnline(input) {
  const s = getState()
  const l = lookup(s)
  const yacht = l.yachts.get(input.yachtId)
  const experience = l.experiences.get(input.experienceId)
  if (!yacht || !experience) return fail('Choose a yacht and an experience.')
  const guests = input.party.adults + input.party.children + input.party.infants
  if (guests < 1) return fail('Add at least one guest.')
  const isQuote = input.settlement === 'quote'
  if (input.settlement === 'comp' && !input.compReason.trim()) return fail('Say why this trip is complimentary.')
  if (isQuote && (!input.expiresOn || input.expiresOn < s.workspace.today)) return fail('Choose an expiry date from today onwards.')
  if (input.notes.trim().length > 2000) return fail('Keep the notes under 2,000 characters.')

  let customerId = 'id' in input.customer ? input.customer.id : null
  if (customerId && !l.customers.get(customerId)) return fail('That customer no longer exists — choose another.')
  if (!customerId) {
    const c = /** @type {{ name: string, email: string, phone: string }} */ (input.customer)
    if (!c.name.trim() || !c.email.trim()) return fail('Enter the lead guest’s name and email.')
    const added = await saveCustomerOnline(null, { name: c.name, email: c.email, phone: c.phone })
    if (!added.ok) return added
    customerId = /** @type {string} */ (added.id)
  }

  const priced = pricingBody(s, { ...input, guests, customerId })
  if (!priced.ok) return priced
  const { where } = priced
  const notes = [input.notes.trim(), input.settlement === 'comp' ? `Complimentary: ${input.compReason.trim()}` : ''].filter(Boolean).join('\n')

  if (isQuote) {
    const end = zonedInstant(addDays(input.expiresOn, 1), '00:00', yacht.timezone)
    const hours = Math.min(8760, Math.max(1, Math.ceil((new Date(end).getTime() - new Date(s.workspace.now).getTime()) / 3600000)))
    const r = await post('/v2/quotes', { ...priced.body, valid_for_hours: hours, ...(notes ? { notes } : {}) })
    if (!r.ok) return fail(priceProblem(r))
    const quote = keepQuote(r.data, { time: input.time })
    return { ok: true, id: quote.id }
  }

  // The booking's own price, not an offer: `purpose: booking` keeps it out of the quotes list.
  const quote = { ...priced.body, valid_for_hours: 1, purpose: 'booking', notes: BOOKING_QUOTE_NOTE }
  const comp = input.settlement === 'comp'
  // A comp is quoted free when the booking service lets this staff member issue one (its
  // COMPLIMENTARY_QUOTE_ACTORS list); otherwise it's quoted in full and made free once booked.
  let quoted = comp ? await post('/v2/quotes', { ...quote, complimentary_reason: input.compReason.trim().slice(0, 255) }) : await post('/v2/quotes', quote)
  if (comp && !quoted.ok) quoted = await post('/v2/quotes', quote)
  if (!quoted.ok) return fail(priceProblem(quoted))
  const quoteId = quoted.data.id ?? quoted.data.quote_id
  const r = await post(BOOKINGS, {
    customer_id: customerId,
    party_size: guests,
    ...where,
    quote_id: quoteId,
    status: 'hold',
    // The quote's own. The API takes both from the quote and refuses a different deposit.
    currency: quoted.data.currency ?? 'usd',
    deposit_due_cents: quoted.data.deposit_due_cents ?? 0,
    source: input.channel,
    ...(notes ? { notes } : {}),
  })
  if (!r.ok) return fail(r.error)
  const booking = keepBooking(r.data)
  if (input.settlement !== 'comp') return { ok: true, id: booking.id, ...(await afterHold(booking, r.data, input)) }
  const comped = await compBooking(booking, r.data)
  if (comped.ok) return { ok: true, id: booking.id, ...(await afterHold(booking, r.data, input)) }
  // Made, but at the full price: it stays on hold rather than being confirmed as something it isn't.
  const held = await afterHold(booking, r.data, { ...input, settlement: 'hold' })
  const warning = `${booking.id} is on hold at the full price: it couldn’t be made complimentary (${lower(comped.error)}). Take the price off with Change the price, then confirm it.`
  return { ok: true, id: booking.id, warning: [warning, held.warning].filter(Boolean).join(' ') }
}

/**
 * A booking just made on hold: say which documents couldn't be issued, put
 * the captain on, and confirm it unless it's meant to stay on hold.
 *
 * Confirming needs a payment review, and the operator's choice already says
 * what it is: "Confirm now" leaves its payment pending, "Deposit taken now"
 * records the money first, and a comp has nothing to pay. If the payment can't
 * be recorded the booking stays on hold, rather than confirmed as paid.
 *
 * @param {Booking} booking
 * @param {any} made The API's answer, with the documents it issued.
 * @param {{ settlement: string, captainId?: string | null, captainOverride?: string, method?: string, reference?: string }} input
 * @returns {Promise<{ warning?: string }>}
 */
async function afterHold(booking, made, input) {
  const skipped = /** @type {any[]} */ (made.documents_not_issued ?? [])
  const notes = skipped.length ? [`${listJoin(skipped.map((d) => d.template_code))} couldn’t be issued: ${lower(skipped[0].detail ?? 'a detail it needs is missing')}.`] : []
  if (input.settlement === 'hold') {
    if (input.captainId) {
      const offered = await offerCaptain(booking, input.captainId)
      if (!offered.ok) notes.push(`${booking.id} is on hold, but the captain couldn’t be put on it: ${lower(offered.error)}`)
    }
    await hydrateBooking(booking.api.id)
    return notes.length ? { warning: notes.join(' ') } : {}
  }
  /** @type {PaymentReview} */
  let payment = input.settlement === 'comp' ? { status: 'payment_received', notes: 'Complimentary: nothing to pay.' } : { status: 'payment_pending', notes: 'Recorded when the booking was made: nothing paid yet.' }
  if (input.settlement === 'taken') {
    const { total, deposit } = booking.api.money
    const amountCents = deposit > 0 ? Math.min(deposit, total) : total
    if (amountCents > 0) {
      const paid = await recordPaymentOnline(booking.id, { amountCents, method: input.method ?? 'card', date: '', reference: input.reference ?? '', note: '' }, newIdempotencyKey())
      if (!paid.ok) {
        const held = await afterHold(booking, made, { ...input, settlement: 'hold' })
        const warning = `${booking.id} is on hold: its payment couldn’t be recorded (${lower(paid.error)}) Check its payments, record it there if it’s missing, then confirm the booking.`
        return { warning: [warning, held.warning].filter(Boolean).join(' ') }
      }
    }
    payment = { status: amountCents < total ? 'partially_paid' : 'payment_received', notes: 'Taken when the booking was made.' }
  }
  const confirmed = await confirmBooking(booking.id, { captainId: input.captainId ?? null, captainOverride: input.captainOverride ?? '', payment })
  if (!confirmed.ok) notes.unshift(confirmed.error)
  return notes.length ? { warning: notes.join(' ') } : {}
}

/**
 * Book a quote the customer accepted. The API checks it hasn't expired and
 * that its price still stands, and copies its lines onto the booking; the
 * deposit it was quoted with goes on too. A quote priced on a date alone
 * needs the time it sails.
 *
 * Such a quote keeps the tour's own length even when a longer or shorter
 * variant was priced, so the booking says when the trip ends rather than how
 * long it is: a length the quote doesn't have would be priced as a new one.
 * Where the rates go by length, the API checks the price at the length it
 * kept and calls it changed. Then the price is asked for at the trip's real
 * length, and if that still stands the booking is made at that length.
 *
 * @param {string} id
 * @param {{ settlement: string, time?: string, captainId?: string | null, captainOverride?: string }} input
 * @returns {Promise<Result & { warning?: string }>}
 */
export async function convertQuoteOnline(id, input) {
  const s = getState()
  const q = find(id)
  if (!q?.api || q.status !== 'quote') return fail('This quote no longer exists.')
  if (q.quote?.state === 'accepted') return fail(`This quote was already booked${q.quote.bookingId ? ` as ${q.quote.bookingId}` : ''}.`)
  if (q.quote?.state === 'expired' || (q.api.expiresAt && q.api.expiresAt <= s.workspace.now)) return fail('This quote has expired. Price it again from a new booking.')
  if (!q.customerId || !lookup(s).customers.get(q.customerId)) return fail('This quote names no customer. Price it again for the customer from a new booking.')
  const time = q.api.timeKnown ? null : (input.time ?? '')
  if (!q.api.timeKnown && !/^\d{2}:\d{2}$/.test(time ?? '')) return fail('Choose the time it sails.')
  const startsAt = z(time ? zonedInstant(q.api.tripDate, time, q.timezone) : q.starts_at)
  const minutes = q.api.durationMinutes
  const asked = {
    customer_id: q.customerId,
    party_size: q.guests.length,
    quote_id: q.api.id,
    status: 'hold',
    currency: q.price.total.currency,
    source: 'phone',
  }
  let r = await post(BOOKINGS, {
    ...asked,
    ...(q.api.availabilityId ? { availability_id: q.api.availabilityId } : { offering_id: q.offeringId, starts_at: startsAt, ends_at: addMinutes(startsAt, minutes) }),
    deposit_due_cents: Math.min(q.api.deposit ?? 0, q.price.total.amount_cents),
    ...(q.notes ? { notes: q.notes } : {}),
  })
  if (!r.ok && r.code === 'PRICE_CHANGED' && !q.api.availabilityId && minutes !== q.api.pricedMinutes) {
    const again = await post('/v2/admin/pricing/preview', { ...q.api.inputs, offering_id: q.offeringId, trip_date: q.api.tripDate, duration_minutes: minutes, party_size: q.guests.length, customer_id: q.customerId })
    const now = again.ok ? again.data?.totals?.total_cents : null
    if (now === q.price.total.amount_cents) r = await post(BOOKINGS, { ...asked, offering_id: q.offeringId, starts_at: startsAt, duration_minutes: minutes, notes: [q.notes, bookedFromNote(q.id)].filter(Boolean).join('\n') })
    else if (typeof now === 'number') r = { ...r, problem: { ...r.problem, current_total_cents: now } }
  }
  if (!r.ok) {
    if (r.code === 'QUOTE_EXPIRED') return fail('This quote has expired. Price it again from a new booking.')
    if (r.code === 'PRICE_CHANGED') {
      const was = r.problem?.quoted_total_cents
      const now = r.problem?.current_total_cents
      return fail(
        typeof was === 'number' && typeof now === 'number'
          ? `The price has changed since this was quoted — ${formatMoney(money(was), { cents: true })} then, ${formatMoney(money(now), { cents: true })} now. Price it again from a new booking.`
          : r.error,
      )
    }
    return fail(r.error)
  }
  const booking = keepBooking(r.data)
  commit((st) => ({ ...st, bookings: st.bookings.map((x) => (x.id === q.id && x.quote ? { ...x, quote: { ...x.quote, state: 'accepted', bookingId: booking.id } } : x)) }))
  return { ok: true, id: booking.id, ...(await afterHold(booking, r.data, input)) }
}

/**
 * Mark a trip under way or finished. The dock's check-in isn't in the API,
 * so this is how a confirmed trip departs and ends.
 *
 * @param {string} id
 * @param {'in_progress' | 'completed'} status
 * @returns {Promise<Result>}
 */
export async function setTripStatus(id, status) {
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  const r = await post(`${BOOKINGS}/${b.api.id}/status`, { status })
  if (!r.ok) return fail(r.error)
  keepBooking(r.data)
  await hydrateBooking(b.api.id)
  return { ok: true }
}

/**
 * What cancelling now would refund under the terms the booking was sold on.
 *
 * @param {string} id
 * @param {keyof typeof CANCEL_REASONS} reason
 * @param {AbortSignal} [signal]
 */
export async function refundQuote(id, reason, signal) {
  const b = find(id)
  if (!b?.api) return { ok: /** @type {const} */ (false), error: 'This booking no longer exists.' }
  const r = await get(`${BOOKINGS}/${b.api.id}/refund-quote`, { query: { reason }, signal })
  if (!r.ok) return r
  const d = r.data ?? {}
  const currency = d.currency ?? b.price.total.currency
  return {
    ok: /** @type {const} */ (true),
    refundable: money(d.refundable_cents ?? 0, currency),
    paid: money(d.paid_cents ?? 0, currency),
    fee: money(d.fee_cents ?? 0, currency),
    percent: Number(d.refund_percent ?? 0),
    asCredit: Boolean(d.as_credit),
    hoursBefore: d.hours_before_departure ?? null,
    detail: d.detail ?? '',
  }
}

/**
 * Cancel a booking. The API releases its seats, the yacht and its crew, and
 * says what the terms would refund. Nothing is refunded by cancelling: staff pay
 * it back and record it (`refundPaymentOnline`).
 *
 * @param {string} id
 * @param {{ reason: keyof typeof CANCEL_REASONS, note: string }} input
 * @returns {Promise<Result & { refund?: import('../domain/money').Money }>}
 */
export async function cancelBookingOnline(id, { reason, note }) {
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  if (!CANCEL_REASONS[reason]) return fail('Choose why it’s cancelled.')
  if (reason === 'other' && !note.trim()) return fail('Say what happened — “something else” needs a note.')
  if (note.trim().length > 2000) return fail('Keep the note under 2,000 characters.')
  const r = await post(`${BOOKINGS}/${b.api.id}/cancel`, { reason, ...(note.trim() ? { note: note.trim() } : {}) })
  if (!r.ok) return fail(r.error)
  keepBooking(r.data)
  await hydrateBooking(b.api.id)
  return { ok: true, refund: money(r.data?.refund?.refundable_cents ?? 0, b.price.total.currency) }
}

/**
 * The lead guest's details as the booking keeps them — the API's copy on
 * the booking, which a customer edit doesn't reach.
 *
 * @param {string} id
 * @param {{ name: string, email: string, phone: string }} contact
 * @returns {Promise<Result>}
 */
export async function updateContact(id, { name, email, phone }) {
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  const r = await patch(`${BOOKINGS}/${b.api.id}`, { customer_name: name, customer_email: email, customer_phone: phone })
  if (!r.ok) return fail(r.error)
  keepBooking(r.data)
  return { ok: true }
}

/**
 * Correct the guest details on a booking, or its notes. The trip itself —
 * date, yacht, party — moves by rescheduling (api/reschedule.js).
 *
 * @param {string} id
 * @param {{ name: string, email: string, phone: string, notes: string }} input
 * @returns {Promise<Result>}
 */
export async function editBookingDetails(id, { name, email, phone, notes }) {
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  if (name.trim().length < 2) return fail('Enter the lead guest’s name.')
  if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return fail('Check the email address.')
  if (notes.trim().length > 2000) return fail('Keep the notes under 2,000 characters.')
  /** @type {Record<string, string>} */
  const body = {}
  if ((b.contact?.name ?? '') !== name.trim()) body.customer_name = name.trim()
  if ((b.contact?.email ?? '') !== email.trim()) body.customer_email = email.trim()
  if ((b.contact?.phone ?? '') !== phone.trim()) body.customer_phone = phone.trim()
  if (b.notes !== notes.trim()) body.notes = notes.trim()
  if (!Object.keys(body).length) return fail('Nothing has changed.')
  const r = await patch(`${BOOKINGS}/${b.api.id}`, body)
  if (!r.ok) return fail(r.error)
  keepBooking(r.data)
  await hydrateBooking(b.api.id)
  return { ok: true }
}

/**
 * Replace a booking's price lines — a goodwill discount, a fee agreed on the
 * phone. The total is their sum; the deposit stays what it was unless it's
 * changed here too.
 *
 * @param {string} id
 * @param {{ label: string, kind: string, amount_cents: number, api?: any }[]} lines Amounts as the customer reads them: a discount or credit as a positive amount taken off.
 * @param {number} depositCents
 * @returns {Promise<Result>}
 */
export async function savePriceLines(id, lines, depositCents) {
  const b = find(id)
  if (!b?.api) return fail('This booking no longer exists.')
  if (!lines.length) return fail('Keep at least one line.')
  if (lines.some((l) => !l.label.trim())) return fail('Every line needs a description.')
  if (lines.some((l) => !Number.isInteger(l.amount_cents) || l.amount_cents < 0)) return fail('Enter each amount as a positive number — a discount is taken off by its kind.')
  const body = lines.map((l, i) => lineToApi({ kind: l.kind, label: l.label, amount: money(l.amount_cents, b.price.total.currency), api: l.api ? { ...l.api, kind: l.kind } : { kind: l.kind } }, i))
  const total = body.reduce((n, l) => n + l.amount_cents, 0)
  if (total < 0) return fail('The discounts come to more than the trip. Keep the total at zero or above.')
  if (!(depositCents >= 0)) return fail('Enter the deposit as zero or more.')
  if (depositCents > total) return fail(`The deposit can’t be more than the total of ${formatMoney(money(total, b.price.total.currency), { cents: true })}.`)
  const r = await put(`${BOOKINGS}/${b.api.id}/price-lines`, { price_lines: body, deposit_due_cents: depositCents })
  if (!r.ok) return fail(r.error)
  keepBooking(r.data)
  await hydrateBooking(b.api.id)
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Documents on a booking
--------------------------------------------------------------------------- */

/** @param {string} bookingId @param {string} documentId */
function docOf(bookingId, documentId) {
  const b = find(bookingId)
  const d = b?.documents.find((x) => x.id === documentId)
  return b && d ? { b, d } : null
}

/**
 * A document refusal in plain words. The API's document errors carry the
 * document's status where the HTTP status would be.
 *
 * @param {HttpFailure} r
 */
function documentProblem(r) {
  const status = r.problem?.status
  if (status === 'signed') return 'It’s already signed.'
  if (status === 'declined') return 'It was declined. Void it, and confirming the booking issues it again.'
  if (status === 'voided') return 'It was voided.'
  return r.error
}

/**
 * The guest signs in front of staff — at the dock, or in the office. The
 * service records who was signed in as the witness.
 *
 * @param {string} bookingId
 * @param {string} documentId
 * @param {{ name: string, email: string }} signer
 * @returns {Promise<Result>}
 */
export async function signAtDock(bookingId, documentId, { name, email }) {
  const x = docOf(bookingId, documentId)
  if (!x) return fail('This document no longer exists.')
  if (name.trim().length < 2) return fail('Enter the name of the person signing.')
  if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return fail('Check the email address.')
  const r = await post(`/v2/documents/${documentId}/sign`, { signer_name: name.trim(), ...(email.trim() ? { signer_email: email.trim() } : {}) })
  if (!r.ok) return fail(documentProblem(r))
  await refreshDocuments(x.b.id)
  await hydrateBooking(x.b.api.id)
  return { ok: true }
}

/**
 * The guest won't sign. A booking that needs it signed stays on hold.
 *
 * @param {string} bookingId
 * @param {string} documentId
 * @param {{ reason: string }} input
 * @returns {Promise<Result>}
 */
export async function declineDocument(bookingId, documentId, { reason }) {
  const x = docOf(bookingId, documentId)
  if (!x) return fail('This document no longer exists.')
  if (!reason.trim()) return fail('Say what they said — it’s kept with the document.')
  if (reason.trim().length > 255) return fail('Keep the reason under 255 characters.')
  const r = await post(`/v2/documents/${documentId}/decline`, { reason: reason.trim() })
  if (!r.ok) return fail(documentProblem(r))
  await refreshDocuments(x.b.id)
  return { ok: true }
}

/**
 * Withdraw a document — issued in error, or declined and to be issued again.
 * Its signing link stops working.
 *
 * @param {string} bookingId
 * @param {string} documentId
 * @param {{ reason: string }} input
 * @returns {Promise<Result>}
 */
export async function voidDocument(bookingId, documentId, { reason }) {
  const x = docOf(bookingId, documentId)
  if (!x) return fail('This document no longer exists.')
  if (!reason.trim()) return fail('Say why it’s voided.')
  if (reason.trim().length > 255) return fail('Keep the reason under 255 characters.')
  const r = await post(`/v2/admin/documents/${documentId}/void`, { reason: reason.trim() })
  if (!r.ok) return fail(r.error)
  await refreshDocuments(x.b.id)
  return { ok: true }
}

/**
 * A fresh signing link for a document, to send the guest. The last one stops
 * working. It's written on this site (`signPage`): the API's own `sign_url`
 * can name a host no guest can open.
 *
 * @param {string} bookingId
 * @param {string} documentId
 * @returns {Promise<Result & { url?: string }>}
 */
export async function signingLink(bookingId, documentId) {
  const x = docOf(bookingId, documentId)
  if (!x) return fail('This document no longer exists.')
  const r = await post(`/v2/admin/documents/${documentId}/reissue`, {})
  if (!r.ok) return fail(documentProblem(r))
  if (!r.data?.sign_token) return fail('The booking service sent no link.')
  const url = signPage(r.data.sign_token)
  commit((st) => ({
    ...st,
    bookings: st.bookings.map((b) => (b.id === x.b.id ? { ...b, documents: b.documents.map((d) => (d.id === documentId ? { ...d, api: { ...d.api, signUrl: url } } : d)) } : b)),
  }))
  return { ok: true, url }
}

/**
 * A document's wording as it was issued for this booking, merge fields filled.
 * A signed one reads as signed: the API's `presented_body` puts "Electronically
 * signed by …" where the blank signature lines were — for reading only; the
 * stored wording, and so the signature's check, never change.
 *
 * @param {string} bookingId
 * @param {string} documentId
 * @returns {Promise<Result & { body?: string, document?: ReturnType<typeof documentFromApi> }>}
 */
export async function documentText(bookingId, documentId) {
  const x = docOf(bookingId, documentId)
  if (!x) return fail('This document no longer exists.')
  const r = await get(`${BOOKINGS}/${x.b.api.id}/documents`, { query: { include_body: true } })
  if (!r.ok) return fail(r.error)
  const row = (r.data?.documents ?? []).find((/** @type {any} */ d) => d.id === documentId)
  if (!row) return fail('This document is no longer on the booking.')
  return { ok: true, body: row.presented_body ?? row.rendered_body ?? '', document: documentFromApi(row, x.d.signedVia) }
}

/* ---------------------------------------------------------------------------
   Crew on a booking
--------------------------------------------------------------------------- */

/**
 * A crew refusal in the operator's words — the API says why in `reason`.
 *
 * @param {HttpFailure} r
 */
function crewProblem(r) {
  const p = r.problem ?? {}
  if (p.reason === 'over_daily_limit' && typeof p.limit_minutes === 'number') {
    return `That would put them over their ${Math.round(p.limit_minutes / 60)}-hour day.`
  }
  return r.error
}

/**
 * Offer someone a role on a trip, or put them in someone's place. The
 * console's own checks run first, so the reason is the same one the board
 * gives; the API checks again. The service doesn't message crew yet: the
 * offer is recorded, and the operator tells them.
 *
 * @param {string} bookingId
 * @param {{ role: string, crewId: string, reason: string, replaces?: string | null }} input
 * @returns {Promise<Result>}
 */
export async function assignCrewOnline(bookingId, { role, crewId, reason, replaces = null }) {
  const s = getState()
  const b = find(bookingId)
  const person = lookup(s).crew.get(crewId)
  if (!b?.api || !person) return fail('This booking or crew member no longer exists.')
  const check = crewEligibility(s, person, tripFor(b, role))
  if (!check.ok) return fail(`${person.name} can’t be assigned — ${lower(check.problems[0])}.`)
  const current = replaces ? b.assignments.find((a) => a.id === replaces) : null
  if (current && current.state !== 'proposed' && !reason.trim()) return fail('Say why the current assignment is being replaced.')
  const body = { assignee_id: crewId, status: 'offered', ...(reason.trim() ? { note: reason.trim() } : {}) }
  const r = current
    ? await post(`/v2/admin/bookings/${b.api.id}/assignments/${current.id}/replace`, body)
    : await post(`/v2/admin/bookings/${b.api.id}/assignments`, { ...body, role: role.toLowerCase() })
  if (!r.ok) return fail(crewProblem(r))
  await refreshCrew(b.id)
  return { ok: true }
}

/**
 * Record a crew member's answer to an offer, given by phone or in person —
 * taken in the crew app's name for them, since that's where the API takes it.
 *
 * @param {string} bookingId
 * @param {string} assignmentId
 * @param {{ response: 'accepted' | 'declined', reason: string }} input
 * @returns {Promise<Result>}
 */
export async function recordResponseOnline(bookingId, assignmentId, { response, reason }) {
  const b = find(bookingId)
  const a = b?.assignments.find((x) => x.id === assignmentId)
  if (!b?.api || !a) return fail('This assignment no longer exists.')
  if (a.state !== 'offered' && a.state !== 'proposed') return fail('Only an offer waiting for an answer can be accepted or declined.')
  if (!reason.trim()) return fail(response === 'accepted' ? 'Say how the acceptance was confirmed.' : 'Say why they declined — it helps the next offer land.')
  const r = await post(`/v2/assignments/${assignmentId}/${response === 'accepted' ? 'accept' : 'decline'}`, { note: reason.trim() }, { crewMember: a.crewId })
  if (!r.ok) return fail(r.error)
  await refreshCrew(b.id)
  return { ok: true }
}

/**
 * Take someone off a trip.
 *
 * @param {string} bookingId
 * @param {string} assignmentId
 * @param {{ reason: string }} input
 * @returns {Promise<Result>}
 */
export async function withdrawAssignmentOnline(bookingId, assignmentId, { reason }) {
  const b = find(bookingId)
  const a = b?.assignments.find((x) => x.id === assignmentId)
  if (!b?.api || !a) return fail('This assignment no longer exists.')
  if (!['proposed', 'offered', 'accepted'].includes(a.state)) return fail('This assignment is already closed.')
  if (a.state !== 'proposed' && !reason.trim()) return fail('Say why they’re taken off the trip.')
  const r = await del(`/v2/admin/bookings/${b.api.id}/assignments/${assignmentId}`, { body: reason.trim() ? { note: reason.trim() } : undefined })
  if (!r.ok) return fail(r.error)
  await refreshCrew(b.id)
  return { ok: true }
}
