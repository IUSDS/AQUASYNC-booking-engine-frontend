import { formatMoney } from './money'
import { formatCalendarDate, weekdayOf } from './time'
import { daysLabel } from './slots'

/**
 * Fees, taxes, discounts and credits (PRD §11.3 Screen 16, SDD §5.6).
 *
 * Each is a company-level rule the price engine reads when it builds a
 * booking's lines; none of them is ever re-read for a booking already made —
 * the lines it was sold with are its invoice.
 *
 * - **Fee rules** — fixed or a percentage; per booking, per person or per
 *   hour; taxable or not; for the whole company, some tour types or some
 *   offerings, optionally private or shared trips only, optionally only for
 *   departures between two dates. A fee shows either as a surcharge (fuel,
 *   extra crew) or as a fee (service, dockage), which sets where it sits in
 *   the lines.
 * - **Tax rules** — a rate and jurisdiction, added on top or already included
 *   in the prices, applied to the charter, the add-ons, the taxable fees
 *   and/or the gratuity, in a set order, for the whole company or one tour
 *   type or offering, optionally between two dates. Taxes are worked out after
 *   discounts.
 *
 * Connected to the booking service, a fee, tax or discount is paused by
 * archiving it (and resumed by restoring it), names one tour type or offering
 * rather than several, and keeps no note or history (`canStore`).
 * - **Discounts** — a code, or automatic when a booking qualifies; a window,
 *   days, a minimum lead time, usage limits and whether it combines with others.
 * - **Credits** — credit notes and gift certificates with a balance, an
 *   expiry and a redemption ledger. Applied last, after discounts and tax.
 *
 * @typedef {import('./money').Money} Money
 * @typedef {{ kind: 'company' } | { kind: 'experience' | 'offering', ids: string[] }} RuleScope
 * @typedef {{
 *   id: string, name: string, line: 'surcharge'|'fee', calc: 'percent'|'fixed', percent: number | null, amount: Money | null,
 *   per: 'booking'|'person'|'hour', taxable: boolean, scope: RuleScope, mode: 'any'|'exclusive'|'shared',
 *   validFrom: string | null, validTo: string | null, sortOrder?: number, code?: string | null,
 *   status: 'active'|'paused', note: string, updatedAt: string, audit: object[],
 * }} FeeRule
 * @typedef {{
 *   id: string, name: string, jurisdiction: string, percent: number, treatment: 'additive'|'inclusive',
 *   appliesTo: { charter: boolean, addons: boolean, fees: boolean, gratuity?: boolean }, order: number, compound: boolean,
 *   scope: RuleScope, validFrom: string | null, validTo: string | null, code?: string | null,
 *   status: 'active'|'paused', updatedAt: string, audit: object[],
 * }} TaxRule
 * @typedef {{
 *   id: string, code: string | null, name: string, calc: 'percent'|'fixed', percent: number | null, amount: Money | null,
 *   validFrom: string | null, validTo: string | null, days: number[] | null, minLeadDays: number | null,
 *   usageLimit: number | null, perCustomerLimit: number | null, scope: RuleScope, stacks: boolean,
 *   timesRedeemed?: number,
 *   status: 'active'|'paused', note: string, updatedAt: string, audit: object[],
 * }} Discount
 * @typedef {{
 *   id: string, code: string, kind: 'credit_note'|'gift_certificate', customerId: string | null, holder: string,
 *   amount: Money, issuedOn: string, expiresOn: string | null, reason: string, sourceBookingId: string | null,
 *   status: 'active'|'void', redemptions: { id: string, bookingId: string, at: string, amount: Money }[], audit: object[],
 * }} Credit
 */

export const FEE_PER = {
  booking: { label: 'Per booking', short: 'per booking' },
  person: { label: 'Per person', short: 'per guest' },
  hour: { label: 'Per hour', short: 'per hour' },
}

export const FEE_LINES = {
  surcharge: { label: 'Surcharge', description: 'Fuel, extra crew, delivery. Listed straight after the add-ons.' },
  fee: { label: 'Fee', description: 'Service, booking, dockage, cleaning. Listed after surcharges, before tax.' },
}

export const FEE_MODES = {
  any: 'Every trip',
  exclusive: 'Private charters only',
  shared: 'Shared trips only',
}

export const TAX_TREATMENTS = {
  additive: { label: 'Added on top', description: 'Prices are shown before tax; the tax is added as its own line.' },
  inclusive: { label: 'Included in prices', description: 'Prices already contain the tax. The line shows how much of the total it is.' },
}

export const CREDIT_KINDS = {
  credit_note: { label: 'Credit note', description: 'Issued to a customer — after a cancellation, or as goodwill.' },
  gift_certificate: { label: 'Gift certificate', description: 'Bought or given; whoever has the code can use it.' },
}

/* ---------------------------------------------------------------------------
   Words
--------------------------------------------------------------------------- */

/** "5%", "$100", "$3 per guest". @param {Pick<FeeRule, 'calc' | 'percent' | 'amount' | 'per'>} f */
export function feeValue(f) {
  if (f.calc === 'percent') return `${f.percent}%`
  return `${f.amount ? formatMoney(f.amount, { cents: true }) : '—'}${f.per === 'booking' ? '' : ` ${FEE_PER[f.per].short}`}`
}

/**
 * "Every trip", "Private charters only · Celebration charter".
 *
 * @param {{ experiences: { id: string, name: string }[], offeringNames: Map<string, string> }} names
 * @param {RuleScope} scope
 * @param {FeeRule['mode']} [mode]
 */
export function scopeLabel(names, scope, mode = 'any') {
  const where =
    scope.kind === 'company'
      ? null
      : scope.kind === 'experience'
        ? scope.ids.map((id) => names.experiences.find((x) => x.id === id)?.name ?? 'A removed tour type').join(', ')
        : scope.ids.map((id) => names.offeringNames.get(id) ?? 'A removed offering').join(', ')
  if (!where) return FEE_MODES[mode]
  return mode === 'any' ? where : `${FEE_MODES[mode]} · ${where}`
}

/** "10% off", "$250 off". @param {Pick<Discount, 'calc' | 'percent' | 'amount'>} d */
export const discountValue = (d) => (d.calc === 'percent' ? `${d.percent}% off` : `${d.amount ? formatMoney(d.amount) : '—'} off`)

/**
 * What a customer has to do, or be, to get a discount — in one line.
 *
 * @param {Discount} d
 */
export function discountConditions(d) {
  const parts = []
  if (d.days) parts.push(`${daysLabel(d.days)} departures`)
  if (d.minLeadDays) parts.push(`booked ${d.minLeadDays}+ days ahead`)
  parts.push(d.validTo ? `until ${formatCalendarDate(d.validTo, 'medium')}` : d.validFrom ? `from ${formatCalendarDate(d.validFrom, 'medium')}` : 'any time')
  const line = parts.join(' · ')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/* ---------------------------------------------------------------------------
   Which rules apply
--------------------------------------------------------------------------- */

/**
 * @typedef {{
 *   offeringId: string, experienceId: string, mode: 'exclusive'|'shared',
 *   bookedOn: string, date: string, leadDays: number, customerId: string | null,
 * }} ChargeContext
 */

/** @param {RuleScope} scope @param {ChargeContext} ctx */
const inScope = (scope, ctx) =>
  scope.kind === 'company' || (scope.kind === 'experience' ? scope.ids.includes(ctx.experienceId) : scope.ids.includes(ctx.offeringId))

/** Whether a fee or tax is in force for this departure's date. @param {{ validFrom?: string | null, validTo?: string | null }} r @param {string} date */
const inWindow = (r, date) => (!r.validFrom || r.validFrom <= date) && (!r.validTo || date <= r.validTo)

/** "From Jan 1, 2027", "Until Dec 31, 2026", "Jan 1 – Mar 31, 2027", or null when always. @param {{ validFrom?: string | null, validTo?: string | null }} r */
export function windowLabel(r) {
  if (r.validFrom && r.validTo) return `${formatCalendarDate(r.validFrom, 'medium')} – ${formatCalendarDate(r.validTo, 'medium')}`
  if (r.validFrom) return `From ${formatCalendarDate(r.validFrom, 'medium')}`
  if (r.validTo) return `Until ${formatCalendarDate(r.validTo, 'medium')}`
  return null
}

/**
 * The fees a trip carries, surcharges first.
 *
 * @param {FeeRule[]} fees
 * @param {ChargeContext} ctx
 */
export function feesFor(fees, ctx) {
  return fees
    .filter((f) => f.status === 'active' && inScope(f.scope, ctx) && (f.mode === 'any' || f.mode === ctx.mode) && inWindow(f, ctx.date))
    .sort((a, b) => (a.line === b.line ? (a.sortOrder ?? 0) - (b.sortOrder ?? 0) : a.line === 'surcharge' ? -1 : 1))
}

/**
 * The taxes a trip carries, in the order they're worked out.
 *
 * @param {TaxRule[]} taxes
 * @param {ChargeContext} [ctx] Without one, every active tax.
 */
export const taxesFor = (taxes, ctx) =>
  taxes.filter((t) => t.status === 'active' && (!ctx || ((!t.scope || inScope(t.scope, ctx)) && inWindow(t, ctx.date)))).sort((a, b) => a.order - b.order)

/**
 * Bookings that used a discount — the usage count behind its limits. Quotes
 * and abandoned checkouts don't count; a cancelled booking still does, as the
 * code was redeemed.
 *
 * @param {{ id: string, customerId: string, status: string, price: { lines: { kind: string, ref?: string }[] } }[]} bookings
 * @param {string} discountId
 */
export function discountUses(bookings, discountId) {
  return bookings.filter(
    (b) => !['quote', 'expired', 'abandoned', 'held'].includes(b.status) && b.price.lines.some((l) => l.kind === 'discount' && l.ref === discountId),
  )
}

/**
 * Why a discount doesn't apply to this trip, or null when it does.
 *
 * @param {Discount} d
 * @param {ChargeContext} ctx
 * @param {Parameters<typeof discountUses>[0]} bookings
 */
export function discountMiss(d, ctx, bookings) {
  if (d.status !== 'active') return `${d.code ?? d.name} is paused.`
  if (d.validFrom && ctx.bookedOn < d.validFrom) return `${d.code ?? d.name} can be used from ${formatCalendarDate(d.validFrom, 'medium')}.`
  if (d.validTo && ctx.bookedOn > d.validTo) return `${d.code ?? d.name} ended on ${formatCalendarDate(d.validTo, 'medium')}.`
  if (!inScope(d.scope, ctx)) return `${d.code ?? d.name} isn’t valid for this experience.`
  if (d.days && !d.days.includes(weekdayOf(ctx.date))) return `${d.code ?? d.name} is for ${daysLabel(d.days).toLowerCase()} departures.`
  if (d.minLeadDays && ctx.leadDays < d.minLeadDays) return `${d.code ?? d.name} needs booking ${d.minLeadDays} days ahead.`
  const used = discountUses(bookings, d.id)
  // The booking service counts redemptions itself.
  if (d.usageLimit !== null && Math.max(used.length, d.timesRedeemed ?? 0) >= d.usageLimit) return `${d.code ?? d.name} has been used all ${d.usageLimit} times.`
  if (d.perCustomerLimit !== null && ctx.customerId && used.filter((b) => b.customerId === ctx.customerId).length >= d.perCustomerLimit) {
    return `This customer has already used ${d.code ?? d.name}${d.perCustomerLimit > 1 ? ` ${d.perCustomerLimit} times` : ''}.`
  }
  return null
}

/**
 * The discounts a trip gets: every automatic discount it qualifies for, plus
 * the code typed in. When any of them doesn't combine, only the biggest
 * saving applies — and the others are named, so nobody wonders where they went.
 *
 * @param {Discount[]} discounts
 * @param {ChargeContext} ctx
 * @param {Parameters<typeof discountUses>[0]} bookings
 * @param {string | null | undefined} code
 * @param {(d: Discount) => number} saving Cents this discount would take off.
 */
export function chooseDiscounts(discounts, ctx, bookings, code, saving) {
  const wanted = code?.trim().toUpperCase() || null
  const entered = wanted ? discounts.find((d) => d.code?.toUpperCase() === wanted) ?? null : null
  const codeProblem = wanted ? (entered ? discountMiss(entered, ctx, bookings) : `${wanted} isn’t a discount code we know.`) : null
  const eligible = discounts.filter((d) => !d.code && !discountMiss(d, ctx, bookings))
  if (entered && !codeProblem) eligible.push(entered)
  if (eligible.length <= 1 || eligible.every((d) => d.stacks)) return { applied: eligible, skipped: [], codeProblem }
  const best = [...eligible].sort((a, b) => saving(b) - saving(a))[0]
  return { applied: [best], skipped: eligible.filter((d) => d !== best), codeProblem }
}

/* ---------------------------------------------------------------------------
   Credits
--------------------------------------------------------------------------- */

/** @param {Credit} c */
export const creditBalance = (c) => ({
  amount_cents: c.amount.amount_cents - c.redemptions.reduce((n, r) => n + r.amount.amount_cents, 0),
  currency: c.amount.currency,
})

/**
 * Where a credit stands: unredeemed, partly used, used, expired or void.
 *
 * @param {Credit} c
 * @param {string} today
 */
export function creditState(c, today) {
  if (c.status === 'void') return 'Void'
  const left = creditBalance(c).amount_cents
  if (left <= 0) return 'Used'
  if (c.expiresOn && c.expiresOn < today) return 'Expired'
  return c.redemptions.length ? 'Partly used' : 'Unredeemed'
}

/**
 * Why a credit can't pay for this booking, or null.
 *
 * @param {Credit | undefined} c
 * @param {string} code
 * @param {{ today: string, customerId: string | null }} ctx
 */
export function creditMiss(c, code, { today, customerId }) {
  if (!c) return `${code.trim().toUpperCase()} isn’t a credit or gift certificate we know.`
  const state = creditState(c, today)
  if (state === 'Void') return `${c.code} was voided.`
  if (state === 'Used') return `${c.code} has no balance left.`
  if (state === 'Expired') return `${c.code} expired on ${formatCalendarDate(c.expiresOn ?? today, 'medium')}.`
  if (c.kind === 'credit_note' && c.customerId && customerId && c.customerId !== customerId) return `${c.code} belongs to another customer.`
  return null
}
