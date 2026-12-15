import { signPage } from '../../../api/widgetPublic'

/**
 * A widget order as the guest's screens read it (the API's
 * `POST …/cart/order`, `GET …/cart/order` and `GET …/orders/me`, which answer
 * alike): a cart turned into bookings, every one on hold, nothing charged.
 * Nothing is ever shown as paid or confirmed unless the answer says so.
 */

/** A token kept in this tab — a cart's, or an order's. @param {string} key */
export const readSession = (key) => {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}
/** @param {string} key @param {string | null} token */
export const writeSession = (key, token) => {
  try {
    if (token) sessionStorage.setItem(key, token)
    else sessionStorage.removeItem(key)
  } catch {
    // Storage blocked (a private window): the token lasts as long as the page.
  }
}

/** The order's own words for where it stands. */
export const ORDER_STATUS = /** @type {const} */ ({
  received: { title: 'Booking request received', tone: 'default' },
  partially_confirmed: { title: 'Partly confirmed', tone: 'default' },
  confirmed: { title: 'Your booking is confirmed', tone: 'success' },
  cancelled: { title: 'This booking was cancelled', tone: 'critical' },
})

/** A booking's status in a guest's words. */
export const BOOKING_STATUS = /** @type {Record<string, string>} */ ({
  hold: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  in_progress: 'Under way',
  completed: 'Completed',
  cancelled: 'Cancelled',
})

/**
 * @typedef {{ name: string, signUrl: string | null }} OrderDocument
 * @typedef {{ reference: string, status: string, title: string, yacht: string | null, date: string | null, time: string | null, guests: number | null, currency: string, total: number | null }} OrderBooking
 * @typedef {{ kind: 'confirmation' | 'documents' | 'payment', booking: string | null, available: boolean, amount: number | null, documents: OrderDocument[] }} OrderStep
 * @typedef {{ reference: string | null, status: string, currency: string, total: number | null, deposit: number | null, paid: number, bookings: OrderBooking[], pending: OrderStep[], token: string | null }} Order
 */

/** @param {any} b @returns {OrderBooking} */
function readBooking(b) {
  // The boat's own clock: "2027-01-23T09:00:00-05:00".
  const local = /** @type {string | null} */ (b.departure?.starts_at_local ?? null)
  return {
    reference: b.reference,
    status: b.status,
    // The tour and the yacht come as their names; either is null once it's gone from the catalog.
    title: b.experience || 'Your trip',
    yacht: b.yacht || null,
    date: local?.slice(0, 10) ?? null,
    time: local?.slice(11, 16) ?? null,
    guests: b.guests ?? null,
    currency: b.money?.currency ?? 'usd',
    total: b.money?.total_cents ?? null,
  }
}

/**
 * What's still to happen, as the guest reads it. The API lists every step of
 * every booking; here the team's confirmation is one line for the order, so is
 * the payment, and each trip's documents are together.
 *
 * @param {any[]} pending
 * @returns {OrderStep[]}
 */
function readSteps(pending) {
  /** @type {OrderStep[]} */
  const steps = []
  if (pending.some((p) => p.type === 'operator_confirmation')) steps.push({ kind: 'confirmation', booking: null, available: false, amount: null, documents: [] })
  for (const p of pending.filter((x) => x.type === 'sign_document')) {
    const doc = { name: p.name || 'agreement', signUrl: p.sign_url ? signPage(p.sign_url) : null }
    const trip = steps.find((s) => s.kind === 'documents' && s.booking === p.booking)
    if (trip) trip.documents.push(doc)
    else steps.push({ kind: 'documents', booking: p.booking ?? null, available: false, amount: null, documents: [doc] })
  }
  const owed = pending.filter((p) => p.type === 'payment')
  if (owed.length) steps.push({ kind: 'payment', booking: null, available: owed.every((p) => p.available === true), amount: owed.reduce((n, p) => n + (p.amount_cents ?? 0), 0), documents: [] })
  return steps
}

/**
 * The order in an answer from placing it, reading it back by the cart, or the
 * guest's order page. Only the first answer to placing it carries its token.
 *
 * @param {any} data
 * @returns {Order}
 */
export function readOrder(data) {
  const o = data?.order ?? {}
  return {
    reference: o.reference ?? null,
    status: o.status ?? 'received',
    currency: o.currency ?? 'usd',
    total: o.total_cents ?? null,
    deposit: o.deposit_due_cents ?? null,
    paid: o.paid_cents ?? 0,
    bookings: (data?.bookings ?? []).map(readBooking),
    pending: readSteps(data?.pending ?? []),
    token: data?.access_token ?? null,
  }
}

/**
 * The address that opens an order from anywhere: what a guest keeps. Always
 * the page on its own, even when the widget is in a frame on someone's site.
 *
 * @param {string} key The widget's public key.
 * @param {string} token
 */
export const orderLink = (key, token) => `${location.origin}/book/${encodeURIComponent(key)}/order?token=${encodeURIComponent(token)}`

/**
 * @typedef {{ id: string, title: string, body: string | null, first: boolean }} Agreement `first`: the trip isn't confirmed until it's signed.
 */

/**
 * The agreements the checkout asks the guest to accept — listed once for the
 * cart. The wording comes on each trip, filled in for it, so one that covers
 * several trips shows each trip's.
 *
 * @param {any} checkout
 * @returns {Agreement[]}
 */
export function readAgreements(checkout) {
  const perTrip = (checkout?.items ?? []).flatMap((/** @type {any} */ item) => item.agreements ?? [])
  return (checkout?.agreements ?? []).map((/** @type {any} */ a) => {
    const texts = [...new Set(perTrip.filter((/** @type {any} */ x) => x.template_id === a.template_id).map((/** @type {any} */ x) => x.text))].filter(Boolean)
    return { id: a.template_id, title: a.name, body: texts.join('\n\n———\n\n') || null, first: Boolean(a.required_before_confirmation) }
  })
}
