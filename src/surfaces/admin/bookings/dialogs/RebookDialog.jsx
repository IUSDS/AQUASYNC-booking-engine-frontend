import { useMemo, useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { formatMoney } from '../../../../domain/money'
import { addDays, formatDateTime, localTime } from '../../../../domain/time'
import { lookup } from '../../../../domain/bookings'
import { isInFleet } from '../../../../domain/yachts'
import { previewRebook, rebookBooking } from '../../../../api/bookings'

/**
 * Rebook / reschedule (PRD §11.3 Screen 22, §13.9).
 *
 * The new slot is checked live as it is chosen, with the availability engine's
 * staff wording when it isn't free. Confirming creates the new booking — which
 * holds the slot — before the original is marked rebooked, so the guest never
 * loses their place mid-move. Fee handling follows the snapshotted terms and
 * can be waived with a reason.
 *
 * A weather reschedule (opened from the cancel dialog) is fee-free by its terms.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function RebookDialog({ booking, view, state, onClose, onDone, payload }) {
  const weather = Boolean(payload?.weather)
  const rules = booking.terms.cancellation
  const yachts = lookup(state).yachts
  const offeringYachts = state.offerings
    .filter((o) => o.experienceId === booking.experienceId && o.status === 'active')
    .map((o) => yachts.get(o.yachtId))
    .filter((y) => y && isInFleet(y))

  const [yachtId, setYachtId] = useState(booking.yachtId)
  const [date, setDate] = useState(addDays(view.date > state.workspace.today ? view.date : state.workspace.today, 1))
  const [time, setTime] = useState(localTime(booking.starts_at, booking.timezone))
  const [reason, setReason] = useState(weather ? 'Weather — the guest chose a free reschedule.' : '')
  const [waiveFee, setWaiveFee] = useState(weather)
  const [waiveReason, setWaiveReason] = useState(weather ? 'Weather policy — reschedule is free.' : '')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  const check = useMemo(() => previewRebook(state, booking, { yachtId, date, time }), [state, booking, yachtId, date, time])

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = rebookBooking(booking.id, { yachtId, date, time, reason, waiveFee, waiveReason })
    if (!result.ok) return setError(result.error)
    onDone(`Rebooked as ${result.id}`, result.id)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={weather ? 'Reschedule for weather' : 'Rebook or reschedule'}
      description={`${booking.id} · currently ${formatDateTime(booking.starts_at, booking.timezone)} on ${view.yacht?.name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="rebook" disabled={!check.ok}>
            Hold new slot and move booking
          </Button>
        </>
      }
    >
      <form id="rebook" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-3 gap-4 max-[600px]:grid-cols-1">
          <Field label="Yacht" required>
            <Select value={yachtId} onChange={(e) => setYachtId(e.target.value)}>
              {offeringYachts.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name} · up to {y.capacity}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="New date" required>
            <Input type="date" value={date} min={state.workspace.today} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Departure time" required hint={`Local time at ${yachts.get(yachtId)?.marina}`}>
            <Input type="time" value={time} step={900} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>

        <Notice tone={check.ok ? 'success' : 'warning'} title={check.ok ? 'This slot is free' : 'This slot isn’t available'}>
          {check.message}
        </Notice>

        {check.ok && check.feeApplies && (
          <div className="grid gap-3 rounded-2xl bg-[#f5f7fa] p-4">
            <p className="text-[13px] text-ink-soft">
              The move is inside {rules.freeRebookDays} days of departure, so {rules.name} v{rules.version} adds a{' '}
              <strong className="font-semibold">{formatMoney(check.fee)}</strong> rebooking fee.
            </p>
            <Checkbox label="Waive the rebooking fee" checked={waiveFee} onChange={(e) => setWaiveFee(e.target.checked)} />
            {waiveFee && (
              <Field label="Why is the fee waived?" required>
                <Input value={waiveReason} onChange={(e) => setWaiveReason(e.target.value)} />
              </Field>
            )}
          </div>
        )}
        {check.ok && !check.feeApplies && (
          <p className="text-[13px] text-muted">
            {rules.rebookFee.amount_cents
              ? `No rebooking fee — the move is more than ${rules.freeRebookDays} days before departure.`
              : `No rebooking fee — ${rules.name} doesn’t charge one.`}
          </p>
        )}

        <Field label="Reason" required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>

        <p className="text-xs leading-relaxed text-muted">
          The original stays reserved until the new booking exists. Payments, guests and answers move across; crew is re-assigned on the new trip. Both bookings link to each other.
        </p>

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
