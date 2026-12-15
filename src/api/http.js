import { getState } from './store'
import { COMPANY_ID, uploadLimit } from './source'

/**
 * The HTTP client for the Booking Engine API (FastAPI; every path is under
 * `/v2`, the contract is its `/openapi.json`).
 *
 * Endpoint modules move from the store to this one at a time. It resolves —
 * never throws — to the result the store actions already return, so a screen
 * doesn't change when the module behind it does:
 *
 *   { ok: true, data, status }   `data` is the parsed body, null for a 204
 *   { ok: false, error, status, code?, problem?, fields? }
 *
 * `error` is a sentence fit to show. `code` is the API's error code
 * (`HOLD_EXPIRED`, `NOT_FOUND`, `VALIDATION_FAILED`, …) — branch on that, never
 * on the wording. The client adds four of its own: `TENANT_MISSING`,
 * `NETWORK_ERROR`, `TIMEOUT` and `ABORTED`, plus `SERVER_ERROR` for a 5xx the API
 * gave no code for, and `RATE_LIMITED` for a 429 (the public widget endpoints
 * are limited per visitor), with `retryAfter` in seconds from the `Retry-After`
 * header. `problem` is a domain error's whole body, for the extra
 * fields some carry (`capacity_remaining`, `candidates`). A 422's list of bad
 * fields comes back as `VALIDATION_FAILED` too, with `fields` mapping each
 * field it named to its message.
 *
 * Paths are relative: the API is on this origin, behind Vite's proxy in
 * development (vite.config.js) and the console's own in a deployment
 * (server/proxy.js), which adds the admin key the API asks for.
 *
 * Money arrives as integer cents (`total_cents`, …) and stays that way —
 * `money()` in domain/money.js takes it as is. Timestamps go through
 * `apiInstant` in domain/time.js, which reads one without an offset as UTC.
 *
 * @typedef {{ ok: true, data: any, status: number, replayed?: boolean }} HttpSuccess
 * @typedef {{ ok: false, error: string, status: number, code?: string, problem?: Record<string, any>, fields?: Record<string, string>, retryAfter?: number }} HttpFailure
 * @typedef {HttpSuccess | HttpFailure} HttpResult
 *
 * @typedef {object} RequestOptions
 * @property {Record<string, unknown>} [query] Query parameters. undefined, null and '' are left out; an array repeats the key.
 * @property {unknown} [body] Sent as JSON, or as multipart if it is a `FormData`.
 * @property {string | null} [actor] `X-Actor-Id`, recorded in the API's audit trail. Writes default to the signed-in staff member; null sends none.
 * @property {string} [crewMember] `X-Crew-Member-Id` — required on the crew app's endpoints (`/v2/crew/*`, `/v2/assignments/*`).
 * @property {string} [idempotencyKey] `Idempotency-Key` for a hold, a payment or a refund. One per user action, from `newIdempotencyKey()`, and the same one on every retry of that action.
 * @property {'json' | 'blob'} [as] How to read a successful body. `blob` for the `/file` endpoints.
 * @property {AbortSignal} [signal]
 * @property {number} [timeout] Milliseconds before giving up, counted from when it is sent rather than queued. Default 30 s.
 * @property {boolean} [tenant] false for the public widget API (`/v2/public/...`): no `X-Company-Id` or `X-Actor-Id`, and no company needed — the widget's public key in the path names it.
 * @property {Record<string, string>} [headers] Any other headers — the widget cart's `X-Cart-Token`.
 */

const TIMEOUT_MS = 30000

/**
 * Requests out at once; the rest wait their turn here. A browser keeps six
 * connections to a host anyway, but a request waiting in the browser's queue
 * is already running down its timeout. Waiting here, its 30 seconds start
 * when it is sent, so a busy moment can't time out work the service never
 * got to.
 */
const MAX_IN_FLIGHT = 6

/** Where a 422 can point that isn't a field name. */
const LOCATIONS = new Set(['body', 'query', 'path', 'header', 'cookie'])

/**
 * @param {'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'} method
 * @param {string} path `/v2/...`
 * @param {RequestOptions} [options]
 * @returns {Promise<HttpResult>}
 */
export async function request(method, path, { query, body, actor, crewMember, idempotencyKey, as = 'json', signal, timeout = TIMEOUT_MS, tenant = true, headers: extra } = {}) {
  if (tenant && path.startsWith('/v2/') && !COMPANY_ID) {
    if (import.meta.env.DEV) console.error('[api] VITE_COMPANY_ID is not set. Add a companies.id from the Booking Engine database to .env.local and restart the dev server.')
    return { ok: false, status: 0, code: 'TENANT_MISSING', error: 'The console isn’t connected to a company yet.' }
  }

  /** @type {Record<string, string>} */
  const headers = { Accept: as === 'blob' ? '*/*' : 'application/json' }
  if (tenant && COMPANY_ID) headers['X-Company-Id'] = COMPANY_ID
  const by = !tenant ? null : actor === undefined ? (method === 'GET' ? null : signedInStaff()) : actor
  if (by) headers['X-Actor-Id'] = by
  if (crewMember) headers['X-Crew-Member-Id'] = crewMember
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  if (extra) Object.assign(headers, extra)

  /** @type {BodyInit | undefined} */
  let payload
  // A FormData body is sent as is: the browser writes the multipart
  // Content-Type itself, boundary included.
  if (body instanceof FormData) payload = body
  else if (body !== undefined) {
    payload = JSON.stringify(body)
    headers['Content-Type'] = 'application/json'
  }

  if (!(await turn(method !== 'GET', signal))) return { ok: false, status: 0, code: 'ABORTED', error: 'Cancelled.' }
  const timer = AbortSignal.timeout(timeout)
  try {
    const res = await fetch(withQuery(path, query), {
      method,
      headers,
      body: payload,
      signal: signal ? AbortSignal.any([signal, timer]) : timer,
    })
    if (res.ok) {
      const data = res.status === 204 ? null : as === 'blob' ? await res.blob() : await readBody(res)
      return { ok: true, data, status: res.status, ...(res.headers.get('Idempotent-Replay') === 'true' ? { replayed: true } : {}) }
    }
    const failed = failure(res.status, await readBody(res))
    if (res.status === 429) return limited(failed, res.headers.get('Retry-After'))
    if (res.status >= 500) diagnose()
    return failed
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ''
    if (name === 'TimeoutError') return { ok: false, status: 0, code: 'TIMEOUT', error: 'The booking service took too long to answer. Try again.' }
    if (name === 'AbortError') return { ok: false, status: 0, code: 'ABORTED', error: 'Cancelled.' }
    return { ok: false, status: 0, code: 'NETWORK_ERROR', error: 'Can’t reach the booking service. Check your connection and try again.' }
  } finally {
    done()
  }
}

let inFlight = 0

/** @type {{ write: boolean, go: () => void }[]} */
const queue = []

/**
 * Wait for a free slot (`MAX_IN_FLIGHT`). A write goes ahead of the reads
 * waiting — someone pressed Save — but not of other writes, which keep
 * their order. Resolves false if `signal` aborts first.
 *
 * @param {boolean} write
 * @param {AbortSignal} [signal]
 * @returns {Promise<boolean>}
 */
function turn(write, signal) {
  if (signal?.aborted) return Promise.resolve(false)
  if (inFlight < MAX_IN_FLIGHT) {
    inFlight += 1
    return Promise.resolve(true)
  }
  return new Promise((resolve) => {
    const entry = {
      write,
      go: () => {
        signal?.removeEventListener('abort', leave)
        inFlight += 1
        resolve(true)
      },
    }
    function leave() {
      queue.splice(queue.indexOf(entry), 1)
      resolve(false)
    }
    const at = write ? queue.findIndex((q) => !q.write) : -1
    if (at === -1) queue.push(entry)
    else queue.splice(at, 0, entry)
    signal?.addEventListener('abort', leave, { once: true })
  })
}

/** A request is finished: let the next one go. */
function done() {
  inFlight -= 1
  queue.shift()?.go()
}

/** @param {string} path @param {RequestOptions} [options] */
export const get = (path, options) => request('GET', path, options)
/** @param {string} path @param {unknown} [body] @param {RequestOptions} [options] */
export const post = (path, body, options) => request('POST', path, { ...options, body })
/** @param {string} path @param {unknown} [body] @param {RequestOptions} [options] */
export const patch = (path, body, options) => request('PATCH', path, { ...options, body })
/** @param {string} path @param {unknown} [body] @param {RequestOptions} [options] */
export const put = (path, body, options) => request('PUT', path, { ...options, body })
/** @param {string} path @param {RequestOptions} [options] */
export const del = (path, options) => request('DELETE', path, options)

/**
 * A key for one user action that moves seats or money — placing a hold,
 * taking a payment, refunding one. Make it when the action starts and send
 * the same key on every retry of it: a new key per retry is how a flaky
 * connection double-books or double-charges.
 */
export function newIdempotencyKey() {
  if (crypto.randomUUID) return crypto.randomUUID()
  // randomUUID needs a secure context, which a tablet on the LAN dev server
  // isn't. The same version-4 UUID from getRandomValues, which doesn't.
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** The signed-in staff member's id, for the API's audit trail. Sign-in stays mock until the API has one. */
function signedInStaff() {
  const { session } = getState()
  return session.signedIn ? session.userId : null
}

/** @param {string} path @param {Record<string, unknown>} [query] */
function withQuery(path, query) {
  if (!query) return path
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v === undefined || v === null || v === '') continue
      params.append(key, v instanceof Date ? v.toISOString() : String(v))
    }
  }
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

/** JSON if the API sent JSON, else the text — a 500 from a crashed handler is `text/plain`. @param {Response} res */
async function readBody(res) {
  if (res.status === 204) return null
  if ((res.headers.get('content-type') ?? '').includes('json')) return res.json().catch(() => null)
  return res.text().catch(() => '')
}

/**
 * FastAPI puts an error under `detail`, in one of three shapes: a sentence; a
 * domain problem `{ status, code, detail, …extra }`; or a 422's list of
 * `{ loc, msg, type }`.
 *
 * @param {number} status
 * @param {unknown} body
 * @returns {HttpFailure}
 */
function failure(status, body) {
  const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : undefined

  // The host stops a request that's too big before the API sees it, in its own words.
  if (status === 413) return { ok: false, status, code: 'TOO_LARGE', error: `That’s too large to send${Number.isFinite(uploadLimit(Infinity)) ? ` — keep files under ${uploadLimit(Infinity)} MB` : ''}.` }
  // The API's key check answers in a shape of its own. Staff can't fix it; whoever runs the deployment can.
  if (body && typeof body === 'object' && 'code' in body && body.code === 'ADMIN_KEY_REQUIRED') {
    return { ok: false, status, code: 'ADMIN_KEY_REQUIRED', error: 'The booking service didn’t accept this console’s key. Ask whoever set the console up to check it.' }
  }

  if (Array.isArray(detail)) {
    /** @type {Record<string, string>} */
    const fields = {}
    const lines = detail.map((d) => {
      const name = (d.loc ?? []).filter((p) => !LOCATIONS.has(p)).join('.')
      if (name && !(name in fields)) fields[name] = d.msg
      return name ? `${name.replaceAll('_', ' ')}: ${String(d.msg).toLowerCase()}` : String(d.msg)
    })
    const more = lines.length > 1 ? ` (and ${lines.length - 1} more)` : ''
    return { ok: false, status, code: 'VALIDATION_FAILED', error: `Check ${lines[0] ?? 'the details'}${more}.`, fields }
  }

  if (detail && typeof detail === 'object') {
    // Since November 2026 a malformed request comes back in the domain shape,
    // with a per-field list beside the sentence: `errors: [{ field, message }]`.
    if (Array.isArray(detail.errors) && detail.errors.length) {
      /** @type {Record<string, string>} */
      const fields = {}
      for (const e of detail.errors) if (e?.field && !(e.field in fields)) fields[e.field] = String(e.message ?? '')
      const first = detail.errors[0]
      const line = first?.field ? `${String(first.field).replaceAll('_', ' ').replaceAll('.', ' ')}: ${String(first.message ?? '').replace(/^./, (c) => c.toLowerCase())}` : String(first?.message ?? '')
      const more = detail.errors.length > 1 ? ` (and ${detail.errors.length - 1} more)` : ''
      return { ok: false, status, code: detail.code ?? 'VALIDATION_FAILED', error: line ? `Check ${line}${more}.` : detail.detail || fallback(status), problem: detail, fields }
    }
    return { ok: false, status, code: detail.code, error: detail.detail || fallback(status), problem: detail }
  }

  if (typeof detail === 'string' && detail) return { ok: false, status, error: detail }

  return { ok: false, status, ...(status >= 500 ? { code: 'SERVER_ERROR' } : {}), error: fallback(status) }
}

/**
 * Too many tries in a short time: how long to wait, in words.
 *
 * @param {HttpFailure} failed
 * @param {string | null} header `Retry-After`: seconds (an HTTP date is read too).
 * @returns {HttpFailure}
 */
function limited(failed, header) {
  const seconds = header === null ? NaN : /^\d+$/.test(header.trim()) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000)
  const wait = Number.isFinite(seconds) && seconds > 0 ? seconds : null
  const when = wait === null ? 'in a moment' : wait < 90 ? `in ${wait} second${wait === 1 ? '' : 's'}` : `in about ${Math.ceil(wait / 60)} minutes`
  return { ...failed, code: 'RATE_LIMITED', error: `Too many tries in a short time. Try again ${when}.`, ...(wait === null ? {} : { retryAfter: wait }) }
}

/** @param {number} status */
function fallback(status) {
  if (status >= 500) return 'The booking service couldn’t do that just now. Try again in a moment.'
  return `The booking service refused that (${status}).`
}

let diagnosedAt = 0

/**
 * In development, say why a 5xx happened when it's the backend's setup rather
 * than the request: with the database tunnel down, every data call is a 500.
 * Asks `/health/ready` at most every 30 seconds.
 */
function diagnose() {
  if (!import.meta.env.DEV || Date.now() - diagnosedAt < 30000) return
  diagnosedAt = Date.now()
  fetch('/health/ready')
    .then((res) => res.json())
    .then(
      (ready) => {
        if (ready.database !== 'ok') console.warn(`[api] The Booking Engine can't reach its database, so data calls fail with 500. Open the DB tunnel — this isn't a frontend bug.\n${ready.database}`)
      },
      () => console.warn('[api] The Booking Engine isn’t answering. Start it from the backend repo: uvicorn main:app --reload --port 8000'),
    )
}
