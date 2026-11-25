/**
 * What each role can do with customer records (PRD §5.3, Screen 30).
 *
 * Ops look after guests day to day: correct details, tag, note, record a
 * consent someone gives or withdraws, and log a privacy request when one
 * arrives. Acting on a privacy request — sending someone everything we hold,
 * or erasing them — is the owner's, because it can't be taken back.
 *
 * @param {import('../layout/navigation').Role} role
 */
export function customerPermissions(role) {
  const owner = role === 'Owner admin'
  const ops = owner || role === 'Ops'
  return {
    edit: ops,
    consent: ops,
    logRequest: ops,
    privacy: owner,
    exportList: ops,
    book: ops,
  }
}

/** @typedef {ReturnType<typeof customerPermissions>} CustomerPermissions */
