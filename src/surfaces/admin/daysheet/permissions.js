import { canAccess } from '../layout/navigation'

/**
 * What each role can do at the dock (PRD §5.5, §21.4).
 *
 * Dock staff have the smallest permission set in the product: the day sheet,
 * check-in — signing on the tablet, taking the balance, authorizing a damage
 * hold — the boat's departure and return, no-shows and the manifest. They
 * never open a booking itself. Ops and the owner can do all of it; finance
 * sees the day, money included, and changes nothing.
 *
 * @param {import('../layout/navigation').Role} role
 */
export function dockPermissions(role) {
  const dock = role === 'Owner admin' || role === 'Ops' || role === 'Dock'
  return {
    checkIn: dock,
    sail: dock,
    noShow: dock,
    manifest: dock,
    /** Staff who can fix what the dock can't: assign crew, edit the booking. */
    office: role === 'Owner admin' || role === 'Ops',
    openBooking: canAccess(role, 'booking-detail'),
  }
}

/** @typedef {ReturnType<typeof dockPermissions>} DockPermissions */
