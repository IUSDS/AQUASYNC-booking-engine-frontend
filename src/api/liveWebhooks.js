import { fail } from './audit'
import { del, get, post } from './http'
import { apiInstant } from '../domain/time'

/**
 * Webhooks in the Booking Engine API: the addresses it tells when something
 * happens, and what it sent them.
 *
 * These endpoints take an API key rather than the console's admin key. The
 * key is added on the way (`WEBHOOK_API_KEY`: server/proxy.js, vite.config.js)
 * and never reaches the browser; without one the API answers 401, and
 * `needsKey` says that's why.
 */

const HOOKS = '/v2/webhooks'

/** What the API can tell a webhook about. `sent: false` ones can be chosen, but nothing sends them yet. */
export const WEBHOOK_EVENTS = {
  BOOKING_CREATED: { group: 'Bookings', when: 'A booking is made, by staff or from a widget.' },
  BOOKING_CONFIRMED: { group: 'Bookings', when: 'A booking on hold is confirmed.' },
  BOOKING_UPDATED: { group: 'Bookings', when: 'A booking’s details or price change.' },
  BOOKING_CANCELLED: { group: 'Bookings', when: 'A booking is cancelled.' },
  BOOKING_REBOOKED: { group: 'Bookings', when: 'A booking moves to another trip, or its party changes.' },
  BOOKING_COMPLETED: { group: 'Bookings', when: 'A trip is marked completed.' },
  ORDER_PLACED: { group: 'Bookings', when: 'A guest places an order in a booking widget.' },
  ORDER_ACCESS_REQUESTED: { group: 'Bookings', when: 'A guest asks for the link to their order again.' },
  PAYMENT_CAPTURED: { group: 'Money', when: 'A payment is recorded.' },
  REFUND_ISSUED: { group: 'Money', when: 'A refund is recorded.' },
  CREW_ASSIGNED: { group: 'Crew', when: 'Someone is put on a trip.' },
  CREW_DECLINED: { group: 'Crew', when: 'Someone turns a trip down.' },
  DOCUMENT_SIGNED: { group: 'Documents', when: 'A document on a booking is signed.' },
  AVAILABILITY_CANCELLED: { group: 'Schedule', when: 'A departure is cancelled on the calendar.' },
  MAINTENANCE_SCHEDULED: { group: 'Schedule', when: 'A yacht is booked out for maintenance.' },
  BOOKING_CHECKED_IN: { group: 'Bookings', when: 'A party is checked in.', sent: false },
  BOOKING_NO_SHOW: { group: 'Bookings', when: 'A party doesn’t arrive.', sent: false },
  PAYMENT_FAILED: { group: 'Money', when: 'A charge is declined.', sent: false },
  BALANCE_DUE_SOON: { group: 'Money', when: 'A balance is about to fall due.', sent: false },
}

export const DELIVERY_STATES = /** @type {const} */ ({
  pending: 'Pending',
  delivering: 'Sending',
  delivered: 'Delivered',
  failed: 'Retrying',
  dead: 'Failed',
})

export const DELIVERY_PAGE = 50

/** @param {any} w */
const hookFromApi = (w) => ({
  id: /** @type {string} */ (w.id),
  url: /** @type {string} */ (w.url),
  description: w.description ?? '',
  events: /** @type {string[]} */ (w.events ?? []),
  active: w.status === 'active',
  createdAt: /** @type {string} */ (apiInstant(w.created_at) ?? ''),
})

/** @typedef {ReturnType<typeof hookFromApi>} Webhook */

/** @param {any} d */
const deliveryFromApi = (d) => ({
  id: /** @type {string} */ (d.id),
  event: /** @type {string} */ (d.event),
  about: { type: d.aggregate?.type ?? '', id: d.aggregate?.id ?? '' },
  state: /** @type {keyof typeof DELIVERY_STATES} */ (d.state),
  attempts: Number(d.attempts ?? 0),
  error: d.last_error ?? '',
  nextAt: apiInstant(d.next_retry_at) ?? null,
  deliveredAt: apiInstant(d.delivered_at) ?? null,
  at: /** @type {string} */ (apiInstant(d.created_at) ?? ''),
})

/** @typedef {ReturnType<typeof deliveryFromApi>} Delivery */

/** Whether a refusal means the console has no key for webhooks, or one that can't do this. @param {import('./http').HttpFailure | null} r */
export const needsKey = (r) => r?.code === 'API_KEY_INVALID' || r?.code === 'API_KEY_SCOPE'

/** @param {import('./http').HttpFailure} r */
function problemOf(r) {
  if (r.code === 'API_KEY_SCOPE') return 'The console’s webhook key can only read. Give it one that can change webhooks.'
  if (r.code === 'API_KEY_INVALID') return 'The console has no working webhook key.'
  return r.error
}

/** @param {unknown} _query @param {{ signal?: AbortSignal }} [options] */
export async function readWebhooks(_query, { signal } = {}) {
  const r = await get(HOOKS, { signal })
  return r.ok ? { ...r, data: (r.data?.webhooks ?? []).map(hookFromApi) } : r
}

/**
 * @param {{ url: string, description: string, events: string[] }} input
 * @returns {Promise<{ ok: true, secret: string } | { ok: false, error: string }>}
 */
export async function addWebhook({ url, description, events }) {
  if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(url.trim())) return fail('Enter an address that starts with https://.')
  if (!events.length) return fail('Choose at least one event.')
  if (description.trim().length > 200) return fail('Keep the description under 200 characters.')
  const r = await post(HOOKS, { url: url.trim(), events, ...(description.trim() ? { description: description.trim() } : {}) })
  return r.ok ? { ok: true, secret: r.data.signing_secret } : fail(problemOf(r))
}

/** @param {string} id @returns {Promise<import('./audit').Result>} */
export async function removeWebhook(id) {
  const r = await del(`${HOOKS}/${id}`)
  return r.ok ? { ok: true } : fail(problemOf(r))
}

/**
 * @param {{ webhookId: string, state: string, event: string, offset: number }} query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function readDeliveries({ webhookId, state, event, offset }, { signal } = {}) {
  const r = await get(`${HOOKS}/${webhookId}/deliveries`, { query: { state, event, limit: DELIVERY_PAGE, offset }, signal })
  if (!r.ok) return r
  const rows = /** @type {Delivery[]} */ ((r.data?.deliveries ?? []).map(deliveryFromApi))
  return { ...r, data: { rows, more: rows.length === DELIVERY_PAGE } }
}

/** Put a delivery back in the queue. @param {string} webhookId @param {string} deliveryId @returns {Promise<import('./audit').Result>} */
export async function sendAgain(webhookId, deliveryId) {
  const r = await post(`${HOOKS}/${webhookId}/deliveries/${deliveryId}/replay`, {})
  return r.ok ? { ok: true } : fail(problemOf(r))
}
