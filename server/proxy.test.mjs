import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, beforeEach, test } from 'node:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import { forward } from './proxy.js'
import { isOpenPage, isSampleDeployment } from './gate.js'

/*
 * The proxy in front of the live API, against a stand-in that keeps what it
 * was sent. `npm test`.
 */

const SITE = 'https://console.example'
const PASSWORD = 'correct-horse-battery'
/** @type {{ method: string, url: string, headers: import('node:http').IncomingHttpHeaders, body: string }[]} */
let seen = []
/** @type {(res: import('node:http').ServerResponse) => void} */
let answer
/** @type {import('node:http').Server} */
let api
/** @type {Record<string, string | undefined>} */
let env

before(async () => {
  api = createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() })
      answer(res)
    })
  })
  await new Promise((resolve) => api.listen(0, '127.0.0.1', () => resolve(null)))
})
after(() => api.close())
beforeEach(() => {
  seen = []
  answer = (res) => res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=0, must-revalidate' }).end('{"ok":true}')
  env = { BACKEND_URL: `http://127.0.0.1:${api.address().port}`, ADMIN_API_KEY: 'the-admin-key', VITE_COMPANY_ID: 'be-co-test', CONSOLE_PASSWORD: PASSWORD }
})

const basic = (user, password) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`
const signedIn = { authorization: basic('staff', PASSWORD), 'sec-fetch-site': 'same-origin' }
const call = (path, init = {}) => forward(new Request(SITE + path, init), env)

test('office calls need the password', async () => {
  const res = await call('/v2/admin/yachts')
  assert.equal(res.status, 401)
  assert.match(res.headers.get('www-authenticate') ?? '', /^Basic /)
  assert.equal((await res.json()).detail.code, 'CONSOLE_LOCKED')
  for (const authorization of [basic('staff', 'wrong'), basic('admin', PASSWORD), basic('', ''), 'Basic !!!', 'Bearer x', `Basic ${Buffer.from(PASSWORD).toString('base64')}`]) {
    assert.equal((await call('/v2/admin/yachts', { headers: { authorization } })).status, 401)
  }
  assert.equal(seen.length, 0)
})

test('signed in, the key and the company are added here', async () => {
  const res = await call('/v2/bookings?status=hold&status=confirmed', { headers: { ...signedIn, 'x-actor-id': 'u-1' } })
  assert.equal(res.status, 200)
  assert.equal(seen[0].url, '/v2/bookings?status=hold&status=confirmed')
  assert.equal(seen[0].headers['x-admin-key'], 'the-admin-key')
  assert.equal(seen[0].headers['x-company-id'], 'be-co-test')
  assert.equal(seen[0].headers['x-actor-id'], 'u-1')
})

test('a browser can’t choose the company or the key, and its password and cookies stop here', async () => {
  await call('/v2/admin/yachts', { headers: { ...signedIn, 'x-company-id': 'someone-else', 'x-admin-key': 'guess', cookie: 'a=b' } })
  assert.equal(seen[0].headers['x-company-id'], 'be-co-test')
  assert.equal(seen[0].headers['x-admin-key'], 'the-admin-key')
  assert.equal(seen[0].headers.authorization, undefined)
  assert.equal(seen[0].headers.cookie, undefined)
})

test('the webhook key goes to webhooks and nowhere else, and never comes from the browser', async () => {
  env = { ...env, WEBHOOK_API_KEY: 'the-webhook-key' }
  for (const path of ['/v2/webhooks', '/v2/webhooks/wh_1/deliveries?limit=50']) {
    seen = []
    await call(path, { headers: { ...signedIn, 'x-api-key': 'guess' } })
    assert.equal(seen[0].headers['x-api-key'], 'the-webhook-key', path)
  }
  for (const path of ['/v2/bookings', '/v2/admin/api-keys', '/v2/webhooks-other', '/v2/public/widgets/wgt_1']) {
    seen = []
    await call(path, { headers: { ...signedIn, 'x-api-key': 'guess' } })
    assert.equal(seen[0].headers['x-api-key'], undefined, path)
  }
  seen = []
  assert.equal((await call('/v2/webhooks')).status, 401)
  assert.equal(seen.length, 0)
  // Not set up: the API says so itself, and the console explains.
  env = { ...env, WEBHOOK_API_KEY: undefined }
  await call('/v2/webhooks', { headers: { ...signedIn, 'x-api-key': 'guess' } })
  assert.equal(seen[0].headers['x-api-key'], undefined)
})

test('guests reach the widget and signing without a password, and without the key', async () => {
  for (const path of ['/v2/public/widgets/wgt_1', '/v2/sign/token', '/health', '/health/ready']) {
    assert.equal((await call(path, { headers: { 'x-cart-token': 'c', 'x-company-id': 'someone-else' } })).status, 200, path)
  }
  for (const r of seen) {
    assert.equal(r.headers['x-admin-key'], undefined, r.url)
    assert.equal(r.headers['x-company-id'], undefined, r.url)
  }
  assert.equal(seen[0].headers['x-cart-token'], 'c')
})

test('a path can’t pass an office call off as a guest’s', async () => {
  for (const path of ['/v2/public/../admin/yachts', '/v2/public/%2e%2e/admin/yachts', '/v2/publicity', '/v2/signing', '/health/../v2/admin/yachts']) {
    const res = await call(path)
    assert.ok([401, 404].includes(res.status), `${path}: ${res.status}`)
  }
  // Left encoded, it goes on as a guest's call: no key, so the API refuses it.
  await call('/v2/public/..%2fadmin/yachts')
  assert.equal(seen.length, 1)
  assert.equal(seen[0].headers['x-admin-key'], undefined)
})

test('another site can’t use a signed-in browser', async () => {
  const { authorization } = signedIn
  assert.equal((await call('/v2/bookings', { method: 'POST', body: '{}', headers: { authorization, 'sec-fetch-site': 'cross-site' } })).status, 403)
  assert.equal((await call('/v2/bookings', { method: 'POST', body: '{}', headers: { authorization, 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate' } })).status, 403)
  assert.equal((await call('/v2/bookings', { method: 'POST', body: '{}', headers: { authorization, origin: 'https://evil.example' } })).status, 403)
  assert.equal(seen.length, 0)
  assert.equal((await call('/v2/bookings', { method: 'POST', body: '{}', headers: { authorization, origin: SITE } })).status, 200)
})

test('nothing opens until the password is set, and long enough', async () => {
  for (const CONSOLE_PASSWORD of [undefined, '', 'short']) {
    env = { ...env, CONSOLE_PASSWORD }
    const res = await call('/v2/admin/yachts', { headers: { authorization: basic('staff', CONSOLE_PASSWORD ?? '') } })
    assert.equal(res.status, 503)
  }
  assert.equal(seen.length, 0)
})

test('a missing setting is said, not guessed', async () => {
  for (const name of ['BACKEND_URL', 'ADMIN_API_KEY', 'VITE_COMPANY_ID']) {
    const full = env
    env = { ...full, [name]: undefined }
    const res = await call('/v2/admin/yachts', { headers: signedIn })
    assert.equal(res.status, 503)
    assert.match((await res.json()).detail.detail, new RegExp(name))
    env = full
  }
  assert.equal(seen.length, 0)
})

test('bodies and answers pass through', async () => {
  const body = new FormData()
  body.append('file', new Blob(['photo'], { type: 'image/png' }), 'a.png')
  answer = (res) => res.writeHead(201, { 'Content-Type': 'application/json', 'Idempotent-Replay': 'true', 'Retry-After': '9' }).end('{"id":1}')
  const res = await call('/v2/admin/yachts/1/media', { method: 'POST', body, headers: { ...signedIn, 'idempotency-key': 'k' } })
  assert.equal(res.status, 201)
  assert.deepEqual(await res.json(), { id: 1 })
  assert.equal(res.headers.get('idempotent-replay'), 'true')
  assert.equal(res.headers.get('retry-after'), '9')
  assert.match(seen[0].headers['content-type'] ?? '', /^multipart\/form-data; boundary=/)
  assert.match(seen[0].body, /photo/)
  assert.equal(seen[0].headers['idempotency-key'], 'k')

  answer = (r) => r.writeHead(409, { 'Content-Type': 'application/json' }).end('{"detail":{"code":"HOLD_EXPIRED"}}')
  const refused = await call('/v2/bookings', { method: 'POST', body: '{}', headers: signedIn })
  assert.equal(refused.status, 409)
  assert.equal((await refused.json()).detail.code, 'HOLD_EXPIRED')

  answer = (r) => r.writeHead(304, { ETag: '"x"' }).end()
  const same = await call('/v2/yacht-media/1/file', { headers: { ...signedIn, 'if-none-match': '"x"' } })
  assert.equal(same.status, 304)
  assert.equal(same.headers.get('etag'), '"x"')

  answer = (r) => r.writeHead(204).end()
  assert.equal((await call('/v2/admin/fees/1', { method: 'DELETE', headers: signedIn })).status, 204)
})

test('no cache on the way keeps staff’s records', async () => {
  assert.equal((await call('/v2/bookings', { headers: signedIn })).headers.get('cache-control'), 'private, no-store')
  answer = (res) => res.writeHead(200, { 'Cache-Control': 'private, max-age=86400' }).end('x')
  assert.equal((await call('/v2/yacht-media/1/file', { headers: signedIn })).headers.get('cache-control'), 'private, max-age=86400')
  answer = (res) => res.writeHead(200, { 'Cache-Control': 'public, max-age=60', 'Access-Control-Allow-Origin': '*' }).end('{}')
  const open = await call('/v2/public/widgets/wgt_1')
  assert.equal(open.headers.get('cache-control'), 'public, max-age=60')
  assert.equal(open.headers.get('access-control-allow-origin'), '*')
})

test('a connection is never used twice, so a paused deployment can’t send on a dead one', async () => {
  const ports = new Set()
  const watch = (socket) => ports.add(socket.remotePort)
  api.on('connection', watch)
  for (let i = 0; i < 3; i++) await (await call('/v2/bookings', { method: 'POST', body: '{}', headers: signedIn })).text()
  api.off('connection', watch)
  assert.equal(ports.size, 3)
  assert.equal(seen[0].headers.connection, 'close')
  assert.equal(seen[0].headers['content-length'], '2')
})

test('a compressed answer passes through as it came', async () => {
  const zipped = gzipSync('{"ok":true}')
  answer = (res) => res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' }).end(zipped)
  const res = await call('/v2/bookings', { headers: { ...signedIn, 'accept-encoding': 'gzip' } })
  assert.equal(seen[0].headers['accept-encoding'], 'gzip')
  assert.equal(res.headers.get('content-encoding'), 'gzip')
  assert.equal(gunzipSync(Buffer.from(await res.arrayBuffer())).toString(), '{"ok":true}')
})

test('an API that isn’t there is a 502 the console can read', async () => {
  env = { ...env, BACKEND_URL: 'http://127.0.0.1:1' }
  const res = await call('/v2/bookings', { headers: signedIn })
  assert.equal(res.status, 502)
  assert.equal((await res.json()).detail.code, 'BACKEND_UNREACHABLE')
})

test('only the API’s paths are passed on', async () => {
  for (const path of ['/api/backend', '/docs', '/openapi.json', '/healthz', '/']) assert.equal((await call(path, { headers: signedIn })).status, 404, path)
  assert.equal(seen.length, 0)
})

test('which pages are open', () => {
  for (const path of ['/book', '/book/wgt_1', '/book/wgt_1/order']) assert.equal(isOpenPage(path), true, path)
  for (const path of ['/', '/bookings', '/bookings/BK-1', '/login', '/booking', '/index.html']) assert.equal(isOpenPage(path), false, path)
  assert.equal(isSampleDeployment({}), true)
  assert.equal(isSampleDeployment({ VITE_COMPANY_ID: 'x' }), false)
  assert.equal(isSampleDeployment({ ADMIN_API_KEY: 'x' }), false)
})
