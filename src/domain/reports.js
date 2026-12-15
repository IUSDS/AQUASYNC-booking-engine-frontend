import { lookup } from './bookings'
import { addDays, daysBetween, localDate } from './time'

/**
 * Reports & insights. The figures come from the booking service's report
 * endpoints (`/v2/admin/reports/*`, api/reports.js) — this file holds what
 * the screen needs around them: the date-range vocabularies the endpoints
 * speak, how a preset resolves to dates, the filters and choices the reports
 * take, and the two reports the
 * service has no endpoint for (occupancy and quote conversion), which are
 * worked out from the console's own records.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 */

/** Every preset any report family offers, as the filter's Quick range shows it. */
export const PRESET_LABELS = {
  all: 'All dates',
  today: 'Today',
  last_3_days: 'Last 3 days',
  last_7_days: 'Last 7 days',
  last_10_days: 'Last 10 days',
  last_30_days: 'Last 30 days',
  this_week: 'This week',
  last_week: 'Last week',
  this_month: 'This month',
  last_month: 'Last month',
  last_3_months: 'Last 3 months',
  last_6_months: 'Last 6 months',
  this_quarter: 'This quarter',
  this_year: 'This year',
  last_year: 'Last year',
}

/**
 * The service's preset lists. The Performance reports, customer types and the
 * overview speak `period`; Operations, contacts, booking sources and payouts
 * speak `report`, which adds "all" and "last 10 days"; unsigned documents
 * `simple`, which has "all" and no future; payment reconciliation
 * `accounting`, the only one with whole previous months. A preset outside a
 * report's list is refused, so it is sent as the dates it stands for instead.
 *
 * The overview, unsigned documents and payment reconciliation weren't rebuilt
 * in November 2026 and still read UTC days; every other report reads its
 * window in the company's time zone.
 *
 * `fallback` is the family's default. Each rebuilt report has its own
 * (`REPORT_DEFAULTS`), which the screen passes to `windowFor`.
 *
 * @type {Record<'report' | 'period' | 'simple' | 'accounting', { presets: (keyof typeof PRESET_LABELS)[], fallback: keyof typeof PRESET_LABELS }>}
 */
export const FAMILIES = {
  report: {
    presets: ['all', 'today', 'last_3_days', 'last_7_days', 'last_10_days', 'last_30_days', 'this_week', 'last_week', 'this_month', 'last_month', 'this_quarter', 'this_year', 'last_year'],
    fallback: 'last_30_days',
  },
  period: {
    presets: ['today', 'last_3_days', 'last_7_days', 'last_30_days', 'this_week', 'last_week', 'this_month', 'last_month', 'this_quarter', 'this_year', 'last_year'],
    fallback: 'last_30_days',
  },
  simple: { presets: ['all', 'last_7_days', 'last_week', 'last_10_days', 'last_month'], fallback: 'all' },
  accounting: {
    presets: ['all', 'last_3_days', 'last_7_days', 'last_10_days', 'last_30_days', 'last_month', 'last_3_months', 'last_6_months', 'last_year'],
    fallback: 'all',
  },
}

/**
 * The window a rebuilt report reads when none is asked for — the service's
 * own defaults (reports document §6.5).
 *
 * @type {Record<string, keyof typeof PRESET_LABELS>}
 */
export const REPORT_DEFAULTS = {
  bookings: 'last_30_days',
  sales: 'last_30_days',
  'bookings-by-item': 'last_30_days',
  'sales-by-item': 'last_30_days',
  'bookings-by-user': 'last_30_days',
  'sales-by-user': 'last_30_days',
  'bookings-by-customer': 'last_30_days',
  'booking-details': 'last_30_days',
  crew: 'last_30_days',
  'booking-sources': 'last_30_days',
  'customer-types': 'last_30_days',
  payouts: 'last_30_days',
  'resource-usage': 'this_month',
  'cancelled-bookings': 'all',
  'underpaid-bookings': 'all',
  'crew-payments': 'all',
  contacts: 'all',
}

/**
 * The rebuilt reports that need a range with a beginning: no "all", and no
 * "last 10 days". They're read by day or month, or (customer types) compare
 * with what came before the range.
 */
const DATED = new Set(['bookings', 'sales', 'bookings-by-item', 'sales-by-item', 'bookings-by-user', 'sales-by-user', 'bookings-by-customer', 'customer-types'])

/** The preset list a rebuilt report takes. @param {string} report @returns {'period' | 'report'} */
export const familyOf = (report) => (DATED.has(report) ? 'period' : 'report')

/** "The last N days, today included." */
const ROLLING = { today: 1, last_3_days: 3, last_7_days: 7, last_10_days: 10, last_30_days: 30 }

/** @param {string} date @param {number} months */
function monthStart(date, months = 0) {
  const index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`
}

/** Monday of the ISO week. @param {string} date */
function monday(date) {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay()
  return addDays(date, -((dow + 6) % 7))
}

/**
 * The dates a preset covers, inclusive at both ends — the service's own
 * reading of each (utils/report_util.py): weeks start on Monday, "last
 * month" is the whole previous calendar month, "last 3 months" the three
 * before the running one. Null for "all", which has no bounds at all.
 *
 * @param {keyof typeof PRESET_LABELS} preset
 * @param {string} today YYYY-MM-DD, the service's (UTC) date
 * @returns {{ from: string, to: string } | null}
 */
export function resolveRange(preset, today) {
  if (preset === 'all') return null
  if (preset in ROLLING) return { from: addDays(today, 1 - ROLLING[/** @type {keyof typeof ROLLING} */ (preset)]), to: today }
  if (preset === 'this_week') return { from: monday(today), to: addDays(monday(today), 6) }
  if (preset === 'last_week') return { from: addDays(monday(today), -7), to: addDays(monday(today), -1) }
  if (preset === 'this_month') return { from: monthStart(today), to: addDays(monthStart(today, 1), -1) }
  if (preset === 'last_month') return { from: monthStart(today, -1), to: addDays(monthStart(today), -1) }
  if (preset === 'last_3_months') return { from: monthStart(today, -3), to: addDays(monthStart(today), -1) }
  if (preset === 'last_6_months') return { from: monthStart(today, -6), to: addDays(monthStart(today), -1) }
  if (preset === 'this_quarter') {
    const m = Number(today.slice(5, 7))
    const first = `${today.slice(0, 4)}-${String(m - ((m - 1) % 3)).padStart(2, '0')}-01`
    return { from: first, to: addDays(monthStart(first, 3), -1) }
  }
  const year = Number(today.slice(0, 4)) - (preset === 'last_year' ? 1 : 0)
  return { from: `${year}-01-01`, to: `${year}-12-31` }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * What a report is asked for, from the filters in the URL: the family's own
 * preset when it has it, else the dates the preset stands for, else the
 * family's default. A custom range wins over everything, as it does in the
 * service.
 *
 * @param {keyof typeof FAMILIES} family
 * @param {{ range: string, from: string, to: string }} filters
 * @param {string} today
 * @param {keyof typeof PRESET_LABELS} [fallback] the report's own default, when it isn't the family's
 * @returns {{ period: string } | { from: string, to: string }}
 */
export function windowFor(family, { range, from, to }, today, fallback) {
  if (range === 'custom' && DATE.test(from) && DATE.test(to) && from <= to) return { from, to }
  const f = FAMILIES[family]
  if (f.presets.includes(/** @type {keyof typeof PRESET_LABELS} */ (range))) return { period: range }
  if (range in PRESET_LABELS && range !== 'all') {
    const r = resolveRange(/** @type {keyof typeof PRESET_LABELS} */ (range), today)
    if (r) return r
  }
  return { period: fallback && f.presets.includes(fallback) ? fallback : f.fallback }
}

/**
 * The filters every rebuilt report takes, as query parameters (reports
 * document §5.1): a yacht, booking statuses (repeatable — they override the
 * report's own rule for cancelled bookings), where the booking came from, who
 * made it, and the currency. Empty ones are left out.
 *
 * @param {{ yacht?: string, status?: string[], source?: string, user?: string, currency?: string }} f
 */
export function commonQuery({ yacht = '', status = [], source = '', user = '', currency = '' }) {
  return {
    ...(yacht ? { yacht_id: yacht } : {}),
    ...(status.length ? { status } : {}),
    ...(source ? { source } : {}),
    ...(user ? { user_id: user } : {}),
    ...(currency ? { currency: currency.toLowerCase() } : {}),
  }
}

/**
 * A window as query parameters. The overview, bookings, sales and by-item
 * reports name a custom range `from`/`to`; every other report
 * `start_date`/`end_date`.
 *
 * @param {{ period: string } | { from: string, to: string }} w
 * @param {'from' | 'start_date'} [style]
 */
export function windowQuery(w, style = 'from') {
  if ('period' in w) return { period: w.period }
  return style === 'from' ? { from: w.from, to: w.to } : { start_date: w.from, end_date: w.to }
}

/** Today's date as the service sees it: the UTC calendar date. */
export const serviceToday = () => new Date().toISOString().slice(0, 10)

/** Which date the overview and bookings report count a booking on. */
export const BASES = { created: 'Booking date', departure: 'Trip date' }

/** Which booking date the by-item reports filter on. */
export const REPORT_ON = { created: 'Booking date', availability: 'Trip date', cancelled: 'Cancellation date', last_booked: 'Last booked (latest move)' }

/** The 23 ways the by-item reports can divide their rows. */
export const GROUPINGS = (() => {
  const fields = { created: 'Booking', availability: 'Trip', cancelled: 'Cancellation' }
  const grains = { date: 'date', day: 'day', week: 'week', month: 'month', year: 'year', hour: 'date and hour', time: 'hour of day' }
  /** @type {{ group: string, options: { value: string, label: string }[] }[]} */
  const out = Object.entries(fields).map(([field, word]) => ({
    group: `By ${word.toLowerCase()} date`,
    options: Object.entries(grains).map(([grain, g]) => ({ value: `${field}_${grain}`, label: `${word} ${g}` })),
  }))
  out.push({
    group: 'Other',
    options: [
      { value: 'availability_status', label: 'Departure status' },
      { value: 'rebooking', label: 'Rebooked or original' },
    ],
  })
  return out
})()

/** @param {string} value */
export const groupingLabel = (value) => GROUPINGS.flatMap((g) => g.options).find((o) => o.value === value)?.label ?? value

/** The booking statuses the service keeps, for the status filter. */
export const BOOKING_STATUSES = { hold: 'On hold', confirmed: 'Confirmed', in_progress: 'Under way', completed: 'Completed', cancelled: 'Cancelled' }

/**
 * Where a booking came from: the service's `source`. "admin" is its default
 * for a booking made through it — by staff in the console.
 */
export const SOURCES = { widget: 'Booking widget', website: 'Website', admin: 'Staff (console)', phone: 'Phone', walk_in: 'Walk-in', partner: 'Partner' }

/** Who made a booking, as the by-user reports divide them. Online is never mixed with staff. */
export const SELLER_KINDS = { staff: 'Staff', online: 'Online', unattributed: 'Not recorded' }

/** Which date the rebuilt Operations reports filter on. */
export const DATE_ON = { created: 'Booking date', availability: 'Trip date' }

/** How far an underpaid booking has got with paying. */
export const PAYMENT_STAGES = { pending_deposit: 'Deposit not paid', partial_payment: 'Part paid', unpaid: 'Nothing paid' }

/** The two ways Customer types can sort customers — both worked out, none recorded. */
export const CLASSIFICATIONS = { new_returning: 'New or returning', business_individual: 'Business or individual' }

/** How Booking sources divides its rows. */
export const SOURCE_GROUPS = { channel: 'Online or direct', source: 'Each source', widget: 'Each booking widget' }

/**
 * A payout's state on record. One typed in here is paid — it's on the
 * provider's statement. A voided one leaves the report altogether.
 */
export const PAYOUT_STATUSES = { paid: 'Paid', pending: 'Pending', failed: 'Failed' }

/** Payment providers a payout can come from. No provider is connected; staff type each payout in from its statement. */
export const PROVIDERS = { stripe: 'Stripe', square: 'Square', paypal: 'PayPal', adyen: 'Adyen', bank: 'Bank transfer', other: 'Other' }

/** Why a booking was cancelled, in the service's vocabulary. */
export const CANCEL_REASONS = {
  customer_request: 'Customer asked',
  weather: 'Weather',
  operational_issue: 'Operational issue',
  yacht_unavailable: 'Yacht unavailable',
  schedule_conflict: 'Schedule conflict',
  duplicate_booking: 'Booked twice',
  other: 'Other',
}

/* ---------------------------------------------------------------------------
   Worked out here — the service has no endpoint for these.
--------------------------------------------------------------------------- */

/** A hull's sellable day, for occupancy: 8:00 to 20:00. */
export const OPERATING_HOURS = 12

/** Bookings that went ahead (or will): their price is revenue. A no-show was paid for. */
const WENT_AHEAD = new Set(['confirmed', 'checked_in', 'in_progress', 'completed', 'no_show'])

/**
 * The days in [from, to] a window covers.
 *
 * @param {{ from: string, to: string }} w
 * @param {string} from
 * @param {string} to
 */
function overlapDays(w, from, to) {
  const a = w.from > from ? w.from : from
  const b = w.to < to ? w.to : to
  return a > b ? 0 : daysBetween(a, b) + 1
}

/**
 * Occupancy and downtime by vessel (Screen 33): of the hours a hull could
 * sell — its sellable day, less days it was in maintenance or blacked out —
 * how many it sailed, how full it was, and why it was down.
 *
 * @param {State} s
 * @param {{ from: string, to: string, fleet?: string }} scope
 */
export function occupancyReport(s, { from, to, fleet = '' }) {
  const days = daysBetween(from, to) + 1
  return [...lookup(s).yachtList]
    .filter((y) => y.status !== 'retired' && y.status !== 'draft' && (!fleet || y.fleetId === fleet))
    .map((y) => {
      const maint = s.maintenance.filter((m) => m.yachtId === y.id && m.blocksBookings && m.status !== 'cancelled').map((m) => ({ days: overlapDays(m, from, to), why: m.reason }))
      const black = s.blackouts.filter((x) => x.status === 'active' && x.yachtIds.includes(y.id)).map((x) => ({ days: overlapDays(x, from, to), why: x.name }))
      const down = [...maint, ...black].filter((x) => x.days > 0)
      const downDays = Math.min(days, down.reduce((n, x) => n + x.days, 0))
      const trips = s.bookings.filter((b) => b.yachtId === y.id && WENT_AHEAD.has(b.status) && localDate(b.starts_at, b.timezone) >= from && localDate(b.starts_at, b.timezone) <= to)
      const hours = trips.reduce((n, b) => n + (Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 3600000, 0)
      const available = (days - downDays) * OPERATING_HOURS
      const seats = trips.length * y.capacity
      const guests = trips.reduce((n, b) => n + b.guests.length, 0)
      return {
        yacht: y,
        trips: trips.length,
        hours: Math.round(hours * 10) / 10,
        available,
        utilisation: available ? Math.round((hours / available) * 100) : 0,
        load: seats ? Math.round((guests / seats) * 100) : 0,
        downDays,
        down,
      }
    })
}

/**
 * How many quotes become bookings (Screen 33). A re-quote supersedes the
 * first quote rather than losing it, so superseded quotes are counted apart
 * and left out of the rate; open quotes haven't been decided yet.
 *
 * @param {State} s
 * @param {{ from: string, to: string, fleet?: string }} scope
 */
export function conversionReport(s, { from, to, fleet = '' }) {
  const l = lookup(s)
  const quotes = s.bookings.filter((b) => {
    if (!b.quote) return false
    const sent = b.quote.sentAt ? localDate(b.quote.sentAt, b.timezone) : localDate(b.bookedAt, b.timezone)
    if (sent < from || sent > to) return false
    return !fleet || l.yachts.get(b.yachtId)?.fleetId === fleet
  })
  const today = s.workspace.today
  const state = (/** @type {Booking} */ b) => {
    const q = /** @type {NonNullable<Booking['quote']>} */ (b.quote)
    if (q.state === 'accepted') return 'accepted'
    if (q.state === 'superseded') return 'superseded'
    if (q.state === 'expired' || q.expiresOn < today) return 'expired'
    return 'open'
  }
  const count = (/** @type {string} */ k) => quotes.filter((b) => state(b) === k)
  const accepted = count('accepted')
  const expired = count('expired')
  const decided = accepted.length + expired.length
  const days = accepted.map((b) => (b.quote?.sentAt ? daysBetween(localDate(b.quote.sentAt, b.timezone), localDate(b.bookedAt, b.timezone)) : 0))
  return {
    sent: quotes.length,
    accepted: accepted.length,
    expired: expired.length,
    superseded: count('superseded').length,
    open: count('open').length,
    rate: decided ? Math.round((accepted.length / decided) * 100) : null,
    value: quotes.filter((b) => state(b) !== 'superseded').reduce((n, b) => n + b.price.total.amount_cents, 0),
    won: accepted.reduce((n, b) => n + b.price.total.amount_cents, 0),
    daysToAccept: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
    quotes: quotes.map((b) => ({ booking: b, state: state(b) })),
  }
}
