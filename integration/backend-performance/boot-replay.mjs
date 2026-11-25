// Replays what the AquaSync console asks the Booking Engine for when it opens:
// every list, then the per-record calls (5 per yacht, 4 per tour type, one per
// cancellation policy, offering, rate card and schedule). About 109 GETs for
// the be-co-kokomo tenant. Like a browser, at most 6 requests are out at once.
// GETs only — nothing is written.
//
//   node boot-replay.mjs [base_url] [company_id]      (Node 18+)
//   node boot-replay.mjs http://127.0.0.1:8000 be-co-kokomo
const BASE = process.argv[2] ?? 'http://127.0.0.1:8000'
const COMPANY = process.argv[3] ?? 'be-co-kokomo'
const LIMIT = 6
const H = { 'X-Company-Id': COMPANY }

let active = 0
const waiting = []
const log = []
const t0 = Date.now()

async function get(path) {
  if (active >= LIMIT) await new Promise((r) => waiting.push(r))
  active += 1
  const sent = Date.now()
  try {
    const res = await fetch(BASE + path, { headers: H })
    const body = await res.text()
    log.push({ path, status: res.status, ms: Date.now() - sent, bytes: body.length })
    // A failed call's body may be plain text ("Internal Server Error").
    return { ok: res.ok, data: res.ok && body ? JSON.parse(body) : null }
  } catch (err) {
    log.push({ path, status: 0, ms: Date.now() - sent, bytes: 0, error: err.cause?.code ?? err.message })
    return { ok: false, data: null }
  } finally {
    active -= 1
    waiting.shift()?.()
  }
}

const today = new Date().toISOString().slice(0, 10)
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const done = {}
const mark = (name) => (done[name] = Date.now() - t0)

const fleetSetup = Promise.all(['regions', 'marinas', 'fleets', 'yacht-categories', 'amenities', 'pickup-locations'].map((k) => get(`/v2/admin/${k}`))).then(() => mark('fleetSetup'))
const yachts = get('/v2/admin/yachts').then(async (l) => {
  const ids = (l.data?.yachts ?? []).map((y) => y.id)
  await Promise.all(ids.flatMap((id) => ['specification', 'documents', 'amenities', 'media'].map((x) => get(`/v2/admin/yachts/${id}/${x}`))))
  mark('yachts')
  return ids
})
const tourTypes = Promise.all([get('/v2/admin/tour-types'), get('/v2/admin/resource-requirements')]).then(async ([l]) => {
  const ids = (l.data?.tour_types ?? []).map((t) => t.id)
  await Promise.all(ids.flatMap((id) => [`/v2/admin/tour-types/${id}/variants`, `/v2/admin/tour-types/${id}/media`, `/v2/admin/catalog/tour-types/${id}/add-ons`].map(get)))
  mark('tourTypes')
  return ids
})
const rest = [
  get('/v2/admin/resources').then(() => mark('resources')),
  get('/v2/admin/catalog/add-ons').then(() => mark('addOns')),
  Promise.all([get('/v2/admin/deposit-policies'), get('/v2/admin/cancellation-policies')]).then(([, c]) => Promise.all((c.data?.cancellation_policies ?? []).map((p) => get(`/v2/admin/cancellation-policies/${p.id}`)))).then(() => mark('policies')),
  get('/v2/admin/seasons').then(() => mark('seasons')),
  get('/v2/admin/offerings').then((l) => Promise.all((l.data?.offerings ?? []).map((o) => get(`/v2/admin/offerings/${o.id}`)))).then(() => mark('offerings')),
  get('/v2/admin/rate-cards').then((l) => Promise.all((l.data?.rate_cards ?? []).map((c) => get(`/v2/admin/rate-cards/${c.id}`)))).then(() => mark('rateCards')),
  Promise.all([get('/v2/admin/fees'), get('/v2/admin/taxes')]).then(() => mark('charges')),
  get('/v2/admin/discounts').then(() => mark('discounts')),
  get(`/v2/calendar?start_date=${addDays(today, -60)}&end_date=${addDays(today, 400)}&limit=500&offset=0`).then(() => mark('departures')),
  get('/v2/admin/schedule-templates').then((l) => Promise.all((Array.isArray(l.data) ? l.data : []).map((t) => get(`/v2/admin/schedule-templates/${t.id}/runs?limit=20`)))).then(() => mark('schedules')),
  Promise.all([yachts, fleetSetup]).then(async ([ids]) => {
    const w = `from=${addDays(today, -400)}T00:00:00Z&to=${addDays(today, 800)}T00:00:00Z`
    await Promise.all([get(`/v2/admin/maintenance-windows?${w}`), get(`/v2/admin/blackouts?${w}`), ...ids.map((id) => get(`/v2/admin/yachts/${id}/maintenance-logs`))])
    mark('maintenance')
  }),
  tourTypes.then(async (ids) => {
    await Promise.all([get('/v2/admin/document-templates'), ...ids.map((id) => get(`/v2/admin/catalog/tour-types/${id}/documents?active_only=false`))])
    mark('documents')
  }),
]
await Promise.all([fleetSetup, yachts, tourTypes, ...rest])

const ms = log.map((l) => l.ms).sort((a, b) => a - b)
const pct = (p) => ms[Math.min(ms.length - 1, Math.floor((p / 100) * ms.length))]
// A yacht with no specification answers 404; the console reads that as "none yet".
const bad = log.filter((l) => l.status >= 400 && !l.path.endsWith('/specification'))
const net = log.filter((l) => l.status === 0)
console.log(`${BASE}: ${log.length} requests, ${(log.reduce((a, l) => a + l.bytes, 0) / 1024).toFixed(0)} KB, all done in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
console.log(`  per request (sent -> answered): median ${pct(50)} ms, p90 ${pct(90)} ms, slowest ${ms.at(-1)} ms; over 30 s: ${ms.filter((x) => x > 30000).length}`)
console.log('  modules done at:', Object.entries(done).sort((a, b) => a[1] - b[1]).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}s`).join(', '))
if (net.length) console.log(`  connection failures: ${net.length} (${[...new Set(net.map((n) => n.error))].join(', ')})`)
if (bad.length) console.log('  errors:', bad.map((b) => `${b.status} ${b.path}`).join('; '))
