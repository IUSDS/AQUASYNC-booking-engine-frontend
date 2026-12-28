/**
 * Who gets into a deployed console.
 *
 * The Booking Engine's office API is one shared key for every company, and the
 * console's own sign-in is still a mock in the browser (src/api/staffAuth.js).
 * So a deployment puts a real check in front of both, on the server: the
 * browser's own sign-in prompt (HTTP Basic), against `CONSOLE_PASSWORD`.
 *
 * It closes by default. Everything is behind it except what guests need: the
 * booking widget's pages and API, and the document signing page. A password
 * that is missing or too short lets nobody in.
 *
 * Shared by `middleware.js` (the pages) and `server/proxy.js` (the API), and
 * written against web APIs alone so it runs in either.
 *
 * @typedef {Record<string, string | undefined>} Env
 */

export const PASSWORD_MIN = 16
/** Who staff sign in as, unless `CONSOLE_USER` says otherwise. */
const DEFAULT_USER = 'staff'

/** The API paths the Booking Engine itself leaves open to guests. @param {string} pathname */
export const isOpenApi = (pathname) => pathname.startsWith('/v2/public/') || pathname.startsWith('/v2/sign/') || pathname === '/health' || pathname === '/health/ready'

/** The pages guests open: the booking widget, on its own or framed on an operator's site, and a client's proposal. @param {string} pathname */
export const isOpenPage = (pathname) => pathname === '/book' || pathname.startsWith('/book/') || pathname === '/proposal'

/**
 * A deployment with none of the API's settings — a preview of a branch, say —
 * runs on the sample workspace. It has no real records to protect.
 *
 * @param {Env} env
 */
export const isSampleDeployment = (env) => !env.VITE_COMPANY_ID && !env.ADMIN_API_KEY

/**
 * Whether a request may go on: null if it may, else the answer that stops it.
 *
 * @param {Request} request
 * @param {Env} env
 * @returns {Promise<{ status: number, code: string, message: string, headers: Record<string, string> } | null>}
 */
export async function refusal(request, env) {
  const password = env.CONSOLE_PASSWORD ?? ''
  if (password.length < PASSWORD_MIN) {
    return { status: 503, code: 'CONSOLE_NOT_SET_UP', message: `This console isn’t open yet. Set CONSOLE_PASSWORD (at least ${PASSWORD_MIN} characters) and deploy again.`, headers: {} }
  }
  // The browser attaches the password to any request for this site, whoever's page sent it, so another site's are turned away.
  if (fromAnotherSite(request)) return { status: 403, code: 'CROSS_SITE', message: 'That request came from another site.', headers: {} }
  if (await sameText(credentials(request), `${env.CONSOLE_USER || DEFAULT_USER}:${password}`)) return null
  return {
    status: 401,
    code: 'CONSOLE_LOCKED',
    message: 'Sign in to open the console. Reload the page to be asked again.',
    headers: { 'WWW-Authenticate': 'Basic realm="AquaSync console", charset="UTF-8"' },
  }
}

/** @param {Request} request */
function fromAnotherSite(request) {
  const site = request.headers.get('sec-fetch-site')
  // Following a link here from an email or another page is fine; it reads, and changes nothing.
  const opening = request.method === 'GET' && request.headers.get('sec-fetch-mode') === 'navigate'
  if (site) return site !== 'same-origin' && site !== 'none' && !opening
  const origin = request.headers.get('origin')
  return Boolean(origin) && origin !== new URL(request.url).origin
}

/** "user:password" from the Authorization header, or ''. @param {Request} request */
function credentials(request) {
  const [scheme, encoded] = (request.headers.get('authorization') ?? '').split(' ')
  if (scheme?.toLowerCase() !== 'basic' || !encoded) return ''
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)))
  } catch {
    return ''
  }
}

/** Compare two strings in the same time whatever they hold, by their digests. @param {string} a @param {string} b */
async function sameText(a, b) {
  const digest = async (/** @type {string} */ text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [x, y] = await Promise.all([digest(a), digest(b)])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}
