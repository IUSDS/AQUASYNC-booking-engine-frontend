/**
 * Form values for each profile tab, and the way back to the stored record.
 *
 * Kept apart from the tab components so each converter can be read — and
 * tested — on its own: `…Draft(record)` gives the values a form starts from,
 * `…Input(draft)` gives what the save action takes. Numbers are edited as
 * text, so "5." survives while someone is typing "5.1".
 *
 * @typedef {import('./types').YachtRecord} YachtRecord
 * @typedef {{ crewRequirements: YachtRecord['crewRequirements'], requireQualification: boolean }} CrewDraft
 * @typedef {{ setupMinutes: string | null, breakdownMinutes: string | null, turnaroundMinutes: string | null }} TurnaroundDraft
 */

/** @param {import('./types').YachtRecord} y */
export function identityDraft(y) {
  return {
    name: y.name,
    slug: y.slug ?? '',
    categoryId: y.categoryId ?? '',
    fleetId: y.fleetId ?? '',
    hullId: y.hullId,
    registration: y.registration,
    regionId: y.regionId ?? '',
    otherRegionIds: y.otherRegionIds ?? [],
    homeMarinaId: y.homeMarinaId ?? '',
    otherMarinaIds: y.otherMarinaIds ?? [],
    timezoneOverride: y.timezoneOverride ?? '',
  }
}

export const NUMERIC = /** @type {const} */ ([
  'lengthFt', 'beamFt', 'draftFt', 'displacementLb', 'airDraftFt', 'year', 'refitYear',
  'engineCount', 'horsepower', 'fuelCapacityGal', 'cruiseKnots', 'maxKnots', 'rangeNm',
  'cabins', 'berths', 'heads', 'showers', 'waterCapacityGal',
  'insuredCapacity', 'certifiedCapacity', 'minCrew', 'lifeJacketsAdult', 'lifeJacketsChild',
])

/**
 * The record's specs as form values: numbers become text, and an unset zero
 * becomes blank (the insured limit keeps its 0 — "not set" should read as 0).
 *
 * @param {import('./types').YachtRecord} y
 */
export function specificationsDraft(y) {
  const numbers = Object.fromEntries(
    NUMERIC.map((k) => [k, y.specs[k] === 0 && k !== 'insuredCapacity' ? '' : String(y.specs[k])]),
  )
  return { ...y.specs, .../** @type {Record<typeof NUMERIC[number], string>} */ (numbers) }
}

/**
 * Back to the record's shape for saving.
 *
 * @param {ReturnType<typeof specificationsDraft>} d
 * @returns {import('./types').YachtRecord['specs']}
 */
export function specificationsInput(d) {
  const numbers = Object.fromEntries(NUMERIC.map((k) => [k, d[k] === '' ? 0 : Number(d[k])]))
  return /** @type {any} */ ({ ...d, ...numbers })
}

/** @param {import('./types').YachtRecord} y */
export const mediaDraft = (y) => y.media.map((m) => ({ ...m }))

/** @param {import('./types').YachtRecord} y */
export const amenitiesDraft = (y) => y.amenities.map((a) => ({ ...a }))

/** @param {import('./types').YachtRecord} y @returns {CrewDraft} */
export const crewDraft = (y) => ({
  crewRequirements: y.crewRequirements.map((r) => ({ ...r })),
  requireQualification: y.requireQualification,
})

/** @param {import('./types').YachtRecord} y @returns {TurnaroundDraft} */
export function turnaroundDraft(y) {
  const t = y.turnaround
  const str = (/** @type {number | null} */ v) => (v === null || v === undefined ? null : String(v))
  return { setupMinutes: str(t.setupMinutes), breakdownMinutes: str(t.breakdownMinutes), turnaroundMinutes: str(t.turnaroundMinutes) }
}

/** @param {TurnaroundDraft} d */
export function turnaroundInput(d) {
  const num = (/** @type {string | null} */ v) => (v === null ? null : v === '' ? 0 : Number(v))
  return { setupMinutes: num(d.setupMinutes), breakdownMinutes: num(d.breakdownMinutes), turnaroundMinutes: num(d.turnaroundMinutes) }
}
