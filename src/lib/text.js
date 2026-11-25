/**
 * Small string helpers shared across surfaces.
 *
 * These live outside the component files on purpose: a module that exports both
 * a component and a plain function breaks React Fast Refresh, so the dev server
 * full-reloads instead of preserving state.
 */

/**
 * Derive display initials from a person's name.
 *
 * @param {string} name
 * @returns {string}
 */
export function initialsOf(name) {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

/**
 * Zero-pad a count to two digits so a row of figures keeps its rhythm whether
 * the operator runs four trips or forty.
 *
 * @param {number} n
 * @returns {string}
 */
export function padCount(n) {
  return String(n).padStart(2, '0')
}

/**
 * A name split for a two-tone wordmark: "KokomoYachts" → ["Kokomo", "Yachts"],
 * "Blue Water Charters" → ["Blue Water ", "Charters"]. A name with neither a
 * space nor a second capital stays whole.
 *
 * @param {string} name
 * @returns {[string, string]}
 */
export function wordmarkParts(name) {
  const trimmed = name.trim()
  const space = trimmed.lastIndexOf(' ')
  if (space > 0) return [trimmed.slice(0, space + 1), trimmed.slice(space + 1)]
  const cap = trimmed.search(/(?<=[a-z])[A-Z][^A-Z]*$/)
  return cap > 0 ? [trimmed.slice(0, cap), trimmed.slice(cap)] : [trimmed, '']
}

/**
 * "Captain", "Captain and mate", "Captain, mate and host".
 *
 * @param {string[]} items
 * @returns {string}
 */
export function listJoin(items) {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
