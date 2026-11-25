/**
 * Booking Detail tabs (PRD §11.3 Screen 20) and who sees them.
 *
 * Finance reaches a booking from the payments ledger and sees the money and the
 * audit trail only — separation of duties by design (PRD §5.4).
 *
 * @type {{ key: string, path: string, label: string, roles: string[] }[]}
 */
export const DETAIL_TABS = [
  { key: 'overview', path: '', label: 'Overview', roles: ['Owner admin', 'Ops'] },
  { key: 'guests', path: 'guests', label: 'Guests & answers', roles: ['Owner admin', 'Ops'] },
  { key: 'payments', path: 'payments', label: 'Price & payments', roles: ['Owner admin', 'Ops', 'Finance'] },
  { key: 'documents', path: 'documents', label: 'Documents', roles: ['Owner admin', 'Ops'] },
  { key: 'crew', path: 'crew', label: 'Crew & resources', roles: ['Owner admin', 'Ops'] },
  { key: 'timeline', path: 'timeline', label: 'Timeline', roles: ['Owner admin', 'Ops', 'Finance'] },
]

/** @param {string} role */
export function tabsForRole(role) {
  return DETAIL_TABS.filter((t) => t.roles.includes(role))
}

/** Actions a role may take on a booking. @param {string} role */
export function permissionsFor(role) {
  const ops = role === 'Owner admin' || role === 'Ops'
  return {
    operate: ops,
    recordPayment: ops || role === 'Finance',
    quote: ops,
  }
}
