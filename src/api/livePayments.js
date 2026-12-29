import { commit, getState } from './store'
import { fail } from './audit'
import { get, post } from './http'
import { hydrateBooking } from './bookingRecords'
import { formatMoney, money } from '../domain/money'
import { addDays, apiInstant, zonedInstant } from '../domain/time'

/**
 * Money on a booking against the Booking Engine API: payments, refunds and
 * payment checks.
 *
 * Nothing here moves money. The API has no card gateway: it keeps a ledger of
 * what staff took on a terminal, in cash or by transfer, and paid back the
 * same way. Its rows are never changed or deleted — a mistyped one is voided,
 * with a reason, and stays listed.
 *
 * A booking's ledger is kept on its record (`api.ledger`) once it's read, so
 * the tab, the dialogs and the actions panel agree. Totals always come from the
 * booking itself (`api.money`), read again after every change.
 *
 * A payment and a refund each carry an `Idempotency-Key`: one per dialog
 * opened, the same on every try. The API keeps a key only with a row it wrote,
 * so a refused try can be corrected and sent again, and one that got through
 * without its answer arriving can't be recorded twice.
 *
 * @typedef {import('./store').WorkspaceState['bookings'][number]} Booking
 * @typedef {import('./audit').Result} Result
 * @typedef {import('./http').HttpFailure} HttpFailure
 */

/** How the money moved, as the API names it. A card is one taken on a terminal. */
export const LEDGER_METHODS = /** @type {const} */ ({
  card: 'Card, on a terminal',
  bank_transfer: 'Bank transfer',
  cash: 'Cash',
  other: 'Other',
})

export const REFUND_REASONS = /** @type {const} */ ({
  cancellation: 'The booking was cancelled',
  goodwill: 'Goodwill',
  overpayment: 'They paid too much',
  error: 'A mistake',
  other: 'Something else',
})

/** @param {string} method */
export const methodLabel = (method) => LEDGER_METHODS[/** @type {keyof typeof LEDGER_METHODS} */ (method)] ?? method

/** @param {string} id */
const find = (id) => getState().bookings.find((b) => b.id === id || b.api?.id === id)

const GONE = 'This booking no longer exists.'

/** Who an actor id names, where the console knows them. @param {string | null | undefined} id */
const staffName = (id) => (id ? (getState().staff.find((u) => u.id === id)?.name ?? 'Staff') : '')

/** @param {any} p */
export function paymentFromApi(p) {
  const currency = p.currency ?? 'usd'
  return {
    id: /** @type {string} */ (p.id),
    bookingUuid: /** @type {string} */ (p.booking_id),
    customerId: p.customer_id ?? null,
    amount: money(p.amount_cents ?? 0, currency),
    fee: money(p.processing_fee_cents ?? 0, currency),
    refunded: money(p.refunded_cents ?? 0, currency),
    refundable: money(p.status === 'voided' ? 0 : (p.refundable_cents ?? 0), currency),
    method: /** @type {string} */ (p.method ?? 'other'),
    reference: p.reference ?? '',
    note: p.note ?? '',
    voided: p.status === 'voided',
    voidReason: p.void_reason ?? '',
    voidedAt: apiInstant(p.voided_at) ?? null,
    voidedBy: staffName(p.voided_by),
    at: /** @type {string} */ (apiInstant(p.received_at) ?? apiInstant(p.recorded_at) ?? ''),
    by: staffName(p.recorded_by),
  }
}

/** @param {any} r */
function refundFromApi(r) {
  return {
    id: /** @type {string} */ (r.id),
    paymentId: /** @type {string} */ (r.payment_id),
    amount: money(r.amount_cents ?? 0, r.currency ?? 'usd'),
    method: /** @type {string} */ (r.method ?? 'other'),
    reason: REFUND_REASONS[/** @type {keyof typeof REFUND_REASONS} */ (r.reason)] ?? r.reason ?? '',
    reference: r.reference ?? '',
    note: r.note ?? '',
    voided: r.status === 'voided',
    voidReason: r.void_reason ?? '',
    voidedAt: apiInstant(r.voided_at) ?? null,
    voidedBy: staffName(r.voided_by),
    at: /** @type {string} */ (apiInstant(r.refunded_at) ?? apiInstant(r.recorded_at) ?? ''),
    by: staffName(r.recorded_by),
  }
}

/** @param {any} c */
const checkFromApi = (c) => ({ status: /** @type {string} */ (c.payment_status), notes: c.notes ?? '', by: staffName(c.reviewed_by) || 'Staff', at: /** @type {string} */ (apiInstant(c.reviewed_at) ?? '') })

/**
 * @typedef {ReturnType<typeof paymentFromApi>} LedgerPayment
 * @typedef {ReturnType<typeof refundFromApi>} LedgerRefund
 * @typedef {{ payments: LedgerPayment[], refunds: LedgerRefund[], checks: ReturnType<typeof checkFromApi>[] }} BookingLedger
 */

const newest = (/** @type {{ at: string }} */ a, /** @type {{ at: string }} */ b) => b.at.localeCompare(a.at)

/**
 * Read a booking's payments, refunds and payment checks onto its record.
 *
 * @param {string} id
 * @returns {Promise<Result>}
 */
export async function readLedger(id) {
  const b = find(id)
  if (!b?.api) return fail(GONE)
  const uuid = b.api.id
  const [ledger, checks] = await Promise.all([get(`/v2/bookings/${uuid}/payments`), get(`/v2/bookings/${uuid}/payment-check`)])
  if (!ledger.ok) return fail(ledger.error)
  if (!checks.ok) return fail(checks.error)
  /** @type {BookingLedger} */
  const next = {
    payments: (ledger.data?.payments ?? []).map(paymentFromApi).sort(newest),
    refunds: (ledger.data?.refunds ?? []).map(refundFromApi).sort(newest),
    checks: (checks.data?.history ?? []).map(checkFromApi).sort(newest),
  }
  commit((s) => ({ ...s, bookings: s.bookings.map((x) => (x.api?.id === uuid ? { ...x, api: { ...x.api, ledger: next } } : x)) }))
  return { ok: true }
}

/** After a change: the booking's totals and timeline, and its ledger. @param {string} uuid */
const reread = (uuid) => Promise.all([hydrateBooking(uuid), readLedger(uuid)])

/** Amounts in a refusal are cents. @param {unknown} cents @param {string} currency */
const said = (cents, currency) => formatMoney(money(Number(cents) || 0, currency), { cents: true })

/**
 * A ledger refusal in the operator's words, with the most that would be
 * accepted where the API says.
 *
 * @param {HttpFailure} r
 * @param {string} currency
 * @returns {{ ok: false, error: string, most?: number, cancelled?: boolean }}
 */
function refused(r, currency) {
  if (r.code === 'PAYMENT_EXCEEDS_BALANCE') {
    const most = Math.max(0, Number(r.problem?.remaining_cents) || 0)
    return { ok: false, most, error: most > 0 ? `That’s more than the booking still owes. ${said(most, currency)} is outstanding.` : 'Nothing is outstanding on this booking.' }
  }
  if (r.code === 'REFUND_EXCEEDS_PAYMENT') {
    const most = Math.max(0, Number(r.problem?.refundable_cents) || 0)
    return { ok: false, most, error: most > 0 ? `That’s more than is left of this payment. ${said(most, currency)} can still be refunded.` : 'This payment has already been refunded in full.' }
  }
  if (r.code === 'BOOKING_CANCELLED') return { ok: false, cancelled: true, error: 'This booking is cancelled. Tick the box to say the money really arrived, then record it.' }
  if (r.code === 'PAYMENT_VOIDED') return { ok: false, error: 'This payment was voided, so there’s nothing to refund.' }
  if (r.code === 'ALREADY_VOIDED') return { ok: false, error: 'It’s already voided.' }
  if (r.code === 'IDEMPOTENCY_KEY_REUSED') return { ok: false, error: 'An earlier try was recorded, with different details. Close this and check the payments list before you record another.' }
  if (r.code === 'TIMEOUT' || r.code === 'NETWORK_ERROR') return { ok: false, error: `${r.error} It may have been recorded. Trying again from here is safe: it won’t be recorded twice.` }
  return { ok: false, error: r.error }
}

/**
 * The moment a payment was received or a refund paid: now for today, else noon
 * that day where the boat is.
 *
 * @param {string} date
 * @param {string} timezone
 */
function moment(date, timezone) {
  const { today } = getState().workspace
  return !date || date === today ? undefined : zonedInstant(date, '12:00', timezone)
}

/** @param {{ amountCents: number | null, method: string, reference: string, note: string, date: string }} x */
function badEntry({ amountCents, method, reference, note, date }) {
  if (amountCents === null || amountCents <= 0) return 'Enter the amount, for example 1754.79.'
  if (!(method in LEDGER_METHODS)) return 'Choose how the money moved.'
  if (reference.trim().length > 128) return 'Keep the reference under 128 characters.'
  if (note.trim().length > 1000) return 'Keep the note under 1,000 characters.'
  if (date > getState().workspace.today) return 'The date can’t be in the future.'
  return null
}

/**
 * Record money already taken for a booking.
 *
 * @param {string} id
 * @param {{ amountCents: number | null, method: string, date: string, reference: string, note: string, onCancelled?: boolean }} input
 * @param {string} key The dialog's `Idempotency-Key`.
 * @returns {Promise<Result & { most?: number, cancelled?: boolean }>}
 */
export async function recordPaymentOnline(id, input, key) {
  const b = find(id)
  if (!b?.api) return fail(GONE)
  const bad = badEntry(input)
  if (bad) return fail(bad)
  const at = moment(input.date, b.timezone)
  const r = await post(
    `/v2/bookings/${b.api.id}/payments`,
    {
      amount_cents: input.amountCents,
      method: input.method,
      ...(at ? { received_at: at } : {}),
      ...(input.reference.trim() ? { reference: input.reference.trim() } : {}),
      ...(input.note.trim() ? { note: input.note.trim() } : {}),
      ...(input.onCancelled ? { allow_on_cancelled: true } : {}),
    },
    { idempotencyKey: key },
  )
  if (!r.ok) return refused(r, b.price.total.currency)
  await reread(b.api.id)
  return { ok: true }
}

/**
 * Record money paid back out of one payment.
 *
 * @param {string} id
 * @param {string} paymentId
 * @param {{ amountCents: number | null, method: string, date: string, reason: string, reference: string, note: string }} input
 * @param {string} key
 * @returns {Promise<Result & { most?: number }>}
 */
export async function refundPaymentOnline(id, paymentId, input, key) {
  const b = find(id)
  if (!b?.api) return fail(GONE)
  if (!paymentId) return fail('Choose the payment it comes out of.')
  const bad = badEntry(input)
  if (bad) return fail(bad)
  if (!(input.reason in REFUND_REASONS)) return fail('Choose why it’s refunded.')
  if (input.reason === 'other' && !input.note.trim()) return fail('Say why in the note — “something else” needs one.')
  const at = moment(input.date, b.timezone)
  const r = await post(
    `/v2/payments/${paymentId}/refund`,
    {
      amount_cents: input.amountCents,
      method: input.method,
      reason: input.reason,
      ...(at ? { refunded_at: at } : {}),
      ...(input.reference.trim() ? { reference: input.reference.trim() } : {}),
      ...(input.note.trim() ? { note: input.note.trim() } : {}),
    },
    { idempotencyKey: key },
  )
  if (!r.ok) return refused(r, b.price.total.currency)
  await reread(b.api.id)
  return { ok: true }
}

/**
 * Void a payment or refund entered by mistake. The row stays, struck out.
 *
 * @param {string} id
 * @param {'payment' | 'refund'} kind
 * @param {string} rowId
 * @param {string} reason
 * @returns {Promise<Result>}
 */
export async function voidEntry(id, kind, rowId, reason) {
  const b = find(id)
  if (!b?.api) return fail(GONE)
  if (!reason.trim()) return fail('Say why it’s voided.')
  if (reason.trim().length > 255) return fail('Keep the reason under 255 characters.')
  const r = await post(`/v2/${kind === 'payment' ? 'payments' : 'refunds'}/${rowId}/void`, { reason: reason.trim() })
  if (!r.ok) return refused(r, b.price.total.currency)
  await reread(b.api.id)
  return { ok: true }
}

/**
 * Record where a booking's payment stands, outside confirming it. A judgement,
 * not money: the ledger is untouched, and every earlier check is kept.
 *
 * @param {string} id
 * @param {{ status: string, notes: string }} input
 * @returns {Promise<Result>}
 */
export async function recordCheck(id, { status, notes }) {
  const b = find(id)
  if (!b?.api) return fail(GONE)
  if (!status) return fail('Say where the payment stands.')
  if (notes.trim().length > 1000) return fail('Keep the note under 1,000 characters.')
  const r = await post(`/v2/bookings/${b.api.id}/payment-check`, { payment_status: status, ...(notes.trim() ? { notes: notes.trim() } : {}) })
  if (!r.ok) return fail(r.error)
  await reread(b.api.id)
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Across bookings — read when a screen asks (`useReport`), not kept in the store
--------------------------------------------------------------------------- */

/** The most rows the ledger reads at once. A screen says when there are more. */
export const LEDGER_PAGE = 200

/**
 * The company's payments, newest first. `to` is the last day shown: the API's
 * `date_to` stops before the moment it's given, so it's sent the next one.
 *
 * @param {{ status?: string, method?: string, from?: string, to?: string, offset?: number }} query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readPayments({ status, method, from, to, offset = 0 }, { signal } = {}) {
  const tz = getState().workspace.timezone
  const r = await get('/v2/payments', {
    query: { status, method, date_from: from ? zonedInstant(from, '00:00', tz) : '', date_to: to ? zonedInstant(addDays(to, 1), '00:00', tz) : '', limit: LEDGER_PAGE, offset },
    signal,
  })
  if (!r.ok) return r
  const rows = r.data?.payments ?? []
  return { ...r, data: { rows: rows.map(paymentFromApi), more: rows.length === LEDGER_PAGE } }
}

/**
 * Bookings with money still owed.
 *
 * @param {{ overdueOnly?: boolean, offset?: number }} query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readOutstanding({ overdueOnly = false, offset = 0 }, { signal } = {}) {
  const r = await get('/v2/payments/outstanding', { query: { overdue_only: overdueOnly, limit: LEDGER_PAGE, offset }, signal })
  if (!r.ok) return r
  const rows = /** @type {any[]} */ (r.data?.bookings ?? [])
  return {
    ...r,
    data: {
      more: rows.length === LEDGER_PAGE,
      rows: rows.map((x) => {
        const currency = x.money?.currency ?? 'usd'
        return {
          uuid: /** @type {string} */ (x.booking_id),
          reference: /** @type {string} */ (x.reference ?? x.booking_id),
          status: /** @type {string} */ (x.status),
          startsAt: apiInstant(x.starts_at) ?? '',
          customer: x.customer_name ?? '',
          contact: [x.customer_phone, x.customer_email].filter(Boolean).join(' · '),
          total: money(x.money?.total_cents ?? 0, currency),
          paid: money(x.money?.paid_cents ?? 0, currency),
          balance: money(x.money?.balance_cents ?? 0, currency),
          depositPaid: Boolean(x.money?.deposit_satisfied),
          overdue: Boolean(x.is_overdue),
        }
      }),
    },
  }
}

/**
 * @param {{ customerId: string }} query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readCustomerPayments({ customerId }, { signal } = {}) {
  const r = await get(`/v2/customers/${customerId}/payments`, { signal })
  return r.ok ? { ...r, data: { rows: (r.data?.payments ?? []).map(paymentFromApi).sort(newest) } } : r
}
