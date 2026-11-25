import { money, parseAmount, toAmountInput } from '../../../../../domain/money'
import { crewRows, crewRules } from '../../crewRows'
import { resourceRows, resourceRules } from '../../resourceRows'

/**
 * The offering form: what this pairing sets for itself. Every field blank
 * means "inherit" — from the tour type, or the yacht — and the form says what
 * that inherited value is.
 *
 * @typedef {import('../../../../../api/store').WorkspaceState['offerings'][number]} OfferingRecord
 */

const text = (/** @type {number | null | undefined} */ n) => (n === null || n === undefined ? '' : String(n))
const number = (/** @type {string} */ t) => (t.trim() === '' ? null : Number(t))

/** @param {OfferingRecord} o */
export function offeringDraft(o) {
  return {
    capacityOverride: text(o.capacityOverride),
    minParty: text(o.minParty),
    maxParty: text(o.maxParty),
    priceOverride: o.priceOverride ? toAmountInput(o.priceOverride) : '',
    cancellationPolicyId: o.cancellationPolicyId ?? '',
    depositPolicyId: o.depositPolicyId ?? '',
    crew: crewRows(o.crewOverrides),
    ownResources: o.resourceRequirements !== null && o.resourceRequirements !== undefined,
    resources: resourceRows(o.resourceRequirements ?? []),
    departurePoint: o.departurePoint ?? '',
    departureMarinaId: /** @type {OfferingRecord & { departureMarinaId?: string | null }} */ (o).departureMarinaId ?? '',
    season: o.season ? { ...o.season } : null,
    headline: o.headline,
    description: o.description,
    media: o.media.map((m) => ({ ...m })),
  }
}

/** @param {ReturnType<typeof offeringDraft>} d */
export function offeringInput(d) {
  return {
    capacityOverride: number(d.capacityOverride),
    minParty: number(d.minParty),
    maxParty: number(d.maxParty),
    // An unreadable amount becomes −1 so the action refuses it with a sentence.
    priceOverride: d.priceOverride.trim() ? money(parseAmount(d.priceOverride) ?? -1) : null,
    cancellationPolicyId: d.cancellationPolicyId || null,
    depositPolicyId: d.depositPolicyId || null,
    crewOverrides: crewRules(d.crew),
    resourceRequirements: d.ownResources ? resourceRules(d.resources) : null,
    departurePoint: d.departurePoint.trim() || null,
    departureMarinaId: d.departureMarinaId || null,
    season: d.season,
    headline: d.headline,
    description: d.description,
    media: d.media,
  }
}
