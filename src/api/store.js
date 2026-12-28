import { createSeed } from '../mocks/workspace'
import { API_VERSION, deriveEvents, subscribes } from '../domain/events'
import { localDate } from '../domain/time'
import { CONNECTED, LIVE_MODULES } from './source'

/**
 * The workspace store.
 *
 * Stands in for the server until the API lands: it holds the tenant's records,
 * applies mutations, and notifies subscribers. State is never mutated in place —
 * every change produces a new top-level object, so React can compare snapshots
 * by reference (`useSyncExternalStore`) and memoised selectors stay correct.
 *
 * Screens never call `commit` directly. They call the actions in the sibling
 * modules (`api/bookings.js`, …), which are shaped like the endpoints that will
 * replace them.
 *
 * @typedef {ReturnType<typeof createSeed>} WorkspaceState
 */

/**
 * What a tenant creates, as opposed to the settings, staff and sign-in the
 * console runs on. Connected to the API (api/source.js), the console starts
 * with none of the sample workspace's: the modules that have moved load the
 * tenant's own (`sync` says how far that has got), and the rest stay empty
 * until they move.
 */
const TENANT_RECORDS = /** @type {const} */ ([
  'seasons', 'rateCards', 'feeRules', 'taxRules', 'discounts', 'credits',
  'cancellationPolicies', 'depositPolicies', 'weatherPolicies',
  'regions', 'marinas', 'pickups', 'fleets', 'yachtCategories', 'amenityVocabulary', 'yachts',
  'experiences', 'offerings', 'bookingFlows', 'widgets', 'regionPhotos', 'addons', 'customers', 'enquiries', 'crew', 'crewUnavailability', 'resources',
  'maintenance', 'blackouts', 'serviceLog', 'bookings', 'scheduleTemplates', 'slots', 'holds', 'generationRuns',
  'documentTemplates', 'documentLinks', 'apiKeys', 'invoices', 'settingsAudit', 'emailOverrides',
  'webhooks', 'events', 'webhookDeliveries', 'mailbox',
  'sweeps', 'disputes', 'orphanedPayments', 'payouts', 'payoutNotes', 'reconciliationRuns',
])

/** @param {WorkspaceState} seed @returns {WorkspaceState} */
function connectedSeed(seed) {
  const now = new Date().toISOString()
  return {
    ...seed,
    ...Object.fromEntries(TENANT_RECORDS.map((key) => [key, []])),
    // Real records are dated by the real clock, not the sample's pinned "today".
    workspace: { ...seed.workspace, now, today: localDate(now, seed.workspace.timezone) },
    sync: Object.fromEntries(Object.keys(LIVE_MODULES).map((m) => [m, { status: 'idle', error: null }])),
  }
}

/** @type {WorkspaceState} */
let state = CONNECTED ? connectedSeed(createSeed()) : createSeed()

const loadedAt = Date.now()

/**
 * The workspace clock. The sample workspace is pinned to its own "today", so
 * new audit entries run forward from that moment by real elapsed time — they
 * sort after the seeded history instead of landing on this machine's date.
 */
export function clockNow() {
  return new Date(new Date(state.workspace.now).getTime() + (Date.now() - loadedAt)).toISOString()
}

let sequence = 0

/** A unique id for a new sub-record (payment, audit entry, …). */
export function newId(prefix) {
  sequence += 1
  return `${prefix}-${Date.now().toString(36)}${sequence}`
}

/** @type {Set<() => void>} */
const listeners = new Set()

export function getState() {
  return state
}

/** @param {() => void} listener */
export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Replace the state with the result of `recipe`.
 *
 * @param {(current: WorkspaceState) => WorkspaceState} recipe
 */
export function commit(recipe) {
  const prev = state
  state = withOutbox(prev, recipe(prev))
  for (const listener of listeners) listener()
}

/**
 * The transactional outbox (SDD §10.5): whatever a commit changed is written
 * as events in the same commit, with a pending delivery for every active
 * webhook subscribed to each. The dispatcher sends them; nothing else has to
 * remember to.
 *
 * @param {WorkspaceState} prev
 * @param {WorkspaceState} next
 */
function withOutbox(prev, next) {
  if (prev === next || !next.events || !next.webhooks) return next
  const found = deriveEvents(prev, next)
  if (!found.length) return next
  const now = clockNow()
  const events = found.map((e) => ({ id: newId('ev'), type: e.type, subject: e.subject, occurredAt: now, apiVersion: API_VERSION, data: e.data }))
  const deliveries = events.flatMap((e) =>
    next.webhooks
      .filter((w) => subscribes(w, e.type))
      .map((w) => ({ id: newId('dl'), webhookId: w.id, eventId: e.id, status: 'pending', attempts: [], nextAttemptAt: now, createdAt: now, replayOf: null })),
  )
  return { ...next, events: [...next.events, ...events], webhookDeliveries: [...next.webhookDeliveries, ...deliveries] }
}

/**
 * Replace one booking, leaving every other record untouched.
 *
 * @param {string} id
 * @param {(booking: WorkspaceState['bookings'][number]) => WorkspaceState['bookings'][number]} update
 */
export function updateBooking(id, update) {
  commit((s) => ({
    ...s,
    bookings: s.bookings.map((b) => (b.id === id ? update(b) : b)),
  }))
}
