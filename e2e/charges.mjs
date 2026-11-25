// Fees & taxes (Screen 16): date windows on fees and taxes, a tax for one tour type, and tax on
// the crew gratuity — checked through the worked example, which prices next Tuesday booked today.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e -- charges`.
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  — ${detail}`}`)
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
const toast = async () => (await page.locator('[role="status"]').allInnerTexts()).join(' | ')
const dialog = () => page.locator('dialog[open]')
const example = async () => {
  const t = await text()
  return t.slice(t.indexOf('Worked example'))
}
const iso = (d) => d.toISOString().slice(0, 10)

await page.goto(BASE + '/', { waitUntil: 'networkidle' })

// ---------------------------------------------------------------- C1 a fee that starts later
try {
  await go('/pricing/fees', 'Worked example')
  const later = iso(new Date(Date.now() + 120 * 86400000))
  await page.getByRole('button', { name: 'Add fee' }).click()
  await dialog().getByRole('textbox', { name: /^Name/ }).fill('Harbour levy')
  await dialog().getByRole('textbox', { name: /^Amount/ }).fill('7')
  await dialog().getByLabel('From', { exact: true }).fill(later)
  await dialog().getByRole('button', { name: 'Add fee' }).click()
  await page.waitForTimeout(300)
  const row = await main().getByRole('row', { name: /Harbour levy/ }).innerText()
  check('C1 the fee says when it starts', /From /.test(row), row)
  check('C1 not charged before it starts', !(await example()).includes('Harbour levy'))
  await main().getByRole('row', { name: /Harbour levy/ }).getByRole('button', { name: 'Edit' }).click()
  await dialog().getByLabel('From', { exact: true }).fill('')
  await dialog().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(300)
  check('C1 charged once it runs on any date', (await example()).includes('Harbour levy'), (await example()).slice(0, 600))
  // An end before the start is refused.
  await main().getByRole('row', { name: /Harbour levy/ }).getByRole('button', { name: 'Edit' }).click()
  await dialog().getByLabel('From', { exact: true }).fill('2027-03-01')
  await dialog().getByLabel('Until', { exact: true }).fill('2027-02-01')
  await dialog().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(200)
  // The date field's own minimum stops it, or the save refuses it with a sentence.
  const under = await dialog().getByLabel('Until', { exact: true }).evaluate((el) => el.validity.rangeUnderflow)
  check('C1 an end before the start is refused', under || /ends before it starts/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Cancel' }).click()
} catch (e) { check('C1', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- C2 a tax for one tour type
try {
  await go('/pricing/fees', 'Worked example')
  const before = await example()
  const names = [...before.matchAll(/([A-Z][^·]+?) on ([^·]+?) · \d+ guests/gi)].map((m) => m[0])
  check('C2 the example prices two offerings', names.length === 2, before.slice(0, 300))
  const first = await main().locator('p', { hasText: '· 6 guests' }).first().innerText()
  // The label is uppercased by CSS, and innerText reads it that way.
  const experience = first.split(/ on /i)[0].trim()
  await page.getByRole('button', { name: 'Add tax' }).click()
  await dialog().getByRole('textbox', { name: /^Name/ }).fill('Charter levy')
  await dialog().getByLabel(/^Rate · percent/).fill('2')
  await dialog().getByText('One tour type', { exact: true }).click()
  await dialog().getByRole('group', { name: 'Tour types' }).getByText(new RegExp(`^${experience}$`, 'i')).click()
  await dialog().getByRole('button', { name: 'Add tax' }).click()
  await page.waitForTimeout(300)
  check('C2 tax added', (await toast()).length > 0 && (await text()).includes('Charter levy'))
  const panels = await main().locator('div.rounded-2xl', { hasText: 'guests' }).allInnerTexts()
  const exclusive = panels.find((p) => /· 6 guests/i.test(p)) ?? ''
  const shared = panels.find((p) => /· 4 guests/i.test(p)) ?? ''
  check('C2 charged on its tour type', exclusive.includes('Charter levy'), exclusive.slice(0, 400))
  check('C2 not on another', shared && !shared.includes('Charter levy'), shared.slice(0, 400))
} catch (e) { check('C2', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- C3 a tax that has ended
try {
  await main().getByRole('row', { name: /Charter levy/ }).getByRole('button', { name: 'Edit' }).click()
  await dialog().getByLabel('From', { exact: true }).fill('2020-01-01')
  await dialog().getByLabel('Until', { exact: true }).fill('2020-12-31')
  await dialog().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(300)
  check('C3 the row shows the window', /Jan 1, 2020 – Dec 31, 2020/.test(await main().getByRole('row', { name: /Charter levy/ }).innerText()))
  check('C3 an ended tax is no longer charged', !(await example()).includes('Charter levy'))
} catch (e) { check('C3', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- C4 tax on the gratuity
try {
  const name = 'Charter levy'
  await main().getByRole('row', { name: new RegExp(name) }).getByRole('button', { name: 'Edit' }).click()
  const box = dialog().getByLabel('Crew gratuity')
  const was = await box.isChecked()
  await box.setChecked(!was)
  await dialog().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(300)
  await main().getByRole('row', { name: new RegExp(name) }).getByRole('button', { name: 'Edit' }).click()
  check('C4 the gratuity choice is kept', (await dialog().getByLabel('Crew gratuity').isChecked()) === !was)
  await dialog().getByRole('button', { name: 'Cancel' }).click()
  // Applies to nothing at all is refused.
  await main().getByRole('row', { name: new RegExp(name) }).getByRole('button', { name: 'Edit' }).click()
  for (const label of ['The charter', 'Add-ons', 'Taxable fees', 'Crew gratuity']) await dialog().getByLabel(label).setChecked(false)
  await dialog().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(200)
  check('C4 a tax on nothing is refused', /at least one thing/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Cancel' }).click()
  await page.screenshot({ path: SHOTS + 'charges-windows.png', fullPage: true })
} catch (e) { check('C4', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- C5 deleting a fee or a discount
try {
  await go('/pricing/fees', 'Worked example')
  await main().getByRole('button', { name: 'Delete Fuel surcharge' }).click()
  await dialog().getByRole('button', { name: 'Delete fee' }).click()
  await page.waitForTimeout(300)
  const body = await dialog().innerText()
  check('C5 a fee that has priced bookings can’t be deleted', /may have priced \d+ booking/.test(body) && (await dialog().getByRole('button', { name: 'Pause it instead' }).count()) === 1, body.slice(0, 300))
  await dialog().getByRole('button', { name: 'Pause it instead' }).click()
  await page.waitForTimeout(200)
  check('C5 pausing instead opens the pause', (await dialog().innerText()).includes('Pause Fuel surcharge?'))
  await dialog().getByRole('button', { name: 'Keep it' }).click()
  await main().getByRole('button', { name: 'Delete Harbour levy' }).click()
  await dialog().getByRole('button', { name: 'Delete fee' }).click()
  await page.waitForTimeout(300)
  check('C5 a fee nothing was sold under is deleted', (await toast()).includes('Harbour levy deleted') && (await main().getByRole('row', { name: /Harbour levy/ }).count()) === 0, await toast())
  await go('/pricing/discounts', 'Discounts')
  await main().getByRole('button', { name: 'Delete WEEKDAY10' }).click()
  await dialog().getByRole('button', { name: 'Delete discount' }).click()
  await page.waitForTimeout(300)
  check('C5 a discount in use can’t be deleted', /may have priced/.test(await dialog().innerText()) && (await dialog().getByRole('button', { name: 'Pause it instead' }).count()) === 1)
  await dialog().getByRole('button', { name: 'Keep it' }).click()
} catch (e) { check('C5', false, String(e).slice(0, 300)) }

check('no console errors', !errors.length, errors.join(' | ').slice(0, 400))
console.log(`\n${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
