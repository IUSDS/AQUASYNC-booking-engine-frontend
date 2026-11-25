/**
 * Crew rules as form rows — shared by the tour type builder and the offering
 * detail, which both let the owner add or override roles.
 *
 * A row says who ("Mate × 1") and when: on every trip, above a party size, or
 * on trips longer than some hours. Hours are what people think in; minutes
 * are what the rule stores.
 *
 * A row keeps the id of the line it came from, so a save changes that line
 * rather than replacing it.
 *
 * @typedef {{ id?: string, role: string, count: string, when: 'always'|'guests'|'minutes', threshold: string }} CrewRow
 */

const number = (/** @type {string} */ t) => (t.trim() === '' ? null : Number(t))

/** @param {import('../../../domain/experiences').CrewRule[]} rules @returns {CrewRow[]} */
export function crewRows(rules) {
  return rules.map((r) => ({
    ...(/** @type {{ id?: string }} */ (r).id ? { id: /** @type {{ id?: string }} */ (r).id } : {}),
    role: r.role,
    count: String(r.count),
    when: r.aboveGuests ? 'guests' : r.aboveMinutes ? 'minutes' : 'always',
    threshold: r.aboveGuests ? String(r.aboveGuests) : r.aboveMinutes ? String(r.aboveMinutes / 60) : '',
  }))
}

/** @param {CrewRow[]} rows @returns {import('../../../domain/experiences').CrewRule[]} */
export function crewRules(rows) {
  return rows.map((r) => ({
    ...(r.id ? { id: r.id } : {}),
    role: r.role,
    count: number(r.count) ?? 0,
    aboveGuests: r.when === 'guests' ? (number(r.threshold) ?? 0) : null,
    aboveMinutes: r.when === 'minutes' ? Math.round((number(r.threshold) ?? 0) * 60) : null,
  }))
}
