import { isCaptured, lookup } from './bookings'
import { money } from './money'
import { expectedPayouts } from './payments'
import { refundPreview } from './policy'
import { holdWindow, usableOn } from './resources'
import { localDate, localTime, zonedInstant } from './time'
import { FAMILIES, REPORT_DEFAULTS, familyOf, resolveRange } from './reports'

/**
 * The booking service's report endpoints, answered from the sample workspace.
 *
 * Connected, `/v2/admin/reports/*` answers (api/reports.js). On the sample
 * workspace there is no service, so the same questions are answered here, in
 * the same shape and by the same rules: one screen serves both, and the e2e
 * suite drives it. The console's bookings are read the way the service keeps
 * them — five statuses, money in cents, "paid" as payments less refunds.
 *
 * Two generations of report live here. The ones rebuilt in November 2026
 * (reports document, Part II) share one frame: the window is read in the
 * company's time zone, the common filters (`yacht_id`, `status`, `source`,
 * `user_id`, `currency`) mean the same everywhere, each report has one rule
 * for cancelled bookings that `status` overrides, two currencies are never
 * added (400 until `currency=` is given), and `limit`/`offset` page the rows
 * while `summary` covers all of them. Every answer carries `report`,
 * `period`, `from`, `to`, `timezone`, `currency`, `filters` and
 * `pagination`. The overview, unsigned documents and payment reconciliation
 * weren't rebuilt: they still read UTC days and take no filters.
 *
 * The field names are the service's own, read from its code in December 2026
 * (app/modules/reports), so a screen that works here works connected.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {Record<string, any>} Query
 */

/** Console status → the service's. Quotes, lapsed checkouts and the original of a rebooking aren't bookings there. */
const STATUS = {
  held: 'hold',
  pending_payment: 'hold',
  confirmed: 'confirmed',
  checked_in: 'in_progress',
  in_progress: 'in_progress',
  completed: 'completed',
  no_show: 'completed',
  cancelled_by_customer: 'cancelled',
  cancelled_by_operator: 'cancelled',
}
const LIVE = new Set(['hold', 'confirmed', 'in_progress'])
const STATUSES = ['hold', 'confirmed', 'in_progress', 'completed', 'cancelled']
const REASON = { customer: 'customer_request', operator_weather: 'weather', operator: 'operational_issue' }

/** Console channel → the service's `source`. Its own default, for a booking made through it, is "admin". */
const SOURCE = { website: 'website', widget: 'widget', phone: 'phone', walk_in: 'walk_in', partner: 'partner' }

/** Channels a guest books through themselves: online. */
const ONLINE = new Set(['website', 'widget'])

export const ITEM_COLUMNS = [
  { value: 'booking_count', label: '# of Bookings' },
  { value: 'cancelled_count', label: '# Cancelled' },
  { value: 'pax_count', label: '# of Pax' },
  { value: 'subtotal_cents', label: 'Subtotal' },
  { value: 'total_tax_cents', label: 'Total Tax' },
  { value: 'tax_paid_cents', label: 'Tax' },
  { value: 'total_paid_cents', label: 'Total Paid' },
  { value: 'total_paid_after_processing_cents', label: 'Total Paid After Processing' },
  { value: 'processing_fees_cents', label: 'Processing Fees' },
]

export const SALES_ITEM_COLUMNS = [
  { value: 'gross_cents', label: 'Gross' },
  { value: 'processing_fees_cents', label: 'Processing Fees' },
  { value: 'net_payment_cents', label: 'Net Payment' },
  { value: 'gross_payment_cents', label: 'Gross Payment' },
  { value: 'payment_processing_fees_cents', label: 'Payment Processing Fees' },
  { value: 'payment_net_cents', label: 'Payment Net' },
  { value: 'refund_gross_cents', label: 'Refund Gross' },
  { value: 'refund_processing_fee_cents', label: 'Refund Processing Fee' },
  { value: 'refund_net_cents', label: 'Refund Net' },
  { value: 'subtotal_paid_cents', label: 'Subtotal Paid' },
  { value: 'tax_cents', label: 'Tax' },
  { value: 'total_tax_paid_cents', label: 'Total Tax Paid' },
  { value: 'payment_and_refund_count', label: 'Payment and Refund Count' },
  { value: 'payment_count', label: 'Payment Count' },
  { value: 'refund_count', label: 'Refund Count' },
]

export const UNDERPAID_COLUMNS = [
  { value: 'payment_stage', label: 'Payment Stage' },
  { value: 'deposit_due_cents', label: 'Deposit Due' },
  { value: 'deposit_outstanding_cents', label: 'Deposit Outstanding' },
  { value: 'processing_fees_cents', label: 'Processing Fees' },
  { value: 'party_size', label: 'Pax Count' },
  { value: 'starts_at', label: 'Departure Date' },
  { value: 'created_at', label: 'Booking Date' },
  { value: 'status', label: 'Status' },
  { value: 'currency', label: 'Currency' },
]

export const CANCELLED_COLUMNS = [
  { value: 'starts_at', label: 'Departure Date' },
  { value: 'created_at', label: 'Booking Date' },
  { value: 'cancelled_at', label: 'Cancelled On' },
  { value: 'cancellation_reason', label: 'Cancellation Reason' },
  { value: 'cancellation_note', label: 'Cancellation Note' },
  { value: 'party_size', label: 'Pax Count' },
  { value: 'booking_total_cents', label: 'Booking Total' },
  { value: 'paid_cents', label: 'Paid' },
  { value: 'cancellation_fee_cents', label: 'Cancellation Fee' },
  { value: 'refund_due_cents', label: 'Refund Due' },
  { value: 'refunded_cents', label: 'Refunded' },
  { value: 'refund_outstanding_cents', label: 'Refund Still Owed' },
  { value: 'retained_cents', label: 'Retained' },
  { value: 'currency', label: 'Currency' },
]

/**
 * A request the service would refuse, with the status, code and per-field
 * messages it would send. api/reports.js turns it into the `{ ok: false }`
 * result a connected call gives.
 */
export class Refusal extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {{ fields?: Record<string, string>, problem?: Record<string, any> }} [extra]
   */
  constructor(status, code, message, extra = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fields = extra.fields
    this.problem = extra.problem
  }
}

/** A 422 on one field. @param {string} field @param {string} message */
const invalid = (field, message) => new Refusal(422, 'VALIDATION_FAILED', `Check ${field.replaceAll('_', ' ')}: ${message}.`, { fields: { [field]: message } })

/** @param {unknown} value @param {string} field @param {readonly string[]} allowed */
function oneOf(value, field, allowed) {
  if (value === undefined || value === null || value === '') return null
  if (!allowed.includes(String(value))) throw invalid(field, `must be one of ${allowed.join(', ')}`)
  return String(value)
}

/** @param {string | null | undefined} iso */
const utc = (iso) => (iso ? new Date(iso).toISOString() : null)
/** @param {string | null | undefined} iso */
const day = (iso) => utc(iso)?.slice(0, 10) ?? null
/** @param {number[]} xs */
const sum = (xs) => xs.reduce((n, x) => n + x, 0)

/**
 * @template T
 * @param {T[]} list
 * @param {(x: T) => string} key
 */
function groupBy(list, key) {
  /** @type {Map<string, T[]>} */
  const m = new Map()
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x])
  return m
}
/** The service writes timestamps with an offset. @param {string | null} iso */
const out = (iso) => (iso ? iso.replace(/\.\d+Z$|Z$/, (m) => (m === 'Z' ? '+00:00' : `${m.slice(0, -1)}+00:00`)) : null)

/**
 * An instant as the company's wall clock, with its offset — the service's
 * `*_local` fields: "2026-09-11T10:00:00-04:00".
 *
 * @param {string | null | undefined} iso
 * @param {string} tz
 */
function localIso(iso, tz) {
  if (!iso) return null
  const date = localDate(iso, tz)
  const time = localTime(iso, tz)
  const offset = Math.round((Date.parse(`${date}T${time}:00Z`) - Math.floor(Date.parse(iso) / 60000) * 60000) / 60000)
  const a = Math.abs(offset)
  return `${date}T${time}:00${offset < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`
}

/** "2026-09-11T10:00" on the company's clock, for buckets. @param {string | null | undefined} iso @param {string} tz */
const stamp = (iso, tz) => (iso ? `${localDate(iso, tz)}T${localTime(iso, tz)}` : null)

/** @type {WeakMap<State, ReturnType<typeof readBookings>>} */
const cache = new WeakMap()

/** @param {State} s */
function rowsOf(s) {
  let rows = cache.get(s)
  if (!rows) {
    rows = readBookings(s)
    cache.set(s, rows)
  }
  return rows
}

/**
 * Who made a booking, the service's way (reports document §6.4): a guest
 * booking online is `online`; one made under a staff member's id is `staff`,
 * named by that id; anything else is `unattributed`. The sample workspace
 * knows the maker from the booking's first audit line.
 *
 * @param {State['bookings'][number]} b
 * @param {Map<string, { id: string }>} staffByName
 * @returns {{ kind: 'staff' | 'online' | 'unattributed', user: string | null }}
 */
function sellerOf(b, staffByName) {
  if (ONLINE.has(b.channel)) return { kind: 'online', user: null }
  const made = b.audit.find((a) => /^(Booking|Quote) created/.test(a.action)) ?? b.audit[0]
  const person = made ? staffByName.get(made.actor) : undefined
  return person ? { kind: 'staff', user: person.id } : { kind: 'unattributed', user: null }
}

/** What the service calls a seller: it has no staff list, so a staff member is their id. */
const SELLER_LABELS = { online: 'Online bookings', unattributed: 'Unattributed (no staff recorded)' }

/** A seller as the reports name one. @param {Row['seller']} x */
const sellerFields = (x) => ({ user_id: x.user, kind: x.kind, user: x.kind === 'staff' ? x.user : SELLER_LABELS[x.kind] })

/** @param {State} s */
function readBookings(s) {
  const l = lookup(s)
  const tz = s.workspace.timezone
  const staffByName = new Map(s.staff.map((u) => [u.name, u]))
  return s.bookings
    .filter((b) => b.status in STATUS)
    .map((b) => {
      const status = STATUS[/** @type {keyof typeof STATUS} */ (b.status)]
      const total = b.price.total.amount_cents
      const tax = sum(b.price.lines.filter((x) => x.kind === 'tax').map((x) => x.amount.amount_cents))
      const payments = b.payments.filter(isCaptured).map((p) => ({ id: p.id, at: utc(p.at), day: localDate(p.at, tz), amount: p.amount.amount_cents, fee: /** @type {any} */ (p).fee?.amount_cents ?? 0, method: p.method, reference: p.reference ?? null }))
      const refunds = b.refunds.map((r) => ({ id: r.id, at: utc(r.at), day: localDate(r.at, tz), amount: r.amount.amount_cents, fee: 0, reference: r.reference ?? null }))
      const yacht = l.yachts.get(b.yachtId)
      const tour = l.experiences.get(b.experienceId)
      const offering = l.offerings.get(b.offeringId)
      const customer = l.customers.get(b.customerId)
      const slot = s.slots.find((x) => x.offeringId === b.offeringId && x.starts_at === b.starts_at)
      const deposit = b.schedule?.[0]?.amount?.amount_cents ?? 0
      const cancelledAt = status === 'cancelled' ? (b.cancellation?.at ?? null) : null
      const at = { created: stamp(b.bookedAt, tz), availability: stamp(b.starts_at, tz), cancelled: stamp(cancelledAt, tz) }
      return {
        b,
        id: b.id,
        status,
        created: utc(b.bookedAt),
        starts: utc(b.starts_at),
        ends: utc(b.ends_at),
        cancelled: status === 'cancelled' ? utc(b.cancellation?.at) : null,
        reason: status === 'cancelled' ? (REASON[/** @type {keyof typeof REASON} */ (b.cancellation?.by)] ?? 'other') : null,
        note: status === 'cancelled' ? (b.cancellation?.reason ?? null) : null,
        total,
        tax,
        deposit: b.schedule?.length > 1 ? deposit : total,
        party: b.guests.length,
        payments,
        refunds,
        paidIn: sum(payments.map((p) => p.amount)),
        refunded: sum(refunds.map((r) => r.amount)),
        paid: sum(payments.map((p) => p.amount)) - sum(refunds.map((r) => r.amount)),
        fees: sum(payments.map((p) => p.fee)),
        currency: String(b.price.total.currency ?? 'usd').toLowerCase(),
        offeringId: b.offeringId,
        yachtId: b.yachtId,
        tourTypeId: b.experienceId,
        yacht: yacht?.name ?? b.yachtId,
        tour: tour?.name ?? b.experienceId,
        headline: offering?.headline || '',
        customerId: b.customerId,
        customer,
        customerName: b.contact?.name ?? customer?.name ?? b.customerId,
        customerEmail: b.contact?.email ?? customer?.email ?? null,
        customerPhone: b.contact?.phone ?? customer?.phone ?? null,
        slotStatus: slot?.status ?? 'none',
        departure: slot?.id ?? `${b.offeringId}@${b.starts_at}`,
        rebooked: Boolean(b.rebookedFrom),
        timezone: b.timezone,
        source: SOURCE[/** @type {keyof typeof SOURCE} */ (b.channel)] ?? 'admin',
        widgetId: /** @type {any} */ (b).widgetId ?? null,
        seller: sellerOf(b, staffByName),
        at,
        on: { created: at.created?.slice(0, 10) ?? null, availability: at.availability?.slice(0, 10) ?? null, cancelled: at.cancelled?.slice(0, 10) ?? null },
      }
    })
}

/** @typedef {ReturnType<typeof readBookings>[number]} Row */

/**
 * The window a query asks for, as the service resolves it: explicit dates
 * win (a missing end is today), else the preset, else the family's default.
 * Null bounds mean "all". The reports that weren't rebuilt.
 *
 * @param {keyof typeof FAMILIES} family
 * @param {Query} q
 * @param {string} today
 * @param {'from' | 'start_date'} style
 */
function windowOf(family, q, today, style) {
  const [a, b] = style === 'from' ? [q.from, q.to] : [q.start_date, q.end_date]
  if (a || b) {
    const from = a || today
    const to = b || today
    if (to < from) throw new RangeError('The end of the range must not be before its start.')
    return { from, to, label: 'custom' }
  }
  const period = q.period || FAMILIES[family].fallback
  const r = resolveRange(period, today)
  return { from: r?.from ?? null, to: r?.to ?? null, label: period }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * A rebuilt report's window: `from`/`to` (or the older `start_date`/
 * `end_date`) as inclusive local dates, else `period`, else the report's
 * default. Null bounds mean "all".
 *
 * @param {Query} q
 * @param {string} today the company's date
 * @param {string} report
 */
function span(q, today, report) {
  const a = q.from || q.start_date
  const b = q.to || q.end_date
  if (a || b) {
    const from = a || today
    const to = b || today
    if (!DATE.test(from)) throw invalid('from', 'use a date like 2026-09-01')
    if (!DATE.test(to)) throw invalid('to', 'use a date like 2026-09-30')
    if (to < from) throw new Refusal(400, 'VALIDATION_FAILED', 'The end of the range must not be before its start.')
    return { from, to, label: 'custom' }
  }
  const period = oneOf(q.period, 'period', FAMILIES[familyOf(report)].presets) ?? REPORT_DEFAULTS[report] ?? FAMILIES.report.fallback
  const r = resolveRange(/** @type {any} */ (period), today)
  return { from: r?.from ?? null, to: r?.to ?? null, label: period }
}

/** @param {string | null} ymd @param {{ from: string | null, to: string | null }} w */
const inSpan = (ymd, w) => w.from === null || (ymd !== null && ymd >= w.from && ymd <= /** @type {string} */ (w.to))

/** UTC day in a window — the reports that weren't rebuilt. @param {string | null} iso @param {{ from: string | null, to: string | null }} w */
const within = (iso, w) => {
  if (w.from === null) return true
  const d = day(iso)
  return d !== null && d >= w.from && d <= /** @type {string} */ (w.to)
}

/**
 * The common filters, checked.
 *
 * @param {Query} q
 */
function scopeOf(q) {
  const status = [q.status ?? []].flat().filter(Boolean).map(String)
  for (const x of status) if (!STATUSES.includes(x)) throw invalid('status', `must be one of ${STATUSES.join(', ')}`)
  return {
    yacht_id: q.yacht_id ? String(q.yacht_id) : null,
    status,
    source: q.source ? String(q.source) : null,
    user_id: q.user_id ? String(q.user_id) : null,
    currency: q.currency ? String(q.currency).toLowerCase() : null,
  }
}

/** @typedef {ReturnType<typeof scopeOf>} Scope */

/**
 * Each report's rule for cancelled bookings (reports document §6.3): left
 * out, included (their refunds are real money), counted without money, the
 * only ones, or never (cancelled owes nothing). `status` overrides it, except
 * where the report is about cancellations.
 *
 * @typedef {'excluded' | 'included' | 'counted' | 'only' | 'never'} Rule
 */

/** @param {Row} r @param {Scope} f @param {Rule} rule */
function admits(r, f, rule) {
  if (f.yacht_id && r.yachtId !== f.yacht_id) return false
  if (f.source && r.source !== f.source) return false
  if (f.user_id && r.seller.user !== f.user_id) return false
  if (f.currency && r.currency !== f.currency) return false
  if (rule === 'only') return r.status === 'cancelled'
  if (rule === 'never') return r.status !== 'cancelled' && (!f.status.length || f.status.includes(r.status))
  if (f.status.length) return f.status.includes(r.status)
  return rule !== 'excluded' || r.status !== 'cancelled'
}

/**
 * The one currency the rows are in. Two are never added together: the
 * service refuses, in these words, until `currency=` names one.
 *
 * @param {{ currency: string }[]} rows
 * @param {Scope} f
 */
function currencyOf(rows, f) {
  if (f.currency) return f.currency
  const set = [...new Set(rows.map((r) => r.currency))].sort()
  if (set.length > 1) {
    throw new Refusal(400, 'VALIDATION_FAILED', `This range has bookings in more than one currency (${set.join(', ')}); add currency=<code> to report one at a time.`)
  }
  return set[0] ?? null
}

/**
 * One page of a report's rows. The summary is always over every row.
 *
 * @template T
 * @param {T[]} list
 * @param {Query} q
 */
function paged(list, q) {
  const limit = q.limit === undefined || q.limit === null || q.limit === '' ? 1000 : Number(q.limit)
  const offset = q.offset === undefined || q.offset === null || q.offset === '' ? 0 : Number(q.offset)
  if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw invalid('limit', 'must be a whole number from 1 to 10000')
  if (!Number.isInteger(offset) || offset < 0) throw invalid('offset', 'must be a whole number, 0 or more')
  const rows = list.slice(offset, offset + limit)
  return { rows, pagination: { limit, offset, total: list.length, has_more: offset + rows.length < list.length } }
}

/** How the service words each report's rule for cancelled bookings. */
const RULES = {
  bookings: 'excludes cancelled',
  'bookings-by-user': 'excludes cancelled',
  'bookings-by-customer': 'excludes cancelled',
  'bookings-by-item': 'includes cancelled (counted in # Cancelled, no money)',
  sales: 'includes cancelled (their refunds are real money)',
  'sales-by-item': 'includes cancelled (their refunds are real money)',
  'sales-by-user': 'includes cancelled (their refunds are real money)',
  'booking-details': 'includes every status (filter with status)',
  'cancelled-bookings': 'cancelled bookings only',
  'underpaid-bookings': 'excludes cancelled; includes completed trips that still owe',
  crew: 'excludes cancelled (filter with status)',
  'crew-payments': 'includes every status (filter with status)',
  'resource-usage': 'excludes cancelled (filter with status)',
  contacts: 'counts exclude cancelled bookings (filter with status)',
  'customer-types': 'excludes cancelled (filter with status)',
  'booking-sources': 'excludes cancelled (filter with status)',
  payouts: 'payouts on record only; voided records never appear',
}

/** A filter as the answer repeats it: always a list. @param {string | null} v */
const listed = (v) => (v ? [v] : [])

/**
 * The frame every rebuilt report answers in. `filters.status` always lists
 * the statuses counted; `status_default` says nobody chose them.
 *
 * @param {State} s
 * @param {keyof typeof RULES} report
 * @param {{ from: string | null, to: string | null, label: string }} w
 * @param {Scope} f
 * @param {Rule} rule
 */
function frame(s, report, w, f, rule) {
  const chosen = rule === 'only' ? [] : f.status
  const counted = chosen.length ? chosen : STATUSES.filter((x) => x !== 'cancelled' || (rule !== 'excluded' && rule !== 'never'))
  return {
    report,
    period: w.label,
    from: w.from,
    to: w.to,
    timezone: s.workspace.timezone,
    filters: { status: counted, status_default: !chosen.length, yacht_id: listed(f.yacht_id), source: listed(f.source), user_id: listed(f.user_id), currency: f.currency, cancelled_rule: RULES[report] },
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "Oct 2026" @param {string} ym */
const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`
/** "05 Oct 2026" @param {string} ymd */
const dayLabel = (ymd) => `${ymd.slice(8, 10)} ${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`

/** ISO week key, "2026-W37" (MySQL's %x-W%v). @param {string} ymd */
function isoWeek(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`)
  const dow = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - dow + 3)
  const year = d.getUTCFullYear()
  const jan4 = new Date(Date.UTC(year, 0, 4, 12))
  const week = 1 + Math.round((d.getTime() - jan4.getTime()) / 86400000 / 7 - ((jan4.getUTCDay() + 6) % 7) / 7 + 3 / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}

/**
 * A by-item bucket and its label, by the service's grains, on the company's
 * clock.
 *
 * @param {Row} r
 * @param {string} grouping
 */
function bucketOf(r, grouping) {
  if (grouping === 'availability_status') return { bucket: r.slotStatus, label: r.slotStatus }
  if (grouping === 'rebooking') return { bucket: r.rebooked ? 'rebooked' : 'original', label: r.rebooked ? 'rebooked' : 'original' }
  const [field, grain] = grouping.split('_')
  const at = field === 'created' ? r.at.created : field === 'cancelled' ? r.at.cancelled : r.at.availability
  if (!at) return { bucket: null, label: null }
  const ymd = at.slice(0, 10)
  const hour = at.slice(11, 13)
  if (grain === 'hour') return { bucket: `${ymd} ${hour}:00`, label: `${dayLabel(ymd)} ${hour}:00` }
  if (grain === 'time') return { bucket: `${hour}:00`, label: `${hour}:00` }
  if (grain === 'date' || grain === 'day') return { bucket: ymd, label: dayLabel(ymd) }
  if (grain === 'week') return { bucket: isoWeek(ymd), label: isoWeek(ymd) }
  if (grain === 'month') return { bucket: ymd.slice(0, 7), label: monthLabel(ymd.slice(0, 7)) }
  return { bucket: ymd.slice(0, 4), label: ymd.slice(0, 4) }
}

/** @param {State} s */
function context(s) {
  const today = s.workspace.today
  return { rows: rowsOf(s), today, tz: s.workspace.timezone }
}

/** A product as most reports name it: the yacht and the tour. @param {Row} r */
const itemName = (r) => `${r.yacht} | ${r.tour}`

/** The UTC instant a booking is counted on — the overview. @param {Row} r @param {string} column */
function dateColumn(r, column) {
  return column === 'departure' || column === 'availability' ? r.starts : column === 'cancelled' ? r.cancelled : r.created
}

/** The local day a booking is counted on — the rebuilt reports. @param {Row} r @param {string} column */
function onDay(r, column) {
  return column === 'departure' || column === 'availability' ? r.on.availability : column === 'cancelled' ? r.on.cancelled : r.on.created
}

/** The ledger against the price. @param {Row} r */
const paymentState = (r) => (r.paid <= 0 ? 'unpaid' : r.paid >= r.total ? 'paid_in_full' : 'balance_due')

/* ---------------------------------------------------------------------------
   The endpoints that weren't rebuilt
--------------------------------------------------------------------------- */

/** GET /overview @param {State} s @param {Query} q */
export function overview(s, q) {
  const { rows, today } = context(s)
  const w = windowOf('period', q, today, 'from')
  const basis = q.date_basis || 'created'
  const inWindow = rows.filter((r) => within(dateColumn(r, basis), w))
  const active = inWindow.filter((r) => r.status !== 'cancelled')
  const days = (Date.parse(`${w.to}T00:00:00Z`) - Date.parse(`${w.from}T00:00:00Z`)) / 86400000 + 1
  const byMonth = days > 62
  /** @type {Map<string, { bucket: string, payments_cents: number, payments_count: number, refunds_cents: number, refunds_count: number }>} */
  const buckets = new Map()
  for (const r of rows) {
    for (const [list, money, count] of /** @type {const} */ ([[r.payments, 'payments_cents', 'payments_count'], [r.refunds, 'refunds_cents', 'refunds_count']])) {
      for (const t of list) {
        if (!within(t.at, w)) continue
        const key = /** @type {string} */ (t.at).slice(0, byMonth ? 7 : 10)
        const b = buckets.get(key) ?? { bucket: key, payments_cents: 0, payments_count: 0, refunds_cents: 0, refunds_count: 0 }
        b[money] += t.amount
        b[count] += 1
        buckets.set(key, b)
      }
    }
  }
  const ledger = [...buckets.values()].sort((a, b) => a.bucket.localeCompare(b.bucket))
  const owing = rows.filter((r) => LIVE.has(r.status) && r.total > r.paid)
  /** @type {Map<string, Row[]>} */
  const items = new Map()
  for (const r of active) items.set(r.offeringId, [...(items.get(r.offeringId) ?? []), r])
  const top = [...items.values()]
    .map((rs) => ({
      offering_id: rs[0].offeringId,
      yacht_id: rs[0].yachtId,
      tour_type_id: rs[0].tourTypeId,
      label: rs[0].headline || rs[0].offeringId,
      bookings: rs.length,
      guests: sum(rs.map((r) => r.party)),
      revenue_cents: sum(rs.map((r) => r.total)),
    }))
    .sort((a, b) => b.revenue_cents - a.revenue_cents || b.bookings - a.bookings)
    .slice(0, Number(q.top_limit) || 5)
  const year = Number(today.slice(0, 4))
  const series = (/** @type {number} */ y) => {
    const months = Array.from({ length: 12 }, (_, i) => {
      const month = `${y}-${String(i + 1).padStart(2, '0')}`
      const rs = rows.filter((r) => r.status !== 'cancelled' && dateColumn(r, basis)?.slice(0, 7) === month)
      return { month, bookings: rs.length, guests: sum(rs.map((r) => r.party)), booked_cents: sum(rs.map((r) => r.total)) }
    })
    return { year: y, months, booked_cents: sum(months.map((m) => m.booked_cents)), bookings: sum(months.map((m) => m.bookings)) }
  }
  return {
    period: w.label,
    from: w.from,
    to: w.to,
    date_basis: basis,
    currency: inWindow[0]?.currency ?? null,
    bookings: {
      total: inWindow.length,
      active: active.length,
      cancelled: inWindow.length - active.length,
      guests: sum(active.map((r) => r.party)),
      booked_cents: sum(active.map((r) => r.total)),
    },
    payments: {
      recorded_cents: sum(ledger.map((b) => b.payments_cents)),
      refunded_cents: sum(ledger.map((b) => b.refunds_cents)),
      net_cents: sum(ledger.map((b) => b.payments_cents - b.refunds_cents)),
    },
    outstanding: { owed_cents: sum(owing.map((r) => r.total - r.paid)), bookings: owing.length },
    top_items: top,
    year_over_year: { this_year: series(year), last_year: series(year - 1) },
    transactions: { granularity: byMonth ? 'month' : 'day', buckets: ledger },
  }
}

/** Whole currency units, rounded to the cent. @param {number} cents */
const units = (cents) => Math.round(cents) / 100

/**
 * GET /bookings-by-customer — what each customer bought, by booking date.
 * Unlike every other report its money is in whole units and its fees are
 * positive, and an item goes by the operator's headline when it has one.
 *
 * @param {State} s
 * @param {Query} q
 */
export function bookingsByCustomer(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'bookings-by-customer')
  const f = scopeOf(q)
  const picked = rows.filter((r) => admits(r, f, 'excluded') && inSpan(r.on.created, w))
  const currency = currencyOf(picked, f)
  /** @type {Map<string, Map<string, Row[]>>} */
  const users = new Map()
  for (const r of picked) {
    const items = users.get(r.customerId) ?? new Map()
    items.set(r.offeringId, [...(items.get(r.offeringId) ?? []), r])
    users.set(r.customerId, items)
  }
  const figures = (/** @type {Row[]} */ rs) => {
    const total = sum(rs.map((r) => r.total))
    const tax = sum(rs.map((r) => r.tax))
    const gross = sum(rs.map((r) => r.paid))
    const fees = sum(rs.map((r) => r.fees))
    return { booking_count: rs.length, pax_count: sum(rs.map((r) => r.party)), subtotal: total - tax, total_tax: tax, booking_total: total, gross_transaction: gross, processing_fees: fees, net_transaction: gross - fees }
  }
  const money = (/** @type {Record<string, number>} */ f) => ({ ...f, subtotal: units(f.subtotal), total_tax: units(f.total_tax), booking_total: units(f.booking_total), gross_transaction: units(f.gross_transaction), processing_fees: units(f.processing_fees), net_transaction: units(f.net_transaction) })
  const list = [...users.entries()]
    .map(([customerId, items]) => {
      const first = [...items.values()][0][0]
      const rowsOfItems = [...items.values()]
      const itemFigures = rowsOfItems
        .map((rs) => ({ item: rs[0].headline || itemName(rs[0]), offering_id: rs[0].offeringId, ...figures(rs) }))
        .sort((a, b) => a.item.localeCompare(b.item))
      const summary = { items: itemFigures.length, ...Object.fromEntries(['booking_count', 'pax_count', 'subtotal', 'total_tax', 'booking_total', 'gross_transaction', 'processing_fees', 'net_transaction'].map((k) => [k, sum(itemFigures.map((/** @type {any} */ i) => i[k]))])) }
      return { user: first.customerName, customer_id: customerId, customer_email: first.customerEmail, items: itemFigures.map(money), summary: money(summary) }
    })
    .sort((a, b) => a.user.localeCompare(b.user))
  const page = paged(list, q)
  return { ...frame(s, 'bookings-by-customer', w, f, 'excluded'), currency, start_date: w.from, end_date: w.to, users: page.rows, pagination: page.pagination }
}

/** GET /unsigned-documents — windowed on when each was issued. @param {State} s @param {Query} q */
export function unsignedDocuments(s, q) {
  const { rows, today } = context(s)
  const w = windowOf('simple', q, today, 'start_date')
  const documents = rows
    .filter((r) => r.status !== 'cancelled')
    .flatMap((r) =>
      r.b.documents
        .filter((d) => d.status === 'awaiting' && within(r.created, w))
        .map((d) => ({
          document_id: d.id,
          name: d.name,
          template_code: d.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
          template_version: Number(String(d.version ?? '1').replace(/^v/, '').split('.')[0]) || 1,
          kind: 'charter_agreement',
          is_required: true,
          required_before_confirmation: false,
          issued_at: out(r.created),
          token_expires_at: out(r.starts),
          booking_id: r.id,
          reference: r.id,
          booking_status: r.status,
          customer_name: r.customerName,
          customer_email: r.customerEmail,
          yacht: r.yacht,
          tour_type: r.tour,
          starts_at: out(r.starts),
        })),
    )
    .sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))
  return { period: w.label, start_date: w.from, end_date: w.to, count: documents.length, documents }
}

/** GET /payment-reconciliation — every booking, every status, newest first. @param {State} s @param {Query} q */
export function reconciliation(s, q) {
  const { rows, today } = context(s)
  const w = windowOf('accounting', q, today, 'start_date')
  const list = rows.filter((r) => within(r.created, w)).sort((a, b) => String(b.created).localeCompare(String(a.created)))
  return {
    period: w.label,
    start_date: w.from,
    end_date: w.to,
    summary: { count: list.length, total_booked_cents: sum(list.map((r) => r.total)), total_paid_cents: sum(list.map((r) => r.paid)) },
    bookings: list.map((r) => ({
      booking_id: r.id,
      reference: r.id,
      customer_name: r.customerName,
      customer_email: r.customerEmail,
      yacht: r.yacht,
      starts_at: out(r.starts),
      created_at: out(r.created),
      status: r.status,
      currency: r.currency,
      booked_cents: r.total,
      paid_cents: r.paid,
    })),
  }
}

/** GET /payment-reconciliation/{booking_id} — by id or reference. @param {State} s @param {string} id */
export function reconciliationDetail(s, id) {
  const r = rowsOf(s).find((x) => x.id === id)
  if (!r) return null
  const money = {
    currency: r.currency,
    total_cents: r.total,
    deposit_due_cents: r.deposit,
    paid_cents: r.paid,
    balance_cents: r.total - r.paid,
    payment_state: paymentState(r),
    deposit_satisfied: r.paid >= r.deposit,
  }
  const crew = lookup(s).crew
  return {
    booking: {
      id: r.id,
      reference: r.id,
      status: r.status,
      currency: r.currency,
      total_cents: r.total,
      deposit_due_cents: r.deposit,
      party_size: r.party,
      starts_at: out(r.starts),
      ends_at: out(r.ends),
      customer_name: r.customerName,
      customer_email: r.customerEmail,
      cancelled_at: out(r.cancelled),
      cancellation_reason: r.reason,
      cancellation_note: r.note,
      created_at: out(r.created),
      money,
      price_lines: r.b.price.lines.map((l, i) => ({ id: `${r.id}-l${i}`, kind: l.kind, label: l.label, amount_cents: l.amount.amount_cents, sort_order: i })),
      starts_at_local: r.starts,
      timezone: r.timezone,
      yacht: r.yacht,
      tour_type: r.tour,
      payment_check: null,
    },
    assignments: r.b.assignments.map((a) => ({ id: a.id, assignee_type: 'crew', assignee_id: a.crewId, assignee_name: crew.get(a.crewId)?.name ?? a.crewId, role: String(a.role).toLowerCase(), status: a.state })),
    payments: r.payments.map((p) => ({ id: p.id, amount_cents: p.amount, processing_fee_cents: p.fee, method: p.method, reference: p.reference, received_at: out(p.at), status: 'recorded' })),
    refunds: r.refunds.map((x) => ({ id: x.id, amount_cents: x.amount, reference: x.reference, refunded_at: out(x.at), status: 'recorded' })),
    money,
  }
}

/* ---------------------------------------------------------------------------
   Performance
--------------------------------------------------------------------------- */

/** GET /bookings — money on the booking's bucket; cancelled left out. @param {State} s @param {Query} q */
export function bookings(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'bookings')
  const f = scopeOf(q)
  const basis = q.date_basis || 'created'
  const group = oneOf(q.group_by, 'group_by', ['day', 'month']) ?? 'month'
  const width = group === 'day' ? 10 : 7
  const picked = rows.filter((r) => admits(r, f, 'excluded') && inSpan(onDay(r, basis), w))
  const currency = currencyOf(picked, f)
  /** @type {Map<string, Row[]>} */
  const groups = new Map()
  for (const r of picked) {
    const key = /** @type {string} */ (onDay(r, basis)).slice(0, width)
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  const buckets = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, rs]) => {
      const total = sum(rs.map((r) => r.total))
      const tax = sum(rs.map((r) => r.tax))
      const gross = sum(rs.map((r) => r.paid))
      const fees = -sum(rs.map((r) => r.fees))
      return {
        bucket: key,
        label: group === 'day' ? dayLabel(key) : monthLabel(key),
        booking_count: rs.length,
        pax_count: sum(rs.map((r) => r.party)),
        subtotal_cents: total - tax,
        total_tax_cents: tax,
        booking_total_cents: total,
        gross_transaction_cents: gross,
        processing_fees_cents: fees,
        net_transaction_cents: gross + fees,
      }
    })
  const totalled = ['booking_count', 'pax_count', 'subtotal_cents', 'total_tax_cents', 'booking_total_cents', 'gross_transaction_cents', 'processing_fees_cents', 'net_transaction_cents']
  const page = paged(buckets, q)
  return {
    ...frame(s, 'bookings', w, f, 'excluded'),
    report_on: basis,
    group_by: group,
    currency,
    summary: Object.fromEntries(totalled.map((k) => [k, sum(buckets.map((/** @type {any} */ b) => b[k]))])),
    [group]: page.rows,
    pagination: page.pagination,
  }
}

/**
 * Every recorded money movement, refunds negative, on the company's day.
 *
 * @param {Row[]} rows
 */
const movements = (rows) =>
  rows.flatMap((r) => [
    ...r.payments.map((p) => ({ r, side: 'payment', id: p.id, at: /** @type {string} */ (p.at), day: p.day, amount: p.amount, fee: p.fee })),
    ...r.refunds.map((x) => ({ r, side: 'refund', id: x.id, at: /** @type {string} */ (x.at), day: x.day, amount: -x.amount, fee: x.fee })),
  ])

/** @typedef {ReturnType<typeof movements>[number]} Movement */

/** A booking's tax share of a movement. @param {{ r: Row, amount: number }} t */
const taxShare = (t) => (t.r.total ? (t.amount * t.r.tax) / t.r.total : 0)

/** Distinct bookings behind some movements. @param {Movement[]} ts */
function distinct(ts) {
  const bs = [...new Set(ts.map((t) => t.r))]
  return { booking_count: bs.length, cancelled_booking_count: bs.filter((r) => r.status === 'cancelled').length, pax_count: sum(bs.map((r) => r.party)) }
}

/** The sales figures of some movements. @param {Movement[]} ts */
function salesFigures(ts) {
  const payment = sum(ts.filter((t) => t.side === 'payment').map((t) => t.amount))
  const refund = sum(ts.filter((t) => t.side === 'refund').map((t) => t.amount))
  const fees = -sum(ts.map((t) => t.fee))
  return {
    gross_payment_cents: payment,
    gross_refund_cents: refund,
    gross_transaction_cents: payment + refund,
    processing_fees_cents: fees,
    net_transaction_cents: payment + refund + fees,
    total_tax_paid_cents: Math.round(sum(ts.map(taxShare))),
    payment_count: ts.filter((t) => t.side === 'payment').length,
    refund_count: ts.filter((t) => t.side === 'refund').length,
  }
}

/** GET /sales — money by the day it moved; cancelled included, their refunds are real. @param {State} s @param {Query} q */
export function sales(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'sales')
  const f = scopeOf(q)
  const group = oneOf(q.group_by, 'group_by', ['day', 'month']) ?? 'month'
  const width = group === 'day' ? 10 : 7
  const txns = movements(rows.filter((r) => admits(r, f, 'included'))).filter((t) => inSpan(t.day, w))
  const currency = currencyOf(txns.map((t) => t.r), f)
  /** @type {Map<string, Movement[]>} */
  const groups = new Map()
  for (const t of txns) groups.set(t.day.slice(0, width), [...(groups.get(t.day.slice(0, width)) ?? []), t])
  const buckets = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, ts]) => ({ bucket: key, label: group === 'day' ? dayLabel(key) : monthLabel(key), ...salesFigures(ts), ...distinct(ts) }))
  const summed = ['gross_payment_cents', 'gross_refund_cents', 'gross_transaction_cents', 'processing_fees_cents', 'net_transaction_cents', 'total_tax_paid_cents', 'payment_count', 'refund_count']
  const page = paged(buckets, q)
  return {
    ...frame(s, 'sales', w, f, 'included'),
    report_on: 'transaction',
    group_by: group,
    currency,
    summary: { ...Object.fromEntries(summed.map((k) => [k, sum(buckets.map((/** @type {any} */ b) => b[k]))])), ...distinct(txns) },
    [group]: page.rows,
    pagination: page.pagination,
  }
}

/**
 * The by-item reports' common part: the window on `report_on`, rows grouped
 * on (bucket, item), sorted the service's way.
 *
 * @param {State} s
 * @param {Query} q
 * @param {string} report
 * @param {Rule} rule
 * @param {(rs: Row[]) => Record<string, number>} figures
 * @param {{ value: string }[]} all
 */
function byItem(s, q, report, rule, figures, all) {
  const { rows, today } = context(s)
  const w = span(q, today, report)
  const f = scopeOf(q)
  const on = q.report_on || 'created'
  const grouping = q.group_by || 'created_month'
  const asked = [q.columns ?? []].flat().filter(Boolean)
  const selected = all.map((c) => c.value).filter((v) => !asked.length || asked.includes(v))
  const picked = rows.filter((r) => admits(r, f, rule) && inSpan(onDay(r, on), w))
  const currency = currencyOf(picked, f)
  /** @type {Map<string, { key: { bucket: string | null, label: string | null }, rs: Row[] }>} */
  const groups = new Map()
  for (const r of picked) {
    const key = bucketOf(r, grouping)
    const id = `${key.bucket}\u0000${r.offeringId}`
    const g = groups.get(id) ?? { key, rs: [] }
    g.rs.push(r)
    groups.set(id, g)
  }
  const items = [...groups.values()]
    .sort((a, b) => String(a.key.bucket ?? '').localeCompare(String(b.key.bucket ?? '')) || a.rs[0].tour.localeCompare(b.rs[0].tour) || a.rs[0].yacht.localeCompare(b.rs[0].yacht))
    .map(({ key, rs }) => {
      const fig = figures(rs)
      return {
        bucket: key.bucket,
        label: key.label,
        offering_id: rs[0].offeringId,
        yacht_id: rs[0].yachtId,
        tour_type_id: rs[0].tourTypeId,
        yacht_name: rs[0].yacht,
        tour_type_name: rs[0].tour,
        item: `${rs[0].yacht} | ${rs[0].tour}`,
        ...Object.fromEntries(selected.map((c) => [c, fig[c]])),
      }
    })
  const page = paged(items, q)
  return {
    ...frame(s, report, w, f, rule),
    report_on: on,
    group_by: grouping,
    columns: selected,
    currency,
    summary: Object.fromEntries(selected.map((c) => [c, sum(items.map((/** @type {any} */ i) => i[c]))])),
    items: page.rows,
    pagination: page.pagination,
  }
}

/** GET /bookings-by-item — cancelled counted, earning nothing. @param {State} s @param {Query} q */
export function bookingsByItem(s, q) {
  return byItem(
    s,
    q,
    'bookings-by-item',
    'counted',
    (rs) => {
      const live = rs.filter((r) => r.status !== 'cancelled')
      const total = sum(live.map((r) => r.total))
      const tax = sum(live.map((r) => r.tax))
      const paid = sum(live.map((r) => r.paid))
      const fees = -sum(live.map((r) => r.fees))
      return {
        booking_count: rs.length,
        cancelled_count: rs.length - live.length,
        pax_count: sum(live.map((r) => r.party)),
        subtotal_cents: total - tax,
        total_tax_cents: tax,
        tax_paid_cents: Math.round(sum(live.map((r) => (r.total ? (r.tax * r.paid) / r.total : 0)))),
        total_paid_cents: paid,
        processing_fees_cents: fees,
        total_paid_after_processing_cents: paid + fees,
      }
    },
    ITEM_COLUMNS,
  )
}

/** GET /sales-by-item — cancelled bookings included: their refunds are real money. @param {State} s @param {Query} q */
export function salesByItem(s, q) {
  return byItem(
    s,
    q,
    'sales-by-item',
    'included',
    (rs) => {
      const payment = sum(rs.flatMap((r) => r.payments.map((p) => p.amount)))
      const paymentFees = -sum(rs.flatMap((r) => r.payments.map((p) => p.fee)))
      const refund = -sum(rs.flatMap((r) => r.refunds.map((x) => x.amount)))
      const refundFee = sum(rs.flatMap((r) => r.refunds.map((x) => x.fee)))
      const share = (/** @type {(r: Row) => number} */ side) => Math.round(sum(rs.map((r) => (r.total ? (side(r) * r.tax) / r.total : 0))))
      const taxIn = share((r) => sum(r.payments.map((p) => p.amount)))
      const taxBack = share((r) => sum(r.refunds.map((x) => x.amount)))
      const gross = payment + refund
      const fees = paymentFees + refundFee
      const payments = rs.flatMap((r) => r.payments).length
      const refunds = rs.flatMap((r) => r.refunds).length
      return {
        gross_cents: gross,
        processing_fees_cents: fees,
        net_payment_cents: gross + fees,
        gross_payment_cents: payment,
        payment_processing_fees_cents: paymentFees,
        payment_net_cents: payment + paymentFees,
        refund_gross_cents: refund,
        refund_processing_fee_cents: refundFee,
        refund_net_cents: refund + refundFee,
        subtotal_paid_cents: gross - (taxIn - taxBack),
        tax_cents: taxIn,
        total_tax_paid_cents: taxIn - taxBack,
        payment_and_refund_count: payments + refunds,
        payment_count: payments,
        refund_count: refunds,
      }
    },
    SALES_ITEM_COLUMNS,
  )
}

/** Staff first (by id), then online, then bookings nobody is recorded against. */
const KIND_ORDER = { staff: 0, online: 1, unattributed: 2 }

/**
 * Rows grouped by who made the booking.
 *
 * @template T
 * @param {T[]} list
 * @param {(x: T) => Row} rowOf
 */
function bySeller(list, rowOf) {
  /** @type {Map<string, { kind: Row['seller']['kind'], user: string | null, list: T[] }>} */
  const m = new Map()
  for (const x of list) {
    const { kind, user } = rowOf(x).seller
    const key = `${kind}\u0000${user ?? ''}`
    const g = m.get(key) ?? { kind, user, list: [] }
    g.list.push(x)
    m.set(key, g)
  }
  return [...m.values()].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || String(a.user ?? '').localeCompare(String(b.user ?? '')))
}

/**
 * What some bookings came to, in cents with fees negative. The booking total
 * isn't among them: it is the subtotal and the tax.
 *
 * @param {Row[]} rs
 */
function bookedFigures(rs) {
  const live = rs.filter((r) => r.status !== 'cancelled')
  const tax = sum(live.map((r) => r.tax))
  const paid = sum(live.map((r) => r.paid))
  const fees = -sum(live.map((r) => r.fees))
  return {
    booking_count: rs.length,
    cancelled_count: rs.length - live.length,
    pax_count: sum(live.map((r) => r.party)),
    subtotal_cents: sum(live.map((r) => r.total)) - tax,
    total_tax_cents: tax,
    tax_paid_cents: Math.round(sum(live.map((r) => (r.total ? (r.tax * r.paid) / r.total : 0)))),
    total_paid_cents: paid,
    processing_fees_cents: fees,
    total_paid_after_processing_cents: paid + fees,
  }
}

/**
 * GET /bookings-by-user — each seller and what they sold, by booking date:
 * staff by their id, online on its own, unattributed apart. Cents, fees
 * negative. (The customer report this used to be is `/bookings-by-customer`.)
 *
 * @param {State} s
 * @param {Query} q
 */
export function bookingsByUser(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'bookings-by-user')
  const f = scopeOf(q)
  const picked = rows.filter((r) => admits(r, f, 'excluded') && inSpan(r.on.created, w))
  const currency = currencyOf(picked, f)
  const users = bySeller(picked, (r) => r).map((g) => {
    const items = [...groupBy(g.list, (r) => r.offeringId).values()]
      .map((rs) => ({ offering_id: rs[0].offeringId, yacht_id: rs[0].yachtId, tour_type_id: rs[0].tourTypeId, yacht_name: rs[0].yacht, tour_type_name: rs[0].tour, item: itemName(rs[0]), ...bookedFigures(rs) }))
      .sort((a, b) => a.tour_type_name.localeCompare(b.tour_type_name) || a.yacht_name.localeCompare(b.yacht_name))
    return { ...sellerFields(g), items, summary: { items: items.length, ...bookedFigures(g.list) } }
  })
  const page = paged(users, q)
  return {
    ...frame(s, 'bookings-by-user', w, f, 'excluded'),
    report_on: 'created',
    currency,
    summary: { users: users.length, items: sum(users.map((u) => u.summary.items)), ...bookedFigures(picked) },
    users: page.rows,
    pagination: page.pagination,
  }
}

/** GET /sales-by-user — money by the day it moved, credited to whoever made the booking. @param {State} s @param {Query} q */
export function salesByUser(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'sales-by-user')
  const f = scopeOf(q)
  const txns = movements(rows.filter((r) => admits(r, f, 'included'))).filter((t) => inSpan(t.day, w))
  const currency = currencyOf(txns.map((t) => t.r), f)
  const users = bySeller(txns, (t) => t.r).map((g) => ({ ...sellerFields(g), ...salesFigures(g.list), ...distinct(g.list) }))
  const page = paged(users, q)
  return { ...frame(s, 'sales-by-user', w, f, 'included'), report_on: 'transaction', currency, summary: { ...salesFigures(txns), ...distinct(txns), users: users.length }, users: page.rows, pagination: page.pagination }
}

/* ---------------------------------------------------------------------------
   Operations
--------------------------------------------------------------------------- */

/** A booking's money as Booking details and Resource usage give it: refunds a positive amount, fees negative. @param {Row} r */
const moneyOf = (r) => ({
  subtotal_cents: r.total - r.tax,
  tax_cents: r.tax,
  total_cents: r.total,
  payments_cents: r.paidIn,
  refunds_cents: r.refunded,
  paid_cents: r.paid,
  processing_fees_cents: -r.fees,
  net_paid_cents: r.paid - r.fees,
})

/**
 * GET /booking-details — one row per booking, every status, the latest trip
 * first: who, what, when (UTC and the company's clock), the price, the ledger
 * and what's left. `include_payments` lists each payment and refund. In the
 * summary the booked money leaves cancelled bookings out; the ledger's
 * doesn't.
 *
 * @param {State} s
 * @param {Query} q
 */
export function bookingDetails(s, q) {
  const { rows, today, tz } = context(s)
  const w = span(q, today, 'booking-details')
  const f = scopeOf(q)
  const on = oneOf(q.report_on, 'report_on', ['availability', 'cancelled', 'created', 'last_booked']) ?? 'created'
  const withPayments = q.include_payments === true || q.include_payments === 'true'
  const picked = rows.filter((r) => admits(r, f, 'included') && inSpan(onDay(r, on), w)).sort((a, b) => String(b.starts).localeCompare(String(a.starts)) || a.id.localeCompare(b.id))
  const currency = currencyOf(picked, f)
  const owed = (/** @type {Row} */ r) => (r.status === 'cancelled' ? 0 : Math.max(0, r.total - r.paid))
  const over = (/** @type {Row} */ r) => (r.status === 'cancelled' ? 0 : Math.max(0, r.paid - r.total))
  const list = picked.map((r) => ({
    booking_id: r.id,
    reference: r.id,
    status: r.status,
    source: r.source,
    widget_id: r.widgetId,
    ...sellerFields(r.seller),
    customer_id: r.customerId,
    customer_name: r.customerName,
    customer_email: r.customerEmail,
    customer_phone: r.customerPhone,
    yacht_id: r.yachtId,
    yacht: r.yacht,
    tour_type_id: r.tourTypeId,
    tour_type: r.tour,
    offering_id: r.offeringId,
    item: itemName(r),
    starts_at: out(r.starts),
    ends_at: out(r.ends),
    starts_at_local: localIso(r.starts, tz),
    booked_at: out(r.created),
    booked_at_local: localIso(r.created, tz),
    cancelled_at: out(r.cancelled),
    party_size: r.party,
    currency: r.currency,
    deposit_due_cents: r.deposit,
    ...moneyOf(r),
    payment_count: r.payments.length,
    refund_count: r.refunds.length,
    outstanding_cents: owed(r),
    overpaid_cents: over(r),
    payment_state: r.status === 'cancelled' ? 'cancelled' : paymentState(r),
    deposit_satisfied: r.paid >= r.deposit,
    ...(withPayments
      ? {
          payments: r.payments.map((p) => ({ id: p.id, amount_cents: p.amount, processing_fee_cents: -p.fee, method: p.method, reference: p.reference, at: out(p.at) })),
          refunds: r.refunds.map((x) => ({ id: x.id, amount_cents: x.amount, processing_fee_cents: -x.fee, method: null, reference: x.reference, at: out(x.at) })),
        }
      : {}),
  }))
  const live = picked.filter((r) => r.status !== 'cancelled')
  const total = (/** @type {Row[]} */ rs, /** @type {keyof ReturnType<typeof moneyOf>} */ k) => sum(rs.map((r) => moneyOf(r)[k]))
  const page = paged(list, q)
  return {
    ...frame(s, 'booking-details', w, f, 'included'),
    report_on: on,
    currency,
    summary: {
      booking_count: picked.length,
      cancelled_count: picked.length - live.length,
      pax_count: sum(live.map((r) => r.party)),
      subtotal_cents: total(live, 'subtotal_cents'),
      tax_cents: total(live, 'tax_cents'),
      total_cents: total(live, 'total_cents'),
      deposit_due_cents: sum(live.map((r) => r.deposit)),
      outstanding_cents: sum(live.map(owed)),
      overpaid_cents: sum(live.map(over)),
      payments_cents: total(picked, 'payments_cents'),
      refunds_cents: total(picked, 'refunds_cents'),
      paid_cents: total(picked, 'paid_cents'),
      processing_fees_cents: total(picked, 'processing_fees_cents'),
      net_paid_cents: total(picked, 'net_paid_cents'),
    },
    bookings: page.rows,
    pagination: page.pagination,
  }
}

/**
 * What a cancellation's terms said: the fee they keep and the refund they
 * owe, from the policy snapshot the booking was taken under, at the moment
 * it was cancelled. A weather or operator cancellation isn't charged. No
 * snapshot → null for both: the terms are missing, which isn't a fee of 0.
 *
 * @param {Row} r
 */
function cancellationTerms(r) {
  const terms = r.b.terms
  if (!terms?.cancellation) return { fee: null, due: null }
  const by = r.b.cancellation?.by
  if (by !== 'customer') return { fee: 0, due: r.paidIn }
  const hours = r.cancelled && r.starts ? (Date.parse(r.starts) - Date.parse(r.cancelled)) / 3600000 : 0
  const deposit = r.b.schedule?.[0]?.amount ?? null
  const preview = refundPreview({ terms, paid: money(r.paidIn, r.currency), hoursBefore: hours, initiator: 'customer', deposit })
  return { fee: r.paidIn - preview.amount.amount_cents, due: preview.amount.amount_cents }
}

/**
 * GET /cancelled-bookings — windowed on the cancellation, newest first: what
 * was paid, what the terms keep and owe back, what was refunded, what is
 * still owed and what was kept.
 *
 * @param {State} s
 * @param {Query} q
 */
export function cancelled(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'cancelled-bookings')
  const f = scopeOf(q)
  const columns = pick(q.columns, CANCELLED_COLUMNS)
  const picked = rows.filter((r) => admits(r, f, 'only') && r.cancelled && inSpan(r.on.cancelled, w)).sort((a, b) => String(b.cancelled).localeCompare(String(a.cancelled)))
  const currency = currencyOf(picked, f)
  const all = picked.map((r) => {
    const t = cancellationTerms(r)
    return {
      r,
      starts_at: out(r.starts),
      created_at: out(r.created),
      cancelled_at: out(r.cancelled),
      cancellation_reason: r.reason,
      cancellation_note: r.note,
      party_size: r.party,
      booking_total_cents: r.total,
      paid_cents: r.paidIn,
      cancellation_fee_cents: t.fee,
      refund_due_cents: t.due,
      refunded_cents: r.refunded,
      refund_outstanding_cents: t.due === null ? null : Math.max(0, t.due - r.refunded),
      retained_cents: r.paidIn - r.refunded,
      currency: r.currency,
    }
  })
  const total = (/** @type {'booking_total_cents' | 'paid_cents' | 'cancellation_fee_cents' | 'refund_due_cents' | 'refunded_cents' | 'refund_outstanding_cents' | 'retained_cents' | 'party_size'} */ k) => sum(all.map((b) => b[k] ?? 0))
  const page = paged(all, q)
  return {
    ...frame(s, 'cancelled-bookings', w, f, 'only'),
    start_date: w.from,
    end_date: w.to,
    columns,
    currency,
    count: all.length,
    summary: {
      count: all.length,
      booking_total_cents: total('booking_total_cents'),
      paid_cents: total('paid_cents'),
      refunded_cents: total('refunded_cents'),
      retained_cents: total('retained_cents'),
      cancellation_fee_cents: total('cancellation_fee_cents'),
      refund_due_cents: total('refund_due_cents'),
      refund_outstanding_cents: total('refund_outstanding_cents'),
      pax_count: total('party_size'),
      terms_missing_count: all.filter((b) => b.refund_due_cents === null).length,
    },
    // Who and what always; every fact about the cancellation only when asked for.
    bookings: page.rows.map((b) => ({
      booking_id: b.r.id,
      reference: b.r.id,
      customer_name: b.r.customerName,
      customer_email: b.r.customerEmail,
      yacht: b.r.yacht,
      tour_type: b.r.tour,
      ...Object.fromEntries(columns.map((c) => [c, /** @type {Record<string, unknown>} */ (b)[c]])),
    })),
    pagination: page.pagination,
  }
}

/** Console assignment states → the service's. */
const ASSIGNMENT = { proposed: 'proposed', offered: 'offered', accepted: 'accepted', declined: 'declined', released: 'released', completed: 'completed' }

/**
 * GET /crew-payments — every crew assignment on bookings in the window. The
 * schema has nowhere to keep crew pay (`resource_assignments` has no amount
 * column), so the report says so and every amount is null.
 *
 * @param {State} s
 * @param {Query} q
 */
export function crewPayments(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'crew-payments')
  const f = scopeOf(q)
  const crew = lookup(s).crew
  const picked = rows.filter((r) => admits(r, f, 'included') && inSpan(r.on.created, w))
  const list = picked
    .flatMap((r) =>
      r.b.assignments.map((a) => ({
        assignment_id: a.id,
        crew_member_id: a.crewId,
        crew_member_name: crew.get(a.crewId)?.name ?? a.crewId,
        role: String(a.role).toLowerCase(),
        assignment_status: ASSIGNMENT[/** @type {keyof typeof ASSIGNMENT} */ (a.state)] ?? a.state,
        amount_paid_cents: null,
        currency: null,
        booking_id: r.id,
        reference: r.id,
        yacht: r.yacht,
        tour_type: r.tour,
        starts_at: out(r.starts),
        booking_date: out(r.created),
        booking_status: r.status,
      })),
    )
    .sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))
  const page = paged(list, q)
  return { ...frame(s, 'crew-payments', w, f, 'included'), currency: null, start_date: w.from, end_date: w.to, amount_column_present: false, count: list.length, total_paid_cents: 0, payments: page.rows, pagination: page.pagination }
}

/** Which assignments count as crewing a trip when none is named. */
const CREWED = ['accepted', 'completed']

/**
 * GET /crew — one row per crew member per item: departures, bookings, guests
 * and the bookings' money. A row carries the whole of each booking that
 * person worked — nothing is shared out — so where two worked one booking
 * both show it, and the rows add up to more than the summary, which counts
 * each booking once.
 *
 * @param {State} s
 * @param {Query} q
 */
export function crew(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'crew')
  const f = scopeOf(q)
  const on = oneOf(q.report_on, 'report_on', ['availability', 'cancelled', 'created', 'last_booked']) ?? 'availability'
  const asked = oneOf(q.assignment_status, 'assignment_status', Object.keys(ASSIGNMENT))
  const statuses = asked ? [asked] : CREWED
  const member = q.crew_member_id ? String(q.crew_member_id) : null
  const people = lookup(s).crew
  const crewOf = (/** @type {Row} */ r) => [...new Set(r.b.assignments.filter((a) => statuses.includes(ASSIGNMENT[/** @type {keyof typeof ASSIGNMENT} */ (a.state)] ?? a.state)).map((a) => a.crewId))]
  const worked = rows.filter((r) => admits(r, f, 'excluded') && inSpan(onDay(r, on), w) && crewOf(r).length)
  const currency = currencyOf(worked, f)
  const picked = worked.filter((r) => !member || crewOf(r).includes(member))
  const figures = (/** @type {Row[]} */ rs) => {
    const live = rs.filter((r) => r.status !== 'cancelled')
    return {
      pax_count: sum(live.map((r) => r.party)),
      subtotal_cents: sum(live.map((r) => r.total - r.tax)),
      tax_cents: sum(live.map((r) => r.tax)),
      total_cents: sum(live.map((r) => r.total)),
    }
  }
  const credits = picked.flatMap((r) =>
    crewOf(r)
      .filter((id) => !member || id === member)
      .map((id) => ({ id, r })),
  )
  const list = [...groupBy(credits, (x) => `${x.id}\u0000${x.r.offeringId}`).values()]
    .map((xs) => {
      const { id, r } = xs[0]
      return {
        crew_member_id: id,
        crew_member: people.get(id)?.name ?? id,
        offering_id: r.offeringId,
        yacht_id: r.yachtId,
        tour_type_id: r.tourTypeId,
        item: itemName(r),
        ...figures(xs.map((x) => x.r)),
        availabilities: new Set(xs.map((x) => x.r.departure)).size,
        bookings: xs.length,
        currency,
      }
    })
    .sort((a, b) => a.crew_member.toLowerCase().localeCompare(b.crew_member.toLowerCase()) || a.item.localeCompare(b.item))
  const page = paged(list, q)
  return {
    ...frame(s, 'crew', w, f, 'excluded'),
    report_on: on,
    assignment_status: statuses,
    currency,
    summary: {
      crew_members: new Set(list.map((c) => c.crew_member_id)).size,
      availabilities: new Set(picked.map((r) => r.departure)).size,
      bookings: picked.length,
      ...figures(picked),
    },
    crew: page.rows,
    pagination: page.pagination,
  }
}

/**
 * GET /resource-usage — each resource on each departure in the window:
 * units the departure needs (once), units its bookings' extras take, what
 * that leaves, and the bookings behind it. Holds aren't counted. Money on a
 * row is its bookings' — a booking using two resources is on both rows, and
 * the summary counts it once.
 *
 * @param {State} s
 * @param {Query} q
 */
export function resourceUsage(s, q) {
  const { rows, today, tz } = context(s)
  const w = span(q, today, 'resource-usage')
  const f = scopeOf(q)
  const only = q.resource_id ? String(q.resource_id) : null
  const kind = q.kind ? String(q.kind) : null
  const resources = s.resources.filter((x) => x.status !== 'retired' && (!only || x.id === only) && (!kind || x.kind === kind))
  /** Every departure some live booking takes resources on — overlaps are counted against all of them. */
  /** @type {Map<string, { key: string, starts_at: string, ends_at: string, rs: Row[] }>} */
  const departures = new Map()
  for (const r of rows) {
    if (r.status === 'cancelled' || !(r.b.resources ?? []).length) continue
    const d = departures.get(r.departure) ?? { key: r.departure, starts_at: r.b.starts_at, ends_at: r.b.ends_at, rs: [] }
    if (Date.parse(r.b.ends_at) > Date.parse(d.ends_at)) d.ends_at = r.b.ends_at
    d.rs.push(r)
    departures.set(r.departure, d)
  }
  const unitsOf = (/** @type {Row} */ r, /** @type {string} */ id, /** @type {'requirement' | 'addon'} */ from) => sum((r.b.resources ?? []).filter((a) => a.resourceId === id && a.source === from).map((a) => a.quantity))
  const used = (/** @type {{ rs: Row[] }} */ d, /** @type {string} */ id) => {
    const required = Math.max(0, ...d.rs.map((r) => unitsOf(r, id, 'requirement')))
    const extras = sum(d.rs.map((r) => unitsOf(r, id, 'addon')))
    return { required, extras, used: required + extras }
  }
  // The service keeps no units out of service, so it counts a resource's whole stock. This workspace does: those aren't on hand.
  const onHand = (/** @type {typeof resources[number]} */ x, /** @type {string} */ date) => usableOn(x, date)
  /** @type {{ date: string, rs: Row[], row: any }[]} */
  const usage = []
  for (const x of resources) {
    for (const d of departures.values()) {
      const lead = d.rs[0]
      const u = used(d, x.id)
      const behind = d.rs.filter((r) => admits(r, f, 'excluded') && unitsOf(r, x.id, 'requirement') + unitsOf(r, x.id, 'addon') > 0)
      if (!u.used || !behind.length || !inSpan(lead.on.availability, w)) continue
      const win = holdWindow(d, x)
      const inUse = sum(
        [...departures.values()]
          .filter((o) => {
            const ow = holdWindow(o, x)
            return Date.parse(ow.from) < Date.parse(win.to) && Date.parse(win.from) < Date.parse(ow.to)
          })
          .map((o) => used(o, x.id).used),
      )
      const date = localDate(d.starts_at, tz)
      const owned = onHand(x, date)
      usage.push({
        date,
        rs: behind,
        row: {
          resource_id: x.id,
          resource: x.name,
          kind: x.kind,
          resource_status: x.status,
          quantity_owned: owned,
          availability_id: d.key,
          starts_at: out(utc(d.starts_at)),
          ends_at: out(utc(d.ends_at)),
          yacht: lead.yacht,
          tour_type: lead.tour,
          mandatory_units: u.required,
          addon_units: u.extras,
          used_units: u.used,
          in_use_units: inUse,
          available_units: Math.max(0, owned - inUse),
          overbooked_units: Math.max(0, inUse - owned),
          booking_count: behind.length,
          bookings: behind.map((r) => ({ booking_id: r.id, reference: r.id, status: r.status, customer_name: r.customerName, party_size: r.party, addon_units: unitsOf(r, x.id, 'addon') })),
          ...usageMoney(behind),
        },
      })
    }
  }
  usage.sort((a, b) => String(a.row.starts_at).localeCompare(String(b.row.starts_at)) || a.row.resource.toLowerCase().localeCompare(b.row.resource.toLowerCase()))
  const bookingsUsed = [...new Set(usage.flatMap((u) => u.rs))]
  const currency = currencyOf(bookingsUsed, f)
  const page = paged(
    usage.map((u) => u.row),
    q,
  )
  return {
    ...frame(s, 'resource-usage', w, f, 'excluded'),
    currency,
    summary: {
      resources: resources.length,
      resources_used: new Set(usage.map((u) => u.row.resource_id)).size,
      departures: new Set(usage.map((u) => u.row.availability_id)).size,
      usage_rows: usage.length,
      bookings: bookingsUsed.length,
      used_units: sum(usage.map((u) => u.row.used_units)),
      ...usageMoney(bookingsUsed),
    },
    resources: resources.map((x) => {
      const mine = usage.filter((u) => u.row.resource_id === x.id)
      const owned = mine.length ? Math.min(...mine.map((u) => u.row.quantity_owned)) : onHand(x, today)
      const peak = Math.max(0, ...mine.map((u) => u.row.in_use_units))
      return {
        resource_id: x.id,
        resource: x.name,
        kind: x.kind,
        status: x.status,
        quantity_owned: owned,
        departures_used: mine.length,
        used_units: sum(mine.map((u) => u.row.used_units)),
        bookings: new Set(mine.flatMap((u) => u.rs)).size,
        peak_in_use_units: peak,
        min_available_units: Math.max(0, owned - peak),
      }
    }),
    usage: page.rows,
    pagination: page.pagination,
  }
}

/** What the bookings behind a resource come to. @param {Row[]} rs */
const usageMoney = (rs) => ({
  amount_cents: sum(rs.map((r) => r.total)),
  subtotal_cents: sum(rs.map((r) => r.total - r.tax)),
  tax_cents: sum(rs.map((r) => r.tax)),
  total_paid_cents: sum(rs.map((r) => r.paid)),
  outstanding_cents: sum(rs.map((r) => Math.max(0, r.total - r.paid))),
})

/* ---------------------------------------------------------------------------
   Accounting: underpaid
--------------------------------------------------------------------------- */

/** @param {string[] | undefined} asked @param {{ value: string }[]} all */
const pick = (asked, all) => {
  const want = [asked ?? []].flat().filter(Boolean)
  return all.map((c) => c.value).filter((v) => !want.length || want.includes(v))
}

/**
 * How far an underpaid booking has got with paying: the deposit not yet
 * met, part paid, or nothing paid where no deposit was asked for. One asked
 * for in full up front owes its deposit until it's all in.
 *
 * @param {Row} r
 */
const stageOf = (r) => (r.paid < r.deposit ? 'pending_deposit' : r.paid <= 0 ? 'unpaid' : 'partial_payment')

/**
 * GET /underpaid-bookings — bookings the ledger shows short, windowed on the
 * booking date: live ones, and trips completed with a balance. Cancelled
 * bookings owe nothing.
 *
 * @param {State} s
 * @param {Query} q
 */
export function underpaid(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'underpaid-bookings')
  const f = scopeOf(q)
  const stage = oneOf(q.payment_stage, 'payment_stage', ['pending_deposit', 'partial_payment', 'unpaid'])
  const columns = pick(q.columns, UNDERPAID_COLUMNS)
  const owing = rows
    .filter((r) => (LIVE.has(r.status) || r.status === 'completed') && r.total > r.paid && admits(r, f, 'never') && inSpan(r.on.created, w) && (!stage || stageOf(r) === stage))
    .sort((a, b) => String(a.starts).localeCompare(String(b.starts)))
  const currency = currencyOf(owing, f)
  const detail = (/** @type {Row} */ r) => ({ payment_stage: stageOf(r), deposit_due_cents: r.deposit, deposit_outstanding_cents: Math.max(0, r.deposit - r.paid), processing_fees_cents: -r.fees, party_size: r.party, starts_at: out(r.starts), created_at: out(r.created), status: r.status, currency: r.currency })
  const byStage = (/** @type {string} */ k) => {
    const rs = owing.filter((r) => stageOf(r) === k)
    return { count: rs.length, outstanding_cents: sum(rs.map((r) => r.total - r.paid)) }
  }
  const done = owing.filter((r) => r.status === 'completed')
  const page = paged(owing, q)
  return {
    ...frame(s, 'underpaid-bookings', w, f, 'never'),
    start_date: w.from,
    end_date: w.to,
    columns,
    currency,
    summary: {
      count: owing.length,
      total_booking_cents: sum(owing.map((r) => r.total)),
      total_paid_cents: sum(owing.map((r) => r.paid)),
      total_outstanding_cents: sum(owing.map((r) => r.total - r.paid)),
      total_deposit_outstanding_cents: sum(owing.map((r) => Math.max(0, r.deposit - r.paid))),
      by_stage: { pending_deposit: byStage('pending_deposit'), partial_payment: byStage('partial_payment'), unpaid: byStage('unpaid') },
      completed: { count: done.length, outstanding_cents: sum(done.map((r) => r.total - r.paid)) },
    },
    bookings: page.rows.map((r) => {
      const d = /** @type {Record<string, unknown>} */ (detail(r))
      return {
        booking_id: r.id,
        reference: r.id,
        customer_name: r.customerName,
        customer_email: r.customerEmail,
        yacht: r.yacht,
        tour_type: r.tour,
        booking_total_cents: r.total,
        paid_cents: r.paid,
        outstanding_cents: r.total - r.paid,
        ...Object.fromEntries(columns.map((c) => [c, d[c]])),
      }
    }),
    pagination: page.pagination,
  }
}

/* ---------------------------------------------------------------------------
   Customer & Marketing
--------------------------------------------------------------------------- */

/**
 * A customer's marketing opt-in: the latest marketing consent, if it was a
 * yes, with when and where it was given.
 *
 * @param {any} c
 */
function optInOf(c) {
  const latest = [...(c?.consents ?? [])].filter((x) => String(x.kind).startsWith('marketing')).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]
  return latest?.granted ? { marketing_opt_in: true, marketing_opt_in_at: out(utc(latest.at)), marketing_opt_in_source: latest.source ?? null } : { marketing_opt_in: false, marketing_opt_in_at: null, marketing_opt_in_source: null }
}

/**
 * GET /contacts — one row per customer, never twice: their details, their
 * marketing opt-in, where they are and what they speak, and what they've
 * booked. `report_on=booked` lists the customers with a booking taken in the
 * window, counting those bookings; `created` lists the ones whose record was
 * made in it — with every date, every customer — counting all they've booked.
 *
 * @param {State} s
 * @param {Query} q
 */
export function contacts(s, q) {
  const { rows, today, tz } = context(s)
  const w = span(q, today, 'contacts')
  const f = scopeOf(q)
  const on = oneOf(q.report_on, 'report_on', ['booked', 'created']) ?? 'booked'
  const optIn = oneOf(q.marketing_opt_in === true ? 'true' : q.marketing_opt_in === false ? 'false' : q.marketing_opt_in, 'marketing_opt_in', ['true', 'false'])
  const country = q.country ? String(q.country).trim().toUpperCase() : ''
  const language = q.language ? String(q.language).trim().toLowerCase() : ''
  const search = q.search ? String(q.search).trim().toLowerCase() : ''
  const picked = rows.filter((r) => admits(r, f, 'excluded') && (on === 'created' || inSpan(r.on.created, w)))
  const booked = groupBy(picked, (r) => r.customerId)
  const list = s.customers
    .filter((c) => !c.erasedAt && (on === 'booked' ? booked.has(c.id) : inSpan(c.createdAt ? localDate(c.createdAt, tz) : null, w)))
    .map((c) => {
      const rs = booked.get(c.id) ?? []
      const dates = rs.map((r) => /** @type {string} */ (r.created)).sort()
      const extra = /** @type {any} */ (c)
      return {
        customer_id: c.id,
        full_name: c.name,
        email: c.email ?? null,
        phone: c.phone ?? null,
        company_name: extra.company ?? null,
        status: 'active',
        ...optInOf(c),
        postal_code: extra.postalCode ?? null,
        country: extra.country ?? null,
        language: c.language ?? null,
        customer_since: out(utc(c.createdAt)),
        booking_count: rs.length,
        pax_count: sum(rs.map((r) => r.party)),
        total_booked_cents: sum(rs.map((r) => r.total)),
        first_booking_at: out(dates[0] ?? null),
        last_booking_at: out(dates.at(-1) ?? null),
      }
    })
    .filter((c) => (optIn === null || String(c.marketing_opt_in) === optIn) && (!country || String(c.country ?? '').toUpperCase() === country) && (!language || String(c.language ?? '').toLowerCase() === language) && (!search || [c.full_name, c.email, c.phone, c.company_name].some((v) => String(v ?? '').toLowerCase().includes(search))))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
  const currency = currencyOf(picked.filter((r) => list.some((c) => c.customer_id === r.customerId)), f)
  const page = paged(list, q)
  return {
    ...frame(s, 'contacts', w, f, 'excluded'),
    report_on: on,
    contact_details_available: true,
    currency,
    summary: {
      contacts: list.length,
      marketing_opt_in_count: list.filter((c) => c.marketing_opt_in).length,
      with_email: list.filter((c) => c.email).length,
      with_phone: list.filter((c) => c.phone).length,
      booking_count: sum(list.map((c) => c.booking_count)),
      pax_count: sum(list.map((c) => c.pax_count)),
      total_booked_cents: sum(list.map((c) => c.total_booked_cents)),
    },
    contacts: page.rows,
    pagination: page.pagination,
  }
}

/** One group's bookings and money, as Customer types and Booking sources give it. @param {Row[]} rs */
function groupFigures(rs) {
  const paid = sum(rs.map((r) => r.paid))
  const fees = -sum(rs.map((r) => r.fees))
  return {
    booking_count: rs.length,
    pax_count: sum(rs.map((r) => r.party)),
    subtotal_cents: sum(rs.map((r) => r.total - r.tax)),
    total_tax_cents: sum(rs.map((r) => r.tax)),
    booking_total_cents: sum(rs.map((r) => r.total)),
    total_paid_cents: paid,
    processing_fees_cents: fees,
    total_paid_after_processing_cents: paid + fees,
  }
}

/**
 * GET /customer-types — customers and their bookings, one row per type and
 * experience (tour). Nothing records a customer's type, so it is worked out:
 * `new_returning` (returning = booked before the window began) or
 * `business_individual` (a company name on record). One type per customer,
 * so `summary.by_type` counts each of them once.
 *
 * @param {State} s
 * @param {Query} q
 */
export function customerTypes(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'customer-types')
  const f = scopeOf(q)
  const classification = oneOf(q.classification, 'classification', ['new_returning', 'business_individual']) ?? 'new_returning'
  const group = oneOf(q.group_by, 'group_by', ['experience', 'item', 'none']) ?? 'experience'
  const picked = rows.filter((r) => admits(r, f, 'excluded') && inSpan(r.on.created, w))
  const currency = currencyOf(picked, f)
  const typeOf = (/** @type {Row} */ r) => {
    if (classification === 'business_individual') return /** @type {any} */ (r.customer)?.company ? 'business' : 'individual'
    return rows.some((x) => x.customerId === r.customerId && x.status !== 'cancelled' && x.on.created !== null && x.on.created < /** @type {string} */ (w.from)) ? 'returning' : 'new'
  }
  const figures = (/** @type {Row[]} */ rs) => ({ customer_count: new Set(rs.map((r) => r.customerId)).size, ...groupFigures(rs) })
  const keyOf = (/** @type {Row} */ r) => (group === 'none' ? '' : group === 'item' ? r.offeringId : r.tourTypeId)
  const list = [...groupBy(picked, (r) => `${typeOf(r)}\u0000${keyOf(r)}`).values()]
    .map((rs) => ({
      customer_type: typeOf(rs[0]),
      experience: group === 'none' ? null : rs[0].tour,
      item: group === 'item' ? itemName(rs[0]) : null,
      tour_type_id: group === 'none' ? null : rs[0].tourTypeId,
      offering_id: group === 'item' ? rs[0].offeringId : null,
      yacht_id: group === 'item' ? rs[0].yachtId : null,
      ...figures(rs),
    }))
    .sort((a, b) => a.customer_type.localeCompare(b.customer_type) || String(a.experience).localeCompare(String(b.experience)) || String(a.item).localeCompare(String(b.item)))
  const page = paged(list, q)
  return {
    ...frame(s, 'customer-types', w, f, 'excluded'),
    classification,
    group_by: group,
    currency,
    summary: { ...figures(picked), by_type: Object.fromEntries([...groupBy(picked, typeOf)].map(([type, rs]) => [type, figures(rs)])) },
    types: page.rows,
    pagination: page.pagination,
  }
}

/**
 * GET /booking-sources — online (a guest booking themselves) against direct
 * (everything staff took), or each source, or each booking widget; across
 * the window or by day or month. `label` is the period's, not the row's, and
 * a row's share is of its own period's bookings.
 *
 * @param {State} s
 * @param {Query} q
 */
export function bookingSources(s, q) {
  const { rows, today } = context(s)
  const w = span(q, today, 'booking-sources')
  const f = scopeOf(q)
  const group = oneOf(q.group_by, 'group_by', ['channel', 'source', 'widget']) ?? 'channel'
  const bucket = oneOf(q.time_bucket, 'time_bucket', ['none', 'day', 'month']) ?? 'none'
  const picked = rows.filter((r) => admits(r, f, 'excluded') && inSpan(r.on.created, w))
  const currency = currencyOf(picked, f)
  const widgets = new Map((s.widgets ?? []).map((x) => [x.id, x.name]))
  const channelOf = (/** @type {Row} */ r) => (r.seller.kind === 'online' ? 'online' : 'direct')
  const periodOf = (/** @type {Row} */ r) => (bucket === 'none' ? null : /** @type {string} */ (r.on.created).slice(0, bucket === 'day' ? 10 : 7))
  const keyOf = (/** @type {Row} */ r) => (group === 'channel' ? '' : group === 'source' ? r.source : (r.widgetId ?? ''))
  const perPeriod = groupBy(picked, (r) => String(periodOf(r)))
  const list = [...groupBy(picked, (r) => [periodOf(r) ?? '', channelOf(r), keyOf(r)].join('\u0000'))]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, rs]) => {
      const lead = rs[0]
      const period = periodOf(lead)
      return {
        bucket: period,
        label: period === null ? null : bucket === 'day' ? dayLabel(period) : monthLabel(period),
        channel: channelOf(lead),
        channel_label: channelOf(lead) === 'online' ? 'Online' : 'Direct',
        source: group === 'source' ? lead.source : null,
        widget_id: group === 'widget' ? lead.widgetId : null,
        widget: group !== 'widget' ? null : lead.widgetId ? (widgets.get(lead.widgetId) ?? '(deleted widget)') : 'No widget',
        ...groupFigures(rs),
        percent_of_bookings: Math.round((rs.length / (perPeriod.get(String(period))?.length ?? 1)) * 10000) / 100,
      }
    })
  const page = paged(list, q)
  return {
    ...frame(s, 'booking-sources', w, f, 'excluded'),
    group_by: group,
    time_bucket: bucket,
    currency,
    summary: { ...groupFigures(picked), by_channel: { online: groupFigures(picked.filter((r) => channelOf(r) === 'online')), direct: groupFigures(picked.filter((r) => channelOf(r) === 'direct')) } },
    sources: page.rows,
    pagination: page.pagination,
  }
}

/* ---------------------------------------------------------------------------
   Accounting: payouts
--------------------------------------------------------------------------- */

/**
 * @typedef {{
 *   id: string, provider: string, provider_payout_id: string, payout_date: string, currency: string,
 *   amount_cents: number, status: 'paid' | 'pending' | 'failed' | 'voided', note: string | null,
 *   payment_ids: string[], refund_ids: string[],
 *   created_at: string, recorded_by: string | null,
 * }} PayoutRecord
 */

const PAYOUT_STATUS = ['paid', 'pending', 'failed']

/**
 * Every payment and refund on the ledger, by id: what a payout can cover.
 *
 * @param {State} s
 */
function ledgerOf(s) {
  return new Map(
    movements(rowsOf(s)).map((t) => [
      t.id,
      {
        kind: /** @type {'payment' | 'refund'} */ (t.side),
        id: t.id,
        booking_id: t.r.id,
        customer_id: t.r.customerId,
        at: t.at,
        day: t.day,
        amount_cents: t.amount,
        processing_fee_cents: -t.fee,
        tax_cents: Math.round(taxShare(t)),
        method: t.side === 'payment' ? (t.r.payments.find((p) => p.id === t.id)?.method ?? null) : null,
        reference: (t.side === 'payment' ? t.r.payments : t.r.refunds).find((p) => p.id === t.id)?.reference ?? null,
        currency: t.r.currency,
      },
    ]),
  )
}

/** @typedef {ReturnType<typeof ledgerOf> extends Map<string, infer V> ? V : never} LedgerItem */

/**
 * The sample workspace's payouts as staff would have typed them in from the
 * payment provider's statements: the card gateway's payouts (`s.payouts`),
 * each covering the card payments and refunds that landed that day. The
 * gateway keeps its fees out of what it pays, and the ledger doesn't know
 * them, so each one differs from the ledger's net by its fees.
 *
 * @param {State} s
 * @returns {PayoutRecord[]}
 */
export function seedPayouts(s) {
  const ledger = [...ledgerOf(s).values()]
  const byRef = new Map(ledger.filter((x) => x.reference).map((x) => [x.reference, x]))
  const expected = new Map(expectedPayouts({ bookings: s.bookings, disputes: s.disputes ?? [], orphans: s.orphanedPayments ?? [] }, s.workspace.timezone).map((d) => [d.date, d]))
  return (s.payouts ?? []).map((p) => {
    const d = expected.get(p.arrivedOn)
    const covers = [...(d?.charges ?? []), ...(d?.refunds ?? [])].map((c) => byRef.get(c.ref)).filter((x) => x !== undefined)
    return {
      id: `payout-${p.id}`,
      provider: 'stripe',
      provider_payout_id: p.id,
      payout_date: zonedInstant(p.arrivedOn, '12:00', s.workspace.timezone),
      currency: 'usd',
      amount_cents: p.amount.amount_cents,
      status: /** @type {const} */ ('paid'),
      note: 'Typed in from the Stripe payout report.',
      payment_ids: covers.filter((x) => x.kind === 'payment').map((x) => x.id),
      refund_ids: covers.filter((x) => x.kind === 'refund').map((x) => x.id),
      created_at: out(utc(`${p.arrivedOn}T13:00:00Z`)) ?? '',
      recorded_by: 'u-omar',
    }
  })
}

/** The ledger rows a payout covers. @param {PayoutRecord} p @param {Map<string, LedgerItem>} ledger */
const coveredBy = (p, ledger) => [...p.payment_ids, ...p.refund_ids].map((id) => ledger.get(id)).filter((x) => x !== undefined)

/** A payout as the report lists it. @param {PayoutRecord} p @param {Map<string, LedgerItem>} ledger @param {string} tz */
function payoutRow(p, ledger, tz) {
  const items = coveredBy(p, ledger)
  const pays = items.filter((x) => x.kind === 'payment')
  const backs = items.filter((x) => x.kind === 'refund')
  const gross = sum(pays.map((x) => x.amount_cents))
  const refunds = sum(backs.map((x) => x.amount_cents))
  const fees = sum(items.map((x) => x.processing_fee_cents))
  const computed = gross + refunds + fees
  return {
    // The provider's own id; `id` is the record's, which the endpoints take.
    payout_id: p.provider_payout_id,
    id: p.id,
    provider: p.provider,
    status: p.status,
    payout_date: out(utc(p.payout_date)),
    payout_date_local: localIso(p.payout_date, tz),
    currency: p.currency,
    gross_payment_cents: gross,
    refund_cents: refunds,
    tax_paid_cents: sum(items.map((x) => x.tax_cents)),
    processing_fees_cents: fees,
    net_payout_cents: p.amount_cents,
    computed_net_cents: computed,
    difference_cents: p.amount_cents - computed,
    payment_count: pays.length,
    refund_count: backs.length,
    note: p.note,
    has_items: items.length > 0,
  }
}

/** @typedef {ReturnType<typeof payoutRow>} PayoutRow */

/** Payouts added up. Only the paid ones count towards what was paid out. @param {PayoutRow[]} xs */
function payoutTotals(xs) {
  const paid = xs.filter((x) => x.status === 'paid')
  const all = (/** @type {'gross_payment_cents' | 'refund_cents' | 'tax_paid_cents' | 'processing_fees_cents' | 'computed_net_cents' | 'payment_count' | 'refund_count'} */ k) => sum(xs.map((x) => x[k]))
  return {
    payout_count: xs.length,
    gross_payment_cents: all('gross_payment_cents'),
    refund_cents: all('refund_cents'),
    tax_paid_cents: all('tax_paid_cents'),
    processing_fees_cents: all('processing_fees_cents'),
    computed_net_cents: all('computed_net_cents'),
    payment_count: all('payment_count'),
    refund_count: all('refund_count'),
    net_payout_cents: sum(paid.map((x) => x.net_payout_cents)),
    difference_cents: sum(paid.map((x) => x.difference_cents)),
  }
}

/**
 * GET /payouts — only payouts on record, each with the provider's own id:
 * what its payments, refunds, tax and fees come to on the ledger, beside
 * what the provider actually paid, and the difference. Voided ones never
 * appear. What no payout covers is `unsettled`, as totals: the service
 * doesn't list those payments. The booking filters don't apply.
 *
 * @param {State} s
 * @param {PayoutRecord[]} recorded
 * @param {Query} q
 */
export function payouts(s, recorded, q) {
  const { today, tz } = context(s)
  const w = span(q, today, 'payouts')
  const f = scopeOf({ currency: q.currency })
  const provider = q.provider ? String(q.provider).toLowerCase() : null
  const status = oneOf(q.status, 'status', PAYOUT_STATUS)
  const group = oneOf(q.group_by, 'group_by', ['payout', 'day', 'month']) ?? 'payout'
  const ledger = ledgerOf(s)
  const onRecord = recorded.filter((p) => p.status !== 'voided')
  const picked = onRecord
    .filter((p) => (!status || p.status === status) && (!provider || p.provider === provider) && (!f.currency || p.currency === f.currency) && inSpan(localDate(p.payout_date, tz), w))
    .sort((a, b) => b.payout_date.localeCompare(a.payout_date) || a.id.localeCompare(b.id))
  const currency = currencyOf(picked, f)
  const list = picked.map((p) => payoutRow(p, ledger, tz))
  const settled = new Set(onRecord.flatMap((p) => [...p.payment_ids, ...p.refund_ids]))
  const open = [...ledger.values()].filter((x) => !settled.has(x.id) && inSpan(x.day, w) && (!f.currency || x.currency === f.currency))
  const rows =
    group === 'payout'
      ? list
      : [...groupBy(list, (x) => String(x.payout_date_local).slice(0, group === 'day' ? 10 : 7))].sort(([a], [b]) => b.localeCompare(a)).map(([key, xs]) => ({ bucket: key, label: group === 'day' ? dayLabel(key) : monthLabel(key), currency: xs[0].currency, ...payoutTotals(xs) }))
  const page = paged(/** @type {any[]} */ (rows), q)
  const openPays = open.filter((x) => x.kind === 'payment')
  const openBacks = open.filter((x) => x.kind === 'refund')
  const openFees = sum(open.map((x) => x.processing_fee_cents))
  return {
    ...frame(s, 'payouts', w, f, 'included'),
    group_by: group,
    report_on: 'payout_date',
    payout_records_available: true,
    currency,
    summary: {
      ...payoutTotals(list),
      by_status: Object.fromEntries(
        PAYOUT_STATUS.map((k) => {
          const xs = list.filter((x) => x.status === k)
          return [k, { count: xs.length, net_payout_cents: sum(xs.map((x) => x.net_payout_cents)) }]
        }),
      ),
    },
    unsettled: {
      payment_count: openPays.length,
      refund_count: openBacks.length,
      gross_payment_cents: sum(openPays.map((x) => x.amount_cents)),
      refund_cents: sum(openBacks.map((x) => x.amount_cents)),
      processing_fees_cents: openFees,
      net_cents: sum(open.map((x) => x.amount_cents)) + openFees,
      note: 'Recorded in the ledger but not in any payout: not yet paid out.',
    },
    payouts: page.rows,
    pagination: page.pagination,
  }
}

/** GET /v2/admin/payouts/{id} — the record, and the payments and refunds it covers. @param {State} s @param {PayoutRecord[]} recorded @param {string} id */
export function payoutDetail(s, recorded, id) {
  const p = recorded.find((x) => x.id === id)
  if (!p) throw new Refusal(404, 'PAYOUT_NOT_FOUND', 'Payout not found.')
  const items = coveredBy(p, ledgerOf(s))
  // Here amounts and fees are both positive: which list one is in says which way it went.
  const line = (/** @type {LedgerItem} */ x) => ({ id: x.id, booking_id: x.booking_id, amount_cents: Math.abs(x.amount_cents), processing_fee_cents: Math.abs(x.processing_fee_cents), at: out(x.at) })
  return {
    id: p.id,
    provider: p.provider,
    provider_payout_id: p.provider_payout_id,
    payout_date: out(utc(p.payout_date)),
    currency: p.currency,
    amount_cents: p.amount_cents,
    status: p.status,
    note: p.note,
    recorded_by: p.recorded_by,
    created_at: p.created_at,
    payments: items.filter((x) => x.kind === 'payment').map(line),
    refunds: items.filter((x) => x.kind === 'refund').map(line),
  }
}

/**
 * GET /v2/payments — payments on the ledger, newest first, by when the money
 * came in. It doesn't say which are in a payout already, and it has no
 * refunds.
 *
 * @param {State} s
 * @param {Query} q
 */
export function ledgerPayments(s, q) {
  const from = q.date_from ? Date.parse(q.date_from) : -Infinity
  const to = q.date_to ? Date.parse(q.date_to) : Infinity
  return {
    payments: [...ledgerOf(s).values()]
      .filter((x) => x.kind === 'payment' && Date.parse(x.at) >= from && Date.parse(x.at) < to)
      .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
      .slice(0, Number(q.limit) || 100)
      .map((x) => ({ id: x.id, booking_id: x.booking_id, customer_id: x.customer_id, amount_cents: x.amount_cents, processing_fee_cents: Math.abs(x.processing_fee_cents), currency: x.currency, method: x.method, reference: x.reference, status: 'recorded', received_at: out(x.at) })),
  }
}

/**
 * POST /v2/admin/payouts — a payout typed in from a provider's statement.
 * The provider's own payout id is required, never made up, and never used
 * twice, voided or not. A payment or refund can be in one payout at most.
 *
 * @param {State} s
 * @param {PayoutRecord[]} recorded
 * @param {Record<string, any>} body
 * @param {string | null} by
 * @param {string} now
 * @returns {PayoutRecord}
 */
export function recordPayout(s, recorded, body, by, now) {
  /** @type {Record<string, string>} */
  const fields = {}
  const text = (/** @type {unknown} */ v) => (typeof v === 'string' ? v.trim() : '')
  if (!text(body.provider)) fields.provider = 'Field required'
  if (!text(body.provider_payout_id)) fields.provider_payout_id = 'Field required'
  else if (text(body.provider_payout_id).length > 128) fields.provider_payout_id = 'String should have at most 128 characters'
  if (Number.isNaN(Date.parse(text(body.payout_date)))) fields.payout_date = 'Input should be a valid datetime'
  else if (!/(Z|[+-]\d{2}:\d{2})$/.test(text(body.payout_date))) fields.payout_date = 'timestamps must include a timezone offset (e.g. 2026-08-14T13:00:00Z)'
  if (!Number.isInteger(body.amount_cents)) fields.amount_cents = 'Input should be a valid integer'
  if (!/^[a-z]{3}$/i.test(text(body.currency))) fields.currency = 'String should have 3 characters'
  const names = Object.keys(fields)
  if (names.length) throw new Refusal(422, 'VALIDATION_FAILED', `Check ${names[0].replaceAll('_', ' ')}: ${fields[names[0]].toLowerCase()}${names.length > 1 ? ` (and ${names.length - 1} more)` : ''}.`, { fields })
  const ids = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.map(String) : [])
  const ledger = ledgerOf(s)
  const wanted = { payment: ids(body.payment_ids), refund: ids(body.refund_ids) }
  for (const kind of /** @type {const} */ (['payment', 'refund'])) {
    const missing = wanted[kind].filter((id) => ledger.get(id)?.kind !== kind)
    if (missing.length) throw new Refusal(400, 'VALIDATION_FAILED', `These ${kind}s are not on record for this company: ${missing.join(', ')}.`)
    const taken = wanted[kind].flatMap((id) => recorded.filter((p) => p.status !== 'voided' && (p.payment_ids.includes(id) || p.refund_ids.includes(id))).map((p) => ({ id, payout_id: p.id })))
    if (taken.length) throw new Refusal(409, 'PAYOUT_CONFLICT', `These ${kind}s are already in a payout.`, { problem: { items: taken.slice(0, 10) } })
  }
  const provider = text(body.provider).toLowerCase()
  if (recorded.some((p) => p.provider === provider && p.provider_payout_id === text(body.provider_payout_id))) throw new Refusal(409, 'PAYOUT_CONFLICT', 'This payout is already recorded.', { problem: { provider, provider_payout_id: text(body.provider_payout_id) } })
  return {
    id: `payout-${now.replace(/\D/g, '').slice(0, 14)}-${recorded.length + 1}`,
    provider,
    provider_payout_id: text(body.provider_payout_id),
    payout_date: new Date(body.payout_date).toISOString(),
    currency: text(body.currency).toLowerCase(),
    amount_cents: body.amount_cents,
    status: 'paid',
    note: text(body.note) || null,
    payment_ids: wanted.payment,
    refund_ids: wanted.refund,
    created_at: out(utc(now)) ?? now,
    recorded_by: by,
  }
}

/**
 * POST /v2/admin/payouts/{id}/void — a payout entered in error: the record
 * stays, out of the report, and its payments are unsettled again. It takes no
 * reason, and voiding twice is harmless.
 *
 * @param {PayoutRecord[]} recorded
 * @param {string} id
 * @returns {PayoutRecord}
 */
export function voidPayout(recorded, id) {
  const p = recorded.find((x) => x.id === id)
  if (!p) throw new Refusal(404, 'PAYOUT_NOT_FOUND', 'Payout not found.')
  return { ...p, status: 'voided', payment_ids: [], refund_ids: [] }
}
