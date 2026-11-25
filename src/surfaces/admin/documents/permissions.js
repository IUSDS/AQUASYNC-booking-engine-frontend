/**
 * Who can do what with documents (PRD §5.3, Screen 31). The wording of a
 * legal document is the owner's; which tour types ask for which document is
 * catalog setup, which ops do too.
 *
 * @param {import('../layout/navigation').Role} role
 */
export function documentPermissions(role) {
  const owner = role === 'Owner admin'
  return {
    write: owner,
    requirements: owner || role === 'Ops',
    resend: owner || role === 'Ops',
  }
}

/** @typedef {ReturnType<typeof documentPermissions>} DocumentPermissions */
