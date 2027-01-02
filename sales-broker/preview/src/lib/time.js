/**
 * Every date in the preview is a Miami wall-clock string ("2027-01-15T17:00"),
 * read as if it were UTC, so it shows the same on any computer.
 */
const ms = (/** @type {string} */ s) => Date.parse(`${s.length === 10 ? `${s}T00:00` : s.slice(0, 16)}Z`)
const fmt = (/** @type {Intl.DateTimeFormatOptions} */ o) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o })
const DAY = 86400000

const F = {
  day: fmt({ weekday: 'long', month: 'long', day: 'numeric' }),
  short: fmt({ month: 'short', day: 'numeric' }),
  wd: fmt({ weekday: 'short', month: 'short', day: 'numeric' }),
  full: fmt({ month: 'short', day: 'numeric', year: 'numeric' }),
  time: fmt({ hour: 'numeric', minute: '2-digit' }),
  month: fmt({ month: 'long', year: 'numeric' }),
  weekday: fmt({ weekday: 'short' }),
}

export const dayLong = (/** @type {string} */ s) => F.day.format(ms(s))
export const dayShort = (/** @type {string} */ s) => F.short.format(ms(s))
export const dayWd = (/** @type {string} */ s) => F.wd.format(ms(s))
export const dayFull = (/** @type {string} */ s) => F.full.format(ms(s))
export const clock = (/** @type {string} */ s) => F.time.format(ms(s)).toLowerCase()
export const monthName = (/** @type {string} */ s) => F.month.format(ms(s))
export const weekday = (/** @type {string} */ s) => F.weekday.format(ms(s))
export const dateOf = (/** @type {string} */ s) => s.slice(0, 10)
export const dowOf = (/** @type {string} */ s) => new Date(ms(s)).getUTCDay()
export const stamp = (/** @type {string} */ s) => `${dayShort(s)}, ${clock(s)}`

export const addDays = (/** @type {string} */ s, /** @type {number} */ n) => {
  const iso = new Date(ms(s) + n * DAY).toISOString()
  return s.length === 10 ? iso.slice(0, 10) : iso.slice(0, 16)
}
export const addMins = (/** @type {string} */ s, /** @type {number} */ n) => new Date(ms(s) + n * 60000).toISOString().slice(0, 16)
export const minsBetween = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((ms(b) - ms(a)) / 60000)
export const daysBetween = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((ms(dateOf(b)) - ms(dateOf(a))) / DAY)
export const hourOf = (/** @type {string} */ s) => Number(s.slice(11, 13)) + Number(s.slice(14, 16)) / 60

/** "6 minutes", "3 hours", "2 days". */
export function span(/** @type {number} */ mins) {
  const plural = (/** @type {number} */ n, /** @type {string} */ w) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (mins < 60) return plural(Math.max(1, mins), 'minute')
  if (mins < 1440) return plural(Math.round(mins / 60), 'hour')
  return plural(Math.round(mins / 1440), 'day')
}

/** "today", "tomorrow", "in 3 days", "2 days ago". */
export function relDay(/** @type {string} */ now, /** @type {string} */ s) {
  const d = daysBetween(now, s)
  if (d === 0) return 'today'
  if (d === 1) return 'tomorrow'
  if (d === -1) return 'yesterday'
  return d > 0 ? `in ${d} days` : `${-d} days ago`
}

/** Federal holidays that fall inside the preview's dates. */
export const HOLIDAYS = { '2026-12-25': 'Christmas Day', '2027-01-01': 'New Year’s Day', '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': 'Presidents’ Day' }
const isBusiness = (/** @type {string} */ d) => ![0, 6].includes(dowOf(d)) && !(d in HOLIDAYS)

/** The date `n` business days after `s`, skipping weekends and federal holidays. */
export function addBusinessDays(/** @type {string} */ s, /** @type {number} */ n) {
  let d = dateOf(s)
  while (n > 0) {
    d = addDays(d, 1)
    if (isBusiness(d)) n -= 1
  }
  return d
}
/** `n` calendar days on, moved forward off a weekend or holiday. */
export function addCalendarDays(/** @type {string} */ s, /** @type {number} */ n) {
  let d = addDays(dateOf(s), n)
  while (!isBusiness(d)) d = addDays(d, 1)
  return d
}
