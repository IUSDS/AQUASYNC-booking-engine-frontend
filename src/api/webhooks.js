import { clockNow, commit, getState, newId } from './store'
import { actorName, entry, fail } from './audit'
import { attemptDelivery } from './dispatch'
import { API_VERSION, EVENT_TYPES, urlProblem } from '../domain/events'

/**
 * Webhook subscription self-service (PRD §11.3 Screen 32, SDD §8.5): the
 * owner registers endpoints, chooses their events, and gets a signing secret
 * shown exactly once. Deliveries can be retried or replayed from the log.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['webhooks'][number]} Webhook
 * @typedef {import('./audit').Result} Result
 */

/** @param {State} s */
const ownerOnly = (s) => (s.session.role === 'Owner admin' ? null : fail('Only the owner can manage integrations.'))

/** A fresh signing secret: shown once, never stored in full. */
function makeSecret() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = new Uint8Array(32)
  globalThis.crypto.getRandomValues(bytes)
  return `whsec_${[...bytes].map((b) => alphabet[b % alphabet.length]).join('')}`
}

/** @param {string} secret */
const hintOf = (secret) => `whsec_…${secret.slice(-4)}`

/**
 * @param {string[]} events
 * @returns {string | null}
 */
function eventsProblem(events) {
  if (!events.length) return 'Choose at least one event, or “every event”.'
  if (events.some((e) => e !== '*' && !(e in EVENT_TYPES))) return 'Choose events from the catalog.'
  return null
}

/**
 * @param {string} id
 * @param {(w: Webhook, s: State) => Webhook} update
 */
function patchWebhook(id, update) {
  commit((s) => ({ ...s, webhooks: s.webhooks.map((w) => (w.id === id ? update(w, s) : w)) }))
}

/**
 * Register an endpoint. The address must be HTTPS to a public host; the
 * signing secret comes back once, here, and never again.
 *
 * @param {{ url: string, description: string, events: string[] }} input
 * @returns {Result & { secret?: string }}
 */
export function createWebhook({ url, description, events }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const problem = urlProblem(url) ?? eventsProblem(events)
  if (problem) return fail(problem)
  const address = new URL(url.trim()).toString()
  if (s.webhooks.some((w) => w.url === address)) return fail('That address already has a subscription. Edit it instead.')
  if (description.trim().length < 3) return fail('Say what it’s for, so whoever sees it next knows.')
  const secret = makeSecret()
  const at = clockNow()
  const id = newId('wh')
  commit((st) => ({
    ...st,
    webhooks: [
      ...st.webhooks,
      {
        id,
        url: address,
        description: description.trim(),
        events: events.includes('*') ? ['*'] : events,
        status: 'active',
        secretHint: hintOf(secret),
        secretVersion: 1,
        secretRotatedAt: at,
        previousSecretUntil: null,
        pausedAt: null,
        pausedReason: null,
        createdAt: at,
        createdBy: actorName(st),
        updatedAt: at,
        audit: [entry(st, `Subscription created · ${events.includes('*') ? 'every event' : `${events.length} event${events.length === 1 ? '' : 's'}`}`)],
      },
    ],
  }))
  return { ok: true, id, secret }
}

/**
 * Change an endpoint's address, description or events. Deliveries already
 * waiting go to the new address on their next attempt.
 *
 * @param {string} id
 * @param {{ url: string, description: string, events: string[] }} input
 * @returns {Result}
 */
export function editWebhook(id, { url, description, events }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const w = s.webhooks.find((x) => x.id === id)
  if (!w) return fail('This subscription no longer exists.')
  const problem = urlProblem(url) ?? eventsProblem(events)
  if (problem) return fail(problem)
  const address = new URL(url.trim()).toString()
  if (s.webhooks.some((x) => x.id !== id && x.url === address)) return fail('Another subscription already uses that address.')
  if (description.trim().length < 3) return fail('Say what it’s for.')
  const next = events.includes('*') ? ['*'] : events
  const changed = [w.url !== address && 'address', w.description !== description.trim() && 'description', JSON.stringify(w.events) !== JSON.stringify(next) && 'events'].filter(Boolean)
  if (!changed.length) return fail('Nothing has changed.')
  patchWebhook(id, (x, st) => ({ ...x, url: address, description: description.trim(), events: next, updatedAt: clockNow(), audit: [...x.audit, entry(st, `Changed · ${changed.join(', ')}`)] }))
  return { ok: true }
}


/**
 * Pause an endpoint (events aren't queued for it meanwhile) or turn it back on.
 *
 * @param {string} id
 * @param {{ status: 'active' | 'paused', reason: string }} input
 * @returns {Result}
 */
export function setWebhookStatus(id, { status, reason }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const w = s.webhooks.find((x) => x.id === id)
  if (!w) return fail('This subscription no longer exists.')
  if (w.status === status) return fail(`It’s already ${status === 'active' ? 'on' : 'paused'}.`)
  if (status === 'paused' && reason.trim().length < 3) return fail('Say why it’s paused — it shows on the subscription.')
  const at = clockNow()
  patchWebhook(id, (x, st) => ({
    ...x,
    status,
    pausedAt: status === 'paused' ? at : null,
    pausedReason: status === 'paused' ? reason.trim() : null,
    updatedAt: at,
    audit: [...x.audit, entry(st, status === 'paused' ? 'Paused' : 'Turned back on', status === 'paused' ? reason.trim() : undefined)],
  }))
  return { ok: true }
}

/**
 * Issue a new signing secret. The old one keeps working for 24 hours —
 * deliveries carry both signatures meanwhile — so the receiving end can
 * switch without dropping anything.
 *
 * @param {string} id
 * @returns {Result & { secret?: string }}
 */
export function rotateSecret(id) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const w = s.webhooks.find((x) => x.id === id)
  if (!w) return fail('This subscription no longer exists.')
  const secret = makeSecret()
  const at = clockNow()
  patchWebhook(id, (x, st) => ({
    ...x,
    secretHint: hintOf(secret),
    secretVersion: x.secretVersion + 1,
    secretRotatedAt: at,
    previousSecretUntil: new Date(Date.parse(at) + 86400000).toISOString(),
    updatedAt: at,
    audit: [...x.audit, entry(st, `Signing secret rotated · the old one works for 24 hours`)],
  }))
  return { ok: true, secret }
}

/**
 * Delete a subscription. Its delivery history stays in the log.
 *
 * @param {string} id
 * @param {{ confirm: string }} input
 * @returns {Result}
 */
export function deleteWebhook(id, { confirm }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const w = s.webhooks.find((x) => x.id === id)
  if (!w) return fail('This subscription no longer exists.')
  if (confirm.trim().toLowerCase() !== 'delete') return fail('Type DELETE to confirm.')
  commit((st) => ({
    ...st,
    webhooks: st.webhooks.filter((x) => x.id !== id),
    // Anything still waiting for it will never be sent.
    webhookDeliveries: st.webhookDeliveries.map((d) => (d.webhookId === id && (d.status === 'pending' || d.status === 'retrying') ? { ...d, status: 'dead', nextAttemptAt: null } : d)),
  }))
  return { ok: true }
}

/**
 * Send a test event to one endpoint now and report what it answered.
 *
 * @param {string} id
 * @returns {Result & { code?: number, delivered?: boolean }}
 */
export function sendTestEvent(id) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const w = s.webhooks.find((x) => x.id === id)
  if (!w) return fail('This subscription no longer exists.')
  const at = clockNow()
  const event = { id: newId('ev'), type: 'TEST_EVENT', subject: w.id, occurredAt: at, apiVersion: API_VERSION, data: { message: 'A test from AquaSync. Respond 2xx to acknowledge.' } }
  const delivery = { id: newId('dl'), webhookId: w.id, eventId: event.id, status: 'pending', attempts: [], nextAttemptAt: at, createdAt: at, replayOf: null, test: true }
  const sent = attemptDelivery({ ...s, events: [...s.events, event] }, delivery, at)
  // A test is tried once: it isn't retried and never dead-letters.
  const record = { ...sent, status: sent.status === 'succeeded' ? 'succeeded' : 'failed', nextAttemptAt: null }
  commit((st) => ({ ...st, events: [...st.events, event], webhookDeliveries: [...st.webhookDeliveries, record] }))
  const code = record.attempts[0]?.code ?? 0
  return { ok: true, code, delivered: record.status === 'succeeded' }
}

/**
 * Try a retrying delivery now instead of waiting for its next attempt.
 *
 * @param {string} deliveryId
 * @returns {Result & { delivered?: boolean, code?: number }}
 */
export function retryNow(deliveryId) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const d = s.webhookDeliveries.find((x) => x.id === deliveryId)
  if (!d) return fail('This delivery no longer exists.')
  if (d.status !== 'retrying' && d.status !== 'pending') return fail('Only a delivery still being retried can be tried now. Replay it instead.')
  const sent = attemptDelivery(s, d, clockNow())
  commit((st) => ({ ...st, webhookDeliveries: st.webhookDeliveries.map((x) => (x.id === deliveryId ? sent : x)) }))
  return { ok: true, delivered: sent.status === 'succeeded', code: sent.attempts.at(-1)?.code ?? 0 }
}

/**
 * Replay deliveries — the same event, sent again now as a new delivery to
 * the subscription's current address (SDD "one-click replay"). The originals
 * stay in the log as they were.
 *
 * @param {string[]} deliveryIds
 * @returns {Result & { delivered?: number, failed?: number }}
 */
export function replayDeliveries(deliveryIds) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const originals = deliveryIds.map((id) => s.webhookDeliveries.find((d) => d.id === id)).filter((d) => d !== undefined)
  if (!originals.length) return fail('Nothing to replay.')
  if (originals.some((d) => !s.webhooks.some((w) => w.id === d.webhookId))) return fail('That subscription was deleted, so there’s nowhere to send it.')
  const at = clockNow()
  const replays = originals.map((d) => attemptDelivery(s, { id: newId('dl'), webhookId: d.webhookId, eventId: d.eventId, status: 'pending', attempts: [], nextAttemptAt: at, createdAt: at, replayOf: d.id }, at))
  commit((st) => ({ ...st, webhookDeliveries: [...st.webhookDeliveries, ...replays] }))
  const delivered = replays.filter((d) => d.status === 'succeeded').length
  return { ok: true, delivered, failed: replays.length - delivered }
}
