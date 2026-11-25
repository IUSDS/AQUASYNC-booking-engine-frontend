import { clockNow, commit, getState, newId } from './store'
import { isCaptured } from '../domain/bookings'
import { CARD_METHODS } from '../domain/payments'
import { formatMoney } from '../domain/money'

/**
 * The payment gateway's side of a refund (SDD §3.13): a refund requested
 * against a card payment goes back to that card, and the gateway confirms it
 * with its own reference a moment later. Money taken by cash, bank transfer
 * or invoice can't go back that way — finance pays it back by hand and
 * records it (see `recordManualRefund` in api/payments.js).
 *
 * Run by the console shell beside the webhook dispatcher.
 *
 * @param {string} [now]
 */
export function settleRefunds(now = clockNow()) {
  const s = getState()
  const due = s.bookings.filter((b) => b.refunds.some((r) => r.state === 'requested') && b.payments.some((p) => isCaptured(p) && CARD_METHODS.has(p.method)))
  if (!due.length) return
  const ids = new Set(due.map((b) => b.id))
  commit((st) => ({
    ...st,
    bookings: st.bookings.map((b) => {
      if (!ids.has(b.id)) return b
      const settled = b.refunds.filter((r) => r.state === 'requested')
      return {
        ...b,
        refunds: b.refunds.map((r) => (r.state === 'requested' ? { ...r, state: 'completed', reference: `re_${newId('3Q').slice(3)}`, settledAt: now } : r)),
        audit: [
          ...b.audit,
          ...settled.map((r) => ({ id: newId('audit'), at: now, actor: 'System', action: `Refund of ${formatMoney(r.amount, { cents: true })} completed to the card it came from` })),
        ],
      }
    }),
  }))
}
