import { clockNow, commit, getState, newId } from './store'
import { fail } from './audit'

/**
 * Staff sign-in (PRD §11.3 Screen 1): email and password, then a code from an
 * authenticator app — mandatory for the owner, who sets one up at first
 * sign-in if they haven't. Wrong answers get the same words whether or not
 * the email is on the staff list, and repeated ones lock the email for a
 * while.
 *
 * The sample workspace has one password for everyone and one code; the
 * sign-in page says so. In production both are checked by the server.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 */

export const STAFF_SAMPLE_PASSWORD = 'aquasync'
export const SAMPLE_CODE = '123456'
/** Wrong passwords for one email before it's locked. */
export const MAX_TRIES = 5
export const LOCK_MINUTES = 15
/** How long the code step waits after the password. */
const PENDING_MINUTES = 10

/** @param {string} at @param {number} minutes */
const later = (at, minutes) => new Date(Date.parse(at) + minutes * 60000).toISOString()

/**
 * Who's signed in, and as what.
 *
 * @param {string} userId
 * @returns {Result & { role?: string }}
 */
function finish(userId) {
  const at = clockNow()
  const user = getState().staff.find((u) => u.id === userId)
  if (!user) return fail('Sign in again.')
  commit((s) => ({
    ...s,
    session: { userId: user.id, role: user.role, signedIn: true },
    pendingLogin: null,
    staff: s.staff.map((u) => (u.id === user.id ? { ...u, lastActiveAt: at } : u)),
  }))
  return { ok: true, role: user.role }
}

/**
 * The password step.
 *
 * @param {{ email: string, password: string }} input
 * @returns {Result & { next?: 'code' | 'setup' | 'done', role?: string }}
 */
export function signInStaff({ email, password }) {
  const s = getState()
  const address = email.trim().toLowerCase()
  if (!address || !password) return fail('Enter your email and password.')
  const lock = s.loginLocks[address]
  const now = clockNow()
  if (lock?.until && now < lock.until) return fail(`Too many tries for this email. Wait ${LOCK_MINUTES} minutes, or reset your password.`)
  const user = s.staff.find((u) => (u.email ?? '').toLowerCase() === address)
  if (!user || password !== STAFF_SAMPLE_PASSWORD) {
    const count = (lock?.until ? 0 : (lock?.count ?? 0)) + 1
    const locked = count >= MAX_TRIES
    commit((st) => ({ ...st, loginLocks: { ...st.loginLocks, [address]: locked ? { count: 0, until: later(now, LOCK_MINUTES) } : { count, until: null } } }))
    return fail(locked ? `Too many tries for this email. Wait ${LOCK_MINUTES} minutes, or reset your password.` : 'That email and password don’t match. Check both, or reset your password.')
  }
  if (user.status === 'invited') return fail('Accept your invitation first — the link is in the email we sent you.')
  if (user.status !== 'active') return fail('Your sign-in is turned off. Ask the account owner.')
  const locks = Object.fromEntries(Object.entries(s.loginLocks).filter(([k]) => k !== address))
  // The owner always uses a code; anyone else who has set one up does too.
  if (!user.mfa && user.role !== 'Owner admin') {
    commit((st) => ({ ...st, loginLocks: locks }))
    return { ...finish(user.id), next: 'done' }
  }
  commit((st) => ({ ...st, loginLocks: locks, pendingLogin: { userId: user.id, at: now, tries: 0, setup: !user.mfa } }))
  return { ok: true, next: user.mfa ? 'code' : 'setup' }
}

/**
 * The code step — or, for an owner without one yet, the code that proves
 * their authenticator app is set up.
 *
 * @param {string} code
 * @returns {Result & { role?: string, restart?: boolean }}
 */
export function verifyStaffCode(code) {
  const s = getState()
  const p = s.pendingLogin
  if (!p || clockNow() > later(p.at, PENDING_MINUTES)) {
    commit((st) => ({ ...st, pendingLogin: null }))
    return { ok: false, error: 'That took too long — sign in again.', restart: true }
  }
  const digits = code.replace(/\s/g, '')
  if (!/^\d{6}$/.test(digits)) return fail('Enter the 6 digits from your authenticator app.')
  if (digits !== SAMPLE_CODE) {
    const tries = p.tries + 1
    if (tries >= MAX_TRIES) {
      commit((st) => ({ ...st, pendingLogin: null }))
      return { ok: false, error: 'Too many wrong codes — sign in again.', restart: true }
    }
    commit((st) => ({ ...st, pendingLogin: { ...p, tries } }))
    return fail('That code doesn’t match. Codes change every 30 seconds — enter the newest one.')
  }
  if (p.setup) {
    const user = s.staff.find((u) => u.id === p.userId)
    commit((st) => ({
      ...st,
      staff: st.staff.map((u) => (u.id === p.userId ? { ...u, mfa: true } : u)),
      settingsAudit: [...st.settingsAudit, { id: newId('audit'), at: clockNow(), actor: user?.name ?? 'Staff', action: 'Set up two-step sign-in' }],
    }))
  }
  return finish(p.userId)
}

/** Back to the password step. */
export function cancelStaffSignIn() {
  commit((s) => ({ ...s, pendingLogin: null }))
}

/**
 * Ask for a reset link. The same answer whether or not the email is on the
 * staff list.
 *
 * @param {string} email
 * @returns {Result}
 */
export function requestStaffReset(email) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return fail('Enter the email you sign in with.')
  return { ok: true }
}
