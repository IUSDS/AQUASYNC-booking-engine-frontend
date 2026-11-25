import { clockNow, commit, getState } from './store'
import { entry, fail } from './audit'
import { get, patch, post } from './http'
import { deleteRow } from './deleting'
import { CONNECTED } from './source'
import { OWNER_ONLY, STALE, isOwner } from './pricing'
import { SEASON_TONES, cardLabel, rangeLabel, seasonProblem, seasonUsage } from '../domain/rates'
import { apiInstant } from '../domain/time'
import { listJoin } from '../lib/text'
import { slug, uniqueId } from '../lib/ids'

/**
 * Seasons (PRD §11.3 Screen 14) — owner only. The Booking Engine's
 * `/v2/admin/seasons` when the console is connected (api/source.js), the
 * store when it isn't.
 *
 * The two keep seasons differently. The sample workspace has base seasons
 * and special periods, each with any number of date ranges, a note and a
 * colour. The API has one date range and a priority per season: where two
 * cover a day the higher priority wins, and two at the same priority can't
 * overlap. Connected, a season's layer is read from its priority, and the
 * editor asks for the priority and one range (`canStore('seasonDetails')`).
 *
 * The API archives seasons rather than deleting them; an archived season
 * prices nothing, and can be restored if its dates are still free at its
 * priority.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('../domain/rates').Season} Season
 * @typedef {import('./audit').Result & { id?: string }} SaveResult
 * @typedef {Pick<Season, 'name' | 'code' | 'layer' | 'priority' | 'tone' | 'ranges' | 'note'>} SeasonInput
 */

const TONES = Object.keys(SEASON_TONES)

/** A colour per season, the same on every load — the API keeps none. @param {string} id */
const toneFor = (id) => TONES[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) % TONES.length]

/** @param {any} r @returns {Season} */
const seasonFromApi = (r) => ({
  id: r.id,
  name: r.name,
  code: r.code ?? null,
  priority: r.priority ?? 0,
  layer: (r.priority ?? 0) > 0 ? 'overlay' : 'base',
  tone: toneFor(r.id),
  ranges: [{ from: r.starts_on, to: r.ends_on }],
  note: '',
  status: r.status ?? 'active',
  updatedAt: apiInstant(r.updated_at) ?? '',
  // The API keeps no history of a season.
  audit: [],
})

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, seasons: { status, error } } }))
}

/** @param {Season} record */
function keep(record) {
  commit((s) => ({ ...s, seasons: s.seasons.some((x) => x.id === record.id) ? s.seasons.map((x) => (x.id === record.id ? record : x)) : [...s.seasons, record] }))
}

/** Read every season, archived ones too, connected — once per page load and on "Try again". */
export async function loadSeasons() {
  if (!CONNECTED || getState().sync.seasons?.status === 'loading') return
  setSync('loading')
  const list = await get('/v2/admin/seasons')
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.seasons
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent the seasons in a shape this console doesn’t read.')
  commit((s) => ({ ...s, seasons: rows.map(seasonFromApi), sync: { ...s.sync, seasons: { status: 'ready', error: null } } }))
}

/**
 * Add a season (no id) or save changes to one.
 *
 * @param {string | null} id
 * @param {SeasonInput} input
 * @param {string | null} [openedAt] the `updatedAt` the editor opened
 * @returns {Promise<SaveResult>}
 */
export async function saveSeason(id, input, openedAt = null) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const current = id ? s.seasons.find((x) => x.id === id) : null
  if (id && !current) return fail('This season no longer exists.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  const ranges = [...input.ranges].sort((a, b) => a.from.localeCompare(b.from))
  const code = input.code?.trim() || null
  const draft = { id: id ?? '__new__', name: input.name.trim(), code, layer: input.layer, priority: input.priority, status: current?.status ?? 'active', ranges }
  const problem = seasonProblem(s.seasons, draft)
  if (problem) return fail(problem)

  if (CONNECTED) {
    if (ranges.length !== 1) return fail('The booking service keeps one date range per season.')
    if (current?.code && !code) return fail('The code can’t be removed once it’s set — change it instead.')
    const body = { name: draft.name, code, starts_on: ranges[0].from, ends_on: ranges[0].to, priority: input.priority ?? 0 }
    /** @type {Record<string, unknown>} */
    const was = current ? { name: current.name, code: current.code, starts_on: current.ranges[0]?.from, ends_on: current.ranges[0]?.to, priority: current.priority } : {}
    const changes = Object.fromEntries(Object.entries(body).filter(([key, value]) => value !== was[key]))
    if (current && !Object.keys(changes).length) return { ok: true, id: current.id }
    const saved = current ? await patch(`/v2/admin/seasons/${current.id}`, changes) : await post('/v2/admin/seasons', { ...body, code: code ?? undefined })
    if (!saved.ok) return saved
    keep(seasonFromApi(saved.data))
    return { ok: true, id: saved.data.id }
  }

  const at = clockNow()
  if (!current) {
    const newId_ = uniqueId(slug(draft.name), s.seasons.map((x) => x.id))
    const record = {
      id: newId_, name: draft.name, code, priority: input.priority, layer: input.layer, tone: input.tone, ranges, note: input.note.trim(), status: 'active',
      updatedAt: at, audit: [entry(s, `Season created · ${ranges.map(rangeLabel).join(', ')}`)],
    }
    commit((st) => ({ ...st, seasons: [...st.seasons, record] }))
    return { ok: true, id: newId_ }
  }
  const moved = JSON.stringify(current.ranges) !== JSON.stringify(ranges)
  keep({
    ...current,
    name: draft.name,
    code,
    priority: input.priority,
    layer: input.layer,
    tone: input.tone,
    ranges,
    note: input.note.trim(),
    updatedAt: at,
    audit: [...current.audit, entry(s, moved ? `Dates changed · ${ranges.map(rangeLabel).join(', ')}` : 'Season details updated')],
  })
  return { ok: true, id: current.id }
}

/**
 * Archive a season, or restore one. Archived, it prices nothing — rate-card
 * rules that name it stop applying. Restoring is held to the overlap rule,
 * as the API holds it.
 *
 * @param {string} id
 * @param {boolean} archived
 * @returns {Promise<SaveResult>}
 */
export async function setSeasonArchived(id, archived) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const season = s.seasons.find((x) => x.id === id)
  if (!season) return fail('This season no longer exists.')
  const status = archived ? 'archived' : 'active'
  if (season.status === status) return { ok: true, id }
  if (!archived) {
    const problem = seasonProblem(s.seasons, { ...season, status: 'active' })
    if (problem) return fail(problem)
  }
  // The booking service drops an archived season's dates but keeps the rules that name it — they'd then price every date.
  const used = archived && CONNECTED ? seasonUsage(s.rateCards, id) : []
  if (used.length) {
    return fail(`${listJoin(used.map((u) => cardLabel(u.card)))} price${used.length === 1 ? 's' : ''} by ${season.name}. Archived, its rules there would apply on every date — archive or replace ${used.length === 1 ? 'that card' : 'those cards'} first.`)
  }

  if (CONNECTED) {
    const saved = await patch(`/v2/admin/seasons/${id}`, { status })
    if (!saved.ok) return saved
    keep(seasonFromApi(saved.data))
    return { ok: true, id }
  }
  keep({ ...season, status, updatedAt: clockNow(), audit: [...season.audit, entry(s, archived ? 'Season archived' : 'Season restored')] })
  return { ok: true, id }
}

/**
 * Delete a season nothing prices by — made by mistake. Refused while a rate
 * card's rule names it; archive it instead (`setSeasonArchived`).
 *
 * Connected, the API also refuses while a fleet runs on it or a stored quote
 * was priced by it (`PRICING_CONFLICT`), and says so.
 *
 * @param {string} id
 * @returns {Promise<SaveResult & { conflict?: boolean }>}
 */
export async function deleteSeason(id) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const season = s.seasons.find((x) => x.id === id)
  if (!season) return fail('This season no longer exists.')
  if (CONNECTED) {
    const gone = await deleteRow(`/v2/admin/seasons/${id}`)
    if (!gone.ok) return gone
    commit((st) => ({ ...st, seasons: st.seasons.filter((x) => x.id !== id) }))
    return { ok: true }
  }
  const used = seasonUsage(s.rateCards, id)
  if (used.length) {
    return { ok: false, conflict: true, error: `${listJoin(used.map((u) => cardLabel(u.card)))} price${used.length === 1 ? 's' : ''} by ${season.name}. Remove those rules first, or archive it instead.` }
  }
  commit((st) => ({ ...st, seasons: st.seasons.filter((x) => x.id !== id) }))
  return { ok: true }
}
