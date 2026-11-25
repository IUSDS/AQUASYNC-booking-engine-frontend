// Customers (Screen 30): the list, one record per email, the 360 page — details, tags, notes,
// consents, privacy requests, export and erasure — and who can do what.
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
const rows = () => main().getByRole('region', { name: 'Customers' }).locator('tbody tr')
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

await page.goto(BASE + '/customers', { waitUntil: 'networkidle' })
await page.getByText('One record per guest').waitFor()

await run('CU1 the list', async () => {
  const t = await text()
  check('CU1 fifteen customers, three leads', /Customers 15 3 leads still to book/.test(t), t.slice(0, 500))
  check('CU1 open privacy request leads the page', t.includes('1 privacy request open') && t.includes('Noah Bennett asked to be erased · Due Oct 4'))
  check('CU1 every row', (await rows().count()) === 15)
  await main().getByRole('link', { name: /^Repeat/ }).or(main().getByRole('button', { name: /^Repeat/ })).first().click()
  await page.waitForTimeout(200)
  check('CU1 repeat guests', (await rows().count()) === 1 && (await rows().first().innerText()).includes('Charlotte Williams'))
  await main().getByRole('button', { name: /^All/ }).click()
  await main().getByRole('searchbox', { name: 'Search' }).fill('0148')
  await page.waitForTimeout(200)
  check('CU1 phone digits find her', (await rows().count()) === 1 && (await rows().first().innerText()).includes('Charlotte'))
  await main().getByRole('searchbox', { name: 'Search' }).fill('')
  await main().getByRole('combobox', { name: 'Marketing' }).selectOption('marketing_in')
  await page.waitForTimeout(200)
  check('CU1 only those opted in', (await rows().count()) === 5, `${await rows().count()} ${page.url()}`)
  await main().getByRole('combobox', { name: 'Marketing' }).selectOption('')
  await main().getByRole('combobox', { name: 'Tag' }).selectOption('Corporate')
  await page.waitForTimeout(200)
  check('CU1 by tag', (await rows().count()) === 1 && (await rows().first().innerText()).includes('David Chen'))
  check('CU1 filters in the url', page.url().includes('tag=Corporate'))
  await main().getByRole('combobox', { name: 'Tag' }).selectOption('')
  await page.screenshot({ path: SHOTS + 'customers.png', fullPage: true })
})

await run('CU2 one record per email', async () => {
  await main().getByRole('button', { name: 'Add customer' }).click()
  await dialog().getByRole('textbox', { name: /^Name/ }).fill('C. Williams')
  await dialog().getByRole('textbox', { name: /^Email/ }).fill('  Charlotte.Williams@EXAMPLE.com ')
  await dialog().getByRole('button', { name: 'Add customer' }).click()
  await page.waitForTimeout(150)
  check('CU2 duplicate email refused, with the way to the first record', (await dtext()).includes('charlotte.williams@example.com is already Charlotte Williams’s') && (await dialog().getByRole('link', { name: 'Open their record' }).count()) === 1)
  await dialog().getByRole('textbox', { name: /^Name/ }).fill('Ruth Vega')
  await dialog().getByRole('textbox', { name: /^Email/ }).fill('ruth.vega@example.com')
  await dialog().getByRole('textbox', { name: /^Phone/ }).fill('+1 941 555 0111')
  await dialog().getByRole('button', { name: 'Add customer' }).click()
  await page.waitForURL(/\/customers\/c-/, { timeout: 5000 })
  await page.getByText('Nothing booked yet').waitFor({ timeout: 5000 })
  const t = await text()
  check('CU2 new customer is a lead with nothing booked', t.includes('Ruth Vega') && t.includes('Lead') && t.includes('Nothing booked yet'), t.slice(0, 500))
})

await run('CU3 details', async () => {
  await go('/customers/c-charlotte', 'Trips & quotes')
  await main().getByRole('button', { name: 'Edit details' }).click()
  check('CU3 says which bookings will follow', (await dtext()).includes('2 upcoming bookings will use the new details'))
  await dialog().getByRole('textbox', { name: /^Phone/ }).fill('12')
  await dialog().getByRole('button', { name: 'Save details' }).click()
  await page.waitForTimeout(150)
  check('CU3 phone checked', (await dtext()).includes('looks too short'))
  await dialog().getByRole('textbox', { name: /^Phone/ }).fill('+1 941 555 0400')
  await dialog().getByRole('button', { name: 'Save details' }).click()
  await page.waitForTimeout(250)
  check('CU3 saved, upcoming bookings updated', (await toast()).includes('Details saved · 2 upcoming bookings updated') && (await text()).includes('+1 941 555 0400'))
  await go('/customers/c-charlotte/history', 'History')
  check('CU3 audited', (await text()).includes('Details changed · phone'))
})

await run('CU4 tags', async () => {
  await go('/customers/c-charlotte', 'Trips & quotes')
  await main().getByRole('button', { name: 'Edit tags' }).click()
  await dialog().getByRole('button', { name: 'Remove Anniversary' }).click()
  await dialog().getByRole('textbox', { name: 'New tag' }).fill('Sunset regular')
  await dialog().getByRole('textbox', { name: 'New tag' }).press('Enter')
  await dialog().getByRole('button', { name: '+ Corporate' }).click()
  await dialog().getByRole('button', { name: 'Save tags' }).click()
  await page.waitForTimeout(250)
  const t = await text()
  check('CU4 tags saved', t.includes('Sunset regular') && t.includes('Corporate') && !t.includes('Anniversary'), t.slice(0, 400))
})

await run('CU5 notes', async () => {
  await go('/customers/c-charlotte/notes', 'Add a note')
  await main().getByRole('button', { name: 'Add note' }).click()
  await page.waitForTimeout(150)
  check('CU5 empty note refused', (await text()).includes('Write the note first.'))
  await main().getByRole('textbox', { name: 'Add a note' }).fill('Ask about the Lido Key photo stop again next year.')
  await main().getByRole('button', { name: 'Add note' }).click()
  await page.waitForTimeout(250)
  check('CU5 note added, newest first, with author', /Ask about the Lido Key photo stop again next year\. Hasnat Siddiqui/.test(await text()))
  await main().locator('li', { hasText: 'Ask about the Lido Key' }).getByRole('button', { name: 'Remove' }).click()
  await page.waitForTimeout(200)
  check('CU5 note removed', !(await text()).includes('Ask about the Lido Key'))
})

await run('CU6 consents', async () => {
  await go('/customers/c-michael/consents', 'Consent history')
  check('CU6 refusal on the phone is on record', (await text()).includes('Said no by phone'))
  await main().locator('section', { hasText: 'Marketing emails' }).first().getByRole('button', { name: 'Record a change' }).click()
  await dialog().getByRole('button', { name: 'Record' }).click()
  await page.waitForTimeout(150)
  check('CU6 a yes needs how they agreed', (await dtext()).includes('Say how they agreed'))
  await dialog().getByRole('textbox', { name: /^How they agreed/ }).fill('Called back and said “yes, send me the autumn offers”')
  await dialog().getByRole('button', { name: 'Record' }).click()
  await page.waitForTimeout(250)
  const t = await text()
  check('CU6 opted in, with the evidence in the history', (await toast()).includes('Marketing emails: opted in') && t.includes('“Called back and said “yes, send me the autumn offers””'), t.slice(0, 900))
})

await run('CU7 privacy', async () => {
  await go('/customers/c-charlotte/privacy', 'Privacy requests')
  await main().getByRole('button', { name: 'Review erasure…' }).click()
  const d = await dtext()
  check('CU7 erasure blocked while trips are ahead, saying why', d.includes('Not yet') && d.includes('AQ-1048 is still confirmed') && d.includes('AQ-1059') && (await dialog().getByRole('button', { name: /^Erase/ }).count()) === 0, d)
  await dialog().getByRole('button', { name: 'Got it' }).click()

  await go('/customers/c-noah/privacy', 'Privacy requests')
  await main().getByRole('button', { name: 'Log a request' }).click()
  await dialog().getByText('Send me my data', { exact: true }).click()
  await dialog().getByRole('button', { name: 'Log request' }).click()
  await page.waitForTimeout(250)
  check('CU7 export request logged with its due date', (await toast()).includes('Request logged · due Oct 11, 2026'))
  const download = page.waitForEvent('download', { timeout: 5000 })
  await main().getByRole('button', { name: 'Export their data' }).click()
  const file = await download
  check('CU7 export downloads a file', /noah-bennett-2026-09-11\.json$/.test(file.suggestedFilename()), file.suggestedFilename())
  check('CU7 export request completed', (await text()).includes('Data sent'))

  await main().getByRole('button', { name: 'Review erasure…' }).click()
  const e = await dtext()
  check('CU7 erasure states every consequence', e.includes('Goes') && e.includes('1 booking and 5 guest places') && e.includes('Stays, until 2033') && e.includes('can’t be undone'), e)
  await dialog().getByRole('textbox', { name: /^Type Noah Bennett/ }).fill('Noah')
  await dialog().getByRole('button', { name: 'Erase Noah Bennett' }).click()
  await page.waitForTimeout(150)
  check('CU7 name must match', (await dtext()).includes('Type Noah Bennett exactly'))
  await dialog().getByRole('textbox', { name: /^Type Noah Bennett/ }).fill('Noah Bennett')
  await dialog().getByRole('button', { name: 'Erase Noah Bennett' }).click()
  await page.waitForTimeout(300)
  const t = await text()
  check('CU7 erased', (await toast()).includes('Noah Bennett erased') && t.includes('Erased customer') && t.includes('Erased Sep 11, 2026'), t.slice(0, 600))
  await go('/bookings/AQ-1044', 'Overview')
  const b = await text()
  check('CU7 booking keeps its money, not his name', b.includes('Erased customer') && !b.includes('Noah Bennett') && b.includes('Cancelled by customer'), b.slice(0, 400))
  await go('/customers', 'One record per guest')
  check('CU7 erased off the list, counted under Erased', !(await text()).includes('Noah Bennett') && (await main().getByRole('button', { name: /^Erased\s*1/ }).count()) === 1)
})

await run('CU8 from bookings', async () => {
  await go('/bookings/AQ-1048', 'Overview')
  await main().getByRole('link', { name: 'Customer record' }).click()
  await page.waitForURL(/\/customers\/c-charlotte$/, { timeout: 5000 })
  check('CU8 booking links to the customer', true)
  await go('/customers/c-grace', 'Trips & quotes')
  await main().getByRole('link', { name: 'New booking for Grace' }).click()
  await page.waitForURL(/\/bookings\/new\?customer=c-grace/, { timeout: 5000 })
  await page.waitForTimeout(300)
  check('CU8 new booking arrives with the customer chosen', (await main().getByRole('combobox', { name: /^Customer/ }).inputValue()) === 'c-grace')
})

await run('CU9 roles', async () => {
  await asRole('Ops')
  await go('/customers/c-ava/privacy', 'Privacy requests')
  const t = await text()
  check('CU9 ops logs requests but can’t erase or export', (await main().getByRole('button', { name: 'Log a request' }).count()) === 1 && t.includes('Only the owner can erase a customer') && (await main().getByRole('button', { name: 'Export their data' }).count()) === 0)
  await asRole('Finance')
  await go('/customers')
  check('CU9 finance can’t open customers', (await text()).includes('You don’t have access'))
  await asRole('Owner admin')
})

await run('CU10 phone', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  await go('/customers', 'One record per guest')
  check('CU10 list fits a phone', (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0)
  await page.screenshot({ path: SHOTS + 'customers-phone.png', fullPage: true })
  await go('/customers/c-charlotte/consents', 'Consent history')
  check('CU10 profile fits a phone', (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0)
  await page.setViewportSize({ width: 1360, height: 900 })
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
