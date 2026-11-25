// Fleet-side deletes and the November 2026 backend gaps on the sample workspace: deleting unused regions,
// fleets, categories, marinas, amenities and pickup points; draft yachts, yacht certificates, unstarted
// maintenance windows and service-log entries; resources. Editing a blackout. Fleets, yachts and resources
// in several regions, yachts at several marinas, resources limited to some yachts, and the region filters.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e -- fleetgaps`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.type()}: ${m.text()}`) })
let fails = 0
const ok = (label, cond) => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', label) }
const toast = async () => (await page.getByRole('status').innerText()).trim()
const dialog = () => page.locator('dialog[open]')
const go = async (path) => { await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')) }, path); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500) }
const main = () => page.locator('main')
const step = async (name, fn) => { try { await fn() } catch (e) { fails++; console.log('ERROR in', name, e.message.split('\n')[0]) } }
const row = (name) => main().locator('tr', { hasText: name })
const save = async (label = 'Save') => { await dialog().getByRole('button', { name: label, exact: true }).click(); await page.waitForTimeout(300) }

await page.goto(BASE + '/fleet/setup/regions', { waitUntil: 'networkidle' })

await step('a second region, and a fleet that also operates there', async () => {
  await page.getByRole('button', { name: 'New region' }).click()
  await dialog().getByLabel('Region name').fill('Florida Keys')
  await dialog().getByLabel('Time zone').selectOption('America/New_York')
  await save('Add region')
  ok('region added', /Florida Keys added/.test(await toast()))

  await go('/fleet/setup')
  await page.getByRole('button', { name: 'Edit Sarasota Bay' }).click()
  const also = dialog().getByRole('group', { name: 'Also operates in' })
  ok('the fleet form offers other regions, not its home', (await also.innerText()).includes('Florida Keys') && !(await also.innerText()).includes('Florida Gulf Coast'))
  await also.getByLabel('Florida Keys').check()
  await save()
  ok('fleet saved', /Sarasota Bay saved/.test(await toast()))
  ok('the fleets table names the other region', /Also Florida Keys/.test(await row('Sarasota Bay').innerText()))
  await go('/fleet/setup/regions')
  ok('the region counts the fleet that also operates there', /1 fleet/.test(await row('Florida Keys').innerText()))
})

await step('delete is offered only for what nothing uses', async () => {
  await page.getByRole('button', { name: 'Edit Florida Gulf Coast' }).click()
  const del = dialog().getByRole('button', { name: 'Delete region' })
  ok('a region in use can’t be deleted, and says why', (await del.isDisabled()) && /Used by .*fleet.*so it can’t be deleted — archive it instead/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'New region' }).click()
  await dialog().getByLabel('Region name').fill('Made by mistake')
  await save('Add region')
  await page.getByRole('button', { name: 'Edit Made by mistake' }).click()
  ok('an unused region can be deleted', /Nothing uses it yet, so it can be deleted for good/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Delete region' }).click()
  ok('deleting asks first', /Delete Made by mistake for good\? It can’t be undone/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Keep it' }).click()
  await dialog().getByRole('button', { name: 'Delete region' }).click()
  await dialog().locator('[data-delete-row]').getByRole('button', { name: 'Delete region' }).click()
  await page.waitForTimeout(300)
  ok('region deleted', /Made by mistake deleted/.test(await toast()) && !(await row('Made by mistake').count()))

  for (const [path, noun, name, label] of [
    ['/fleet/setup/amenities', 'amenity', 'Karaoke machine', 'Amenity name'],
    ['/fleet/setup/categories', 'category', 'Houseboat', 'Category name'],
    ['/fleet/setup/pickups', 'pickup point', 'Hotel jetty', 'Pickup point name'],
  ]) {
    await go(path)
    await page.getByRole('button', { name: `New ${noun}` }).click()
    await dialog().getByLabel(label).fill(name)
    await save(`Add ${noun}`)
    await page.getByRole('button', { name: `Edit ${name}` }).click()
    await dialog().getByRole('button', { name: `Delete ${noun}` }).click()
    await dialog().locator('[data-delete-row]').getByRole('button', { name: `Delete ${noun}` }).click()
    await page.waitForTimeout(300)
    ok(`an unused ${noun} is deleted`, new RegExp(`${name} deleted`).test(await toast()) && !(await row(name).count()))
  }

  await go('/fleet/setup')
  await page.getByRole('button', { name: 'Edit Tampa Bay' }).click()
  ok('a fleet with yachts can’t be deleted', (await dialog().getByRole('button', { name: 'Delete fleet' }).isDisabled()) && /Used by \d+ yachts?/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Cancel' }).click()
  await go('/fleet/setup/marinas')
  await page.getByRole('button', { name: 'Edit Marina Jack, Sarasota' }).click()
  ok('a fleet’s home marina can’t be deleted', await dialog().getByRole('button', { name: 'Delete marina' }).isDisabled())
  await dialog().getByRole('button', { name: 'Cancel' }).click()
})

await step('a yacht in several regions and marinas, and the region filter', async () => {
  await go('/fleet')
  const filter = main().getByLabel('Region', { exact: true })
  ok('the fleet page has a region filter once there are two regions', await filter.isVisible())
  await filter.selectOption({ label: 'Florida Keys' })
  await page.waitForTimeout(300)
  ok('no existing yacht operates in the new region — a fleet’s regions don’t move its yachts', /No yacht operates in Florida Keys/.test(await main().innerText()))
  await main().getByRole('button', { name: 'Show all yachts' }).click()

  await go('/fleet/serenity')
  const also = main().getByRole('group', { name: 'Also operates in' })
  await also.getByLabel('Florida Keys').check()
  await main().getByRole('group', { name: 'Also departs from' }).getByLabel('Vinoy Marina, St. Petersburg').check()
  await main().getByRole('button', { name: 'Save identity' }).click()
  await page.waitForTimeout(400)
  ok('identity saved with the other region and marina', /Identity saved/.test(await toast()))
  await go('/fleet')
  await main().getByLabel('Region', { exact: true }).selectOption({ label: 'Florida Keys' })
  await page.waitForTimeout(300)
  const shown = await main().innerText()
  ok('filtering by a yacht’s other region finds it', /Serenity/.test(shown) && !/Sea Breeze/.test(shown))
  ok('the card says it departs from more than its home marina', /\+1 more/.test(shown))
  await page.screenshot({ path: SHOTS + 'fleetgaps-region-filter.png', fullPage: true })
  await main().getByRole('button', { name: 'Show all yachts' }).click().catch(() => {})
})

await step('a new yacht starts with its fleet’s regions, and a draft can be deleted', async () => {
  await go('/fleet')
  await page.getByRole('button', { name: 'Add yacht' }).click()
  await dialog().getByLabel(/^Yacht name/).fill('Typo Yacht')
  await dialog().getByLabel(/^Fleet/).selectOption({ label: 'Sarasota Bay' })
  await dialog().getByLabel(/^Category/).selectOption({ index: 1 })
  await dialog().getByLabel(/^Insured guest limit/).fill('8')
  await dialog().getByRole('button', { name: /Create|Add/ }).last().click()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(600)
  ok('new yacht opened', /Typo Yacht/.test(await main().innerText()))
  ok('it starts with the fleet’s other region', await main().getByRole('group', { name: 'Also operates in' }).getByLabel('Florida Keys').isChecked())
  await main().getByRole('button', { name: 'Delete draft' }).click()
  ok('deleting a draft asks first', /It has never been offered, scheduled or booked/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Delete yacht' }).click()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(600)
  ok('draft deleted, back on the fleet', /Typo Yacht deleted/.test(await toast()) && page.url().endsWith('/fleet') && !/Typo Yacht/.test(await main().innerText()))

  await go('/fleet/serenity')
  ok('a published yacht offers no delete', !(await main().getByRole('button', { name: 'Delete draft' }).count()))
})

await step('a certificate recorded by mistake', async () => {
  await go('/fleet/serenity/certificates')
  const before = await main().getByRole('button', { name: /^Delete the / }).count()
  await main().getByRole('button', { name: /^Delete the / }).first().click()
  ok('deleting a certificate asks first', /recorded by mistake/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Delete certificate' }).click()
  await page.waitForTimeout(400)
  ok('certificate deleted', / deleted$/.test(await toast()))
  ok('one fewer on file', (await main().getByRole('button', { name: /^Delete the / }).count()) === before - 1)
})

await step('maintenance: an unstarted window, a service entry, a blackout edit', async () => {
  await go('/fleet/maintenance')
  ok('a window that started offers no delete', !(await row('Engine service').getByRole('button', { name: 'Delete' }).count()))
  await row('Insurance survey renewal').getByRole('button', { name: 'Delete' }).click()
  ok('deleting a window asks first', /scheduled by mistake/.test(await dialog().innerText()))
  await dialog().getByRole('button', { name: 'Delete window' }).click()
  await page.waitForTimeout(400)
  ok('window deleted', /Maintenance window deleted/.test(await toast()) && !(await row('Insurance survey renewal').count()))

  await go('/fleet/maintenance/log')
  const entries = await main().locator('tbody tr').count()
  await main().getByRole('button', { name: /^Delete the / }).first().click()
  await dialog().getByRole('button', { name: 'Delete entry' }).click()
  await page.waitForTimeout(400)
  ok('service entry deleted', /Service entry deleted/.test(await toast()) && (await main().locator('tbody tr').count()) === entries - 1)

  await go('/fleet/maintenance/blackouts')
  await main().getByRole('button', { name: 'Edit' }).first().click()
  await dialog().getByLabel(/^Name/).fill('Harbour closed — renamed')
  await dialog().getByRole('button', { name: /^Save blackout/ }).click()
  await page.waitForTimeout(400)
  ok('blackout edited', /Blackout updated · Harbour closed — renamed/.test(await toast()))
})

await step('a resource in several regions, limited to some yachts, and deleting one', async () => {
  await go('/crew/resources')
  await row('E-foils').first().getByRole('button', { name: 'Edit' }).click()
  await dialog().getByLabel('Home region').selectOption({ label: 'Florida Gulf Coast' })
  await dialog().getByRole('group', { name: 'Also kept for' }).getByLabel('Florida Keys').check()
  await dialog().getByRole('group', { name: 'Only for these yachts' }).getByLabel('Serenity').check()
  ok('the dialog says the two limits are checked together', /only while they operate in one of its regions/.test(await dialog().innerText()))
  await save()
  ok('resource saved', /E-foils saved/.test(await toast()))
  ok('the row names its regions and yachts', /Florida Gulf Coast \+ Florida Keys · only Serenity/.test(await row('E-foils').first().innerText()))
  await main().getByLabel('Region').selectOption({ label: 'Serving Florida Keys' })
  await page.waitForTimeout(300)
  ok('the region filter keeps what serves it and the company-wide kit', (await row('E-foils').first().count()) === 1 && (await row('Tender (RIB)').first().count()) === 1)
  await main().getByLabel('Region').selectOption('')
  ok('a resource a tour type or add-on needs offers no delete', !(await row('Paddleboards').first().getByRole('button', { name: 'Delete' }).count()))
  await page.getByRole('button', { name: 'Add resource' }).click()
  await dialog().getByLabel('Name').fill('Spare snorkel bag')
  await save('Add resource')
  await row('Spare snorkel bag').getByRole('button', { name: 'Delete' }).click()
  await dialog().getByRole('button', { name: 'Delete resource' }).click()
  await page.waitForTimeout(400)
  ok('an unused resource is deleted', /Spare snorkel bag deleted/.test(await toast()) && !(await row('Spare snorkel bag').count()))
  await page.screenshot({ path: SHOTS + 'fleetgaps-resources.png', fullPage: true })
})

ok('no console errors', !errors.length)
if (errors.length) console.log(errors.slice(0, 5).join('\n'))
await browser.close()
console.log(fails ? `${fails} FAILED` : 'ALL PASSED')
process.exit(fails ? 1 : 0)
