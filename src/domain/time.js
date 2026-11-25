/**
 * Time (PRD §7.6, §23.4 · SDD `starts_at` / `starts_at_local`).
 *
 * An instant travels as a UTC ISO string together with the IANA zone the trip
 * operates in — the yacht's, falling back to the region's and the company's.
 * Everything a person reads is formatted in that zone and names it, so a fleet
 * that spans two zones never shows a bare "10:00". The zone abbreviation is
 * derived from the instant rather than stored, because it changes with
 * daylight saving.
 *
 * Calendar dates (`YYYY-MM-DD`) are plain strings: they have no zone of their
 * own and compare correctly as text.
 */

/** @type {Map<string, Intl.DateTimeFormat>} */
const formatters = new Map()

/**
 * @param {string} timeZone
 * @param {Intl.DateTimeFormatOptions} options
 */
function formatter(timeZone, options) {
  const key = timeZone + JSON.stringify(options)
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, ...options })
    formatters.set(key, f)
  }
  return f
}

const DAY_MS = 86400000
const QUARTER_MS = 900000

/**
 * Minutes a zone is ahead of UTC at an exact instant, asked of `Intl` — the
 * slow, authoritative way (tens of microseconds a call).
 *
 * @param {number} ms
 * @param {string} timeZone
 */
function measureOffset(ms, timeZone) {
  const parts = formatter(timeZone, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  /** @type {Record<string, number>} */
  const v = {}
  for (const p of parts) if (p.type !== 'literal') v[p.type] = Number(p.value)
  return Math.round((Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - Math.floor(ms / 1000) * 1000) / 60000)
}

/** Per zone and UTC day: the offset all day long, or null on a day it changes. @type {Map<string, number | null>} */
const dayOffsets = new Map()
/** Per zone and quarter hour, for the days a zone changes offset. @type {Map<string, number>} */
const quarterOffsets = new Map()

/**
 * Minutes the zone is ahead of UTC at an instant.
 *
 * A zone keeps one offset all day except on its daylight-saving switches, so
 * the offset is measured once per zone per UTC day and reused. On a switch
 * day it is measured per quarter hour — every zone changes offset on one.
 * The calendar resolves thousands of departures a render; this turns each
 * from two `Intl` calls into a lookup.
 *
 * @param {Date} date
 * @param {string} timeZone
 */
function offsetMinutes(date, timeZone) {
  const ms = date.getTime()
  const day = Math.floor(ms / DAY_MS)
  const dayKey = `${timeZone}|${day}`
  let uniform = dayOffsets.get(dayKey)
  if (uniform === undefined) {
    const first = measureOffset(day * DAY_MS, timeZone)
    uniform = first === measureOffset(day * DAY_MS + DAY_MS - 60000, timeZone) ? first : null
    dayOffsets.set(dayKey, uniform)
  }
  if (uniform !== null) return uniform
  const quarter = Math.floor(ms / QUARTER_MS)
  const quarterKey = `${timeZone}|${quarter}`
  let offset = quarterOffsets.get(quarterKey)
  if (offset === undefined) {
    offset = measureOffset(quarter * QUARTER_MS, timeZone)
    quarterOffsets.set(quarterKey, offset)
  }
  return offset
}

/**
 * The wall clock in a zone at an instant: UTC shifted by the zone's offset.
 *
 * @param {Date} date
 * @param {string} timeZone
 */
function wallClock(date, timeZone) {
  const local = new Date(date.getTime() + offsetMinutes(date, timeZone) * 60000)
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
    hour: local.getUTCHours(),
    minute: local.getUTCMinutes(),
    second: local.getUTCSeconds(),
  }
}

/**
 * A timestamp from the API as an ISO string with its offset. The API sends
 * UTC, usually as `+00:00` but not always with an offset at all — and
 * `new Date()` reads one without as the browser's local time. Dates
 * (`YYYY-MM-DD`) and empty values pass through untouched.
 *
 * @param {string | null | undefined} ts
 */
export function apiInstant(ts) {
  if (!ts || !/\d[T ]\d/.test(ts)) return ts
  const iso = ts.replace(' ', 'T')
  return /(?:Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : `${iso}Z`
}

/** "10:00 AM" */
export function formatTime(iso, timeZone) {
  return formatter(timeZone, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

/** "EDT" — the zone's abbreviation at that instant. */
export function zoneLabel(iso, timeZone) {
  return (
    formatter(timeZone, { timeZoneName: 'short' })
      .formatToParts(new Date(iso))
      .find((p) => p.type === 'timeZoneName')?.value ?? timeZone
  )
}

/** @type {Record<string, Intl.DateTimeFormatOptions>} */
const DATE_STYLES = {
  short: { month: 'short', day: 'numeric' },
  medium: { month: 'short', day: 'numeric', year: 'numeric' },
  weekday: { weekday: 'short', month: 'short', day: 'numeric' },
  long: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  dow: { weekday: 'short' },
}

/**
 * @param {string} iso
 * @param {string} timeZone
 * @param {keyof typeof DATE_STYLES} [style]
 */
export function formatDate(iso, timeZone, style = 'short') {
  return formatter(timeZone, DATE_STYLES[style]).format(new Date(iso))
}

/**
 * A calendar date on its own ("Sep 28"). Formatted at noon UTC so the day can
 * never slip across a zone boundary.
 *
 * @param {string} date YYYY-MM-DD
 * @param {keyof typeof DATE_STYLES} [style]
 */
export function formatCalendarDate(date, style = 'short') {
  return formatter('UTC', DATE_STYLES[style]).format(new Date(`${date}T12:00:00Z`))
}

/**
 * "Sep 11–14", "Sep 28 – Oct 2" — a date range without repeating what the two
 * ends share.
 *
 * @param {string} from YYYY-MM-DD
 * @param {string} to YYYY-MM-DD
 */
export function formatDateRange(from, to) {
  if (from === to) return formatCalendarDate(from)
  if (from.slice(0, 7) === to.slice(0, 7)) return `${formatCalendarDate(from)}–${Number(to.slice(8))}`
  return `${formatCalendarDate(from)} – ${formatCalendarDate(to)}`
}

/** "Fri, Sep 11 · 10:00 AM EDT" */
export function formatDateTime(iso, timeZone, style = 'weekday') {
  return `${formatDate(iso, timeZone, style)} · ${formatTime(iso, timeZone)} ${zoneLabel(iso, timeZone)}`
}

/** The calendar date of an instant in a zone. */
export function localDate(iso, timeZone) {
  const v = wallClock(new Date(iso), timeZone)
  return `${v.year}-${pad(v.month)}-${pad(v.day)}`
}

/** The wall-clock time (HH:MM, 24-hour) of an instant in a zone — what a time input edits. */
export function localTime(iso, timeZone) {
  const v = wallClock(new Date(iso), timeZone)
  return `${pad(v.hour)}:${pad(v.minute)}`
}

/** Day of the week (0 = Sunday) of an instant in its zone. */
export function localWeekday(iso, timeZone) {
  const date = localDate(iso, timeZone)
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

/** Day of the week (0 = Sunday) of a calendar date. @param {string} date YYYY-MM-DD */
export function weekdayOf(date) {
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

/**
 * "10:00 AM" for a wall-clock "HH:MM" that has no date or zone of its own — a
 * template's start time, a variant's start band.
 *
 * @param {string} time HH:MM, 24-hour
 */
export function formatClock(time) {
  const [h, m] = time.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Minutes since local midnight of an instant in a zone — where it sits on a day's timeline. */
export function minuteOfDay(iso, timeZone) {
  const v = wallClock(new Date(iso), timeZone)
  return v.hour * 60 + v.minute
}

/**
 * The UTC instant for a wall-clock date and time in a zone.
 *
 * The offset is read at the guessed instant and then re-read at the result, so
 * a time on a daylight-saving changeover day lands on the right side of it.
 *
 * @param {string} date YYYY-MM-DD
 * @param {string} time HH:MM
 * @param {string} timeZone
 */
export function zonedInstant(date, time, timeZone) {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, h, min)
  const first = offsetMinutes(new Date(guess), timeZone)
  let instant = guess - first * 60000
  const second = offsetMinutes(new Date(instant), timeZone)
  if (second !== first) instant = guess - second * 60000
  return new Date(instant).toISOString()
}

/** @param {string} iso @param {number} minutes */
export function addMinutes(iso, minutes) {
  return new Date(new Date(iso).getTime() + minutes * 60000).toISOString()
}

/** @param {string} date YYYY-MM-DD @param {number} days */
export function addDays(date, days) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Whole calendar days from one date to another (negative when `to` is earlier). */
export function daysBetween(from, to) {
  return Math.round(
    (new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86400000,
  )
}

/** Minutes between two instants. */
export function minutesBetween(fromIso, toIso) {
  return Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000)
}

/** Monday of the week a date falls in. @param {string} date YYYY-MM-DD */
export function startOfWeek(date) {
  return addDays(date, -((weekdayOf(date) + 6) % 7))
}

/** "4 hours", "2.5 hours", "45 min" */
export function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min`
  const hours = minutes / 60
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hour${hours === 1 ? '' : 's'}`
}

/**
 * A calendar date relative to today, in words: "today", "tomorrow",
 * "in 8 days", "3 days ago".
 *
 * @param {string} date
 * @param {string} today
 */
export function relativeDay(date, today) {
  const n = daysBetween(today, date)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}

/** @param {number} n */
function pad(n) {
  return String(n).padStart(2, '0')
}
