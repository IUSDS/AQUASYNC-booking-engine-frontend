import { clockNow, commit, getState } from './store'
import { actorName, entry, fail } from './audit'
import { get, patch, post } from './http'
import { deleteRow } from './deleting'
import { CONNECTED } from './source'
import { OWNER_ONLY, STALE, isOwner } from './pricing'
import { money } from '../domain/money'
import { POLICY_KINDS, nextVersion, policyProblem, tierHours } from '../domain/policy'
import { apiInstant } from '../domain/time'
import { slug, uniqueId } from '../lib/ids'

/**
 * The policy library (PRD §11.3 Screen 17) — owner only. The Booking
 * Engine's `/v2/admin/cancellation-policies` and `/deposit-policies` when the
 * console is connected (api/source.js), the store when it isn't.
 *
 * The sample workspace versions every policy: publishing keeps the version
 * it replaces in the history, with a note saying why. Connected, the API
 * numbers a cancellation policy's versions itself — a new ladder is a new
 * version — and keeps no history, change notes or weather library; each
 * cancellation policy says what a weather cancellation gets instead. A
 * deposit policy has no version at all.
 *
 * Either way a policy in use is archived, not deleted: it stays on whatever
 * already sells under it, and can't be newly chosen. One nothing ever used —
 * made by mistake — can be deleted.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {keyof typeof POLICY_KINDS} Kind
 * @typedef {import('./audit').Result & { id?: string, version?: string, publishedAt?: string }} SaveResult
 */

/** The fields of each kind that make a version. */
const POLICY_FIELDS = {
  cancellation: ['name', 'summary', 'displayText', 'tiers', 'freeRebookDays', 'rebookFee'],
  deposit: ['name', 'summary', 'type', 'percent', 'amount', 'stages', 'balanceDaysBefore', 'refundable'],
  weather: ['name', 'summary', 'decisionHours', 'offers', 'captainDecides'],
}

/** Where each kind lives on the API, and the list its rows come back in. */
const PATHS = {
  cancellation: { path: '/v2/admin/cancellation-policies', list: 'cancellation_policies' },
  deposit: { path: '/v2/admin/deposit-policies', list: 'deposit_policies' },
}

/** The parts of a record the API doesn't have, as a policy from it carries them. */
const LIBRARY_ONLY = { summary: '', publishedBy: '', history: [], audit: [] }

/** @param {any} p */
const cancellationFromApi = (p) => ({
  id: p.id,
  name: p.name,
  code: p.code ?? null,
  version: String(p.version ?? 1),
  displayText: p.display_text ?? '',
  tiers: (p.tiers ?? [])
    .map((/** @type {any} */ t) => ({ minHours: tierHours(t), refundPercent: Number(t.refund_percent), fee: money(t.fee_cents ?? 0), appliesTo: t.applies_to ?? 'total' }))
    .sort((/** @type {{ minHours: number }} */ a, /** @type {{ minHours: number }} */ b) => b.minHours - a.minHours),
  freeRebookDays: 0,
  rebookFee: money(0),
  weatherTreatment: p.weather_treatment ?? 'full_refund',
  status: p.status ?? 'active',
  publishedAt: apiInstant(p.updated_at),
  ...LIBRARY_ONLY,
})

/** @param {any} p */
const depositFromApi = (p) => ({
  id: p.id,
  name: p.name,
  code: p.code ?? null,
  version: '',
  type: p.deposit_type ?? 'none',
  percent: p.percent === null || p.percent === undefined ? null : Number(p.percent),
  amount: p.amount_cents === null || p.amount_cents === undefined ? null : money(p.amount_cents),
  stages: [],
  balanceDaysBefore: p.balance_due_days_before ?? null,
  refundable: p.is_refundable ?? true,
  status: p.status ?? 'active',
  publishedAt: apiInstant(p.updated_at),
  ...LIBRARY_ONLY,
})

/** What a save sends, field by field, so only the changed ones go. @param {Kind} kind @param {any} x */
function toApi(kind, x) {
  if (kind === 'cancellation') {
    return {
      name: x.name,
      display_text: x.displayText ?? '',
      weather_treatment: x.weatherTreatment,
      tiers: x.tiers.map((/** @type {any} */ t) => ({ days_before_start: t.minHours / 24, refund_percent: t.refundPercent, fee_cents: t.fee?.amount_cents ?? 0, applies_to: t.appliesTo ?? 'total' })),
    }
  }
  return {
    name: x.name,
    deposit_type: x.type,
    percent: x.type === 'percent' ? x.percent : null,
    amount_cents: x.type === 'fixed' ? (x.amount?.amount_cents ?? null) : null,
    is_refundable: x.refundable,
    balance_due_days_before: x.type === 'full' ? null : x.balanceDaysBefore,
  }
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, policies: { status, error } } }))
}

/** @param {Kind} kind @param {any} record */
function keep(kind, record) {
  const key = /** @type {'cancellationPolicies'|'depositPolicies'|'weatherPolicies'} */ (POLICY_KINDS[kind].collection)
  commit((s) => {
    const list = /** @type {any[]} */ (s[key])
    return { ...s, [key]: list.some((p) => p.id === record.id) ? list.map((p) => (p.id === record.id ? record : p)) : [...list, record] }
  })
}

/**
 * Read the deposit and cancellation policies, connected — once per page load
 * and on "Try again". The list leaves out a cancellation policy's ladder, so
 * each is read on its own as well.
 */
export async function loadPolicies() {
  if (!CONNECTED || getState().sync.policies?.status === 'loading') return
  setSync('loading')
  const [deposits, cancellations] = await Promise.all([get(PATHS.deposit.path), get(PATHS.cancellation.path)])
  for (const r of [deposits, cancellations]) if (!r.ok) return setSync('error', r.error)
  const depositRows = deposits.ok ? deposits.data?.deposit_policies : null
  const cancellationRows = cancellations.ok ? cancellations.data?.cancellation_policies : null
  if (!Array.isArray(depositRows) || !Array.isArray(cancellationRows)) return setSync('error', 'The booking service sent the policies in a shape this console doesn’t read.')
  const full = await Promise.all(cancellationRows.map((/** @type {any} */ p) => get(`${PATHS.cancellation.path}/${p.id}`)))
  const failed = full.find((r) => !r.ok)
  if (failed && !failed.ok) return setSync('error', failed.error)
  commit((s) => ({
    ...s,
    depositPolicies: depositRows.map(depositFromApi),
    cancellationPolicies: full.map((r) => cancellationFromApi(/** @type {any} */ (r).data)),
    sync: { ...s.sync, policies: { status: 'ready', error: null } },
  }))
}

/**
 * Save a policy: a new one, or the next version of one (PRD Screen 17).
 * Bookings that agreed to it keep their copy either way.
 *
 * On the sample workspace a change publishes a new version, the one it
 * replaces moves into the history, and `note` says why. Connected, the
 * API numbers versions itself and keeps no note.
 *
 * @param {Kind} kind
 * @param {string | null} id
 * @param {Record<string, any>} input
 * @param {{ note: string, openedAt?: string | null }} meta
 * @returns {Promise<SaveResult>}
 */
export async function savePolicy(kind, id, input, { note, openedAt = null }) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const key = /** @type {'cancellationPolicies'|'depositPolicies'|'weatherPolicies'} */ (POLICY_KINDS[kind].collection)
  const list = /** @type {any[]} */ (s[key])
  const current = id ? list.find((p) => p.id === id) : null
  if (id && !current) return fail('This policy no longer exists.')
  if (current && openedAt && current.publishedAt !== openedAt) return fail(STALE)
  const problem = policyProblem(kind, input)
  if (problem) return fail(problem)
  if (list.some((p) => p.id !== id && p.status !== 'archived' && p.name.trim().toLowerCase() === input.name.trim().toLowerCase())) return fail(`There is already a policy called “${input.name.trim()}”.`)
  // The API can't turn one kind of deposit into another; neither does the sample workspace.
  if (kind === 'deposit' && current && current.type !== input.type) return fail('A deposit’s type can’t change once it’s created. Make a new policy with the other type instead.')

  const fields = Object.fromEntries(POLICY_FIELDS[kind].map((f) => [f, typeof input[f] === 'string' ? input[f].trim() : structuredClone(input[f])]))
  if (kind === 'deposit' && fields.type === 'full') Object.assign(fields, { stages: [], balanceDaysBefore: null, percent: null, amount: null })
  if (kind === 'deposit' && fields.type !== 'percent') fields.percent = null
  if (kind === 'deposit' && fields.type !== 'fixed') fields.amount = null
  if (kind === 'cancellation') fields.tiers = [...fields.tiers].sort((a, b) => b.minHours - a.minHours)

  if (CONNECTED) {
    if (kind === 'weather') return fail('Weather terms are part of each cancellation policy on the booking service.')
    if (kind === 'cancellation' && fields.tiers.some((/** @type {{ minHours: number }} */ t) => t.minHours % 24)) return fail('Each step starts a whole number of days before departure.')
    if (kind === 'deposit' && current && current.balanceDaysBefore !== null && fields.balanceDaysBefore === null && fields.type !== 'full') {
      return fail('When the balance is due can’t be cleared once it’s set — change the number of days instead.')
    }
    const path = PATHS[kind].path
    const body = toApi(kind, { ...fields, weatherTreatment: input.weatherTreatment })
    /** @type {Record<string, unknown>} */
    const was = current ? toApi(kind, current) : {}
    const changes = Object.fromEntries(Object.entries(body).filter(([k, value]) => JSON.stringify(value) !== JSON.stringify(was[k])))
    if (current && !Object.keys(changes).length) return { ok: true, id: current.id, version: current.version, publishedAt: current.publishedAt }
    const saved = current ? await patch(`${path}/${current.id}`, changes) : await post(path, body)
    if (!saved.ok) return saved
    const record = kind === 'cancellation' ? cancellationFromApi(saved.data) : depositFromApi(saved.data)
    keep(kind, record)
    return { ok: true, id: record.id, version: record.version, publishedAt: record.publishedAt ?? undefined }
  }

  const at = clockNow()
  const actor = actorName(s)
  if (!current) {
    const newId_ = uniqueId(slug(fields.name), list.map((p) => p.id))
    const record = { id: newId_, ...fields, code: null, status: 'active', version: '1.0', publishedAt: at, publishedBy: actor, history: [], audit: [entry(s, 'Published v1.0', note.trim() || undefined)] }
    keep(kind, record)
    return { ok: true, id: newId_, version: '1.0', publishedAt: at }
  }
  const unchanged = POLICY_FIELDS[kind].every((f) => JSON.stringify(current[f] ?? null) === JSON.stringify(fields[f] ?? null))
  if (unchanged) return { ok: true, id: current.id, version: current.version, publishedAt: current.publishedAt }
  if (!note.trim()) return fail('Say what changed — it’s kept with the old version so anyone can see why.')
  const version = nextVersion(current.version)
  const previous = { version: current.version, publishedAt: current.publishedAt, publishedBy: current.publishedBy, ...Object.fromEntries(POLICY_FIELDS[kind].map((f) => [f, current[f]])), note: note.trim() }
  keep(kind, { ...current, ...fields, version, publishedAt: at, publishedBy: actor, history: [previous, ...current.history], audit: [...current.audit, entry(s, `Published v${version}`, note.trim())] })
  return { ok: true, id: current.id, version, publishedAt: at }
}

/**
 * Archive a policy, or bring one back. Archived, it stays in force on the
 * tour types and offerings that already sell under it, but can't be newly
 * chosen.
 *
 * @param {Kind} kind
 * @param {string} id
 * @param {boolean} archived
 * @returns {Promise<SaveResult>}
 */
export async function setPolicyArchived(kind, id, archived) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const list = /** @type {any[]} */ (s[/** @type {'cancellationPolicies'} */ (POLICY_KINDS[kind].collection)])
  const current = list.find((p) => p.id === id)
  if (!current) return fail('This policy no longer exists.')
  const status = archived ? 'archived' : 'active'
  if (current.status === status) return { ok: true, id }

  if (CONNECTED) {
    if (kind === 'weather') return fail('Weather terms are part of each cancellation policy on the booking service.')
    const saved = await patch(`${PATHS[kind].path}/${id}`, { status })
    if (!saved.ok) return saved
    keep(kind, kind === 'cancellation' ? cancellationFromApi(saved.data) : depositFromApi(saved.data))
    return { ok: true, id }
  }
  keep(kind, { ...current, status, audit: [...current.audit, entry(s, archived ? 'Archived' : 'Restored')] })
  return { ok: true, id }
}

/**
 * Delete a policy made by mistake. Refused while a tour type or offering
 * sells under it, or any booking agreed to it — a booking keeps the terms it
 * was taken under. Archive it instead (`setPolicyArchived`). A cancellation
 * policy's refund tiers go with it.
 *
 * Connected, the API also refuses for a stored quote or the company default
 * (`PRICING_CONFLICT`, with counts). Weather terms live inside each
 * cancellation policy there, so they have nothing of their own to delete.
 *
 * @param {Kind} kind
 * @param {string} id
 * @returns {Promise<SaveResult & { conflict?: boolean }>}
 */
export async function deletePolicy(kind, id) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const collection = /** @type {'cancellationPolicies'} */ (POLICY_KINDS[kind].collection)
  const current = /** @type {any[]} */ (s[collection]).find((p) => p.id === id)
  if (!current) return fail('This policy no longer exists.')
  const drop = () => commit((st) => ({ ...st, [collection]: /** @type {any[]} */ (st[collection]).filter((p) => p.id !== id) }))
  if (CONNECTED) {
    if (kind === 'weather') return fail('Weather terms are part of each cancellation policy on the booking service.')
    const gone = await deleteRow(`${PATHS[kind].path}/${id}`)
    if (!gone.ok) return gone
    drop()
    return { ok: true }
  }
  const field = `${kind}PolicyId`
  const tourTypes = s.experiences.filter((x) => /** @type {any} */ (x)[field] === id).length
  const offerings = s.offerings.filter((o) => /** @type {any} */ (o)[field] === id).length
  const bookings = s.bookings.filter((b) => /** @type {any} */ (b).terms?.[kind]?.id === id).length
  if (tourTypes || offerings || bookings) {
    const counts = [
      tourTypes && `${tourTypes} tour type${tourTypes === 1 ? '' : 's'}`,
      offerings && `${offerings} offering${offerings === 1 ? '' : 's'}`,
      bookings && `${bookings} booking${bookings === 1 ? '' : 's'}`,
    ]
      .filter(Boolean)
      .join(', ')
    return { ok: false, conflict: true, error: `This policy is still in use: ${counts}. Archive it instead; whatever it’s on keeps it.` }
  }
  drop()
  return { ok: true }
}
