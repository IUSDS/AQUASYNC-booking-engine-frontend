import { clockNow, commit, getState } from './store'
import { entry, fail } from './audit'
import { get, patch, post } from './http'
import { deleteRow } from './deleting'
import { CONNECTED, canStore } from './source'
import { OWNER_ONLY, STALE, isOwner } from './pricing'
import { money } from '../domain/money'
import { FEE_LINES, FEE_PER } from '../domain/charges'
import { lookup } from '../domain/bookings'
import { slug, uniqueId } from '../lib/ids'

/**
 * Fees, taxes and discounts (PRD §11.3 Screen 16) — owner only. The Booking
 * Engine's `/v2/admin/fees`, `/taxes` and `/discounts` when the console is
 * connected (api/source.js), the store when it isn't.
 *
 * Connected, the API's rules hold and are checked first: a fee, tax or
 * discount names one tour type or one offering, or the whole company, and
 * that can't change once it's made; neither can whether it's a fixed amount
 * or a percentage; a date, limit or code once set can be changed but not
 * cleared. Pausing is the API's archive, and resuming its restore. Nothing
 * here touches a booking already made.
 *
 * A rule that has priced nothing — no quote or booking in its reach since it
 * was made — can be deleted. A booking keeps its price lines but not the rule
 * behind each, so once anything in reach has been sold the rule is paused
 * instead.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result & { id?: string }} SaveResult
 * @typedef {import('../domain/charges').FeeRule} FeeRule
 * @typedef {import('../domain/charges').TaxRule} TaxRule
 * @typedef {import('../domain/charges').Discount} Discount
 * @typedef {import('../domain/charges').RuleScope} RuleScope
 */

const isCount = (/** @type {unknown} */ n, min = 0) => Number.isInteger(n) && /** @type {number} */ (n) >= min
const isDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)

/**
 * @template {{ id: string }} T
 * @param {'feeRules'|'taxRules'|'discounts'} key
 * @param {T} record
 */
function keep(key, record) {
  commit((s) => {
    const list = /** @type {{ id: string }[]} */ (s[key])
    return { ...s, [key]: list.some((r) => r.id === record.id) ? list.map((r) => (r.id === record.id ? record : r)) : [...list, record] }
  })
}

/**
 * @template {{ id: string }} T
 * @param {'feeRules'|'taxRules'|'discounts'} key
 * @param {string} id
 * @param {(record: T, s: State) => T} update
 */
function updateIn(key, id, update) {
  commit((s) => ({ ...s, [key]: /** @type {T[]} */ (/** @type {unknown} */ (s[key])).map((r) => (r.id === id ? update(r, s) : r)) }))
}

/** @param {State} s @param {RuleScope} scope */
function scopeProblem(s, scope) {
  if (scope.kind === 'company') return null
  if (!scope.ids.length) return scope.kind === 'experience' ? 'Pick at least one tour type, or apply it to every trip.' : 'Pick at least one offering, or apply it to every trip.'
  const l = lookup(s)
  const known = scope.kind === 'experience' ? (/** @type {string} */ i) => l.experiences.has(i) : (/** @type {string} */ i) => l.resolvedOfferings.has(i)
  return scope.ids.every(known) ? null : 'One of the chosen items no longer exists.'
}

/**
 * The API's rules for a fee's or tax's scope and dates, connected: one item
 * at most, fixed once made, and dates that can't be cleared.
 *
 * @param {'fee' | 'tax'} noun
 * @param {{ scope: RuleScope, validFrom: string | null, validTo: string | null }} input
 * @param {{ scope: RuleScope, validFrom: string | null, validTo: string | null } | null} current
 */
function connectedProblem(noun, input, current) {
  if (input.scope.kind !== 'company' && input.scope.ids.length > 1) return `The booking service ties a ${noun} to one tour type or one offering — or to every trip.`
  if (current && JSON.stringify(scopeToApi(current.scope)) !== JSON.stringify(scopeToApi(input.scope))) return `A ${noun}’s scope can’t change once it’s made. Pause this one and add another for the other scope.`
  if (current?.validFrom && !input.validFrom) return 'The first date can’t be cleared once it’s set — change it instead.'
  if (current?.validTo && !input.validTo) return 'The last date can’t be cleared once it’s set — change it instead.'
  return null
}

/** @param {{ validFrom: string | null, validTo: string | null }} input */
function datesProblem(input) {
  if (input.validFrom && !isDate(input.validFrom)) return 'Choose a real first date, or leave it blank.'
  if (input.validTo && !isDate(input.validTo)) return 'Choose a real last date, or leave it blank.'
  if (input.validFrom && input.validTo && input.validTo < input.validFrom) return 'It ends before it starts.'
  return null
}

/** Only the entries of `body` that differ from `was`. @param {Record<string, unknown>} body @param {Record<string, unknown>} was */
const changed = (body, was) => Object.fromEntries(Object.entries(body).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k])))

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

/** @param {any} r @returns {RuleScope} */
const scopeFromApi = (r) =>
  r.scope_type === 'tour_type' ? { kind: 'experience', ids: [r.scope_id] } : r.scope_type === 'offering' ? { kind: 'offering', ids: [r.scope_id] } : { kind: 'company' }

/** @param {RuleScope} scope */
const scopeToApi = (scope) =>
  scope.kind === 'company' ? { scope_type: 'company', scope_id: null } : { scope_type: scope.kind === 'experience' ? 'tour_type' : 'offering', scope_id: scope.ids[0] ?? null }

/** A fee's basis on the API, and back. Per charter and flat both charge once. */
const PER_OUT = { booking: 'per_charter', person: 'per_person', hour: 'per_hour' }
/** @param {string} basis @returns {FeeRule['per']} */
const perIn = (basis) => (basis === 'per_person' ? 'person' : basis === 'per_hour' ? 'hour' : 'booking')

const number = (/** @type {unknown} */ v) => (v === null || v === undefined ? null : Number(v))
const cents = (/** @type {unknown} */ v) => (v === null || v === undefined ? null : money(Number(v)))
const status = (/** @type {string} */ s) => /** @type {'active'|'paused'} */ (s === 'archived' ? 'paused' : 'active')

/** @param {any} f @returns {FeeRule} */
const feeFromApi = (f) => ({
  id: f.id,
  name: f.name,
  code: f.code ?? null,
  line: 'fee',
  calc: f.calculation === 'percent' ? 'percent' : 'fixed',
  percent: number(f.percent),
  amount: cents(f.amount_cents),
  per: perIn(f.basis),
  taxable: f.taxable ?? true,
  scope: scopeFromApi(f),
  mode: 'any',
  validFrom: f.effective_from ?? null,
  validTo: f.effective_to ?? null,
  sortOrder: f.sort_order ?? 0,
  status: status(f.status),
  note: '',
  updatedAt: f.updated_at,
  audit: [],
})

/** @param {any} t @returns {TaxRule} */
const taxFromApi = (t) => ({
  id: t.id,
  name: t.name,
  code: t.code ?? null,
  jurisdiction: t.jurisdiction ?? '',
  percent: Number(t.percent),
  treatment: t.is_inclusive ? 'inclusive' : 'additive',
  appliesTo: { charter: Boolean(t.applies_to_base), addons: Boolean(t.applies_to_addons), fees: Boolean(t.applies_to_fees), gratuity: Boolean(t.applies_to_gratuity) },
  order: t.sort_order ?? 0,
  compound: Boolean(t.is_compound),
  scope: scopeFromApi(t),
  validFrom: t.effective_from ?? null,
  validTo: t.effective_to ?? null,
  status: status(t.status),
  updatedAt: t.updated_at,
  audit: [],
})

/** @param {any} d @returns {Discount} */
const discountFromApi = (d) => ({
  id: d.id,
  code: d.is_automatic ? null : (d.code ?? null),
  name: d.name,
  calc: d.calculation === 'fixed' ? 'fixed' : 'percent',
  percent: number(d.percent),
  amount: cents(d.amount_cents),
  validFrom: d.valid_from ?? null,
  validTo: d.valid_to ?? null,
  days: null,
  minLeadDays: null,
  usageLimit: d.max_redemptions ?? null,
  perCustomerLimit: d.max_per_customer ?? null,
  scope: Array.isArray(d.tour_type_ids) && d.tour_type_ids.length ? { kind: 'experience', ids: d.tour_type_ids } : { kind: 'company' },
  stacks: Boolean(d.stackable),
  timesRedeemed: d.times_redeemed ?? 0,
  status: status(d.status),
  note: '',
  updatedAt: d.updated_at,
  audit: [],
})

/** @param {'charges' | 'discounts'} module @param {'idle' | 'loading' | 'ready' | 'error'} state @param {string | null} [error] */
function setSync(module, state, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, [module]: { status: state, error } } }))
}

/** Read the fees and taxes, connected — once per page load and on "Try again". */
export async function loadCharges() {
  if (!CONNECTED || getState().sync.charges?.status === 'loading') return
  setSync('charges', 'loading')
  const [fees, taxes] = await Promise.all([get('/v2/admin/fees'), get('/v2/admin/taxes')])
  for (const r of [fees, taxes]) if (!r.ok) return setSync('charges', 'error', r.error)
  const feeRows = fees.ok ? fees.data?.fees : null
  const taxRows = taxes.ok ? taxes.data?.taxes : null
  if (!Array.isArray(feeRows) || !Array.isArray(taxRows)) return setSync('charges', 'error', 'The booking service sent the fees and taxes in a shape this console doesn’t read.')
  commit((s) => ({ ...s, feeRules: feeRows.map(feeFromApi), taxRules: taxRows.map(taxFromApi), sync: { ...s.sync, charges: { status: 'ready', error: null } } }))
}

/** Read the discounts, connected — once per page load and on "Try again". */
export async function loadDiscounts() {
  if (!CONNECTED || getState().sync.discounts?.status === 'loading') return
  setSync('discounts', 'loading')
  const list = await get('/v2/admin/discounts')
  if (!list.ok) return setSync('discounts', 'error', list.error)
  const rows = list.data?.discounts
  if (!Array.isArray(rows)) return setSync('discounts', 'error', 'The booking service sent the discounts in a shape this console doesn’t read.')
  commit((s) => ({ ...s, discounts: rows.map(discountFromApi), sync: { ...s.sync, discounts: { status: 'ready', error: null } } }))
}

/* ---------------------------------------------------------------------------
   Fees and taxes
--------------------------------------------------------------------------- */

/**
 * Add a fee (no id) or save changes to one.
 *
 * @param {string | null} id
 * @param {Omit<FeeRule, 'id' | 'status' | 'updatedAt' | 'audit'>} input
 * @param {string | null} [openedAt]
 * @returns {Promise<SaveResult>}
 */
export async function saveFee(id, input, openedAt = null) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const current = id ? s.feeRules.find((f) => f.id === id) : null
  if (id && !current) return fail('This fee no longer exists.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  if (!input.name.trim()) return fail('Name the fee as the customer will see it.')
  if (input.name.trim().length > 255) return fail('Keep the name under 255 characters.')
  if (!FEE_LINES[input.line]) return fail('Choose whether it shows as a surcharge or a fee.')
  if (input.calc === 'percent') {
    if (!(Number(input.percent) > 0 && Number(input.percent) <= 50)) return fail('A percentage fee is between 0.1% and 50%.')
  } else if (!(input.amount && input.amount.amount_cents > 0)) return fail('Enter the fee amount.')
  if (!FEE_PER[input.per]) return fail('Choose how the fee is charged.')
  if (input.calc === 'percent' && input.per !== 'booking') return fail('A percentage is of the booking — choose “per booking”.')
  const scope = scopeProblem(s, input.scope) ?? datesProblem(input)
  if (scope) return fail(scope)

  if (CONNECTED) {
    const problem = connectedProblem('fee', input, current ?? null)
    if (problem) return fail(problem)
    if (current && current.calc !== input.calc) return fail('A fee can’t switch between an amount and a percentage once it’s made. Pause this one and add another.')
    const figures = input.calc === 'percent' ? { percent: Number(input.percent) } : { amount_cents: input.amount?.amount_cents ?? 0 }
    const body = {
      name: input.name.trim(),
      ...figures,
      basis: PER_OUT[input.per],
      taxable: input.taxable,
      effective_from: input.validFrom || null,
      effective_to: input.validTo || null,
    }
    if (!current) {
      const order = Math.max(0, ...s.feeRules.map((f) => f.sortOrder ?? 0)) + 1
      const created = await post('/v2/admin/fees', { ...body, ...scopeToApi(input.scope), calculation: input.calc, sort_order: order })
      if (!created.ok) return created
      keep('feeRules', feeFromApi(created.data))
      return { ok: true, id: created.data.id }
    }
    const was = {
      name: current.name,
      ...(current.calc === 'percent' ? { percent: current.percent } : { amount_cents: current.amount?.amount_cents ?? 0 }),
      basis: PER_OUT[current.per],
      taxable: current.taxable,
      effective_from: current.validFrom,
      effective_to: current.validTo,
    }
    const changes = changed(body, was)
    if (!Object.keys(changes).length) return { ok: true, id: current.id }
    const saved = await patch(`/v2/admin/fees/${current.id}`, changes)
    if (!saved.ok) return saved
    keep('feeRules', feeFromApi(saved.data))
    return { ok: true, id: current.id }
  }

  const record = {
    name: input.name.trim(),
    line: input.line,
    calc: input.calc,
    percent: input.calc === 'percent' ? Number(input.percent) : null,
    amount: input.calc === 'fixed' && input.amount ? money(input.amount.amount_cents) : null,
    per: input.per,
    taxable: input.taxable,
    scope: input.scope,
    mode: input.mode,
    validFrom: input.validFrom || null,
    validTo: input.validTo || null,
    note: input.note.trim(),
  }
  const at = clockNow()
  if (!current) {
    const newId_ = uniqueId(slug(record.name), s.feeRules.map((f) => f.id))
    commit((st) => ({ ...st, feeRules: [...st.feeRules, { id: newId_, ...record, status: 'active', updatedAt: at, audit: [entry(st, 'Fee created')] }] }))
    return { ok: true, id: newId_ }
  }
  updateIn('feeRules', current.id, (f) => ({ ...f, ...record, updatedAt: at, audit: [...f.audit, entry(s, 'Fee updated')] }))
  return { ok: true, id: current.id }
}

/**
 * Add a tax (no id) or save changes to one. A tax can't be both included in
 * the prices and compound — the booking service's rule, kept here too.
 *
 * @param {string | null} id
 * @param {Omit<TaxRule, 'id' | 'status' | 'updatedAt' | 'audit' | 'order'> & { order?: number }} input
 * @param {string | null} [openedAt]
 * @returns {Promise<SaveResult>}
 */
export async function saveTax(id, input, openedAt = null) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const current = id ? s.taxRules.find((t) => t.id === id) : null
  if (id && !current) return fail('This tax no longer exists.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  if (!input.name.trim()) return fail('Name the tax as it appears on an invoice.')
  if (input.name.trim().length > 255) return fail('Keep the name under 255 characters.')
  if (input.jurisdiction.trim().length > 128) return fail('Keep the authority under 128 characters.')
  if (!(Number(input.percent) > 0 && Number(input.percent) <= 30)) return fail('A tax rate is between 0.01% and 30%.')
  if (!input.appliesTo.charter && !input.appliesTo.addons && !input.appliesTo.fees && !input.appliesTo.gratuity) return fail('Choose at least one thing the tax applies to.')
  if (input.treatment === 'inclusive' && input.compound) return fail('A tax already included in the prices can’t also be compound — there’s nothing on top for it to build on.')
  const scope = scopeProblem(s, input.scope) ?? datesProblem(input)
  if (scope) return fail(scope)

  if (CONNECTED) {
    const problem = connectedProblem('tax', input, current ?? null)
    if (problem) return fail(problem)
    const body = {
      name: input.name.trim(),
      jurisdiction: input.jurisdiction.trim(),
      percent: Number(input.percent),
      is_inclusive: input.treatment === 'inclusive',
      is_compound: input.compound,
      applies_to_base: input.appliesTo.charter,
      applies_to_addons: input.appliesTo.addons,
      applies_to_fees: input.appliesTo.fees,
      applies_to_gratuity: Boolean(input.appliesTo.gratuity),
      effective_from: input.validFrom || null,
      effective_to: input.validTo || null,
    }
    if (!current) {
      const order = Math.max(0, ...s.taxRules.map((t) => t.order)) + 1
      const created = await post('/v2/admin/taxes', { ...body, jurisdiction: body.jurisdiction || null, ...scopeToApi(input.scope), sort_order: order })
      if (!created.ok) return created
      keep('taxRules', taxFromApi(created.data))
      return { ok: true, id: created.data.id }
    }
    const was = {
      name: current.name,
      jurisdiction: current.jurisdiction,
      percent: current.percent,
      is_inclusive: current.treatment === 'inclusive',
      is_compound: current.compound,
      applies_to_base: current.appliesTo.charter,
      applies_to_addons: current.appliesTo.addons,
      applies_to_fees: current.appliesTo.fees,
      applies_to_gratuity: Boolean(current.appliesTo.gratuity),
      effective_from: current.validFrom,
      effective_to: current.validTo,
    }
    const changes = changed(body, was)
    if (!Object.keys(changes).length) return { ok: true, id: current.id }
    const saved = await patch(`/v2/admin/taxes/${current.id}`, changes)
    if (!saved.ok) return saved
    keep('taxRules', taxFromApi(saved.data))
    return { ok: true, id: current.id }
  }

  const record = {
    name: input.name.trim(),
    jurisdiction: input.jurisdiction.trim(),
    percent: Number(input.percent),
    treatment: input.treatment,
    appliesTo: input.appliesTo,
    compound: input.compound,
    scope: input.scope,
    validFrom: input.validFrom || null,
    validTo: input.validTo || null,
  }
  const at = clockNow()
  if (!current) {
    const newId_ = uniqueId(slug(record.name), s.taxRules.map((t) => t.id))
    const order = Math.max(0, ...s.taxRules.map((t) => t.order)) + 1
    commit((st) => ({ ...st, taxRules: [...st.taxRules, { id: newId_, ...record, order, status: 'active', updatedAt: at, audit: [entry(st, 'Tax created')] }] }))
    return { ok: true, id: newId_ }
  }
  updateIn('taxRules', current.id, (t) => ({ ...t, ...record, updatedAt: at, audit: [...t.audit, entry(s, 'Tax updated')] }))
  return { ok: true, id: current.id }
}

/**
 * Move a tax earlier or later in the order taxes are worked out — which only
 * matters for a compound tax. Connected, the order is each tax's sort order
 * on the API, saved for every tax whose place changes.
 *
 * @param {string} id
 * @param {-1 | 1} step
 * @returns {Promise<SaveResult>}
 */
export async function moveTax(id, step) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const ordered = [...s.taxRules].sort((a, b) => a.order - b.order)
  const i = ordered.findIndex((t) => t.id === id)
  const j = i + step
  if (i < 0 || j < 0 || j >= ordered.length) return { ok: true }
  ;[ordered[i], ordered[j]] = [ordered[j], ordered[i]]

  if (CONNECTED) {
    for (const [index, t] of ordered.entries()) {
      if (t.order === index + 1) continue
      const saved = await patch(`/v2/admin/taxes/${t.id}`, { sort_order: index + 1 })
      if (!saved.ok) return saved
      keep('taxRules', taxFromApi(saved.data))
    }
    return { ok: true }
  }

  const at = clockNow()
  commit((st) => ({
    ...st,
    taxRules: st.taxRules.map((t) => {
      const order = ordered.findIndex((o) => o.id === t.id) + 1
      return order === t.order ? t : { ...t, order, updatedAt: at, audit: t.id === id ? [...t.audit, entry(st, `Moved to position ${order}`)] : t.audit }
    }),
  }))
  return { ok: true }
}

/** Where each kind lives on the API, and how its rows read. */
const RULES = {
  feeRules: { path: '/v2/admin/fees', fromApi: feeFromApi },
  taxRules: { path: '/v2/admin/taxes', fromApi: taxFromApi },
  discounts: { path: '/v2/admin/discounts', fromApi: discountFromApi },
}

/**
 * Pause or resume a fee, tax or discount. Paused rules stop applying to new
 * prices straight away. Connected, pausing is the API's archive and resuming
 * its restore, and no reason is kept.
 *
 * @param {'feeRules'|'taxRules'|'discounts'} kind
 * @param {string} id
 * @param {{ status: 'active'|'paused', reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function setRuleStatus(kind, id, { status: next, reason }) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const rule = /** @type {{ id: string, name: string, status: string }[]} */ (s[kind]).find((r) => r.id === id)
  if (!rule) return fail('This rule no longer exists.')
  if (rule.status === next) return { ok: true }

  if (CONNECTED) {
    const saved = await patch(`${RULES[kind].path}/${id}`, { status: next === 'paused' ? 'archived' : 'active' })
    if (!saved.ok) return saved
    keep(kind, /** @type {any} */ (RULES[kind].fromApi(saved.data)))
    return { ok: true }
  }

  if (next === 'paused' && canStore('chargeHistory') && !reason.trim()) return fail('Say why it’s paused — the next person will want to know.')
  updateIn(kind, id, (r) => ({
    ...r,
    status: next,
    updatedAt: clockNow(),
    audit: [.../** @type {any} */ (r).audit, entry(s, next === 'paused' ? 'Paused' : 'Resumed', reason.trim() || undefined)],
  }))
  return { ok: true }
}

const RULE_NOUNS = { feeRules: 'fee', taxRules: 'tax', discounts: 'discount' }

/**
 * Delete a fee, tax or discount made by mistake. Refused once any booking or
 * quote in its reach — its tour types or offerings, or every trip — was taken
 * since it was made: a booking keeps its lines but not the rule behind each,
 * so any of them may owe one to this rule. Pause it instead.
 *
 * Connected, the API keeps the same rule (`PRICING_CONFLICT`, with counts).
 *
 * @param {'feeRules'|'taxRules'|'discounts'} kind
 * @param {string} id
 * @returns {Promise<SaveResult & { conflict?: boolean }>}
 */
export async function deleteRule(kind, id) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const rule = /** @type {{ id: string, name: string, scope: RuleScope, audit?: { at: string }[] }[]} */ (s[kind]).find((r) => r.id === id)
  if (!rule) return fail('This rule no longer exists.')
  const drop = () => commit((st) => ({ ...st, [kind]: /** @type {{ id: string }[]} */ (st[kind]).filter((r) => r.id !== id) }))
  if (CONNECTED) {
    const gone = await deleteRow(`${RULES[kind].path}/${id}`)
    if (!gone.ok) return gone
    drop()
    return { ok: true }
  }
  // When it was made: its first history line. Without one, every booking counts.
  const since = rule.audit?.[0]?.at ?? ''
  const scope = rule.scope
  const inReach = s.bookings.filter(
    (b) => b.bookedAt >= since && (scope.kind === 'company' || (scope.kind === 'experience' ? scope.ids.includes(b.experienceId) : scope.ids.includes(b.offeringId))),
  )
  if (inReach.length) {
    const quotes = inReach.filter((b) => b.quote).length
    const bookings = inReach.length - quotes
    const counts = [bookings && `${bookings} booking${bookings === 1 ? '' : 's'}`, quotes && `${quotes} quote${quotes === 1 ? '' : 's'}`].filter(Boolean).join(', ')
    return { ok: false, conflict: true, error: `This ${RULE_NOUNS[kind]} may have priced ${counts} since it was made. Pause it instead; bookings keep the lines they were sold with.` }
  }
  drop()
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Discounts
--------------------------------------------------------------------------- */

/**
 * Add a discount (no id) or save changes to one: a code, or automatic when a
 * booking qualifies.
 *
 * @param {string | null} id
 * @param {Omit<Discount, 'id' | 'status' | 'updatedAt' | 'audit'>} input
 * @param {string | null} [openedAt]
 * @returns {Promise<SaveResult>}
 */
export async function saveDiscount(id, input, openedAt = null) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const current = id ? s.discounts.find((d) => d.id === id) : null
  if (id && !current) return fail('This discount no longer exists.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  if (!input.name.trim()) return fail('Name the discount as the customer will see it.')
  if (input.name.trim().length > 255) return fail('Keep the name under 255 characters.')
  const code = input.code ? input.code.trim().toUpperCase() : null
  if (code !== null) {
    if (!/^[A-Z0-9-]{3,20}$/.test(code)) return fail('A code is 3–20 letters, numbers or dashes.')
    if (s.discounts.some((d) => d.id !== id && d.code?.toUpperCase() === code)) return fail(`${code} is already a discount code.`)
    if (s.credits.some((c) => c.code === code)) return fail(`${code} is a credit or gift certificate code.`)
  }
  if (input.calc === 'percent') {
    if (!(Number(input.percent) > 0 && Number(input.percent) <= 100)) return fail('A percentage off is between 1% and 100%.')
  } else if (!(input.amount && input.amount.amount_cents > 0)) return fail('Enter the amount off.')
  if (!input.validFrom && canStore('discountConditions')) return fail('Set the first day it can be used.')
  if (input.validFrom && !isDate(input.validFrom)) return fail('Set the first day it can be used.')
  if (input.validTo && (!isDate(input.validTo) || (input.validFrom && input.validTo < input.validFrom))) return fail('It ends before it starts.')
  if (input.days && !input.days.length) return fail('Pick at least one day, or allow every day.')
  if (input.minLeadDays !== null && !isCount(input.minLeadDays, 1)) return fail('Lead time is a whole number of days.')
  if (input.usageLimit !== null && !isCount(input.usageLimit, 1)) return fail('A usage limit is a whole number, at least 1.')
  if (input.perCustomerLimit !== null && !isCount(input.perCustomerLimit, 1)) return fail('A per-customer limit is a whole number, at least 1.')
  const scope = scopeProblem(s, input.scope)
  if (scope) return fail(scope)

  if (CONNECTED) {
    if (input.days || input.minLeadDays !== null || input.scope.kind === 'offering') return fail('The booking service limits a discount by dates, uses and tour types — not by days of the week, lead time or offering.')
    if (current && current.calc !== input.calc) return fail('A discount can’t switch between an amount and a percentage once it’s made. Pause this one and add another.')
    if (current?.code && !code) return fail('A discount with a code can’t become automatic. Pause this one and add an automatic one.')
    if (current && input.usageLimit !== null && input.usageLimit < (current.timesRedeemed ?? 0)) return fail(`It has already been used ${current.timesRedeemed} times — set the limit to that or more.`)
    const kept = /** @type {[unknown, unknown, string][]} */ ([
      [current?.validFrom, input.validFrom, 'The first day'],
      [current?.validTo, input.validTo, 'The last day'],
      [current?.usageLimit, input.usageLimit, 'The usage limit'],
      [current?.perCustomerLimit, input.perCustomerLimit, 'The per-customer limit'],
    ]).find(([had, has]) => had !== null && had !== undefined && (has === null || has === undefined))
    if (kept) return fail(`${kept[2]} can’t be cleared once it’s set — change it instead.`)
    const figures = input.calc === 'percent' ? { percent: Number(input.percent) } : { amount_cents: input.amount?.amount_cents ?? 0 }
    const body = {
      name: input.name.trim(),
      ...(code ? { code, is_automatic: false } : {}),
      ...figures,
      stackable: input.stacks,
      max_redemptions: input.usageLimit,
      max_per_customer: input.perCustomerLimit,
      // An empty list is every tour type — the one way the API lets a scope go back to all.
      tour_type_ids: input.scope.kind === 'experience' ? input.scope.ids : [],
      valid_from: input.validFrom || null,
      valid_to: input.validTo || null,
    }
    if (!current) {
      const created = await post('/v2/admin/discounts', {
        ...body,
        is_automatic: !code,
        calculation: input.calc,
        tour_type_ids: input.scope.kind === 'experience' ? input.scope.ids : null,
      })
      if (!created.ok) return created
      keep('discounts', discountFromApi(created.data))
      return { ok: true, id: created.data.id }
    }
    const was = {
      name: current.name,
      ...(current.code ? { code: current.code, is_automatic: false } : {}),
      ...(current.calc === 'percent' ? { percent: current.percent } : { amount_cents: current.amount?.amount_cents ?? 0 }),
      stackable: current.stacks,
      max_redemptions: current.usageLimit,
      max_per_customer: current.perCustomerLimit,
      tour_type_ids: current.scope.kind === 'experience' ? current.scope.ids : [],
      valid_from: current.validFrom,
      valid_to: current.validTo,
    }
    const changes = changed(body, was)
    if (!Object.keys(changes).length) return { ok: true, id: current.id }
    // A code goes with "not automatic" — the API checks the pair together.
    if ('code' in changes) Object.assign(changes, { code, is_automatic: false })
    const saved = await patch(`/v2/admin/discounts/${current.id}`, changes)
    if (!saved.ok) return saved
    keep('discounts', discountFromApi(saved.data))
    return { ok: true, id: current.id }
  }

  const record = {
    code,
    name: input.name.trim(),
    calc: input.calc,
    percent: input.calc === 'percent' ? Number(input.percent) : null,
    amount: input.calc === 'fixed' && input.amount ? money(input.amount.amount_cents) : null,
    validFrom: input.validFrom,
    validTo: input.validTo || null,
    days: input.days,
    minLeadDays: input.minLeadDays,
    usageLimit: input.usageLimit,
    perCustomerLimit: input.perCustomerLimit,
    scope: input.scope,
    stacks: input.stacks,
    note: input.note.trim(),
  }
  const at = clockNow()
  if (!current) {
    const newId_ = uniqueId(slug(code ?? record.name), s.discounts.map((d) => d.id))
    commit((st) => ({ ...st, discounts: [...st.discounts, { id: newId_, ...record, status: 'active', updatedAt: at, audit: [entry(st, 'Discount created')] }] }))
    return { ok: true, id: newId_ }
  }
  updateIn('discounts', current.id, (d) => ({ ...d, ...record, updatedAt: at, audit: [...d.audit, entry(s, 'Discount updated')] }))
  return { ok: true, id: current.id }
}
