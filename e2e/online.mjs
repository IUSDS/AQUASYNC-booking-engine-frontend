// Online booking: items (the offerings as guests book them online) — search, the yacht filter, editing an item's
// words, copying one into a new draft and deleting it; booking flows — the default and reordering, a new flow built
// from items, a flow page and a link, refusing a flow that would lead back, reordering and removing blocks, page
// settings, a widget started from a flow and deleting it; the booking popup on real departures; booking widgets
// (Booking Engine phases 1–3) — the list, a new widget from draft to published, disabled and deleted, the refusals
// (nothing on sale, a published widget emptied), the code in each format, the preview and region photos; a guest's
// way through a widget to a checked checkout; ops reading without changing; phone widths.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e online`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } })
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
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
  if (waitFor) await page.getByText(waitFor, { exact: false }).first().waitFor({ timeout: 10000 })
  await page.waitForTimeout(250)
}
const main = () => page.locator('main')
const text = async () => (await main().innerText()).replace(/\s+/g, ' ')
const dialog = () => page.locator('dialog[open]')
const dtext = async () => (await dialog().innerText()).replace(/\s+/g, ' ')
const menu = () => page.locator('main [role=dialog]')
const toast = async () => (await page.locator('[role=status]').last().innerText().catch(() => '')).replace(/\s+/g, ' ')
const run = async (name, fn) => {
  try {
    await fn()
  } catch (e) {
    check(name, false, e)
    if (await dialog().count()) await page.keyboard.press('Escape')
  }
}
const STORE = `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/store.js')) ?? '/src/api/store.js')`
/** Read the workspace the app is showing. */
const store = (fn, arg = null) =>
  page.evaluate(
    async ([expr, src, a]) => {
      const m = await import(eval(expr))
      return new Function('m', 'a', src)(m, a)
    },
    [STORE, fn, arg],
  )
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const shot = (name) => page.screenshot({ path: `${SHOTS}online-${name}.png`, fullPage: true })

await page.goto(`${BASE}/items`)
await page.getByRole('heading', { name: 'Items', level: 1 }).waitFor({ timeout: 20000 })

// --- Items -----------------------------------------------------------------------------------------------------------

await run('items list', async () => {
  const t = await text()
  check('every offering but the retired is an item', t.includes('Showing 12 of 12 items'), t.slice(0, 300))
  check('tabs count items and flows', /Items 12/.test(t) && /Booking flows 11/.test(t), t.slice(0, 400))
  check('an item says why guests can’t book it online', t.includes('Not bookable online · Celebration charter is sold by staff only'))
  check('the price comes from the offering', t.includes('From $2,050') && t.includes('per charter'))
  await shot('items')
})

await run('items search and filter', async () => {
  await main().getByRole('searchbox', { name: 'Search items' }).fill('sunset')
  await page.waitForTimeout(200)
  check('search narrows', (await text()).includes('Showing 2 of 12 items'), await text())
  await main().getByRole('searchbox', { name: 'Search items' }).fill('')
  await main().getByRole('combobox', { name: 'Filter by yacht' }).selectOption('wanderlust')
  await page.waitForTimeout(200)
  check('the yacht filter narrows', (await text()).includes('Showing 2 of 12 items'), `${page.url()} ${(await text()).match(/Showing[^.]*?items/)?.[0]}`)
  await main().getByRole('combobox', { name: 'Filter by yacht' }).selectOption('')
})

await run('edit an item', async () => {
  await main().getByRole('button', { name: 'Edit Private half-day charter on Serenity' }).click()
  await dialog().waitFor()
  const d = await dtext()
  check('the price, length and guests are the offering’s', d.includes('This offering’s own rate') && d.includes('4 hours') && d.includes('22 guests'), d)
  check('it says which flows show it', d.includes('Default booking flow') && d.includes('Half day'))
  await dialog().getByRole('textbox', { name: 'Title' }).fill('Serenity half day')
  await dialog().getByRole('button', { name: 'Save changes' }).click()
  await page.waitForTimeout(300)
  check('saved', (await toast()).includes('Item updated'))
  check('the card has its new title', (await text()).includes('Serenity half day'))
  const headline = await store("return m.getState().offerings.find((o) => o.id === 'serenity-half-day').headline")
  check('it is the offering’s headline', headline === 'Serenity half day', headline)
})

await run('copy an item into a new draft, then delete it', async () => {
  await main().getByRole('button', { name: 'Copy Sunset under sail' }).click()
  await dialog().waitFor()
  check('copy starts from that item’s tour type', (await dialog().getByRole('combobox', { name: /Tour type/ }).inputValue()) === 'sunset')
  await dialog().getByRole('combobox', { name: /Yacht/ }).selectOption('wanderlust')
  check('a pair that exists is refused', (await dtext()).includes('Wanderlust already has Sunset cruise'))
  await dialog().getByRole('combobox', { name: /Yacht/ }).selectOption('sea-breeze')
  await dialog().getByRole('textbox', { name: 'Title' }).fill('Sunset on Sea Breeze')
  await dialog().getByRole('button', { name: 'Create item' }).click()
  await page.waitForTimeout(400)
  check('created as a draft', (await toast()).includes('created as a draft'), await toast())
  check('the new card shows', (await text()).includes('Sunset on Sea Breeze') && (await text()).includes('Showing 13 of 13 items'))
  await main().getByRole('button', { name: 'Edit Sunset on Sea Breeze' }).click()
  await dialog().getByRole('button', { name: 'Delete item' }).click()
  await dialog().getByRole('button', { name: 'Delete item' }).click()
  await page.waitForTimeout(300)
  check('a draft can be deleted', (await text()).includes('Showing 12 of 12 items') && !(await text()).includes('Sunset on Sea Breeze'))
})

// --- Booking flows ---------------------------------------------------------------------------------------------------

await run('flows list and the default', async () => {
  await go('/flows', 'Default: ')
  const t = await text()
  check('the first flow is the default', t.includes('Default: Default booking flow') && t.includes('DEFAULT Default booking flow'), t.slice(0, 500))
  await main().getByRole('button', { name: 'Move Serenity only up' }).click()
  await page.waitForTimeout(300)
  check('moving a flow to the top makes it the default', (await toast()).includes('Default flow is now Serenity only') && (await text()).includes('Default: Serenity only'))
  await main().getByRole('button', { name: 'Move Default booking flow up' }).click()
  await page.waitForTimeout(300)
  check('and back', (await text()).includes('Default: Default booking flow'))
  await shot('flows')
})

await run('build a new flow', async () => {
  await main().getByRole('button', { name: 'New flow' }).click()
  await dialog().getByRole('textbox', { name: /Name/ }).fill('Sunset')
  await dialog().getByRole('button', { name: 'Create flow' }).click()
  check('names are unique', (await dtext()).includes('Another flow is already called Sunset'))
  await dialog().getByRole('textbox', { name: /Name/ }).fill('Weekend specials')
  await dialog().getByRole('button', { name: 'Create flow' }).click()
  await page.getByRole('heading', { name: 'Weekend specials', level: 1 }).waitFor()
  check('it opens in the builder, empty', (await text()).includes('No blocks yet') && page.url().includes('/flows/1257685'), page.url())

  await main().getByRole('button', { name: /^Add/ }).click()
  await menu().getByText('Sunset under sail').click()
  await menu().getByText('Private half-day charter on Wanderlust').click()
  await menu().getByRole('button', { name: 'Add 2 items' }).click()
  await page.waitForTimeout(300)
  check('items added, one block each', (await text()).includes('2 blocks in this flow'), await text())
  const preview = main().locator('section[aria-label="Live customer preview"]')
  check('the preview shows them', (await preview.getByRole('button', { name: 'Select date' }).count()) === 2)

  await main().getByRole('button', { name: /^Add/ }).click()
  await menu().getByRole('combobox', { name: 'Block type' }).selectOption('flow')
  await menu().getByRole('combobox', { name: /Flow to open/ }).selectOption({ label: 'Sunset (#1136597)' })
  await menu().getByRole('button', { name: 'Add flow page' }).click()
  await page.waitForTimeout(300)

  await main().getByRole('button', { name: /^Add/ }).click()
  await menu().getByRole('combobox', { name: 'Block type' }).selectOption('link')
  await menu().getByRole('textbox', { name: 'Title' }).fill('Gift cards')
  await menu().getByRole('textbox', { name: 'Web address' }).fill('kokomoyachts.example/gifts')
  await menu().getByRole('button', { name: 'Add link' }).click()
  check('a link needs a full address', (await menu().innerText()).includes('starting with https://'))
  await menu().getByRole('textbox', { name: 'Web address' }).fill('https://kokomoyachts.example/gifts')
  await menu().getByRole('button', { name: 'Add link' }).click()
  await page.waitForTimeout(300)
  const t = await text()
  check('a flow page and a link added', t.includes('4 blocks in this flow') && t.includes('Flow: Sunset') && t.includes('Link: Gift cards'), t)
  check('the preview shows the flow and the link', (await preview.innerText()).includes('See the trips') && (await preview.innerText()).includes('Gift cards'))
  await shot('flow-built')
})

await run('reorder and remove blocks', async () => {
  await main().getByRole('button', { name: 'Reorder blocks' }).click()
  await dialog().getByRole('button', { name: 'Move Link: Gift cards up' }).click()
  await page.waitForTimeout(200)
  const order = await store("return m.getState().bookingFlows.find((f) => f.id === '1257685').blocks.map((b) => b.type).join(',')")
  check('a block moved', order === 'item,item,link,flow', order)
  await dialog().getByRole('button', { name: 'Done' }).click()
  await main().getByRole('button', { name: 'Remove Link: Gift cards' }).click()
  await page.waitForTimeout(200)
  check('a block removed', (await text()).includes('3 blocks in this flow'))
})

await run('a flow that leads back isn’t offered', async () => {
  await go('/flows/1136590', 'Half day')
  await main().getByRole('button', { name: /^Add/ }).click()
  await menu().getByRole('combobox', { name: 'Block type' }).selectOption('flow')
  const options = await menu().getByRole('combobox', { name: /Flow to open/ }).locator('option').allInnerTexts()
  check('flows that open Half day aren’t offered', !options.some((o) => o.startsWith('Default booking flow') || o.startsWith('By trip length')) && options.some((o) => o.startsWith('Sunset')), options.join(' | '))
  await page.keyboard.press('Escape')
})

await run('page settings, a widget from a flow and deleting a flow', async () => {
  await go('/flows/1257685', 'Weekend specials')
  await main().getByRole('button', { name: 'Settings' }).click()
  await dialog().getByRole('textbox', { name: /Flow name/ }).fill('Weekend escapes')
  await dialog().getByRole('textbox', { name: 'Banner text' }).fill('Two hours of sun, every Saturday')
  await dialog().getByRole('button', { name: 'Save settings' }).click()
  await page.waitForTimeout(300)
  const preview = await main().locator('section[aria-label="Live customer preview"]').innerText()
  check('renamed, and the banner shows to guests', (await text()).includes('Weekend escapes') && preview.includes('Two hours of sun, every Saturday'), preview.slice(0, 300))

  // A flow reaches a website through a widget: "Make a widget" starts one with the flow's items, nested ones included.
  await main().getByRole('link', { name: 'Make a widget from this flow' }).click()
  await page.getByRole('heading', { name: 'Weekend escapes widget', level: 1 }).waitFor({ timeout: 10000 })
  check('a widget from a flow starts with its items', (await main().getByRole('radio', { name: 'Only the items I choose' }).isChecked()) && /Items · [2-9] chosen/.test(await text()), (await text()).slice(0, 600))
  check('and has no code until it’s created', (await text()).includes('Create the widget to get its code'))
  await go('/flows/1257685', 'Weekend escapes')

  await main().getByRole('button', { name: 'Settings' }).click()
  await dialog().getByRole('button', { name: 'Delete flow' }).click()
  await dialog().getByRole('button', { name: 'Delete flow' }).click()
  await page.getByRole('heading', { name: 'Booking flows', level: 1 }).waitFor()
  check('deleted', (await toast()).includes('Weekend escapes deleted') && !(await text()).includes('Weekend escapes'), await toast())
})

await run('the booking popup reads real departures', async () => {
  await go('/flows/1105855', 'Default booking flow')
  const t = await text()
  check('hidden items are named', t.includes('3 items in this flow are hidden from guests') && t.includes('Azure is in maintenance'), t.slice(0, 900))
  await main().locator('section[aria-label="Live customer preview"]').getByRole('button', { name: 'Select date' }).first().click()
  await dialog().waitFor()
  const d = await dtext()
  check('dates, party and a departure', d.includes('1. Select a date') && d.includes('10:00 AM – 2:00 PM') && /Estimated total.*\$2,\d{3}/.test(d), d.slice(0, 600))
  const href = await dialog().getByRole('link', { name: /Book now/ }).getAttribute('href')
  check('Book now goes on to the booking widget', href === '/book?experience=half-day&yacht=serenity', href)
  await dialog().getByRole('button', { name: 'One more guest' }).click()
  check('the party changes the total', (await dtext()).includes('5 guests, before extras'))
  await page.keyboard.press('Escape')
})

// --- Book buttons & embeds -------------------------------------------------------------------------------------------

/** A widget's code box, and choosing a format for it. */
const widgetCode = async (name) => (await main().getByRole('textbox', { name: new RegExp(`code for ${name}$`) }).inputValue()).replace(/\s+/g, ' ')
const format = (label) => main().getByRole('radiogroup', { name: 'Code format' }).getByRole('radio', { name: label, exact: true }).click()
const itemBox = (title) => main().getByRole('checkbox', { name: `Show ${title}`, exact: true })

await run('the widgets', async () => {
  await go('/embeds', 'Website integration')
  const t = await text()
  check('every widget, with its type, status and key', ['Website booking grid', 'Sunset book button', 'Half-day calendar', 'wgt_kokomo-grid-sample-0001', 'Published', 'Draft'].every((w) => t.includes(w)), t.slice(0, 700))
  check('what each shows, and how much is on sale', t.includes('Everything on sale') && t.includes('2 chosen items') && /\d+ on sale now/.test(t), t.slice(0, 700))
})

await run('a widget from draft to published, off and gone', async () => {
  await main().getByRole('link', { name: 'New widget' }).first().click()
  await page.getByRole('heading', { name: 'New widget', level: 1 }).waitFor({ timeout: 10000 })
  await main().getByRole('button', { name: 'Create widget' }).click()
  check('a widget needs a name', (await text()).includes('Give the widget a name'), (await text()).slice(0, 500))

  await main().getByRole('textbox', { name: /^Name/ }).fill('Celebrations calendar')
  await main().getByRole('radio', { name: 'Calendar' }).check()
  await main().getByRole('radio', { name: 'Only the items I choose' }).check()
  await itemBox('Celebration charter on Serenity').check()
  await main().getByRole('button', { name: 'Create widget' }).click()
  // The heading shows the name as it's typed; the code box comes once the widget exists.
  await main().getByRole('textbox', { name: /code for Celebrations calendar$/ }).waitFor({ timeout: 10000 })
  check('created as a draft, with a key and code', (await toast()).includes('created as a draft') && /Public key wgt_/.test(await text()) && (await widgetCode('Celebrations calendar')).includes('data-widget="wgt_'), await toast())
  check('it warns that nothing in it is on sale', (await text()).includes('None of this widget’s items can be booked online right now'))
  await main().getByRole('button', { name: 'Publish', exact: true }).click()
  await page.waitForTimeout(300)
  check('publishing with nothing on sale is refused', (await text()).includes('This widget has nothing on sale to show'), (await text()).slice(0, 600))

  await itemBox('Sunset cruise on Serenity').check()
  check('publishing waits for a save', await main().getByRole('button', { name: 'Publish', exact: true }).isDisabled())
  await main().getByRole('button', { name: 'Save changes' }).click()
  await page.waitForTimeout(300)
  await main().getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('button', { name: 'Disable' }).waitFor({ timeout: 10000 })
  check('published', (await toast()).includes('Published') && (await main().getByRole('link', { name: /Open live widget/ }).getAttribute('href'))?.startsWith('/book/wgt_'), await toast())
  check('a published widget can’t be deleted', (await main().getByRole('button', { name: 'Delete' }).count()) === 0)

  await main().getByRole('button', { name: 'Disable' }).click()
  await dialog().getByRole('button', { name: 'Disable widget' }).click()
  await main().getByRole('button', { name: 'Publish again' }).waitFor({ timeout: 10000 })
  check('disabled, and its code says so', (await toast()).includes('Disabled') && (await text()).includes('This widget is switched off'), await toast())

  await main().getByRole('button', { name: 'Delete' }).click()
  await dialog().getByRole('button', { name: 'Delete widget' }).click()
  await page.getByRole('heading', { name: 'Book buttons & embeds', level: 1 }).waitFor({ timeout: 10000 })
  check('deleted', (await toast()).includes('Celebrations calendar deleted') && !(await text()).includes('Celebrations calendar'), await toast())
})

await run('a published widget keeps something on sale', async () => {
  await go('/embeds/widget-sunset', 'Sunset book button')
  await itemBox('Sunset cruise on Serenity').uncheck()
  await itemBox('Sunset under sail').uncheck()
  await itemBox('Celebration charter on Serenity').check()
  await main().getByRole('button', { name: 'Save changes' }).click()
  await page.waitForTimeout(300)
  check('emptying a published widget is refused', (await text()).includes('A published widget needs at least one item on sale'), (await text()).slice(0, 600))
  await main().getByRole('button', { name: /Discard/ }).click()
  check('discarding puts it back', await itemBox('Sunset under sail').isChecked())
})

await run('the code, in each format', async () => {
  await go('/embeds/widget-grid', 'Website booking grid')
  const key = 'wgt_kokomo-grid-sample-0001'
  check('the script carries only the key', (await widgetCode('Website booking grid')) === `<script src="https://kokomoyachts.aquasync.app/embed.js" data-widget="${key}" async></script>`, await widgetCode('Website booking grid'))
  await format('Simple HTML')
  const html = await widgetCode('Website booking grid')
  check('plain HTML is a frame at the widget’s height', html.includes(`<iframe src="https://kokomoyachts.aquasync.app/book/${key}?embed=1"`) && html.includes('height="720"'), html)
  await format('Direct link')
  check('a direct link', (await widgetCode('Website booking grid')) === `https://kokomoyachts.aquasync.app/book/${key}`)
  await format('WordPress shortcode')
  check('a shortcode', (await widgetCode('Website booking grid')) === `[aquasync_widget key="${key}"]`)
  await format('QR code')
  check('a QR code', (await main().locator('svg[role=img]').count()) === 1)

  await go('/embeds/widget-sunset', 'Sunset book button')
  await format('Simple HTML')
  check('a book button’s plain HTML is a link with its label', (await widgetCode('Sunset book button')).includes('>Book a sunset cruise</a>'), await widgetCode('Sunset book button'))
  await main().getByRole('button', { name: 'Book a sunset cruise' }).click()
  await dialog().waitFor()
  await dialog().locator('h1').first().waitFor({ timeout: 15000 })
  check('the preview button opens the journey', /sunset|kind of day|sail/i.test(await dtext()), (await dtext()).slice(0, 300))
  await page.keyboard.press('Escape')
  await shot('widget')
})

await run('region photos', async () => {
  await go('/embeds?view=regions', 'Where would you like to sail')
  check('each region with its cover', (await text()).includes('Florida Gulf Coast') && (await text()).includes('1 photo'), (await text()).slice(0, 600))
})

// --- A guest's way through a widget ---------------------------------------------------------------------------------

await run('a guest books through a widget', async () => {
  await go('/book/wgt_kokomo-grid-sample-0001')
  await page.locator('main h1').first().waitFor({ timeout: 15000 })
  if (/kind of day/i.test(await page.locator('main h1').first().innerText())) await main().locator('article button').first().click()
  await main().locator('article button').first().click()
  const check1 = page.getByRole('button', { name: 'Check availability' })
  await check1.waitFor({ timeout: 10000 })
  check('an offering’s details', /hours/.test(await text()), (await text()).slice(0, 300))
  await check1.click()
  await page.getByRole('heading', { name: 'Choose your day' }).waitFor({ timeout: 15000 })
  const days = main().locator('button[aria-label*="departures available"]')
  await days.first().waitFor({ timeout: 10000 })
  check('open days on the calendar', (await days.count()) > 3, await days.count())
  await days.first().click()
  await page.locator('[role=radiogroup][aria-label=Departures] [role=radio]:enabled').first().click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('heading', { name: 'Make it yours' }).waitFor({ timeout: 15000 })
  await page.getByText('Total').first().waitFor({ timeout: 15000 })
  check('a live quote', /\$\d[\d,]*\.\d\d/.test(await text()), (await text()).slice(0, 500))
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await page.getByRole('heading', { name: 'Your cart' }).waitFor({ timeout: 15000 })
  check('in the cart', /1 trip|Subtotal|Total/.test(await text()), (await text()).slice(0, 400))
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('heading', { name: 'Who’s booking?' }).waitFor({ timeout: 10000 })
  check('the widget’s own questions are asked', (await text()).includes('Celebrating anything?'))
  await page.getByLabel('Full name').fill('Daniel Carter')
  await page.getByLabel('Email').fill('daniel.carter@example.com')
  await page.getByLabel('Phone').fill('+1 305 555 0123')
  await page.getByRole('button', { name: /Review and check out/ }).click()
  await page.getByRole('heading', { name: /Ready to book/ }).waitFor({ timeout: 15000 })
  check('the checkout is checked and ready', true)
  const accept = main().getByRole('checkbox', { name: /I have read and accept the/ })
  const terms = await accept.count()
  check('the trip’s agreements, to accept or sign later', terms > 0 && (await text()).includes('sign later from the link'), (await text()).slice(0, 600))
  await accept.first().check()
  await shot('journey')

  // Asking to book: every trip held, nothing charged, and the private order page.
  await page.getByRole('button', { name: 'Request to book' }).click()
  await page.getByRole('heading', { name: 'Booking request received' }).waitFor({ timeout: 15000 })
  const placed = await text()
  check('an order with its reference and a held booking', /Reference ORD-[A-Z0-9]{8}/.test(placed) && /Booking BK-\d+/.test(placed) && placed.includes('Awaiting confirmation'), placed.slice(0, 600))
  check('nothing called paid', placed.includes('Nothing has been charged') && placed.includes('Online payment isn’t available yet') && /Paid so far\s*\$0/.test(placed), placed.slice(0, 900))
  check('what was accepted is signed; the rest waits for a link', terms > 1 ? placed.includes('Sign for BK-') : !placed.includes('Sign for BK-'), `${terms} agreements · ${placed.slice(0, 900)}`)
  await shot('order-placed')
  await main().getByRole('link', { name: 'Open your order page' }).click()
  await page.waitForURL(/\/book\/wgt_kokomo-grid-sample-0001\/order$/, { timeout: 10000 })
  await page.getByRole('heading', { name: 'Booking request received' }).waitFor({ timeout: 10000 })
  check('the order page opens, and the token leaves the address', !page.url().includes('token='), page.url())

  await go('/book/wgt_kokomo-grid-sample-0001/order?token=ord_not-a-real-token', 'This link doesn’t open an order')
  await page.getByLabel('Order reference').fill('ORD-12345678')
  await page.getByLabel('Email you booked with').fill('daniel.carter@example.com')
  await page.getByRole('button', { name: 'Email me a link' }).click()
  await page.getByText('If those details match a booking').waitFor({ timeout: 10000 })
  check('a lost link asks by email, and never says whether the order exists', true)

  // The widget's own numbers, back in the console: the view, the quote, the cart, the order.
  await go('/embeds/widget-grid', 'How it’s doing')
  const stats = (await main().locator('section, div').filter({ hasText: /^How it’s doing/ }).first().innerText()).replace(/\s+/g, ' ')
  check('the widget counts its view and the order', /Views ?[1-9]/.test(stats) && /Orders ?1\b/.test(stats) && /Bookings ?1\b/.test(stats) && stats.includes('not money received'), stats.slice(0, 500))
})

await run('a widget that isn’t live shows nothing', async () => {
  await go('/book/wgt_kokomo-calendar-draft-03')
  await page.getByText('isn’t available right now').waitFor({ timeout: 10000 })
  check('a draft’s key answers as unknown', true)
  await go('/embeds', 'Website integration')
})

// --- Roles and widths ------------------------------------------------------------------------------------------------

await run('ops read without changing', async () => {
  await store("return import(eval(a)).then((s) => s.setPreviewRole('Ops'))", `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/session.js')) ?? '/src/api/session.js')`)
  await go('/items', 'Bookable inventory')
  const t = await text()
  check('no new item, and a note', !t.includes('New item') && t.includes('Only an owner admin can change items'), t.slice(0, 400))
  check('cards open to view', (await main().getByRole('button', { name: /^View / }).count()) === 12)
  await go('/flows/1105855', 'Default booking flow')
  check('no adding to a flow', (await main().getByRole('button', { name: /^Add/ }).count()) === 0 && (await text()).includes('Only an owner admin can change booking flows'))
  check('no widget from a flow', (await main().getByRole('link', { name: 'Make a widget from this flow' }).count()) === 0)
  await go('/embeds/widget-grid', 'Website booking grid')
  const w = await text()
  check('widgets read-only, code still offered', w.includes('Only an owner admin can set up, publish or switch off widgets') && (await main().getByRole('button', { name: 'Disable' }).count()) === 0 && (await widgetCode('Website booking grid')).includes('data-widget='), w.slice(0, 500))
  await store("return import(eval(a)).then((s) => s.setPreviewRole('Owner admin'))", `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/session.js')) ?? '/src/api/session.js')`)
})

await run('phone widths', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const [path, heading] of [['/items', 'Bookable inventory'], ['/flows', 'Online booking configuration'], ['/flows/1105855', 'Live customer preview'], ['/embeds', 'Website integration'], ['/embeds/widget-grid', 'Code for your website'], ['/book/wgt_kokomo-grid-sample-0001', 'Powered by AquaSync'], ['/book/wgt_kokomo-grid-sample-0001/order', 'Powered by AquaSync']]) {
    await go(path, heading)
    check(`${path} fits a phone`, (await overflow()) <= 0, await overflow())
  }
})

check('no page errors', errors.length === 0, errors.join(' | '))
console.log(`\n${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
