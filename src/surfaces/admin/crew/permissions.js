/**
 * What each role can do in Crew & resources.
 *
 * Ops staff every trip and keep the roster current — certificates renewed,
 * time off recorded, qualifications checked out (PRD §5.3 "crew assignment").
 * The inventory itself — what the company owns, and retiring it — is the
 * owner's; ops record units away for repair.
 *
 * @param {import('../layout/navigation').Role} role
 */
export function crewPermissions(role) {
  const owner = role === 'Owner admin'
  const ops = owner || role === 'Ops'
  return {
    assign: ops,
    roster: ops,
    inventory: owner,
    outOfService: ops,
  }
}

/** @typedef {ReturnType<typeof crewPermissions>} CrewPermissions */
