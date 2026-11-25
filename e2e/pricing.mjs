// Pricing (Screens 14–17): rate cards, seasons, fees, discounts, credits, policies.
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

await page.goto(BASE + '/', { waitUntil: 'networkidle' })

// ---------------------------------------------------------------- F1 draft rule
try {
  await go('/pricing', 'Tour-type cards')
  await main().getByRole('row', { name: /Half-day rates 2027/ }).getByRole('link', { name: 'Open draft' }).click()
  await page.getByText('A draft — nothing sells at it').waitFor()
  check('F1 draft opens with draft notice', true)
  await page.getByRole('button', { name: 'Add rule' }).click()
  await dialog().getByText('Only on certain days').click()
  await dialog().getByRole('button', { name: 'Saturday' }).click()
  await dialog().getByRole('button', { name: 'Sunday' }).click()
  await dialog().getByRole('button', { name: 'Friday' }).click()
  await dialog().getByLabel('By · percent').fill('5')
  await dialog().getByLabel('Name on the price breakdown').fill('Friday rate')
  const sentence = await dialog().locator('aside').innerText()
  check('F1 builder reads back the rule', /Fridays → \+5% on the base rate/.test(sentence.replace(/\s+/g, ' ')), sentence.slice(0, 200))
  await dialog().getByRole('button', { name: 'Add rule' }).click()
  await page.waitForTimeout(200)
  check('F1 rule listed, unsaved', (await text()).includes('Friday rate') && (await text()).includes('Unsaved changes'))
  check('F1 publish disabled while dirty', await page.getByRole('button', { name: 'Publish v1' }).isDisabled())
  // Duplicate selectors refused
  await page.getByRole('button', { name: 'Add rule' }).click()
  await dialog().getByText('Only on certain days').click()
  await dialog().getByRole('button', { name: 'Saturday' }).click()
  await dialog().getByRole('button', { name: 'Sunday' }).click()
  await dialog().getByRole('button', { name: 'Friday' }).click()
  const dup = await dialog().locator('aside').innerText()
  check('F1 duplicate selectors flagged live', /already covers exactly these departures/.test(dup), dup.slice(-200))
  await dialog().getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.waitForTimeout(300)
  check('F1 draft saved', (await toast()).includes('Draft saved') && !(await text()).includes('Unsaved changes'))
  // Preview a Friday in the draft's dates
  const preview = main().locator('section', { hasText: 'What would this cost?' }).last()
  await page.getByLabel('Departure date').fill('2027-05-07')
  await page.waitForTimeout(250)
  const why = await text()
  check('F1 preview prices from the draft — Friday rate wins', why.includes('Half-day rates 2027 v1 · Friday rate') && why.includes('+5% on the charter rate'), why.slice(why.indexOf('Where the rate'), why.indexOf('Where the rate') + 300))
  void preview
} catch (e) { check('F1', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F2 publish
try {
  await page.getByRole('button', { name: 'Publish v1' }).click()
  const body = await dialog().innerText()
  check('F2 publish dialog states what it does', body.includes('Comes into force for its dates') && body.includes('Prices 4 selling offerings'), body.slice(0, 400))
  await dialog().getByRole('button', { name: 'Publish v1' }).click()
  await page.waitForTimeout(300)
  const t = await text()
  check('F2 card published, starts later', t.includes('Published cards aren’t edited') && t.includes('Starts later'), t.slice(0, 300))
} catch (e) { check('F2', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F3 list preview for 2027
try {
  await go('/pricing', 'What would this cost?')
  await page.getByRole('combobox', { name: 'Offering' }).selectOption({ label: 'Private half-day charter on Sea Breeze' })
  await page.getByLabel('Departure date').fill('2027-05-07')
  await page.waitForTimeout(250)
  const t = await text()
  check('F3 2027 card prices a 2027 Friday', t.includes('Half-day rates 2027 v1 · Friday rate'), t.slice(t.indexOf('Where the rate'), t.indexOf('Where the rate') + 200))
  check('F3 stat strip — no drafts left', /Drafts 0/.test(t), t.slice(t.indexOf('Drafts'), t.indexOf('Drafts') + 60))
} catch (e) { check('F3', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F4 next version of a published card
let beforeAQ1054 = ''
try {
  await go('/bookings/AQ-1054/payments', 'Payment schedule')
  beforeAQ1054 = (await text()).match(/Total \$[\d,]+\.\d\d/)?.[0] ?? ''
  await go('/pricing/rate-cards/half-day-2026-v2', 'Published cards aren’t edited')
  await page.getByRole('button', { name: 'Draft v3' }).click()
  await page.getByText('A draft — nothing sells at it').waitFor()
  check('F4 v3 drafted from v2', (await text()).includes('Half-day rates 2026') && (await text()).includes('v3 · Draft'))
  await main().locator('li', { hasText: 'Weekend rate' }).filter({ hasText: 'Weekends' }).first().getByRole('button', { name: 'Edit' }).click()
  await dialog().getByLabel('By · percent').fill('15')
  await dialog().getByRole('button', { name: 'Update rule' }).click()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.waitForTimeout(250)
  await page.getByRole('button', { name: 'Publish v3' }).click()
  const body = await dialog().innerText()
  check('F4 publish says it replaces v2 and bookings keep prices', body.includes('Replaces v2') && /keep the price/.test(body), body.slice(0, 500))
  await dialog().getByRole('button', { name: 'Publish v3' }).click()
  await page.waitForTimeout(300)
  check('F4 v2 superseded', (await text()).includes('v2 · Superseded'))
  await go('/bookings/AQ-1054/payments', 'Payment schedule')
  const after = (await text()).match(/Total \$[\d,]+\.\d\d/)?.[0] ?? ''
  check('F4 existing booking keeps its price', beforeAQ1054 && beforeAQ1054 === after, `${beforeAQ1054} vs ${after}`)
} catch (e) { check('F4', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F5 overlap refused
try {
  await go('/pricing', 'Tour-type cards')
  await page.getByRole('button', { name: 'New rate card' }).click()
  await dialog().getByLabel('What it prices').selectOption({ label: 'Private half-day charter' })
  await dialog().getByLabel('First departure it prices').fill('2026-10-01')
  await dialog().getByLabel('Last departure').fill('2026-12-31')
  await dialog().getByLabel('Name').fill('Half-day autumn special')
  await dialog().getByText('No rules', { exact: true }).click()
  await dialog().getByRole('button', { name: 'Create draft' }).click()
  await page.getByText('A draft — nothing sells at it').waitFor()
  await page.getByRole('button', { name: 'Publish v1' }).click()
  const body = await dialog().innerText()
  check('F5 overlapping card can’t publish, says why', body.includes('Half-day rates 2026 v3 already prices') && (await dialog().getByRole('button', { name: 'Publish v1' }).isDisabled()), body.slice(0, 400))
  await dialog().getByRole('button', { name: 'Not yet' }).click()
  await page.getByRole('button', { name: 'Discard draft' }).click()
  await dialog().getByRole('button', { name: 'Discard draft' }).click()
  await page.waitForTimeout(300)
  check('F5 draft discarded', (await toast()).includes('Draft discarded'))
} catch (e) { check('F5', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F6 seasons
try {
  await go('/pricing/seasons', 'The year')
  await page.getByRole('button', { name: 'Add season' }).click()
  await dialog().getByLabel('Name').fill('Spring break')
  await dialog().getByText('Base season', { exact: true }).click()
  await dialog().getByLabel('From', { exact: true }).fill('2027-03-10')
  await dialog().getByLabel('To', { exact: true }).fill('2027-03-20')
  await page.waitForTimeout(150)
  const body = await dialog().innerText()
  check('F6 base overlap refused in words', body.includes('High season already covers Mar 10 – Mar 20, 2027') && (await dialog().getByRole('button', { name: 'Add season' }).isDisabled()), body.slice(-300))
  await dialog().getByText('Special period', { exact: true }).click()
  await dialog().getByRole('button', { name: 'Add season' }).click()
  await page.waitForTimeout(300)
  check('F6 special period added', (await text()).includes('Spring break') && (await toast()).includes('Spring break added'))
  await main().getByRole('row', { name: /High season/ }).getByRole('button', { name: 'Delete' }).click()
  check('F6 season in use can’t be deleted', (await dialog().innerText()).includes('It’s in use') && (await dialog().getByRole('button', { name: 'Delete season' }).isDisabled()))
  check('F6 archiving is offered instead', (await dialog().getByRole('button', { name: 'Archive it instead' }).count()) === 1)
  await dialog().getByRole('button', { name: 'Keep it' }).click()
  await main().getByRole('row', { name: /Spring break/ }).getByRole('button', { name: 'Delete' }).click()
  await dialog().getByRole('button', { name: 'Delete season' }).click()
  await page.waitForTimeout(300)
  check('F6 a season nothing prices by is deleted', (await toast()).includes('Spring break deleted') && !(await text()).includes('Spring break'), await toast())
} catch (e) { check('F6', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F7 fees
try {
  await go('/pricing/fees', 'Worked example')
  await page.getByRole('button', { name: 'Add fee' }).click()
  await dialog().getByRole('textbox', { name: /^Name/ }).fill('Dockage')
  await dialog().getByRole('textbox', { name: /^Amount/ }).fill('3')
  await dialog().getByLabel('Charged').selectOption('person')
  await dialog().getByRole('button', { name: 'Add fee' }).click()
  await page.waitForTimeout(300)
  const t = await text()
  check('F7 fee added and in the worked example', t.includes('Dockage') && /Dockage 6 × \$3/.test(t), t.slice(t.indexOf('Worked example'), t.indexOf('Worked example') + 500))
  await main().getByRole('row', { name: /Dockage/ }).getByRole('button', { name: 'Pause' }).click()
  await dialog().getByLabel('Why is it paused?').fill('Marina waived it this season')
  await dialog().getByRole('button', { name: 'Pause' }).click()
  await page.waitForTimeout(300)
  const t2 = await text()
  check('F7 paused fee leaves the example', !/Dockage 6 × \$3/.test(t2) && (await main().getByRole('row', { name: /Dockage/ }).innerText()).includes('Paused'))
} catch (e) { check('F7', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F8 discounts in preview
try {
  await go('/pricing/discounts', 'Credit notes')
  await page.getByRole('button', { name: 'Create discount' }).click()
  await dialog().getByRole('textbox', { name: /^Code/ }).fill('SUMMER15')
  await dialog().getByRole('textbox', { name: /^Name/ }).fill('Summer saver')
  await dialog().getByLabel('Percent off').fill('15')
  await dialog().getByRole('button', { name: 'Create discount' }).click()
  await page.waitForTimeout(300)
  check('F8 discount created', (await text()).includes('SUMMER15'))
  await go('/pricing', 'What would this cost?')
  await page.getByRole('combobox', { name: 'Offering' }).selectOption({ label: 'Private half-day charter on Sea Breeze' })
  await page.getByLabel('Departure date').fill('2026-12-15')
  await page.getByLabel('Booked on').fill('2026-09-11')
  await page.getByLabel('Discount code').fill('WEEKDAY10')
  await page.waitForTimeout(300)
  const t = await text()
  check('F8 non-combining code vs automatic: one applies, other named', /also qualifies, but doesn’t combine/.test(t), t.slice(t.indexOf('Discounts'), t.indexOf('Discounts') + 300))
  await page.getByLabel('Discount code').fill('NOPE')
  await page.waitForTimeout(200)
  check('F8 unknown code explained', (await text()).includes('NOPE isn’t a discount code we know'))
} catch (e) { check('F8', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F9 credits
try {
  await go('/pricing/discounts', 'Credit notes')
  await page.getByRole('button', { name: 'Issue credit' }).click()
  await dialog().getByText('Gift certificate', { exact: true }).click()
  await dialog().getByRole('textbox', { name: /^Amount/ }).fill('250')
  await dialog().getByLabel('Reason').fill('Charity auction prize')
  await dialog().getByRole('button', { name: 'Issue gift certificate' }).click()
  await page.waitForTimeout(300)
  const tst = await toast()
  const code = tst.match(/GC-\d+/)?.[0]
  check('F9 gift certificate issued with a code', Boolean(code), tst)
  await main().getByRole('row', { name: new RegExp(code) }).getByRole('button', { name: 'Inspect' }).click()
  await dialog().getByRole('button', { name: 'Void balance' }).click()
  await dialog().getByLabel('Reason').fill('Issued in error')
  await dialog().getByRole('button', { name: /Void \$250/ }).click()
  await page.waitForTimeout(300)
  check('F9 voided', (await main().getByRole('row', { name: new RegExp(code) }).innerText()).includes('Void'))
} catch (e) { check('F9', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F10 policy version
try {
  await go('/pricing/policies/cancellation/standard', 'What the customer reads')
  await page.getByLabel('Step 2 notice').fill('10')
  await page.waitForTimeout(150)
  const preview = await text()
  check('F10 live preview follows the ladder', preview.includes('50% refund between 30 days and 10 days before departure'))
  check('F10 publish needs a note', await page.getByRole('button', { name: 'Publish v2.2' }).isEnabled())
  await page.getByRole('button', { name: 'Publish v2.2' }).click()
  await page.waitForTimeout(200)
  check('F10 refused without a note', (await text()).includes('Say what changed'))
  await page.getByLabel('What changed, and why').fill('Half refund now runs to 10 days.')
  await page.getByRole('button', { name: 'Publish v2.2' }).click()
  await page.waitForTimeout(300)
  const t = await text()
  check('F10 published v2.2, history keeps v2.1', t.includes('Version 2.2') && t.includes('Replaced because: Half refund now runs to 10 days.'))
  await go('/bookings/AQ-1054', 'Terms')
  check('F10 booking keeps v2.1 terms', (await text()).includes('Standard charter v2.1') && (await text()).includes('No refund within 7 days'))
  // A ladder that gives more back later warns
  await go('/pricing/policies/cancellation/flexible', 'What the customer reads')
  await page.getByLabel('Step 2 refund percent').fill('100')
  await page.getByLabel('Step 1 refund percent').fill('50')
  await page.waitForTimeout(150)
  check('F10 backwards ladder warned', (await text()).includes('Customers would do better cancelling late'))
} catch (e) { check('F10', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F11 phone booking with credit + discount
let newRef = ''
try {
  await go('/bookings/new', 'Lead guest')
  await page.getByRole('combobox', { name: /^Yacht/ }).selectOption({ label: 'Sea Breeze · Pardo 54' })
  await page.waitForTimeout(150)
  await page.getByLabel('Experience').selectOption({ label: 'Private half-day charter' }).catch(() => {})
  await page.getByRole('combobox', { name: /^Experience/ }).selectOption({ label: 'Private half-day charter' })
  await page.getByLabel('Date').fill('2026-09-22')
  await page.getByLabel('Departure time').fill('09:00')
  await page.getByLabel('Adults').fill('4')
  const customer = page.locator('select').filter({ has: page.locator('option', { hasText: 'Hannah Kim' }) })
  await customer.selectOption({ label: await customer.locator('option', { hasText: 'Hannah Kim' }).innerText() })
  await page.waitForTimeout(250)
  check('F11 customer’s credit offered', (await text()).includes('Hannah Kim has credit'))
  await page.getByRole('button', { name: 'Use CR-GW-2041' }).click()
  await page.getByLabel('Discount code').fill('WEEKDAY10')
  await page.getByRole('textbox', { name: /^Emergency contact/ }).fill('Min Kim +1 941 555 0199')
  await page.waitForTimeout(250)
  const t = await text()
  check('F11 summary has discount and credit lines', t.includes('WEEKDAY10 · Weekday saver') && t.includes('Credit note CR-GW-2041'), t.slice(t.indexOf('Summary'), t.indexOf('Summary') + 900))
  if (await page.getByRole('button', { name: 'Confirm booking' }).isDisabled()) console.log('   blocked:', (await text()).match(/(This slot|Choose|isn’t|can’t|no )[^.]*\./g)?.slice(0, 4))
  await page.getByRole('button', { name: 'Confirm booking' }).click({ timeout: 5000 })
  await page.waitForURL(/\/bookings\/AQ-\d+/)
  newRef = page.url().match(/AQ-\d+/)[0]
  await go(`/bookings/${newRef}/payments`, 'Payment schedule')
  check('F11 booking keeps the credit line', (await text()).includes('Credit note CR-GW-2041'))
  await go('/pricing/discounts', 'Credit notes')
  check('F11 credit balance used', (await main().getByRole('row', { name: /CR-GW-2041/ }).innerText()).includes('$0.00'))
} catch (e) { check('F11', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F12 operator cancel restores credit
try {
  await go(`/bookings/${newRef}`, 'Overview')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await dialog().getByText('Us — other reason').click()
  await dialog().getByRole('textbox', { name: /^Reason/ }).fill('Engine fault')
  await dialog().getByRole('button', { name: /Cancel and refund|Cancel booking/ }).click()
  await page.waitForTimeout(300)
  await go('/pricing/discounts', 'Credit notes')
  check('F12 credit back on the note', (await main().getByRole('row', { name: /CR-GW-2041/ }).innerText()).includes('$200.00'))
} catch (e) { check('F12', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F13 calendar price & Ops access
try {
  await go('/calendar/open', 'Open slots')
  const t = await text()
  check('F13 open slots show rate-card prices', /Weekend rate/.test(t))
  await page.evaluate(async (role) => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/session.js')) ?? '/src/api/session.js'; const m = await import(url); m.setPreviewRole(role) }, 'Ops')
  await go('/pricing')
  await page.waitForTimeout(300)
  const denied = await text()
  check('F13 Ops can’t open pricing', !denied.includes('Tour-type cards'), denied.slice(0, 200))
  await go('/experiences/half-day', 'Commercial')
  check('F13 Ops sees no policy-library link', !(await text()).includes('Open the policy library'))
  await page.evaluate(async (role) => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/session.js')) ?? '/src/api/session.js'; const m = await import(url); m.setPreviewRole(role) }, 'Owner admin')
} catch (e) { check('F13', false, String(e).slice(0, 300)) }

// ---------------------------------------------------------------- F14 deleting a policy
try {
  await go('/pricing/policies/cancellation/standard', 'What the customer reads')
  await main().getByRole('button', { name: 'Delete policy' }).click()
  await dialog().getByRole('button', { name: 'Delete policy' }).click()
  await page.waitForTimeout(300)
  const body = await dialog().innerText()
  check('F14 a policy in use can’t be deleted', /This policy is still in use: \d+ tour types?/.test(body) && (await dialog().getByRole('button', { name: 'Archive it instead' }).count()) === 1, body.slice(0, 300))
  await dialog().getByRole('button', { name: 'Keep it' }).click()
} catch (e) { check('F14', false, String(e).slice(0, 300)) }

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
