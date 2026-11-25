import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { formatMoney } from '../../../../domain/money'
import { markNoShow } from '../../../../api/bookings'

/**
 * Mark a no-show (PRD §14.6). States the consequence first: no refund under the
 * policy, crew released, the record kept.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function NoShowDialog({ booking, view, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = markNoShow(booking.id, { reason })
    if (!result.ok) return setError(result.error)
    onDone(`${booking.id} marked as a no-show`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Mark as no-show?"
      description={`${view.customer?.name} · ${view.timeLabel} ${view.zone} on ${view.yacht?.name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="destructive" type="submit" form="noshow">
            Mark no-show
          </Button>
        </>
      }
    >
      <form id="noshow" onSubmit={submit} className="grid gap-4">
        <Notice tone="warning">
          No refund is issued — the {formatMoney(view.paid, { cents: true })} paid is kept under the policy. Crew is released, and the booking stays in history.
        </Notice>
        <Field label="What happened?" required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Party did not arrive; two calls unanswered" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
