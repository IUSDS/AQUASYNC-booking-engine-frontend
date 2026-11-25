/**
 * Join class names, dropping anything falsy.
 * Deliberately not `clsx` — this is the whole of what we use, and a dependency
 * in the critical bundle should earn its bytes.
 *
 * @param {...(string|false|null|undefined)} parts
 * @returns {string}
 */
export function cx(...parts) {
  return parts.filter(Boolean).join(' ')
}
