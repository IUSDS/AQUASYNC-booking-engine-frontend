import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { formatMoney, parseAmount, toAmountInput } from '../../../../domain/money'
import { scheduleLines } from '../../../../domain/bookings'
import { PAYMENT_METHODS, recordPayment } from '../../../../api/bookings'

/** Card payments taken online arrive from the gateway; staff record the rest. */
const STAFF_METHODS = ['card_by_phone', 'cash', 'bank_transfer', 'invoice']

/**
 * Record a manual payment (PRD §11.3 Screen 20, §14.6). Starts at the next
 * instalment's remaining amount, never lets more than the outstanding balance
 * be recorded, and needs a note so finance can trace it.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function RecordPaymentDialog({ booking, view, state, onClose, onDone }) {
  const next = scheduleLines(booking, state.workspace.today).find((l) => l.state !== 'paid')
  const [amount, setAmount] = useState(toAmountInput(next?.remaining ?? view.outstanding))
  const [method, setMethod] = useState('card_by_phone')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  const cents = parseAmount(amount)

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    if (cents === null) return setError('Enter the amount as a number, for example 1754.79.')
    const result = recordPayment(booking.id, {
      amount_cents: cents,
      method: /** @type {keyof typeof PAYMENT_METHODS} */ (method),
      reference,
      note,
    })
    if (!result.ok) return setError(result.error)
    onDone(`Payment of ${formatMoney({ amount_cents: cents, currency: view.total.currency }, { cents: true })} recorded`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a payment"
      description={`${booking.id} · ${formatMoney(view.outstanding, { cents: true })} outstanding`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="record-payment">
            Record payment
          </Button>
        </>
      }
    >
      <form id="record-payment" onSubmit={submit} className="grid gap-4">
        {next && (
          <Notice>
            Applies to <strong className="font-semibold">{next.label}</strong> first — {formatMoney(next.remaining, { cents: true })} remaining on it.
          </Notice>
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Amount" required error={cents === null && amount ? 'Enter a number' : null}>
            <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Method" required>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              {STAFF_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHODS[/** @type {keyof typeof PAYMENT_METHODS} */ (m)]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Reference" hint="Terminal receipt, transfer reference or invoice number.">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Note for finance" required>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Balance taken by phone, card ending 4417" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
        <p className="text-xs text-muted">No money moves from this screen. It records a payment already taken.</p>
      </form>
    </Modal>
  )
}
