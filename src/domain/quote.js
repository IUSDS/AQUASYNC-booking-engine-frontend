import { priceBooking } from './pricing'
import { apiPricing, cardDate, leadDaysFor, resolveRate } from './rates'
import { chooseDiscounts, creditBalance, creditMiss, feesFor, taxesFor } from './charges'

/**
 * The whole pricing pipeline for one trip (SDD §5.5–5.6): find the rate on
 * the rate card, pick the fee and tax rules that apply, decide which
 * discounts the trip gets, take a credit if one is given, and produce the
 * lines. Checkout, the quote composer, the phone booking form, rebooking and
 * the "What would this cost?" preview all call this — so they can't disagree.
 *
 * @typedef {import('./money').Money} Money
 * @typedef {{
 *   seasons: import('./rates').Season[],
 *   rateCards: import('./rates').RateCard[],
 *   feeRules: import('./charges').FeeRule[],
 *   taxRules: import('./charges').TaxRule[],
 *   discounts: import('./charges').Discount[],
 *   credits: import('./charges').Credit[],
 *   bookings: Parameters<typeof chooseDiscounts>[2],
 * }} PriceLibrary
 *
 * @typedef {{
 *   source: 'slot'|'entry'|'base', cardId: string | null, cardName: string | null, cardVersion: number | null,
 *   entryId: string | null, entryLabel: string | null,
 * }} RateSnapshot What a booking keeps about where its rate came from.
 */

/**
 * @param {PriceLibrary} lib
 * @param {{
 *   offeringId: string,
 *   experience: { id: string, name: string, basis: string, minimumGuests?: number | null, mode: string, variants: { id: string }[] },
 *   base: Money | null,
 *   slotPrice?: Money | null,
 *   variant: { id: string, label: string, priceModifierPercent: number } | null,
 *   durationMinutes: number,
 *   date: string,
 *   bookedOn: string,
 *   guests: number,
 *   addons?: { addon: { name: string, price: Money }, quantity: number }[],
 *   custom?: import('./pricing').CustomLineInput[],
 *   gratuityPercent?: number,
 *   customerId?: string | null,
 *   discountCode?: string | null,
 *   creditCode?: string | null,
 *   today: string,
 *   pin?: { cardId: string | null } | null,
 *   discountIds?: string[] | null,
 *   creditApplied?: { creditId: string, amount: Money } | null,
 * }} input
 */
export function quoteTrip(lib, input) {
  const { experience, guests, date, bookedOn } = input
  const leadDays = leadDaysFor(bookedOn, date)
  const pinned = input.pin ? { ...lib, rateCards: input.pin.cardId ? lib.rateCards.filter((c) => c.id === input.pin?.cardId).map(pinCard(cardDate(date, bookedOn))) : [] } : lib
  const rate = resolveRate(pinned, {
    offering: { id: input.offeringId, experienceId: experience.id },
    experience,
    base: input.base,
    slotPrice: input.slotPrice ?? null,
    date,
    bookedOn,
    variantId: input.variant?.id ?? null,
    leadDays,
    guests,
  })
  if (!rate.rate) return null

  const ctx = {
    offeringId: input.offeringId,
    experienceId: experience.id,
    mode: /** @type {'exclusive'|'shared'} */ (experience.mode),
    bookedOn,
    date,
    leadDays,
    customerId: input.customerId ?? null,
  }
  const common = {
    name: experience.name,
    rate,
    variant: input.variant,
    durationMinutes: input.durationMinutes,
    guests,
    addons: input.addons ?? [],
    custom: input.custom ?? [],
    fees: feesFor(lib.feeRules, ctx),
    taxes: taxesFor(lib.taxRules, ctx),
    gratuityPercent: input.gratuityPercent ?? 0,
  }

  // A discount's saving depends on this trip's charter rate, so price once
  // without any to compare them.
  const plain = priceBooking(common)
  const charter = plain.lines.filter((l) => l.kind === 'base' || l.kind === 'modifier').reduce((n, l) => n + l.amount.amount_cents, 0)
  const saving = (/** @type {import('./charges').Discount} */ d) =>
    d.calc === 'percent' ? Math.round((charter * (d.percent ?? 0)) / 100) : Math.min(d.amount?.amount_cents ?? 0, charter)
  const choice = input.discountIds
    ? { applied: lib.discounts.filter((d) => input.discountIds?.includes(d.id)), skipped: [], codeProblem: null }
    : chooseDiscounts(lib.discounts, ctx, lib.bookings, input.discountCode, saving)

  let creditProblem = null
  let credit = null
  let balance = null
  if (input.creditApplied) {
    credit = lib.credits.find((c) => c.id === input.creditApplied?.creditId) ?? null
    balance = input.creditApplied.amount
  } else if (input.creditCode?.trim()) {
    const code = input.creditCode.trim().toUpperCase()
    const found = lib.credits.find((c) => c.code.toUpperCase() === code)
    creditProblem = creditMiss(found, code, { today: input.today, customerId: ctx.customerId })
    if (!creditProblem && found) {
      credit = found
      balance = creditBalance(found)
    }
  }

  const priced = priceBooking({ ...common, discounts: choice.applied, credit, creditBalance: balance })
  /** @type {RateSnapshot} */
  const snapshot = {
    source: rate.source,
    cardId: rate.card?.id ?? null,
    cardName: rate.card?.name ?? null,
    // The booking service's cards have no versions.
    cardVersion: rate.card && !apiPricing() ? rate.card.version : null,
    entryId: rate.entry?.id ?? null,
    entryLabel: rate.entry?.label ?? null,
  }
  return {
    lines: priced.lines,
    total: priced.total,
    rate: snapshot,
    /** Why it came out this way — for previews, never stored on a booking. */
    why: { resolution: rate, leadDays, discounts: choice, creditProblem, credit: credit && balance ? { credit, balance } : null },
  }
}

/**
 * A pinned card keeps pricing a booking's later changes (a bigger party) the
 * way it was first priced, whatever has been published since.
 *
 * @param {string} date
 */
const pinCard = (date) => (/** @type {import('./rates').RateCard} */ c) => ({
  ...c,
  status: /** @type {const} */ ('published'),
  validFrom: c.validFrom < date ? c.validFrom : date,
  validTo: null,
})

/**
 * Just the parts a booking keeps.
 *
 * @param {NonNullable<ReturnType<typeof quoteTrip>>} q
 */
export const priceSnapshot = (q) => ({ lines: q.lines, total: q.total, rate: q.rate })

/**
 * "Half-day rates 2026 v2 · Weekend rate", "Base rate · no rate card in force".
 *
 * @param {RateSnapshot | undefined | null} r
 */
export function rateSourceLabel(r) {
  if (!r) return 'Priced before rate cards'
  if (r.source === 'slot') return 'This departure’s own price'
  if (!r.cardId) return 'The offering’s base rate · no rate card in force'
  const card = r.cardVersion ? `${r.cardName} v${r.cardVersion}` : r.cardName
  return r.source === 'entry' && r.entryLabel ? `${card} · ${r.entryLabel}` : `${card} · no entry matched, so the base rate`
}

/** The credit redemption a booking's price makes, if any. @param {{ lines: { kind: string, ref?: string, amount: Money }[] }} price */
export function creditUse(price) {
  const line = price.lines.find((l) => l.kind === 'credit' && l.ref)
  return line ? { creditId: /** @type {string} */ (line.ref), amount: line.amount } : null
}

/** The discounts a booking's price applied. @param {{ lines: { kind: string, ref?: string }[] }} price */
export const discountIdsOf = (price) => price.lines.filter((l) => l.kind === 'discount' && l.ref).map((l) => /** @type {string} */ (l.ref))
