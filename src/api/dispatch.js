import { clockNow, commit, getState } from './store'
import { MAX_ATTEMPTS, nextAttemptAt, signatureFor, webhookBody } from '../domain/events'
import { endpointResponse } from '../mocks/endpoints'

/**
 * The webhook dispatcher (SDD §10.5): sends each pending or retrying delivery
 * whose time has come, records the attempt — status, timing, response — and
 * schedules the next one with backoff, or dead-letters it when it's out of
 * attempts. A slow or failing endpoint never touches the booking it's about.
 *
 * A module of its own, like the hold sweep, because the console shell runs it
 * on every screen.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['webhookDeliveries'][number]} Delivery
 */

/**
 * One attempt at one delivery.
 *
 * @param {State} s
 * @param {Delivery} d
 * @param {string} now
 * @returns {Delivery}
 */
export function attemptDelivery(s, d, now) {
  const w = s.webhooks.find((x) => x.id === d.webhookId)
  if (!w) return { ...d, status: 'dead', nextAttemptAt: null, attempts: [...d.attempts, { at: now, url: null, code: 0, ms: 0, body: '', error: 'The subscription was deleted', signature: null }] }
  const event = s.events.find((e) => e.id === d.eventId)
  if (!event) return { ...d, status: 'dead', nextAttemptAt: null }
  const body = webhookBody(event, s.workspace.company)
  const res = endpointResponse(w.url, body)
  const n = d.attempts.length + 1
  const ok = res.code >= 200 && res.code < 300
  const t = Math.floor(Date.parse(now) / 1000)
  const attempt = { at: now, url: w.url, code: res.code, ms: res.ms, body: res.body, error: res.error ?? (ok ? null : `HTTP ${res.code}`), signature: `t=${t},v1=${signatureFor(body, `${w.id}:${w.secretVersion}`)}` }
  return {
    ...d,
    attempts: [...d.attempts, attempt],
    status: ok ? 'succeeded' : n >= MAX_ATTEMPTS ? 'dead' : 'retrying',
    nextAttemptAt: ok || n >= MAX_ATTEMPTS ? null : nextAttemptAt(now, n),
  }
}

/**
 * Send everything that's due. Deliveries to a paused subscription wait.
 *
 * @param {string} [now]
 */
export function dispatchWebhooks(now = clockNow()) {
  const s = getState()
  if (!s.webhookDeliveries) return
  const active = new Set(s.webhooks.filter((w) => w.status === 'active').map((w) => w.id))
  const due = new Set(
    s.webhookDeliveries
      .filter((d) => (d.status === 'pending' || d.status === 'retrying') && d.nextAttemptAt && d.nextAttemptAt <= now && (active.has(d.webhookId) || !s.webhooks.some((w) => w.id === d.webhookId)))
      .map((d) => d.id),
  )
  if (!due.size) return
  commit((st) => ({ ...st, webhookDeliveries: st.webhookDeliveries.map((d) => (due.has(d.id) ? attemptDelivery(st, d, now) : d)) }))
}
