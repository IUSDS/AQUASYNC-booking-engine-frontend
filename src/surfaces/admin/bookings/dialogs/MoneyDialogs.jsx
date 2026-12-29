import { useEffect, useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { formatMoney, parseAmount, toAmountInput } from '../../../../domain/money'
import { scheduleLines } from '../../../../domain/bookings'
import { formatCalendarDate, localDate } from '../../../../domain/time'
import { newIdempotencyKey } from '../../../../api/http'
import { PAYMENT_REVIEWS } from '../../../../api/liveBookings'
import { LEDGER_METHODS, REFUND_REASONS, methodLabel, readLedger, recordCheck, recordPaymentOnline, refundPaymentOnline, voidEntry } from '../../../../api/livePayments'

/**
 * The money dialogs when the console is connected to the booking service: they
 * write to its ledger, which records what staff took or paid back and moves no
 * money itself. Nothing on it is edited — a wrong row is voided.
 *
 * Each dialog holds one idempotency key for as long as it's open, so pressing
 * its button again after a lost answer can't record the same money twice.
 */

/** @param {{ value: string, onChange: (method: string) => void }} props */
function MethodField({ value, onChange }) {
  return (
    <Field label="Method" required>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(LEDGER_METHODS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
    </Field>
  )
}

/**
 * Record money already taken. Starts at the next instalment's remaining
 * amount; the service refuses more than the booking owes.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function RecordPaymentOnlineDialog({ booking, view, state, onClose, onDone }) {
  const today = state.workspace.today
  const currency = booking.price.total.currency
  const cancelled = Boolean(booking.cancellation)
  const balance = { amount_cents: Math.max(0, booking.api?.money?.balance ?? 0), currency }
  const next = cancelled ? null : scheduleLines(booking, today).find((l) => l.state !== 'paid')
  const [key] = useState(newIdempotencyKey)
  const [draft, setDraft] = useState({ amount: cancelled ? '' : toAmountInput(next?.remaining ?? balance), method: 'card', date: today, reference: '', note: '', onCancelled: false })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [most, setMost] = useState(/** @type {number | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
    setMost(null)
  }
  const cents = parseAmount(draft.amount)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    if (cancelled && !draft.onCancelled) return setError('Tick the box to say the money really arrived.')
    setBusy(true)
    const result = await recordPaymentOnline(booking.id, { ...draft, amountCents: cents }, key)
    setBusy(false)
    if (!result.ok) {
      setMost(result.most || null)
      return setError(result.error)
    }
    onDone(`Payment of ${formatMoney({ amount_cents: cents ?? 0, currency }, { cents: true })} recorded`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a payment"
      description={`${booking.id} · ${cancelled ? 'cancelled' : `${formatMoney(view.outstanding, { cents: true })} outstanding`}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="record-payment-online" disabled={busy}>
            {busy ? 'Recording…' : 'Record payment'}
          </Button>
        </>
      }
    >
      <form id="record-payment-online" onSubmit={submit} noValidate className="grid gap-4">
        {next && (
          <Notice>
            Applies to <strong className="font-semibold">{next.label}</strong> first — {formatMoney(next.remaining, { cents: true })} remaining on it.
          </Notice>
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Amount" required error={cents === null && draft.amount ? 'Enter a number' : null}>
            <MoneyInput currency={currency.toUpperCase()} value={draft.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          <MethodField value={draft.method} onChange={(method) => set({ method })} />
          <Field label="Received on" required>
            <Input type="date" max={today} value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="Reference" hint="Terminal receipt or transfer reference.">
            <Input value={draft.reference} maxLength={128} onChange={(e) => set({ reference: e.target.value })} autoComplete="off" />
          </Field>
        </div>
        <Field label="Note for finance">
          <Textarea rows={2} value={draft.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Balance taken by phone, card ending 4417" />
        </Field>
        {cancelled && (
          <Checkbox
            label="The money really arrived after the booking was cancelled"
            description="For a transfer or cheque that cleared late. Refund it from the payments list if it has to go back."
            checked={draft.onCancelled}
            onChange={(e) => set({ onCancelled: e.target.checked })}
          />
        )}
        {error && (
          <Notice
            tone="critical"
            action={
              most ? (
                <Button size="small" onClick={() => set({ amount: toAmountInput({ amount_cents: most, currency }) })}>
                  Use {formatMoney({ amount_cents: most, currency }, { cents: true })}
                </Button>
              ) : undefined
            }
          >
            {error}
          </Notice>
        )}
        <p className="text-xs text-muted">No money moves from this screen. It records a payment already taken.</p>
      </form>
    </Modal>
  )
}

/**
 * Record a refund paid back. A refund comes out of one payment, so staff pick
 * which; opened after a cancellation it starts at what the terms allow.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function RefundOnlineDialog({ booking, state, onClose, onDone, payload }) {
  const today = state.workspace.today
  const currency = booking.price.total.currency
  const ledger = booking.api?.ledger ?? null
  const [failed, setFailed] = useState(/** @type {string | null} */ (null))
  const [key] = useState(newIdempotencyKey)
  const payments = /** @type {import('../../../../api/livePayments').LedgerPayment[]} */ (ledger?.payments ?? []).filter((p) => p.refundable.amount_cents > 0)
  /** @type {number | null} */
  const allowed = payload?.amountCents ?? null
  const [draft, setDraft] = useState({ paymentId: payload?.paymentId ?? '', amount: /** @type {string | null} */ (null), method: '', reason: allowed !== null || booking.cancellation ? 'cancellation' : 'goodwill', date: today, reference: '', note: '' })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [most, setMost] = useState(/** @type {number | null} */ (null))
  const [busy, setBusy] = useState(false)

  // Opened straight after a cancellation, the ledger may not have been read yet.
  const known = Boolean(ledger)
  useEffect(() => {
    if (known) return
    let gone = false
    readLedger(booking.id).then((r) => {
      if (!gone && !r.ok) setFailed(r.error)
    })
    return () => {
      gone = true
    }
  }, [known, booking.id])

  const payment = payments.find((p) => p.id === draft.paymentId) ?? payments[0] ?? null
  // Until they're changed, the amount and method follow the payment it comes out of.
  const start = payment ? Math.min(payment.refundable.amount_cents, allowed ?? payment.refundable.amount_cents) : 0
  const amount = draft.amount ?? toAmountInput({ amount_cents: start, currency })
  const method = draft.method || payment?.method || 'card'
  const cents = parseAmount(amount)
  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
    setMost(null)
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await refundPaymentOnline(booking.id, payment?.id ?? '', { ...draft, method, amountCents: cents }, key)
    setBusy(false)
    if (!result.ok) {
      setMost(result.most || null)
      return setError(result.error)
    }
    onDone(`Refund of ${formatMoney({ amount_cents: cents ?? 0, currency }, { cents: true })} recorded`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a refund"
      description={`${booking.id} · ${formatMoney({ amount_cents: booking.api?.money?.paid ?? 0, currency }, { cents: true })} held for this booking`}
      footer={
        <>
          <Button onClick={onClose}>{allowed !== null ? 'Not now' : 'Cancel'}</Button>
          <Button variant="primary" type="submit" form="refund-online" disabled={busy || !payment}>
            {busy ? 'Recording…' : 'Record refund'}
          </Button>
        </>
      }
    >
      <form id="refund-online" onSubmit={submit} noValidate className="grid gap-4">
        {allowed !== null && (
          <Notice title={`The terms allow ${formatMoney({ amount_cents: allowed, currency }, { cents: true })} back`}>
            The booking is cancelled. Pay the customer back the way they paid, then record it here. You can also do it later from Price & payments.
          </Notice>
        )}
        {failed ? (
          <Notice tone="critical">The payments couldn’t be read: {failed}</Notice>
        ) : !ledger ? (
          <p className="text-[13px] text-muted">Reading the payments…</p>
        ) : !payment ? (
          <Notice>No payment on this booking has anything left to refund.</Notice>
        ) : (
          <>
            <Field label="Out of which payment?" required hint="A refund belongs to one payment. Record another for the rest.">
              <Select value={payment.id} onChange={(e) => set({ paymentId: e.target.value, amount: null, method: '' })}>
                {payments.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatMoney(p.amount, { cents: true })} · {methodLabel(p.method)} · {formatCalendarDate(localDate(p.at, booking.timezone), 'medium')}
                    {p.refunded.amount_cents > 0 ? ` · ${formatMoney(p.refundable, { cents: true })} left` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
              <Field label="Amount" required error={cents === null && amount ? 'Enter a number' : null}>
                <MoneyInput currency={currency.toUpperCase()} value={amount} onChange={(e) => set({ amount: e.target.value })} />
              </Field>
              <MethodField value={method} onChange={(m) => set({ method: m })} />
              <Field label="Why?" required>
                <Select value={draft.reason} onChange={(e) => set({ reason: e.target.value })}>
                  {Object.entries(REFUND_REASONS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Paid back on" required>
                <Input type="date" max={today} value={draft.date} onChange={(e) => set({ date: e.target.value })} />
              </Field>
            </div>
            <Field label="Reference" hint="Terminal receipt or transfer reference.">
              <Input value={draft.reference} maxLength={128} onChange={(e) => set({ reference: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="Note" required={draft.reason === 'other'}>
              <Textarea rows={2} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
            </Field>
          </>
        )}
        {error && (
          <Notice
            tone="critical"
            action={
              most ? (
                <Button size="small" onClick={() => set({ amount: toAmountInput({ amount_cents: most, currency }) })}>
                  Use {formatMoney({ amount_cents: most, currency }, { cents: true })}
                </Button>
              ) : undefined
            }
          >
            {error}
          </Notice>
        )}
        <p className="text-xs text-muted">No money moves from this screen. It records a refund already paid.</p>
      </form>
    </Modal>
  )
}

/**
 * Void a payment or a refund entered by mistake.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function VoidEntryDialog({ booking, onClose, onDone, payload }) {
  const kind = /** @type {'payment' | 'refund'} */ (payload?.kind ?? 'payment')
  const row = /** @type {{ id: string, amount: import('../../../../domain/money').Money } | undefined} */ (payload?.row)
  if (!row) return null
  const amount = formatMoney(row.amount, { cents: true })
  return (
    <ReasonDialog
      title={`Void this ${kind}?`}
      description={`${booking.id} · ${amount}`}
      notice={
        kind === 'payment'
          ? `For one recorded by mistake. It stops counting, and ${booking.id} owes ${amount} again. If the money really came in and is going back, record a refund instead.`
          : 'For one recorded by mistake. It stops counting, and the payment it came out of is whole again.'
      }
      tone="warning"
      label="What was wrong with it?"
      confirmLabel={`Void ${kind}`}
      confirmVariant="destructive"
      onConfirm={(reason) => voidEntry(booking.id, kind, row.id, reason)}
      onClose={onClose}
      onDone={() => onDone(`${kind === 'payment' ? 'Payment' : 'Refund'} of ${amount} voided`)}
    />
  )
}

/**
 * Say where the payment stands, on its own — after checking the bank, say. The
 * booking service asks for one before it confirms a booking; this is any other
 * time.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function PaymentCheckDialog({ booking, onClose, onDone }) {
  const [status, setStatus] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await recordCheck(booking.id, { status, notes })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone('Payment check recorded')
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a payment check"
      description={`${booking.id} · what you found when you looked. Earlier checks are kept.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="payment-check" disabled={busy}>
            {busy ? 'Saving…' : 'Record check'}
          </Button>
        </>
      }
    >
      <form id="payment-check" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Where does the payment stand?" required>
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setError(null)
            }}
          >
            <option value="">Choose…</option>
            {Object.entries(PAYMENT_REVIEWS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="What did you check?">
          <Textarea rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder="Transfer seen in the bank" />
        </Field>
        <p className="text-xs text-muted">A check doesn’t change what’s paid. Record a payment for money that has come in.</p>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
