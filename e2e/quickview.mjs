// Booking quick view and the calendar's day options: a booking opens over the page it was
// clicked on, and a yacht's day can be sold or blocked from the calendar itself.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e -- quickview`.
import { browserFor, BASE, SHOTS } from './env.mjs'

const OUT = SHOTS + 'quickview-'
const browser = await browserFor()
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`${m.type()}: ${m.text()}`)
})
const check = (label, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`)
const dialogs = () => page.locator('dialog[open]')
const top = () => dialogs().last()
const toast = async () => (await page.locator('[role=status] p').first().textContent({ timeout: 2000 }).catch(() => '')) ?? ''
const url = () => new URL(page.url())
// SPA navigation keeps the in-memory store; wait for the new page's own words, because the
// router keeps the last page on screen while a section's code loads.
const go = async (path, ready) => {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await page.waitForLoadState('networkidle')
  if (ready) await page.locator('main').getByText(ready).first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(350)
}
const CALENDAR = 'Every departure on every hull'

await page.goto(`${BASE}/bookings`, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)

// 1. A row's reference opens the booking over the list, on its tabs, with the way to its page.
const firstRef = (await page.locator('main tbody tr td a').first().textContent()).trim()
await page.locator('main tbody tr td a').first().click()
await top().getByRole('button', { name: 'Price & payments' }).waitFor({ timeout: 10000 }).catch(() => {})
check('QV1 opens over the list', (await dialogs().count()) === 1 && url().pathname === '/bookings' && url().searchParams.get('booking') === firstRef, page.url())
check('QV1 named for screen readers', Boolean(await top().getAttribute('aria-labelledby')))
const full = top().getByRole('link', { name: /Open full page/ })
check('QV1 open full page links to the booking', (await full.getAttribute('href')) === `/bookings/${firstRef}`, await full.getAttribute('href'))
await page.screenshot({ path: `${OUT}list.png` })

// 2. Tabs switch in place, kept in the address; the full-page link follows.
await top().getByRole('button', { name: 'Price & payments' }).click()
await page.waitForTimeout(300)
check('QV2 tab switches in place', url().searchParams.get('bookingTab') === 'payments' && (await full.getAttribute('href')) === `/bookings/${firstRef}/payments`, page.url())

// 3. Escape closes it; back closes it.
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('QV3 escape closes, list kept', (await dialogs().count()) === 0 && url().pathname === '/bookings' && !url().searchParams.has('booking'), page.url())
await page.locator('main tbody tr').nth(1).click()
await page.waitForTimeout(500)
const rowOpened = (await dialogs().count()) === 1
await page.goBack()
await page.waitForTimeout(400)
check('QV3 a row opens it; back closes it', rowOpened && (await dialogs().count()) === 0 && url().pathname === '/bookings', page.url())

// 4. Ctrl-click still gets the whole page, in a new tab.
const [tab] = await Promise.all([context.waitForEvent('page'), page.locator('main tbody tr td a').first().click({ modifiers: ['Control'] })])
await tab.waitForLoadState('networkidle')
check('QV4 ctrl-click opens the full page in a new tab', new URL(tab.url()).pathname === `/bookings/${firstRef}` && (await dialogs().count()) === 0, tab.url())
await tab.close()

// 5. A dialog opened inside it stacks; Escape closes only that one.
await go('/bookings?booking=AQ-1054')
await top().getByRole('button', { name: /^Cancel booking/ }).first().click()
await page.waitForTimeout(300)
const stacked = await dialogs().count()
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('QV5 inner dialog stacks; escape closes only it', stacked === 2 && (await dialogs().count()) === 1 && url().searchParams.get('booking') === 'AQ-1054', `${stacked} → ${await dialogs().count()}`)

// 6. A toast from inside it is shown inside it — not behind the backdrop.
await top().getByRole('button', { name: 'Resend documents' }).click()
await page.waitForTimeout(400)
check('QV6 toast shown inside the open booking', (await page.locator('dialog[open] [role=status] p').count()) === 1, await toast())
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

// 7. The calendar: a booking opens over it, and closing it keeps the calendar's place.
await go('/calendar?date=2026-09-19&yacht=wanderlust', CALENDAR)
await page.getByRole('link', { name: /AQ-1054/ }).first().click()
await page.waitForTimeout(600)
check('QV7 calendar booking opens over the calendar', url().pathname === '/calendar' && url().searchParams.get('booking') === 'AQ-1054' && (await dialogs().count()) === 1, page.url())
await page.screenshot({ path: `${OUT}calendar.png` })
// The overview's checks switch the tab in place.
await top().locator('a[href="/bookings/AQ-1054/crew"]').first().click()
await page.waitForTimeout(300)
check('QV7 an overview check switches the tab', url().pathname === '/calendar' && url().searchParams.get('bookingTab') === 'crew', page.url())
await top().getByRole('button', { name: 'Close' }).first().click()
await page.waitForTimeout(300)
check('QV7 closed; date and yacht kept', (await dialogs().count()) === 0 && url().searchParams.get('date') === '2026-09-19' && url().searchParams.get('yacht') === 'wanderlust', page.url())

// 8. Open full page goes to the booking's own page.
await page.getByRole('link', { name: /AQ-1054/ }).first().click()
await page.waitForTimeout(500)
await top().getByRole('link', { name: /Open full page/ }).click()
await page.waitForLoadState('networkidle')
await page.waitForTimeout(400)
check('QV8 open full page navigates', url().pathname === '/bookings/AQ-1054' && (await dialogs().count()) === 0, page.url())

// 9. An empty stretch of a lane lists what can be done there.
await go('/calendar?date=2026-09-14', CALENDAR)
const lane = page.locator('[title^="Click an empty stretch to add a departure or block time on Sea Breeze"]').first()
const box = await lane.boundingBox()
await page.mouse.click(box.x + box.width * ((17 - 6) / 16) + 2, box.y + 10)
await page.waitForTimeout(400)
let text = await top().textContent()
check('QV9 day options listed', /from 5:00 PM/.test(text) && /Add a departure/.test(text) && /Book a trip here/.test(text) && /Block Sea Breeze for maintenance/.test(text) && /Add a blackout/.test(text), text.slice(0, 200))
await page.screenshot({ path: `${OUT}day-options.png` })

// 10. Block it for maintenance there and then.
await top().getByRole('button', { name: /Block Sea Breeze for maintenance/ }).click()
await page.waitForTimeout(400)
check('QV10 maintenance dialog starts on the yacht and day', (await top().getByLabel('First day').inputValue()) === '2026-09-14' && (await top().getByRole('combobox', { name: /Yacht/ }).inputValue()) === 'sea-breeze')
await top().getByLabel('Work to be done').fill('Hull survey')
await top().getByRole('button', { name: /Save window/ }).click()
await page.waitForTimeout(500)
const label = page.getByRole('button', { name: /Hull survey.*change or lift it/ })
check('QV10 saved from the calendar, lane blocked', /Maintenance scheduled · Sea Breeze/.test(await toast()) && (await label.count()) === 1, await toast())

// 11. The blocked day's label says why and offers to change or remove the block.
await label.click()
await page.waitForTimeout(400)
text = await top().textContent()
check('QV11 blocked day offers its changes', /Blocked for maintenance/.test(text) && /Change the window/.test(text) && /Cancel the window/.test(text))
await top().getByRole('button', { name: /Delete it/ }).click()
await page.waitForTimeout(300)
await top().getByRole('button', { name: 'Delete window' }).click()
await page.waitForTimeout(500)
check('QV11 window removed from the calendar', /Maintenance window deleted/.test(await toast()) && (await page.getByRole('button', { name: /Hull survey.*change or lift it/ }).count()) === 0, await toast())

// 12. A departure offers the same blocks; a booking on it opens on top and closes back to it.
await go('/calendar?date=2026-09-12', CALENDAR)
// Off the lanes first: a block lifts a pixel on hover, and a pointer left on its edge makes it flicker.
await page.mouse.move(4, 4)
await page.getByRole('button', { name: /Dolphin adventure, 10:00 AM/ }).first().click()
await page.waitForTimeout(400)
check('QV12 departure offers blocking', (await top().getByRole('button', { name: 'Block for maintenance' }).count()) === 1 && (await top().getByRole('button', { name: 'Add a blackout' }).count()) === 1)
await top().getByRole('link', { name: 'AQ-1053' }).click()
await page.waitForTimeout(600)
check('QV12 booking stacks over the departure', (await dialogs().count()) === 2 && url().searchParams.get('booking') === 'AQ-1053' && url().searchParams.has('slot'), page.url())
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('QV12 closing it leaves the departure open', (await dialogs().count()) === 1 && url().searchParams.has('slot') && !url().searchParams.has('booking'), page.url())
await top().getByRole('button', { name: 'Add a blackout' }).click()
await page.waitForTimeout(300)
check('QV12 blackout starts on this yacht and day', (await top().getByLabel('First day').inputValue()) === '2026-09-12' && /Yachts · 1 of/.test(await top().textContent()))
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
await page.keyboard.press('Escape')

// 13. The week's "Add" and the header's "Block dates".
await go('/calendar/week?date=2026-09-14', CALENDAR)
await page.getByRole('button', { name: /Add a departure or block time on Sea Breeze/ }).first().click()
await page.waitForTimeout(300)
check('QV13 week Add lists the options', /Add a departure/.test(await top().textContent()) && /Add a blackout/.test(await top().textContent()))
await page.keyboard.press('Escape')
await page.getByRole('button', { name: 'Block dates' }).click()
await page.waitForTimeout(300)
text = await top().textContent()
check('QV13 block dates offers blocks only', /Block a yacht for maintenance/.test(text) && /Add a blackout/.test(text) && !/Add a departure/.test(text))
await page.keyboard.press('Escape')

// 14. Elsewhere: a dashboard task opens on its tab; the crew board on the crew tab.
await go('/', 'Needs your attention')
await page.locator('article').filter({ hasText: 'Needs your attention' }).getByRole('button', { name: /Confirm|Collect|Chase|Re-accommodate/ }).first().click()
await page.waitForTimeout(500)
check('QV14 dashboard task opens over the dashboard', url().pathname === '/' && url().searchParams.has('booking') && (await dialogs().count()) === 1, page.url())
await page.keyboard.press('Escape')
await go('/crew', 'Assignment board')
await page.locator('main a[href^="/bookings/"]').first().click()
await page.waitForTimeout(500)
check('QV14 crew board opens the crew tab over the board', url().pathname === '/crew' && url().searchParams.get('bookingTab') === 'crew' && (await dialogs().count()) === 1, page.url())
await page.keyboard.press('Escape')

// 15. On a phone it is a full sheet.
await go('/calendar?date=2026-09-19&booking=AQ-1054', CALENDAR)
await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(400)
const rect = await top().boundingBox()
check('QV15 phone sheet fills the screen', Boolean(rect && rect.width >= 388 && rect.height >= 800), JSON.stringify(rect))
await page.screenshot({ path: `${OUT}phone.png` })

const unique = [...new Set(errors)]
console.log(unique.length ? unique.join('\n') : 'no console errors')
await browser.close()
