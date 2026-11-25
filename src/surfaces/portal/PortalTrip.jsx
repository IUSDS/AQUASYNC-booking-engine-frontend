import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Notice } from '../../ui/Notice'
import { EmptyState } from '../../ui/EmptyState'
import { Field, Input, Textarea } from '../../ui/Field'
import { StatusBadge } from '../../components/StatusBadge'
import { PaymentScheduleTracker } from '../../components/PaymentScheduleTracker'
import { PriceBreakdown } from '../../components/PriceBreakdown'
import { PolicySummary } from '../../components/PolicySummary'
import { useToast } from '../../hooks/useToast'
import { useClock } from '../../hooks/useClock'
import { previewCancellation } from '../../api/bookings'
import { cancelMyTrip, payOnline, requestReschedule } from '../../api/portal'
import { amountRefunded, isLive, scheduleLines } from '../../domain/bookings'
import { formatMoney } from '../../domain/money'
import { describeRebooking } from '../../domain/policy'
import { BOOKING_STATUS, DOCUMENT_STATE } from '../../domain/status'
import { addDays, formatCalendarDate, formatDateTime, formatTime, zoneLabel } from '../../domain/time'
import { holdExplained, myDocuments, nextSteps, openRequest, refundWords, tripFacts } from '../../domain/portal'
import { cx } from '../../lib/cx'
import { PortalHeading } from './PortalTrips'
import { STEP_TONES, usePortal } from './usePortal'

/** @typedef {import('../../api/store').WorkspaceState['bookings'][number]} Booking */

/** @param {{ label: string, children: import('react').ReactNode }} props */
function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm font-medium">{children}</dd>
    </div>
  )
}

/**
 * @param {{ title: string, children: import('react').ReactNode, className?: string }} props
 */
function Card({ title, children, className }) {
  return (
    <section aria-label={title} className={cx('rounded-[22px] bg-white p-6 max-[600px]:p-5', className)}>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Booking detail (Screen 3): the trip, its money, its documents, and changing or cancelling it. */
export function PortalTripPage() {
  const { bookingId = '' } = useParams()
  const { state, customer } = usePortal()
  const [dialog, setDialog] = useState(/** @type {null | 'pay' | 'move' | 'cancel'} */ (null))
  if (!customer) return null
  const b = state.bookings.find((x) => x.id === bookingId && x.customerId === customer.id && x.status !== 'quote' && x.status !== 'held' && x.status !== 'abandoned' && x.status !== 'expired')
  if (!b) {
    return (
      <div className="rounded-[24px] bg-white">
        <EmptyState icon="ship" title="This trip isn’t on your account" action={<Button as={Link} to="/my-trips">My Trips</Button>}>
          Check the reference on your confirmation email, or sign in with the email you booked with.
        </EmptyState>
      </div>
    )
  }
  const today = state.workspace.today
  const f = tripFacts(state, b)
  const steps = nextSteps(state, b)
  const docs = myDocuments(state, b)
  const hold = holdExplained(state, b)
  const lines = scheduleLines(b, today)
  const request = openRequest(b)
  const answered = (b.requests ?? []).filter((r) => r.state === 'answered').at(-1) ?? null
  const office = state.workspace.letterhead
  const changeable = ['pending_payment', 'confirmed'].includes(b.status)
  const payable = isLive(b) && b.status !== 'in_progress'
  const refunded = amountRefunded(b)
  const pendingRefund = b.refunds.filter((r) => r.state === 'requested')

  return (
    <div className="grid gap-6">
      <Link to="/my-trips" className="text-xs font-semibold text-accent hover:underline">
        ‹ My Trips
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PortalHeading eyebrow={b.id} title={f.experience?.name ?? 'Your trip'} sub={`${f.yacht?.name} · ${formatDateTime(b.starts_at, b.timezone)}`} />
        <StatusBadge status={BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)]} />
      </div>

      {steps.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Next steps">
          {steps.map((st) => (
            <li key={st.id} className={cx('rounded-full px-3 py-1.5 text-xs font-medium', STEP_TONES[st.tone])}>
              {st.text}
            </li>
          ))}
        </ul>
      )}

      {b.status === 'rebooked' && b.rebookedTo && (
        <Notice title="This trip moved" action={<Button as={Link} to={`/my-trips/trips/${b.rebookedTo}`} size="small">Open {b.rebookedTo}</Button>}>
          Your payments and guests moved with it to {b.rebookedTo}.
        </Notice>
      )}
      {(b.status === 'cancelled_by_customer' || b.status === 'cancelled_by_operator') && (
        <Notice tone="warning" title={`Cancelled ${b.cancellation ? formatCalendarDate(b.cancellation.at.slice(0, 10), 'medium') : ''}`}>
          {pendingRefund.length
            ? `${formatMoney(pendingRefund[0].amount, { cents: true })} is on its way back to the card you paid with — it usually takes 5–10 days.`
            : refunded.amount_cents > 0
              ? `${formatMoney(refunded, { cents: true })} was refunded to the card you paid with.`
              : b.credit
                ? `You have ${formatMoney(b.credit.amount, { cents: true })} in credit, code ${b.credit.code}.`
                : 'No refund was due under the terms you agreed to.'}
        </Notice>
      )}
      {answered && !request && changeable && (
        <Notice title="Our reply about moving your trip">“{answered.answer}”</Notice>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5 max-[960px]:grid-cols-1">
        <div className="grid min-w-0 gap-5">
          <Card title="Your trip">
            <dl className="grid grid-cols-3 gap-5 max-[700px]:grid-cols-2">
              <Fact label="Departs">{formatDateTime(b.starts_at, b.timezone)}</Fact>
              <Fact label="Back">
                {formatTime(b.ends_at, b.timezone)} {zoneLabel(b.ends_at, b.timezone)}
              </Fact>
              <Fact label="Departure point">{f.marina}</Fact>
              <Fact label="Party">{f.party}</Fact>
              <Fact label="Lead guest">{f.lead}</Fact>
              <Fact label="Booking reference">{b.id}</Fact>
            </dl>
            {f.experience?.itinerary && <p className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-ink-soft">{f.experience.itinerary}</p>}
          </Card>

          {docs.length > 0 && (
            <Card title="Documents">
              <ul className="grid">
                {docs.map((d) => (
                  <li key={d.key} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
                    <span className="text-sm">
                      <span className="font-medium">{d.title}</span> <span className="text-muted">· {d.who}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <StatusBadge status={d.signed ? DOCUMENT_STATE.signed : DOCUMENT_STATE.awaiting} />
                      <Button as={Link} to={`/my-trips/trips/${b.id}/sign/${d.key}`} size="small" variant={d.signed ? 'default' : 'primary'}>
                        {d.signed ? 'View' : 'Review and sign'}
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
              {docs.some((d) => !d.signed && d.kind === 'waiver') && <p className="mt-4 text-xs text-muted">Each guest signs their own waiver — hand them your phone, or they can sign at the dock.</p>}
            </Card>
          )}

          <Card title="Manage your trip">
            {changeable ? (
              <div className="grid gap-3">
                {request ? (
                  <Notice title="You asked to move this trip">
                    Would suit {request.dates.map((d) => formatCalendarDate(d, 'weekday')).join(', ')}. We’ll reply by email — your trip stays as booked until you agree a new date.
                  </Notice>
                ) : (
                  <Button onClick={() => setDialog('move')} className="justify-self-start">
                    Ask to move this trip
                  </Button>
                )}
                <Button variant="danger" onClick={() => setDialog('cancel')} className="justify-self-start">
                  Cancel this trip
                </Button>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">{b.status === 'checked_in' || b.status === 'in_progress' ? 'You’re checked in — speak to the crew for anything on the day.' : 'This trip can’t be changed any more.'}</p>
            )}
            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              <Button as="a" href={`tel:${office.phone.replace(/\s/g, '')}`} size="small">
                Call {office.phone}
              </Button>
              <Button as="a" href={`mailto:${office.email}?subject=${encodeURIComponent(`${b.id} — ${f.experience?.name ?? 'my trip'}`)}`} size="small">
                Email us
              </Button>
            </div>
          </Card>
        </div>

        <aside className="grid gap-5">
          {lines.length > 0 && (
            <Card title="Payments">
              <PaymentScheduleTracker
                lines={lines}
                today={today}
                action={(line) =>
                  payable && (
                    <Button size="small" variant="primary" onClick={() => setDialog('pay')}>
                      Pay {formatMoney(line.remaining, { cents: true })} now
                    </Button>
                  )
                }
              />
              {hold && (
                <div className="mt-5 rounded-[14px] bg-[#f4f7fb] p-4 text-[13px] leading-relaxed">
                  <p className="font-semibold">{hold.title}</p>
                  <p className="mt-1 text-ink-soft">{hold.text}</p>
                </div>
              )}
            </Card>
          )}
          <Card title="What you agreed">
            <PriceBreakdown lines={b.price.lines} total={b.price.total} caption="Exactly as booked — later price changes don’t apply." />
            <div className="mt-5 border-t border-line pt-4">
              <PolicySummary terms={b.terms} snapshot />
            </div>
          </Card>
        </aside>
      </div>

      {dialog === 'pay' && <PayDialog booking={b} onClose={() => setDialog(null)} />}
      {dialog === 'move' && <MoveDialog booking={b} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelDialog booking={b} onClose={() => setDialog(null)} />}
    </div>
  )
}

/** @param {{ booking: Booking, onClose: () => void }} props */
function PayDialog({ booking: b, onClose }) {
  const { state } = usePortal()
  const toast = useToast()
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const line = scheduleLines(b, state.workspace.today).find((l) => l.state !== 'paid')
  if (!line) return null
  const pay = () => {
    const r = payOnline(b.id)
    if (!r.ok) return setError(r.error)
    onClose()
    toast(`Payment received — thank you`)
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`Pay ${formatMoney(line.remaining, { cents: true })} now?`}
      description={`${line.label} for ${b.id} · due ${formatCalendarDate(line.due_date, 'medium')}`}
      footer={
        <>
          <Button onClick={onClose}>Not now</Button>
          <Button variant="primary" onClick={pay}>
            Pay {formatMoney(line.remaining, { cents: true })}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-soft">Charged to the card you booked with. A receipt is emailed to you. Sample workspace — no real card is charged.</p>
      {error && <Notice tone="critical" className="mt-3">{error}</Notice>}
    </Modal>
  )
}

/** @param {{ booking: Booking, onClose: () => void }} props */
function MoveDialog({ booking: b, onClose }) {
  const { state } = usePortal()
  const toast = useToast()
  const [dates, setDates] = useState(['', '', ''])
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const today = state.workspace.today
  /** @param {import('react').FormEvent} e */
  const send = (e) => {
    e.preventDefault()
    const r = requestReschedule(b.id, { dates, note })
    if (!r.ok) return setError(r.error)
    onClose()
    toast('Request sent — we’ll reply by email')
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Ask to move this trip"
      description="Tell us dates that would suit. Your trip stays as booked until you agree a new one."
      footer={
        <>
          <Button onClick={onClose}>Back</Button>
          <Button variant="primary" type="submit" form="move-trip">
            Send request
          </Button>
        </>
      }
    >
      <form id="move-trip" onSubmit={send} noValidate className="grid gap-4">
        <Notice>{describeRebooking(b.terms.cancellation)}.</Notice>
        <div className="grid grid-cols-3 gap-3 max-[600px]:grid-cols-1">
          {dates.map((d, i) => (
            <Field key={i} label={i === 0 ? 'First choice' : i === 1 ? 'Second choice' : 'Third choice'} hint={i === 0 ? undefined : 'Optional'}>
              <Input type="date" min={addDays(today, 1)} value={d} onChange={(e) => (setDates(dates.map((x, j) => (j === i ? e.target.value : x))), setError(null))} />
            </Field>
          ))}
        </div>
        <Field label="Anything else?" hint="Optional — a time of day, a change to the party.">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/** The refund preview is the trust moment: the tier and the money, before anything happens. @param {{ booking: Booking, onClose: () => void }} props */
function CancelDialog({ booking: b, onClose }) {
  const { state } = usePortal()
  const toast = useToast()
  const now = useClock(30000)
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const preview = previewCancellation(b, 'customer', { today: state.workspace.today, now })
  const words = refundWords(b, preview)
  const cancel = () => {
    const r = cancelMyTrip(b.id, { reason })
    if (!r.ok) return setError(r.error)
    onClose()
    toast('Your trip is cancelled')
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Cancel this trip?"
      description={`${b.id} · ${formatDateTime(b.starts_at, b.timezone)}`}
      footer={
        <>
          <Button onClick={onClose}>Keep my trip</Button>
          <Button variant="destructive" onClick={cancel}>
            Cancel and {preview.amount.amount_cents > 0 ? `refund ${formatMoney(preview.amount, { cents: true })}` : 'forgo a refund'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <section aria-label="Refund preview" className="rounded-[16px] bg-[#f4f7fb] p-5">
          <p className="font-display text-[22px] leading-tight font-medium tracking-[-0.4px]">{words.headline}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{words.when}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">{words.money}</p>
          {words.credit && <p className="mt-1 text-sm leading-relaxed text-ink-soft">{words.credit}</p>}
          <p className="mt-3 text-xs text-muted">{words.terms}</p>
        </section>
        {preview.amount.amount_cents < preview.paid.amount_cents && !openRequest(b) && <p className="text-[13px] text-ink-soft">Moving to another date may cost less: {describeRebooking(b.terms.cancellation).toLowerCase()}.</p>}
        <Field label="Why are you cancelling?" hint="Optional — it helps us.">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </div>
    </Modal>
  )
}
