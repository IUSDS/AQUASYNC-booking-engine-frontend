import { money, parseAmount, toAmountInput } from '../../../../domain/money'

/**
 * Form values for each kind of policy, and the way back to what
 * `savePolicy` takes. Numbers are edited as text so a half-typed value
 * survives; the cancellation ladder is edited in days or hours, whichever
 * reads naturally, and stored in hours.
 */

const text = (/** @type {number | null | undefined} */ n) => (n === null || n === undefined ? '' : String(n))
const number = (/** @type {string} */ t) => (t.trim() === '' ? NaN : Number(t))
/** A typed amount as money, zero when blank; an unreadable one becomes −1 so the rule refuses it. @param {string} t */
const amount = (t) => money(t.trim() ? (parseAmount(t) ?? -1) : 0)

/**
 * @param {{ minHours: number, refundPercent: number, fee?: import('../../../../domain/money').Money, appliesTo?: string }} tier
 */
const tierRow = (tier) => {
  const days = tier.minHours >= 24 && tier.minHours % 24 === 0
  return {
    amount: String(days ? tier.minHours / 24 : tier.minHours),
    unit: /** @type {'days'|'hours'} */ (days ? 'days' : 'hours'),
    refund: String(tier.refundPercent),
    appliesTo: tier.appliesTo ?? 'total',
    fee: tier.fee?.amount_cents ? toAmountInput(tier.fee) : '0',
  }
}

export const BLANK = {
  cancellation: {
    name: '',
    summary: '',
    displayText: '',
    tiers: [
      { minHours: 336, refundPercent: 100 },
      { minHours: 72, refundPercent: 50 },
      { minHours: 0, refundPercent: 0 },
    ],
    freeRebookDays: 7,
    rebookFee: money(10000),
    weatherTreatment: 'full_refund',
  },
  deposit: { name: '', summary: '', type: 'percent', percent: 30, amount: null, stages: [], balanceDaysBefore: 14, refundable: true },
  weather: { name: '', summary: '', decisionHours: 24, offers: ['full_refund', 'credit', 'reschedule'], captainDecides: true },
}

/**
 * @param {'cancellation'|'deposit'|'weather'} kind
 * @param {any} p A library record, or BLANK[kind].
 */
export function policyDraft(kind, p) {
  if (kind === 'cancellation') {
    const sorted = [...p.tiers].sort((a, b) => b.minHours - a.minHours)
    const last = sorted.find((t) => t.minHours === 0)
    return {
      name: p.name,
      summary: p.summary ?? '',
      displayText: p.displayText ?? '',
      steps: sorted.filter((t) => t.minHours > 0).map(tierRow),
      lastRefund: String(last?.refundPercent ?? 0),
      lastAppliesTo: last?.appliesTo ?? 'total',
      lastFee: last?.fee?.amount_cents ? toAmountInput(last.fee) : '0',
      freeRebookDays: text(p.freeRebookDays),
      rebookFee: p.rebookFee ? toAmountInput(p.rebookFee) : '0',
      weatherTreatment: p.weatherTreatment ?? 'full_refund',
    }
  }
  if (kind === 'deposit') {
    return {
      name: p.name,
      summary: p.summary ?? '',
      type: p.type,
      percent: text(p.percent),
      amount: p.amount ? toAmountInput(p.amount) : '',
      stages: p.stages.map((/** @type {{ percent: number, daysBefore: number }} */ s) => ({ percent: String(s.percent), daysBefore: String(s.daysBefore) })),
      balanceDaysBefore: text(p.balanceDaysBefore),
      refundable: p.refundable,
    }
  }
  return { name: p.name, summary: p.summary ?? '', decisionHours: text(p.decisionHours), offers: [...p.offers], captainDecides: p.captainDecides }
}

/**
 * @param {'cancellation'|'deposit'|'weather'} kind
 * @param {any} d
 */
export function policyInput(kind, d) {
  if (kind === 'cancellation') {
    return {
      name: d.name,
      summary: d.summary,
      displayText: d.displayText,
      tiers: [
        ...d.steps.map((/** @type {ReturnType<typeof tierRow>} */ s) => ({
          minHours: number(s.amount) * (s.unit === 'days' ? 24 : 1),
          refundPercent: number(s.refund),
          fee: amount(s.fee),
          appliesTo: s.appliesTo,
        })),
        { minHours: 0, refundPercent: number(d.lastRefund), fee: amount(d.lastFee), appliesTo: d.lastAppliesTo },
      ],
      freeRebookDays: number(d.freeRebookDays),
      rebookFee: amount(d.rebookFee),
      weatherTreatment: d.weatherTreatment,
    }
  }
  if (kind === 'deposit') {
    return {
      name: d.name,
      summary: d.summary,
      type: d.type,
      percent: d.type === 'percent' ? number(d.percent) : null,
      amount: d.type === 'fixed' ? money(d.amount.trim() ? (parseAmount(d.amount) ?? -1) : -1) : null,
      stages: d.type === 'full' ? [] : d.stages.map((/** @type {{ percent: string, daysBefore: string }} */ s) => ({ percent: number(s.percent), daysBefore: number(s.daysBefore) })),
      // Blank is "with the booking".
      balanceDaysBefore: d.type === 'full' || d.balanceDaysBefore.trim() === '' ? null : number(d.balanceDaysBefore),
      refundable: d.refundable,
    }
  }
  return { name: d.name, summary: d.summary, decisionHours: number(d.decisionHours), offers: d.offers, captainDecides: d.captainDecides }
}
