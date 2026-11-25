/**
 * Resource requirements as form rows — shared by the tour type builder and
 * the offering detail. Quantities are edited as text so a half-typed value
 * survives.
 *
 * @typedef {{ resourceId: string, quantity: string, per: 'booking'|'guest', mandatory: boolean }} ResourceRow
 */

/** @param {import('../../../domain/resources').ResourceRequirement[]} list @returns {ResourceRow[]} */
export const resourceRows = (list) => list.map((r) => ({ resourceId: r.resourceId, quantity: String(r.quantity), per: r.per, mandatory: r.mandatory }))

/** @param {ResourceRow[]} rows @returns {import('../../../domain/resources').ResourceRequirement[]} */
export const resourceRules = (rows) =>
  rows.map((r) => ({ resourceId: r.resourceId, quantity: r.quantity.trim() === '' ? 0 : Number(r.quantity), per: r.per, mandatory: r.mandatory }))
