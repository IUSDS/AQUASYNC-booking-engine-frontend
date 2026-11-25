// Staff login (Admin Screen 1): signing out, the guard, email + password with one answer for every mistake and a
// lock after repeated ones, invited and switched-off accounts, the code step (and an owner setting one up), password
// reset, and each role landing where it works. The sample workspace starts signed in, so no other suite signs in.
// Run with the dev server up: `npm run dev:sample -- --port 5199`, then `npm run e2e`.
import { browserFor, BASE, SHOTS } from './env.mjs'
const browser = await browserFor()
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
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
const run = async (name, fn) => {
  try {
    await fn()
  } catch (e) {
    check(name, false, e)
    if (await dialog().count()) await page.keyboard.press('Escape')
  }
}
const STORE = `(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/api/store.js')) ?? '/src/api/store.js')`
const store = (fn, arg = null) =>
  page.evaluate(
    async ([expr, src, a]) => {
      const m = await import(eval(expr))
      return new Function('m', 'a', src)(m, a)
    },
    [STORE, fn, arg],
  )
const signOut = async () => {
  await page.getByRole('button', { name: 'Profile and role' }).click()
  await dialog().getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 8000 })
}
const password = async (email, pw = 'aquasync') => {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.waitForTimeout(250)
}

await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.getByText('Today', { exact: false }).first().waitFor()

await run('L1 sign out, and the guard', async () => {
  check('L1 the sample workspace starts signed in', !page.url().includes('/login'))
  await signOut()
  check('L1 signed out lands on sign-in', page.url().endsWith('/login'))
  check('L1 no console behind it', (await page.getByRole('button', { name: 'Profile and role' }).count()) === 0)
  await go('/bookings')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 5000 })
  check('L1 a console link while signed out asks to sign in', page.url().endsWith('/login'))
  check('L1 the sample password and code are stated', (await text()).includes('the password “aquasync”, and the code 123456'))
  await page.screenshot({ path: SHOTS + 'login.png', fullPage: true })
})

await run('L2 one answer for every mistake', async () => {
  await page.getByRole('button', { name: 'Continue' }).click()
  check('L2 empty says what to enter', (await text()).includes('Enter your email and password.'))
  await password('rachel@kokomoyachts.example', 'wrong')
  const wrong = await text()
  await password('nobody@kokomoyachts.example')
  const unknown = await text()
  const words = 'That email and password don’t match. Check both, or reset your password.'
  check('L2 wrong password and unknown email read the same', wrong.includes(words) && unknown.includes(words))
  for (let i = 0; i < 5; i++) await password('omar@kokomoyachts.example', `wrong-${i}`)
  check('L2 five wrong tries lock the email', (await text()).includes('Too many tries for this email. Wait 15 minutes'))
  await password('omar@kokomoyachts.example')
  check('L2 even the right password waits out the lock', (await text()).includes('Too many tries for this email.'))
  await password('marco.reyes@kokomoyachts.example')
  check('L2 an invited person accepts the invitation first', (await text()).includes('Accept your invitation first'))
  await store("m.commit((s) => ({ ...s, staff: s.staff.map((u) => (u.id === 'u-ines' ? { ...u, status: 'disabled' } : u)) }))")
  await password('ines@kokomoyachts.example')
  check('L2 a switched-off sign-in says so', (await text()).includes('Your sign-in is turned off. Ask the account owner.'))
})

await run('L3 forgot password', async () => {
  await page.getByRole('button', { name: 'Forgot your password?' }).click()
  await page.getByLabel('Email').fill('nope')
  await page.getByRole('button', { name: 'Send a reset link' }).click()
  check('L3 needs an email', (await text()).includes('Enter the email you sign in with.'))
  await page.getByLabel('Email').fill('stranger@example.com')
  await page.getByRole('button', { name: 'Send a reset link' }).click()
  const t = await text()
  check('L3 never says who’s on the staff list', t.includes('Check your email') && t.includes('If stranger@example.com is on the staff list'))
  await page.getByRole('button', { name: 'Back to sign in' }).click()
})

await run('L4 no code step: straight to work', async () => {
  await password('  Tess@kokomoyachts.example ')
  await page.waitForURL(/\/day-sheet$/, { timeout: 8000 })
  check('L4 dock staff land on the day sheet', page.url().endsWith('/day-sheet'))
  const s = await store('return m.getState().session')
  check('L4 signed in as Tess, as Dock', s.userId === 'u-tess' && s.role === 'Dock' && s.signedIn === true)
  await go('/login')
  await page.waitForTimeout(300)
  check('L4 signed in skips sign-in', !page.url().endsWith('/login'))
  await signOut()
})

await run('L5 the code step', async () => {
  await password('rachel@kokomoyachts.example')
  await page.getByRole('heading', { name: 'Enter your code' }).waitFor()
  check('L5 asked for the code', (await text()).includes('6-digit code'))
  await page.getByLabel('6-digit code').fill('12')
  await page.getByRole('button', { name: 'Sign in' }).click()
  check('L5 six digits', (await text()).includes('Enter the 6 digits'))
  await page.getByLabel('6-digit code').fill('654321')
  await page.getByRole('button', { name: 'Sign in' }).click()
  check('L5 a wrong code', (await text()).includes('That code doesn’t match.'))
  await page.screenshot({ path: SHOTS + 'login-code.png', fullPage: true })
  for (let i = 0; i < 4; i++) {
    await page.getByLabel('6-digit code').fill(`00000${i}`)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForTimeout(150)
  }
  check('L5 too many wrong codes starts over', (await text()).includes('Too many wrong codes — sign in again.') && (await page.getByLabel('Password').count()) === 1)
  await password('rachel@kokomoyachts.example')
  await page.getByLabel('6-digit code').fill('123 456')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Today', { exact: false }).first().waitFor({ timeout: 8000 })
  const s = await store('return m.getState().session')
  check('L5 signed in as Rachel', s.userId === 'u-rachel' && s.role === 'Ops' && !page.url().endsWith('/login'))
  await signOut()
})

await run('L6 the owner sets up the code at first sign-in', async () => {
  await store("m.commit((s) => ({ ...s, staff: s.staff.map((u) => (u.id === 'u-hasnat' ? { ...u, mfa: false } : u)) }))")
  await password('hasnat@kokomoyachts.example')
  await page.getByRole('heading', { name: 'Set up two-step sign-in' }).waitFor()
  check('L6 the owner can’t skip it', (await text()).includes('The owner’s account always needs a second step.') && (await page.getByLabel('Setup key').count()) === 1)
  await page.screenshot({ path: SHOTS + 'login-setup.png', fullPage: true })
  await page.getByLabel('6-digit code').fill('123456')
  await page.getByRole('button', { name: 'Turn on and sign in' }).click()
  await page.getByText('Today', { exact: false }).first().waitFor({ timeout: 8000 })
  const r = await store("const s = m.getState(); return { mfa: s.staff.find((u) => u.id === 'u-hasnat').mfa, last: s.settingsAudit.at(-1), session: s.session }")
  check('L6 turned on, on record', r.mfa === true && r.last.action === 'Set up two-step sign-in' && r.last.actor === 'Hasnat Siddiqui', JSON.stringify(r))
  check('L6 signed in as the owner', r.session.userId === 'u-hasnat' && r.session.role === 'Owner admin')
})

await run('L7 phone', async () => {
  await signOut()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(200)
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('L7 sign-in fits a phone', o <= 0, o)
  await page.screenshot({ path: SHOTS + 'login-phone.png', fullPage: true })
  await page.setViewportSize({ width: 1280, height: 900 })
})

console.log(`\n${pass} passed, ${fail} failed`)
if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'))
await browser.close()
