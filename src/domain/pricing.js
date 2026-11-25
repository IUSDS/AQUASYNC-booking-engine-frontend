import { money, percentOf, sumMoney } from './money'
import { addDays, daysBetween } from './time'

/**
 * Price resolution — the front-end mirror of the pricing engine (PRD §8.2
 * Screen 5, §11.3 Screens 15–16, SDD §5.5–5.6).
 *
 * Lines always come out in the PRD's fixed order, so a quote, a checkout, the
 * portal and a refund preview list the same things in the same place:
 * base → seasonal/day modifiers → add-ons → custom lines → surcharges → fees →
 * taxes → gratuity → discounts → credits.
 *
 * What goes in has already been chosen: the rate from the rate card
 * (`domain/rates`), the fee and tax rules that apply, the discounts the trip
 * gets and the credit paying towards it (`domain/charges`). This module only
 * does the arithmetic, so every surface gets the same cents.
 *
 * Money stays in integer cents throughout; percentages round once, per line.
 * Taxes are worked out after discounts. A tax already included in the prices
 * is listed for the receipt but not added again.
 *
 * @typedef {'base'|'modifier'|'addon'|'custom'|'surcharge'|'fee'|'tax'|'gratuity'|'discount'|'credit'} LineKind
 *
 * @typedef {{
 *   kind: LineKind,
 *   label: string,
 *   detail?: string,
 *   amount: import('./money').Money,
 *   reason?: string,
 *   ref?: string,
 *   taxable?: boolean,
 *   included?: boolean,
 * }} PriceLine
 *
 * @typedef {{ label: string, amount_cents: number, reason: string }} CustomLineInput
 *
 * @typedef {{
 *   rate: import('./money').Money | null,
 *   base: import('./money').Money | null,
 *   basis: string,
 *   minimumGuests: number | null,
 *   minimumAmount?: import('./money').Money | null,
 *   source: 'slot'|'entry'|'base',
 *   entry: import('./rates').RateEntry | null,
 *   adjust: { percent: number } | null,
 *   ownVariantRate: boolean,
 * }} ResolvedRate
 */

export const LINE_ORDER = [
  'base',
  'modifier',
  'addon',
  'custom',
  'surcharge',
  'fee',
  'tax',
  'gratuity',
  'discount',
  'credit',
]

/** Kinds that reduce the total, shown with a minus sign. */
export const DEDUCTIONS = new Set(['discount', 'credit'])

/** "per charter" → "charter", for "+10% on the charter rate". */
const RATE_WORD = { per_charter: 'charter', per_person: 'per-person', per_hour: 'hourly', per_person_min: 'per-person' }

/**
 * @param {{
 *   name: string,
 *   rate: ResolvedRate,
 *   variant?: { label: string, priceModifierPercent: number } | null,
 *   durationMinutes: number,
 *   guests: number,
 *   addons?: { addon: { name: string, price: import('./money').Money, basis?: string, taxable?: boolean }, quantity: number }[],
 *   custom?: CustomLineInput[],
 *   fees?: import('./charges').FeeRule[],
 *   taxes?: import('./charges').TaxRule[],
 *   gratuityPercent?: number,
 *   discounts?: import('./charges').Discount[],
 *   credit?: import('./charges').Credit | null,
 *   creditBalance?: import('./money').Money | null,
 * }} input
 * @returns {{ lines: PriceLine[], total: import('./money').Money }}
 */
export function priceBooking({
  name,
  rate,
  variant = null,
  durationMinutes,
  guests,
  addons = [],
  custom = [],
  fees = [],
  taxes = [],
  gratuityPercent = 0,
  discounts = [],
  credit = null,
  creditBalance = null,
}) {
  const unit = rate.adjust ? rate.base : rate.rate
  if (!unit) throw new Error('priceBooking needs a rate')
  const currency = unit.currency
  /** @type {PriceLine[]} */
  const lines = []
  const word = RATE_WORD[/** @type {keyof typeof RATE_WORD} */ (rate.basis)] ?? 'charter'

  // Base — the winning rule names itself, so the customer can see why today's
  // rate differs from the brochure.
  const base = baseRate(unit, { basis: rate.basis, minimumGuests: rate.minimumGuests, minimumAmount: rate.minimumAmount ?? null }, guests, durationMinutes)
  const ruleName = rate.entry?.label || null
  const detail =
    rate.source === 'slot'
      ? `${base.detail} · this departure’s own price`
      : rate.source === 'entry' && !rate.adjust && ruleName
        ? rate.basis === 'per_charter'
          ? / rate$/i.test(ruleName)
            ? ruleName
            : `${ruleName} rate`
          : `${base.detail} · ${ruleName}`
        : base.detail
  lines.push({ kind: 'base', label: name, detail, amount: base.amount })

  // A rule that moves the base rate gets its own line ("Weekend rate +10%"),
  // as does a variant's modifier — both read as reasons, not quiet changes.
  if (rate.adjust?.percent) {
    const p = rate.adjust.percent
    lines.push({
      kind: 'modifier',
      label: ruleName ?? 'Rate adjustment',
      detail: `${p > 0 ? '+' : '−'}${Math.abs(p)}% on the ${word} rate`,
      amount: percentOf(base.amount, p),
    })
  }
  if (variant?.priceModifierPercent && !rate.ownVariantRate && rate.source !== 'slot') {
    lines.push({
      kind: 'modifier',
      label: `${variant.label} rate`,
      detail: `${variant.priceModifierPercent > 0 ? '+' : ''}${variant.priceModifierPercent}% on the ${word} rate`,
      amount: percentOf(base.amount, variant.priceModifierPercent),
    })
  }

  for (const { addon, quantity } of addons) {
    if (quantity < 1) continue
    // An add-on priced per person or per hour multiplies out by the party or the trip (SDD §5.5 step 5).
    const hoursLong = durationMinutes / 60
    const per =
      addon.basis === 'per_person'
        ? { factor: guests, words: ` × ${guests} guest${guests === 1 ? '' : 's'}` }
        : addon.basis === 'per_hour'
          ? { factor: hoursLong, words: ` × ${Number(hoursLong.toFixed(2))} h` }
          : { factor: 1, words: '' }
    lines.push({
      kind: 'addon',
      label: addon.name,
      detail: quantity > 1 || per.words ? `${quantity > 1 ? `${quantity} × ` : ''}${formatCents(addon.price)}${per.words}` : undefined,
      amount: money(Math.round(addon.price.amount_cents * quantity * per.factor), currency),
      taxable: addon.taxable !== false,
    })
  }

  for (const line of custom) {
    lines.push({ kind: 'custom', label: line.label, reason: line.reason, amount: money(line.amount_cents, currency) })
  }

  // Surcharges, then fees. A percentage is of everything listed above it.
  const hours = durationMinutes / 60
  for (const f of fees) {
    const above = sumMoney(lines.map((l) => l.amount), currency)
    let amount
    let feeDetail
    if (f.calc === 'percent') {
      amount = percentOf(above, f.percent ?? 0)
      feeDetail = `${f.percent}%`
    } else {
      const each = f.amount?.amount_cents ?? 0
      const count = f.per === 'person' ? guests : f.per === 'hour' ? hours : 1
      amount = money(Math.round(each * count), currency)
      feeDetail =
        f.per === 'person'
          ? `${guests} × ${formatCents(money(each))}`
          : f.per === 'hour'
            ? `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h × ${formatCents(money(each))}`
            : 'Per booking'
    }
    if (amount.amount_cents) lines.push({ kind: f.line, label: f.name, detail: feeDetail, amount, ref: f.id, taxable: f.taxable })
  }

  // Discounts come off the charter rate — the base and its modifiers — and
  // never take it below zero.
  const charter = sumMoney(lines.filter((l) => l.kind === 'base' || l.kind === 'modifier').map((l) => l.amount), currency).amount_cents
  /** @type {PriceLine[]} */
  const discountLines = []
  let left = Math.max(0, charter)
  for (const d of discounts) {
    const want = d.calc === 'percent' ? Math.round((charter * (d.percent ?? 0)) / 100) : (d.amount?.amount_cents ?? 0)
    const off = Math.min(want, left)
    left -= off
    if (off <= 0) continue
    discountLines.push({
      kind: 'discount',
      label: d.code ? `${d.code} · ${d.name}` : d.name,
      detail: d.calc === 'percent' ? `${d.percent}% off the ${word} rate` : `Off the ${word} rate`,
      amount: money(off, currency),
      ref: d.id,
    })
  }
  const discounted = discountLines.reduce((n, l) => n + l.amount.amount_cents, 0)

  // Gratuity is a share of the charter rate; a tax may cover it, so it's known before the taxes.
  const gratuity = gratuityPercent > 0 ? percentOf(base.amount, gratuityPercent) : null

  // Taxes, in order, on what each applies to — after discounts.
  const sumOf = (/** @type {(l: PriceLine) => boolean} */ test) => lines.filter(test).reduce((n, l) => n + l.amount.amount_cents, 0)
  const charterLines = sumOf((l) => l.kind === 'base' || l.kind === 'modifier' || l.kind === 'custom')
  const addonLines = sumOf((l) => l.kind === 'addon' && l.taxable !== false)
  const taxableFees = sumOf((l) => (l.kind === 'surcharge' || l.kind === 'fee') && Boolean(l.taxable))
  let taxesSoFar = 0
  for (const t of taxes) {
    const on = Math.max(
      0,
      (t.appliesTo.charter ? charterLines - discounted : 0) +
        (t.appliesTo.addons ? addonLines : 0) +
        (t.appliesTo.fees ? taxableFees : 0) +
        (t.appliesTo.gratuity && gratuity ? gratuity.amount_cents : 0) +
        (t.compound ? taxesSoFar : 0),
    )
    const inclusive = t.treatment === 'inclusive'
    const amount = Math.round(inclusive ? (on * t.percent) / (100 + t.percent) : (on * t.percent) / 100)
    taxesSoFar += amount
    lines.push({
      kind: 'tax',
      label: t.name,
      detail: `${t.percent}% on ${formatCents(money(on))}${inclusive ? ' · already in the prices above' : ''}`,
      amount: money(amount, currency),
      ref: t.id,
      included: inclusive || undefined,
    })
  }

  if (gratuity) {
    lines.push({
      kind: 'gratuity',
      label: 'Crew gratuity',
      detail: `${gratuityPercent}% of the charter rate`,
      amount: gratuity,
    })
  }

  lines.push(...discountLines)

  // A credit pays towards whatever is left, and never more than its balance.
  if (credit && creditBalance && creditBalance.amount_cents > 0) {
    const due = totalOf(lines, currency).amount_cents
    const use = Math.min(creditBalance.amount_cents, Math.max(0, due))
    if (use > 0) {
      const rest = creditBalance.amount_cents - use
      lines.push({
        kind: 'credit',
        label: `${credit.kind === 'gift_certificate' ? 'Gift certificate' : 'Credit note'} ${credit.code}`,
        detail: rest > 0 ? `${formatCents(money(rest))} stays on it for next time` : 'Uses the whole balance',
        amount: money(use, currency),
        ref: credit.id,
      })
    }
  }

  return { lines, total: totalOf(lines, currency) }
}

/**
 * The base line for each pricing basis (SDD §5.5 step 5): per person
 * multiplies by heads, per charter is flat, per hour multiplies by the trip's
 * hours, and per person with a minimum bills the greater of the party and the
 * minimum.
 *
 * @param {import('./money').Money} price
 * @param {{ basis: string, minimumGuests?: number | null, minimumAmount?: import('./money').Money | null }} experience
 * @param {number} guests
 * @param {number} durationMinutes
 */
export function baseRate(price, experience, guests, durationMinutes) {
  const rate = formatCents(price)
  switch (experience.basis) {
    case 'per_person':
      return { amount: money(price.amount_cents * guests, price.currency), detail: `${guests} guests × ${rate}` }
    case 'per_person_min': {
      // The booking service floors the charge at an amount rather than a number of guests.
      if (experience.minimumAmount) {
        const heads = price.amount_cents * guests
        const floored = Math.max(heads, experience.minimumAmount.amount_cents)
        return {
          amount: money(floored, price.currency),
          detail: floored > heads ? `${formatCents(experience.minimumAmount)} minimum` : `${guests} guests × ${rate}`,
        }
      }
      const minimum = experience.minimumGuests ?? 0
      const billed = Math.max(guests, minimum)
      return {
        amount: money(price.amount_cents * billed, price.currency),
        detail: billed > guests ? `${minimum}-guest minimum × ${rate}` : `${guests} guests × ${rate}`,
      }
    }
    case 'per_hour': {
      const hours = durationMinutes / 60
      return {
        amount: money(Math.round(price.amount_cents * hours), price.currency),
        detail: `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h × ${rate}`,
      }
    }
    default:
      return { amount: price, detail: 'Charter rate' }
  }
}

/**
 * Sum lines, subtracting discounts and credits. A tax already included in the
 * prices is listed but not counted twice.
 *
 * @param {PriceLine[]} lines
 * @param {string} [currency]
 */
export function totalOf(lines, currency = 'usd') {
  return money(
    lines.reduce(
      (sum, l) => (l.included ? sum : sum + (DEDUCTIONS.has(l.kind) ? -l.amount.amount_cents : l.amount.amount_cents)),
      0,
    ),
    currency,
  )
}

/**
 * The payment schedule written at confirmation (PRD §13.10, SDD §5.8), from
 * the deposit terms: what is due now, any instalments in between, and the
 * balance a set number of days before departure.
 *
 * An instalment whose date has already passed is due now, so it folds into
 * the first payment; a booking made inside the balance window pays the whole
 * amount at once. A schedule never has a line for nothing.
 *
 * @param {{
 *   total: import('./money').Money,
 *   deposit: import('./policy').DepositTerms,
 *   bookedOn: string,
 *   departureDate: string,
 * }} input
 * @returns {{ id: string, label: string, due_date: string, amount: import('./money').Money }[]}
 */
export function paymentSchedule({ total, deposit, bookedOn, departureDate }) {
  const currency = total.currency
  // No day set: the balance is due with the booking.
  const balanceDue = deposit.balanceDaysBefore === null || deposit.balanceDaysBefore === undefined ? bookedOn : addDays(departureDate, -deposit.balanceDaysBefore)
  if (deposit.type === 'full' || daysBetween(bookedOn, balanceDue) <= 0) {
    return [{ id: 'full', label: 'Full payment', due_date: bookedOn, amount: total }]
  }

  let now = 0
  let nowPercent = 0
  if (deposit.type === 'percent') {
    now = percentOf(total, deposit.percent ?? 0).amount_cents
    nowPercent = deposit.percent ?? 0
  }
  if (deposit.type === 'fixed') now = Math.min(deposit.amount?.amount_cents ?? 0, total.amount_cents)

  /** @type {{ id: string, label: string, due_date: string, amount: import('./money').Money }[]} */
  const later = []
  deposit.stages.forEach((stage, i) => {
    const due = addDays(departureDate, -stage.daysBefore)
    const amount = percentOf(total, stage.percent).amount_cents
    if (due <= bookedOn) {
      now += amount
      nowPercent += stage.percent
    } else if (due < balanceDue) {
      later.push({ id: `stage-${i + 1}`, label: `Instalment · ${stage.percent}%`, due_date: due, amount: money(amount, currency) })
    }
  })

  /** @type {{ id: string, label: string, due_date: string, amount: import('./money').Money }[]} */
  const lines = []
  if (now > 0) {
    const label = deposit.type === 'fixed' && !nowPercent ? 'Deposit' : `Deposit · ${deposit.type === 'fixed' ? `${formatCents(money(deposit.amount?.amount_cents ?? 0))} + ${nowPercent}%` : `${nowPercent}%`}`
    lines.push({ id: 'deposit', label, due_date: bookedOn, amount: money(now, currency) })
  }
  lines.push(...later)
  const scheduled = lines.reduce((sum, l) => sum + l.amount.amount_cents, 0)
  if (total.amount_cents - scheduled > 0 || !lines.length) {
    lines.push({ id: 'balance', label: 'Balance', due_date: balanceDue, amount: money(total.amount_cents - scheduled, currency) })
  }
  return lines
}

/** @param {import('./money').Money} m */
function formatCents(m) {
  const dollars = m.amount_cents / 100
  const digits = Number.isInteger(dollars) ? 0 : 2
  return `$${dollars.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}
