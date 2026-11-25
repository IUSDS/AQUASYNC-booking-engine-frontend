import { commit } from './store'

/**
 * The signed-in session. Kept apart from the endpoint modules because the
 * console shell calls it (the role preview under the profile button) — and
 * whatever the shell imports ships in the entry bundle.
 */

/**
 * Preview the console as another role. This changes the interface only — it is
 * not authentication, and the server enforces roles on its own (PRD §5.3).
 *
 * @param {'Owner admin'|'Ops'|'Finance'|'Dock'} role
 */
export function setPreviewRole(role) {
  commit((s) => {
    // The first active, unscoped person in the role — a role preview shows the whole company.
    const user = s.staff.find((u) => u.role === role && u.status === 'active' && (u.fleetIds ?? ['*']).includes('*')) ?? s.staff.find((u) => u.role === role)
    return { ...s, session: { ...s.session, userId: user?.id ?? s.session.userId, role } }
  })
}

/**
 * Preview the console as one particular person — their role and the fleets
 * they're scoped to.
 *
 * @param {string} userId
 */
export function setPreviewUser(userId) {
  commit((s) => {
    const user = s.staff.find((u) => u.id === userId && u.status === 'active')
    return user ? { ...s, session: { ...s.session, userId: user.id, role: user.role } } : s
  })
}

/** Sign out of the console. The next page is the staff sign-in. */
export function signOutStaff() {
  commit((s) => ({ ...s, session: { ...s.session, signedIn: false }, pendingLogin: null }))
}
