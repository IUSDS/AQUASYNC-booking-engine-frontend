import { clockNow, commit, getState, newId } from './store'
import { actorName, entry, fail } from './audit'
import { get, patch, post } from './http'
import { deleteRow } from './deleting'
import { CONNECTED, canStore } from './source'
import { OWNER_ONLY, STALE, isOwner } from './pricing'
import { money } from '../domain/money'
import { formatCalendarDate } from '../domain/time'
import { cardLabel, entryProblem, publishProblem } from '../domain/rates'
import { lookup } from '../domain/bookings'
import { slug, uniqueId } from '../lib/ids'

/**
 * Rate cards (PRD §11.3 Screen 15) — owner only. The Booking Engine's
 * `/v2/admin/rate-cards` and `/rate-card-entries` when the console is
 * connected (api/source.js), the store when it isn't.
 *
 * On the sample workspace a card is versioned: a published card is never
 * edited, the next version is drafted from it and supersedes it on
 * publishing. The booking service keeps no versions — each card stands alone,
 * and a new one starts as a copy. A rule on a draft card can be deleted
 * there, but a condition once saved can't be cleared; and its rules set
 * prices outright rather than moving a base rate by a percentage. Either way
 * a published card isn't edited here, only ended or archived, and bookings
 * already made keep their prices. A draft card that priced no stored quote
 * can be deleted, its rules with it.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 * @typedef {Result & { id?: string, updatedAt?: string, discard?: boolean, warning?: string }} SaveResult
 * @typedef {import('../domain/rates').RateCard} RateCard
 * @typedef {import('../domain/rates').RateEntry} RateEntry
 */

const isDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)

/**
 * @param {string} id
 * @param {(card: RateCard, s: State) => RateCard} update
 */
function updateCard(id, update) {
  commit((s) => ({ ...s, rateCards: s.rateCards.map((c) => (c.id === id ? update(c, s) : c)) }))
}

/** @param {RateCard} card */
function keep(card) {
  commit((s) => ({ ...s, rateCards: s.rateCards.some((c) => c.id === card.id) ? s.rateCards.map((c) => (c.id === card.id ? card : c)) : [...s.rateCards, card] }))
}

/** @param {State} s @param {RateCard} card */
function experienceOf(s, card) {
  const l = lookup(s)
  const experienceId = card.scope.kind === 'experience' ? card.scope.id : l.resolvedOfferings.get(card.scope.id)?.experienceId
  return experienceId ? (l.experiences.get(experienceId) ?? null) : null
}

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

const CARDS = '/v2/admin/rate-cards'

/** The console's basis for the API's: "flat" charges the same as per charter. @param {string} basis */
const basisIn = (basis) => (basis === 'flat' ? 'per_charter' : basis === 'per_person_with_minimum' ? 'per_person_min' : basis)
/** @param {string} basis */
const basisOut = (basis) => (basis === 'per_person_min' ? 'per_person_with_minimum' : basis)

/** The API numbers weekdays 1 (Monday) to 7 (Sunday); the console 0 (Sunday) to 6. @param {number} d */
const dayIn = (d) => (d === 7 ? 0 : d)
/** @param {number} d */
const dayOut = (d) => (d === 0 ? 7 : d)

const nil = (/** @type {unknown} */ v) => v === null || v === undefined

/** @param {any} e @returns {RateEntry} */
const entryFromApi = (e) => ({
  id: e.id,
  label: e.label ?? '',
  seasonId: e.season_id ?? null,
  days: e.dow_mask ? String(e.dow_mask).split(',').map(Number).map(dayIn) : null,
  variantId: e.variant_id ?? null,
  lead: nil(e.lead_min_days) && nil(e.lead_max_days) ? null : { minDays: e.lead_min_days ?? 0, maxDays: e.lead_max_days ?? null },
  party: nil(e.party_min) && nil(e.party_max) ? null : { min: e.party_min ?? 1, max: e.party_max ?? null },
  price: {
    type: 'set',
    amount: money(e.amount_cents),
    basis: basisIn(e.basis),
    minimumGuests: null,
    minimumAmount: nil(e.min_amount_cents) ? null : money(e.min_amount_cents),
  },
})

/** What a save sends for an entry, field by field. @param {RateEntry} e */
const entryToApi = (e) => {
  const price = e.price.type === 'set' ? e.price : null
  return {
    season_id: e.seasonId,
    variant_id: e.variantId,
    weekdays: e.days ? [...e.days].map(dayOut).sort() : [],
    lead_min_days: e.lead ? e.lead.minDays : null,
    lead_max_days: e.lead ? e.lead.maxDays : null,
    party_min: e.party ? e.party.min : null,
    party_max: e.party ? e.party.max : null,
    basis: basisOut(price?.basis ?? 'per_charter'),
    amount_cents: price?.amount.amount_cents ?? 0,
    min_amount_cents: price?.basis === 'per_person_min' ? (price.minimumAmount?.amount_cents ?? null) : null,
    label: e.label.trim() || null,
  }
}

/** @param {any} c @returns {RateCard} */
const cardFromApi = (c) => ({
  id: c.id,
  lineage: c.id,
  name: c.name,
  version: 1,
  scope: c.offering_id ? { kind: 'offering', id: c.offering_id } : { kind: 'experience', id: c.tour_type_id },
  status: c.status,
  validFrom: c.effective_from,
  validTo: c.effective_to ?? null,
  entries: (c.entries ?? []).map(entryFromApi),
  note: '',
  createdAt: c.created_at,
  createdBy: '',
  publishedAt: c.published_at ?? null,
  publishedBy: null,
  updatedAt: c.updated_at,
  audit: [],
})

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, rateCards: { status, error } } }))
}

/**
 * Read every card and its rules, connected — once per page load and on "Try
 * again". The list leaves out the rules, so each card is read on its own too.
 */
export async function loadRateCards() {
  if (!CONNECTED || getState().sync.rateCards?.status === 'loading') return
  setSync('loading')
  const list = await get(CARDS)
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.rate_cards
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent the rate cards in a shape this console doesn’t read.')
  const full = await Promise.all(rows.map((/** @type {any} */ c) => get(`${CARDS}/${c.id}`)))
  const failed = full.find((r) => !r.ok)
  if (failed && !failed.ok) return setSync('error', failed.error)
  commit((s) => ({ ...s, rateCards: full.map((r) => cardFromApi(/** @type {any} */ (r).data)), sync: { ...s.sync, rateCards: { status: 'ready', error: null } } }))
}

/** Read one card back and keep it — after a save that took several calls. @param {string} id */
async function reload(id) {
  const read = await get(`${CARDS}/${id}`)
  if (read.ok) keep(cardFromApi(read.data))
}

/* ---------------------------------------------------------------------------
   Cards
--------------------------------------------------------------------------- */

/**
 * A new draft card, empty or copied from another card's rules — all of them,
 * or the ones chosen (`entryIds`). Connected, this is also how a card is
 * replaced: there are no versions, so the next one starts as a copy.
 *
 * @param {{ name: string, scope: RateCard['scope'], validFrom: string, validTo: string | null, copyFrom?: string | null, entryIds?: string[] | null }} input
 * @returns {Promise<SaveResult>}
 */
export async function createRateCard({ name, scope, validFrom, validTo, copyFrom = null, entryIds = null }) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  if (!name.trim()) return fail('Name the card — “Half-day rates 2027”, say.')
  if (name.trim().length > 255) return fail('Keep the name under 255 characters.')
  const l = lookup(s)
  if (scope.kind === 'experience' ? !l.experiences.get(scope.id) : !l.resolvedOfferings.get(scope.id)) return fail('Choose what this card prices.')
  if (!isDate(validFrom)) return fail('Set the first date this card prices.')
  if (validTo && (!isDate(validTo) || validTo < validFrom)) return fail('The card ends before it starts.')
  const source = copyFrom ? s.rateCards.find((c) => c.id === copyFrom) : null
  const copied = source ? source.entries.filter((e) => !entryIds || entryIds.includes(e.id)) : []

  if (CONNECTED) {
    const created = await post(CARDS, {
      name: name.trim(),
      ...(scope.kind === 'offering' ? { offering_id: scope.id } : { tour_type_id: scope.id }),
      effective_from: validFrom,
      effective_to: validTo || null,
      status: 'draft',
    })
    if (!created.ok) return created
    const id = created.data.id
    for (const [i, e] of copied.entries()) {
      const made = await post(`${CARDS}/${id}/entries`, entryToApi(e))
      if (!made.ok) {
        await reload(id)
        return { ok: true, id, warning: `the card was made, but ${e.label || `rule ${i + 1}`} didn’t copy: ${made.error}` }
      }
    }
    await reload(id)
    return { ok: true, id }
  }

  const at = clockNow()
  const actor = actorName(s)
  const id = uniqueId(`${slug(name)}-v1`, s.rateCards.map((c) => c.id))
  /** @type {RateCard} */
  const card = {
    id,
    lineage: id.replace(/-v1$/, ''),
    name: name.trim(),
    version: 1,
    scope,
    status: 'draft',
    validFrom,
    validTo: validTo || null,
    entries: copied.map((e) => ({ ...structuredClone(e), id: newId('entry') })),
    note: '',
    createdAt: at,
    createdBy: actor,
    publishedAt: null,
    publishedBy: null,
    updatedAt: at,
    audit: [entry(s, source ? `Draft created from ${cardLabel(source)}` : 'Draft created')],
  }
  commit((st) => ({ ...st, rateCards: [...st.rateCards, card] }))
  return { ok: true, id }
}

/**
 * The next version of a published card, as a draft with the same entries.
 * Only one draft per card at a time. The sample workspace only — connected,
 * a card is replaced by a copy (`createRateCard` with `copyFrom`).
 *
 * @param {string} id
 * @returns {Result}
 */
export function draftNextVersion(id) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  if (!canStore('cardVersions')) return fail('The booking service keeps no versions — copy the card into a new draft instead.')
  const card = s.rateCards.find((c) => c.id === id)
  if (!card) return fail('This rate card no longer exists.')
  const existing = s.rateCards.find((c) => c.lineage === card.lineage && c.status === 'draft')
  if (existing) return { ok: true, id: existing.id }
  const version = Math.max(...s.rateCards.filter((c) => c.lineage === card.lineage).map((c) => c.version)) + 1
  const at = clockNow()
  /** @type {RateCard} */
  const next = {
    ...structuredClone(card),
    id: uniqueId(`${card.lineage}-v${version}`, s.rateCards.map((c) => c.id)),
    version,
    status: 'draft',
    createdAt: at,
    createdBy: actorName(s),
    publishedAt: null,
    publishedBy: null,
    updatedAt: at,
    audit: [entry(s, `Version ${version} drafted from v${card.version}`)],
  }
  commit((st) => ({ ...st, rateCards: [...st.rateCards, next] }))
  return { ok: true, id: next.id }
}

/**
 * Save a draft card's name, dates, note and entries. Published cards are never
 * edited in place — draft the next version, or copy it.
 *
 * Connected, the card's own fields go first, then each rule changed and each
 * one added; a rule already saved can't be removed or have a condition
 * cleared, which is refused before anything is sent.
 *
 * @param {string} id
 * @param {Pick<RateCard, 'name' | 'validFrom' | 'validTo' | 'note' | 'entries'>} input
 * @param {string | null} [openedAt]
 * @returns {Promise<SaveResult>}
 */
export async function saveRateCard(id, input, openedAt = null) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const card = s.rateCards.find((c) => c.id === id)
  if (!card) return fail('This rate card no longer exists.')
  if (card.status !== 'draft') return fail(`${cardLabel(card)} is ${card.status}. ${canStore('cardVersions') ? 'Draft the next version' : 'Copy it into a new draft'} to change it.`)
  if (openedAt && card.updatedAt !== openedAt) return fail(STALE)
  if (!input.name.trim()) return fail('Name the card.')
  if (input.name.trim().length > 255) return fail('Keep the name under 255 characters.')
  if (!isDate(input.validFrom)) return fail('Set the first date this card prices.')
  if (input.validTo && (!isDate(input.validTo) || input.validTo < input.validFrom)) return fail('The card ends before it starts.')
  const experience = experienceOf(s, card)
  for (const e of input.entries) {
    // A rule the booking service holds may have no name; a new one needs one.
    const before = card.entries.find((x) => x.id === e.id)
    if (!e.label.trim() && (!before || before.label)) return fail('Every rule needs a name the customer could read — “Weekend rate”, “High season”.')
    const problem = entryProblem(s, input.entries, e, experience)
    if (problem) return fail(`${e.label || 'A rule'}: ${problem}`)
  }

  if (CONNECTED) return saveToApi(card, input)

  const at = clockNow()
  updateCard(id, (c) => ({
    ...c,
    name: input.name.trim(),
    validFrom: input.validFrom,
    validTo: input.validTo || null,
    note: input.note.trim(),
    entries: input.entries.map((e) => ({ ...e, label: e.label.trim() })),
    updatedAt: at,
    audit: [...c.audit, entry(s, `Draft saved · ${input.entries.length} ${input.entries.length === 1 ? 'rule' : 'rules'}`)],
  }))
  return { ok: true, id, updatedAt: at }
}

/** Selectors and figures the API keeps once set, and what each is called. */
const KEPT = /** @type {const} */ ([
  ['season_id', 'its season'],
  ['variant_id', 'its variant'],
  ['lead_min_days', 'its lead time'],
  ['lead_max_days', 'its lead time'],
  ['party_min', 'its party size'],
  ['party_max', 'its party size'],
  ['min_amount_cents', 'its minimum charge'],
  ['label', 'its name'],
])

/**
 * A draft card's save, connected.
 *
 * @param {RateCard} card
 * @param {Pick<RateCard, 'name' | 'validFrom' | 'validTo' | 'note' | 'entries'>} input
 * @returns {Promise<SaveResult>}
 */
async function saveToApi(card, input) {
  const removed = card.entries.filter((e) => !input.entries.some((x) => x.id === e.id))
  if (card.validTo && !input.validTo) return fail('The last date can’t be cleared once it’s set — change it instead.')
  for (const e of input.entries) {
    const before = card.entries.find((x) => x.id === e.id)
    if (!before) continue
    const was = entryToApi(before)
    const now = entryToApi(e)
    const cleared = KEPT.find(([field]) => was[field] !== null && now[field] === null)
    if (cleared) return fail(`${e.label || before.label || 'A rule'}: ${cleared[1]} can’t be removed once it’s saved — change it, or copy the card into a new draft without it.`)
  }

  let wrote = false
  /** @param {string | null} error */
  const finish = async (error) => {
    if (wrote) await reload(card.id)
    const updatedAt = getState().rateCards.find((c) => c.id === card.id)?.updatedAt
    if (!error) return /** @type {SaveResult} */ ({ ok: true, id: card.id, updatedAt })
    return /** @type {SaveResult} */ ({ ok: false, error: wrote ? `${error} The changes before it were saved — the card shows what the booking service now holds.` : error, discard: wrote })
  }

  const own = Object.fromEntries(
    Object.entries({ name: input.name.trim(), effective_from: input.validFrom, effective_to: input.validTo || null }).filter(
      ([key, value]) => value !== /** @type {Record<string, unknown>} */ ({ name: card.name, effective_from: card.validFrom, effective_to: card.validTo })[key],
    ),
  )
  if (Object.keys(own).length) {
    const saved = await patch(`${CARDS}/${card.id}`, own)
    if (!saved.ok) return finish(saved.error)
    wrote = true
  }
  // Rules taken off the draft go first, so a rule that replaces one can't overlap it.
  for (const e of removed) {
    const gone = await deleteRow(`/v2/admin/rate-card-entries/${e.id}`)
    if (!gone.ok) return finish(`${e.label || 'A rule'}: ${gone.error}`)
    wrote = true
  }
  for (const e of input.entries) {
    const before = card.entries.find((x) => x.id === e.id)
    const body = entryToApi(e)
    if (!before) {
      const made = await post(`${CARDS}/${card.id}/entries`, body)
      if (!made.ok) return finish(`${e.label || 'A new rule'}: ${made.error}`)
      wrote = true
      continue
    }
    const was = /** @type {Record<string, unknown>} */ (entryToApi(before))
    const changes = Object.fromEntries(Object.entries(body).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(was[key])))
    if (!Object.keys(changes).length) continue
    const saved = await patch(`/v2/admin/rate-card-entries/${e.id}`, changes)
    if (!saved.ok) return finish(`${e.label || before.label || 'A rule'}: ${saved.error}`)
    wrote = true
  }
  return finish(null)
}

/**
 * Publish a draft. On the sample workspace the version it replaces is marked
 * superseded in the same step; bookings made under either keep their prices.
 * Connected, a card that overlaps it has to be ended first — the dialog
 * offers to.
 *
 * @param {string} id
 * @param {{ note?: string }} [input]
 * @returns {Promise<SaveResult>}
 */
export async function publishRateCard(id, { note = '' } = {}) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const card = s.rateCards.find((c) => c.id === id)
  if (!card) return fail('This rate card no longer exists.')
  if (card.status !== 'draft') return fail(`${cardLabel(card)} is already ${card.status}.`)
  const problem = publishProblem(s, card, experienceOf(s, card))
  if (problem) return fail(problem)

  if (CONNECTED) {
    const saved = await patch(`${CARDS}/${id}`, { status: 'published' })
    if (!saved.ok) return saved
    await reload(id)
    return { ok: true, id }
  }

  const at = clockNow()
  const actor = actorName(s)
  const previous = s.rateCards.filter((c) => c.lineage === card.lineage && c.status === 'published')
  commit((st) => ({
    ...st,
    rateCards: st.rateCards.map((c) => {
      if (c.id === id) {
        return { ...c, status: 'published', publishedAt: at, publishedBy: actor, updatedAt: at, audit: [...c.audit, entry(st, `Published v${c.version}`, note.trim() || undefined)] }
      }
      if (previous.some((p) => p.id === c.id)) {
        return { ...c, status: 'superseded', updatedAt: at, audit: [...c.audit, entry(st, `Superseded by v${card.version}`)] }
      }
      return c
    }),
  }))
  return { ok: true, id }
}

/**
 * Withdraw a published card. Its offerings fall back to the tour type's card
 * or their base rate for departures not yet booked.
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function archiveRateCard(id, { reason }) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const card = s.rateCards.find((c) => c.id === id)
  if (!card) return fail('This rate card no longer exists.')
  if (card.status !== 'published') return fail('Only a published card can be archived.')
  if (CONNECTED) {
    const saved = await patch(`${CARDS}/${id}`, { status: 'archived' })
    if (!saved.ok) return saved
    await reload(id)
    return { ok: true }
  }
  if (!reason.trim()) return fail('Say why the card is withdrawn.')
  updateCard(id, (c) => ({ ...c, status: 'archived', updatedAt: clockNow(), audit: [...c.audit, entry(s, 'Archived', reason.trim())] }))
  return { ok: true }
}

/**
 * End a published card earlier — usually the day before next year's card
 * starts. It can't end before today, so nothing already in force today moves.
 *
 * @param {string} id
 * @param {{ validTo: string, reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function endRateCard(id, { validTo, reason }) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const card = s.rateCards.find((c) => c.id === id)
  if (!card) return fail('This rate card no longer exists.')
  if (card.status !== 'published') return fail('Only a published card can be ended.')
  if (!isDate(validTo) || validTo < card.validFrom) return fail('Choose a last date after the card starts.')
  if (validTo < s.workspace.today) return fail(`Choose ${formatCalendarDate(s.workspace.today, 'medium')} or later — a card can’t be ended in the past.`)
  if (card.validTo && validTo > card.validTo) return fail(`It already ends on ${formatCalendarDate(card.validTo, 'medium')}. ${canStore('cardVersions') ? 'Draft the next version' : 'Copy it into a new card'} to extend it.`)
  if (CONNECTED) {
    const saved = await patch(`${CARDS}/${id}`, { effective_to: validTo })
    if (!saved.ok) return saved
    await reload(id)
    return { ok: true }
  }
  if (!reason.trim()) return fail('Say why the card ends earlier.')
  updateCard(id, (c) => ({
    ...c,
    validTo,
    updatedAt: clockNow(),
    audit: [...c.audit, entry(s, `Now ends ${formatCalendarDate(validTo, 'medium')} (was ${c.validTo ? formatCalendarDate(c.validTo, 'medium') : 'open-ended'})`, reason.trim())],
  }))
  return { ok: true }
}

/**
 * Throw away a draft that never priced anything, its rules with it.
 * Connected, the booking service deletes it unless a stored quote was priced
 * from it (`PRICING_CONFLICT`); then `archive` puts it away instead — it
 * never prices anything again.
 *
 * @param {string} id
 * @param {{ archive?: boolean }} [options]
 * @returns {Promise<SaveResult & { conflict?: boolean }>}
 */
export async function discardRateCard(id, { archive = false } = {}) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const card = s.rateCards.find((c) => c.id === id)
  if (!card) return fail('This rate card no longer exists.')
  if (card.status !== 'draft') return fail('Only a draft can be discarded. Archive a published card instead.')
  if (CONNECTED && archive) {
    const saved = await patch(`${CARDS}/${id}`, { status: 'archived' })
    if (!saved.ok) return saved
    await reload(id)
    return { ok: true }
  }
  if (CONNECTED) {
    const gone = await deleteRow(`${CARDS}/${id}`)
    if (!gone.ok) return gone
    commit((st) => ({ ...st, rateCards: st.rateCards.filter((c) => c.id !== id) }))
    return { ok: true }
  }
  commit((st) => ({ ...st, rateCards: st.rateCards.filter((c) => c.id !== id) }))
  return { ok: true }
}
