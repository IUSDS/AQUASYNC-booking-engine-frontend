import { commit, getState } from './store'
import { fail } from './audit'
import { del, get, patch, post } from './http'
import { CONNECTED, whenLoaded } from './source'

/**
 * Crew requirements on the booking service (`/v2/admin/crew-requirements`),
 * connected only. On the sample workspace they're part of the yacht, tour type
 * or offering they belong to, and saved with it.
 *
 * The API keeps one line per role on each yacht, tour type and offering, and
 * resolves a trip's crew the way the console does: the narrowest one that
 * names a role sets it, and a threshold is "more than". A line it doesn't
 * count (not mandatory) is left alone here — it's informational on the API
 * too. A threshold can't be cleared there, so a line that loses one is
 * replaced.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 * @typedef {{ id?: string, role: string, count: number, aboveGuests: number | null, aboveMinutes?: number | null }} CrewRule
 * @typedef {'yacht' | 'tour_type' | 'offering'} Scope
 */

const PATH = '/v2/admin/crew-requirements'

/** Where each scope's lines live in the store. */
const PLACES = /** @type {const} */ ({
  yacht: { list: 'yachts', field: 'crewRequirements' },
  tour_type: { list: 'experiences', field: 'crewRequirements' },
  offering: { list: 'offerings', field: 'crewOverrides' },
})

/** "captain" ↔ "Captain". @param {string} role */
const roleIn = (role) => role.charAt(0).toUpperCase() + role.slice(1)
/** @param {string} role */
const roleOut = (role) => role.toLowerCase()

/** @param {any} r @returns {CrewRule} */
const ruleFromApi = (r) => ({
  id: r.id,
  role: roleIn(r.role),
  count: r.quantity,
  aboveGuests: r.required_above_guest_count ?? null,
  aboveMinutes: r.required_above_duration_minutes ?? null,
})

/**
 * The store with each record's lines set from the API's rows — mandatory
 * ones only, the ones the API counts.
 *
 * @param {State} s
 * @param {any[]} rows
 * @param {{ scope: Scope, id: string } | null} [only] One record, or every one.
 */
function attach(s, rows, only = null) {
  const counted = rows.filter((r) => r.is_mandatory !== false)
  const next = { ...s }
  for (const [scope, { list, field }] of /** @type {[Scope, { list: 'yachts' | 'experiences' | 'offerings', field: string }][]} */ (Object.entries(PLACES))) {
    if (only && only.scope !== scope) continue
    /** @type {any[]} */
    const records = s[list]
    next[list] = /** @type {any} */ (
      records.map((x) =>
        only && x.id !== only.id ? x : { ...x, [field]: counted.filter((r) => r.scope_type === scope && r.scope_id === x.id).map(ruleFromApi) },
      )
    )
  }
  return next
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, crewRules: { status, error } } }))
}

/**
 * Read every crew requirement, connected, and hang each on its yacht, tour
 * type or offering — so this waits for them.
 */
export async function loadCrewRules() {
  if (!CONNECTED || getState().sync.crewRules?.status === 'loading') return
  setSync('loading')
  const failed = await whenLoaded(['yachts', 'tourTypes', 'offerings'])
  if (failed) return setSync('error', `${failed} didn’t load, and crew requirements belong to them.`)
  const list = await get(PATH)
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.requirements
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent its crew requirements in a shape this console doesn’t read.')
  commit((s) => ({ ...attach(s, rows), sync: { ...s.sync, crewRules: { status: 'ready', error: null } } }))
}

/** Read one record's lines back after a save. @param {Scope} scope @param {string} id */
async function reload(scope, id) {
  const read = await get(PATH, { query: { scope_type: scope, scope_id: id } })
  if (read.ok && Array.isArray(read.data?.requirements)) commit((s) => attach(s, read.data.requirements, { scope, id }))
}

/** The API's fields for a line. @param {CrewRule} r */
const fields = (r) => ({
  role: roleOut(r.role),
  quantity: r.count,
  ...(r.aboveGuests !== null ? { required_above_guest_count: r.aboveGuests } : {}),
  ...((r.aboveMinutes ?? null) !== null ? { required_above_duration_minutes: r.aboveMinutes } : {}),
})

/**
 * Save a yacht's, tour type's or offering's crew lines against what it had:
 * removed lines go, new ones are added, changed ones change — and the lines
 * are read back whatever happened, so the screen shows what the API holds.
 *
 * @param {Scope} scope
 * @param {string} id
 * @param {CrewRule[]} before
 * @param {CrewRule[]} rules
 * @returns {Promise<Result & { discard?: boolean }>}
 */
export async function saveCrewRules(scope, id, before, rules) {
  const roles = rules.map((r) => r.role)
  const twice = roles.find((r, i) => roles.indexOf(r) !== i)
  if (twice) return fail(`The booking service keeps one ${twice.toLowerCase()} line here — raise its count, or keep the one with the threshold you need.`)

  let wrote = false
  /** @param {string | null} error @returns {Promise<Result & { discard?: boolean }>} */
  const finish = async (error) => {
    if (wrote) await reload(scope, id)
    if (!error) return { ok: true }
    return { ok: false, error: wrote ? `${error} The crew lines before it were saved — the form shows what the booking service now holds.` : error, discard: wrote }
  }

  const kept = new Set(rules.map((r) => r.id).filter(Boolean))
  for (const gone of before.filter((r) => r.id && !kept.has(r.id))) {
    const removed = await del(`${PATH}/${gone.id}`)
    if (!removed.ok) return finish(`${gone.role}: ${removed.error}`)
    wrote = true
  }
  for (const r of rules) {
    const was = r.id ? before.find((b) => b.id === r.id) : null
    const cleared = was && ((was.aboveGuests !== null && r.aboveGuests === null) || ((was.aboveMinutes ?? null) !== null && (r.aboveMinutes ?? null) === null))
    if (was && cleared) {
      // A threshold can't be taken off on the API: the line is replaced.
      const removed = await del(`${PATH}/${was.id}`)
      if (!removed.ok) return finish(`${r.role}: ${removed.error}`)
      wrote = true
    }
    if (!was || cleared) {
      const made = await post(PATH, { scope_type: scope, scope_id: id, is_mandatory: true, ...fields(r) })
      if (!made.ok) return finish(`${r.role}: ${made.error}`)
      wrote = true
      continue
    }
    /** @type {Record<string, unknown>} */
    const now = fields(r)
    /** @type {Record<string, unknown>} */
    const then = fields(was)
    const changes = Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== then[k]))
    if (!Object.keys(changes).length) continue
    const saved = await patch(`${PATH}/${was.id}`, changes)
    if (!saved.ok) return finish(`${r.role}: ${saved.error}`)
    wrote = true
  }
  return finish(null)
}
