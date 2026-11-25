/**
 * What each role can do on the calendar.
 *
 * Ops run the schedule day to day — add departures, close them, build and
 * change schedule templates, always through the preview (PRD §5.3). Only an
 * owner changes what a departure costs (§5.2); ops see the price but can't
 * set it.
 *
 * @param {import('../layout/navigation').Role} role
 */
export function calendarPermissions(role) {
  const owner = role === 'Owner admin'
  return {
    schedule: owner || role === 'Ops',
    price: owner,
  }
}

/** @typedef {ReturnType<typeof calendarPermissions>} CalendarPermissions */
