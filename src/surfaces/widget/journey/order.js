/**
 * A widget order as the guest's screens read it (the backend's checkout
 * Step 2): a cart turned into bookings, every one on hold, nothing charged.
 *
 * The backend's handoff names the order's parts but gives its JSON only in
 * outline, so these readers take the names it might use — `reference` or
 * `order_reference`, the token as `access_token` or `order_token`, the order
 * on its own or under `order` — and fall back to adding the bookings up.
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

/** @param {unknown} v @returns {any[]} */
const list = (v) => (Array.isArray(v) ? v : [])
/** @param {unknown} v @returns {number | null} */
const cents = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null)
/** @param {...unknown} vs */
const first = (...vs) => vs.find((v) => v !== undefined && v !== null && v !== '')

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
  held: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  in_progress: 'Under way',
  completed: 'Completed',
  cancelled: 'Cancelled',
})

/**
 * @typedef {{ name: string, status: string, signUrl: string | null }} OrderDocument
 * @typedef {{ reference: string, status: string, title: string, subtitle: string | null, date: string | null, time: string | null, durationLabel: string | null, guests: number | null, currency: string, total: number | null, deposit: number | null, paid: number | null, documents: OrderDocument[] }} OrderBooking
 * @typedef {{ kind: 'confirmation' | 'documents' | 'payment' | 'other', message: string | null, booking: string | null, available: boolean | null, amount: number | null, documents: OrderDocument[], signUrl: string | null }} OrderStep
 * @typedef {{ reference: string | null, status: string, placedAt: string | null, currency: string, total: number | null, deposit: number | null, paid: number, bookings: OrderBooking[], pending: OrderStep[], token: string | null, email: string | null }} Order
 */

/** @param {any} d @returns {OrderDocument} */
function readDocument(d) {
  return {
    name: String(first(d?.name, d?.title, d?.template_name, d?.template_code, 'Agreement')),
    status: String(first(d?.status, 'pending')),
    signUrl: /** @type {string | null} */ (first(d?.sign_url, d?.signing_url, d?.url) ?? null),
  }
}

/** @param {any} b @param {string} currency @returns {OrderBooking} */
function readBooking(b, currency) {
  const dep = b?.departure ?? {}
  const off = b?.offering ?? {}
  const money = b?.money ?? b?.totals ?? {}
  // The boat's own clock: `starts_at_local` is "2027-01-23T09:00:00-05:00".
  const local = /** @type {string | undefined} */ (first(dep.starts_at_local, b?.starts_at_local))
  return {
    reference: String(first(b?.reference, b?.booking_reference, b?.id, '')),
    status: String(first(b?.status, 'hold')),
    title: String(first(off.title, b?.title, b?.item, b?.offering_title, 'Your trip')),
    subtitle: /** @type {string | null} */ (first(off.subtitle, off.yacht?.name, b?.yacht_name) ?? null),
    date: /** @type {string | null} */ (first(dep.date, local?.slice(0, 10)) ?? null),
    time: /** @type {string | null} */ (first(dep.time, local?.slice(11, 16)) ?? null),
    durationLabel: /** @type {string | null} */ (first(dep.duration_label, b?.duration_label) ?? null),
    guests: cents(first(b?.guests?.party_size, b?.party_size, b?.guests)),
    currency: String(first(b?.currency, money.currency, currency)),
    total: cents(first(b?.total_cents, money.total_cents)),
    deposit: cents(first(b?.deposit_due_cents, money.deposit_due_cents, b?.deposit_cents)),
    paid: cents(first(b?.paid_cents, money.paid_cents)),
    documents: list(first(b?.documents, b?.agreements)).map(readDocument),
  }
}

/** @param {any} p @returns {OrderStep} */
function readStep(p) {
  const kind = String(first(p?.kind, p?.type, p?.code, p?.step, '')).toLowerCase()
  return {
    kind: /pay/.test(kind) ? 'payment' : /doc|sign|agree|waiver/.test(kind) ? 'documents' : /confirm|operator|review/.test(kind) ? 'confirmation' : 'other',
    message: /** @type {string | null} */ (first(p?.message, p?.detail, p?.description) ?? null),
    booking: /** @type {string | null} */ (first(p?.booking_reference, p?.reference, p?.booking) ?? null),
    available: typeof p?.available === 'boolean' ? p.available : null,
    amount: cents(first(p?.amount_cents, p?.amount_due_cents, p?.due_cents)),
    documents: list(p?.documents).map(readDocument),
    signUrl: /** @type {string | null} */ (first(p?.sign_url, p?.url) ?? null),
  }
}

/**
 * The order in an answer from placing it, reading it back by the cart, or the
 * guest's order page.
 *
 * @param {any} data
 * @returns {Order}
 */
export function readOrder(data) {
  const o = data?.order ?? data ?? {}
  const totals = o.totals ?? o.money ?? {}
  const currency = String(first(o.currency, totals.currency, data?.currency, 'usd'))
  const bookings = list(first(o.bookings, data?.bookings, list(o.items).map((i) => i?.booking).filter(Boolean))).map((b) => readBooking(b, currency))
  const add = (/** @type {'total' | 'deposit' | 'paid'} */ k) => (bookings.length && bookings.every((b) => b[k] !== null) ? bookings.reduce((n, b) => n + /** @type {number} */ (b[k]), 0) : null)
  return {
    reference: /** @type {string | null} */ (first(o.reference, o.order_reference, data?.order_reference, data?.reference) ?? null),
    status: String(first(o.status, data?.status, 'received')),
    placedAt: /** @type {string | null} */ (first(o.placed_at, o.created_at) ?? null),
    currency,
    total: cents(first(totals.total_cents, o.total_cents)) ?? add('total'),
    deposit: cents(first(totals.deposit_due_cents, o.deposit_due_cents, totals.deposit_cents)) ?? add('deposit'),
    paid: cents(first(totals.paid_cents, o.paid_cents)) ?? add('paid') ?? 0,
    bookings,
    pending: list(first(o.pending, data?.pending)).map(readStep),
    token: /** @type {string | null} */ (first(data?.access_token, data?.order_token, data?.token, o.access_token, o.order_token, data?.access?.token) ?? null),
    email: /** @type {string | null} */ (first(o.customer?.email, o.email, data?.customer?.email) ?? null),
  }
}

/**
 * @typedef {{ id: string, title: string, body: string | null, items: string[] }} Agreement
 */

/**
 * The agreements the checkout asks the guest to accept — listed once, with
 * the trips each covers. They come either as a list of their own or on each
 * trip (as ids, or whole).
 *
 * @param {any} checkout
 * @returns {Agreement[]}
 */
export function readAgreements(checkout) {
  /** @type {Map<string, Agreement>} */
  const found = new Map()
  /** @param {any} a @param {string | null} itemId */
  const keep = (a, itemId) => {
    const id = String(typeof a === 'string' ? a : first(a?.id, a?.template_id, a?.agreement_id, ''))
    if (!id) return
    const had = found.get(id)
    const title = typeof a === 'string' ? null : /** @type {string | undefined} */ (first(a?.title, a?.name, a?.template_name))
    const body = typeof a === 'string' ? null : /** @type {string | undefined} */ (first(a?.body, a?.rendered_body, a?.text, a?.presented_body))
    found.set(id, {
      id,
      title: title ?? had?.title ?? 'Agreement',
      body: body ?? had?.body ?? null,
      items: itemId && !had?.items.includes(itemId) ? [...(had?.items ?? []), itemId] : (had?.items ?? []),
    })
  }
  for (const a of list(checkout?.agreements)) keep(a, null)
  for (const item of list(checkout?.items)) for (const a of list(item?.agreements)) keep(a, item?.item_id ?? null)
  return [...found.values()]
}
