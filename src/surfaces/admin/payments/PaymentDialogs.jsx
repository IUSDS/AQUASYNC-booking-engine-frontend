import { useState } from 'react'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { ChoiceCards, Field, Textarea } from '../../../ui/Field'
import { completeOrphan, explainVariance, recordDisputeOutcome, refundOrphan, submitDisputeResponse } from '../../../api/payments'
import { DISPUTE_FEE_CENTS, evidenceFor } from '../../../domain/payments'
import { formatMoney, money } from '../../../domain/money'
import { formatCalendarDate } from '../../../domain/time'
import { cx } from '../../../lib/cx'

/**
 * @typedef {import('../../../api/store').WorkspaceState} State
 * @typedef {(message: string) => void} Done
 */

/**
 * Answer a dispute: pick the evidence the booking has and write what
 * happened. Pieces the booking doesn't have can't be ticked.
 *
 * @param {{ dispute: State['disputes'][number], booking: State['bookings'][number], state: State, onClose: () => void, onDone: Done }} props
 */
export function DisputeResponseDialog({ dispute: d, booking, state, onClose, onDone }) {
  const evidence = evidenceFor(state, booking)
  const [chosen, setChosen] = useState(evidence.filter((e) => e.available).map((e) => e.key))
  const [statement, setStatement] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = submitDisputeResponse(d.id, { evidence: chosen, statement })
    if (!r.ok) return setError(r.error)
    onDone(`Response sent to the bank · ${chosen.length} piece${chosen.length === 1 ? '' : 's'} of evidence`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={`Answer dispute ${d.reference}`}
      description={`${formatMoney(d.amount, { cents: true })} on ${d.bookingId} · answer by ${formatCalendarDate(d.respondBy, 'medium')}`}
      footer={
        <>
          <Button onClick={onClose}>Not yet</Button>
          <Button variant="primary" type="submit" form="dispute-dialog">
            Send to the bank
          </Button>
        </>
      }
    >
      <form id="dispute-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <Notice>
          <span className="font-medium">Their claim:</span> {d.claim}
        </Notice>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">Evidence from the booking</legend>
          {evidence.map((e) => (
            <label
              key={e.key}
              className={cx(
                'flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm',
                e.available ? 'cursor-pointer border-field-line bg-white/70 has-checked:border-accent/40 has-checked:bg-accent-wash/50' : 'cursor-not-allowed border-dashed border-field-line text-muted',
              )}
            >
              <input
                type="checkbox"
                disabled={!e.available}
                checked={chosen.includes(e.key)}
                onChange={(ev) => setChosen(ev.target.checked ? [...chosen, e.key] : chosen.filter((k) => k !== e.key))}
                className="mt-0.5 size-[18px] shrink-0 accent-accent"
              />
              <span>
                <span className="block font-medium">{e.label}</span>
                <span className="block text-xs text-muted">{e.detail}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field label="Statement for the bank" hint="What happened, plainly. The evidence backs it up." required>
          <Textarea value={statement} onChange={(e) => setStatement(e.target.value)} rows={4} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Record what the bank decided — or accept the dispute without contesting it.
 *
 * @param {{ dispute: State['disputes'][number], onClose: () => void, onDone: Done }} props
 */
export function DisputeOutcomeDialog({ dispute: d, onClose, onDone }) {
  const answered = d.status === 'under_review'
  const [outcome, setOutcome] = useState(answered ? 'won' : 'lost')
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = recordDisputeOutcome(d.id, { outcome: /** @type {'won' | 'lost'} */ (outcome), note })
    if (!r.ok) return setError(r.error)
    onDone(outcome === 'won' ? `Dispute won · ${formatMoney(d.amount, { cents: true })} comes back in a payout` : `Dispute closed as lost · ${formatMoney(d.amount, { cents: true })} charged back`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={answered ? 'Record the bank’s decision' : 'Accept this dispute?'}
      description={`${d.reference} · ${formatMoney(d.amount, { cents: true })} on ${d.bookingId}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={outcome === 'lost' ? 'destructive' : 'primary'} type="submit" form="outcome-dialog">
            {answered ? 'Record decision' : 'Accept and close'}
          </Button>
        </>
      }
    >
      <form id="outcome-dialog" onSubmit={submit} noValidate className="grid gap-4">
        {answered ? (
          <ChoiceCards
            legend="What did the bank decide?"
            name="dispute-outcome"
            value={outcome}
            onChange={setOutcome}
            columns={2}
            options={[
              { value: 'won', label: 'Won', description: 'The held money comes back in the next payout.' },
              { value: 'lost', label: 'Lost', description: 'It’s charged back: the booking’s paid amount drops by it.', tone: 'distinct' },
            ]}
          />
        ) : (
          <Notice tone="warning">Accepting means not contesting: {formatMoney(d.amount, { cents: true })} is charged back and the booking’s paid amount drops by it. The {formatMoney(money(DISPUTE_FEE_CENTS))} dispute fee isn’t returned.</Notice>
        )}
        <Field label="Note" hint="Optional — the bank’s reference or reasoning.">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Resolve an orphaned payment (SDD §6.10): make it the booking it was for, or
 * refund it in full — either way, with a staff acknowledgement on record.
 *
 * @param {{ orphan: State['orphanedPayments'][number], action: 'complete' | 'refund', tripLabel: string, onClose: () => void, onDone: Done }} props
 */
export function ResolveOrphanDialog({ orphan: o, action, tripLabel, onClose, onDone }) {
  const [acknowledged, setAcknowledged] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const complete = action === 'complete'

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = complete ? completeOrphan(o.id, { acknowledged, note }) : refundOrphan(o.id, { acknowledged, note })
    if (!r.ok) return setError(r.error)
    onDone(complete ? `${r.id} booked from the payment · confirmation emailed to ${o.contact.email}` : `${formatMoney(o.amount, { cents: true })} refunded to ${o.contact.name}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={complete ? 'Complete the booking' : 'Refund in full'}
      description={`${formatMoney(o.amount, { cents: true })} · ${o.reference} · ${o.contact.name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={complete ? 'primary' : 'destructive'} type="submit" form="orphan-dialog">
            {complete ? 'Book it' : `Refund ${formatMoney(o.amount, { cents: true })}`}
          </Button>
        </>
      }
    >
      <form id="orphan-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <Notice tone={complete ? 'info' : 'warning'}>
          {complete
            ? `Writes the booking for ${tripLabel}, with this payment applied, and emails ${o.contact.name} their confirmation. Availability is checked again first.`
            : `Returns the whole ${formatMoney(o.amount, { cents: true })} to the card it came from — it reaches them in 5–10 days — and emails ${o.contact.name} to say why.`}
        </Notice>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-field-line bg-white/70 px-3.5 py-3 text-sm has-checked:border-accent/40 has-checked:bg-accent-wash/50">
          <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-accent" />
          <span>
            <span className="block font-medium">I’ve checked the payment in the gateway and the customer will be told</span>
            <span className="block text-xs text-muted">Required — an orphaned payment is never resolved silently.</span>
          </span>
        </label>
        <Field label="What you checked" required>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={complete ? 'e.g. Payment confirmed in the gateway; seats still free; called Lucas' : 'e.g. Departure now full; customer agreed to a refund by phone'} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Explain a payout that doesn't match the ledger.
 *
 * @param {{ payout: State['payouts'][number], variance: number, onClose: () => void, onDone: Done }} props
 */
export function ExplainVarianceDialog({ payout, variance, onClose, onDone }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = explainVariance(payout.id, { note })
    if (!r.ok) return setError(r.error)
    onDone('Variance explained')
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Explain the difference"
      description={`${payout.id} · ${formatCalendarDate(payout.arrivedOn, 'medium')} · ${variance < 0 ? 'short by' : 'over by'} ${formatMoney(money(Math.abs(variance)), { cents: true })}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="explain-dialog">
            Save explanation
          </Button>
        </>
      }
    >
      <form id="explain-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <Notice>The difference stays on record — it stops counting as unexplained. If it’s money we’re owed, raise it with the gateway too.</Notice>
        <Field label="What is it?" required>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="e.g. Card terminal rental for August, taken from the balance" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
