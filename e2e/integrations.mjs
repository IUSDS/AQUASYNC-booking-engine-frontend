// Integrations (Screen 32): webhook subscriptions and their secrets, SSRF-safe addresses, test events,
// the outbox writing events as things happen, the delivery log with payload inspection, retry and replay,
// pause, delete, and the event catalog.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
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
const card = (name) => main().locator('section', { hasText: name }).filter({ has: page.getByRole('button', { name: 'Send test event' }) }).first()
const rows = () => main().getByRole('region', { name: 'Deliveries' }).locator('tbody tr')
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

await page.goto(BASE + '/integrations', { waitUntil: 'networkidle' })
await page.getByText('Other systems hear what happens here').waitFor()

await run('I1 the endpoints', async () => {
  const t = await text()
  check('I1 three endpoints, one paused', /Endpoints 3 2 on · 1 paused/.test(t), t.slice(0, 400))
  const crm = await card('Harbourline CRM').innerText()
  check('I1 failing endpoint says why', crm.includes('Failing') && crm.includes('4 dead-lettered · 1 retrying') && crm.includes('This endpoint has moved to'), crm)
  check('I1 secrets shown only as a hint', crm.includes('whsec_…Wm7f'))
  await page.screenshot({ path: SHOTS + 'integrations.png', fullPage: true })
})

let secret = ''
await run('I2 add an endpoint', async () => {
  await main().getByRole('button', { name: 'Add endpoint' }).click()
  const address = dialog().getByRole('textbox', { name: /^Endpoint address/ })
  for (const [bad, why] of [
    ['http://hooks.newcrm.example/aq', 'only sent over HTTPS'],
    ['https://localhost/hook', 'private network'],
    ['https://10.0.0.5/hook', 'private network'],
    ['https://user:pw@hooks.newcrm.example/aq', 'username or password'],
  ]) {
    await address.fill(bad)
    await page.waitForTimeout(80)
    check(`I2 refuses ${bad}`, (await dtext()).includes(why), await dtext())
  }
  await address.fill('https://hooks.newcrm.example/aquasync')
  await dialog().getByRole('textbox', { name: /^What it’s for/ }).fill('New CRM trial')
  await dialog().getByRole('button', { name: 'Add endpoint' }).click()
  await page.waitForTimeout(250)
  secret = (await dialog().getByLabel('Signing secret').innerText()).trim()
  check('I2 secret shown once', /^whsec_[A-Za-z0-9]{32}$/.test(secret), secret)
  await dialog().getByRole('button', { name: 'I’ve saved it' }).click()
  const c = await card('New CRM trial').innerText()
  check('I2 only a hint kept', c.includes(`whsec_…${secret.slice(-4)}`) && !c.includes(secret), c)
})

await run('I3 test events', async () => {
  await card('New CRM trial').getByRole('button', { name: 'Send test event' }).click()
  await page.waitForTimeout(200)
  check('I3 healthy endpoint answers 200', (await toast()).includes('Test delivered · HTTP 200'))
  await card('Harbourline CRM').getByRole('button', { name: 'Send test event' }).click()
  await page.waitForTimeout(200)
  check('I3 moved endpoint answers 410', (await toast()).includes('Test refused · HTTP 410'))
})

await run('I4 the outbox writes events as things happen', async () => {
  await go('/day-sheet/check-in/AQ-1051', 'Who’s here')
  await main().getByRole('button', { name: 'All 12 here' }).click()
  await main().getByRole('button', { name: 'Check in 12 guests' }).click()
  await page.waitForTimeout(5500)
  await go('/integrations/deliveries?type=BOOKING_CHECKED_IN', 'Every delivery, newest first')
  const first = await rows().first().innerText()
  check('I4 the check-in became an event, sent within seconds', first.includes('BOOKING_CHECKED_IN') && first.includes('AQ-1051') && first.includes('Retrying') && first.includes('410'), first)
})

await run('I5 payload inspection', async () => {
  await rows().first().getByRole('button', { name: 'Inspect' }).click()
  const d = await dtext()
  check('I5 the exact request, signed', d.includes('POST https://crm.harbourline.example/webhooks/aquasync') && /X-Signature: t=\d+,v1=[0-9a-f]{16}/.test(d) && d.includes('"event": "BOOKING_CHECKED_IN"') && d.includes('"api_version": "2026-07-01"'), d.slice(0, 900))
  check('I5 each attempt with its answer', d.includes('410 · 92 ms') && d.includes('Next attempt'))
  check('I5 url in the address bar', page.url().includes('delivery='))
  await dialog().getByRole('button', { name: 'Try now' }).click()
  await page.waitForTimeout(200)
  check('I5 try now, still refused', (await toast()).includes('Still failing · HTTP 410'))
  await dialog().getByRole('button', { name: 'Close' }).first().click()
})

await run('I6 fix the address, replay', async () => {
  await go('/integrations', 'Harbourline CRM')
  await card('Harbourline CRM').getByRole('button', { name: 'Edit' }).click()
  await dialog().getByRole('textbox', { name: /^Endpoint address/ }).fill('https://crm.harbourline.example/webhooks/v2/aquasync')
  await dialog().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(250)
  check('I6 address changed', (await toast()).includes('Subscription saved'))
  await go('/integrations/deliveries?webhook=wh-harbourline&status=dead', 'Every delivery, newest first')
  const n = await rows().count()
  await main().getByRole('button', { name: `Replay ${n} dead-lettered` }).click()
  await page.waitForTimeout(250)
  check('I6 one click replays them all, now delivered', (await toast()).includes(`Replayed ${n} · ${n} delivered`), await toast())
  await go('/integrations/deliveries?webhook=wh-harbourline&status=retrying', 'Every delivery, newest first')
  const retrying = await rows().count()
  for (let i = 0; i < retrying; i++) {
    await rows().first().getByRole('button', { name: 'Inspect' }).click()
    await dialog().getByRole('button', { name: 'Try now' }).click()
    await page.waitForTimeout(200)
    await dialog().getByRole('button', { name: 'Close' }).first().click()
    await page.waitForTimeout(150)
  }
  check('I6 retrying ones delivered at the new address', (await rows().count()) === 0)
  await go('/integrations', 'Harbourline CRM')
  check('I6 healthy again', (await card('Harbourline CRM').innerText()).includes('Healthy'))
})

await run('I7 rotate a secret', async () => {
  await card('New CRM trial').getByRole('button', { name: 'Rotate secret' }).click()
  const next = (await dialog().getByLabel('Signing secret').innerText()).trim()
  check('I7 new secret, shown once', next !== secret && /^whsec_/.test(next))
  await dialog().getByRole('button', { name: 'I’ve saved it' }).click()
  check('I7 the old one overlaps for a day', (await card('New CRM trial').innerText()).includes('Old secret also accepted until'))
})

await run('I8 pause', async () => {
  await card('New CRM trial').getByRole('button', { name: 'Pause' }).click()
  await dialog().getByRole('textbox').fill('Trial on hold')
  await dialog().getByRole('button', { name: 'Pause' }).click()
  await page.waitForTimeout(250)
  const c = await card('New CRM trial').innerText()
  check('I8 paused with its reason', c.includes('Paused') && c.includes('“Trial on hold”'))
})

await run('I9 delete', async () => {
  await card('New CRM trial').getByRole('button', { name: 'Delete' }).click()
  await dialog().getByRole('textbox').fill('remove')
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await page.waitForTimeout(150)
  check('I9 confirmation required', (await dtext()).includes('Type DELETE to confirm.'))
  await dialog().getByRole('textbox').fill('DELETE')
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await page.waitForTimeout(250)
  check('I9 gone, history kept', !(await text()).includes('New CRM trial'))
  await go('/integrations/deliveries?type=TEST_EVENT', 'Every delivery, newest first')
  check('I9 its test delivery still in the log', (await text()).includes('Deleted endpoint'))
})

await run('I10 event catalog', async () => {
  await go('/integrations/events', 'How deliveries work')
  const t = await text()
  check('I10 every event documented', ['BOOKING_CREATED', 'BOOKING_NO_SHOW', 'PAYMENT_FAILED', 'BALANCE_DUE_SOON', 'CREW_DECLINED', 'DOCUMENT_SIGNED', 'MAINTENANCE_SCHEDULED'].every((k) => t.includes(k)))
  check('I10 how to verify and retries explained', t.includes('HMAC-SHA256') && t.includes('7 attempts in all'))
  await main().locator('li', { hasText: 'PAYMENT_CAPTURED' }).getByRole('button', { name: 'Example payload' }).click()
  check('I10 a real payload as the example', (await text()).includes('"event": "PAYMENT_CAPTURED"'))
})

await run('I11 roles', async () => {
  await asRole('Ops')
  await go('/integrations')
  check('I11 owner only', (await text()).includes('You don’t have access'))
  await asRole('Owner admin')
})

await run('I12 phone', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/integrations', '/integrations/deliveries', '/integrations/events']) {
    await go(path, 'Integrations')
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    check(`I12 ${path} fits a phone`, o <= 0, o)
  }
  await page.setViewportSize({ width: 1360, height: 900 })
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
