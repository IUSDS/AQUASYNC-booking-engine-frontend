import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

/**
 * Run every suite (or the ones named: `npm run e2e -- pricing calendar`) one
 * after another — each starts from a fresh page, so the in-memory workspace is
 * the seed again. Prints each suite's failures and a total; exits non-zero if
 * anything failed.
 */
const here = dirname(fileURLToPath(import.meta.url))
const ALL = ['bookings', 'fleet', 'fleetsetup', 'fleetgaps', 'yachts', 'catalog', 'tourtypes', 'calendar', 'quickview', 'pricing', 'charges', 'crew', 'daysheet', 'sales', 'customers', 'payments', 'documents', 'integrations', 'reports', 'settings', 'crewapp', 'portal', 'widget', 'online', 'login', 'regress']
const chosen = process.argv.slice(2).length ? process.argv.slice(2) : ALL
let passed = 0
let failed = 0
for (const name of chosen) {
  const run = spawnSync(process.execPath, [join(here, `${name}.mjs`)], { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
  const out = `${run.stdout}\n${run.stderr}`
  const pass = out.split('\n').filter((l) => /^PASS\b/.test(l.trim())).length
  const fails = out.split('\n').filter((l) => /^(FAIL|ERROR)\b/.test(l.trim()))
  const crashed = run.status !== 0 && !fails.length
  passed += pass
  failed += fails.length + (crashed ? 1 : 0)
  console.log(`${fails.length || crashed ? "✗" : "✓"} ${name.padEnd(12)} ${pass} passed${fails.length ? `, ${fails.length} failed` : ''}${crashed ? ' — crashed' : ''}`)
  for (const f of fails) console.log(`    ${f.trim()}`)
  if (crashed) console.log(out.trim().split('\n').slice(-8).map((l) => `    ${l}`).join('\n'))
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
