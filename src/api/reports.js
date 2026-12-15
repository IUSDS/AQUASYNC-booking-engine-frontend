import { del, get, patch, post } from './http'
import { CONNECTED, COMPANY_ID } from './source'
import { getState } from './store'
import * as sample from '../domain/reportsApi'

/**
 * Reports & insights: the booking service's read-only report endpoints,
 * `/v2/admin/reports/*`, rebuilt in November 2026
 * (integration/embeds/reports-and-widget-backend.md, Part II), plus saved
 * reports (`/reports/saved`) and recording payouts (`/v2/admin/payouts`).
 *
 * Each function answers the way every action in `api/` does —
 * `{ ok: true, data }` or `{ ok: false, error }` — and never throws.
 * Connected, it asks the service; on the sample workspace it works the same
 * answer out of the console's own records (domain/reportsApi.js), in the
 * service's shape, so one screen serves both.
 *
 * Reports are read when a screen asks for them, not loaded with the console:
 * they're aggregates over a window the reader picks, so there's nothing to
 * keep. Money is cents everywhere except bookings by customer, which the
 * service still sends in whole units.
 *
 * Every rebuilt report also has `.csv(query)`: the service's own CSV of it —
 * every row, not a page, money in decimal units with a closing Total row —
 * as a Blob, read with the tenant header. Only when connected; the sample
 * workspace's screens write their CSV themselves.
 *
 * @typedef {import('./http').HttpResult} HttpResult
 * @typedef {Record<string, unknown>} Query
 * @typedef {{ signal?: AbortSignal }} Options
 * @typedef {((q?: Query, o?: Options) => Promise<HttpResult>) & { csv: (q?: Query, o?: Options) => Promise<HttpResult> }} Report
 */

const PATH = '/v2/admin/reports'

/**
 * A sample answer as the service's result: a `Refusal` carries the status,
 * code and fields a connected call would get.
 *
 * @param {() => unknown} work
 * @returns {HttpResult}
 */
function answer(work) {
  try {
    const data = work()
    if (data === null) return { ok: false, status: 404, code: 'BOOKING_NOT_FOUND', error: 'That booking isn’t in this workspace.' }
    return { ok: true, status: 200, data }
  } catch (err) {
    if (err instanceof sample.Refusal) return { ok: false, status: err.status, code: err.code, error: err.message, ...(err.fields ? { fields: err.fields } : {}), ...(err.problem ? { problem: err.problem } : {}) }
    return { ok: false, status: 400, code: 'VALIDATION_FAILED', error: err instanceof Error ? err.message : 'Check the dates.' }
  }
}

/**
 * @param {string} path
 * @param {Query | undefined} query
 * @param {Options | undefined} options
 * @param {(s: import('./store').WorkspaceState) => unknown} local
 * @returns {Promise<HttpResult>}
 */
async function read(path, query, options, local) {
  if (CONNECTED) return get(`${PATH}${path}`, { query, signal: options?.signal })
  return answer(() => local(getState()))
}

/**
 * The tables saved reports and payouts live in are added to the booking
 * service by hand, and until they are it answers 503 naming the file to run —
 * no use to the person reading it here.
 */
const NOT_SET_UP = {
  SAVED_REPORTS_NOT_READY: 'The booking service isn’t set up to keep saved reports yet.',
  PAYOUTS_NOT_READY: 'The booking service isn’t set up to keep payouts yet.',
}

/** @param {Promise<HttpResult>} asked @returns {Promise<HttpResult>} */
async function plainly(asked) {
  const r = await asked
  const words = r.ok ? undefined : NOT_SET_UP[/** @type {keyof typeof NOT_SET_UP} */ (r.code ?? '')]
  return words ? { .../** @type {import('./http').HttpFailure} */ (r), error: words } : r
}

/** Never sent with an export: it is every row, and the format is CSV. @param {Query | undefined} q */
const forExport = (q) => ({ ...q, limit: undefined, offset: undefined, format: 'csv' })

/**
 * A rebuilt report: read it, or download it as the service's CSV.
 *
 * @param {string} path
 * @param {(s: import('./store').WorkspaceState, q: Query) => unknown} local
 * @returns {Report}
 */
function report(path, local) {
  /** @param {Query} [q] @param {Options} [o] */
  const fn = (q, o) => read(path, q, o, (s) => local(s, q ?? {}))
  /** @param {Query} [q] @param {Options} [o] @returns {Promise<HttpResult>} */
  const csv = async (q, o) => {
    if (!CONNECTED) return { ok: false, status: 0, code: 'NOT_CONNECTED', error: 'The sample workspace writes its own CSV.' }
    // A whole year of booking details is a big file: give it longer than a page.
    return get(`${PATH}${path}`, { query: forExport(q), as: 'blob', signal: o?.signal, timeout: 120000 })
  }
  return Object.assign(fn, { csv })
}

/* ---------------------------------------------------------------------------
   Not rebuilt: the overview, unsigned documents and payment reconciliation
--------------------------------------------------------------------------- */

/** The dashboard in one call. @param {Query} [q] @param {Options} [o] */
export const overview = (q, o) => read('/overview', q, o, (s) => sample.overview(s, q ?? {}))

/** The signature chase list. @param {Query} [q] @param {Options} [o] */
export const unsignedDocuments = (q, o) => read('/unsigned-documents', q, o, (s) => sample.unsignedDocuments(s, q ?? {}))

/** Booked beside paid, every booking. @param {Query} [q] @param {Options} [o] */
export const reconciliation = (q, o) => read('/payment-reconciliation', q, o, (s) => sample.reconciliation(s, q ?? {}))

/**
 * One booking's whole payment picture — by its id or its reference.
 *
 * @param {string} bookingId
 * @param {Options} [o]
 */
export const reconciliationDetail = (bookingId, o) => read(`/payment-reconciliation/${encodeURIComponent(bookingId)}`, undefined, o, (s) => sample.reconciliationDetail(s, bookingId))

/* ---------------------------------------------------------------------------
   Performance
--------------------------------------------------------------------------- */

/** Bookings per month or day, with the money line, on the booking's bucket. */
export const bookings = report('/bookings', sample.bookings)

/** Money moved per month or day, on the day it moved. */
export const sales = report('/sales', sample.sales)

/** The tick list for bookings by item. @param {Options} [o] */
export const bookingsByItemColumns = (o) => read('/bookings-by-item/columns', undefined, o, () => ({ columns: sample.ITEM_COLUMNS }))

/** Bookings per product (yacht + tour). */
export const bookingsByItem = report('/bookings-by-item', sample.bookingsByItem)

/** The tick list for sales by item. @param {Options} [o] */
export const salesByItemColumns = (o) => read('/sales-by-item/columns', undefined, o, () => ({ columns: sample.SALES_ITEM_COLUMNS }))

/** Money collected and refunded per product. */
export const salesByItem = report('/sales-by-item', sample.salesByItem)

/** What each seller sold — staff, online and unattributed apart — in cents, fees negative. */
export const bookingsByUser = report('/bookings-by-user', sample.bookingsByUser)

/** Money moved, credited to whoever made the booking. */
export const salesByUser = report('/sales-by-user', sample.salesByUser)

/** What each customer buys — money in whole units, fees positive. */
export const bookingsByCustomer = report('/bookings-by-customer', sample.bookingsByCustomer)

/* ---------------------------------------------------------------------------
   Operations
--------------------------------------------------------------------------- */

/** One row per booking: who, what, when, the price, the ledger and what's left. */
export const bookingDetails = report('/booking-details', sample.bookingDetails)

/** The tick list for cancelled bookings. @param {Options} [o] */
export const cancelledColumns = (o) => read('/cancelled-bookings/columns', undefined, o, () => ({ columns: sample.CANCELLED_COLUMNS }))

/** Cancelled bookings: paid, what the terms keep and owe, refunded, still owed, kept. */
export const cancelled = report('/cancelled-bookings', sample.cancelled)

/** Each crew member's trips, with the whole of each booking's money. */
export const crew = report('/crew', sample.crew)

/** Crew assignments and, where the schema keeps it, what was paid for them. */
export const crewPayments = report('/crew-payments', sample.crewPayments)

/** Each resource on each departure: needed, taken by extras, in use, left. */
export const resourceUsage = report('/resource-usage', sample.resourceUsage)

/* ---------------------------------------------------------------------------
   Customer & Marketing
--------------------------------------------------------------------------- */

/** One row per customer: details, marketing opt-in, where they are, what they booked. */
export const contacts = report('/contacts', sample.contacts)

/** Customers by a type worked out from their bookings or record — none is recorded. */
export const customerTypes = report('/customer-types', sample.customerTypes)

/** Online against direct, or each source or widget. */
export const bookingSources = report('/booking-sources', sample.bookingSources)

/* ---------------------------------------------------------------------------
   Accounting
--------------------------------------------------------------------------- */

/** The tick list for underpaid bookings. @param {Options} [o] */
export const underpaidColumns = (o) => read('/underpaid-bookings/columns', undefined, o, () => ({ columns: sample.UNDERPAID_COLUMNS }))

/** Bookings that still owe money — live ones, and trips completed with a balance. */
export const underpaid = report('/underpaid-bookings', sample.underpaid)

/**
 * The sample workspace's payouts on record, kept for the page's life like the
 * rest of its records. Seeded from its card gateway's payouts.
 *
 * @type {import('../domain/reportsApi').PayoutRecord[] | null}
 */
let samplePayouts = null
const payoutsOnRecord = () => (samplePayouts ??= sample.seedPayouts(getState()))

/** Payouts on record against the ledger, and what no payout covers yet. */
export const payouts = report('/payouts', (s, q) => sample.payouts(s, payoutsOnRecord(), q))

/** One payout and what it covers. @param {string} id @param {Options} [o] */
export function payout(id, o) {
  if (CONNECTED) return plainly(get(`/v2/admin/payouts/${encodeURIComponent(id)}`, { signal: o?.signal }))
  return Promise.resolve(answer(() => sample.payoutDetail(getState(), payoutsOnRecord(), id)))
}

/** The most payments the service lists at once. */
export const PAYMENTS_LISTED = 500

/**
 * Payments that came in between two instants, newest first: what a payout
 * could cover. The service doesn't say which are in a payout already (it
 * refuses those when the payout is recorded) and has no list of refunds.
 *
 * @param {{ date_from: string, date_to: string }} q ISO instants, the second left out
 * @param {Options} [o]
 */
export function paymentsIn(q, o) {
  const query = { status: 'recorded', limit: PAYMENTS_LISTED, ...q }
  if (CONNECTED) return get('/v2/payments', { query, signal: o?.signal })
  return Promise.resolve(answer(() => sample.ledgerPayments(getState(), query)))
}

/**
 * Record a payout from a provider's statement. No payment provider is
 * connected, so nothing arrives by itself: staff type each one in, with the
 * provider's own payout id. A 409 `PAYOUT_CONFLICT` says the id is on record
 * already or, with `problem.items`, which payments are in another payout.
 *
 * @param {{ provider: string, provider_payout_id: string, payout_date: string, amount_cents: number, currency: string, payment_ids: string[], note?: string }} body
 *   `payout_date` is an instant with its offset; `amount_cents` is what was paid out.
 */
export async function recordPayout(body) {
  if (CONNECTED) return plainly(post('/v2/admin/payouts', body))
  const s = getState()
  const list = payoutsOnRecord()
  return answer(() => {
    const made = sample.recordPayout(s, list, body, s.session.userId ?? null, new Date().toISOString())
    list.push(made)
    return sample.payoutDetail(s, list, made.id)
  })
}

/** A payout entered in error, voided; its payments are unsettled again. The service keeps no reason. @param {string} id */
export async function voidPayout(id) {
  if (CONNECTED) return plainly(post(`/v2/admin/payouts/${encodeURIComponent(id)}/void`))
  const list = payoutsOnRecord()
  return answer(() => {
    const next = sample.voidPayout(list, id)
    list.splice(list.findIndex((p) => p.id === id), 1, next)
    return sample.payoutDetail(getState(), list, id)
  })
}

/* ---------------------------------------------------------------------------
   Saved reports
--------------------------------------------------------------------------- */

/**
 * Saved reports: a name (one of a kind in the company), the report and its
 * parameters (`params`), kept by the service for the whole company. The
 * service takes only parameters a report takes (never `limit`, `offset`,
 * `format` or tenant ids) and answers with the `path` and `query` that run
 * it.
 *
 * On the sample workspace there is no service: they're kept in this
 * browser's storage, in the same shape. What was kept there before is still
 * listed: links (`{ name, path, at }`, a console URL) and reports whose
 * parameters went under `parameters`.
 *
 * @typedef {{ id: string, name: string, report: string, params: Record<string, unknown>, path: string, query: string, created_at: string, updated_at: string, link?: string }} SavedReport
 */

const SAVED_KEY = `aquasync.reports.saved.${COMPANY_ID || 'sample'}`

/** Parameters a saved report never keeps. */
const NOT_KEPT = new Set(['limit', 'offset', 'format', 'company_id', 'tenant_id'])

/** @param {Record<string, unknown>} params */
function kept(params) {
  return Object.fromEntries(Object.entries(params ?? {}).filter(([k, v]) => !NOT_KEPT.has(k) && v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)))
}

/** @param {Record<string, unknown>} params */
function queryOf(params) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : [v]) q.append(k, String(x))
  return q.toString()
}

/** @returns {SavedReport[]} */
function readLocal() {
  try {
    const list = JSON.parse(window.localStorage.getItem(SAVED_KEY) ?? '[]')
    if (!Array.isArray(list)) return []
    return list
      .filter((v) => v && typeof v.name === 'string')
      .map((v, i) =>
        typeof v.report === 'string'
          ? { ...v, params: v.params ?? v.parameters ?? {} }
          : // A link saved before reports had a server shape.
            { id: `link-${i}-${v.name}`, name: v.name, report: '', params: {}, path: '', query: '', created_at: v.at ?? '', updated_at: v.at ?? '', link: typeof v.path === 'string' && v.path.startsWith('/reports') ? v.path : '/reports' },
      )
  } catch {
    return []
  }
}

/** @param {SavedReport[]} list */
function writeLocal(list) {
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

const blocked = () => ({ ok: /** @type {const} */ (false), status: 0, code: 'STORAGE_BLOCKED', error: 'This browser isn’t keeping saved reports (storage is blocked). Bookmark the page instead.' })

/** What the service would refuse in a name: none, or one already used. @param {SavedReport} v @param {SavedReport[]} list */
function named(v, list) {
  if (!v.name.trim()) return new sample.Refusal(422, 'VALIDATION_FAILED', 'Check name: field required.', { fields: { name: 'Field required' } })
  if (list.some((x) => x.id !== v.id && x.name === v.name)) return new sample.Refusal(409, 'SAVED_REPORT_EXISTS', `A saved report called '${v.name}' already exists.`)
  return null
}

/** Every saved report. @param {unknown} [_q] @param {Options} [o] */
export async function savedReports(_q, o) {
  if (CONNECTED) return plainly(get(`${PATH}/saved`, { signal: o?.signal }))
  return answer(() => ({ saved_reports: readLocal() }))
}

/** One saved report. @param {string} id @param {Options} [o] */
export async function savedReport(id, o) {
  if (CONNECTED) return plainly(get(`${PATH}/saved/${encodeURIComponent(id)}`, { signal: o?.signal }))
  return answer(() => {
    const v = readLocal().find((x) => x.id === id)
    if (!v) throw new sample.Refusal(404, 'NOT_FOUND', 'That saved report is gone.')
    return v
  })
}

/**
 * Save a report.
 *
 * @param {{ name: string, report: string, params: Record<string, unknown> }} body
 * @returns {Promise<HttpResult>}
 */
export async function saveReport({ name, report: which, params }) {
  const body = { name: name.trim(), report: which, params: kept(params) }
  if (CONNECTED) return plainly(post(`${PATH}/saved`, body))
  const now = new Date().toISOString()
  /** @type {SavedReport} */
  const v = { id: `saved-${Date.now().toString(36)}`, ...body, path: `${PATH}/${which}`, query: queryOf(body.params), created_at: now, updated_at: now }
  const list = readLocal()
  const refused = named(v, list)
  if (refused) return answer(() => { throw refused })
  if (!writeLocal([v, ...list])) return blocked()
  return { ok: true, status: 201, data: v }
}

/**
 * Rename a saved report, or give it new parameters.
 *
 * @param {string} id
 * @param {{ name?: string, params?: Record<string, unknown> }} change
 * @returns {Promise<HttpResult>}
 */
export async function updateSavedReport(id, change) {
  const body = { ...(change.name !== undefined ? { name: change.name.trim() } : {}), ...(change.params ? { params: kept(change.params) } : {}) }
  if (CONNECTED) return plainly(patch(`${PATH}/saved/${encodeURIComponent(id)}`, body))
  const list = readLocal()
  const at = list.findIndex((x) => x.id === id)
  if (at === -1) return answer(() => { throw new sample.Refusal(404, 'NOT_FOUND', 'That saved report is gone.') })
  const v = { ...list[at], ...body, ...(body.params ? { query: queryOf(body.params) } : {}), updated_at: new Date().toISOString() }
  const refused = named(v, list)
  if (refused) return answer(() => { throw refused })
  list.splice(at, 1, v)
  if (!writeLocal(list)) return blocked()
  return { ok: true, status: 200, data: v }
}

/** Remove a saved report. Nothing else changes. @param {string} id @returns {Promise<HttpResult>} */
export async function deleteSavedReport(id) {
  if (CONNECTED) return del(`${PATH}/saved/${encodeURIComponent(id)}`)
  const list = readLocal()
  if (!writeLocal(list.filter((x) => x.id !== id))) return blocked()
  return { ok: true, status: 204, data: null }
}
