import process from 'node:process'
import { forward } from '../server/proxy.js'

/**
 * Vercel Function: every `/v2` and `/health` request, sent here by the
 * rewrites in vercel.json. What it does is in server/proxy.js.
 */
export default {
  /** @param {Request} request */
  fetch: (request) => forward(request, process.env),
}
