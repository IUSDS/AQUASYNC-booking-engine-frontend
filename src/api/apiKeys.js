import { getState } from './store'
import { fail } from './audit'
import { get, post } from './http'
import { apiInstant, addDays, zonedInstant } from '../domain/time'

/**
 * The company's API keys in the Booking Engine API: what another system sends
 * to call it. The whole key is in the answer that makes it and nowhere after,
 * so it's handed straight to the screen and never kept in the store.
 *
 * A key opens webhooks and nothing else yet — those are the scopes there are.
 */

const KEYS = '/v2/admin/api-keys'

export const KEY_SCOPES = /** @type {const} */ ({
  'webhooks:read': 'Read webhooks',
  'webhooks:write': 'Change webhooks',
})

/** How long the old key goes on working after a rotation, in minutes. */
export const GRACE = [
  { minutes: 0, label: 'Stops now' },
  { minutes: 60, label: 'Works for another hour' },
  { minutes: 1440, label: 'Works for another day' },
  { minutes: 10080, label: 'Works for another 7 days' },
]

/** @param {any} k */
function keyFromApi(k) {
  return {
    id: /** @type {string} */ (k.id),
    name: k.name ?? '',
    prefix: k.key_prefix ?? '',
    scopes: /** @type {string[]} */ (k.scopes ?? []),
    status: /** @type {'active' | 'revoked' | 'expired'} */ (k.status),
    lastUsedAt: apiInstant(k.last_used_at) ?? null,
    expiresAt: apiInstant(k.expires_at) ?? null,
    createdAt: /** @type {string} */ (apiInstant(k.created_at) ?? ''),
    createdBy: k.created_by ? (getState().staff.find((u) => u.id === k.created_by)?.name ?? 'Staff') : '',
    replaced: Boolean(k.replaced_by),
  }
}

/** @typedef {ReturnType<typeof keyFromApi>} ApiKey */

/** @param {import('./http').HttpFailure} r */
function problemOf(r) {
  if (r.code === 'API_KEY_CONFLICT') return r.problem?.reason === 'already_rotated' ? 'This key was already replaced. Rotate the newer one.' : 'This key is no longer active.'
  return r.error
}

/** @param {unknown} _query @param {{ signal?: AbortSignal }} [options] */
export async function readApiKeys(_query, { signal } = {}) {
  const r = await get(KEYS, { signal })
  if (!r.ok) return r
  const rank = (/** @type {ApiKey} */ k) => (k.status === 'active' ? 0 : 1)
  return { ...r, data: (r.data?.api_keys ?? []).map(keyFromApi).sort((/** @type {ApiKey} */ a, /** @type {ApiKey} */ b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt)) }
}

/**
 * @param {{ name: string, write: boolean, expiresOn: string }} input `expiresOn` is the last day it works, or blank for no end.
 * @returns {Promise<{ ok: true, key: string } | { ok: false, error: string }>}
 */
export async function makeApiKey({ name, write, expiresOn }) {
  const { today, timezone } = getState().workspace
  if (!name.trim()) return fail('Say what will use the key.')
  if (name.trim().length > 120) return fail('Keep the name under 120 characters.')
  if (expiresOn && expiresOn < today) return fail('Choose a last day from today onwards.')
  const r = await post(KEYS, {
    name: name.trim(),
    scopes: write ? ['webhooks:read', 'webhooks:write'] : ['webhooks:read'],
    ...(expiresOn ? { expires_at: zonedInstant(addDays(expiresOn, 1), '00:00', timezone) } : {}),
  })
  return r.ok ? { ok: true, key: r.data.key } : fail(problemOf(r))
}

/** @param {string} id @returns {Promise<import('./audit').Result>} */
export async function revokeKey(id) {
  const r = await post(`${KEYS}/${id}/revoke`, {})
  return r.ok ? { ok: true } : fail(problemOf(r))
}

/**
 * Replace a key with a new one that can do the same.
 *
 * @param {string} id
 * @param {number} graceMinutes
 * @returns {Promise<{ ok: true, key: string } | { ok: false, error: string }>}
 */
export async function rotateKey(id, graceMinutes) {
  const r = await post(`${KEYS}/${id}/rotate`, { grace_minutes: graceMinutes })
  return r.ok ? { ok: true, key: r.data.key } : fail(problemOf(r))
}
