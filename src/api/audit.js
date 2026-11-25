import { clockNow, newId } from './store'

/**
 * Audit helpers shared by the action modules. Every change names who made it
 * and, where the PRD requires one, why (§23.6).
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {{ ok: true, id?: string } | { ok: false, error: string }} Result
 */

/** Someone other than the signed-in staff member acting — a customer in My Trips. */
let acting = /** @type {string | null} */ (null)

/** @param {State} s */
export function actorName(s) {
  return acting ?? s.staff.find((u) => u.id === s.session.userId)?.name ?? 'Staff'
}

/**
 * Run a staff action in someone else's name: every audit line it writes
 * names them. Actions are synchronous, so the name can't leak past `fn`.
 *
 * @template T
 * @param {string} name
 * @param {() => T} fn
 * @returns {T}
 */
export function actingAs(name, fn) {
  const before = acting
  acting = name
  try {
    return fn()
  } finally {
    acting = before
  }
}

/**
 * @param {State} s
 * @param {string} action
 * @param {string} [reason]
 */
export function entry(s, action, reason) {
  return { id: newId('audit'), at: clockNow(), actor: actorName(s), action, ...(reason ? { reason } : {}) }
}

/** @param {string} message @returns {Result} */
export const fail = (message) => ({ ok: false, error: message })
