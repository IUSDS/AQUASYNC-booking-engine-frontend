// Crew app (PRD §12): sign-in and reset, Today, offers (accept, decline, withdrawn), the trip and its manifest,
// the captain's away and back with a damage report, settling that hold on the day sheet, offline queue and
// conflict-safe sync, the profile, and privacy between crew members. Phone-sized throughout.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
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
const header = async () => (await page.locator('header').innerText()).replace(/\s+/g, ' ')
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
const STORE = `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/store.js')) ?? '/src/api/store.js')`
/** Change the workspace as the office would, from outside the crew app. */
const office = (fn, arg = null) =>
  page.evaluate(
    async ([expr, src, a]) => {
      const m = await import(eval(expr))
      return new Function('m', 'a', src)(m, a)
    },
    [STORE, fn, arg],
  )
const booking = (id) => office('return m.getState().bookings.find((b) => b.id === a)', id)
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const tile = (name) => main().locator('article', { hasText: name })

await page.goto(BASE + '/crew-app', { waitUntil: 'networkidle' })

await run('A1 sign-in', async () => {
  await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 8000 })
  check('A1 signed out goes to sign-in', page.url().endsWith('/crew-app/login'))
  check('A1 no console chrome', (await page.getByRole('navigation', { name: 'Primary' }).count()) === 0 && (await page.getByRole('button', { name: 'Profile and role' }).count()) === 0)
  check('A1 the sample password is stated', (await text()).includes('the password “aquasync”'))
  await page.getByRole('button', { name: 'Sign in' }).click()
  check('A1 empty says what to enter', (await text()).includes('Enter your email and password.'))
  await page.getByLabel('Email').fill('emma.rodriguez@kokomoyachts.example')
  await page.getByLabel('Password').fill('wrong')
  await page.getByRole('button', { name: 'Sign in' }).click()
  const wrong = await text()
  check('A1 wrong password: one generic answer', wrong.includes('That email and password don’t match.'))
  await page.getByLabel('Email').fill('nobody@example.com')
  await page.getByLabel('Password').fill('aquasync')
  await page.getByRole('button', { name: 'Sign in' }).click()
  check('A1 unknown email: the same answer, so the roster stays private', (await text()).includes('That email and password don’t match.'))
  await page.screenshot({ path: SHOTS + 'crewapp-login.png' })

  await page.getByRole('button', { name: 'Forgot your password?' }).click()
  await page.getByLabel('Email').fill('not-an-email')
  await page.getByRole('button', { name: 'Send a reset link' }).click()
  check('A1 reset needs an email', (await text()).includes('Enter the email you sign in with.'))
  await page.getByLabel('Email').fill('nobody@example.com')
  await page.getByRole('button', { name: 'Send a reset link' }).click()
  const sent = await text()
  check('A1 reset never says who’s on the roster', sent.includes('Check your email') && sent.includes('If nobody@example.com is on a crew roster'))
  await page.getByRole('button', { name: 'Back to sign in' }).click()

  await office("m.commit((s) => ({ ...s, crew: s.crew.map((c) => (c.id === 'tom-becker' ? { ...c, status: 'inactive' } : c)) }))")
  const tom = await office("return m.getState().crew.find((c) => c.id === 'tom-becker').email")
  await page.getByLabel('Email').fill(tom)
  await page.getByLabel('Password').fill('aquasync')
  await page.getByRole('button', { name: 'Sign in' }).click()
  check('A1 a switched-off account is told to call the office', (await text()).includes('Your crew account is switched off. Call the office.'))

  await page.getByLabel('Email').fill('  Emma.Rodriguez@kokomoyachts.example ')
  await page.getByLabel('Password').fill('aquasync')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Good ', { exact: false }).first().waitFor({ timeout: 8000 })
  check('A1 signed in, case and spaces forgiven', page.url().endsWith('/crew-app'))
  await go('/crew-app/login')
  await page.waitForTimeout(300)
  check('A1 signed in skips the sign-in page', page.url().endsWith('/crew-app'))
})

await run('A2 Today', async () => {
  await go('/crew-app', 'Offers waiting')
  const t = await text()
  check('A2 greets by first name', /Good (morning|afternoon|evening), Emma\./.test(t), t.slice(0, 200))
  check('A2 the date', /Friday, September 11, 2026/i.test(t))
  check('A2 certificate about to lapse', t.includes('First aid & CPR · Expires in 27 days') && t.includes('Renew it before then'))
  check('A2 the offer waiting', t.includes('Offers waiting · 1') && (await tile('Wanderlust').innerText()).toLowerCase().includes('in 8 days'))
  const today = await main().getByRole('region', { name: 'Today’s trips' }).innerText()
  check('A2 today’s trip with zone, role and marina', /today · 11:00 AM EDT/i.test(today) && today.includes('Captain') && today.includes('6 guests'), today)
  check('A2 no prices anywhere', !/\$\d/.test(t))
  check('A2 online in the header', (await header()).includes('Online'))
  check('A2 offer count on the tab', (await page.getByRole('navigation', { name: 'Crew app' }).innerText()).includes('1'))
  check('A2 fits a phone', (await overflow()) <= 0, await overflow())
  await page.screenshot({ path: SHOTS + 'crewapp-today.png', fullPage: true })
})

await run('A3 accept an offer', async () => {
  await tile('Wanderlust').getByRole('button', { name: 'Accept' }).click()
  await dialog().waitFor()
  const d = await dtext()
  check('A3 confirm names the trip', d.includes('Accept captain on Wanderlust?') && d.includes('Sat, Sep 19 · 9:00 AM EDT'), d)
  await dialog().getByRole('button', { name: 'Accept' }).click()
  await page.waitForTimeout(300)
  check('A3 accepted', (await toast()).includes('Accepted — you’re on Wanderlust'))
  const b = await booking('AQ-1054')
  const a = b.assignments.find((x) => x.crewId === 'emma-rodriguez')
  check('A3 the office sees it at once, in her name', a.state === 'accepted' && b.audit.at(-1).actor === 'Emma Rodriguez' && b.audit.at(-1).action === 'Captain offer accepted in the crew app', JSON.stringify(b.audit.at(-1)))
  check('A3 no offers left', !(await text()).includes('Offers waiting'))
  await page.getByRole('navigation', { name: 'Crew app' }).getByRole('link', { name: 'Schedule' }).click()
  await page.getByRole('heading', { name: 'Schedule' }).waitFor()
  const s = await text()
  check('A3 on the schedule, by day', /Today · Fri, Sep 11[\s\S]*In 8 days · Sat, Sep 19/i.test(s) && s.includes('Wanderlust'), s)
  await page.screenshot({ path: SHOTS + 'crewapp-schedule.png', fullPage: true })
})

await run('A4 decline, and withdrawn offers', async () => {
  // The office offers Emma two more trips: one she'll decline, one they'll give to someone else.
  await office(`
    m.commit((s) => ({ ...s, bookings: s.bookings.map((b) => {
      if (b.id === 'AQ-1053') return { ...b, assignments: [...b.assignments.map((x) => ({ ...x, state: 'released' })), { id: 'as-t1', role: 'Captain', crewId: 'emma-rodriguez', state: 'offered', at: m.clockNow() }] }
      if (b.id === 'AQ-1058') return { ...b, assignments: [...b.assignments, { id: 'as-t2', role: 'Captain', crewId: 'emma-rodriguez', state: 'offered', at: m.clockNow() }] }
      return b
    }) }))`)
  await go('/crew-app/offers', 'Waiting for your answer')
  await page.waitForTimeout(200)
  const before = await text()
  check('A4 both offers listed', before.includes('Serenity') && (await main().locator('article').count()) === 2, before)
  await go('/crew-app/offers/AQ-1053/as-t1', 'Captain offer')
  const t = await text()
  check('A4 offer page: when, how long, from, party', t.includes('Sat, Sep 12 · 10:00 AM EDT') && t.includes('4 guests'), t)
  await main().getByRole('button', { name: 'Decline' }).click()
  await dialog().waitFor()
  await dialog().getByLabel('Why not?').fill('Away that weekend')
  await dialog().getByRole('button', { name: 'Decline' }).click()
  await page.waitForTimeout(300)
  check('A4 declined', (await toast()).includes('Declined — the office will find someone else'))
  const b = await booking('AQ-1053')
  check('A4 her reason reaches the office', b.audit.at(-1).reason === 'Away that weekend' && b.assignments.find((x) => x.id === 'as-t1').state === 'declined')
  check('A4 the page now says it’s answered', (await text()).includes('You declined this trip.'))

  // The office gives the other one to Daniel.
  await office(`
    m.commit((s) => ({ ...s, bookings: s.bookings.map((b) => b.id === 'AQ-1058' ? { ...b, assignments: b.assignments.map((x) => x.id === 'as-t2' ? { ...x, state: 'released', at: m.clockNow() } : x).concat([{ id: 'as-t3', role: 'Captain', crewId: 'daniel-brooks', state: 'offered', at: m.clockNow() }]) } : b) }))`)
  await go('/crew-app/offers', 'Answered')
  const answered = await main().getByRole('region', { name: 'Answered' }).innerText()
  check('A4 withdrawn says why, in words', answered.includes('This trip has been assigned to another captain.') && answered.includes('Withdrawn'), answered)
  check('A4 declined is listed too', answered.includes('You declined this trip.'))
  await go('/crew-app/offers/AQ-1058/as-t2', 'Captain offer')
  const w = await text()
  check('A4 the withdrawn offer can’t be answered', w.includes('Withdrawn') && (await main().getByRole('button', { name: 'Accept' }).count()) === 0, w)
  await page.screenshot({ path: SHOTS + 'crewapp-offers.png', fullPage: true })
})

await run('A5 offline, then sync with a conflict', async () => {
  await office(`
    m.commit((s) => ({ ...s, bookings: s.bookings.map((b) => b.id === 'AQ-1053' ? { ...b, assignments: [...b.assignments, { id: 'as-t4', role: 'Captain', crewId: 'emma-rodriguez', state: 'offered', at: m.clockNow() }] } : b) }))`)
  await go('/crew-app/profile', 'Signal and sync')
  await main().getByRole('switch').check()
  await page.waitForTimeout(200)
  const h = await header()
  check('A5 no signal, said plainly', h.includes('No signal') && h.includes('your trips and manifests are still here'), h)
  await go('/crew-app', 'Offers waiting')
  await tile('Serenity').getByRole('button', { name: 'Accept' }).click()
  await dialog().getByRole('button', { name: 'Accept' }).click()
  await page.waitForTimeout(300)
  check('A5 queued, not lost', (await toast()).includes('Saved — it’ll send when you’re back in signal'))
  check('A5 the card says it’s waiting', (await tile('Serenity').innerText()).includes('Accepted — waiting to sync'))
  check('A5 the header counts it', (await header()).includes('1 action will sync'))
  check('A5 nothing reached the office yet', (await booking('AQ-1053')).assignments.find((x) => x.id === 'as-t4').state === 'offered')
  await go('/crew-app/trips/AQ-1049', 'Manifest')
  check('A5 trips still readable offline', (await text()).includes('Sea Breeze') || (await text()).includes('AQ-1049'))
  await page.screenshot({ path: SHOTS + 'crewapp-offline.png', fullPage: true })

  // Meanwhile the office withdraws it.
  await office(`m.commit((s) => ({ ...s, bookings: s.bookings.map((b) => b.id === 'AQ-1053' ? { ...b, assignments: b.assignments.map((x) => x.id === 'as-t4' ? { ...x, state: 'released', at: m.clockNow() } : x) } : b) }))`)
  await go('/crew-app/profile', 'Waiting to sync')
  check('A5 the queue is shown', (await text()).includes('Accept offer · AQ-1053'))
  await main().getByRole('switch').uncheck()
  await page.waitForTimeout(500)
  check('A5 back in signal, it syncs by itself and reports the conflict', (await toast()).includes('0 sent · 1 couldn’t be — see the note on Today'), await toast())
  check('A5 nothing forced through', (await booking('AQ-1053')).assignments.find((x) => x.id === 'as-t4').state === 'released')
  check('A5 the sync log says why', (await text()).includes('Accept offer · AQ-1053 — The office withdrew this captain offer.'))
  await go('/crew-app', 'Today')
  const t = await text()
  check('A5 Today carries the note', t.includes('Something you did offline didn’t go through') && t.includes('AQ-1053: The office withdrew this captain offer.'), t.slice(0, 400))
  check('A5 queue empty, header calm', !(await header()).includes('waiting to sync') && (await header()).includes('Online'))
})

await run('A6 the trip and the manifest', async () => {
  await go('/crew-app/trips/AQ-1049', 'Manifest')
  const t = await text()
  check('A6 departs, back, from, party, lead, crew', t.includes('Fri, Sep 11 · 11:00 AM EDT') && t.includes('6 guests') && t.includes('Captain Emma'), t)
  check('A6 the weather call', /Weather call still to come|Going ahead — no weather call made|No weather window/.test(t) && t.includes('the platform never cancels on its own') || t.includes('The office makes any weather call.'))
  check('A6 waiting for the dock to check them in', t.includes('The dock checks the party in first.') && (await main().getByRole('button', { name: 'Mark away' }).count()) === 0)
  check('A6 contact the office', (await main().getByRole('link', { name: 'Call the office' }).getAttribute('href')) === 'tel:+19415550100' && (await main().getByRole('link', { name: 'Email the office' }).getAttribute('href')).startsWith('mailto:charters@kokomoyachts.example'))
  check('A6 no prices on the trip', !/\$\d/.test(t))
  await page.screenshot({ path: SHOTS + 'crewapp-trip.png', fullPage: true })
  await main().getByRole('link', { name: 'Manifest' }).click()
  await page.getByText('Manifest ·', { exact: false }).first().waitFor()
  const m = await text()
  check('A6 manifest: every guest and the emergency contact', m.includes('Emergency:') && /6 booked/i.test(m), m.slice(0, 500))
  check('A6 manifest: waiver status in words', m.includes('Signed') || m.includes('Awaiting signature'))
  await page.screenshot({ path: SHOTS + 'crewapp-manifest.png', fullPage: true })
  await go('/crew-app/trips/AQ-1048')
  await page.waitForTimeout(300)
  check('A6 another captain’s trip stays private', (await text()).includes('Not one of your trips'))
  await go('/crew-app/trips/AQ-1048/manifest')
  await page.waitForTimeout(300)
  check('A6 so does its manifest', (await text()).includes('It isn’t one of your trips.'))
})

await run('A7 away and back, with damage', async () => {
  // The dock checks the party in and authorizes the $300 hold.
  await office(`
    const st = m.getState()
    m.updateBooking('AQ-1049', (b) => ({ ...b, status: 'checked_in', checkIn: { at: m.clockNow(), arrived: b.guests.map((g) => g.id), seconds: 140 }, damageHold: { state: 'authorized', amount: { amount_cents: 30000, currency: 'USD' }, at: m.clockNow(), reference: 'pi_hold_test' } }))`)
  await go('/crew-app/trips/AQ-1049', 'Mark away')
  await main().getByRole('button', { name: 'Mark away' }).click()
  await page.waitForTimeout(300)
  check('A7 away', (await toast()).includes('Away — have a good trip'))
  let b = await booking('AQ-1049')
  check('A7 in progress, in the captain’s name', b.status === 'in_progress' && b.audit.at(-1).actor === 'Emma Rodriguez' && b.audit.at(-1).action.includes('marked in the crew app'), JSON.stringify(b.audit.at(-1)))
  await main().getByRole('button', { name: 'Mark back at the dock' }).click()
  await dialog().waitFor()
  await dialog().getByLabel('Yes — the dock should look').check()
  await dialog().getByRole('button', { name: 'Mark back' }).click()
  check('A7 a report needs words', (await dtext()).includes('Say what was damaged'))
  await dialog().getByLabel('What was damaged?').fill('Swim ladder bent on the starboard side')
  await dialog().getByRole('button', { name: 'Mark back' }).click()
  await page.waitForTimeout(300)
  check('A7 back, damage left for the dock', (await toast()).includes('Back — the dock will check the damage'))
  b = await booking('AQ-1049')
  check('A7 completed, hold kept with the report', b.status === 'completed' && b.damageHold.state === 'authorized' && b.damageHold.report.note === 'Swim ladder bent on the starboard side' && b.damageHold.report.by === 'Emma Rodriguez', JSON.stringify(b.damageHold))
  check('A7 nothing charged by the captain', !b.damageHold.captured && b.audit.some((x) => x.action === 'Damage reported — the $300 hold stays for the dock to settle'))
  check('A7 her assignment closed', b.assignments.find((x) => x.crewId === 'emma-rodriguez').state === 'completed')
})

await run('A8 the dock settles the hold', async () => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await go('/day-sheet', 'Departures')
  const notice = await text()
  check('A8 the day sheet flags it, with the report', notice.includes('1 damage hold waiting to be settled') && notice.includes('Emma Rodriguez: “Swim ladder bent on the starboard side”'), notice.slice(0, 800))
  check('A8 the party row says so', notice.includes('Damage reported · $300 held'))
  await main().getByRole('button', { name: 'Settle hold' }).click()
  await dialog().waitFor()
  check('A8 the report leads the dialog', (await dtext()).includes('Emma Rodriguez reported damage'))
  await dialog().getByText('Charge for damage').click()
  await dialog().getByLabel('Amount to charge').fill('450')
  await dialog().getByLabel('What was damaged?').fill('Swim ladder replaced')
  await dialog().getByRole('button', { name: 'Charge' }).click()
  check('A8 no more than was authorized', (await dtext()).includes('Charge between $0.01 and $300.00'))
  await dialog().getByLabel('Amount to charge').fill('120')
  await dialog().getByRole('button', { name: 'Charge' }).click()
  await page.waitForTimeout(300)
  check('A8 charged, the rest released', (await toast()).includes('$120.00 charged to'))
  const b = await booking('AQ-1049')
  check('A8 captured with the reason', b.damageHold.state === 'captured' && b.damageHold.captured.amount_cents === 12000 && b.damageHold.reason === 'Swim ladder replaced')
  const after = await text()
  check('A8 the flag clears', !after.includes('waiting to be settled') && after.includes('$120.00 charged'))
  await page.setViewportSize({ width: 390, height: 844 })
})

await run('A9 profile', async () => {
  await go('/crew-app/profile', 'Your details')
  const t = await text()
  check('A9 roles and certificates', t.includes('Captain') && t.includes('USCG Master') && t.includes('First aid & CPR') && t.includes('Certificate expiring'), t.slice(0, 600))
  check('A9 email is the office’s to change', t.includes('emma.rodriguez@kokomoyachts.example — the office changes it.'))
  check('A9 save waits for a change', await main().getByRole('button', { name: 'Save' }).isDisabled())
  await main().getByLabel('Phone').fill('12')
  await main().getByRole('button', { name: 'Save' }).click()
  check('A9 a phone the office can use', (await text()).includes('Enter a phone number the office can reach you on.'))
  await main().getByLabel('Phone').fill('+1 941 555 0299')
  await main().getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(300)
  check('A9 saved', (await toast()).includes('Your details are saved'))
  const [msg, tabs] = await Promise.all([page.locator('.toast-host p').boundingBox(), page.getByRole('navigation', { name: 'Crew app' }).boundingBox()])
  check('A9 the toast sits above the tab bar', msg && tabs && msg.y + msg.height <= tabs.y, JSON.stringify([msg, tabs]))
  const c = await office("return m.getState().crew.find((c) => c.id === 'emma-rodriguez')")
  check('A9 the roster has it, with an audit line', c.phone === '+1 941 555 0299' && c.audit.at(-1).action === 'Updated their own details in the crew app')
  check('A9 profile fits a phone', (await overflow()) <= 0)
  await page.screenshot({ path: SHOTS + 'crewapp-profile.png', fullPage: true })
  await main().getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 5000 })
  check('A9 signed out', page.url().endsWith('/crew-app/login'))
  await go('/crew-app/schedule')
  await page.waitForTimeout(300)
  check('A9 signed out can’t open a page', page.url().endsWith('/crew-app/login'))
})

await run('A10 the captain rule and certificates on accept', async () => {
  // Marco's OUPV covers six guests — an offer for twelve can't be accepted.
  await office(`m.commit((s) => ({ ...s, bookings: s.bookings.map((b) => b.id === 'AQ-1051' ? { ...b, assignments: [...b.assignments, { id: 'as-t5', role: 'Captain', crewId: 'marco-silva', state: 'offered', at: m.clockNow() }] } : b) }))`)
  const email = await office("return m.getState().crew.find((c) => c.id === 'marco-silva').email")
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('aquasync')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Good ', { exact: false }).first().waitFor({ timeout: 8000 })
  await go('/crew-app/offers/AQ-1051/as-t5', 'Captain offer')
  await main().getByRole('button', { name: 'Accept' }).click()
  await dialog().getByRole('button', { name: 'Accept' }).click()
  await page.waitForTimeout(300)
  const d = await dtext()
  check('A10 refused, with the reason and who to call', d.startsWith('Accept captain') && d.includes('You can’t take this one:') && d.includes('Call the office.'), d)
  await page.keyboard.press('Escape')
  check('A10 still offered', (await booking('AQ-1051')).assignments.find((x) => x.id === 'as-t5').state === 'offered')
})

await run('A11 installable', async () => {
  const href = await page.evaluate(() => document.querySelector('link[rel="manifest"]')?.getAttribute('href'))
  check('A11 the crew manifest is linked', href === '/crew.webmanifest')
  const manifest = await page.evaluate(async () => (await fetch('/crew.webmanifest')).json())
  check('A11 it opens on the crew app, standalone', manifest.start_url === '/crew-app' && manifest.display === 'standalone' && manifest.name === 'AquaSync Crew')
  const sw = await page.evaluate(async () => (await fetch('/crew-sw.js')).text())
  check('A11 the service worker is served', sw.includes("addEventListener('fetch'"))
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
