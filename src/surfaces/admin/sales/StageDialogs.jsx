import { useState } from 'react'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Field, Input, Select } from '../../../ui/Field'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { moveStage } from '../../../api/sales'
import { LOST_REASONS } from '../../../domain/sales'
import { formatDate } from '../../../domain/time'

/** @typedef {import('../../../domain/sales').Enquiry} Enquiry */
/** @typedef {{ e: Enquiry, onClose: () => void, onDone: () => void }} Props */

/** Close a deal that won't happen, with why: the reasons add up to what to fix. @param {Props} props */
export function LostDialog({ e, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [other, setOther] = useState('')
  const said = reason === 'other' ? other.trim() : reason
  return (
    <CloseDialog title={`Mark ${e.full_name} as lost`} confirm="Mark lost" id="lost-dialog" onClose={onClose} onDone={onDone} problem={said ? null : 'Say why the deal was lost.'} run={() => moveStage(e.id, { stage: 'lost', lost_reason: said })}>
      <Field label="Why" required>
        <Select value={reason} onChange={(event) => setReason(event.target.value)}>
          <option value="">Choose a reason</option>
          {LOST_REASONS.map((x) => (
            <option key={x}>{x}</option>
          ))}
          <option value="other">Something else</option>
        </Select>
      </Field>
      {reason === 'other' && (
        <Field label="What happened" required>
          <Input value={other} maxLength={255} onChange={(event) => setOther(event.target.value)} />
        </Field>
      )}
      <p className="text-[13px] text-muted">You can reopen the deal if they come back.</p>
    </CloseDialog>
  )
}

/** Close a deal that was won, on its booking where there is one. @param {Props} props */
export function BookedDialog({ e, onClose, onDone }) {
  const state = useWorkspace()
  const theirs = state.bookings.filter((b) => b.customerId && b.customerId === e.customer_id && ['held', 'pending_payment', 'confirmed', 'completed'].includes(b.status)).sort((a, b) => b.starts_at.localeCompare(a.starts_at))
  const listed = e.guest_booking && !theirs.some((b) => b.id === e.guest_booking?.reference)
  const [booking, setBooking] = useState(e.guest_booking?.reference ?? '')
  return (
    <CloseDialog
      title={`Mark ${e.full_name} as booked`}
      confirm="Mark booked"
      id="booked-dialog"
      onClose={onClose}
      onDone={onDone}
      problem={null}
      run={() => moveStage(e.id, { stage: 'booked', ...(booking ? { booking_id: booking } : {}) })}
    >
      <Field label="Their booking" hint={theirs.length || listed ? 'The deal takes the booking’s total as its value.' : 'Nothing is booked under their email yet. You can close the deal without a booking.'}>
        <Select value={booking} onChange={(event) => setBooking(event.target.value)}>
          <option value="">None in the booking engine</option>
          {listed && <option value={e.guest_booking?.reference}>{e.guest_booking?.reference}</option>}
          {theirs.map((b) => (
            <option key={b.id} value={b.id}>
              {b.id} · {formatDate(b.starts_at, b.timezone, 'medium')}
            </option>
          ))}
        </Select>
      </Field>
    </CloseDialog>
  )
}

/**
 * @param {{ title: string, confirm: string, id: string, problem: string | null, run: () => Promise<{ ok: true } | { ok: false, error: string }>, onClose: () => void, onDone: () => void, children: import('react').ReactNode }} props
 */
function CloseDialog({ title, confirm, id, problem, run, onClose, onDone, children }) {
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={id} disabled={busy}>
            {busy ? 'Saving…' : confirm}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault()
          if (problem) return setError(problem)
          setBusy(true)
          const r = await run()
          setBusy(false)
          if (!r.ok) return setError(r.error)
          onDone()
        }}
      >
        {children}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
