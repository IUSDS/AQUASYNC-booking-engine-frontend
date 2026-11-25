// Bookings (Screens 18–22): payments, cancel, rebook, crew, manual booking, quotes, roles.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e`.
import { browserFor, BASE, SHOTS } from './env.mjs'

const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`) })
const ok = (label, cond) => console.log(cond ? 'PASS' : 'FAIL', label)
const toast = async () => (await page.getByRole('status').innerText()).trim()
const dialog = () => page.locator('dialog[open]')

// SPA navigation keeps the in-memory store (a full reload would reset it).
const go = async (path) => {
  await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')) }, path)
  await page.waitForTimeout(350)
}

await page.goto(BASE + '/bookings/AQ-1048', { waitUntil: 'networkidle' })

// 1. Record payment settles the overdue balance.
await page.getByRole('button', { name: 'Record payment' }).first().click()
await dialog().getByLabel('Note for finance').fill('Balance taken by phone, card ending 4417')
await dialog().getByRole('button', { name: 'Record payment' }).click()
await page.waitForTimeout(300)
ok('payment toast', /Payment of \$1,753.79 recorded/.test(await toast()))
ok('balance overdue badge gone', !(await page.getByText('Balance overdue').count()))
ok('paid in full badge', (await page.getByText('Paid in full').count()) > 0)

// 2. Over-payment is refused with a sentence.
await go('/bookings/AQ-1050')
await page.getByRole('button', { name: 'Record payment' }).first().click()
await dialog().getByLabel('Amount').fill('99999')
await dialog().getByLabel('Note for finance').fill('test')
await dialog().getByRole('button', { name: 'Record payment' }).click()
ok('over-payment refused', /most that can be recorded/.test(await dialog().innerText()))
await dialog().getByRole('button', { name: 'Cancel' }).click()

// 3. Weather cancellation — distinct branch, full refund.
await go('/bookings/AQ-1054')
await page.getByRole('button', { name: 'Cancel booking' }).click()
await dialog().getByText('Us — weather').click()
const refundText = await dialog().locator('section[aria-label="Refund preview"]').innerText()
ok('weather preview 100%', /100% applies/.test(refundText))
await page.screenshot({ path: SHOTS + 'bookings-flow-weather.png' })
await dialog().getByRole('textbox', { name: /^Reason/ }).fill('Tropical storm watch for Sarasota Bay.')
await dialog().getByRole('button', { name: /Cancel and refund/ }).click()
await page.waitForTimeout(300)
ok('cancelled by operator badge', (await page.getByText('Cancelled by operator').count()) > 0)
ok('refund requested', /refund requested/i.test(await toast()))

// 4. Customer cancellation at 23 days → 50% tier on AQ-1058 (Oct 3, 22 days).
await go('/bookings/AQ-1058')
await page.getByRole('button', { name: 'Cancel booking' }).click()
const tier = await dialog().locator('section[aria-label="Refund preview"]').innerText()
ok('customer 50% tier', /50% applies/.test(tier))
await dialog().getByRole('button', { name: 'Keep booking' }).click()

// 5. Rebook blocked into maintenance, then onto a free slot.
await go('/bookings/AQ-1057')
await page.getByRole('button', { name: 'Rebook' }).first().click()
await dialog().getByLabel('New date').fill('2026-09-13')
await page.waitForTimeout(200)
ok('maintenance blocks rebook', /maintenance/i.test(await dialog().innerText()))
await dialog().getByLabel('Yacht').selectOption('sea-breeze')
await dialog().getByLabel('New date').fill('2026-09-14')
await page.waitForTimeout(200)
ok('free slot found', /This slot is free/.test(await dialog().innerText()))
const feeBox = dialog().getByLabel('Waive the rebooking fee')
if (await feeBox.count()) await feeBox.check()
if (await dialog().getByLabel('Why is the fee waived?').count()) await dialog().getByLabel('Why is the fee waived?').fill('Our maintenance, not the guest’s choice.')
await dialog().getByRole('textbox', { name: /^Reason/ }).fill('Azure in engine service — moved to Sea Breeze.')
await dialog().getByRole('button', { name: 'Hold new slot and move booking' }).click()
await page.waitForTimeout(400)
ok('navigated to new booking', /\/bookings\/AQ-10(6|7)\d$/.test(page.url()))
ok('rebooked-from banner', (await page.getByText('Rebooked from AQ-1057').count()) > 0)

// 6. Crew: expired certificate blocks, eligible sends an offer.
await go('/bookings/AQ-1050/crew')
await page.getByRole('button', { name: 'Assign' }).first().click()
const crewText = await dialog().innerText()
ok('crew list shows eligibility', /Eligible|Not eligible/.test(crewText))
await page.screenshot({ path: SHOTS + 'bookings-flow-crew.png' })
await dialog().getByRole('button', { name: 'Send offer' }).first().click()
await page.waitForTimeout(300)
ok('offer toast', /Offer sent/.test(await toast()))

// 7. Manual booking end to end.
await go('/bookings/new')
await page.getByRole('combobox', { name: /^Customer/ }).selectOption({ index: 2 })
await page.getByLabel(/Emergency contact/).fill('Pat Doe · +1 941 555 0000')
await page.getByRole('button', { name: 'Confirm booking' }).click()
await page.waitForTimeout(400)
ok('manual booking created', /\/bookings\/AQ-1\d+$/.test(page.url()) && /confirmed/.test(await toast()))

// 8. Quote send and convert.
await go('/bookings/AQ-1055')
await page.getByRole('button', { name: 'Send quote' }).click()
await page.waitForTimeout(200)
ok('quote over threshold sent by owner', /Quote sent/.test(await toast()))
await page.getByRole('button', { name: 'Convert to booking' }).click()
await dialog().getByRole('button', { name: 'Confirm booking' }).click()
await page.waitForTimeout(300)
ok('quote converted', (await page.getByText('Deposit paid').count()) > 0)

// 9. Finance sees only money tabs; Dock cannot open bookings.
await page.getByRole('button', { name: 'Profile and role' }).click()
await dialog().getByLabel('Preview the console as').selectOption('Finance')
await page.waitForTimeout(300)
await go('/bookings/AQ-1049')
ok('finance lands on payments tab', /\/payments$/.test(page.url()))
const tabs = await page.getByRole('navigation', { name: 'Booking sections' }).innerText()
ok('finance tabs trimmed', !/Overview/.test(tabs) && /Timeline/.test(tabs))
await go('/bookings')
ok('finance denied bookings list', (await page.getByText('You don’t have access to this page').count()) > 0)
await page.getByRole('button', { name: 'Profile and role' }).click()
await dialog().getByLabel('Preview the console as').selectOption('Dock')
await page.waitForTimeout(300)
await go('/bookings/AQ-1049')
ok('dock denied booking detail', (await page.getByText('You don’t have access to this page').count()) > 0)

console.log(errors.length ? errors.join('\n') : 'no console errors')
await browser.close()
