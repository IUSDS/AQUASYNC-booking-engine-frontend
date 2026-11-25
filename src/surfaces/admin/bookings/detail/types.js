/**
 * Props every Booking Detail tab and panel receives.
 *
 * @typedef {{
 *   booking: import('../../../../api/store').WorkspaceState['bookings'][number],
 *   view: import('../../../../domain/bookings').BookingView,
 *   state: import('../../../../api/store').WorkspaceState,
 *   perms: ReturnType<typeof import('./tabs').permissionsFor>,
 *   open: (kind: string, payload?: any) => void,
 * }} TabProps
 */

export {}
