import { del, get, newIdempotencyKey, post, put } from './http'

/**
 * The public booking-widget API (Booking Engine Phases 1–3) — what a guest's
 * browser calls, on the operator's website, with no login: the widget's
 * public key in the path is the only credential, and it names the company,
 * so no `X-Company-Id` is sent (`tenant: false`). The cart adds a second
 * one, its token, in `X-Cart-Token`.
 *
 *   Phase 1  the widget, regions, experience categories, offerings, an offering's page
 *   Phase 2  calendar, departures, booking options, a live quote, whether a quote still stands
 *   Phase 3  the cart: start, read, add, replace, re-price, remove, the guest's details, checkout
 *   Step 2   the order: place it (every trip booked on hold, all or none), read it
 *            back by the cart, the guest's own order page (`X-Order-Token`), a
 *            new link by email, and the widget's view counter
 *
 * Every function resolves to the client's usual `{ ok, data }` /
 * `{ ok: false, error, code, problem }` (api/http.js); `problem` carries the
 * API's extras — `field` on a 400, `reason`/`spots_left` on
 * DEPARTURE_UNAVAILABLE, `problems` on QUOTE_NOT_VALID, `item_id` on
 * ALREADY_IN_CART. Placing an order books the trips on hold and takes no
 * payment: online payment isn't built in the API yet.
 *
 * The sample workspace answers the same calls from the store
 * (surfaces/widget/journey/sampleApi.js), in the same shapes.
 *
 * @typedef {import('./http').HttpResult} HttpResult
 * @typedef {{ departure_id: string, adults: number, children?: number, add_ons?: { add_on_id: string, quantity: number }[], pickup_location_id?: string, discount_code?: string, gratuity_percent?: number }} QuoteRequest
 * @typedef {{ full_name: string, email: string, phone: string, marketing_consent: boolean, answers: Record<string, string | number | boolean | null> }} CustomerDetails
 * @typedef {ReturnType<typeof httpWidgetApi>} WidgetApi
 */

/**
 * A document's signing page, `/v2/sign/{token}`, on this site. The API writes
 * the link on a host of its own, which in production is still
 * `http://localhost:8000` (December 2026), so only the link's token is used:
 * this origin passes `/v2` through to the API everywhere the console runs.
 *
 * @param {string} link The API's `sign_url`, or the token alone.
 */
export const signPage = (link) => `${location.origin}/v2/sign/${link.split('/').pop()}`

/** @param {string} key */
export function httpWidgetApi(key) {
  const base = `/v2/public/widgets/${encodeURIComponent(key)}`
  const open = { tenant: false }
  /** @param {string} token */
  const cart = (token) => ({ tenant: false, headers: { 'X-Cart-Token': token } })
  /** A retried change is answered, not repeated. @param {string} token */
  const once = (token) => ({ ...cart(token), idempotencyKey: newIdempotencyKey() })

  return {
    key,
    /** @returns {Promise<HttpResult>} */
    config: () => get(base, open),
    regions: () => get(`${base}/regions`, open),
    /** @param {string} regionId */
    categories: (regionId) => get(`${base}/regions/${encodeURIComponent(regionId)}/categories`, open),
    /** @param {{ regionId?: string | null, category?: string | null, limit?: number, offset?: number }} q */
    offerings: ({ regionId, category, limit = 24, offset = 0 }) => get(`${base}/offerings`, { ...open, query: { region_id: regionId, category, limit, offset } }),
    /** @param {string} id */
    offering: (id) => get(`${base}/offerings/${encodeURIComponent(id)}`, open),

    /** @param {string} id @param {{ startDate?: string, endDate?: string, partySize?: number }} q */
    calendar: (id, { startDate, endDate, partySize }) => get(`${base}/offerings/${encodeURIComponent(id)}/calendar`, { ...open, query: { start_date: startDate, end_date: endDate, party_size: partySize } }),
    /** @param {string} id @param {{ date: string, partySize?: number }} q */
    departures: (id, { date, partySize }) => get(`${base}/offerings/${encodeURIComponent(id)}/departures`, { ...open, query: { date, party_size: partySize } }),
    /** @param {string} id @param {{ departureId?: string | null, partySize?: number }} q */
    bookingOptions: (id, { departureId, partySize }) => get(`${base}/offerings/${encodeURIComponent(id)}/booking-options`, { ...open, query: { departure_id: departureId, party_size: partySize } }),
    /** @param {QuoteRequest} body */
    quote: (body) => post(`${base}/quote`, body, open),
    /** @param {string} quoteId */
    getQuote: (quoteId) => get(`${base}/quotes/${encodeURIComponent(quoteId)}`, open),

    /** Start a cart, with its first quote. The token comes back once, in the body. @param {string | null} quoteId */
    createCart: (quoteId) => post(`${base}/cart`, quoteId ? { quote_id: quoteId } : {}, open),
    /** @param {string} token */
    getCart: (token) => get(`${base}/cart`, cart(token)),
    /** @param {string} token @param {string} quoteId */
    addItem: (token, quoteId) => post(`${base}/cart/items`, { quote_id: quoteId }, once(token)),
    /** @param {string} token @param {string} itemId @param {string} quoteId */
    replaceItem: (token, itemId, quoteId) => put(`${base}/cart/items/${encodeURIComponent(itemId)}`, { quote_id: quoteId }, once(token)),
    /** @param {string} token @param {string} itemId */
    refreshItem: (token, itemId) => post(`${base}/cart/items/${encodeURIComponent(itemId)}/refresh`, undefined, once(token)),
    /** @param {string} token @param {string} itemId */
    removeItem: (token, itemId) => del(`${base}/cart/items/${encodeURIComponent(itemId)}`, cart(token)),
    /** @param {string} token @param {CustomerDetails} details */
    setCustomer: (token, details) => put(`${base}/cart/customer`, details, cart(token)),
    /** @param {string} token */
    checkout: (token) => get(`${base}/cart/checkout`, cart(token)),

    /**
     * Book every trip in the cart, on hold, in one go — or none of them. The
     * agreements are the ones the guest ticked; the rest are signed later by
     * link. `idempotencyKey` is one per press of the button, kept for its
     * retries: a repeat answers with the first order (`Idempotent-Replay`),
     * without its access token.
     *
     * @param {string} token @param {string[]} agreements @param {string} idempotencyKey
     */
    placeOrder: (token, agreements, idempotencyKey) => post(`${base}/cart/order`, { agreements }, { ...cart(token), idempotencyKey }),
    /** The order this cart became. @param {string} token */
    cartOrder: (token) => get(`${base}/cart/order`, cart(token)),
    /** The guest's order page, by the order's own token. @param {string} orderToken */
    myOrder: (orderToken) => get(`${base}/orders/me`, { tenant: false, headers: { 'X-Order-Token': orderToken } }),
    /** A new order link by email. Answers the same whether or not the details match. @param {{ reference: string, email: string }} body */
    accessLink: (body) => post(`${base}/orders/access-link`, body, open),
    /** Count a visit for the widget's statistics: the page opened, or the guest's first pick. @param {'view' | 'journey_started'} type */
    event: (type) => post(`${base}/events`, { type }, open),
  }
}
