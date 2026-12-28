import { get, post } from './http'
import { CONNECTED } from './source'
import { sampleProposalApi } from './sampleSales'

/**
 * A client's own proposal, by its private link (`/v2/public/proposals/me`).
 * The token is the only key to it, sent as `X-Proposal-Token`; no company or
 * staff id goes with it.
 *
 * @param {string} token
 */
export function proposalApi(token) {
  if (!CONNECTED) return sampleProposalApi(token)
  const open = { tenant: false, headers: { 'X-Proposal-Token': token } }
  const base = '/v2/public/proposals/me'
  return {
    read: () => get(base, open),
    /** @param {{ option_id: string, name: string, note: string | null }} body */
    approve: (body) => post(`${base}/approve`, body, open),
    /** @param {{ note: string | null }} body */
    decline: (body) => post(`${base}/decline`, body, open),
    /** @param {string} optionId @returns {Promise<string | null>} An object URL. */
    async photoUrl(optionId) {
      const r = await get(`${base}/options/${encodeURIComponent(optionId)}/photo`, { ...open, as: 'blob' })
      return r.ok ? URL.createObjectURL(r.data) : null
    },
  }
}
