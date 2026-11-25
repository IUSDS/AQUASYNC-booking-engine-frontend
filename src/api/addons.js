import { clockNow, commit, getState } from './store'
import { fail } from './audit'
import { del, get, patch, post } from './http'
import { CONNECTED } from './source'
import { ADDON_STATUS, ARCHIVE_INSTEAD, addonDeleteProblem, addonProblem, nextAddonStatuses } from '../domain/addons'
import { refusalSentence } from '../domain/removal'
import { money } from '../domain/money'
import { apiInstant } from '../domain/time'
import { listJoin } from '../lib/text'
import { slug, uniqueId } from '../lib/ids'

/**
 * The add-on catalog's actions (SDD §5.9) — the Booking Engine's
 * `/v2/admin/catalog/add-ons` when the console is connected (api/source.js),
 * the store when it isn't. Offering an add-on on a tour type is the tour
 * type's business (api/tourTypes.js).
 *
 * A save sends only what changed, and the record the API sends back is what
 * the store keeps. Taking an add-on off sale tells you which tour types stop
 * offering it — they keep it attached, so it comes back when it's active.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['addons'][number]} Addon
 * @typedef {import('../domain/addons').AddonInput} AddonInput
 * @typedef {import('./audit').Result & { id?: string, warning?: string }} SaveResult
 */

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, addOns: { status, error } } }))
}

/** @param {Addon} record */
function keep(record) {
  commit((s) => ({ ...s, addons: s.addons.some((a) => a.id === record.id) ? s.addons.map((a) => (a.id === record.id ? record : a)) : [...s.addons, record] }))
}

/** An add-on as the store keeps it. The API counts no units per add-on, so each takes one. @param {any} a @returns {Addon} */
const addonFromApi = (a) => ({
  id: a.id,
  name: a.name,
  description: a.description ?? '',
  category: a.category ?? '',
  price: money(a.price_cents ?? 0, a.currency ?? 'usd'),
  basis: a.price_basis ?? 'flat',
  taxable: a.taxable ?? true,
  minQuantity: a.min_quantity ?? 0,
  maxQuantity: a.max_quantity ?? null,
  leadMinutes: a.lead_time_minutes ?? 0,
  extendsMinutes: a.extends_duration_minutes ?? 0,
  resourceId: a.resource_id ?? null,
  unitsPer: 1,
  sortOrder: a.sort_order ?? 0,
  status: a.status ?? 'draft',
  createdAt: apiInstant(a.created_at),
  updatedAt: apiInstant(a.updated_at),
})

/**
 * What a save sends. Text that's cleared goes as empty — the API skips a
 * null, so an empty string is how a description is taken away.
 *
 * @param {AddonInput} x
 */
const addonToApi = (x) => ({
  name: x.name,
  description: x.description,
  category: x.category,
  price_cents: x.price.amount_cents,
  price_basis: x.basis,
  taxable: x.taxable,
  min_quantity: x.minQuantity,
  max_quantity: x.maxQuantity,
  lead_time_minutes: x.leadMinutes,
  extends_duration_minutes: x.extendsMinutes,
  resource_id: x.resourceId,
})

/** @param {AddonInput} raw @returns {AddonInput} */
const clean = (raw) => ({ ...raw, name: raw.name.trim(), description: raw.description.trim(), category: raw.category.trim(), resourceId: raw.resourceId || null })

/**
 * Read the catalog from the API, connected — once per page load and again on
 * "Try again".
 */
export async function loadAddOns() {
  if (!CONNECTED || getState().sync.addOns?.status === 'loading') return
  setSync('loading')
  const list = await get('/v2/admin/catalog/add-ons')
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.add_ons
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent the add-ons in a shape this console doesn’t read.')
  commit((s) => ({ ...s, addons: rows.map(addonFromApi), sync: { ...s.sync, addOns: { status: 'ready', error: null } } }))
}

/**
 * Create an add-on (no id) — as a draft, so a half-entered one can't reach a
 * quote — or save changes to one.
 *
 * @param {string | null} id
 * @param {AddonInput} raw
 * @returns {Promise<SaveResult>}
 */
export async function saveAddOn(id, raw) {
  const s = getState()
  const before = id ? (s.addons.find((a) => a.id === id) ?? null) : null
  if (id && !before) return fail('This add-on no longer exists.')
  const input = clean(raw)
  const problem = addonProblem(s, input, before)
  if (problem) return fail(problem)

  const body = addonToApi(input)
  /** @type {Record<string, unknown>} */
  const was = before ? addonToApi(/** @type {AddonInput} */ (/** @type {unknown} */ (before))) : {}
  const changes = before ? Object.fromEntries(Object.entries(body).filter(([key, value]) => value !== was[key])) : body
  const unitsChanged = before && input.unitsPer !== before.unitsPer
  if (before && !Object.keys(changes).length && !unitsChanged) return { ok: true, id: before.id }

  if (CONNECTED) {
    const saved = before
      ? await patch(`/v2/admin/catalog/add-ons/${before.id}`, changes)
      : await post('/v2/admin/catalog/add-ons', { ...body, description: input.description || null, category: input.category || null, status: 'draft' })
    if (!saved.ok) return saved
    keep(addonFromApi(saved.data))
    return { ok: true, id: saved.data.id }
  }

  const now = clockNow()
  const record = before
    ? { ...before, ...input, updatedAt: now }
    : {
        ...input,
        id: uniqueId(slug(input.name), s.addons.map((a) => a.id)),
        sortOrder: Math.max(0, ...s.addons.map((a) => a.sortOrder ?? 0)) + 1,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      }
  keep(/** @type {Addon} */ (record))
  return { ok: true, id: record.id }
}

/**
 * Put an add-on on sale, take it off, or archive it. Off sale, the tour
 * types that offer it stop selling it; they keep it attached, so making it
 * active again puts it back on every one.
 *
 * @param {string} id
 * @param {keyof typeof ADDON_STATUS} status
 * @returns {Promise<SaveResult>}
 */
export async function setAddOnStatus(id, status) {
  const s = getState()
  const before = s.addons.find((a) => a.id === id)
  if (!before) return fail('This add-on no longer exists.')
  if (!nextAddonStatuses(before.status).includes(status)) return fail(`${before.name} can’t move from ${ADDON_STATUS[/** @type {keyof typeof ADDON_STATUS} */ (before.status)]} to ${ADDON_STATUS[status]}.`)

  if (CONNECTED) {
    const saved = await patch(`/v2/admin/catalog/add-ons/${id}`, { status })
    if (!saved.ok) return saved
    keep(addonFromApi(saved.data))
    return { ok: true, id, warning: typeof saved.data.warning === 'string' ? saved.data.warning : undefined }
  }

  keep({ ...before, status, updatedAt: clockNow() })
  const offering = before.status === 'active' ? s.experiences.filter((x) => x.addons.some((l) => l.addonId === id)) : []
  return { ok: true, id, warning: offering.length ? `${listJoin(offering.map((x) => x.name))} stop${offering.length === 1 ? 's' : ''} offering it until it’s active again.` : undefined }
}

/**
 * Delete a draft add-on nothing offers or quoted
 * (`DELETE /v2/admin/catalog/add-ons/{id}`, connected) — one made by
 * mistake. Once an experience has offered it, even if it no longer does, it
 * explains old invoice lines and is archived instead.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function deleteAddOn(id) {
  const s = getState()
  const a = s.addons.find((x) => x.id === id)
  if (!a) return fail('This add-on no longer exists.')
  const problem = addonDeleteProblem(s, id)
  if (problem) return fail(problem)

  if (CONNECTED) {
    const gone = await del(`/v2/admin/catalog/add-ons/${id}`)
    // Already gone — deleted from another screen — is what was wanted.
    if (!gone.ok && gone.code !== 'NOT_FOUND') {
      const statusLabel = (/** @type {string} */ st) => ADDON_STATUS[/** @type {keyof typeof ADDON_STATUS} */ (st)] ?? st
      return { ...gone, error: refusalSentence(gone, { name: a.name, noun: 'add-on', instead: ARCHIVE_INSTEAD, statusLabel }) }
    }
  }
  commit((st) => ({ ...st, addons: st.addons.filter((x) => x.id !== id) }))
  return { ok: true, id }
}
