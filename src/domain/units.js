/**
 * A yacht length in the company's units (Settings): 65′, or 19.8 m. Its own
 * module because every resolved yacht uses it.
 *
 * @param {number} feet
 * @param {string} [system]
 */
export function formatLength(feet, system = 'imperial') {
  return system === 'metric' ? `${(feet * 0.3048).toFixed(1)} m` : `${feet}′`
}
