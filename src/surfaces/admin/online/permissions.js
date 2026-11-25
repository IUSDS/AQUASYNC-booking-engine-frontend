/**
 * What each role can do with online booking.
 *
 * Items are the catalog's offerings, flows decide what guests see and widgets
 * are live on the operator's website, so all three are the owner's to shape,
 * like the rest of the catalog (PRD §5.2). Ops read all of it and can copy any
 * widget's code — code changes nothing in the workspace.
 *
 * @param {import('../layout/navigation').Role} role
 */
export function onlinePermissions(role) {
  const owner = role === 'Owner admin'
  return {
    editItems: owner,
    editFlows: owner,
    // A widget is live on the operator's website: setting one up, publishing and switching it off are the owner's.
    editWidgets: owner,
  }
}

export const ITEMS_READ_ONLY = 'Only an owner admin can change items — they’re the catalog’s offerings.'
export const FLOWS_READ_ONLY = 'Only an owner admin can change booking flows.'
export const WIDGETS_READ_ONLY = 'Only an owner admin can set up, publish or switch off widgets. You can still copy any widget’s code.'
