/**
 * Sunset (SDD §5.3.3, PRD §11.3 Screen 13 "sunset-anchored option").
 *
 * A sunset cruise leaves a set time before the sun goes down, so its departure
 * drifts across the year — 5:45 PM in September, 3:45 PM at the winter
 * solstice — instead of sitting at a fixed 6:00 PM that is too late in winter
 * and too early in June.
 *
 * The calculation is the standard almanac approximation (the one NOAA
 * publishes for general use), good to a minute or two at these latitudes.
 * That is well inside the quarter-hour a departure is rounded to.
 *
 * @typedef {{ lat: number, lng: number }} Coordinates
 */

const rad = (/** @type {number} */ d) => (d * Math.PI) / 180
const deg = (/** @type {number} */ r) => (r * 180) / Math.PI
const wrap = (/** @type {number} */ x, /** @type {number} */ m) => ((x % m) + m) % m

/** The sun's centre 50′ below the horizon: refraction plus the disc's radius. */
const ZENITH = 90.833

/**
 * The instant the sun sets on a calendar date at a place, as a UTC ISO string —
 * or null on a date it doesn't set (never, at a marina this side of the
 * Arctic Circle).
 *
 * @param {string} date YYYY-MM-DD, the local calendar date
 * @param {Coordinates} at
 */
export function sunsetAt(date, { lat, lng }) {
  const [y, m, d] = date.split('-').map(Number)
  const dayOfYear = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1
  const lngHour = lng / 15
  const t = dayOfYear + (18 - lngHour) / 24

  const meanAnomaly = 0.9856 * t - 3.289
  const trueLongitude = wrap(meanAnomaly + 1.916 * Math.sin(rad(meanAnomaly)) + 0.02 * Math.sin(rad(2 * meanAnomaly)) + 282.634, 360)
  let rightAscension = wrap(deg(Math.atan(0.91764 * Math.tan(rad(trueLongitude)))), 360)
  // Same quadrant as the true longitude.
  rightAscension += Math.floor(trueLongitude / 90) * 90 - Math.floor(rightAscension / 90) * 90
  rightAscension /= 15

  const sinDeclination = 0.39782 * Math.sin(rad(trueLongitude))
  const cosDeclination = Math.cos(Math.asin(sinDeclination))
  const cosHourAngle = (Math.cos(rad(ZENITH)) - sinDeclination * Math.sin(rad(lat))) / (cosDeclination * Math.cos(rad(lat)))
  if (cosHourAngle < -1 || cosHourAngle > 1) return null

  const hourAngle = deg(Math.acos(cosHourAngle)) / 15
  const localMeanTime = hourAngle + rightAscension - 0.06571 * t - 6.622
  const utcHours = wrap(localMeanTime - lngHour, 24)

  // West of Greenwich an evening sunset can fall after midnight UTC; it always
  // falls after local noon.
  let instant = Date.UTC(y, m - 1, d) + utcHours * 3600000
  const localNoon = Date.UTC(y, m - 1, d) + (12 - lngHour) * 3600000
  while (instant < localNoon) instant += 86400000
  return new Date(instant).toISOString()
}
