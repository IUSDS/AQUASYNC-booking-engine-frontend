// Cross-section regression for terms, credits, quotes and stale-data warnings.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
let pass = 0
let fail = 0
const check = (name, ok, detail = '') => {
  if (ok) pass++
  else fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  — ${String(detail).slice(0, 400)}`}`)
}
const go = async (url, waitFor) => {
  await page.evaluate((u) => {
    window.history.pushState({ usr: null, key: Math.random().toString(36).slice(2), idx: window.history.length + 1 }, '', u)
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
  }, url)
  if (waitFor) await page.getByText(waitFor, { exact: false }).first().waitFor({ timeout: 8000 })
  await page.waitForTimeout(250)
}
const main = () => page.locator('main')
const text = async () => (await main().innerText()).replace(/\s+/g, ' ')
const dialog = () => page.locator('dialog[open]')
const dtext = async () => (await dialog().innerText()).replace(/\s+/g, ' ')
const STORE = `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/store.js')) ?? '/src/api/store.js')`
const run = async (name, fn) => {
  try { await fn() } catch (e) { check(name, false, e) ; if (await dialog().count()) await page.keyboard.press('Escape') }
}

await page.goto(BASE + '/', { waitUntil: 'networkidle' })

await run('B1 cancel', async () => {
  await go('/bookings/AQ-1054', 'Overview')
  check('B1 overview terms show the snapshot', (await text()).includes('Standard charter v2.1 · 30% deposit v1.0'))
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  const t = await dtext()
  check('B1 customer tier from snapshot', t.includes('50% applies') && t.includes('from Standard charter v2.1'), t)
  await dialog().getByText('Us — weather').click()
  const w = await dtext()
  check('B1 weather offers from terms', w.includes('Credit note') && w.includes('reschedule') && w.includes('The call is made up to 24 hours before departure, by the captain or the office'), w)
  await dialog().getByText('Credit note', { exact: true }).click()
  await dialog().getByRole('textbox', { name: /^Reason/ }).fill('Small craft advisory')
  await dialog().getByRole('button', { name: 'Cancel booking' }).click()
  await page.waitForTimeout(300)
  check('B1 cancelled', (await text()).includes('Cancelled by operator'))
  await go('/pricing/discounts', 'Credit notes')
  check('B1 credit note in the ledger', (await text()).includes('CR-1054'))
})

await run('B3 rebook', async () => {
  await go('/bookings/AQ-1053', 'Overview')
  await page.getByRole('button', { name: 'Rebook or reschedule' }).click()
  await page.waitForTimeout(250)
  const t = await dtext()
  check('B3 flexible terms: no fee', /No rebooking fee — (Flexible shared trip doesn’t charge one|the move is more than)/.test(t), t)
  await page.keyboard.press('Escape')
  await go('/bookings/AQ-1057', 'Overview')
  await page.getByRole('button', { name: 'Rebook or reschedule' }).click()
  await dialog().getByRole('combobox', { name: /^Yacht/ }).selectOption('serenity')
  await dialog().getByLabel('New date').fill('2026-09-22')
  await page.waitForTimeout(300)
  const t2 = await dtext()
  check('B3 standard terms inside 14 days: fee named', /Standard charter v2\.1 adds a \$150 rebooking fee/.test(t2), t2)
  await page.keyboard.press('Escape')
})

await run('B4 party', async () => {
  await go('/bookings/AQ-1053', 'Overview')
  await page.getByRole('button', { name: 'Change party size' }).click()
  await dialog().getByLabel('Adults').fill('5')
  await page.waitForTimeout(200)
  const t = await dtext()
  check('B4 preview shows the change', /\+?\$[\d,.]+/.test(t) && /up|more|\+/.test(t), t)
  await dialog().getByRole('textbox', { name: /^Reason/ }).fill('A friend joins')
  await page.locator('button[form=party]').click()
  await page.waitForTimeout(300)
  if (await dialog().count()) console.log('   party dialog still open:', (await dtext()).slice(-300))
  await go('/bookings/AQ-1053/payments', 'Payment schedule')
  const p = await text()
  check('B4 bigger party priced with the weekend rule kept', p.includes('7 guests × $95') && p.includes('Weekend rate'), p.slice(p.indexOf('Price Snapshot'), p.indexOf('Price Snapshot') + 500))
})

await run('B5 quote', async () => {
  await go('/bookings/AQ-1056', 'Overview')
  await page.getByRole('button', { name: /Edit quote|Revise quote|Re-quote/ }).first().click()
  await dialog().getByRole('textbox', { name: /^Discount code/ }).fill('CORP250')
  await page.waitForTimeout(250)
  check('B5 paused code explained', (await dtext()).includes('CORP250 is paused'))
  await dialog().getByRole('textbox', { name: /^Discount code/ }).fill('')
  await dialog().getByRole('button', { name: /Save quote|Create re-quote/ }).click()
  await page.waitForTimeout(300)
  const ref = page.url().match(/AQ-\d+/)?.[0] ?? 'AQ-1056'
  await go(`/bookings/${ref}`, 'Overview')
  const sendButton = page.getByRole('button', { name: /Send quote|Resend quote/ })
  if (await sendButton.count()) {
    await sendButton.click()
    await page.waitForTimeout(300)
  }
  await page.getByRole('button', { name: 'Convert to booking' }).click()
  const c = await dtext()
  check('B5 convert shows schedule under deposit terms', c.includes('Schedule that will be written · 30% deposit v1.0'), c)
  await dialog().getByRole('button', { name: /Convert|Confirm/ }).last().click()
  await page.waitForTimeout(300)
  check('B5 converted, terms snapshotted', (await text()).includes('Confirmed'))
})

await run('C1 view on calendar', async () => {
  await go('/bookings/AQ-1059', 'Overview')
  await page.getByRole('link', { name: 'View on calendar' }).click()
  await page.waitForTimeout(400)
  check('C1 link opens the calendar on the booking’s day and yacht', /\/calendar\?date=2026-10-10&yacht=wanderlust/.test(page.url()), page.url())
})

await run('C2 slot stale', async () => {
  const slotId = await page.evaluate(async (STORE_EXPR) => {
    const m = await import(eval(STORE_EXPR))
    const s = m.getState()
    return s.slots.find((x) => x.status === 'open' && x.starts_at > s.workspace.now && x.offeringId === 'serenity-dolphin')?.id
  }, STORE)
  const date = slotId.split('@')[1] ?? ''
  await go(`/calendar?date=${date}&slot=${encodeURIComponent(slotId)}`)
  await dialog().waitFor({ timeout: 8000 })
  const before = await dtext()
  check('C2 slot editor shows the rate-card price source', /From (Weekend rate|the offering’s base rate|.* · Dolphin adventure rates 2026 v1)/.test(before), before.slice(0, 600))
  await page.evaluate(async ([id, STORE_EXPR]) => {
    const store = await import(eval(STORE_EXPR))
    const cal = await import('/src/api/calendar.js')
    const sl = store.getState().slots.find((x) => x.id === id)
    store.commit((s) => ({ ...s, session: { ...s.session, userId: 'u-rachel', role: 'Ops' } }))
    const d = sl.starts_at
    const r = await cal.updateSlot(id, { kind: sl.source === 'charter_window' ? 'charter_window' : 'one_time', offeringId: sl.offeringId, variantId: sl.variantId, date: id.split('@')[1], time: '10:00', endTime: '', capacity: 14, price_cents: sl.priceOverride?.amount_cents ?? null, label: sl.label ?? '', note: 'Rachel was here' }, sl.updatedAt)
    store.commit((s) => ({ ...s, session: { ...s.session, userId: 'u-hasnat', role: 'Owner admin' } }))
    window.__r = { r, d }
  }, [slotId, STORE])
  const r = await page.evaluate(() => window.__r)
  await page.waitForTimeout(300)
  const after = await dtext()
  check('C2 stale notice names who changed it', r.r.ok ? after.includes('Rachel Moore changed this departure after you opened it') : false, JSON.stringify(r) + ' ' + after.slice(0, 300))
})

await run('C3 template stale', async () => {
  await page.keyboard.press('Escape')
  await go('/calendar/templates/tpl-serenity-dolphin', 'Dolphin mornings')
  await page.evaluate(async (STORE_EXPR) => {
    const store = await import(eval(STORE_EXPR))
    const cal = await import('/src/api/calendar.js')
    store.commit((s) => ({ ...s, session: { ...s.session, userId: 'u-rachel', role: 'Ops' } }))
    window.__t = await cal.setTemplateStatus('tpl-serenity-dolphin', { status: 'paused', reason: 'Dolphin boat on charter' })
    store.commit((s) => ({ ...s, session: { ...s.session, userId: 'u-hasnat', role: 'Owner admin' } }))
  }, STORE)
  await page.waitForTimeout(300)
  const t = await text()
  check('C3 template stale notice', t.includes('Rachel Moore changed this schedule after you opened it'), JSON.stringify(await page.evaluate(() => window.__t)) + ' ' + t.slice(0, 300))
})

await run('K1 customer cancel returns the tier share of a spent credit', async () => {
  await go('/bookings/AQ-1059', 'Overview')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  const t = await dtext()
  check('K1 preview names the credit share', /Plus \$250\.00 back on GC-4417 — the same 50% of the \$500\.00 it paid/.test(t), t)
  await dialog().getByRole('textbox', { name: /^Reason/ }).fill('Change of plans')
  await dialog().locator('button[type=submit]').click()
  await page.waitForTimeout(300)
  await go('/pricing/discounts', 'Credit notes')
  const row = await main().getByRole('row', { name: /GC-4417/ }).innerText()
  check('K1 half the credit is back', row.includes('$250.00') && row.includes('Partly used'), row)
})

await run('K2 smaller party puts unused credit back', async () => {
  await go('/pricing/discounts', 'Credit notes')
  await page.getByRole('button', { name: 'Issue credit' }).click()
  await dialog().getByText('Gift certificate', { exact: true }).click()
  await dialog().getByRole('textbox', { name: /^Amount/ }).fill('500')
  await dialog().getByRole('textbox', { name: /^Reason/ }).fill('Test certificate')
  await dialog().getByRole('button', { name: 'Issue gift certificate' }).click()
  await page.waitForTimeout(300)
  const code = (await page.locator('[role="status"]').allInnerTexts()).join(' ').match(/GC-\d+/)?.[0]
  await go('/bookings/new', 'Lead guest')
  await page.getByRole('combobox', { name: /^Yacht/ }).selectOption({ label: 'Serenity · Lagoon 65' })
  await page.getByRole('combobox', { name: /^Experience/ }).selectOption({ label: 'Dolphin adventure' })
  await page.getByLabel('Date').fill('2026-09-15')
  await page.getByLabel('Departure time').fill('10:00')
  await page.getByLabel('Adults').fill('4')
  await page.getByRole('combobox', { name: /^Customer/ }).selectOption({ label: 'Grace Lee · grace.lee@example.com' })
  await page.getByRole('textbox', { name: /^Gift certificate or credit note/ }).fill(code)
  await page.getByRole('textbox', { name: /^Emergency contact/ }).fill('Sam Lee +1 941 555 0123')
  await page.waitForTimeout(250)
  const blocked = await page.getByRole('button', { name: 'Confirm booking' }).isDisabled()
  if (blocked) console.log('   blocked:', (await text()).slice(0, 1500))
  await page.getByRole('button', { name: 'Confirm booking' }).click({ timeout: 5000 })
  await page.waitForURL(/\/bookings\/AQ-\d+/, { timeout: 5000 }).catch(async () => { const t = await text(); console.log('   stayed:', t.slice(t.indexOf('Summary'), t.indexOf('Summary') + 1400)) })
  const ref = page.url().match(/AQ-\d+/)[0]
  await go('/pricing/discounts', 'Credit notes')
  const before = (await main().getByRole('row', { name: new RegExp(code) }).innerText()).match(/\$[\d,.]+/)?.[0]
  await go(`/bookings/${ref}`, 'Overview')
  await page.getByRole('button', { name: 'Change party size' }).click()
  await dialog().getByLabel('Adults').fill('3')
  await dialog().getByRole('textbox', { name: /^Reason/ }).fill('One guest dropped out')
  await page.locator('button[form=party]').click()
  await page.waitForTimeout(300)
  await go('/pricing/discounts', 'Credit notes')
  const after = (await main().getByRole('row', { name: new RegExp(code) }).innerText()).match(/\$[\d,.]+/)?.[0]
  const n = (x) => Number(String(x).replace(/[$,]/g, ''))
  check('K2 credit balance grew by the smaller party’s saving', n(after) > n(before), `${before} → ${after}`)
  await go(`/bookings/${ref}/timeline`, 'Timeline')
  check('K2 booking timeline records it', (await text()).includes('of the credit put back'))
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
