/**
 * Admin Console navigation (PRD §11.2, §21.4).
 *
 * One source of truth: the header capsule, the "More" sheet and the route table
 * all read from this list, so a section cannot exist in one and not the other.
 *
 * Visibility is trimmed per role rather than greyed out — a staff member should
 * never see a door they cannot open (PRD §5.3, §14.4).
 *
 * @typedef {'Owner admin'|'Ops'|'Finance'|'Dock'} Role
 * @typedef {{
 *   id: string,
 *   path: string,
 *   label: string,
 *   shortLabel?: string,
 *   icon: import('../../../ui/Icon').IconName,
 *   roles: Role[],
 *   module?: string,
 * }} NavItem
 */

const ALL = /** @type {Role[]} */ (['Owner admin', 'Ops', 'Finance', 'Dock'])
const OPERATIONS = /** @type {Role[]} */ (['Owner admin', 'Ops'])
const OWNER = /** @type {Role[]} */ (['Owner admin'])
const FINANCE = /** @type {Role[]} */ (['Owner admin', 'Finance'])

/** @type {NavItem[]} */
export const NAV_ITEMS = [
  // Dock staff see the day sheet only (PRD §21.4) — no revenue, no wider operation.
  { id: 'dashboard', path: '/', label: 'Overview', shortLabel: 'Dashboard', icon: 'grid', roles: ['Owner admin', 'Ops', 'Finance'] },
  // Enquiries, the deal pipeline and proposals.
  { id: 'sales', path: '/sales', label: 'Sales', icon: 'funnel', roles: OPERATIONS },
  { id: 'calendar', path: '/calendar', label: 'Calendar', icon: 'calendar', roles: OPERATIONS },
  { id: 'bookings', path: '/bookings', label: 'Bookings', icon: 'book', roles: OPERATIONS },
  { id: 'daysheet', path: '/day-sheet', label: 'Day sheet', icon: 'check', roles: ALL, module: 'dock' },
  { id: 'fleet', path: '/fleet', label: 'Fleet & yachts', shortLabel: 'Fleet', icon: 'ship', roles: OPERATIONS },
  { id: 'experiences', path: '/experiences', label: 'Experiences', icon: 'ship', roles: OPERATIONS },
  { id: 'offerings', path: '/offerings', label: 'Offerings', icon: 'grid', roles: OPERATIONS },
  // Online booking: the items guests book, how they're grouped, and the code that puts them on the operator's website.
  { id: 'items', path: '/items', label: 'Items', icon: 'grid', roles: OPERATIONS },
  { id: 'flows', path: '/flows', label: 'Booking flows', icon: 'code', roles: OPERATIONS },
  { id: 'embeds', path: '/embeds', label: 'Book buttons & embeds', icon: 'link', roles: OPERATIONS },
  { id: 'pricing', path: '/pricing', label: 'Pricing', icon: 'money', roles: OWNER },
  { id: 'crew', path: '/crew', label: 'Crew & resources', shortLabel: 'Crew', icon: 'users', roles: OPERATIONS },
  { id: 'customers', path: '/customers', label: 'Customers', icon: 'users', roles: OPERATIONS },
  { id: 'payments', path: '/payments', label: 'Payments', icon: 'money', roles: FINANCE },
  { id: 'documents', path: '/documents', label: 'Documents', icon: 'book', roles: OPERATIONS },
  { id: 'integrations', path: '/integrations', label: 'Integrations', icon: 'grid', roles: OWNER, module: 'integrations' },
  { id: 'reports', path: '/reports', label: 'Reports', icon: 'grid', roles: FINANCE },
  { id: 'settings', path: '/settings', label: 'Settings', icon: 'settings', roles: OWNER },
  { id: 'onboarding', path: '/onboarding', label: 'Setup checklist', icon: 'check', roles: OWNER },
]

/**
 * The workspace directory ("More"): the sections grouped the way the work is
 * — the day, the fleet and its people, guests, money, the workspace itself.
 */
const WORKSPACE_GROUPS = [
  { title: 'Daily operations', ids: ['dashboard', 'bookings', 'calendar', 'daysheet'] },
  { title: 'Fleet & team', ids: ['fleet', 'experiences', 'offerings', 'crew'] },
  { title: 'Online booking', ids: ['items', 'flows', 'embeds'] },
  { title: 'Guest services', ids: ['sales', 'customers', 'documents'] },
  { title: 'Finance', ids: ['payments', 'pricing', 'reports'] },
  { title: 'Workspace', ids: ['settings', 'integrations', 'onboarding'] },
]

/** The sections that earn a slot in the header capsule. The rest live in "More". */
const PRIMARY = ['dashboard', 'sales', 'calendar', 'bookings', 'fleet', 'crew']

/**
 * Pages that are not nav sections but still need a role check. Finance reaches
 * a booking from the payments ledger, so it can open one — but only the money
 * tabs (see bookings/detail/tabs.js). Dock staff never open a booking; they
 * check parties in from the day sheet.
 *
 * @type {Record<string, Role[]>}
 */
const PAGE_ROLES = {
  'booking-detail': ['Owner admin', 'Ops', 'Finance'],
  'booking-new': OPERATIONS,
  // Check-in and the manifest carry guests' details; finance has no need of them.
  'dock-checkin': ['Owner admin', 'Ops', 'Dock'],
  'dock-manifest': ['Owner admin', 'Ops', 'Dock'],
}

/** Pages that belong to a module, and go when it's switched off. */
const PAGE_MODULES = /** @type {Record<string, string>} */ ({ 'dock-checkin': 'dock', 'dock-manifest': 'dock' })

/**
 * @param {string | undefined} module
 * @param {Record<string, boolean> | null | undefined} modules
 */
const enabled = (module, modules) => !module || !modules || modules[module] !== false

/**
 * @param {Role} role
 * @param {string} id A nav item id or a page id from PAGE_ROLES.
 * @param {Record<string, boolean> | null} [modules] The plan's modules, when known — a section whose module is off is closed.
 */
export function canAccess(role, id, modules = null) {
  const item = NAV_ITEMS.find((x) => x.id === id)
  const roles = PAGE_ROLES[id] ?? item?.roles
  return Boolean(roles?.includes(role)) && enabled(PAGE_MODULES[id] ?? item?.module, modules)
}

/**
 * Where a role lands when it opens the console: its first permitted section.
 *
 * @param {Role} role
 * @param {Record<string, boolean> | null} [modules]
 */
export function homeFor(role, modules = null) {
  return navForRole(role, modules)[0]?.path ?? '/'
}

/**
 * @param {Role} role
 * @param {Record<string, boolean> | null} [modules]
 * @returns {NavItem[]}
 */
export function navForRole(role, modules = null) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role) && enabled(item.module, modules))
}

/**
 * The directory's groups, each with only the sections this role can open; a
 * group with none is left out.
 *
 * @param {Role} role
 * @param {Record<string, boolean> | null} [modules]
 * @returns {{ title: string, items: NavItem[] }[]}
 */
export function groupedNavForRole(role, modules = null) {
  const allowed = navForRole(role, modules)
  return WORKSPACE_GROUPS.map((g) => ({ title: g.title, items: g.ids.map((id) => allowed.find((item) => item.id === id)).filter((item) => item !== undefined) })).filter(
    (g) => g.items.length > 0,
  )
}

/**
 * @param {Role} role
 * @param {Record<string, boolean> | null} [modules]
 * @returns {NavItem[]}
 */
export function primaryNavForRole(role, modules = null) {
  const allowed = navForRole(role, modules)
  const primary = allowed.filter((item) => PRIMARY.includes(item.id))
  // A role with a narrow set of sections (finance, the dock) gets its own in
  // the capsule rather than one or none of the operator's five.
  return primary.length >= 2 ? primary : allowed.slice(0, PRIMARY.length)
}
