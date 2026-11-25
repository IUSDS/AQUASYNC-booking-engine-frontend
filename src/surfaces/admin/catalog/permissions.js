/**
 * What each role can do with experiences and offerings.
 *
 * The catalog is the owner's to shape — what is sold, at what capacity and
 * price (PRD §5.2). Ops sell from it every day and can read all of it, but
 * cannot change what the company offers (§5.3).
 *
 * @param {import('../layout/navigation').Role} role
 */
export function catalogPermissions(role) {
  const owner = role === 'Owner admin'
  return {
    create: owner,
    edit: owner,
    changeStatus: owner,
  }
}

/** @typedef {ReturnType<typeof catalogPermissions>} CatalogPermissions */

export const READ_ONLY_NOTE = 'Only an owner admin can change the catalog. Everything here is what staff sell from.'
