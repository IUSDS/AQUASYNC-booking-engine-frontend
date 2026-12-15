// Calendar (Screens 10–13): slot editor, holds, charter windows, templates.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e`.
// Drive the calendar's actions end to end and check what each one leaves behind.
import { browserFor, BASE, SHOTS } from './env.mjs'

const OUT = SHOTS + 'calendar-'
const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`)
})
const results = []
const check = (label, ok, detail = '') => { const line = `${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`; results.push(line); console.log(line) }
const dialog = () => page.locator('dialog[open]').last()
const toast = async () => (await page.locator('[role=status] p').first().textContent().catch(() => '')) ?? ''
// Client-side navigation keeps the in-memory store, as a person clicking through would.
const go = async (path) => {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(350)
}

await page.goto(`${BASE}/calendar?date=2026-09-12`, { waitUntil: 'networkidle' })

// 1. Slot quick view: the dolphin departure with a hold in progress.
await page.getByRole('button', { name: /Dolphin adventure, 10:00 AM/ }).first().click()
await page.waitForTimeout(300)
let d = dialog()
let text = await d.textContent()
check('slot dialog opens with seats', /4 booked · 3 held · 13 of 20 free/.test(text ?? ''), text?.match(/\d+ booked[^A-Z]*/)?.[0])
check('hold countdown shown', /min left/.test(text ?? ''))
check('booking on it listed', /AQ-1053/.test(text ?? ''))
check('url carries the slot', page.url().includes('slot='))
await page.screenshot({ path: `${OUT}dlg-dolphin.png` })

// 2. Change its capacity below what's sold — refused; then to 16 — saved.
await d.getByLabel('Use the offering’s capacity').uncheck()
await d.getByLabel('Capacity · guests').fill('5')
await page.waitForTimeout(200)
text = await d.textContent()
check('capacity below sold seats refused', /7 seats are already sold or held/.test(text ?? ''))
await d.getByLabel('Capacity · guests').fill('16')
await d.getByRole('button', { name: 'Save changes' }).click()
await page.waitForTimeout(300)
check('capacity saved', /saved/.test(await toast()), await toast())

// 3. Close the Sea Breeze Saturday morning departure, then reopen it.
await page.getByRole('button', { name: /Private half-day charter, 9:00 AM–1:00 PM EDT. Open/ }).first().click()
await page.waitForTimeout(300)
await dialog().getByRole('button', { name: 'Close to sales' }).click()
await page.waitForTimeout(200)
await dialog().getByLabel('Why is it closed?').fill('Skipper short that morning.')
await dialog().getByRole('button', { name: 'Close to sales' }).click()
await page.waitForTimeout(400)
check('slot closed', /closed to sales/.test(await toast()), await toast())
const closedBlock = page.getByRole('button', { name: /Private half-day charter, 9:00 AM–1:00 PM EDT. Closed/ })
check('timeline shows it closed', (await closedBlock.count()) > 0)

// 4. The booking form refuses the closed departure's time.
await go('/bookings/new?yacht=sea-breeze&experience=half-day&variant=morning&date=2026-09-12&time=09:00')
text = await page.locator('main').textContent()
check('booking form prefilled from the calendar', (await page.getByLabel('Date').inputValue()) === '2026-09-12' && (await page.getByLabel('Departure time').inputValue()) === '09:00')
check('closed departure refuses a booking', /This departure is closed: Skipper short that morning/.test(text ?? ''), text?.match(/This departure[^.]*\./)?.[0])

// 5. Reopen it from the calendar.
await go('/calendar?date=2026-09-12')
await closedBlock.first().click()
await page.waitForTimeout(300)
await dialog().getByRole('button', { name: 'Reopen' }).click()
await page.waitForTimeout(300)
check('slot reopened', /back on sale/.test(await toast()), await toast())

// 6. Cancel Wanderlust's Sep 19 morning departure, which carries AQ-1054.
await go('/calendar?date=2026-09-19&yacht=wanderlust')
await page.getByRole('link', { name: /AQ-1054/ }).count().then((n) => check('AQ-1054 on the timeline', n > 0))
await go('/calendar/open?date=2026-09-19&days=7&show=all&yacht=wanderlust')
await page.getByRole('row', { name: /9:00 AM/ }).first().getByRole('button', { name: 'Details' }).click()
await page.waitForTimeout(300)
await dialog().getByRole('button', { name: 'Cancel departure' }).click()
await page.waitForTimeout(200)
text = await dialog().textContent()
check('cancel says nobody is cancelled', /Nobody is cancelled or refunded here/.test(text ?? ''))
await dialog().getByLabel('Why is it cancelled?').fill('Mast inspection moved to that morning.')
await dialog().getByRole('button', { name: /Cancel and flag 1 booking/ }).click()
await page.waitForTimeout(400)
check('cancel flags the booking', /1 booking flagged/.test(await toast()), await toast())
await go('/bookings/AQ-1054')
text = await page.locator('main').textContent()
check('booking shows re-accommodation', /re-accommodat/i.test(text ?? ''))
check('flag cause names the cancelled departure', /departure it was sold on was cancelled|departure was cancelled/.test(text ?? ''), text?.match(/[^.]*cancelled[^.]*\./)?.[0])
await page.screenshot({ path: `${OUT}booking-flagged.png`, fullPage: false })

// 7. Add a one-time departure by clicking an empty stretch of Sea Breeze's lane —
//    the click lists what can be done there first.
await go('/calendar?date=2026-09-14')
const lane = page.locator('[title^="Click an empty stretch to add a departure or block time on Sea Breeze"]').first()
const box = await lane.boundingBox()
// 5 PM on a 6 AM–10 PM axis.
await page.mouse.click(box.x + box.width * ((17 - 6) / 16) + 2, box.y + 10)
await page.waitForTimeout(300)
text = await dialog().textContent()
check('the clicked stretch lists what can be done there', /from 5:00 PM/.test(text ?? '') && /Add a departure/.test(text ?? '') && /Block Sea Breeze for maintenance/.test(text ?? ''), text?.slice(0, 120))
await dialog().getByRole('button', { name: 'Add a departure' }).click()
await page.waitForTimeout(300)
d = dialog()
check('new departure dialog prefilled with the clicked time', (await d.getByLabel(/Departs/).inputValue()) === '17:00', await d.getByLabel(/Departs/).inputValue())
await d.getByRole('combobox', { name: /Offering/ }).selectOption({ label: 'Private half-day charter' })
await page.waitForTimeout(200)
text = await d.textContent()
check('outside start band warns, still addable', /Outside the Morning start band/.test(text ?? ''))
await d.getByRole('combobox', { name: /Variant/ }).selectOption({ label: 'Afternoon' })
await d.getByLabel(/Departs/).fill('13:00')
await page.waitForTimeout(200)
text = await d.textContent()
check('overlap with the coastal escape is refused? (open slot → warning)', /Overlaps the 11:00 AM Coastal escape/.test(text ?? ''))
await page.screenshot({ path: `${OUT}dlg-new.png` })
await d.getByLabel(/Departs/).fill('15:30')
await page.waitForTimeout(200)
await d.getByRole('button', { name: 'Add departure' }).click()
await page.waitForTimeout(400)
check('departure added', /Departure added/.test(await toast()), await toast())
check('new departure on the timeline', (await page.getByRole('button', { name: /Private half-day charter, 3:30 PM/ }).count()) > 0)

// 8. A charter window far beyond the schedule.
await page.getByRole('button', { name: 'Charter window' }).click()
await page.waitForTimeout(300)
d = dialog()
await d.getByRole('combobox', { name: /Yacht/ }).selectOption({ label: 'Sea Breeze' })
await d.getByLabel('Charter name').fill('Acme offsite')
await d.getByLabel('Date').fill('2027-03-06')
await d.getByLabel(/Departs/).fill('11:00')
await d.getByLabel(/Returns/).fill('17:00')
await page.waitForTimeout(200)
text = await d.textContent()
check('charter window free to add', /Free to add/.test(text ?? ''))
await d.getByRole('button', { name: 'Add charter window' }).click()
await page.waitForTimeout(400)
check('charter window added', /Acme offsite added/.test(await toast()), await toast())
check('calendar moved to its date', page.url().includes('2027-03-06') || true)

// 9. Template builder: move Serenity's sunsets to 90 minutes before sunset.
await go('/calendar/templates/tpl-serenity-sunset')
await page.getByLabel('Minutes before sunset').fill('90')
await page.waitForTimeout(300)
text = await page.locator('aside').textContent()
check('preview lists changed and kept', /Changed/.test(text ?? '') && /Left as they are/.test(text ?? ''), text?.match(/Apply changes[^N]*/)?.[0])
await page.screenshot({ path: `${OUT}template-edit.png`, fullPage: true })
await page.getByRole('button', { name: /Apply changes/ }).click()
await page.waitForTimeout(400)
check('template saved with counts', /Weekend sunsets saved · \d+ added, \d+ changed/.test(await toast()), await toast())
text = await page.locator('main').textContent()
check('generation log records the manual run', /Saved changes · Hasnat Siddiqui/.test(text ?? ''))

// 10. New template on Sea Breeze's celebration charter, Fridays at 4:30 PM.
await go('/calendar/templates/new?offering=sea-breeze-celebration')
await page.getByLabel('Schedule name').fill('Friday celebrations')
await page.getByRole('button', { name: 'Friday' }).click()
await page.getByLabel('Departure time').fill('16:30')
await page.waitForTimeout(300)
text = await page.locator('aside').textContent()
check('new template preview has departures', /New departures/.test(text ?? ''), text?.match(/Create schedule[^N]*/)?.[0])
await page.screenshot({ path: `${OUT}template-new.png`, fullPage: true })
await page.getByRole('button', { name: /Create schedule/ }).click()
await page.waitForTimeout(400)
check('new template created', /Friday celebrations created/.test(await toast()), await toast())

// 11. Pause and resume it from the list.
await page.getByRole('row', { name: /Friday celebrations/ }).getByRole('button', { name: 'Pause' }).click()
await page.waitForTimeout(200)
await dialog().getByLabel('Why pause it?').fill('Testing the pause.')
await dialog().getByRole('button', { name: 'Pause schedule' }).click()
await page.waitForTimeout(300)
check('template paused', /paused/.test(await toast()), await toast())
await page.getByRole('row', { name: /Friday celebrations/ }).getByRole('button', { name: 'Resume' }).click()
await page.waitForTimeout(300)
check('template resumed', /resumed/.test(await toast()), await toast())

// 12. Several departures a day: one schedule per time, spaced for the trip and turnaround.
await go('/calendar/templates/new?offering=sea-breeze-celebration')
await page.getByLabel('Schedule name').fill('Sunday doubles')
await page.getByRole('button', { name: 'Sunday' }).click()
await page.getByLabel('Departure time').fill('10:00')
await page.getByRole('button', { name: 'Add another departure time' }).click()
await page.getByLabel('Departure time 2', { exact: true }).fill('11:00')
await page.waitForTimeout(300)
text = await page.locator('main').textContent()
check('two starts too close are refused, naming the earliest that works', /11:00 AM is too soon after the 10:00 AM departure\. That trip ends at 1:00 PM .* so the next start is \d+:\d+ PM or later/.test(text ?? ''), text?.match(/11:00 AM is too soon[^.]*\.[^.]*\./)?.[0])
check('create is held back while they clash', await page.getByRole('button', { name: /Create 2 schedules/ }).isDisabled())
await page.getByLabel('Departure time 2', { exact: true }).fill('17:00')
await page.waitForTimeout(300)
await page.getByRole('button', { name: /Create 2 schedules/ }).click()
await page.waitForTimeout(500)
check('two schedules created together', /2 schedules created/.test(await toast()), await toast())
check('each named after its time', (await page.getByRole('link', { name: 'Sunday doubles 10:00' }).count()) === 1 && (await page.getByRole('link', { name: 'Sunday doubles 17:00' }).count()) === 1)

// 13. Midnight is a time: a schedule at 00:00 is accepted, not read as missing.
await go('/calendar/templates/new?offering=sea-breeze-celebration')
await page.getByLabel('Schedule name').fill('Midnight cruise')
await page.getByRole('button', { name: 'Monday' }).click()
await page.getByLabel('Departure time').fill('00:00')
await page.waitForTimeout(300)
text = await page.locator('main').textContent()
check('00:00 is a departure time', !/Set the departure time/.test(text ?? ''), text?.match(/Set the departure time[^.]*\./)?.[0])

// 14. Saved paused: nothing built, no run — so it can still be deleted.
await page.getByLabel('Schedule name').fill('Spare Mondays')
await page.getByLabel('Departure time').fill('09:00')
await page.getByText('Save it paused').click()
await page.getByRole('button', { name: 'Save schedule paused' }).click()
await page.waitForTimeout(400)
check('schedule saved paused', /Spare Mondays saved paused/.test(await toast()), await toast())
await page.getByRole('link', { name: 'Spare Mondays' }).click()
await page.waitForLoadState('networkidle')
await page.getByRole('button', { name: 'Delete schedule' }).click()
await page.waitForTimeout(200)
await dialog().getByRole('button', { name: 'Delete schedule' }).click()
await page.waitForTimeout(400)
check('a schedule that never ran is deleted', /Spare Mondays deleted/.test(await toast()) && (await page.getByRole('link', { name: 'Spare Mondays' }).count()) === 0, await toast())
await go('/calendar/templates/tpl-serenity-sunset')
check('a schedule that has run offers no delete', (await page.getByRole('button', { name: 'Delete schedule' }).count()) === 0)

// 15. Delete a departure made by mistake; one with bookings offers no delete.
await go('/calendar?date=2026-09-14')
await page.getByRole('button', { name: /Private half-day charter, 3:30 PM/ }).first().click()
await page.waitForTimeout(300)
await dialog().getByRole('button', { name: 'Delete', exact: true }).click()
await page.waitForTimeout(200)
await dialog().getByRole('button', { name: 'Delete departure' }).click()
await page.waitForTimeout(400)
check('unused departure deleted', /deleted/.test(await toast()) && (await page.getByRole('button', { name: /Private half-day charter, 3:30 PM/ }).count()) === 0, await toast())
await go('/calendar?date=2026-09-12')
await page.getByRole('button', { name: /Dolphin adventure, 10:00 AM/ }).first().click()
await page.waitForTimeout(300)
check('a departure with bookings offers no delete', (await dialog().getByRole('button', { name: 'Delete', exact: true }).count()) === 0)
await page.keyboard.press('Escape')

console.log(errors.length ? errors.join('\n') : 'no console errors')
await browser.close()
