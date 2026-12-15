import { formatMoney, money, percentOf } from './money'
import { canStore } from '../api/source'

/**
 * The policy library (PRD §11.3 Screen 17, SDD §5.7–5.8, §5.10).
 *
 * Three kinds of policy, each named, versioned and reused across the catalog:
 *  - **cancellation** — the refund ladder (hours before departure → refund %),
 *    and how close to departure a booking can still be moved for free;
 *  - **deposit** — what is due when: nothing, a percentage, a fixed amount or
 *    everything up front, optional middle instalments, and whether the deposit
 *    comes back under the ladder;
 *  - **weather** — when the go / no-go call is made, who may make it, and what
 *    the guest is offered when the operator cancels.
 *
 * Connected to the booking service there is no weather library: each
 * cancellation policy says what a weather cancellation gets instead
 * (`weatherTreatment`), and `resolveTerms` reads it from there.
 *
 * A tour type picks one of each; an offering may override cancellation and
 * deposit. At confirmation the three are copied onto the booking as its
 * **terms** — a refund is always computed from that snapshot, never from
 * whatever the library says later (PRD Screen 17 design note).
 *
 * A step may keep a fee on top of its percentage, and may refund a share of
 * the deposit or the balance rather than of everything paid.
 *
 * @typedef {{ minHours: number, refundPercent: number, fee?: import('./money').Money, appliesTo?: keyof typeof APPLIES_TO }} Tier
 *
 * @typedef {{
 *   id: string, name: string, version: string,
 *   tiers: Tier[], freeRebookDays: number, rebookFee: import('./money').Money,
 *   weatherTreatment?: keyof typeof WEATHER_TREATMENTS,
 * }} CancellationTerms
 *
 * @typedef {{
 *   id: string, name: string, version: string,
 *   type: 'none'|'percent'|'fixed'|'full', percent: number | null, amount: import('./money').Money | null,
 *   stages: { percent: number, daysBefore: number }[], balanceDaysBefore: number | null, refundable: boolean,
 * }} DepositTerms
 *
 * @typedef {{
 *   id: string, name: string, version: string,
 *   decisionHours: number | null, offers: ('full_refund'|'credit'|'reschedule')[], captainDecides: boolean,
 * }} WeatherTerms
 *
 * @typedef {{ cancellation: CancellationTerms, deposit: DepositTerms, weather: WeatherTerms }} Terms
 *
 * @typedef {'customer'|'operator_weather'|'operator'} CancellationInitiator
 */

export const POLICY_KINDS = {
  cancellation: { label: 'Cancellation', plural: 'Cancellation policies', collection: 'cancellationPolicies' },
  deposit: { label: 'Deposit', plural: 'Deposit policies', collection: 'depositPolicies' },
  weather: { label: 'Weather', plural: 'Weather policies', collection: 'weatherPolicies' },
}

export const DEPOSIT_TYPES = {
  percent: { label: 'A percentage', description: 'A share of the total at booking, the rest before departure.' },
  fixed: { label: 'A fixed amount', description: 'The same deposit whatever the total, the rest before departure.' },
  full: { label: 'Paid in full', description: 'Everything at booking. Right for shared trips and last-minute sales.' },
  none: { label: 'Nothing up front', description: 'The whole amount is due before departure. Nothing is charged at booking.' },
}

/** What a step's percentage is a percentage of. */
export const APPLIES_TO = {
  total: { label: 'Everything paid', words: 'everything paid' },
  deposit_only: { label: 'The deposit', words: 'the deposit' },
  balance_only: { label: 'The balance', words: 'the balance' },
}

/** What a weather cancellation gets, on a connected cancellation policy (SDD §5.10). */
export const WEATHER_TREATMENTS = {
  full_refund: { label: 'Full refund', description: 'Everything paid goes back to the guest.', offer: /** @type {const} */ ('full_refund') },
  full_credit: { label: 'Full-value credit', description: 'A credit note for everything paid, to use on another date.', offer: /** @type {const} */ ('credit') },
  free_reschedule: { label: 'Free reschedule', description: 'Moved to another date at no charge, rather than refunded.', offer: /** @type {const} */ ('reschedule') },
}

/** What a guest can be offered when the operator cancels for weather (SDD §5.10). */
export const WEATHER_OFFERS = {
  full_refund: { label: 'Full refund', description: 'Everything paid goes back to the guest.' },
  credit: { label: 'Full-value credit', description: 'A credit note for everything paid, to use on another date.' },
  reschedule: { label: 'Free reschedule', description: 'Move to another date with no fee.' },
}

/* ---------------------------------------------------------------------------
   Words
--------------------------------------------------------------------------- */

/**
 * "30 days", "7 days", "48 hours" — whole days once it's three days or more,
 * because that's how people count a cancellation window.
 *
 * @param {number} hours
 */
export function noticeText(hours) {
  if (hours >= 72 && hours % 24 === 0) {
    const days = hours / 24
    return `${days} day${days === 1 ? '' : 's'}`
  }
  return `${hours} hour${hours === 1 ? '' : 's'}`
}

/** Tiers from the furthest out to the nearest. @param {Tier[]} tiers */
export const sortTiers = (tiers) => [...tiers].sort((a, b) => b.minHours - a.minHours)

/**
 * The ladder in plain language (PRD §7.4): "Free cancellation until 30 days
 * before departure", never a tier table.
 *
 * @param {Pick<CancellationTerms, 'tiers'>} c
 */
export function describeCancellation(c) {
  const tiers = sortTiers(c.tiers)
  return tiers.map((tier, i) => {
    const upper = i === 0 ? null : tiers[i - 1].minHours
    const at = tier.minHours > 0 ? noticeText(tier.minHours) : null
    const share = (tier.appliesTo ?? 'total') === 'total' ? '' : ` of ${APPLIES_TO[tier.appliesTo ?? 'total'].words}`
    const fee = tier.fee?.amount_cents && tier.refundPercent > 0 ? `, less a ${formatMoney(tier.fee)} fee` : ''
    if (tier.refundPercent === 100 && !share && !fee) {
      return at ? `Free cancellation until ${at} before departure` : 'Free cancellation up to departure'
    }
    if (tier.refundPercent === 0) {
      if (upper === null) return 'Cancellations are non-refundable'
      return tier.minHours === 0 ? `No refund within ${noticeText(upper)} of departure` : `No refund between ${noticeText(upper)} and ${at} before departure`
    }
    const refund = `${tier.refundPercent}% refund${share}`
    if (upper === null) return at ? `${refund} until ${at} before departure${fee}` : `${refund} up to departure${fee}`
    return at
      ? `${refund} between ${noticeText(upper)} and ${at} before departure${fee}`
      : `${refund} within ${noticeText(upper)} of departure${fee}`
  })
}

/** @param {Pick<CancellationTerms, 'freeRebookDays' | 'rebookFee'>} c */
export function describeRebooking(c) {
  const fee = c.rebookFee?.amount_cents ? formatMoney(c.rebookFee) : null
  if (!c.freeRebookDays) return fee ? `Moving to another date costs ${fee}` : 'Moving to another date is free'
  return fee
    ? `Free to move until ${c.freeRebookDays} days before departure, then ${fee}`
    : `Free to move until ${c.freeRebookDays} days before departure`
}

/**
 * The deposit in plain language, with every instalment.
 *
 * @param {Omit<DepositTerms, 'id' | 'name' | 'version'>} d
 */
export function describeDeposit(d) {
  // No day set means the balance is due with the booking — the API's reading.
  const later = d.balanceDaysBefore === null || d.balanceDaysBefore === undefined ? 'balance due with the booking' : `balance due ${d.balanceDaysBefore} days before departure`
  const stages = d.stages.map((st) => ` · ${st.percent}% ${st.daysBefore} days before`).join('')
  const keep = d.type !== 'full' && d.type !== 'none' && !d.refundable ? ' · the deposit isn’t refundable' : ''
  switch (d.type) {
    case 'full':
      return 'Paid in full at booking'
    case 'none':
      return `Nothing due at booking${stages} · ${later}`
    case 'fixed':
      return `${d.amount ? formatMoney(d.amount) : 'A fixed'} deposit at booking${stages} · ${later}${keep}`
    default:
      return `${d.percent}% deposit at booking${stages} · ${later}${keep}`
  }
}

/** @param {Omit<WeatherTerms, 'id' | 'name' | 'version'>} w */
export function describeWeather(w) {
  const offers = w.offers.map((o) => WEATHER_OFFERS[o].label.toLowerCase())
  const offer = offers.length === 1 ? `is offered a ${offers[0]}` : `chooses a ${offers.slice(0, -1).join(', ')} or ${offers.at(-1)}`
  if (w.decisionHours === null || w.decisionHours === undefined) return `If we cancel for weather, the guest ${offer}.`
  return `If we cancel for weather — decided up to ${noticeText(w.decisionHours)} before departure${w.captainDecides ? ', by the captain or the office' : ''} — the guest ${offer}.`
}

/**
 * The weather terms a connected cancellation policy carries. They have no
 * name or version of their own — they're part of the cancellation policy.
 *
 * @param {Pick<CancellationTerms, 'weatherTreatment'> | null | undefined} c
 * @returns {WeatherTerms}
 */
export function weatherFromTreatment(c) {
  const treatment = WEATHER_TREATMENTS[c?.weatherTreatment ?? 'full_refund'] ?? WEATHER_TREATMENTS.full_refund
  return { id: '', name: '', version: '', decisionHours: null, offers: [treatment.offer], captainDecides: false }
}

/**
 * Everything a guest agrees to, in the order they'd read it.
 *
 * @param {Terms} terms
 */
export function describeTerms(terms) {
  return {
    cancellation: describeCancellation(terms.cancellation),
    rebooking: describeRebooking(terms.cancellation),
    deposit: describeDeposit(terms.deposit),
    weather: describeWeather(terms.weather),
  }
}

/* ---------------------------------------------------------------------------
   Terms
--------------------------------------------------------------------------- */

/** The contract part of a library record — what is copied onto a booking. */
const CONTRACT = {
  cancellation: ['id', 'name', 'version', 'tiers', 'freeRebookDays', 'rebookFee', 'weatherTreatment'],
  deposit: ['id', 'name', 'version', 'type', 'percent', 'amount', 'stages', 'balanceDaysBefore', 'refundable'],
  weather: ['id', 'name', 'version', 'decisionHours', 'offers', 'captainDecides'],
}

/**
 * Copy the contract fields of three library policies into a booking's terms.
 * History and audit stay in the library. A company that has no policy of a
 * kind yet — a new one, connected — gets terms that promise nothing.
 *
 * @param {{ cancellation?: object | null, deposit?: object | null, weather?: object | null }} given
 * @returns {Terms}
 */
export function snapshotTerms(given) {
  const cancellation = given.cancellation ?? NO_CANCELLATION
  const policies = { cancellation, deposit: given.deposit ?? NO_DEPOSIT, weather: given.weather ?? weatherFromTreatment(/** @type {any} */ (cancellation)) }
  /** @param {keyof typeof CONTRACT} kind */
  const pick = (kind) => structuredClone(Object.fromEntries(CONTRACT[kind].map((k) => [k, /** @type {any} */ (policies[kind])[k]])))
  return /** @type {Terms} */ ({ cancellation: pick('cancellation'), deposit: pick('deposit'), weather: pick('weather') })
}

/**
 * The library policies that apply to a pairing, each with the layer that set
 * it: the offering, then the tour type, then the company's first policy of
 * that kind (PRD §4 Principle 3, SDD §5.2 "offering → tour type → company
 * default"). Weather follows the tour type alone.
 *
 * @param {import('../api/store').WorkspaceState} s
 * @param {{ cancellationPolicyId?: string | null, depositPolicyId?: string | null }} offering
 * @param {{ cancellationPolicyId: string, depositPolicyId: string, weatherPolicyId: string }} experience
 */
export function resolveTerms(s, offering, experience) {
  /**
   * @template {{ id: string }} P
   * @param {P[]} list @param {string | null | undefined} own @param {string | null | undefined} inherited
   */
  const pick = (list, own, inherited) => {
    const mine = own ? list.find((p) => p.id === own) : null
    if (mine) return { policy: mine, source: /** @type {'offering'|'experience'|'company'} */ ('offering') }
    const theirs = inherited ? list.find((p) => p.id === inherited) : null
    if (theirs) return { policy: theirs, source: /** @type {'offering'|'experience'|'company'} */ ('experience') }
    // The company's default for this kind (Settings), else its first.
    const fallback = list.find((p) => Object.values(s.workspace.defaultPolicies ?? {}).includes(p.id)) ?? list[0]
    return { policy: fallback, source: /** @type {'offering'|'experience'|'company'} */ ('company') }
  }
  const cancellation = pick(s.cancellationPolicies, offering.cancellationPolicyId, experience.cancellationPolicyId)
  return {
    cancellation,
    deposit: pick(s.depositPolicies, offering.depositPolicyId, experience.depositPolicyId),
    weather: canStore('weatherPolicies')
      ? pick(s.weatherPolicies, null, experience.weatherPolicyId)
      : { policy: weatherFromTreatment(cancellation.policy), source: cancellation.source },
  }
}

/** Terms when there is no cancellation policy to go by: no refund ladder to quote. */
export const NO_CANCELLATION = { id: '', name: 'No cancellation terms on record', version: '', tiers: [], freeRebookDays: 0, rebookFee: money(0), weatherTreatment: 'full_refund' }

/** Terms when a tour type has no deposit policy: nothing is split off, everything is due with the booking. @type {DepositTerms} */
export const NO_DEPOSIT = { id: '', name: 'No deposit policy', version: '', type: 'full', percent: null, amount: null, stages: [], balanceDaysBefore: null, refundable: true }

/**
 * The terms a form's choices make, to preview before they're saved — or
 * null while there's no cancellation policy to show. Connected, the weather
 * terms come from the cancellation policy, and no deposit policy is allowed.
 *
 * @param {import('../api/store').WorkspaceState} s
 * @param {{ cancellationPolicyId: string | null, depositPolicyId: string | null, weatherPolicyId?: string | null }} ids
 * @returns {Terms | null}
 */
export function previewTerms(s, ids) {
  /** @template {{ id: string }} P @param {P[]} list @param {string | null | undefined} id */
  const find = (list, id) => list.find((p) => p.id === id) ?? null
  const cancellation = find(s.cancellationPolicies, ids.cancellationPolicyId) ?? (canStore('weatherPolicies') ? s.cancellationPolicies[0] : null)
  if (!cancellation) return null
  const weather = canStore('weatherPolicies') ? (find(s.weatherPolicies, ids.weatherPolicyId) ?? s.weatherPolicies[0]) : weatherFromTreatment(cancellation)
  if (!weather) return null
  const deposit = find(s.depositPolicies, ids.depositPolicyId) ?? (canStore('weatherPolicies') ? s.depositPolicies[0] : null) ?? NO_DEPOSIT
  return snapshotTerms({ cancellation, deposit, weather })
}

/** "Standard charter v2.1", or just the name where there's no version. @param {{ name: string, version?: string | number | null }} p */
export const policyLabel = (p) => (p.version ? `${p.name} v${p.version}` : p.name)

/* ---------------------------------------------------------------------------
   Refunds
--------------------------------------------------------------------------- */

/**
 * The refund a cancellation would produce, before anything is confirmed.
 *
 * An operator cancellation — weather or otherwise — refunds everything paid.
 * A customer cancellation takes the tier that applies at that moment, and a
 * non-refundable deposit is kept back before the tier is applied.
 *
 * @param {{
 *   terms: Terms,
 *   paid: import('./money').Money,
 *   hoursBefore: number,
 *   initiator: CancellationInitiator,
 *   deposit?: import('./money').Money | null,
 * }} input
 */
export function refundPreview({ terms, paid, hoursBefore, initiator, deposit = null }) {
  if (initiator !== 'customer') {
    return { percent: 100, amount: paid, retained: money(0, paid.currency), tier: 'Operator cancellation · full refund of amount paid' }
  }
  const tiers = sortTiers(terms.cancellation.tiers)
  const index = tiers.findIndex((t) => hoursBefore >= t.minHours)
  const tier = tiers[index === -1 ? tiers.length - 1 : index]
  const tierText = describeCancellation(terms.cancellation)[index === -1 ? tiers.length - 1 : index]
  const keepsDeposit = !terms.deposit.refundable && deposit && deposit.amount_cents > 0 && terms.deposit.type !== 'full' && terms.deposit.type !== 'none'
  const retainedDeposit = keepsDeposit ? Math.min(paid.amount_cents, deposit.amount_cents) : 0
  const refundable = money(paid.amount_cents - retainedDeposit, paid.currency)
  // What the step's percentage is of: everything that can come back, or only the deposit or the balance paid.
  const depositPaid = Math.min(paid.amount_cents, deposit?.amount_cents ?? 0)
  const basis =
    tier.appliesTo === 'deposit_only'
      ? money(keepsDeposit ? 0 : depositPaid, paid.currency)
      : tier.appliesTo === 'balance_only'
        ? money(paid.amount_cents - depositPaid, paid.currency)
        : refundable
  const gross = tier.refundPercent === 0 ? 0 : percentOf(basis, tier.refundPercent).amount_cents
  // A step's fee is kept on top of its percentage, and nothing comes back beyond what can.
  const amount = money(Math.min(refundable.amount_cents, Math.max(0, gross - (tier.fee?.amount_cents ?? 0))), paid.currency)
  return {
    percent: tier.refundPercent,
    amount,
    retained: money(paid.amount_cents - amount.amount_cents, paid.currency),
    tier: keepsDeposit ? `${tierText} · the ${formatMoney(money(retainedDeposit, paid.currency), { cents: true })} deposit isn’t refundable` : tierText,
  }
}

/* ---------------------------------------------------------------------------
   Library editing
--------------------------------------------------------------------------- */

/**
 * The next version number: "2.1" → "2.2".
 *
 * @param {string} version
 */
export function nextVersion(version) {
  const [major, minor = '0'] = version.split('.')
  return `${major}.${Number(minor) + 1}`
}

/**
 * When one of the API's cancellation tiers starts, in hours — what the
 * console works in. Its ladder is in days since December 2026; the terms kept
 * with a booking made before then are in hours.
 *
 * @param {{ days_before_start?: number | string | null, hours_before_start?: number | string | null }} t
 */
export const tierHours = (t) => (t.days_before_start !== null && t.days_before_start !== undefined ? Number(t.days_before_start) * 24 : Number(t.hours_before_start ?? 0))

/**
 * Why a cancellation ladder can't be saved, or null (SDD §5.12: "tiers
 * strictly decreasing in hours before start; refund percentages between 0
 * and 100").
 *
 * @param {Tier[]} tiers
 */
export function tierProblem(tiers) {
  if (!tiers.length) return 'Add at least one step to the ladder.'
  for (const t of tiers) {
    if (!Number.isInteger(t.minHours) || t.minHours < 0) return 'Each step starts a whole number of hours (or days) before departure.'
    if (!Number.isFinite(t.refundPercent) || t.refundPercent < 0 || t.refundPercent > 100) return 'Refunds are between 0% and 100%.'
    if (t.fee && !(t.fee.amount_cents >= 0)) return 'A step’s fee is zero or more.'
    if (t.appliesTo && !APPLIES_TO[t.appliesTo]) return 'Choose what each step refunds a share of.'
  }
  const hours = tiers.map((t) => t.minHours)
  if (new Set(hours).size !== hours.length) return 'Two steps start at the same point — merge them.'
  if (!hours.includes(0)) return 'The last step must run up to departure (0 hours), so every cancellation has an answer.'
  return null
}

/**
 * A warning for a ladder that gives more back the later someone cancels —
 * allowed, but almost always a typo.
 *
 * @param {Tier[]} tiers
 */
export function tierWarning(tiers) {
  const sorted = sortTiers(tiers)
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].refundPercent > sorted[i - 1].refundPercent) return 'A later step refunds more than an earlier one. Customers would do better cancelling late.'
  }
  return null
}

const isWhole = (/** @type {unknown} */ n, min = 0) => Number.isInteger(n) && /** @type {number} */ (n) >= min

/**
 * Why a policy can't be published, or null — checked as it's typed, and
 * again by the action.
 *
 * @param {keyof typeof POLICY_KINDS} kind
 * @param {any} d
 */
export function policyProblem(kind, d) {
  if (!d.name?.trim()) return 'Name the policy so staff can pick it from a list.'
  if (kind === 'cancellation') {
    const tiers = tierProblem(d.tiers)
    if (tiers) return tiers
    if (canStore('rebookTerms')) {
      if (!isWhole(d.freeRebookDays) || d.freeRebookDays > 365) return 'Free moves run up to a whole number of days before departure, 0–365.'
      if (!(d.rebookFee?.amount_cents >= 0)) return 'The rebooking fee is zero or more.'
    }
    if (!canStore('weatherPolicies') && !WEATHER_TREATMENTS[/** @type {keyof typeof WEATHER_TREATMENTS} */ (d.weatherTreatment)]) return 'Choose what a weather cancellation gets.'
    if ((d.displayText ?? '').length > 2000) return 'Keep the wording for customers under 2,000 characters.'
  }
  if (kind === 'deposit') {
    if (!DEPOSIT_TYPES[/** @type {keyof typeof DEPOSIT_TYPES} */ (d.type)]) return 'Choose what’s due at booking.'
    if (d.type === 'percent' && !(Number.isFinite(d.percent) && d.percent > 0 && d.percent < 100)) return 'A deposit is more than 0% and under 100% — choose “paid in full” for 100%.'
    if (d.type === 'fixed' && !(d.amount?.amount_cents > 0)) return 'Enter the deposit amount.'
    if (d.type !== 'full') {
      // Blank is "with the booking", which the API allows; otherwise 0–365 days before.
      if (d.balanceDaysBefore !== null && (!isWhole(d.balanceDaysBefore) || d.balanceDaysBefore > 365)) return 'The balance falls due 0–365 days before departure — or leave it blank for with the booking.'
      let total = d.type === 'percent' ? d.percent : 0
      for (const st of d.stages) {
        if (!isWhole(st.percent, 1) || st.percent > 99) return 'Each instalment is between 1% and 99%.'
        if (!isWhole(st.daysBefore, 1) || st.daysBefore <= (d.balanceDaysBefore ?? 0)) return `Each instalment falls due before the balance — more than ${d.balanceDaysBefore ?? 0} days before departure.`
        total += st.percent
      }
      if (total >= 100) return 'The deposit and instalments add up to 100% or more — leave something for the balance.'
    }
  }
  if (kind === 'weather') {
    if (!isWhole(d.decisionHours) || d.decisionHours > 168) return 'The weather call is made 0–168 hours before departure.'
    if (!d.offers.length || d.offers.some((/** @type {string} */ o) => !WEATHER_OFFERS[/** @type {keyof typeof WEATHER_OFFERS} */ (o)])) return 'Choose what the guest is offered.'
    if (!d.offers.includes('full_refund') && !d.offers.includes('credit')) return 'Offer a refund or a credit too — a guest who can’t make another date mustn’t be left with nothing.'
  }
  return null
}

/** Statuses that still hold a trip (mirrors domain/bookings.js, which imports this module). */
const LIVE = new Set(['held', 'pending_payment', 'confirmed', 'checked_in', 'in_progress'])

/**
 * Upcoming bookings that agreed to a library policy, by version — so the
 * editor can say "these keep v2.1".
 *
 * @param {import('../api/store').WorkspaceState} s
 * @param {keyof typeof POLICY_KINDS} kind
 * @param {string} policyId
 */
export function bookingsOnPolicy(s, kind, policyId) {
  const now = s.workspace.now
  return s.bookings.filter((b) => b.terms?.[kind]?.id === policyId && LIVE.has(b.status) && b.ends_at > now)
}
