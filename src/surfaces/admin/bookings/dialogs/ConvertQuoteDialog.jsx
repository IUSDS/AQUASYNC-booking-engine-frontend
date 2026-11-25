import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Input } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { PaymentScheduleTracker } from '../../../../components/PaymentScheduleTracker'
import { paymentSchedule } from '../../../../domain/pricing'
import { money } from '../../../../domain/money'
import { convertQuote } from '../../../../api/bookings'
import { CaptainField } from '../CaptainField'
import { captainInput } from '../captain'
import { draftFromBooking, evaluateTrip } from '../trip'

/**
 * Convert a quote to a booking on the customer's behalf (PRD §13.2) — for when
 * they say yes on the phone. Availability is rechecked, today's terms are
 * snapshotted and the schedule is written; the dialog shows that schedule
 * before it is committed.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function ConvertQuoteDialog({ booking, view, state, onClose, onDone }) {
  const [settlement, setSettlement] = useState(/** @type {'card_by_phone'|'cash'|'invoice'} */ ('card_by_phone'))
  const [reference, setReference] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [captain, setCaptain] = useState(/** @type {{ captainId: string | null, override: string }} */ ({ captainId: null, override: '' }))
  const today = state.workspace.today
  const hasCaptain = booking.assignments.some((a) => a.role === 'Captain' && ['proposed', 'offered', 'accepted'].includes(a.state))
  const trip = hasCaptain ? null : { id: booking.id, yachtId: booking.yachtId, experienceId: booking.experienceId, starts_at: booking.starts_at, ends_at: booking.ends_at, timezone: booking.timezone, guests: booking.guests.length }

  const { availability, terms } = evaluateTrip(state, draftFromBooking(booking), { ignore: [booking.id] })
  const schedule = terms ? paymentSchedule({ total: booking.price.total, deposit: terms.deposit, bookedOn: today, departureDate: view.date }) : []
  const preview = schedule.map((line, i) => {
    const paid = i === 0 && settlement !== 'invoice'
    return {
      ...line,
      paid: paid ? line.amount : money(0, line.amount.currency),
      remaining: paid ? money(0, line.amount.currency) : line.amount,
      state: /** @type {'paid'|'due'|'scheduled'} */ (paid ? 'paid' : line.due_date <= today ? 'due' : 'scheduled'),
      stateLabel: paid ? 'Paid' : line.due_date <= today ? 'Due' : 'Scheduled',
    }
  })

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = convertQuote(booking.id, { settlement, reference, ...captainInput(state, trip, captain) })
    if (!result.ok) return setError(result.error)
    onDone(`${booking.id} is now a confirmed booking`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={`Convert ${booking.id} to a booking`}
      description={`${view.customer?.name} accepted · ${view.experience?.name} on ${view.yacht?.name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="convert" disabled={!availability.ok}>
            Confirm booking
          </Button>
        </>
      }
    >
      <form id="convert" onSubmit={submit} className="grid gap-5">
        <Notice tone={availability.ok ? 'success' : 'critical'} title={availability.ok ? 'Still available' : 'No longer available'}>
          {availability.ok ? availability.message : `${availability.message} Re-quote with another time or yacht.`}
        </Notice>

        <ChoiceCards
          legend="How is the first payment settled?"
          name="settlement"
          value={settlement}
          onChange={(v) => setSettlement(/** @type {any} */ (v))}
          options={[
            { value: 'card_by_phone', label: 'Card by phone', description: 'Taken now on the terminal.' },
            { value: 'cash', label: 'Cash', description: 'Received in person now.' },
            { value: 'invoice', label: 'Invoice', description: 'Invoice sent; the deposit stays due.' },
          ]}
        />
        {settlement !== 'invoice' && (
          <Field label="Receipt or terminal reference">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" />
          </Field>
        )}

        <CaptainField state={state} trip={trip} value={captain} onChange={setCaptain} />

        <section>
          <h3 className="mb-3 text-[13px] font-semibold text-ink-soft">Schedule that will be written · {terms?.deposit.name} v{terms?.deposit.version}</h3>
          <PaymentScheduleTracker lines={preview} today={today} />
        </section>

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
