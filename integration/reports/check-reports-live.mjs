// Live check of the Reports screen against the booking service.
//
// For every report tab it asks the API directly (the same query the screen sends), opens the connected console,
// reads the figures the screen shows, and prints PASS/FAIL per figure (screen vs API). It also checks that the
// service's reports agree with each other where the docs say they must. Read-only: nothing is written.
//
// Usage: node check-reports-live.mjs <console base> [api base] [company]
//   node check-reports-live.mjs http://localhost:5173 http://127.0.0.1:8000 be-co-kokomo
// The console must be the connected dev server (`npm run dev`, .env.local naming the company) whose /v2 proxy
// points at the same API.
import { chromium } from 'file:///C:/Users/DELL/Desktop/IUS-BookingEngine/node_modules/playwright-core/index.mjs'

const BASE = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '')
const API = (process.argv[3] ?? 'http://127.0.0.1:8000').replace(/\/$/, '')
const COMPANY = process.argv[4] ?? 'be-co-kokomo'

let pass = 0
let fail = 0
const check = (name, ok, detail = '') => {
  if (ok) pass++
  else fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${String(detail).slice(0, 300)}` : ''}`)
}
const same = (name, screen, api) => check(name, screen === api, `screen ${JSON.stringify(screen)} · api ${JSON.stringify(api)}`)

const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const exact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const $0 = (c) => whole.format((Number(c ?? 0) || 0) / 100)
const $2 = (c) => exact.format((Number(c ?? 0) || 0) / 100)
const n = (x) => Number(x ?? 0).toLocaleString('en-US')
const units = (u) => Math.round(Number(u ?? 0) * 100)

/** GET a report straight from the API. */
async function api(path, query = {}) {
  const url = new URL(`${API}/v2/admin/reports${path}`)
  for (const [k, v] of Object.entries(query)) for (const x of [v].flat()) if (x !== undefined && x !== null && x !== '') url.searchParams.append(k, x)
  const res = await fetch(url, { headers: { 'X-Company-Id': COMPANY, accept: 'application/json' } })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(`${res.status} ${url.pathname}${url.search}: ${JSON.stringify(body).slice(0, 200)}`)
  return body
}

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const pageErrors = []
page.on('pageerror', (e) => pageErrors.push(String(e)))

/** Open a report and wait until its figures are in (no tile still showing "—", nothing loading). */
async function open(path, ready) {
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' })
  await page.locator('dl[aria-label="Headline figures"]').first().waitFor({ timeout: 60000 })
  await page.waitForFunction(
    (r) => {
      const values = [...document.querySelectorAll('dl[aria-label="Headline figures"] > div > dd:first-of-type')].map((d) => d.textContent.trim())
      const busy = document.querySelector('main [aria-busy="true"]')
      return values.length && values.every((v) => v && v !== '—') && !busy && (!r || document.querySelector('main').innerText.includes(r))
    },
    ready ?? null,
    { timeout: 60000 },
  )
  await page.waitForTimeout(300)
}

/** The four headline tiles: { label: { value, hint } }. */
const tiles = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('dl[aria-label="Headline figures"] > div')].map((d) => {
        const [dt, value, hint] = d.children
        return [dt.textContent.trim(), { value: value?.textContent.trim() ?? '', hint: hint?.textContent.trim() ?? '' }]
      }),
    ),
  )

/** A table's rows as cell text, by the region's label. */
const table = (label) =>
  page.evaluate((l) => {
    const region = [...document.querySelectorAll('main [role="region"]')].find((r) => r.getAttribute('aria-label') === l)
    if (!region) return null
    const head = [...region.querySelectorAll('thead th')].map((th) => th.textContent.trim())
    const rows = [...region.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => td.innerText.replace(/\s+/g, ' ').trim()))
    return { head, rows }
  }, label)

/** The "View chart data" table of the chart whose label starts with `start`. */
async function chartData(start) {
  return page.evaluate((s) => {
    const fig = [...document.querySelectorAll('main figure')].find((f) => f.querySelector('caption')?.textContent.startsWith(s))
    if (!fig) return null
    return [...fig.querySelectorAll('details table tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()))
  }, start)
}

const scope = () => page.evaluate(() => document.querySelector('main dl[aria-label="Headline figures"]')?.previousElementSibling?.textContent.replace(/\s+/g, ' ').trim() ?? '')

async function section(name, fn) {
  console.log(`\n== ${name}`)
  try {
    await fn()
  } catch (e) {
    check(`${name} ran`, false, e.message)
  }
}

/* ---------------------------------------------------------------- Overview */
let overview = null
await section('Overview — GET /overview?period=last_30_days&date_basis=created&top_limit=5', async () => {
  overview = await api('/overview', { period: 'last_30_days', date_basis: 'created', top_limit: 5 })
  await open('/reports')
  const t = await tiles()
  const o = overview
  same('Booked revenue tile = bookings.booked_cents', t['Booked revenue']?.value, $0(o.bookings.booked_cents))
  check('Booked revenue hint = bookings.active', t['Booked revenue']?.hint.startsWith(`${n(o.bookings.active)} active booking`), t['Booked revenue']?.hint)
  same('Payments received tile = payments.net_cents', t['Payments received']?.value, $0(o.payments.net_cents))
  check('Payments hint = recorded and refunded', t['Payments received']?.hint.startsWith(`${$0(o.payments.recorded_cents)} in · ${$0(o.payments.refunded_cents)} refunded`), t['Payments received']?.hint)
  same('Outstanding tile = outstanding.owed_cents', t['Outstanding']?.value, $0(o.outstanding.owed_cents))
  check('Outstanding hint = outstanding.bookings', t['Outstanding']?.hint.startsWith(`${n(o.outstanding.bookings)} live booking`), t['Outstanding']?.hint)
  same('Guests booked tile = bookings.guests', t['Guests booked']?.value, n(o.bookings.guests))
  check('Scope line names bookings.total', (await scope()).includes(`${n(o.bookings.total)} booking`), await scope())
  await page.locator('main figure').first().getByText('View chart data').click()
  const yoy = await chartData('Booked revenue by month')
  const ty = o.year_over_year.this_year.months
  const ly = o.year_over_year.last_year.months
  check('Year-over-year chart has 12 months', yoy?.length === 12, yoy?.length)
  ty.forEach((m, i) => {
    if (!yoy?.[i]) return
    same(`YoY ${m.month} this year`, yoy[i][1], $0(m.booked_cents))
    same(`YoY ${ly[i]?.month} last year`, yoy[i][2], $0(ly[i]?.booked_cents))
  })
  await page.locator('main figure').nth(1).getByText('View chart data').click().catch(() => {})
  const tx = await chartData('Payments received and refunds paid out')
  check('Money in/out chart has one point per transactions bucket', (tx?.length ?? 0) === o.transactions.buckets.length, `${tx?.length} vs ${o.transactions.buckets.length}`)
  o.transactions.buckets.forEach((b, i) => {
    if (!tx?.[i]) return
    same(`Payments on ${b.bucket}`, tx[i][1], $0(b.payments_cents))
    same(`Refunds on ${b.bucket}`, tx[i][2], $0(b.refunds_cents))
  })
  const top = await page.evaluate(() => [...document.querySelectorAll('main ul[aria-label="Top items by booked revenue"] > li')].map((li) => li.getAttribute('aria-label')))
  check('Top items: one row per top_items entry', top.length === o.top_items.length, `${top.length} vs ${o.top_items.length}`)
  o.top_items.forEach((it, i) => check(`Top item ${i + 1} revenue = ${$0(it.revenue_cents)}`, top[i]?.endsWith(`: ${$0(it.revenue_cents)}`), top[i]))
})

/* ------------------------------------------------------------- Performance */
for (const group of ['day', 'month']) {
  await section(`Performance · ${group === 'day' ? 'Daily' : 'Monthly'} sales — GET /sales?period=last_30_days&group_by=${group}`, async () => {
    const r = await api('/sales', { period: 'last_30_days', group_by: group })
    await open(`/reports/performance${group === 'day' ? '' : '?report=monthly-sales'}`, 'counted on the day money moved')
    const t = await tiles()
    const s = r.summary
    same('Gross payments tile', t['Gross payments']?.value, $0(s.gross_payment_cents))
    same('Refunds tile (shown positive)', t['Refunds']?.value, $0(Math.abs(s.gross_refund_cents)))
    same('Net transaction tile', t['Net transaction']?.value, $0(s.net_transaction_cents))
    same('Bookings that transacted tile', t['Bookings that transacted']?.value, n(s.booking_count))
    const tb = await table('Sales')
    const rows = r[r.group_by] ?? []
    check('Table: totals row + one row per bucket', tb?.rows.length === rows.length + 1, `${tb?.rows.length} vs ${rows.length + 1}`)
    const tot = tb?.rows[0] ?? []
    ;['gross_payment_cents', 'gross_refund_cents', 'gross_transaction_cents', 'processing_fees_cents', 'net_transaction_cents', 'total_tax_paid_cents'].forEach((k, i) => same(`Totals ${k}`, tot[i + 1], $2(s[k])))
    ;['payment_count', 'refund_count', 'booking_count', 'cancelled_booking_count', 'pax_count'].forEach((k, i) => same(`Totals ${k}`, tot[i + 7], n(s[k])))
    rows.forEach((b, i) => same(`${b.label} gross payment`, tb?.rows[i + 1]?.[1], $2(b.gross_payment_cents)))
  })
  await section(`Performance · ${group === 'day' ? 'Daily' : 'Monthly'} bookings — GET /bookings?period=last_30_days&group_by=${group}&date_basis=created`, async () => {
    const r = await api('/bookings', { period: 'last_30_days', group_by: group, date_basis: 'created' })
    await open(`/reports/performance?report=${group === 'day' ? 'daily' : 'monthly'}-bookings`, 'money belongs to the booking')
    const t = await tiles()
    const s = r.summary
    same('Booking total tile', t['Booking total']?.value, $0(s.booking_total_cents))
    same('Collected on them tile = gross_transaction', t['Collected on them']?.value, $0(s.gross_transaction_cents))
    same('Net transaction tile', t['Net transaction']?.value, $0(s.net_transaction_cents))
    same('Guests booked tile = pax_count', t['Guests booked']?.value, n(s.pax_count))
    const tb = await table('Bookings')
    const rows = r[r.group_by] ?? []
    check('Table: totals row + one row per bucket', tb?.rows.length === rows.length + 1, `${tb?.rows.length} vs ${rows.length + 1}`)
    const tot = tb?.rows[0] ?? []
    same('Totals booking_count', tot[1], n(s.booking_count))
    same('Totals pax_count', tot[2], n(s.pax_count))
    ;['subtotal_cents', 'total_tax_cents', 'booking_total_cents', 'gross_transaction_cents', 'processing_fees_cents', 'net_transaction_cents'].forEach((k, i) => same(`Totals ${k}`, tot[i + 3], $2(s[k])))
    rows.forEach((b, i) => same(`${b.label} booking total`, tb?.rows[i + 1]?.[5], $2(b.booking_total_cents)))
  })
}

for (const kind of ['bookings', 'sales']) {
  await section(`Performance · ${kind === 'sales' ? 'Sales' : 'Bookings'} by item — GET /${kind}-by-item?period=last_30_days&report_on=created&group_by=created_month`, async () => {
    const r = await api(`/${kind}-by-item`, { period: 'last_30_days', report_on: 'created', group_by: 'created_month' })
    await open(`/reports/performance?report=${kind}-item`, 'divided by booking month')
    const t = await tiles()
    const s = r.summary
    if (kind === 'sales') {
      same('Gross collected tile = gross_cents', t['Gross collected']?.value, $0(s.gross_cents))
      same('Net payment tile', t['Net payment']?.value, $0(s.net_payment_cents))
      same('Tax collected tile = total_tax_paid_cents', t['Tax collected']?.value, $0(s.total_tax_paid_cents))
      same('Payments and refunds tile', t['Payments and refunds']?.value, n(s.payment_and_refund_count))
    } else {
      same('Billed tile = subtotal + total tax', t['Billed']?.value, $0(s.subtotal_cents + s.total_tax_cents))
      same('Total paid tile', t['Total paid']?.value, $0(s.total_paid_cents))
      same('Bookings tile', t['Bookings']?.value, n(s.booking_count))
      same('Guests tile = pax_count', t['Guests']?.value, n(s.pax_count))
    }
    const tb = await table(kind === 'sales' ? 'Sales by item' : 'Bookings by item')
    check('Table: totals row + one row per item row', (tb?.rows.length ?? 0) === (r.items.length ? r.items.length + 1 : 0), `${tb?.rows.length} vs ${r.items.length + 1}`)
    r.columns.forEach((c, i) => same(`Totals ${c}`, tb?.rows[0]?.[i + 2], c.endsWith('_cents') ? $2(s[c]) : n(s[c])))
    r.items.forEach((it, j) => r.columns.forEach((c, i) => same(`${it.label} · ${it.item} · ${c}`, tb?.rows[j + 1]?.[i + 2], c.endsWith('_cents') ? $2(it[c]) : n(it[c]))))
  })
}

await section('Performance · Bookings by user — GET /bookings-by-user?period=last_30_days', async () => {
  const r = await api('/bookings-by-user', { period: 'last_30_days' })
  await open('/reports/performance?report=bookings-user', 'what each customer buys')
  const t = await tiles()
  const total = (k) => r.users.reduce((x, u) => x + units(u.summary[k]), 0)
  same('Booking total tile (units → cents)', t['Booking total']?.value, $0(total('booking_total')))
  same('Collected tile = gross_transaction', t['Collected']?.value, $0(total('gross_transaction')))
  same('Customers tile', t['Customers']?.value, n(r.users.length))
  same('Bookings tile', t['Bookings']?.value, n(r.users.reduce((x, u) => x + u.summary.booking_count, 0)))
  const tb = await table('Bookings by user')
  r.users.forEach((u) => {
    const row = tb?.rows.find((x) => x[0].startsWith(u.user))
    check(`${u.user}: listed`, Boolean(row), u.user)
    if (row) same(`${u.user}: booking total`, row[6], $2(units(u.summary.booking_total)))
  })
})

/* -------------------------------------------------------------- Operations */
await section('Operations — /unsigned-documents, /cancelled-bookings, /crew-payments (period all)', async () => {
  const [docs, cancelled, crew] = await Promise.all([api('/unsigned-documents', { period: 'all' }), api('/cancelled-bookings', { period: 'all' }), api('/crew-payments', { period: 'all' })])
  await open('/reports/operations')
  const t = await tiles()
  same('Unsigned documents tile = count', t['Unsigned documents']?.value, n(docs.count))
  same('Cancelled bookings tile = count', t['Cancelled bookings']?.value, n(cancelled.count))
  check('Cancelled hint = refunded total', t['Cancelled bookings']?.hint.startsWith($0(cancelled.bookings.reduce((x, b) => x + (b.refunded_cents ?? 0), 0))), t['Cancelled bookings']?.hint)
  same('Crew assignments tile = count', t['Crew assignments']?.value, n(crew.count))
  same('Crew pay tile', t['Crew pay recorded']?.value, crew.payments.some((p) => p.amount_paid_cents !== null) ? $0(crew.total_paid_cents) : 'Not recorded')
  const dt = await table('Unsigned documents')
  check('Unsigned documents: one row each, soonest trip first', (dt?.rows.length ?? 0) === docs.documents.length && docs.documents.every((d, i) => dt.rows[i][0].startsWith(d.reference)), `${dt?.rows.length} vs ${docs.documents.length}`)
  const ct = await table('Cancelled bookings')
  check('Cancelled: one row each, newest first', (ct?.rows.length ?? 0) === cancelled.bookings.length && cancelled.bookings.every((b, i) => ct.rows[i][0].startsWith(b.reference)), `${ct?.rows.length} vs ${cancelled.bookings.length}`)
  await page.getByText('Crew on trips').click()
  const kt = await table('Crew assignments')
  check('Crew: one row per assignment', (kt?.rows.length ?? 0) === crew.payments.length, `${kt?.rows.length} vs ${crew.payments.length}`)
})

/* -------------------------------------------------------------- Accounting */
let underpaidAll = null
await section('Accounting — /payment-reconciliation (period all), /underpaid-bookings (period all), one booking’s detail', async () => {
  const [recon, owing] = await Promise.all([api('/payment-reconciliation', { period: 'all' }), api('/underpaid-bookings', { period: 'all' })])
  underpaidAll = owing
  await open('/reports/accounting')
  const t = await tiles()
  same('Booked tile = summary.total_booked_cents', t['Booked']?.value, $0(recon.summary.total_booked_cents))
  same('Paid tile = summary.total_paid_cents', t['Paid']?.value, $0(recon.summary.total_paid_cents))
  same('Outstanding tile = underpaid summary.total_outstanding_cents', t['Outstanding']?.value, $0(owing.summary.total_outstanding_cents))
  const rt = await table('Payment reconciliation')
  check('Reconciliation: one row per booking + totals', (rt?.rows.length ?? 0) === recon.bookings.length + 1, `${rt?.rows.length} vs ${recon.bookings.length + 1}`)
  recon.bookings.forEach((b, i) => {
    const row = rt?.rows[i] ?? []
    check(`${b.reference}: in its place`, row[0]?.startsWith(b.reference), row[0])
    same(`${b.reference}: booked`, row[4], $2(b.booked_cents))
    same(`${b.reference}: paid`, row[5], $2(b.paid_cents))
  })
  const last = rt?.rows.at(-1) ?? []
  same('Reconciliation totals: booked', last[1], $2(recon.summary.total_booked_cents))
  same('Reconciliation totals: paid', last[2], $2(recon.summary.total_paid_cents))
  const ut = await table('Underpaid bookings')
  check('Underpaid: one row per booking + totals', (ut?.rows.length ?? 0) === owing.bookings.length + 1, `${ut?.rows.length} vs ${owing.bookings.length + 1}`)
  owing.bookings.forEach((b, i) => {
    const row = ut?.rows[i] ?? []
    same(`${b.reference}: outstanding`, row[4], $2(b.outstanding_cents))
  })
  if (recon.bookings.length) {
    const b = recon.bookings[0]
    const d = await api(`/payment-reconciliation/${b.booking_id}`)
    await page.locator('main').getByRole('region', { name: 'Payment reconciliation' }).getByRole('button', { name: 'View booking' }).first().click()
    const dialog = page.locator('dialog[open]')
    await dialog.getByText('Price lines').waitFor({ timeout: 30000 })
    const txt = (await dialog.innerText()).replace(/\s+/g, ' ')
    for (const [k, f] of [['Total', 'total_cents'], ['Deposit due', 'deposit_due_cents'], ['Paid', 'paid_cents'], ['Balance', 'balance_cents']]) check(`${b.reference} dialog ${k} = money.${f}`, txt.includes(`${k} ${$2(d.money[f])}`), `${$2(d.money[f])} in "${txt.slice(0, 200)}"`)
    check(`${b.reference} dialog lists ${d.payments.length} payment(s)`, d.payments.length ? !txt.includes('No payment recorded.') : txt.includes('No payment recorded.'))
    await dialog.getByRole('button', { name: 'Done' }).click()
  }
})

/* ---------------------------------------------------------- Custom report */
await section('Custom report — GET /bookings-by-item (all columns, created_month)', async () => {
  const r = await api('/bookings-by-item', { period: 'last_30_days', report_on: 'created', group_by: 'created_month' })
  const cols = await api('/bookings-by-item/columns')
  await open('/reports/custom', 'filtered on booking date')
  const t = await tiles()
  cols.columns.slice(0, 4).forEach((c) => same(`Tile ${c.label}`, t[c.label]?.value, c.value.endsWith('_cents') ? $0(r.summary[c.value]) : n(r.summary[c.value])))
  const boxes = await page.locator('main fieldset input[type="checkbox"]').count()
  same('Tick list built from /columns', boxes, cols.columns.length)
})

/* ------------------------------------------------- The service agreeing with itself */
await section('Consistency between reports (what the docs say must match)', async () => {
  const b = await api('/bookings', { period: 'last_30_days', group_by: 'month', date_basis: 'created' })
  const u = await api('/bookings-by-user', { period: 'last_30_days' })
  const agree = (name, [a, x], [bName, y]) => check(name, x === y, `${a} ${JSON.stringify(x)} · ${bName} ${JSON.stringify(y)}`)
  agree('Overview booked = Bookings report booking total (same window)', ['overview', overview?.bookings.booked_cents], ['bookings', b.summary.booking_total_cents])
  agree('Overview outstanding = Underpaid (all dates) total outstanding', ['overview', overview?.outstanding.owed_cents], ['underpaid', underpaidAll?.summary.total_outstanding_cents])
  agree('Overview outstanding bookings = Underpaid (all dates) count', ['overview', overview?.outstanding.bookings], ['underpaid', underpaidAll?.summary.count])
  agree('Bookings report total = Bookings by user total (both leave out cancelled, booking date)', ['bookings', b.summary.booking_total_cents], ['by-user', u.users.reduce((x, v) => x + units(v.summary.booking_total), 0)])
})

check('No page errors in the console', !pageErrors.length, pageErrors.slice(0, 3).join(' | '))
console.log(`\n${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
