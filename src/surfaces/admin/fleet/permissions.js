/**
 * What each role can do in Fleet & yachts.
 *
 * The owner sets the fleet up — fleets, marinas, regions and categories,
 * profiles, specifications, lifecycle (PRD §5.2).
 * Ops block dates for maintenance and resolve what that touches (§5.3), and
 * can read every profile, but cannot change what a yacht is.
 *
 * @param {import('../layout/navigation').Role} role
 */
export function fleetPermissions(role) {
  const owner = role === 'Owner admin'
  const ops = owner || role === 'Ops'
  return {
    addYacht: owner,
    setUp: owner,
    editProfile: owner,
    changeStatus: owner,
    maintain: ops,
  }
}

/** @typedef {ReturnType<typeof fleetPermissions>} FleetPermissions */
