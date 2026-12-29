import http from 'node:http'
import https from 'node:https'
import { Readable } from 'node:stream'
import { isOpenApi, refusal } from './gate.js'

/**
 * The Booking Engine API on the console's own address, in a deployment — what
 * Vite's proxy does in development (vite.config.js).
 *
 * The API's office endpoints need `X-Admin-Key`, one secret that opens every
 * company's records. It can't go to a browser, so it is added here, after the
 * gate (`server/gate.js`) has let the request through. The company is set here
 * too: whatever company id a browser sends, this deployment only ever reads
 * and writes its own.
 *
 * Webhooks are opened by an API key of the company's own instead
 * (`WEBHOOK_API_KEY`). It is added here for the same reason, on their paths only.
 *
 * Guests' requests — the booking widget and document signing — go on without
 * a key or a company, as the API expects them.
 *
 * @typedef {import('./gate.js').Env} Env
 */

/**
 * The request headers the API reads. The rest stop here: cookies, the gate's
 * password, and any key or company id the browser sent.
 */
const FORWARDED = [
  'accept', 'accept-encoding', 'accept-language', 'content-type', 'if-none-match', 'user-agent',
  'idempotency-key', 'x-actor-id', 'x-crew-member-id', 'x-cart-token', 'x-order-token',
]

/** Response headers that describe the hop from the API to here, not the answer. */
const HOP = ['connection', 'content-length', 'keep-alive', 'server', 'set-cookie', 'strict-transport-security', 'transfer-encoding']

/** A request waits this long for the API: past the console's own patience, inside the function's 60 seconds. */
const TIMEOUT_MS = 55000

/**
 * @param {Request} request
 * @param {Env} env
 * @returns {Promise<Response>}
 */
export async function forward(request, env) {
  const url = new URL(request.url)
  if (!/^\/(v2\/|health(\/ready)?$)/.test(url.pathname)) return problem(404, 'NOT_FOUND', 'There’s nothing at this address.')
  if (!env.BACKEND_URL) return problem(503, 'BACKEND_NOT_SET', 'This console isn’t connected to a booking service. Set BACKEND_URL and deploy again.')

  const headers = new Headers()
  for (const name of FORWARDED) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }

  const open = isOpenApi(url.pathname)
  if (!open) {
    const stopped = await refusal(request, env)
    if (stopped) return problem(stopped.status, stopped.code, stopped.message, stopped.headers)
    if (!env.ADMIN_API_KEY || !env.VITE_COMPANY_ID) return problem(503, 'BACKEND_NOT_SET', 'This console isn’t connected to a booking service. Set ADMIN_API_KEY and VITE_COMPANY_ID and deploy again.')
    headers.set('X-Admin-Key', env.ADMIN_API_KEY)
    headers.set('X-Company-Id', env.VITE_COMPANY_ID)
    if (env.WEBHOOK_API_KEY && /^\/v2\/webhooks(\/|$)/.test(url.pathname)) headers.set('X-Api-Key', env.WEBHOOK_API_KEY)
  }

  /** @type {http.IncomingMessage} */
  let answer
  try {
    const body = request.method === 'GET' || request.method === 'HEAD' ? null : Buffer.from(await request.arrayBuffer())
    answer = await send(new URL(url.pathname + url.search, env.BACKEND_URL), request.method, headers, body)
  } catch (err) {
    console.error(`[proxy] ${request.method} ${url.pathname}: ${err instanceof Error ? err.message : err}`)
    return problem(502, 'BACKEND_UNREACHABLE', 'Can’t reach the booking service just now. Try again in a moment.')
  }

  const out = new Headers()
  for (const [name, value] of Object.entries(answer.headers)) {
    if (value !== undefined && !HOP.includes(name) && !name.startsWith('x-vercel-')) out.set(name, String(value))
  }
  // Staff's records are kept by their own browser at most, never by a cache on the way.
  if (!open && !/\bprivate\b/.test(out.get('cache-control') ?? '')) out.set('Cache-Control', 'private, no-store')
  const status = answer.statusCode ?? 502
  if (request.method === 'HEAD' || [204, 205, 304].includes(status)) {
    answer.resume()
    return new Response(null, { status, headers: out })
  }
  return new Response(/** @type {ReadableStream} */ (Readable.toWeb(answer)), { status, headers: out })
}

/**
 * Send a request on a connection of its own. `fetch` would keep connections to
 * use again, but the host pauses this function between requests and the API
 * drops them meanwhile — and the next request fails without having been sent.
 * A read could be tried again; a booking or a payment can't be, safely.
 *
 * @param {URL} url @param {string} method @param {Headers} headers @param {Buffer | null} body
 * @returns {Promise<http.IncomingMessage>}
 */
function send(url, method, headers, body) {
  return new Promise((resolve, reject) => {
    const { request } = url.protocol === 'https:' ? https : http
    const req = request(url, { method, headers: Object.fromEntries(headers), agent: false, signal: AbortSignal.timeout(TIMEOUT_MS) }, resolve)
    req.on('error', reject)
    if (body) req.end(body)
    else req.end()
  })
}

/** An error in the API's own shape, so the console reads it like any other. @param {number} status @param {string} code @param {string} detail @param {Record<string, string>} [headers] */
function problem(status, code, detail, headers = {}) {
  return Response.json({ detail: { status, code, detail } }, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}
