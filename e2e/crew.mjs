// Crew & resources (Screens 24–26): the board, eligibility, certificates, time off, resources, the captain rule.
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
const toast = async () => (await page.locator('[role="status"]').allInnerTexts()).join(' | ')
const card = (ref) => main().locator('article', { hasText: ref })
const run = async (name, fn) => {
  try {
    await fn()
  } catch (e) {
    check(name, false, e)
    if (await dialog().count()) await page.keyboard.press('Escape')
  }
}

await page.goto(BASE + '/crew', { waitUntil: 'networkidle' })

await run('C1 suggest, send, decline', async () => {
  check('C1 AQ-1050 sails today with no captain', (await card('AQ-1050').innerText()).includes('Sails today'))
  await page.getByRole('button', { name: 'Suggest crew' }).click()
  await page.waitForTimeout(250)
  const c = await card('AQ-1050').innerText()
  check('C1 regular captain proposed, not sent', c.includes('Emma Rodriguez') && c.includes('Proposed'), c)
  await page.getByRole('button', { name: /Send 1 offer/ }).click()
  await page.waitForTimeout(250)
  check('C1 offer sent', (await card('AQ-1050').innerText()).includes('Offered'))
  await card('AQ-1050').getByRole('button', { name: 'Record answer' }).click()
  await dialog().getByText('Declined', { exact: true }).click()
  await dialog().getByRole('textbox', { name: /^Why did they decline/ }).fill('Already booked for a delivery')
  await dialog().getByRole('button', { name: 'Record decline' }).click()
  await page.waitForTimeout(250)
  check('C1 decline puts the trip back on the board', (await card('AQ-1050').innerText()).includes('Captain needed'))
})

await run('C2 choose a person, see why not', async () => {
  const people = main().getByRole('region').filter({ hasText: 'People' })
  void people
  await main().locator('li', { hasText: 'Marco Silva' }).getByRole('button', { name: 'Choose' }).click()
  await page.waitForTimeout(150)
  const c = await card('AQ-1050').innerText()
  check('C2 OUPV limit shown on the slot', c.includes('Marco Silva: OUPV licence covers up to 6 passengers — this trip has 10'), c)
  await page.keyboard.press('Escape')
  await main().locator('li', { hasText: 'James Mitchell' }).getByRole('button', { name: 'Choose' }).click()
  await page.waitForTimeout(150)
  check('C2 overlap shown on the slot', (await card('AQ-1050').innerText()).includes('James Mitchell: On AQ-1051 at 5:45 PM'))
  await page.keyboard.press('Escape')
  await main().locator('li', { hasText: 'Daniel Brooks' }).getByRole('button', { name: 'Choose' }).click()
  await page.waitForTimeout(150)
  check('C2 eligible person can take it', (await card('AQ-1050').innerText()).includes('Daniel Brooks can take this'))
  await card('AQ-1050').getByRole('button', { name: 'Propose Daniel' }).click()
  await page.waitForTimeout(250)
  check('C2 proposed', (await card('AQ-1050').innerText()).includes('Daniel Brooks') && (await card('AQ-1050').innerText()).includes('Proposed'))
})

await run('C3 drag and drop', async () => {
  await card('AQ-1051').getByRole('button', { name: 'Release' }).click()
  await dialog().getByRole('textbox', { name: /^Why/ }).fill('James is covering the dock tonight')
  await dialog().getByRole('button', { name: /Release James/ }).click()
  await page.waitForTimeout(250)
  check('C3 release empties the role', (await card('AQ-1051').innerText()).includes('Captain needed'))
  const slot = card('AQ-1051').locator('li', { hasText: 'Captain' }).first()
  // Mid-drag, the role says why it won't take this person; the drop isn't accepted.
  await main().locator('li', { hasText: 'Emma Rodriguez' }).locator('[draggable="true"]').hover()
  await page.mouse.down()
  await slot.hover()
  await slot.hover({ position: { x: 20, y: 10 } })
  await page.waitForTimeout(200)
  const during = await card('AQ-1051').innerText()
  await page.mouse.up()
  await page.waitForTimeout(200)
  check('C3 a refused drop says why while dragging', during.includes('Emma Rodriguez: Not checked out on Serenity'), during)
  check('C3 and nothing is proposed', !(await card('AQ-1051').innerText()).includes('Emma Rodriguez'))
  await main().locator('li', { hasText: 'James Mitchell' }).locator('[draggable="true"]').dragTo(slot)
  await page.waitForTimeout(300)
  const c = await card('AQ-1051').innerText()
  check('C3 dropped person proposed', c.includes('James Mitchell') && c.includes('Proposed'), `${c} | ${await toast()}`)
})

await run('C4 conflicts on people already assigned', async () => {
  const c = await card('AQ-1057').innerText()
  check('C4 OUPV conflict on an accepted captain', c.includes('Conflict: OUPV licence covers up to 6 passengers — this trip has 7'), c)
})

await run('C5 time off over a trip', async () => {
  await go('/crew/people/priya-shah', 'Certificates')
  await page.getByRole('button', { name: 'Record time away' }).click()
  await dialog().getByLabel('First day').fill('2026-09-12')
  await dialog().getByLabel('Last day').fill('2026-09-13')
  await dialog().getByRole('button', { name: 'Record' }).click()
  await page.waitForTimeout(200)
  check('C5 free days recorded without fuss', (await toast()).includes('time away recorded'))
  await go('/crew/people/emma-rodriguez', 'Certificates')
  await page.getByRole('button', { name: 'Record time away' }).click()
  await dialog().getByLabel('First day').fill('2026-09-19')
  await dialog().getByLabel('Last day').fill('2026-09-19')
  await dialog().getByRole('button', { name: 'Record' }).click()
  await page.waitForTimeout(200)
  const d = (await dialog().innerText()).replace(/\s+/g, ' ')
  check('C5 time off over a trip is questioned', d.includes('Emma Rodriguez is on AQ-1054'), d)
  await dialog().getByText('Record it anyway').click()
  await dialog().getByRole('button', { name: 'Record anyway' }).click()
  await page.waitForTimeout(250)
  check('C5 the trip shows the conflict', (await text()).includes('Conflict: Away — Time off'))
})

await run('C6 renew an expired certificate', async () => {
  await go('/crew/certificates', 'Certificate tracker')
  check('C6 expired certificate listed', (await text()).includes('Alex Morgan') && (await text()).includes('Certificate expired'))
  await go('/crew/people/alex-morgan', 'Certificates')
  check('C6 profile says what it blocks', (await text()).includes('Can’t work as a mate today — sTCW Basic Safety expired') || (await text()).includes('Can’t work as a mate today'))
  await main().locator('li', { hasText: 'STCW Basic Safety' }).getByRole('button', { name: 'Renew' }).click()
  await dialog().getByLabel('Expires').fill('2031-09-05')
  await dialog().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(250)
  check('C6 renewed', (await text()).includes('Valid to Sep 5, 2031') && !(await text()).includes('Can’t work as a mate today'))
  await go('/crew/certificates', 'Certificate tracker')
  check('C6 tracker no longer lists it', !(await text()).includes('Alex Morgan'))
})

await run('C7 qualification can’t be dropped under a trip', async () => {
  await go('/crew/people/marco-silva', 'Yachts')
  await main().locator('li', { hasText: 'Azure' }).getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: 'Save qualifications' }).click()
  await page.waitForTimeout(200)
  check('C7 refused while on an Azure trip', (await text()).includes('Marco Silva is on AQ-1057'))
})

await run('C8 resources', async () => {
  await go('/crew/resources', 'Inventory')
  check('C8 contention named', (await text()).includes('Paddleboards: 6 booked, 5 usable'))
  await main().getByRole('row', { name: /^E-foils Water toy/ }).getByRole('button', { name: 'Out of service' }).click()
  await dialog().getByLabel('How many').fill('2')
  await dialog().getByRole('textbox', { name: /^Why/ }).fill('Battery recall')
  await dialog().getByRole('button', { name: 'Record' }).click()
  await page.waitForTimeout(250)
  check('C8 units out of service', (await main().getByRole('row', { name: /^E-foils Water toy/ }).innerText()).includes('2 out today'))
  await go('/bookings/new', 'Lead guest')
  await page.getByRole('combobox', { name: /^Yacht/ }).selectOption({ label: 'Wanderlust · Bali 4.2' })
  await page.getByRole('combobox', { name: /^Experience/ }).selectOption({ label: 'Private half-day charter' })
  await page.getByLabel('Date').fill('2026-09-11')
  await page.getByLabel('Departure time').fill('10:30')
  await page.getByLabel('Adults').fill('4')
  await page.getByLabel('Paddleboard package quantity').fill('3')
  await page.waitForTimeout(300)
  const t = await text()
  check('C8 add-on shows stock', t.includes('0 boards free then') || /\d boards? free then/.test(t), t.slice(t.indexOf('Paddleboard package'), t.indexOf('Paddleboard package') + 200))
  check('C8 short resource blocks the booking', t.includes('free then') && /needed\./.test(t) && (await page.getByRole('button', { name: 'Confirm booking' }).isDisabled()), t.slice(t.indexOf('Not available'), t.indexOf('Not available') + 200))
})

await run('C9 captain at confirmation', async () => {
  await go('/bookings/new', 'Lead guest')
  await page.getByRole('combobox', { name: /^Yacht/ }).selectOption({ label: 'Sea Breeze · Pardo 54' })
  await page.getByRole('combobox', { name: /^Experience/ }).selectOption({ label: 'Private half-day charter' })
  await page.getByLabel('Date').fill('2026-09-22')
  await page.getByLabel('Departure time').fill('09:00')
  await page.getByLabel('Adults').fill('4')
  await page.getByRole('combobox', { name: /^Customer/ }).selectOption({ label: 'Grace Lee · grace.lee@example.com' })
  await page.getByRole('textbox', { name: /^Emergency contact/ }).fill('Sam Lee +1 941 555 0123')
  await page.waitForTimeout(250)
  const captain = page.getByRole('combobox', { name: /^Captain/ })
  check('C9 regular captain chosen by default', (await captain.inputValue()) === 'emma-rodriguez', await captain.inputValue())
  await captain.selectOption('')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await page.waitForTimeout(250)
  check('C9 refused without a reason', /\/bookings\/new$/.test(page.url()) && (await page.getByRole('textbox', { name: /^Why is it confirmed without a captain/ }).count()) === 1)
  await page.getByRole('textbox', { name: /^Why is it confirmed without a captain/ }).fill('Daniel confirms his week on Monday')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await page.waitForURL(/\/bookings\/AQ-\d+/)
  const ref = page.url().match(/AQ-\d+/)[0]
  await go(`/bookings/${ref}/crew`, 'Crew')
  check('C9 override recorded on the booking', (await text()).includes('Confirmed without a captain') && (await text()).includes('Daniel confirms his week on Monday'))
  await go('/crew?range=fortnight', 'People')
  check('C9 it waits on the board with the reason', (await card(ref).innerText()).includes('Confirmed without a captain'))
})

await run('C11 captain papers, files, time away and delete', async () => {
  await go('/crew/people/new', 'Add a crew member')
  await main().getByRole('textbox', { name: /^Name/ }).fill('Rowan Test')
  await main().getByRole('textbox', { name: /^Email/ }).fill('rowan.test@example.com')
  await main().getByRole('button', { name: 'Add to roster' }).click()
  await page.waitForURL(/\/crew\/people\/(?!new)/)
  await page.waitForTimeout(300)
  const panel = () => main().locator('section, div').filter({ has: page.getByRole('heading', { name: 'Certificates' }) }).first()

  // An MMC needs its expiry; a CV never has one, and goes up with its file.
  await main().getByRole('button', { name: 'Add certificate' }).click()
  await dialog().getByRole('combobox', { name: 'Certificate' }).selectOption({ label: 'Merchant Mariner Credential (MMC)' })
  await dialog().getByLabel('Expires').fill('')
  await dialog().getByRole('button', { name: 'Add certificate' }).click()
  await page.waitForTimeout(200)
  check('C11 an MMC needs its expiry', await dialog().getByLabel('Expires').evaluate((el) => el.validity.valueMissing) && (await dialog().getByLabel('Number').evaluate((el) => !el.required)))
  await dialog().getByLabel('Expires').fill('2030-01-01')
  await dialog().getByRole('button', { name: 'Add certificate' }).click()
  await page.waitForTimeout(300)
  check('C11 MMC added without a number', (await text()).includes('Merchant Mariner Credential (MMC)') && (await toast()).includes('added'), await toast())

  await main().getByRole('button', { name: 'Add certificate' }).click()
  await dialog().getByRole('combobox', { name: 'Certificate' }).selectOption({ label: 'CV' })
  check('C11 a CV asks for no expiry', (await dialog().getByLabel('Expires').count()) === 0 && (await dialog().innerText()).includes('It never expires'))
  await dialog().getByLabel(/^File/).setInputFiles({ name: 'rowan-cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') })
  await dialog().getByRole('button', { name: 'Add certificate' }).click()
  await page.waitForTimeout(300)
  check('C11 CV added with its file', (await text()).includes('rowan-cv.pdf') && (await toast()).includes('with its file'), (await toast()) + ' / ' + (await text()).slice(0, 300))
  await main().getByRole('button', { name: 'Remove the CV file' }).click()
  await page.waitForTimeout(300)
  check('C11 removing the file keeps the CV', !(await text()).includes('rowan-cv.pdf') && (await main().getByRole('button', { name: 'Attach a file to the CV' }).count()) === 1, await toast())
  const chooser = page.waitForEvent('filechooser')
  await main().getByRole('button', { name: 'Attach a file to the CV' }).click()
  await (await chooser).setFiles({ name: 'rowan-cv-2.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) })
  await page.waitForTimeout(300)
  check('C11 a file attached later', (await text()).includes('rowan-cv-2.png'), await toast())

  // Something else, typed in, that never lapses.
  await main().getByRole('button', { name: 'Add certificate' }).click()
  await dialog().getByRole('combobox', { name: 'Certificate' }).selectOption({ label: 'Something else…' })
  await dialog().getByLabel('What is it?').fill('Boating safety card')
  await dialog().getByLabel('Expires').fill('')
  await dialog().getByRole('button', { name: 'Add certificate' }).click()
  await page.waitForTimeout(300)
  check('C11 a kind typed in, never lapsing', (await text()).includes('Boating safety card') && (await text()).includes('Doesn’t expire'), await toast())

  // Time away, then changed.
  await main().getByRole('button', { name: 'Record time away' }).click()
  await dialog().getByLabel('First day').fill('2026-12-01')
  await dialog().getByLabel('Last day').fill('2026-12-02')
  await dialog().getByRole('button', { name: 'Record' }).click()
  await page.waitForTimeout(300)
  await main().getByRole('button', { name: /^Change Time off/ }).click()
  await dialog().getByLabel('Last day').fill('2026-12-05')
  await dialog().getByRole('combobox', { name: 'Why' }).selectOption({ label: 'Training' })
  await dialog().getByRole('button', { name: 'Save changes' }).click()
  await page.waitForTimeout(300)
  check('C11 time away changed', (await toast()).includes('time away changed') && /Training/.test(await text()) && /Dec 5/.test(await text()), (await toast()) + ' / ' + (await text()).match(/Time away.{0,160}/)?.[0])

  // Never on a trip: deleted, with everything on file.
  await main().getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog().getByRole('button', { name: 'Delete crew member' }).click()
  await page.waitForURL(/\/crew\/roster/)
  await page.waitForTimeout(300)
  check('C11 someone never rostered is deleted', (await toast()).includes('Rowan Test deleted') && !(await text()).includes('Rowan Test'), await toast())
  void panel

  // Someone who has crewed a trip offers no delete — they're taken off the roster instead.
  const STORE = `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/store.js')) ?? '/src/api/store.js')`
  const crewed = await page.evaluate(async (expr) => {
    const m = await import(eval(expr))
    const s = m.getState()
    return s.crew.find((c) => s.bookings.some((b) => b.assignments.some((a) => a.crewId === c.id)))?.id
  }, STORE)
  await go(`/crew/people/${crewed}`)
  await page.waitForTimeout(300)
  check('C11 someone who crewed offers no delete', (await main().getByRole('button', { name: 'Delete', exact: true }).count()) === 0 && (await main().getByRole('button', { name: /off the roster/ }).count()) === 1)
})

await run('C10 roles', async () => {
  const STORE = `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/store.js')) ?? '/src/api/store.js')`
  await page.evaluate(async (expr) => { const m = await import(eval(expr)); m.commit((s) => ({ ...s, session: { ...s.session, role: 'Finance' } })) }, STORE)
  await go('/crew')
  await page.waitForTimeout(300)
  check('C10 finance can’t open crew', (await text()).includes('You don’t have access'))
  await page.evaluate(async (expr) => { const m = await import(eval(expr)); m.commit((s) => ({ ...s, session: { ...s.session, role: 'Ops' } })) }, STORE)
  await go('/crew/resources', 'Inventory')
  check('C10 ops records repairs but not inventory', (await main().getByRole('button', { name: 'Out of service' }).count()) > 0 && (await main().getByRole('button', { name: 'Add resource' }).count()) === 0)
  await page.screenshot({ path: SHOTS + 'crew-ops-resources.png', fullPage: true })
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
