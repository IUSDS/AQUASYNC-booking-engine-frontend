import { lookup, isLive } from './bookings'
import { localDate } from './time'
import { cardInForce, cardOfferings, seasonUsage } from './rates'
import { creditBalance, creditState, discountUses } from './charges'


/**
 * Pricing selectors — the questions that need the price library and the
 * catalog and bookings together (PRD §11.3 Screens 14–17).
 *
 * Every pricing screen has to say how far a change reaches: which offerings
 * a card prices, which tour types sell under a policy, how many bookings
 * already made keep their old prices.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {import('./rates').RateCard} RateCard
 */

/** "Private half-day charter", "Sunset cruise on Serenity". @param {State} s @param {RateCard['scope']} scope */
export function scopeName(s, scope) {
  const l = lookup(s)
  return scope.kind === 'experience' ? (l.experiences.get(scope.id)?.name ?? 'A removed tour type') : (l.resolvedOfferings.get(scope.id)?.name ?? 'A removed offering')
}

/** Offering names by id, for scope labels. @param {State} s */
export const offeringNames = (s) => new Map(lookup(s).offeringList.map((o) => [o.id, o.name]))

/**
 * Rate cards grouped by lineage — one row per card, its versions behind it —
 * with what each prices today.
 *
 * @param {State} s
 */
export function cardRows(s) {
  const today = s.workspace.today
  /** @type {Map<string, RateCard[]>} */
  const byLineage = new Map()
  for (const c of s.rateCards) byLineage.set(c.lineage, [...(byLineage.get(c.lineage) ?? []), c])
  return [...byLineage.values()]
    .map((versions) => {
      const sorted = [...versions].sort((a, b) => b.version - a.version)
      const published = sorted.find((c) => c.status === 'published') ?? null
      const draft = sorted.find((c) => c.status === 'draft') ?? null
      const lead = published ?? draft ?? sorted[0]
      const offerings = cardOfferings(s, lead)
      const pricingToday = offerings.filter((o) => cardInForce(s.rateCards, o, today)?.id === published?.id)
      return {
        lineage: lead.lineage,
        card: lead,
        published,
        draft,
        versions: sorted,
        scopeName: scopeName(s, lead.scope),
        offerings,
        pricingToday,
        upcoming: published && published.validTo && published.validTo < today ? 'ended' : published && published.validFrom > today ? 'future' : published ? 'now' : 'none',
      }
    })
    .sort((a, b) => (a.card.scope.kind === b.card.scope.kind ? a.scopeName.localeCompare(b.scopeName) || a.card.validFrom.localeCompare(b.card.validFrom) : a.card.scope.kind === 'experience' ? -1 : 1))
}

/**
 * Bookings already made for departures a card covers — they keep the prices
 * they were sold at, whatever is published now.
 *
 * @param {State} s
 * @param {RateCard} card
 */
export function bookingsInCardDates(s, card) {
  const ids = new Set(cardOfferings(s, card).map((o) => o.id))
  return s.bookings.filter((b) => {
    if (!isLive(b) || !ids.has(b.offeringId)) return false
    const date = localDate(b.starts_at, b.timezone)
    return date >= card.validFrom && (!card.validTo || date <= card.validTo) && date >= s.workspace.today
  })
}

/**
 * The tour types and offerings that sell under a policy — the editor names
 * them so an owner knows how far a change reaches.
 *
 * @param {State} s
 * @param {keyof typeof import('./policy').POLICY_KINDS} kind
 * @param {string} policyId
 */
export function policyReach(s, kind, policyId) {
  const field = `${kind}PolicyId`
  const l = lookup(s)
  const experiences = s.experiences.filter((x) => /** @type {any} */ (x)[field] === policyId && x.status !== 'retired')
  const offerings = kind === 'weather' ? [] : l.offeringList.filter((o) => /** @type {any} */ (o)[field] === policyId && o.status !== 'retired')
  return { experiences, offerings }
}

/** Seasons with the cards that price by them. @param {State} s */
export function seasonRows(s) {
  return s.seasons.map((season) => ({ season, usage: seasonUsage(s.rateCards, season.id) }))
}

/** Discounts with their usage so far — the booking service's count where it keeps one. @param {State} s */
export function discountRows(s) {
  return s.discounts.map((d) => ({ discount: d, uses: Math.max(discountUses(s.bookings, d.id).length, d.timesRedeemed ?? 0) }))
}

/** Credits with balance and state, newest first. @param {State} s */
export function creditRows(s) {
  const l = lookup(s)
  return [...s.credits]
    .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))
    .map((c) => ({
      credit: c,
      balance: creditBalance(c),
      state: creditState(c, s.workspace.today),
      customer: c.customerId ? (l.customers.get(c.customerId) ?? null) : null,
    }))
}
