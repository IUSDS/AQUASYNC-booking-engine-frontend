import { formatMoney, money } from '../../../domain/money'
import { formatCalendarDate, formatClock, formatDate, formatTime } from '../../../domain/time'

/**
 * How report figures read on screen and in exports. The service sends money
 * in cents (bookings by customer aside, which the screen turns back into
 * cents first) and a currency that is null when a window has no data.
 */

/** "$1,250" — or "$1,250.00" with `exact`. @param {number | null | undefined} cents @param {string | null} [currency] @param {boolean} [exact] */
export const $ = (cents, currency, exact = false) => formatMoney(money(Number(cents ?? 0) || 0, currency || 'usd'), { cents: exact })

/** An axis tick: "$0", "$500", "$12K", "$1.2M". @param {number} cents */
export function axis$(cents) {
  const v = cents / 100
  const a = Math.abs(v)
  const sign = v < 0 ? '−' : ''
  if (a >= 1e6) return `${sign}$${Number((a / 1e6).toFixed(a >= 1e7 ? 0 : 1))}M`
  if (a >= 1e4) return `${sign}$${Number((a / 1e3).toFixed(0))}K`
  if (a >= 1e3) return `${sign}$${Number((a / 1e3).toFixed(1))}K`
  return `${sign}$${Number(a.toFixed(a < 10 && a % 1 ? 2 : 0))}`
}

/** @param {number | null | undefined} n */
export const num = (n) => Number(n ?? 0).toLocaleString('en-US')

/** "1 booking", "3 bookings". @param {number | null | undefined} n @param {string} word @param {string} [plural] */
export const count = (n, word, plural = `${word}s`) => `${num(n)} ${Number(n) === 1 ? word : plural}`

/** Cents for a CSV cell, in units: "1250.00". @param {number | null | undefined} cents */
export const csv$ = (cents) => (Number(cents ?? 0) / 100).toFixed(2)

/** Whole units (bookings by user) back to cents, never drifting by a rounding step. @param {number | null | undefined} units */
export const cents = (units) => Math.round(Number(units ?? 0) * 100)

/** "Oct 5, 2026 – Nov 3, 2026", or "All dates" for an unbounded window. @param {string | null | undefined} from @param {string | null | undefined} to */
export function rangeText(from, to) {
  if (!from || !to) return 'All dates'
  if (from === to) return formatCalendarDate(from, 'medium')
  return `${formatCalendarDate(from, 'medium')} – ${formatCalendarDate(to, 'medium')}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A bucket key for an axis: "2026-08-14" → "Aug 14", "2026-08" → "Aug ’26". @param {string} bucket */
export function bucketShort(bucket) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(bucket)) return formatCalendarDate(bucket)
  if (/^\d{4}-\d{2}$/.test(bucket)) return `${MONTHS[Number(bucket.slice(5, 7)) - 1]} ’${bucket.slice(2, 4)}`
  return bucket
}

/** A bucket key in full: "Aug 14, 2026", "August 2026". @param {string} bucket */
export function bucketLong(bucket) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(bucket)) return formatCalendarDate(bucket, 'medium')
  if (/^\d{4}-\d{2}$/.test(bucket)) return formatCalendarDate(`${bucket}-01`, 'month')
  return bucket
}

/** A service timestamp as a date in the company's zone: "Nov 13, 2026". @param {string | null | undefined} iso @param {string} timeZone */
export const dateOf = (iso, timeZone) => (iso ? formatDate(iso, timeZone, 'medium') : '—')

/** "Nov 13, 2026 · 10:00 AM". @param {string | null | undefined} iso @param {string} timeZone */
export const dateTimeOf = (iso, timeZone) => (iso ? `${formatDate(iso, timeZone, 'medium')} · ${formatTime(iso, timeZone)}` : '—')

/** The service's statuses — booking, crew assignment, payment, payout — in words the status badge knows. */
export const STATUS_WORDS = {
  hold: 'Hold',
  confirmed: 'Confirmed',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  proposed: 'Proposed',
  offered: 'Offered',
  accepted: 'Accepted',
  declined: 'Declined',
  released: 'Released',
  unpaid: 'Unpaid',
  partially_paid: 'Part paid',
  paid: 'Paid in full',
  overpaid: 'Overpaid',
  pending: 'Awaiting signature',
  pending_deposit: 'Deposit not paid',
  partial_payment: 'Part paid',
  recorded: 'Recorded',
  voided: 'Voided',
}

/** "New York time" for "America/New_York" — the zone a report's dates are read in. @param {string | null | undefined} tz */
export function zoneText(tz) {
  if (!tz) return ''
  if (tz === 'UTC' || tz === 'Etc/UTC') return 'UTC'
  return `${tz.split('/').at(-1)?.replaceAll('_', ' ')} time`
}

/** " · dates in New York time", when a report's answer names its zone. @param {any} data */
export const zoneNote = (data) => (data?.timezone ? ` · dates in ${zoneText(data.timezone)}` : '')

const LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/

/**
 * A departure's date and time on the boat's clock. The service's `*_local`
 * fields already are ("2026-09-11T10:00:00-04:00"), so they're read as
 * written; without one, the instant is shown in the zone given.
 *
 * @param {string | null | undefined} local
 * @param {string | null | undefined} iso
 * @param {string} tz
 */
export function localWhen(local, iso, tz) {
  const m = LOCAL.exec(local ?? '')
  if (m) return `${formatCalendarDate(m[1], 'medium')} · ${formatClock(m[2])}`
  return dateTimeOf(iso, tz)
}

/** The date alone, the same way. @param {string | null | undefined} local @param {string | null | undefined} iso @param {string} tz */
export function localDay(local, iso, tz) {
  const m = LOCAL.exec(local ?? '')
  return m ? formatCalendarDate(m[1], 'medium') : dateOf(iso, tz)
}

/** "12.5%" — a percentage the service sends as a number. @param {number | null | undefined} n */
export const pct = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? '—' : `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`)

/**
 * The first list a report sends under any of the names it might use. Field
 * names the reports document doesn't spell out are read this way.
 *
 * @param {any} data
 * @param {string[]} names
 * @returns {any[]}
 */
export function listOf(data, names) {
  for (const n of names) if (Array.isArray(data?.[n])) return data[n]
  return Array.isArray(data) ? data : []
}

/**
 * The first of several possible fields that is there.
 *
 * @param {any} row
 * @param {string[]} names
 */
export function field(row, names) {
  for (const n of names) if (row?.[n] !== undefined) return row[n]
  return undefined
}

/**
 * Whether a refusal is the service asking for a currency: a window holding
 * two is refused (400) until `currency=` names one.
 *
 * @param {import('../../../api/http').HttpFailure | null | undefined} f
 */
export const needsCurrency = (f) => Boolean(f && f.status === 400 && (/CURRENC/i.test(f.code ?? '') || /currenc/i.test(f.error ?? '')))

const COMMON_CURRENCIES = ['usd', 'eur', 'gbp', 'cad', 'aud', 'mxn']

/**
 * The currencies to offer: the ones the refusal names, else the common ones.
 *
 * @param {import('../../../api/http').HttpFailure} f
 */
export function currenciesIn(f) {
  const p = /** @type {Record<string, any>} */ (f.problem ?? {})
  const named = field(p, ['currencies', 'available_currencies', 'options'])
  if (Array.isArray(named) && named.length) return named.map((c) => String(c).toLowerCase())
  const inText = [...new Set((f.error.match(/\b[A-Z]{3}\b/g) ?? []).map((c) => c.toLowerCase()))]
  return inText.length > 1 ? inText : COMMON_CURRENCIES
}

/**
 * The line under the filters says how cancelled bookings were treated: each
 * report has its rule (`filters.cancelled_rule`), and a status filter
 * overrides it.
 *
 * @param {any} data
 * @param {string} [otherwise] said when the answer doesn't say
 */
export function cancelledText(data, otherwise = '') {
  const f = data?.filters ?? {}
  const asked = [f.status ?? []].flat().filter(Boolean)
  if (asked.length) return `status: ${asked.map((x) => statusWord(x).toLowerCase()).join(', ')}`
  const rule = String(f.cancelled_rule ?? '')
  if (/exclu|left|out/.test(rule)) return 'cancelled left out'
  if (/count/.test(rule)) return 'cancelled counted, earning nothing'
  if (/inclu/.test(rule)) return 'cancelled included'
  if (/never/.test(rule)) return 'cancelled never owe'
  return otherwise
}

/** @param {string | null | undefined} status */
export const statusWord = (status) => STATUS_WORDS[/** @type {keyof typeof STATUS_WORDS} */ (status ?? '')] ?? String(status ?? '—').replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())

/** A CSV file name that says which report and which dates. @param {string} name @param {string | null | undefined} from @param {string | null | undefined} to */
export const fileName = (name, from, to) => `aquasync-${name}-${from && to ? `${from}-to-${to}` : 'all-dates'}.csv`
