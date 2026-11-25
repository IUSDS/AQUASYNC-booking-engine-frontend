import { clockNow, commit, getState, newId, updateBooking } from './store'
import { actorName, entry, fail } from './audit'
import { bookCapturedCheckout } from './bookings'
import { contactOf, isCaptured, scheduleLines } from '../domain/bookings'
import { DISPUTE_STATES, declineWords, evidenceFor, orphanView, reconciliation, savedCard, sweepPlan } from '../domain/payments'
import { formatMoney } from '../domain/money'
import { formatCalendarDate } from '../domain/time'

/**
 * Finance actions (PRD §11.3 Screen 23, SDD §3.13, §6.10). The gateway is
 * simulated: a card that has been declined keeps being declined, a charge
 * waiting on 3-D Secure keeps waiting, anything else goes through. Every
 * action that moves money is finance's or the owner's, and writes an audit
 * entry on the booking it touches.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {import('./audit').Result} Result
 */

const FINANCE_ROLES = new Set(['Owner admin', 'Finance'])

/** @param {State} s */
const denied = (s) => (FINANCE_ROLES.has(s.session.role) ? null : fail('Only finance or the owner can do this.'))

/**
 * What the gateway would say to an off-session charge on this booking's card.
 *
 * @param {Booking} b
 * @returns {'captured' | keyof typeof import('../domain/payments').DECLINES}
 */
function gatewayOutcome(b) {
  const failed = b.payments.filter((p) => p.auto && !isCaptured(p)).at(-1)
  if (!failed) return 'captured'
  return /** @type {keyof typeof import('../domain/payments').DECLINES} */ (failed.error ?? 'card_declined')
}

/**
 * Charge one instalment's remaining amount against the card on file.
 *
 * @param {State} s
 * @param {Booking} b
 * @param {ReturnType<typeof scheduleLines>[number]} line
 * @param {string} at
 * @param {string} actor
 */
function charge(s, b, line, at, actor) {
  const outcome = gatewayOutcome(b)
  const contact = contactOf(b, s)
  const tries = b.payments.filter((p) => p.auto && p.lineId === line.id).length
  updateBooking(b.id, (x) => ({
    ...x,
    payments: [
      ...x.payments,
      {
        id: newId(`${b.id}-a`),
        at,
        amount: line.remaining,
        method: 'card',
        reference: `pi_${newId('3Q').slice(3)}`,
        lineId: line.id,
        state: outcome === 'captured' ? 'captured' : outcome === 'requires_action' ? 'requires_action' : 'failed',
        ...(outcome === 'captured' ? {} : { error: outcome }),
        auto: true,
      },
    ],
    audit: [
      ...x.audit,
      outcome === 'captured'
        ? { id: newId('audit'), at, actor, action: `${line.label} charged automatically · ${formatMoney(line.remaining, { cents: true })}` }
        : { id: newId('audit'), at, actor, action: `Automatic ${line.label.toLowerCase()} charge ${tries ? `retry ${tries} ` : ''}failed · ${declineWords(outcome)}` },
      ...(outcome === 'captured' || !contact?.email ? [] : [{ id: newId('audit'), at, actor: 'System', action: `Balance reminder emailed to ${contact.email}` }]),
    ],
  }))
  return outcome
}

/**
 * Run today's collection sweep by hand — the worker runs it every morning at
 * 7:00 (SDD §5.8). Each instalment due or overdue is charged on its due date
 * and retried 1, 3 and 7 days after a decline; a card waiting on the
 * customer, or no card at all, gets a reminder instead. A line already tried
 * today is left alone.
 *
 * @returns {Result & { charged?: number, failed?: number, reminded?: number }}
 */
export function runCollectionSweep() {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const plan = sweepPlan(s)
  const at = clockNow()
  const actor = actorName(s)
  /** @type {string[]} */ const charged = []
  /** @type {string[]} */ const failed = []
  /** @type {string[]} */ const reminded = []
  for (const item of plan) {
    if (item.action === 'charge') {
      const outcome = charge(getState(), item.booking, item.line, at, actor)
      if (outcome === 'captured') charged.push(item.booking.id)
      else {
        failed.push(item.booking.id)
        reminded.push(item.booking.id)
      }
    } else {
      const email = item.contact?.email
      if (!email) continue
      updateBooking(item.booking.id, (x) => ({
        ...x,
        audit: [...x.audit, { id: newId('audit'), at, actor: 'System', action: `Balance reminder emailed to ${email} · ${formatMoney(item.line.remaining, { cents: true })} overdue` }],
      }))
      reminded.push(item.booking.id)
    }
  }
  commit((st) => ({ ...st, sweeps: [...st.sweeps, { id: newId('sweep'), ranAt: at, by: actor, charged, failed, reminded }] }))
  return { ok: true, charged: charged.length, failed: failed.length, reminded: reminded.length }
}

/**
 * Try the card on file for one overdue instalment now.
 *
 * @param {string} bookingId
 * @param {string} lineId
 * @returns {Result & { outcome?: string }}
 */
export function retryCharge(bookingId, lineId) {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const b = s.bookings.find((x) => x.id === bookingId)
  if (!b) return fail('This booking no longer exists.')
  const line = scheduleLines(b, s.workspace.today).find((l) => l.id === lineId)
  if (!line || line.state === 'paid') return fail('That instalment is already paid.')
  if (!savedCard(b)) return fail('There’s no card on file. Send a payment link, or record a payment taken another way.')
  const outcome = charge(s, b, line, clockNow(), actorName(s))
  if (outcome === 'captured') return { ok: true, outcome: `${formatMoney(line.remaining, { cents: true })} charged` }
  return fail(`The charge failed again: ${declineWords(outcome)}. A reminder went to the customer — send a payment link so they can use another card.`)
}

/**
 * Email the customer a link to pay an instalment in My Trips — with another
 * card, or to confirm a charge their bank is holding for 3-D Secure.
 *
 * @param {string} bookingId
 * @param {string} lineId
 * @returns {Result}
 */
export function sendPaymentLink(bookingId, lineId) {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const b = s.bookings.find((x) => x.id === bookingId)
  if (!b) return fail('This booking no longer exists.')
  const line = scheduleLines(b, s.workspace.today).find((l) => l.id === lineId)
  if (!line || line.state === 'paid') return fail('That instalment is already paid.')
  const email = contactOf(b, s)?.email
  if (!email) return fail('There’s no email address for this booking.')
  updateBooking(bookingId, (x) => ({ ...x, audit: [...x.audit, entry(s, `Payment link emailed to ${email} · ${line.label} ${formatMoney(line.remaining, { cents: true })}`)] }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Disputes
--------------------------------------------------------------------------- */

/**
 * Answer a dispute: choose the evidence and write the statement, then submit
 * it to the bank before the deadline. Only evidence the booking actually has
 * can be sent.
 *
 * @param {string} disputeId
 * @param {{ evidence: string[], statement: string }} input
 * @returns {Result}
 */
export function submitDisputeResponse(disputeId, { evidence, statement }) {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const d = s.disputes.find((x) => x.id === disputeId)
  if (!d) return fail('This dispute no longer exists.')
  if (d.status !== 'needs_response') return fail(`This dispute is ${DISPUTE_STATES[/** @type {keyof typeof DISPUTE_STATES} */ (d.status)].toLowerCase()} — the response was already sent.`)
  if (d.respondBy < s.workspace.today) return fail(`The deadline was ${formatCalendarDate(d.respondBy, 'medium')}. The bank decides without a response now.`)
  const b = s.bookings.find((x) => x.id === d.bookingId)
  if (!b) return fail('The booking behind this dispute no longer exists.')
  const have = new Set(evidenceFor(s, b).filter((e) => e.available).map((e) => e.key))
  const chosen = evidence.filter((k) => have.has(k))
  if (!chosen.length) return fail('Choose at least one piece of evidence to send.')
  if (statement.trim().length < 30) return fail('Write the statement for the bank — what happened, in a few sentences.')
  const at = clockNow()
  commit((st) => ({
    ...st,
    disputes: st.disputes.map((x) => (x.id === disputeId ? { ...x, status: 'under_review', evidence: chosen, statement: statement.trim(), submittedAt: at, submittedBy: actorName(st) } : x)),
  }))
  updateBooking(b.id, (x) => ({ ...x, audit: [...x.audit, entry(s, `Dispute ${d.reference} answered · ${chosen.length} piece${chosen.length === 1 ? '' : 's'} of evidence sent`)] }))
  return { ok: true }
}

/**
 * Record the bank's decision. Won: the held money comes back in a payout.
 * Lost: it's gone — a chargeback on the booking, so its paid amount and the
 * ledger say so. Accepting a dispute without answering is a loss.
 *
 * @param {string} disputeId
 * @param {{ outcome: 'won' | 'lost', note: string }} input
 * @returns {Result}
 */
export function recordDisputeOutcome(disputeId, { outcome, note }) {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const d = s.disputes.find((x) => x.id === disputeId)
  if (!d) return fail('This dispute no longer exists.')
  if (d.status === 'won' || d.status === 'lost') return fail('This dispute is already closed.')
  if (outcome === 'won' && d.status !== 'under_review') return fail('A dispute can only be won once a response has gone to the bank.')
  const at = clockNow()
  const today = s.workspace.today
  commit((st) => ({
    ...st,
    disputes: st.disputes.map((x) => (x.id === disputeId ? { ...x, status: outcome, outcome: note.trim() || null, outcomeOn: today } : x)),
  }))
  updateBooking(d.bookingId, (x) => ({
    ...x,
    refunds:
      outcome === 'lost'
        ? [...x.refunds, { id: newId(`${x.id}-cb`), at, amount: d.amount, state: 'completed', reference: d.reference, kind: 'chargeback', disputeRef: d.reference, percent: null }]
        : x.refunds,
    audit: [
      ...x.audit,
      entry(s, outcome === 'won' ? `Dispute ${d.reference} won · ${formatMoney(d.amount, { cents: true })} returned` : `Dispute ${d.reference} lost · ${formatMoney(d.amount, { cents: true })} charged back`, note.trim() || undefined),
    ],
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Orphaned payments (SDD §6.10)
--------------------------------------------------------------------------- */

/**
 * @param {State} s
 * @param {string} orphanId
 * @param {{ acknowledged: boolean, note: string }} input
 */
function orphanGuard(s, orphanId, { acknowledged, note }) {
  const no = denied(s)
  if (no) return { error: no }
  const o = s.orphanedPayments.find((x) => x.id === orphanId)
  if (!o) return { error: fail('This payment is no longer in the queue.') }
  if (o.status !== 'open') return { error: fail(`This payment was already ${o.status === 'completed' ? `made into ${o.bookingId}` : 'refunded'}.`) }
  if (!acknowledged) return { error: fail('Tick that you’ve checked the payment and the customer will be told.') }
  if (note.trim().length < 5) return { error: fail('Say what you checked — it goes on the record.') }
  return { orphan: o }
}

/**
 * Turn an orphaned payment into the booking it was for — when the trip can
 * still be booked. The customer gets their confirmation.
 *
 * @param {string} orphanId
 * @param {{ acknowledged: boolean, note: string }} input
 * @returns {Result}
 */
export function completeOrphan(orphanId, input) {
  const s = getState()
  const g = orphanGuard(s, orphanId, input)
  if (g.error) return g.error
  const o = /** @type {State['orphanedPayments'][number]} */ (g.orphan)
  const view = orphanView(s, o, clockNow())
  if (!view.canComplete) return fail(`${view.why || 'The trip can’t be booked any more.'} Refund instead.`)
  const result = bookCapturedCheckout({
    customerId: o.customerId,
    contact: o.contact,
    yachtId: o.attempt.yachtId,
    experienceId: o.attempt.experienceId,
    variantId: o.attempt.variantId,
    startsAt: o.attempt.starts_at,
    party: o.attempt.party,
    answers: o.attempt.answers ?? {},
    channel: /** @type {'website' | 'widget'} */ (o.channel),
    payment: { amount: o.amount, reference: o.reference, at: o.capturedAt },
    because: `Recovered from orphaned payment ${o.reference} · ${input.note.trim()}`,
  })
  if (!result.ok) return result
  const at = clockNow()
  commit((st) => ({
    ...st,
    orphanedPayments: st.orphanedPayments.map((x) =>
      x.id === orphanId ? { ...x, status: 'completed', bookingId: result.id ?? null, resolution: input.note.trim(), resolvedAt: at, resolvedBy: actorName(st) } : x,
    ),
  }))
  return { ok: true, id: result.id }
}

/**
 * Give an orphaned payment back in full — when the trip is gone, or the
 * customer would rather not.
 *
 * @param {string} orphanId
 * @param {{ acknowledged: boolean, note: string }} input
 * @returns {Result}
 */
export function refundOrphan(orphanId, input) {
  const s = getState()
  const g = orphanGuard(s, orphanId, input)
  if (g.error) return g.error
  const at = clockNow()
  commit((st) => ({
    ...st,
    orphanedPayments: st.orphanedPayments.map((x) =>
      x.id === orphanId ? { ...x, status: 'refunded', resolution: input.note.trim(), resolvedAt: at, resolvedBy: actorName(st), refundReference: `re_${newId('3Q').slice(3)}` } : x,
    ),
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Reconciliation
--------------------------------------------------------------------------- */

/**
 * Run the reconciliation now, as the nightly job does at 2:00, and keep what
 * it found.
 *
 * @returns {Result & { status?: string, variances?: number }}
 */
export function runReconciliation() {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const r = reconciliation(s)
  const run = { id: newId('rec'), ranAt: clockNow(), by: actorName(s), variances: r.variances.length, status: r.status }
  commit((st) => ({ ...st, reconciliationRuns: [...st.reconciliationRuns, run] }))
  return { ok: true, status: r.status, variances: r.variances.length }
}

/**
 * Explain a payout that doesn't match the ledger — a fee, a terminal rental,
 * a bank adjustment. The variance stays visible; it stops being unexplained.
 *
 * @param {string} payoutId
 * @param {{ note: string }} input
 * @returns {Result}
 */
export function explainVariance(payoutId, { note }) {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const po = s.payouts.find((x) => x.id === payoutId)
  if (!po) return fail('This payout no longer exists.')
  if (s.payoutNotes.some((n) => n.payoutId === payoutId)) return fail('This variance is already explained.')
  if (note.trim().length < 5) return fail('Say what the difference is — it goes on the record for the accountant.')
  commit((st) => ({ ...st, payoutNotes: [...st.payoutNotes, { id: newId('pn'), payoutId, note: note.trim(), by: actorName(st), at: clockNow() }] }))
  return { ok: true }
}

/**
 * Record a refund paid back outside the gateway — the money was taken by
 * cash, bank transfer or invoice, so it goes back the same way, by hand.
 *
 * @param {string} bookingId
 * @param {string} refundId
 * @param {{ method: 'cash' | 'bank_transfer', reference: string }} input
 * @returns {Result}
 */
export function recordManualRefund(bookingId, refundId, { method, reference }) {
  const s = getState()
  const no = denied(s)
  if (no) return no
  const b = s.bookings.find((x) => x.id === bookingId)
  if (!b) return fail('This booking no longer exists.')
  const r = b.refunds.find((x) => x.id === refundId)
  if (!r || r.state !== 'requested') return fail('This refund is already settled.')
  if (method !== 'cash' && method !== 'bank_transfer') return fail('Say how it was paid back.')
  if (method === 'bank_transfer' && reference.trim().length < 3) return fail('Enter the transfer reference, so it can be matched on the bank statement.')
  const at = clockNow()
  updateBooking(bookingId, (x) => ({
    ...x,
    refunds: x.refunds.map((y) => (y.id === refundId ? { ...y, state: 'completed', reference: reference.trim() || (method === 'cash' ? 'Cash' : '—'), method, settledAt: at } : y)),
    audit: [...x.audit, entry(s, `Refund of ${formatMoney(r.amount, { cents: true })} paid back by ${method === 'cash' ? 'cash' : 'bank transfer'}`)],
  }))
  return { ok: true }
}
