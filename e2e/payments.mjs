// Payments & reconciliation (Screen 23): the ledger, the collection sweep and overdue queue, refunds,
// disputes, the orphaned-payment queue and banner, and the nightly reconciliation.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, acceptDownloads: true })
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
const toast = async () => (await page.locator('[role="status"]').allInnerTexts()).join(' | ')
const banner = () => page.getByRole('alert').filter({ hasText: 'Orphaned payment' })
const run = async (name, fn) => {
  try {
    await fn()
  } catch (e) {
    check(name, false, e)
    if (await dialog().count()) await page.keyboard.press('Escape')
  }
}
const asRole = async (role) => {
  await page.getByRole('button', { name: 'Profile and role' }).click()
  await dialog().getByLabel('Preview the console as').selectOption(role)
  await page.waitForTimeout(350)
}

await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.getByText('Welcome back').waitFor()

await run('P1 the alert that follows you', async () => {
  check('P1 banner on the dashboard', (await banner().count()) === 1 && (await banner().innerText()).includes('$1,780.75 captured from Lucas Wright'))
  check('P1 leads the task list', (await page.getByRole('button', { name: /Resolve orphaned payment/ }).count()) === 1)
  await go('/bookings', 'Every quote')
  check('P1 banner on every page', (await banner().count()) === 1)
  await asRole('Ops')
  await go('/bookings', 'Every quote')
  check('P1 not for those who can’t resolve it', (await banner().count()) === 0)
  await go('/payments')
  check('P1 ops can’t open payments', (await text()).includes('You don’t have access'))
  await asRole('Finance')
  await go('/payments', 'Payments & reconciliation')
  check('P1 finance can', (await text()).includes('Payments & reconciliation') && (await banner().count()) === 1)
  await asRole('Owner admin')
})

await run('P2 ledger', async () => {
  await go('/payments', 'Captured · 30 days')
  const t = await text()
  check('P2 headline figures', /Overdue balances \$4,443 3 instalments/.test(t) && /Open disputes 1 Answer by Sep 23, 2026/.test(t), t.slice(0, 700))
  await main().getByRole('button', { name: 'Failed attempts' }).click()
  await page.waitForTimeout(200)
  const rows = main().getByRole('region', { name: 'Ledger' }).locator('tbody tr')
  check('P2 failed attempts kept as history', (await rows.count()) === 8, await rows.count())
  check('P2 counted for nothing', (await text()).includes('Captured $0.00'))
  await main().getByRole('button', { name: 'Refunds & chargebacks' }).click()
  await page.waitForTimeout(200)
  check('P2 refunds', (await rows.count()) === 2)
  await main().getByRole('button', { name: 'Everything' }).click()
  await main().getByRole('searchbox', { name: 'Search' }).fill('AQ-1048')
  await page.waitForTimeout(200)
  check('P2 search', (await rows.count()) === 5 && (await rows.first().innerText()).includes('AQ-1048'), await rows.count())
  const download = page.waitForEvent('download', { timeout: 5000 })
  await main().getByRole('button', { name: 'Export CSV' }).click()
  check('P2 export', /aquasync-ledger-2026-09-11\.csv/.test((await download).suggestedFilename()))
  await main().getByRole('searchbox', { name: 'Search' }).fill('')
  await page.screenshot({ path: SHOTS + 'payments-ledger.png', fullPage: true })
})

await run('P3 instalments', async () => {
  await go('/payments/instalments', 'Collection sweep')
  const t = await text()
  check('P3 overdue queue with attempts and next retry', t.includes('4 automatic tries · card expired') && t.includes('needs the customer to confirm it (3-D Secure)') && t.includes('Retry tomorrow'), t.slice(0, 1500))
  check('P3 sweep history', t.includes('1 failed (AQ-1054)') && t.includes('Nothing was due'))
  const row = main().getByRole('region', { name: 'Overdue instalments' }).locator('tr', { hasText: 'AQ-1048' })
  await row.getByRole('button', { name: 'Retry card' }).click()
  await page.waitForTimeout(200)
  check('P3 a bad card fails again, honestly', (await toast()).includes('The charge failed again: card expired'))
  await main().getByRole('region', { name: 'Overdue instalments' }).locator('tr', { hasText: 'AQ-1050' }).getByRole('button', { name: 'Send payment link' }).click()
  await page.waitForTimeout(200)
  check('P3 payment link', (await toast()).includes('Payment link emailed to olivia.t@example.com'))
  check('P3 says what a run would do', (await text()).includes('Running now would charge 0 and remind 1'))
  await main().getByRole('button', { name: 'Run today’s sweep' }).click()
  await page.waitForTimeout(250)
  check('P3 sweep run', (await toast()).includes('Sweep done · 0 charged · 0 failed · 1 reminded'))
  check('P3 run logged', (await text()).includes('run by Hasnat Siddiqui'))
  await go('/bookings/AQ-1048/timeline', 'Timeline')
  check('P3 retry on the booking’s record', (await text()).includes('Automatic balance charge retry 4 failed · card expired'))
  await go('/bookings/AQ-1048/payments', 'Payment schedule')
  const p = await text()
  check('P3 booking shows its failed attempts', p.includes('Payment failed') && p.includes('Card expired') && p.includes('Automatic charge'))
})

await run('P4 refunds', async () => {
  await go('/payments/refunds', 'Policy applied')
  const t = await text()
  check('P4 each refund with its tier and policy', t.includes('100% tier') && t.includes('50% tier') && t.includes('Standard charter v2.1') && t.includes('Operator') && t.includes('Customer'), t.slice(0, 1000))
})

await run('P5 dispute', async () => {
  await go('/payments/disputes', 'Answer with evidence')
  check('P5 evidence the booking holds', (await text()).includes('Left 10:04 AM, back 2:02 PM — 238 of 240 minutes booked'))
  await main().getByRole('button', { name: 'Answer with evidence' }).click()
  await dialog().getByRole('button', { name: 'Send to the bank' }).click()
  await page.waitForTimeout(150)
  check('P5 statement required', (await dtext()).includes('Write the statement for the bank'))
  check('P5 missing evidence can’t be sent', await dialog().getByRole('checkbox', { name: /Emails sent to them/ }).isDisabled())
  await dialog().getByRole('textbox', { name: /^Statement for the bank/ }).fill('The charter ran its full four hours: the party checked in at 9:41 AM, left at 10:04 AM and was back at 2:02 PM, as the captain’s log shows.')
  await dialog().getByRole('button', { name: 'Send to the bank' }).click()
  await page.waitForTimeout(250)
  check('P5 answered', (await toast()).includes('Response sent to the bank · 6 pieces of evidence') && (await text()).includes('Under review'))
  await main().getByRole('button', { name: 'Record the bank’s decision' }).click()
  await dialog().getByRole('button', { name: 'Record decision' }).click()
  await page.waitForTimeout(250)
  check('P5 won', (await toast()).includes('Dispute won · $1,848.16 comes back in a payout') && (await text()).includes('Won'))
  await go('/bookings/AQ-1041/timeline', 'Timeline')
  check('P5 on the booking’s record', (await text()).includes('Dispute dp_1Q41xFv9 won · $1,848.16 returned'))
})

await run('P6 orphaned payment', async () => {
  await go('/payments/orphaned', 'Paid by')
  check('P6 no banner on its own queue', (await banner().count()) === 0)
  check('P6 says it can still be booked', (await text()).includes('That departure can still be booked'))
  await main().getByRole('button', { name: 'Complete the booking' }).click()
  await dialog().getByRole('button', { name: 'Book it' }).click()
  await page.waitForTimeout(150)
  check('P6 acknowledgement required', (await dtext()).includes('Tick that you’ve checked the payment'))
  await dialog().getByRole('checkbox').check()
  await dialog().getByRole('button', { name: 'Book it' }).click()
  await page.waitForTimeout(150)
  check('P6 what was checked, on record', (await dtext()).includes('Say what you checked'))
  await dialog().getByRole('textbox', { name: /^What you checked/ }).fill('Payment confirmed in the gateway; Saturday sunset still free; called Lucas')
  await dialog().getByRole('button', { name: 'Book it' }).click()
  await page.waitForTimeout(300)
  const t = await toast()
  const ref = t.match(/AQ-\d+/)?.[0]
  check('P6 booked from the payment', Boolean(ref) && t.includes('booked from the payment · confirmation emailed to lucas.wright@example.com'), t)
  check('P6 queue empty, resolution kept', (await text()).includes('No orphaned payments') && (await text()).includes(`Booked as ${ref}`))
  await go(`/bookings/${ref}/payments`, 'Payment schedule')
  const b = await text()
  check('P6 the booking holds the captured money', b.includes('Paid in full') && b.includes('pi_3QOrph7f3cKd'), b.slice(0, 500))
  await go('/bookings', 'Every quote')
  check('P6 banner gone', (await banner().count()) === 0)
})

await run('P7 reconciliation', async () => {
  await go('/payments/reconciliation', 'Gateway payouts')
  let t = await text()
  check('P7 identity holds', /Captured − refunded = paid — passes \$[\d,.]+ − \$[\d,.]+ = \$[\d,.]+/.test(t), t.slice(0, 900))
  check('P7 the variance named', t.includes('1 unexplained: po_20260904 −$25.00'))
  check('P7 disputed money held back in the payout', t.includes('1 dispute held back'))
  await main().getByRole('region', { name: 'Gateway payouts' }).locator('tr', { hasText: 'po_20260904' }).getByRole('button', { name: 'Explain' }).click()
  await dialog().getByRole('button', { name: 'Save explanation' }).click()
  await page.waitForTimeout(150)
  check('P7 explanation required', (await dtext()).includes('Say what the difference is'))
  await dialog().getByRole('textbox').fill('Card terminal rental for August, taken from the balance')
  await dialog().getByRole('button', { name: 'Save explanation' }).click()
  await page.waitForTimeout(250)
  t = await text()
  check('P7 explained, still on record', t.includes('Explained') && t.includes('“Card terminal rental for August, taken from the balance”'))
  await main().getByRole('button', { name: 'Run now' }).click()
  await page.waitForTimeout(250)
  check('P7 balanced once everything is resolved', (await toast()).includes('Reconciled · Balanced'), await toast())
  check('P7 the won dispute is on its way back', (await text()).includes('On its way'))
  await page.screenshot({ path: SHOTS + 'payments-reconciliation.png', fullPage: true })
})

await run('P8 phone', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/payments', '/payments/instalments', '/payments/reconciliation']) {
    await go(path, 'Payments & reconciliation')
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    check(`P8 ${path} fits a phone`, o <= 0, o)
  }
  await page.screenshot({ path: SHOTS + 'payments-phone.png', fullPage: true })
  await page.setViewportSize({ width: 1360, height: 900 })
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
