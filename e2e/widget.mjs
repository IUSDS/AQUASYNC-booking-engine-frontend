// The booking widget (PRD §8): the online catalog and yacht picker; the yacht's photos and details; the calendar
// with bookable days and departures in the customer's words; add-ons, questions and notes; the price review with a
// promo code, the terms and an emailed quote; the hold with its countdown; guest details; a declined card, then a
// paid deposit; the confirmation, its calendar file and My Trips; the booking in the console; a lapsed hold and a
// changed price recovered; the embed script; phone widths.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e widget`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })
const page = await context.newPage()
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
const run = async (name, fn) => {
  try {
    await fn()
  } catch (e) {
    check(name, false, e)
    if (await dialog().count()) await page.keyboard.press('Escape')
  }
}
const STORE = `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/store.js')) ?? '/src/api/store.js')`
/** Read or change the workspace from outside the widget. */
const store = (fn, arg = null) =>
  page.evaluate(
    async ([expr, src, a]) => {
      const m = await import(eval(expr))
      return new Function('m', 'a', src)(m, a)
    },
    [STORE, fn, arg],
  )
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const button = (name) => main().getByRole('button', { name, exact: true })
const radio = (group, name) => main().getByRole('radiogroup', { name: group }).getByRole('radio', { name: new RegExp(name) })
const shot = (name) => page.screenshot({ path: `${SHOTS}widget-${name}.png`, fullPage: true })

/**
 * Through the planner and the calendar to the first open departure of the trip on show — next month by default,
 * far enough out that a deposit applies (tomorrow's trip is paid in full).
 */
const toDeparture = async ({ nextMonth = true } = {}) => {
  await button('Choose departure').click()
  await page.getByText('Choose your departure').waitFor()
  if (nextMonth) {
    await main().getByRole('button', { name: /Next/ }).click()
    await main().getByRole('button', { name: /departures available/ }).first().click()
  }
  const open = main().getByRole('radiogroup', { name: 'Departures' }).getByRole('radio').and(page.locator(':enabled'))
  await open.first().click()
}
/** From the extras to the price, answering the one required question. */
const answerAndReview = async () => {
  await main().getByLabel(/Emergency contact/).fill('Sam Rivera +1 941 555 0177')
  await button('Continue to your price').click()
  await page.getByText('Your price, clearly explained').waitFor()
}
const fillDetails = async (name, email) => {
  await main().getByLabel(/^Full name/).fill(name)
  await main().getByRole('textbox', { name: /^Email/ }).fill(email)
  await main().getByLabel(/^Mobile phone/).fill('+1 941 555 0190')
  await main().getByLabel(/booking terms/).check()
}
const fillCard = async (number) => {
  await main().getByLabel('Card number').fill(number)
  await main().getByLabel('Expiry').fill('12/30')
  await main().getByLabel('Security code').fill('123')
}

await page.goto(`${BASE}/book`)
await page.getByText('What feels like you?').waitFor({ timeout: 15000 })

await run('W1 planner', async () => {
  const t = await text()
  check('W1 only experiences sold online', ['Private half-day charter', 'Sunset cruise', 'Coastal escape', 'Dolphin adventure'].every((n) => t.includes(n)) && !t.includes('Celebration charter') && !t.includes('Inshore fishing'), t.slice(0, 600))
  const yachts = await main().getByRole('radiogroup', { name: 'Yacht' }).innerText()
  check('W1 only yachts that sail it', yachts.includes('Serenity') && yachts.includes('Sea Breeze') && yachts.includes('Wanderlust') && !yachts.includes('Azure'), yachts)
  check('W1 the offering’s own price and terms', t.includes('From / charter') && t.includes('$2,050') && t.includes('30% deposit at booking'), t.slice(-400))
  check('W1 in the operator’s name', (await page.locator('header').innerText()).includes('KokomoYachts') && (await page.locator('footer').innerText()).includes('Powered by AquaSync'))
  await shot('1-planner')
  for (let i = 0; i < 11; i++) await main().getByRole('button', { name: 'More — adults' }).click()
  check('W1 a yacht too small for the party says so', await radio('Yacht', 'Sea Breeze').isDisabled() && (await radio('Yacht', 'Sea Breeze').innerText()).includes('fewer than your party'))
  for (let i = 0; i < 11; i++) await main().getByRole('button', { name: 'Fewer — adults' }).click()
  await radio('Experience', 'Dolphin adventure').click()
  check('W1 a shared trip reads per seat', (await text()).includes('From / person') && (await text()).includes('Shared trip · per seat'))
  await radio('Experience', 'Private half-day charter').click()
})

await run('W2 yacht details', async () => {
  await main().getByRole('button', { name: /photos, features and guest guidelines/ }).click()
  await dialog().getByText('About Serenity').waitFor()
  const t = await dtext()
  check('W2 description, facts, amenities and guidelines', t.includes('65-foot Lagoon') && t.includes('Up to 22') && t.includes('Paddleboards · 2') && t.includes('Arrive 15 minutes before departure') && t.includes('Included in the charter rate'), t.slice(0, 700))
  check('W2 stock photography says so', t.includes('1 / 4') && t.includes('representative photography, not this yacht'))
  await dialog().getByRole('button', { name: 'Next photo' }).click()
  check('W2 the gallery steps', (await dtext()).includes('2 / 4'))
  await shot('2-yacht-details')
  await dialog().getByRole('button', { name: 'Back to booking' }).click()
  check('W2 closing keeps the choices', (await radio('Yacht', 'Serenity').getAttribute('aria-checked')) === 'true')
})

let total = ''
await run('W3 date and party', async () => {
  await toDeparture()
  const t = await text()
  check('W3 the calendar marks bookable days', (await main().getByRole('button', { name: /departures available/ }).count()) > 3, t.slice(0, 400))
  check('W3 times carry the zone', /Times are in ED?T/.test(t) && t.includes('America/New York'))
  check('W3 a private departure says so', t.includes('Private · the whole yacht'))
  const summary = () => page.getByRole('complementary', { name: 'Your trip' }).innerText()
  check('W3 the summary prices it', (await summary()).includes('Deposit due today'))
  const departure = () => main().getByRole('radiogroup', { name: 'Departures' }).getByRole('radio').and(page.locator(':enabled')).first()
  await main().getByRole('button', { name: /Previous/ }).click()
  await main().getByRole('button', { name: /departures available/ }).first().click()
  await departure().click()
  check('W3 a day past the online cutoff is closed, not full', (await main().getByRole('button', { name: 'Friday, September 11, 2026, not bookable online' }).count()) === 1)
  check('W3 tomorrow is paid in full', (await summary()).includes('Due today') && !(await summary()).includes('Deposit'))
  await main().getByRole('button', { name: /Next/ }).click()
  await main().getByRole('button', { name: /departures available/ }).first().click()
  await departure().click()
  await shot('3-date')
  await button('Continue').click()
  await page.getByText('Make it your day').waitFor()
})

await run('W4 extras and questions', async () => {
  await button('Continue to your price').click()
  check('W4 a required question is required', (await text()).includes('Answer “Emergency contact (name and phone)”'))
  const t = await text()
  check('W4 extras with their limits', t.includes('Paddleboard package') && /left for this trip/.test(t) && t.includes('your return time moves'), t.slice(0, 800))
  await main().locator('li', { hasText: 'Paddleboard package' }).getByRole('button', { name: /More/ }).click()
  await main().getByLabel('Anything else we should know?').fill('Celebrating a birthday.')
  await shot('4-options')
  await answerAndReview()
})

await run('W5 price review', async () => {
  const t = await text()
  check('W5 every line, then today and later', t.includes('Paddleboard package') && t.includes('Deposit today') && t.includes('Balance') && t.includes('Total'), t.slice(0, 700))
  check('W5 the terms in plain words', /cancel/i.test(t) && /weather/i.test(t))
  await main().getByLabel('Promo code').fill('NOPE')
  await button('Apply').click()
  check('W5 a wrong code is refused, and reserving waits', (await text()).includes('NOPE isn’t a discount code we know') && (await button('Reserve & continue').isDisabled()))
  await button('Remove').click()
  await main().getByRole('button', { name: /Email me this quote/ }).click()
  await main().getByLabel('Your name').fill('Jo Park')
  await main().getByRole('textbox', { name: /^Email/ }).fill('jo.park@example.com')
  await button('Send the quote').click()
  await main().getByText('Sent to jo.park@example.com').waitFor()
  const quote = await store("return m.getState().bookings.find((b) => b.contact?.email === 'jo.park@example.com')")
  check('W5 the quote is saved with an expiry, holding nothing', quote?.status === 'quote' && quote?.channel === 'widget' && quote?.quote.state === 'sent' && quote?.quote.expiresOn === '2026-09-18', JSON.stringify(quote?.quote))
  total = (await page.locator('dl').filter({ hasText: 'Total' }).first().innerText()).match(/Total\s*(\$[\d,.]+)/)?.[1] ?? ''
  await shot('5-review')
  await button('Reserve & continue').click()
  await page.getByText('Who’s coming aboard?').waitFor()
  const hold = await store("return m.getState().holds.at(-1)")
  check('W5 reserving holds the departure for 15 minutes', hold?.status === 'active' && hold?.channel === 'widget' && hold?.seats === 2 && Date.parse(hold.expiresAt) - Date.parse(hold.startedAt) === 15 * 60000, JSON.stringify(hold))
})

await run('W6 guest details', async () => {
  check('W6 the countdown shows', /Your departure is reserved while you finish\.\s*1[45]:\d\d/.test(await page.getByRole('status').first().innerText()))
  await button('Continue to payment').click()
  check('W6 a name is asked for', (await text()).includes('Enter the lead guest’s name'))
  await fillDetails('Riley Chen', 'riley.chen@example.com')
  check('W6 documents to sign are announced', (await text()).includes('the charter agreement and a waiver for each guest'))
  await shot('6-details')
  await button('Continue to payment').click()
  await page.getByText('Pay your deposit').waitFor()
})

let ref = ''
await run('W7 payment', async () => {
  await fillCard('4242 4242 4242 4241')
  await main().getByRole('button', { name: /^Pay .* and book$/ }).click()
  check('W7 a mistyped card is caught', (await text()).includes('That card number isn’t right'))
  await fillCard('4000 0000 0000 0002')
  await main().getByRole('button', { name: /^Pay .* and book$/ }).click()
  const holdAfter = await store("return m.getState().holds.at(-1).status")
  check('W7 a decline keeps the hold', (await text()).includes('Your card was declined') && holdAfter === 'active', holdAfter)
  await shot('7-declined')
  await fillCard('4242 4242 4242 4242')
  await main().getByRole('button', { name: /^Pay .* and book$/ }).click()
  await page.getByText('You’re booked.').waitFor()
  ref = (await text()).match(/Reference (AQ-\d+)/)?.[1] ?? ''
  check('W7 booked with a reference', /^AQ-\d+$/.test(ref), await text())
})

await run('W8 the booking', async () => {
  const b = await store('return m.getState().bookings.find((x) => x.id === a)', ref)
  const c = await store('return m.getState().customers.find((x) => x.id === a)', b?.customerId)
  const hold = await store('return m.getState().holds.find((h) => h.bookingId === a)', ref)
  const mail = await store("return m.getState().mailbox[0]")
  check('W8 confirmed from the widget, deposit captured', b?.status === 'confirmed' && b?.channel === 'widget' && b?.payments.length === 1 && b.payments[0].state === 'captured' && b.payments[0].amount.amount_cents === b.schedule[0].amount.amount_cents, JSON.stringify(b?.payments))
  check('W8 what was chosen is kept', b?.addons.some((x) => x.addonId === 'paddleboards') && b?.answers.emergency?.includes('Sam Rivera') && b?.notes === 'Celebrating a birthday.' && b?.party.adults === 2)
  check('W8 the price the guest saw', total && (await text()).includes('Payments') && `$${(b?.price.total.amount_cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}` === total, `${total} vs ${b?.price.total.amount_cents}`)
  check('W8 a customer with their consent answer', c?.email === 'riley.chen@example.com' && c?.consents.at(-1)?.kind === 'marketing_email' && c?.consents.at(-1)?.granted === false)
  check('W8 the hold became the booking', hold?.status === 'converted')
  check('W8 the confirmation is emailed with a link to My Trips', mail?.subject.startsWith(`Booking confirmed · ${ref}`) && mail?.link?.startsWith('/my-trips/link/'), JSON.stringify(mail))
  const t = await text()
  check('W8 what happens next', t.includes('Marina Jack') && t.includes('Sign the charter agreement and a waiver for each of your 2 guests') && /EDT/.test(t), t.slice(0, 900))
  const [download] = await Promise.all([page.waitForEvent('download'), button('Add to calendar').click()])
  const ics = await (await download.createReadStream()).toArray().then((parts) => Buffer.concat(parts).toString())
  check('W8 a calendar file', download.suggestedFilename() === `${ref}.ics` && ics.includes('BEGIN:VEVENT') && ics.includes('LOCATION:Marina Jack\\, Sarasota'), ics.slice(0, 300))
  await shot('8-booked')
})

await run('W9 My Trips', async () => {
  await main().getByRole('link', { name: /manage your trip/i }).click()
  await page.getByText('Your time on the water.').waitFor({ timeout: 8000 })
  check('W9 signed in, the trip is there', (await text()).includes(ref))
})

await run('W10 in the console', async () => {
  await go(`/bookings/${ref}`, 'Riley Chen')
  const t = await text()
  check('W10 an ordinary booking, from the widget', t.includes(`${ref} · BOOKING WIDGET`) || t.includes(`${ref} · Booking widget`), t.slice(0, 300))
  check('W10 with its yacht', t.includes('View photos · 4'))
})

await run('W11 a hold that runs out', async () => {
  await go('/book', 'What feels like you?')
  await toDeparture()
  await button('Continue').click()
  await answerAndReview()
  await button('Reserve & continue').click()
  await page.getByText('Who’s coming aboard?').waitFor()
  await store("const s = m.getState(); const h = s.holds.at(-1); m.commit((st) => ({ ...st, holds: st.holds.map((x) => (x.id === h.id ? { ...x, status: 'expired' } : x)) }))")
  await page.getByText('Your reservation window ended').first().waitFor()
  check('W11 a graceful restart, nothing charged', (await text()).includes('Nothing was charged') && (await text()).includes('everything you chose is kept'))
  await button('Check availability again').click()
  await page.getByText('Choose your departure').waitFor()
  check('W11 the departure is still chosen', (await main().getByRole('radio', { checked: true }).count()) === 1)
})

await run('W12 a price that changes', async () => {
  await button('Continue').click()
  await answerAndReview()
  await button('Reserve & continue').click()
  await page.getByText('Who’s coming aboard?').waitFor()
  await fillDetails('Morgan Lee', 'morgan.lee@example.com')
  await button('Continue to payment').click()
  await page.getByText('Pay your deposit').waitFor()
  await store("m.commit((st) => ({ ...st, offerings: st.offerings.map((o) => (o.id === 'serenity-half-day' ? { ...o, priceOverride: { amount_cents: 215000, currency: 'USD' } } : o)) }))")
  // Payment is held to the total the guest agreed to when they reserved.
  await fillCard('4242 4242 4242 4242')
  await main().getByRole('button', { name: /^Pay .* and book$/ }).click()
  await page.getByText('Your price, clearly explained').waitFor()
  const t = await text()
  check('W12 never a silent change: both totals, back on the price', /it was \$[\d,.]+ and is now \$[\d,.]+/.test(t) && !t.includes('You’re booked.'), t.slice(0, 400))
  const held = await store("return m.getState().holds.at(-1).status")
  check('W12 the hold is kept meanwhile', held === 'active', held)
  await button('Reserve & continue').click()
  await page.getByText('Who’s coming aboard?').waitFor()
  await button('Continue to payment').click()
  await fillCard('4242 4242 4242 4242')
  await main().getByRole('button', { name: /^Pay .* and book$/ }).click()
  await page.getByText('You’re booked.').waitFor()
  check('W12 agreeing to the new price books it', (await text()).includes('You’re booked.'))
})

await run('W13 embedded', async () => {
  await page.goto(`${BASE}/book?embed=1&experience=sunset&yacht=wanderlust`)
  await page.getByText('What feels like you?').waitFor()
  check('W13 no page chrome, still signed', (await page.getByRole('navigation', { name: 'Booking' }).count()) === 0 && (await page.innerText('body')).includes('Powered by AquaSync'))
  check('W13 a deep link opens on its trip', (await radio('Experience', 'Sunset cruise').getAttribute('aria-checked')) === 'true' && (await radio('Yacht', 'Wanderlust').getAttribute('aria-checked')) === 'true')
  const host = await context.newPage()
  await host.setContent(`<!doctype html><style>button{all:unset;color:red} iframe{display:none}</style><h1>Operator site</h1><script src="${BASE}/embed.js" data-mode="button" data-label="Plan your charter" async></script>`)
  const launch = host.locator('button', { hasText: 'Plan your charter' })
  await launch.waitFor()
  check('W13 the launcher ignores the host page’s CSS', (await launch.evaluate((b) => getComputedStyle(b).color)) === 'rgb(255, 255, 255)')
  await launch.click()
  const frame = host.frameLocator('iframe')
  await frame.getByText('What feels like you?').waitFor({ timeout: 15000 })
  check('W13 the button opens the widget in a dialog', await host.locator('dialog[open]').count() === 1)
  await host.waitForTimeout(600)
  check('W13 the frame grows to fit', (await host.locator('iframe').evaluate((f) => f.getBoundingClientRect().height)) > 800)
  await host.close()
})

await run('W14 phone', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/book`)
  await page.getByText('What feels like you?').waitFor()
  check('W14 planner fits a phone', (await overflow()) <= 0, await overflow())
  await shot('14-phone-planner')
  await toDeparture({ nextMonth: false })
  check('W14 calendar fits a phone', (await overflow()) <= 0, await overflow())
  await shot('14-phone-date')
  await page.setViewportSize({ width: 1280, height: 900 })
})

await run('W15 console entry points', async () => {
  await page.goto(`${BASE}/settings/branding`)
  await page.getByText('Put the widget on your website').waitFor({ timeout: 10000 })
  check('W15 the embed code is issued', (await text()).includes('kokomoyachts.aquasync.app/embed.js') && (await text()).includes('data-mode="button"'))
  await main().getByRole('link', { name: 'Open the booking widget' }).click()
  await page.getByText('What feels like you?').waitFor()
  check('W15 and opens the widget', page.url().endsWith('/book'))
})

await run('W16 from the console header and dashboard', async () => {
  await page.goto(`${BASE}/`)
  await page.getByText('Welcome back').waitFor({ timeout: 10000 })
  await page.getByRole('button', { name: 'Switch application' }).click()
  const apps = await dtext()
  check('W16 the app switcher lists the interfaces', apps.includes('Explore KokomoYachts') && ['Operator console', 'Booking widget', 'My Trips portal', 'Crew app'].every((a) => apps.includes(a)) && apps.includes('Not in this build yet'), apps.slice(0, 400))
  await dialog().getByRole('link', { name: /Booking widget/ }).click()
  await page.getByText('What feels like you?').waitFor()
  check('W16 and the booking widget is one click away', page.url().endsWith('/book'))
  await page.goto(`${BASE}/`)
  await page.getByText('Welcome back').waitFor()
  await page.getByRole('button', { name: 'All workspace sections' }).click()
  const menu = await dtext()
  check('W16 the workspace menu is grouped', menu.includes('Your workspace') && ['DAILY OPERATIONS', 'FLEET & TEAM', 'GUEST SERVICES', 'FINANCE', 'WORKSPACE'].every((g) => menu.toUpperCase().includes(g)) && menu.includes('Setup checklist'), menu.slice(0, 400))
  await page.keyboard.press('Escape')
  const order = await main().evaluate((m) => ['Your fleet, in view', 'Booked revenue', 'Across your locations', 'Today’s bookings'].map((t) => m.innerText.indexOf(t)))
  check('W16 the dashboard in the design’s order', order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1])), order)
  check('W16 each booking has an Open button', (await main().getByRole('link', { name: /^Open AQ-/ }).count()) === 4)
  await main().getByRole('button', { name: 'Explore customer & crew apps' }).click()
  check('W16 the dashboard opens the switcher too', (await dtext()).includes('Connected interfaces'))
  await page.keyboard.press('Escape')
  await main().getByRole('button', { name: 'Notification outbox' }).click()
  check('W16 the outbox shows what guests were sent', (await dtext()).includes('aren’t sent') && /Nothing queued yet|To /.test(await dtext()))
  await page.keyboard.press('Escape')
  await main().getByRole('link', { name: 'Operator onboarding' }).click()
  await page.getByText('Setup progress').waitFor()
  const t = await text()
  check('W16 onboarding reads the workspace', /\d of 9 checks complete/.test(t) && t.includes('Payment provider connected') && t.includes('Tess Alvarez'), t.slice(0, 500))
  await page.goto(`${BASE}/fleet`)
  await page.getByText('Fleet & yachts').first().waitFor()
  check('W16 fleet cards carry a big button', (await main().getByText('View / edit yacht').count()) === 5)
})

check('no page errors', errors.length === 0, errors.join(' | '))
console.log(`\n${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
