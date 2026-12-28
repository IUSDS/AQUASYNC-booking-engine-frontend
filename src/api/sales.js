import { commit, getState } from './store'
import { CONNECTED } from './source'
import { del, get, patch, post } from './http'
import { sampleSales } from './sampleSales'
import { apiInstant } from '../domain/time'

/**
 * Enquiries, the deal pipeline and proposals (`/v2/admin/enquiries`,
 * `/v2/admin/proposals`). Connected, these are the booking service's; the
 * sample workspace answers the same calls from the store
 * (api/sampleSales.js). Either way the deal in the store is what the last
 * answer said it is.
 *
 * Unlike the rest of the console, a deal changes without staff: a new enquiry
 * arrives, a client opens a proposal or approves one. So the pipeline and an
 * open deal are read again each time they're shown (`refreshEnquiries`,
 * `readEnquiry`).
 *
 * @typedef {import('../domain/sales').Enquiry} Enquiry
 * @typedef {import('../domain/sales').Proposal} Proposal
 * @typedef {{ ok: true, enquiry: Enquiry } | { ok: false, error: string, fields?: Record<string, string> }} DealResult
 * @typedef {import('./http').HttpResult} HttpResult
 */

const PATH = '/v2/admin/enquiries'
const PROPOSALS = '/v2/admin/proposals'
const PAGE = 500

/** Every timestamp with its offset, so none is read as the browser's own time. @template T @param {T} record @returns {T} */
function instants(record) {
  if (Array.isArray(record)) return /** @type {any} */ (record.map(instants))
  if (!record || typeof record !== 'object') return record
  return /** @type {any} */ (Object.fromEntries(Object.entries(record).map(([k, v]) => [k, typeof v === 'string' && k.endsWith('_at') ? apiInstant(v) : v && typeof v === 'object' ? instants(v) : v])))
}

/** @param {any} row @returns {Enquiry} */
const fromApi = (row) => instants({ ...row, dates_flexible: Boolean(row.dates_flexible) })

/** @param {Enquiry} deal */
function keep(deal) {
  commit((s) => ({ ...s, enquiries: s.enquiries.some((e) => e.id === deal.id) ? s.enquiries.map((e) => (e.id === deal.id ? deal : e)) : [deal, ...s.enquiries] }))
}

/** @param {'loading' | 'ready' | 'error'} status @param {string | null} [error] */
const setSync = (status, error = null) => commit((s) => ({ ...s, sync: { ...s.sync, sales: { status, error } } }))

/** The whole pipeline, a page at a time. @returns {Promise<{ ok: true, rows: Enquiry[] } | { ok: false, error: string }>} */
async function readAll() {
  /** @type {Enquiry[]} */
  const rows = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await get(PATH, { query: { limit: PAGE, offset } })
    if (!page.ok) return { ok: false, error: page.error }
    const list = page.data?.enquiries
    if (!Array.isArray(list)) return { ok: false, error: 'The booking service sent its enquiries in a shape this console doesn’t read.' }
    rows.push(...list.map(fromApi))
    if (list.length < PAGE) return { ok: true, rows }
  }
}

export async function loadEnquiries() {
  if (!CONNECTED || getState().sync.sales?.status === 'loading') return
  setSync('loading')
  const r = await readAll()
  if (!r.ok) return setSync('error', r.error)
  commit((s) => ({ ...s, enquiries: r.rows, sync: { ...s.sync, sales: { status: 'ready', error: null } } }))
}

/** Read the pipeline again behind the screen. A failure leaves what's shown. */
export async function refreshEnquiries() {
  if (!CONNECTED || getState().sync.sales?.status !== 'ready') return
  const r = await readAll()
  if (r.ok) commit((s) => ({ ...s, enquiries: r.rows }))
}

/** Read one deal in full: its timeline and proposals. @param {string} id @returns {Promise<DealResult>} */
export async function readEnquiry(id) {
  if (CONNECTED) return settle(await get(`${PATH}/${encodeURIComponent(id)}`))
  const deal = getState().enquiries.find((e) => e.id === id)
  return deal ? { ok: true, enquiry: deal } : { ok: false, error: 'That enquiry isn’t here any more.' }
}

/** @param {HttpResult} r @returns {DealResult} */
function settle(r) {
  if (!r.ok) return { ok: false, error: r.error, fields: r.fields }
  const enquiry = CONNECTED ? fromApi(r.data) : r.data
  if (CONNECTED) keep(enquiry)
  return { ok: true, enquiry }
}

/** @param {Record<string, any>} body Blank fields left out. */
export const createEnquiry = async (body) => settle(CONNECTED ? await post(PATH, body) : await sampleSales.create(body))

/** Change only the fields given; null clears one. @param {string} id @param {Record<string, any>} body */
export const updateEnquiry = async (id, body) => settle(CONNECTED ? await patch(`${PATH}/${id}`, body) : await sampleSales.update(id, body))

/** @param {string} id @param {{ stage: string, lost_reason?: string, booking_id?: string }} body */
export const moveStage = async (id, body) => settle(CONNECTED ? await post(`${PATH}/${id}/stage`, body) : await sampleSales.stage(id, body))

/** @param {string} id @param {{ kind: string, body: string }} body */
export const logActivity = async (id, body) => settle(CONNECTED ? await post(`${PATH}/${id}/activities`, body) : await sampleSales.log(id, body))

/**
 * A proposal write answers with the proposal; the deal around it (stage, next
 * step, timeline) has moved too, so it's read again.
 *
 * @param {string} enquiryId
 * @param {HttpResult} r
 * @returns {Promise<{ ok: true, data: any } | { ok: false, error: string }>}
 */
async function settleProposal(enquiryId, r) {
  if (!r.ok) return { ok: false, error: r.error }
  if (CONNECTED) await readEnquiry(enquiryId)
  return { ok: true, data: CONNECTED ? instants(r.data) : r.data }
}

/** Save a draft: a new one without `id`. @param {string} enquiryId @param {string | null} id @param {Record<string, any>} body */
export async function saveProposal(enquiryId, id, body) {
  if (!CONNECTED) return settleProposal(enquiryId, id ? await sampleSales.updateProposal(id, body) : await sampleSales.createProposal(enquiryId, body))
  return settleProposal(enquiryId, id ? await patch(`${PROPOSALS}/${id}`, body) : await post(`${PATH}/${enquiryId}/proposals`, body))
}

/** @param {string} enquiryId @param {string} id */
export const deleteProposal = async (enquiryId, id) => settleProposal(enquiryId, CONNECTED ? await del(`${PROPOSALS}/${id}`) : await sampleSales.deleteProposal(id))

/** Make a draft final. The answer's `token` opens it for the client, and is only ever given here. @param {string} enquiryId @param {string} id */
export const sendProposal = async (enquiryId, id) => settleProposal(enquiryId, CONNECTED ? await post(`${PROPOSALS}/${id}/send`) : await sampleSales.sendProposal(id))

/** Another link to a proposal already sent; earlier ones keep working. @param {string} enquiryId @param {string} id */
export const newProposalLink = async (enquiryId, id) => settleProposal(enquiryId, CONNECTED ? await post(`${PROPOSALS}/${id}/link`) : await sampleSales.linkProposal(id))

/** @param {string} enquiryId @param {string} id */
export const revokeProposal = async (enquiryId, id) => settleProposal(enquiryId, CONNECTED ? await post(`${PROPOSALS}/${id}/revoke`) : await sampleSales.revokeProposal(id))
