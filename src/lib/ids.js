/**
 * Readable record ids: "Sunset cruise" → "sunset-cruise", with "-2", "-3"…
 * when the name is already taken.
 */

/** @param {string} text */
export const slug = (text) => text.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'

/** An id not in `taken`. @param {string} base @param {string[]} taken */
export function uniqueId(base, taken) {
  let id = base
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`
  return id
}
