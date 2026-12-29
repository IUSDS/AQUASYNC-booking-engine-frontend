import { useEffect, useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Input, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { PriceBreakdown } from '../../../../components/PriceBreakdown'
import { formatMoney, money } from '../../../../domain/money'
import { formatCalendarDate } from '../../../../domain/time'
import { CANCEL_REASONS } from '../../../../api/bookingRecords'
import {
  cancelBookingOnline,
  confirmBooking,
  convertQuoteOnline,
  editBookingDetails,
  PAYMENT_REVIEWS,
  refundQuote,
  savePriceLines,
  setTripStatus,
} from '../../../../api/liveBookings'
import { CaptainField } from '../CaptainField'
import { captainInput } from '../captain'
import { listJoin } from '../../../../lib/text'

/**
 * Booking Detail's dialogs when the console is connected to the booking
 * service — each the API's way of doing what its sample-workspace
 * counterpart does.
 */

/** The trip as the crew checks read it, while it still needs a captain. @param {import('./types').OpenDialogProps['booking']} b */
function captainTrip(b) {
  const has = b.assignments.some((a) => a.role === 'Captain' && ['proposed', 'offered', 'accepted'].includes(a.state))
  return has ? null : { id: b.id, yachtId: b.yachtId, experienceId: b.experienceId, starts_at: b.starts_at, ends_at: b.ends_at, timezone: b.timezone, guests: b.guests.length }
}

/**
 * Confirm a booking on hold. The booking service refuses while a document it
 * needs signed isn't, the crew it needs isn't assigned, or nobody has said
 * where its payment stands — the dialog says which before it's tried, asks
 * for the payment, and keeps the booking on hold if it is refused.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function ConfirmBookingDialog({ booking, state, onClose, onDone }) {
  const [captain, setCaptain] = useState(/** @type {{ captainId: string | null, override: string }} */ ({ captainId: null, override: '' }))
  const [payment, setPayment] = useState(/** @type {'' | keyof typeof PAYMENT_REVIEWS} */ (''))
  const [paymentNote, setPaymentNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const trip = captainTrip(booking)
  const gate = booking.api?.documents?.confirmation
  const waiting = /** @type {any[]} */ (gate?.outstanding ?? [])

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    if (!payment) return setError('Say where the payment stands. Pending is fine: the booking can be confirmed before it’s paid.')
    setBusy(true)
    const result = await confirmBooking(booking.id, { ...captainInput(state, trip, captain), payment: { status: payment, notes: paymentNote } })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(`${booking.id} is confirmed`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Confirm ${booking.id}?`}
      description="The seats are already held. Confirming makes the booking firm and tells the office by email."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="confirm-booking" disabled={busy}>
            {busy ? 'Confirming…' : 'Confirm booking'}
          </Button>
        </>
      }
    >
      <form id="confirm-booking" onSubmit={submit} noValidate className="grid gap-5">
        {gate && !gate.allowed && (
          <Notice tone="warning" title="Documents to sign first">
            {waiting.length
              ? `${listJoin(waiting.map((d) => `the ${d.name ?? d.template_code}${d.status === 'declined' ? ' (declined)' : ''}`))} ${waiting.length === 1 ? 'has' : 'have'} to be signed before this booking is confirmed.`
              : (gate.detail ?? 'Some documents have to be signed before this booking is confirmed.')}{' '}
            Sign at the dock or share the signing link from Documents.
          </Notice>
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Where does the payment stand?" required hint="Recorded as your check. Pending is fine.">
            <Select
              value={payment}
              onChange={(e) => {
                setPayment(/** @type {'' | keyof typeof PAYMENT_REVIEWS} */ (e.target.value))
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
          <Field label="Payment note" hint="Optional. What you checked.">
            <Input value={paymentNote} maxLength={1000} onChange={(e) => setPaymentNote(e.target.value)} placeholder="Transfer seen in the bank" />
          </Field>
        </div>
        <CaptainField state={state} trip={trip} value={captain} onChange={setCaptain} />
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * A confirmed trip that has left the dock.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function DepartDialog({ booking, onClose, onDone }) {
  return (
    <ReasonDialog
      title={`Mark ${booking.id} departed?`}
      notice="The trip is recorded as under way. It can’t go back to confirmed; mark it completed when the boat returns."
      label=""
      askReason={false}
      confirmLabel="Mark departed"
      onConfirm={() => setTripStatus(booking.id, 'in_progress')}
      onClose={onClose}
      onDone={() => onDone(`${booking.id} marked departed`)}
    />
  )
}

/**
 * A trip that has sailed, marked finished — the dock's check-in and return
 * aren't in the booking service, so this is how a trip ends.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function CompleteTripDialog({ booking, onClose, onDone }) {
  return (
    <ReasonDialog
      title={`Mark ${booking.id} completed?`}
      notice="The trip is recorded as sailed. A completed booking can’t be changed or cancelled afterwards."
      label=""
      askReason={false}
      confirmLabel="Mark completed"
      onConfirm={() => setTripStatus(booking.id, 'completed')}
      onClose={onClose}
      onDone={() => onDone(`${booking.id} marked completed`)}
    />
  )
}

/**
 * Cancel a booking (PRD §13.8). The booking service frees the seats, the
 * yacht and the crew, and says what the terms would refund. If that's
 * something, recording the refund opens next.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function CancelOnlineDialog({ booking, view, onClose, onDone, onOpen }) {
  const [reason, setReason] = useState(/** @type {keyof typeof CANCEL_REASONS} */ ('customer_request'))
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const [refund, setRefund] = useState(/** @type {Awaited<ReturnType<typeof refundQuote>> | null} */ (null))

  useEffect(() => {
    const stop = new AbortController()
    refundQuote(booking.id, reason, stop.signal).then((r) => {
      if (!stop.signal.aborted) setRefund(r)
    })
    return () => stop.abort()
  }, [booking.id, reason])

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await cancelBookingOnline(booking.id, { reason, note })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    const due = result.refund && result.refund.amount_cents > 0 ? result.refund : null
    const asCredit = refund?.ok && refund.asCredit
    if (due && !asCredit) return onOpen('refund', { amountCents: due.amount_cents })
    onDone(due ? `${booking.id} cancelled · ${formatMoney(due, { cents: true })} due as credit` : `${booking.id} cancelled`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Cancel ${booking.id}?`}
      description={`${view.customer?.name ?? booking.contact?.name} · ${view.experience?.name} on ${view.yacht?.name}`}
      footer={
        <>
          <Button onClick={onClose}>Keep booking</Button>
          <Button variant="destructive" type="submit" form="cancel-online" disabled={busy}>
            {busy ? 'Cancelling…' : 'Cancel booking'}
          </Button>
        </>
      }
    >
      <form id="cancel-online" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Why is it cancelled?" required>
          <Select value={reason} onChange={(e) => setReason(/** @type {keyof typeof CANCEL_REASONS} */ (e.target.value))}>
            {Object.entries(CANCEL_REASONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note" required={reason === 'other'} hint="Kept on the booking’s timeline.">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {refund?.ok ? (
          <Notice title={refund.refundable.amount_cents > 0 ? `${formatMoney(refund.refundable, { cents: true })} refundable` : 'Nothing to refund'}>
            {refund.paid.amount_cents > 0
              ? `${formatMoney(refund.paid, { cents: true })} has been paid. ${refund.detail} ${
                  refund.refundable.amount_cents === 0
                    ? ''
                    : refund.asCredit
                      ? 'The terms give it as credit, which can’t be issued from here yet.'
                      : 'You can record the refund as soon as the booking is cancelled.'
                }`
              : 'Nothing has been paid on this booking.'}
          </Notice>
        ) : refund ? (
          <Notice tone="warning">The refund the terms allow couldn’t be worked out: {refund.error}</Notice>
        ) : (
          <p className="text-[13px] text-muted">Working out the refund…</p>
        )}
        <Notice tone="warning">The seats, the yacht and any crew on it are released. Documents waiting for a signature stay as they are.</Notice>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * The lead guest's details as the booking keeps them, and its notes. The
 * customer's own record isn't touched — change that from Customers.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function BookingDetailsDialog({ booking, onClose, onDone }) {
  const [draft, setDraft] = useState({ name: booking.contact?.name ?? '', email: booking.contact?.email ?? '', phone: booking.contact?.phone ?? '', notes: booking.notes ?? '' })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await editBookingDetails(booking.id, draft)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone('Booking details saved')
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Guest details & notes"
      description="What this booking says about its lead guest — the customer record stays as it is."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="booking-details" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="booking-details" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Lead guest" required>
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Email">
            <Input type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Phone">
            <Input type="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="off" />
          </Field>
        </div>
        <Field label="Notes & special requests">
          <Textarea rows={3} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

const LINE_KINDS = { base: 'Charter', addon: 'Add-on', fee: 'Fee', tax: 'Tax', gratuity: 'Gratuity', discount: 'Discount', credit: 'Credit' }

/** "1,234.50" from cents, for an amount field. @param {number} cents */
const amountText = (cents) => (cents / 100).toFixed(2)

/** Cents from what was typed, or NaN. @param {string} text */
const centsOf = (text) => (/^\d+(\.\d{1,2})?$/.test(text.trim().replace(/,/g, '')) ? Math.round(Number(text.trim().replace(/,/g, '')) * 100) : NaN)

/**
 * Change what a booking costs, line by line — a goodwill discount, a fee
 * agreed on the phone. The total is the lines' sum; the deposit is set here
 * too, as the booking service never works it out again.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function PriceLinesDialog({ booking, onClose, onDone }) {
  const currency = booking.price.total.currency
  const [rows, setRows] = useState(() =>
    booking.price.lines.map((l, i) => ({ key: `l${i}`, label: l.label, kind: l.api?.kind ?? (l.kind in LINE_KINDS ? l.kind : 'base'), amount: amountText(l.amount.amount_cents), api: l.api })),
  )
  const [deposit, setDeposit] = useState(amountText(booking.api?.money?.deposit ?? 0))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  const lines = rows.map((r) => ({ kind: r.kind, label: r.label, amount: money(Number.isNaN(centsOf(r.amount)) ? 0 : centsOf(r.amount), currency) }))
  const total = lines.reduce((n, l) => n + (l.kind === 'discount' || l.kind === 'credit' ? -l.amount.amount_cents : l.amount.amount_cents), 0)
  const set = (/** @type {string} */ key, /** @type {Partial<(typeof rows)[number]>} */ patch) => {
    setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
    setError(null)
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    const bad = rows.find((r) => Number.isNaN(centsOf(r.amount)))
    if (bad) return setError(`Enter an amount for “${bad.label || 'the new line'}”, like 150.00.`)
    const depositCents = centsOf(deposit)
    if (Number.isNaN(depositCents)) return setError('Enter the deposit, like 500.00 — or 0.')
    setBusy(true)
    const result = await savePriceLines(
      booking.id,
      rows.map((r) => ({ label: r.label, kind: r.kind, amount_cents: centsOf(r.amount), api: r.api })),
      depositCents,
    )
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone('Price changed')
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title="Change the price"
      description="Every line as the customer reads it. A discount or credit is entered as the amount it takes off."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="price-lines" disabled={busy}>
            {busy ? 'Saving…' : 'Save price'}
          </Button>
        </>
      }
    >
      <form id="price-lines" onSubmit={submit} noValidate className="grid gap-4">
        <ul className="grid gap-3">
          {rows.map((r, i) => (
            <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_150px_130px_auto] items-end gap-3 max-[700px]:grid-cols-2">
              <Field label={i === 0 ? 'Description' : ''}>
                <Input value={r.label} onChange={(e) => set(r.key, { label: e.target.value })} aria-label={`Line ${i + 1} description`} />
              </Field>
              <Field label={i === 0 ? 'Kind' : ''}>
                <Select value={r.kind} onChange={(e) => set(r.key, { kind: e.target.value })} aria-label={`Line ${i + 1} kind`}>
                  {Object.entries(LINE_KINDS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={i === 0 ? 'Amount' : ''}>
                <Input inputMode="decimal" value={r.amount} onChange={(e) => set(r.key, { amount: e.target.value })} aria-label={`Line ${i + 1} amount`} />
              </Field>
              <Button size="small" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} disabled={rows.length === 1} aria-label={`Remove line ${i + 1}`}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <div>
          <Button size="small" onClick={() => setRows([...rows, { key: `n${Date.now()}`, label: '', kind: 'discount', amount: '', api: undefined }])}>
            Add a line
          </Button>
        </div>
        <div className="grid grid-cols-2 items-end gap-4 border-t border-dashed border-hairline pt-4 max-[600px]:grid-cols-1">
          <p className="text-sm">
            New total <span className="font-display text-[19px] font-medium tabular-nums">{formatMoney(money(total, currency), { cents: true })}</span>
            <span className="block text-xs text-muted">Was {formatMoney(booking.price.total, { cents: true })}</span>
          </p>
          <Field label="Deposit due" hint="Due with the booking. The rest is the balance.">
            <Input inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
          </Field>
        </div>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Book a quote the customer accepted on the phone. The booking service
 * checks it hasn't expired and its price still stands, and books it with the
 * quoted lines and deposit — then it's confirmed, or kept on hold.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function ConvertQuoteOnlineDialog({ booking, view, state, onClose, onDone }) {
  const [settlement, setSettlement] = useState('invoice')
  const [time, setTime] = useState('')
  const [captain, setCaptain] = useState(/** @type {{ captainId: string | null, override: string }} */ ({ captainId: null, override: '' }))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const needsTime = booking.api?.timeKnown === false
  const trip = settlement === 'hold' || needsTime ? null : captainTrip(booking)
  const deposit = money(booking.api?.deposit ?? 0, booking.price.total.currency)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await convertQuoteOnline(booking.id, { settlement, time, ...captainInput(state, trip, captain) })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(result.warning ?? `${booking.id} booked as ${result.id}`, result.id)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={`Book ${booking.id}`}
      description={`${view.customer?.name ?? booking.contact?.name} accepted · ${view.experience?.name} on ${view.yacht?.name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="convert-online" disabled={busy}>
            {busy ? 'Booking…' : settlement === 'hold' ? 'Book on hold' : 'Book and confirm'}
          </Button>
        </>
      }
    >
      <form id="convert-online" onSubmit={submit} noValidate className="grid gap-5">
        {needsTime && (
          <Field label={`Time it sails on ${formatCalendarDate(booking.api?.tripDate ?? view.date, 'medium')}`} required hint="This quote was priced on the date alone.">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        )}
        <ChoiceCards
          legend="Book it as"
          name="convert-settlement"
          columns={2}
          value={settlement}
          onChange={setSettlement}
          options={[
            { value: 'invoice', label: 'Confirmed', description: 'Confirmed now if its documents and crew allow, with its payment recorded as pending: the deposit stays due until paid.' },
            { value: 'hold', label: 'On hold', description: 'The seats are taken. Confirm it from the booking once the agreement is signed.' },
          ]}
        />
        <CaptainField state={state} trip={trip} value={captain} onChange={setCaptain} />
        <section>
          <h3 className="mb-3 text-[13px] font-semibold text-ink-soft">The quoted price</h3>
          <PriceBreakdown
            lines={booking.price.lines}
            total={booking.price.total}
            caption={`${deposit.amount_cents > 0 ? `${formatMoney(deposit, { cents: true })} deposit due with the booking.` : 'Nothing split off as a deposit.'} The booking service checks the price still stands before it books.`}
          />
        </section>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
