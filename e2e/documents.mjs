// Documents (Screen 31): versioned templates on the letterhead, drafts and publishing, which tour types
// require which documents, the signature queue, immutable signed copies, and signing on the dock tablet.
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

await page.goto(BASE + '/documents', { waitUntil: 'networkidle' })
await page.getByText('Versioned templates on your letterhead').waitFor()

await run('DO1 overview', async () => {
  const t = await text()
  check('DO1 three templates, one draft', /Templates 3 1 with an unpublished draft/.test(t), t.slice(0, 400))
  check('DO1 says to have counsel review', t.includes('Have your own counsel review each document'))
  check('DO1 each with its version in force', t.includes('v2.1 · since Jun 10, 2026') && t.includes('v1.4 · since Jun 10, 2026') && t.includes('v1.0 · since Mar 2, 2026'))
  await page.screenshot({ path: SHOTS + 'documents.png', fullPage: true })
})

await run('DO2 a new version of the agreement', async () => {
  await go('/documents/templates/agreement', 'Fingerprint')
  check('DO2 published version can’t be edited', (await text()).includes('A published version can’t be edited') && (await main().getByRole('button', { name: 'Save draft' }).count()) === 0)
  await main().getByRole('button', { name: 'v2.0 · Superseded' }).click()
  await page.waitForTimeout(200)
  let t = await text()
  check('DO2 superseded version still readable, without later clauses', t.includes('which v2.1 replaced') && !t.includes('6. Damage'), t.slice(0, 900))
  await main().getByRole('button', { name: 'Start a new version' }).click()
  await page.waitForTimeout(300)
  check('DO2 draft started', (await toast()).includes('Draft started') && (await main().getByRole('button', { name: 'Save draft' }).count()) === 1)
  const body = main().getByRole('textbox', { name: 'Section 4 text' })
  await body.fill('If the captain or a marine advisory makes the trip unsafe, we offer to move it or refund it under {{weather_terms}}.')
  t = await text()
  check('DO2 unknown placeholder caught before publishing', t.includes('{{weather_terms}} in “Weather” isn’t something the platform can fill in'))
  await body.fill('If the captain or a marine advisory makes the trip unsafe, we offer to move it or refund it under the weather terms on booking {{booking}}.')
  await main().getByRole('textbox', { name: 'What changed' }).fill('Weather clause names the booking')
  check('DO2 preview fills the placeholders from a real booking', (await text()).includes('weather terms on booking AQ-'))
  await main().getByRole('button', { name: 'Save draft' }).click()
  await page.waitForTimeout(300)
  check('DO2 draft saved', (await toast()).includes('Draft saved'))
  await main().getByRole('button', { name: 'Publish the draft' }).click()
  const d = await dtext()
  const moves = Number(d.match(/(\d+) upcoming bookings? still waiting to sign/)?.[1] ?? 0)
  check('DO2 publishing says what it will touch', moves > 0 && /already signed keeps? v2\.1/.test(d), d)
  await dialog().getByRole('button', { name: 'Publish v2.2' }).click()
  await page.waitForTimeout(300)
  check('DO2 published', (await toast()).includes(`Charter agreement v2.2 published · ${moves} upcoming booking`), await toast())
  await go('/bookings/AQ-1054/documents', 'Documents')
  check('DO2 unsigned booking moved to the new text', (await text()).includes('v2.2 · one per booking'))
  await go('/documents/signed/AQ-1048/agreement', 'Booking · version · fingerprint')
  check('DO2 signed copy keeps the version it was signed on', (await text()).includes('AQ-1048 · v2.1'))
})

await run('DO3 publish the briefing draft', async () => {
  await go('/documents/templates/briefing', 'Draft')
  check('DO3 preview reads like the real trip', (await text()).includes('Arrive 20 minutes early at Marina Jack'))
  await main().getByRole('button', { name: 'Show placeholders' }).click()
  check('DO3 placeholders on request', (await text()).includes('{{marina}}'))
  await main().getByRole('button', { name: 'Publish the draft' }).click()
  await dialog().getByText('Substantial · v2.0', { exact: true }).click()
  await dialog().getByRole('button', { name: 'Publish v2.0' }).click()
  await page.waitForTimeout(300)
  check('DO3 major version', (await toast()).includes('Safety briefing v2.0 published'))
  check('DO3 old version kept as superseded', (await main().getByRole('button', { name: 'v1.0 · Superseded' }).count()) === 1)
})

await run('DO4 requirements', async () => {
  await go('/documents/requirements', 'Which tour types')
  const box = main().getByRole('checkbox', { name: 'Safety briefing for Inshore fishing' })
  check('DO4 required to start with', await box.isChecked())
  await box.uncheck()
  await page.waitForTimeout(200)
  check('DO4 changed for new bookings', /Safety briefing no longer required for Inshore fishing.* · new bookings/.test(await toast()), await toast())
  check('DO4 shown', !(await box.isChecked()))
})

await run('DO5 waiting to be signed', async () => {
  await go('/documents/signatures', 'Waiting to be signed')
  const today = main().locator('tr', { hasText: 'AQ-1050' })
  check('DO5 today’s party signs at check-in', (await today.getByRole('link', { name: 'Sign at check-in' }).count()) === 1)
  await main().locator('tr', { hasText: 'AQ-1054' }).getByRole('button', { name: 'Resend' }).click()
  await page.waitForTimeout(200)
  check('DO5 resend', (await toast()).includes('Documents re-sent to hannah.kim@example.com'))
})

await run('DO6 signed copies', async () => {
  await go('/documents/signed', 'Signed copies')
  await main().getByRole('searchbox', { name: 'Find' }).fill('AQ-1041')
  await page.waitForTimeout(200)
  const rows = main().getByRole('region', { name: 'Signed copies' }).locator('tbody tr')
  check('DO6 the agreement and every waiver', (await rows.count()) === 7, await rows.count())
  await rows.filter({ hasText: 'Charter agreement' }).getByRole('link', { name: 'View copy' }).click()
  await page.waitForURL(/\/documents\/signed\/AQ-1041\/agreement$/, { timeout: 5000 })
  await page.getByText('Booking · version · fingerprint').first().waitFor()
  const t = await text()
  check('DO6 exactly as signed, with its fingerprint', t.includes('Signed by Emily Parker') && /AQ-1041 · v2\.1 · [0-9a-f]{8}/.test(t) && t.includes('Kokomo Yachts LLC'), t.slice(0, 600))
  await page.screenshot({ path: SHOTS + 'documents-signed-copy.png', fullPage: true })
})

await run('DO7 signing on the dock tablet', async () => {
  await go('/day-sheet/check-in/AQ-1050', 'Who’s here')
  await main().locator('li', { hasText: 'Waiver · Guest 8' }).getByRole('button', { name: 'Sign on tablet' }).click()
  const d = await dtext()
  check('DO7 the real waiver, the version this booking uses', d.includes('Guest waiver and release v1.4') && d.includes('take part in Sunset cruise on Wanderlust'), d.slice(0, 500))
  await dialog().getByRole('checkbox').check()
  await dialog().getByRole('textbox', { name: /^Full name/ }).fill('Hana Ito')
  await dialog().getByRole('button', { name: 'Sign', exact: true }).click()
  await page.waitForTimeout(250)
  await go('/documents/signed?q=Hana', 'Signed copies')
  const row = main().getByRole('region', { name: 'Signed copies' }).locator('tbody tr').first()
  check('DO7 on the register, signed on the tablet', (await row.innerText()).includes('Hana Ito') && (await row.innerText()).includes('On the dock tablet'))
  await row.getByRole('link', { name: 'View copy' }).click()
  await page.getByText('Booking · version · fingerprint').first().waitFor()
  check('DO7 her copy names her', (await text()).includes('I, Hana Ito, understand'))
})

await run('DO8 booking documents tab', async () => {
  await go('/bookings/AQ-1048/documents', 'Documents')
  const t = await text()
  check('DO8 versions on the booking', t.includes('v2.1 · one per booking') && t.includes('v1.4 · one per guest') && t.includes('Safety briefing'))
  await main().getByRole('link', { name: 'View signed copy' }).click()
  await page.waitForURL(/\/documents\/signed\/AQ-1048\/agreement$/, { timeout: 5000 })
  check('DO8 one step to the signed copy', true)
})

await run('DO9 roles', async () => {
  await asRole('Ops')
  await go('/documents/templates/briefing', 'Fingerprint')
  check('DO9 ops read documents but don’t write them', (await main().getByRole('button', { name: /Start a new version|Publish the draft|Save draft/ }).count()) === 0 && (await text()).includes('Only the owner changes documents'))
  await go('/documents/requirements', 'Which tour types')
  check('DO9 ops set requirements', !(await main().getByRole('checkbox', { name: 'Guest waiver for Sunset cruise' }).isDisabled()))
  await asRole('Finance')
  await go('/documents')
  check('DO9 finance can’t open documents', (await text()).includes('You don’t have access'))
  await asRole('Owner admin')
})

await run('DO10 phone', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/documents', '/documents/templates/waiver', '/documents/signed/AQ-1048/agreement']) {
    await go(path)
    await page.waitForTimeout(400)
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    check(`DO10 ${path} fits a phone`, o <= 0, o)
  }
  await page.setViewportSize({ width: 1360, height: 900 })
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
