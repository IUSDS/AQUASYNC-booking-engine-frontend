import { FAMILIES, PAYOUT_STATUSES, PRESET_LABELS, REPORT_DEFAULTS, commonQuery, familyOf, resolveRange, windowFor, windowQuery } from '../../../domain/reports'

/**
 * The report center's map: its tabs, the reports each one offers (`report`
 * in the URL picks one), what each of those is asked for, and how a saved
 * report — a report name and its parameters, as the booking service keeps
 * it — opens again as the console view that shows it.
 *
 * @typedef {keyof typeof FAMILIES} Family
 * @typedef {{
 *   key: string,
 *   label: string,
 *   report: string,
 *   family: Family | null,
 *   basis: boolean,
 *   filters: 'all' | 'currency' | 'none',
 *   group?: 'sales' | 'bookings',
 * }} View
 * @typedef {{ range: string, from: string, to: string, basis: 'created' | 'departure', yacht: string, status: string[], source: string, user: string, currency: string }} Filters
 */

export const TABS = /** @type {const} */ ([
  { path: '', label: 'Overview' },
  { path: 'performance', label: 'Performance' },
  { path: 'operations', label: 'Operations' },
  { path: 'customers', label: 'Customers & marketing' },
  { path: 'accounting', label: 'Accounting' },
  { path: 'custom', label: 'Custom report' },
  { path: 'saved', label: 'Saved reports' },
])

/**
 * Each tab's reports. `family` is the preset list the filter card offers
 * (for a rebuilt report, the one `familyOf` says it takes), `basis` whether it offers "Count
 * bookings by", `filters` whether it offers the common filters (`all`), only
 * a currency once one is chosen (`currency`), or none. A view that shows
 * several reports names the one it saves as.
 *
 * @type {Record<string, View[]>}
 */
export const VIEWS = {
  '': [{ key: '', label: 'Overview', report: 'overview', family: 'period', basis: true, filters: 'none' }],
  performance: [
    { key: 'daily-sales', label: 'Daily sales', group: 'sales', report: 'sales', family: 'period', basis: false, filters: 'all' },
    { key: 'monthly-sales', label: 'Monthly sales', group: 'sales', report: 'sales', family: 'period', basis: false, filters: 'all' },
    { key: 'sales-item', label: 'Sales by item', group: 'sales', report: 'sales-by-item', family: 'period', basis: true, filters: 'all' },
    { key: 'sales-user', label: 'Sales by user', group: 'sales', report: 'sales-by-user', family: 'period', basis: false, filters: 'all' },
    { key: 'daily-bookings', label: 'Daily bookings', group: 'bookings', report: 'bookings', family: 'period', basis: true, filters: 'all' },
    { key: 'monthly-bookings', label: 'Monthly bookings', group: 'bookings', report: 'bookings', family: 'period', basis: true, filters: 'all' },
    { key: 'bookings-item', label: 'Bookings by item', group: 'bookings', report: 'bookings-by-item', family: 'period', basis: true, filters: 'all' },
    { key: 'bookings-user', label: 'Bookings by user', group: 'bookings', report: 'bookings-by-user', family: 'period', basis: false, filters: 'all' },
    { key: 'bookings-customer', label: 'Bookings by customer', group: 'bookings', report: 'bookings-by-customer', family: 'period', basis: false, filters: 'all' },
  ],
  operations: [
    { key: '', label: 'Readiness & cancellations', report: 'cancelled-bookings', family: 'report', basis: false, filters: 'currency' },
    { key: 'booking-details', label: 'Booking details', report: 'booking-details', family: 'report', basis: true, filters: 'all' },
    { key: 'crew', label: 'Crew', report: 'crew', family: 'report', basis: true, filters: 'all' },
    { key: 'resources', label: 'Resource usage', report: 'resource-usage', family: 'report', basis: false, filters: 'all' },
  ],
  customers: [
    { key: '', label: 'Contacts', report: 'contacts', family: 'report', basis: false, filters: 'all' },
    { key: 'customer-types', label: 'Customer types', report: 'customer-types', family: 'period', basis: false, filters: 'all' },
    { key: 'booking-sources', label: 'Booking sources', report: 'booking-sources', family: 'report', basis: false, filters: 'all' },
  ],
  accounting: [
    // Reconciliation wasn't rebuilt and keeps its own presets; underpaid gets the dates they stand for.
    { key: '', label: 'Reconciliation & underpaid', report: 'underpaid-bookings', family: 'accounting', basis: false, filters: 'currency' },
    { key: 'payouts', label: 'Payouts', report: 'payouts', family: 'report', basis: false, filters: 'currency' },
  ],
  custom: [{ key: '', label: 'Custom report', report: 'bookings-by-item', family: 'period', basis: false, filters: 'all' }],
  saved: [{ key: '', label: 'Saved reports', report: '', family: null, basis: false, filters: 'none' }],
}

/** The view a tab shows for `report` in the URL — its first when unknown. @param {string} tab @param {string | null} key */
export function viewOf(tab, key) {
  const list = VIEWS[tab] ?? VIEWS['']
  return list.find((v) => v.key === (key ?? '')) ?? list[0]
}

/** The window a view's filter card shows when none is chosen. @param {View} v */
export const fallbackOf = (v) => /** @type {keyof typeof PRESET_LABELS} */ (REPORT_DEFAULTS[v.report] ?? (v.family ? FAMILIES[v.family].fallback : 'last_30_days'))

/** Booking statuses the URL may carry. */
const STATUS_VALUES = new Set(['hold', 'confirmed', 'in_progress', 'completed', 'cancelled'])

/** Every filter in the URL that carries from tab to tab. */
export const SHARED = ['range', 'from', 'to', 'basis', 'yacht', 'status', 'source', 'user', 'currency']

/** Page numbers in the URL: they go back to the first page whenever another filter changes. */
export const PAGE_KEYS = ['page', 'cpage', 'upage']

/** @param {URLSearchParams} params @returns {Filters} */
export function filtersOf(params) {
  return {
    range: params.get('range') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    basis: params.get('basis') === 'departure' ? 'departure' : 'created',
    yacht: params.get('yacht') ?? '',
    status: (params.get('status') ?? '').split(',').filter((x) => STATUS_VALUES.has(x)),
    source: params.get('source') ?? '',
    user: params.get('user') ?? '',
    currency: (params.get('currency') ?? '').toLowerCase(),
  }
}

/**
 * The window and filters a rebuilt report is asked for: its own default
 * when no dates are chosen; the common filters where the view offers them,
 * else only a currency once one has been chosen.
 *
 * @param {string} report
 * @param {Filters} filters
 * @param {string} today
 * @param {'all' | 'currency'} [scope]
 */
export function reportQuery(report, filters, today, scope = 'all') {
  const w = windowFor(familyOf(report), filters, today, REPORT_DEFAULTS[report])
  const extra = scope === 'all' ? commonQuery(filters) : filters.currency ? { currency: filters.currency } : {}
  return { ...windowQuery(w), ...extra }
}

/** The dates a query covers, for a line under the filters when no answer has said yet. @param {Record<string, any>} q @param {string} today */
export function datesOf(q, today) {
  if (q.from && q.to) return { from: q.from, to: q.to }
  if (q.start_date && q.end_date) return { from: q.start_date, to: q.end_date }
  return q.period ? resolveRange(q.period, today) : null
}

/** Rows on a page, unless the URL asks for another number. */
export const PAGE_SIZES = [25, 50, 100, 250, 1000]
const DEFAULT_ROWS = 100

/**
 * A long table's page from the URL (`page`, `rows`, or with a prefix when a
 * tab pages two tables) and the `limit`/`offset` it asks for. The service
 * pages by `limit` (up to 10,000) and `offset`; the summary is always over
 * every row.
 *
 * @param {URLSearchParams} params
 * @param {string} [prefix]
 */
export function pagingOf(params, prefix = '') {
  const page = Math.max(1, Math.floor(Number(params.get(`${prefix}page`)) || 1))
  const asked = Math.floor(Number(params.get(`${prefix}rows`)) || 0)
  const rows = asked >= 1 && asked <= 10000 ? asked : DEFAULT_ROWS
  return { page, rows, prefix, query: { limit: rows, offset: (page - 1) * rows } }
}

/** @typedef {ReturnType<typeof pagingOf>} Paging */

/**
 * The money columns the cancellations table always shows. They're sent with
 * any column choice, so ticking columns never drops them.
 */
export const CANCEL_MONEY = ['booking_total_cents', 'paid_cents', 'cancellation_fee_cents', 'refund_due_cents', 'refunded_cents', 'refund_outstanding_cents', 'retained_cents']

/** What the underpaid table always shows beside the money, whatever columns are ticked. Sent the same way. */
export const UNDERPAID_FIXED = ['payment_stage', 'deposit_outstanding_cents']

/* ---------------------------------------------------------------------------
   Saved reports → the console view that shows them
--------------------------------------------------------------------------- */

/** @param {unknown} v */
const list = (v) => [v ?? []].flat().filter((x) => x !== undefined && x !== null && x !== '').map(String)

/** @param {unknown} v */
const str = (v) => (v === undefined || v === null ? '' : String(v))

/**
 * Where each report opens: the tab, the view (`report` in the URL) and the
 * tab's own choices, from the saved parameters.
 *
 * @type {Record<string, (p: Record<string, any>) => { tab: string, key?: string, basisOn?: boolean, extra?: Record<string, string> }>}
 */
const ROUTES = {
  overview: () => ({ tab: '' }),
  sales: (p) => ({ tab: 'performance', key: p.group_by === 'month' ? 'monthly-sales' : '' }),
  bookings: (p) => ({ tab: 'performance', key: p.group_by === 'day' ? 'daily-bookings' : 'monthly-bookings' }),
  'bookings-by-item': (p) => (list(p.columns).length ? { tab: 'custom', extra: { on: str(p.report_on) === 'created' ? '' : str(p.report_on), group: str(p.group_by) === 'created_month' ? '' : str(p.group_by), cols: list(p.columns).join(',') } } : { tab: 'performance', key: 'bookings-item', extra: { on: str(p.report_on), group: str(p.group_by) } }),
  'sales-by-item': (p) => (list(p.columns).length ? { tab: 'custom', extra: { kind: 'sales', on: str(p.report_on) === 'created' ? '' : str(p.report_on), group: str(p.group_by) === 'created_month' ? '' : str(p.group_by), cols: list(p.columns).join(',') } } : { tab: 'performance', key: 'sales-item', extra: { on: str(p.report_on), group: str(p.group_by) } }),
  'bookings-by-user': () => ({ tab: 'performance', key: 'bookings-user' }),
  'sales-by-user': () => ({ tab: 'performance', key: 'sales-user' }),
  'bookings-by-customer': () => ({ tab: 'performance', key: 'bookings-customer' }),
  'cancelled-bookings': (p) => ({ tab: 'operations', extra: { ccols: list(p.columns).filter((c) => !CANCEL_MONEY.includes(c)).join(',') } }),
  'unsigned-documents': () => ({ tab: 'operations' }),
  'crew-payments': () => ({ tab: 'operations' }),
  'booking-details': (p) => ({ tab: 'operations', key: 'booking-details', basisOn: true, extra: { payments: String(p.include_payments) === 'true' ? '1' : '' } }),
  crew: (p) => ({ tab: 'operations', key: 'crew', basisOn: true, extra: { astatus: str(p.assignment_status), crew: str(p.crew_member_id) } }),
  'resource-usage': (p) => ({ tab: 'operations', key: 'resources', extra: { resource: str(p.resource_id), rkind: str(p.kind) } }),
  'underpaid-bookings': (p) => ({ tab: 'accounting', extra: { ucols: list(p.columns).filter((c) => !UNDERPAID_FIXED.includes(c)).join(','), stage: str(p.payment_stage) } }),
  'payment-reconciliation': () => ({ tab: 'accounting' }),
  payouts: (p) => ({ tab: 'accounting', key: 'payouts', extra: { provider: str(p.provider), pstatus: str(p.status) in PAYOUT_STATUSES ? str(p.status) : '', pgroup: p.group_by === 'day' || p.group_by === 'month' ? p.group_by : '' } }),
  contacts: (p) => ({ tab: 'customers', extra: { optin: str(p.marketing_opt_in) === 'true' ? 'yes' : str(p.marketing_opt_in) === 'false' ? 'no' : '', country: str(p.country), lang: str(p.language), q: str(p.search) } }),
  'customer-types': (p) => ({ tab: 'customers', key: 'customer-types', extra: { class: p.classification === 'business_individual' ? 'business_individual' : '' } }),
  'booking-sources': (p) => ({ tab: 'customers', key: 'booking-sources', extra: { sgroup: p.group_by === 'source' || p.group_by === 'widget' ? p.group_by : '', bucket: p.time_bucket === 'day' || p.time_bucket === 'month' ? p.time_bucket : '' } }),
}

/**
 * The console link that opens a saved report: its tab and view, its dates
 * (a preset stays a preset), what bookings are counted by, the common
 * filters and the view's own choices. Null for a report the console doesn't
 * show. A link saved before the service kept reports is its own.
 *
 * @param {{ report?: string, params?: Record<string, any>, link?: string }} saved
 * @returns {string | null}
 */
export function consoleLink(saved) {
  if (saved.link) return saved.link
  const route = ROUTES[saved.report ?? '']
  if (!route) return null
  const p = saved.params ?? {}
  const r = route(p)
  const q = new URLSearchParams()
  if (r.key) q.set('report', r.key)
  const from = p.from ?? p.start_date
  const to = p.to ?? p.end_date
  if (from && to) {
    q.set('range', 'custom')
    q.set('from', String(from))
    q.set('to', String(to))
  } else if (typeof p.period === 'string' && p.period in PRESET_LABELS) q.set('range', p.period)
  if (p.date_basis === 'departure' || (r.basisOn && p.report_on === 'availability')) q.set('basis', 'departure')
  if (p.yacht_id) q.set('yacht', String(p.yacht_id))
  if (list(p.status).length) q.set('status', list(p.status).join(','))
  if (p.source) q.set('source', String(p.source))
  if (p.user_id) q.set('user', String(p.user_id))
  if (p.currency && r.tab !== '') q.set('currency', String(p.currency))
  for (const [k, v] of Object.entries(r.extra ?? {})) if (v) q.set(k, v)
  const qs = q.toString()
  return `/reports${r.tab ? `/${r.tab}` : ''}${qs ? `?${qs}` : ''}`
}

/**
 * What a saved report is, in words: the view's name and its tab.
 *
 * @param {{ report?: string, params?: Record<string, any>, link?: string }} saved
 */
export function savedViewName(saved) {
  const link = consoleLink(saved)
  if (!link) return { view: saved.report ? saved.report.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase()) : 'Report', tab: null }
  const url = new URL(link, 'http://console')
  const tab = url.pathname.split('/')[2] ?? ''
  const view = viewOf(tab, url.searchParams.get('report'))
  const tabLabel = TABS.find((t) => t.path === tab)?.label ?? 'Overview'
  return { view: tab === 'custom' ? (url.searchParams.get('kind') === 'sales' ? 'Sales by item' : 'Bookings by item') : view.label, tab: tabLabel }
}
