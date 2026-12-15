import { Link } from 'react-router-dom'
import { Notice } from '../../../../ui/Notice'
import { Button } from '../../../../ui/Button'
import { formatMoney } from '../../../../domain/money'
import { daysBeforeDeparture, isLive } from '../../../../domain/bookings'
import { formatCalendarDate, formatDateTime } from '../../../../domain/time'
import { flagCause } from '../../../../domain/fleet'
import { clearReaccommodation } from '../../../../api/bookings'
import { useToast } from '../../../../hooks/useToast'
import { CANCELLATION_WORDS } from './words'
import { openRequest } from '../../../../domain/requests'
import { CONNECTED, canStore } from '../../../../api/source'
import { requoteLink } from '../trip'
import { listJoin } from '../../../../lib/text'
import { BookingLink } from '../../../../components/BookingLink'
import { useTabLink } from './record'

/**
 * Whatever blocks this trip, stated once at the top with the action that fixes
 * it (PRD §3 — "constraints surfaced before they become mistakes"). Ordered by
 * how soon each one bites.
 *
 * @param {import('./types').TabProps} props
 */
export function BookingAlerts({ booking, view, state, perms, open }) {
  const toast = useToast()
  const tabLink = useTabLink(booking.id)
  const today = state.workspace.today
  const alerts = []
  const days = daysBeforeDeparture(booking, today)

  if (booking.flag && isLive(booking)) {
    const cause = flagCause(state, booking)
    alerts.push(
      cause?.cleared ? (
        <Notice
          key="flag"
          tone="success"
          title="Re-accommodation may no longer be needed"
          action={
            perms.operate && (
              <div className="flex flex-wrap gap-2">
                <Button size="small" onClick={() => open('rebook')}>Rebook anyway</Button>
                <Button
                  size="small"
                  variant="primary"
                  onClick={() => {
                    const result = clearReaccommodation(booking.id)
                    toast(result.ok ? `${booking.id} kept as it is · task closed` : result.error)
                  }}
                >
                  Keep booking
                </Button>
              </div>
            )
          }
        >
          Flagged because: {booking.flag.reason} {cause.message}
        </Notice>
      ) : (
        <Notice
          key="flag"
          tone="warning"
          title="Needs re-accommodation"
          action={perms.operate && <Button size="small" onClick={() => open('rebook')}>Rebook</Button>}
        >
          {booking.flag.reason} Nothing has been cancelled — choose a new slot or hull, or cancel with the operator refund.
        </Notice>
      ),
    )
  }

  const request = openRequest(booking)
  if (request && isLive(booking)) {
    alerts.push(
      <Notice
        key="request"
        tone="warning"
        title={`${view.customer?.name ?? 'The guest'} asked to reschedule`}
        action={
          perms.operate && (
            <div className="flex flex-wrap gap-2">
              <Button size="small" onClick={() => open('request')}>
                Reply
              </Button>
              <Button size="small" variant="primary" onClick={() => open('rebook')}>
                Rebook
              </Button>
            </div>
          )
        }
      >
        In My Trips, {formatDateTime(request.at, booking.timezone, 'medium')} — would suit {request.dates.map((d) => formatCalendarDate(d, 'weekday')).join(', ')}.
        {request.note ? ` “${request.note}”` : ''} Rebooking answers it; or reply if none of those work.
      </Notice>,
    )
  }

  // A booking on hold says what it's waiting for on its own notice below.
  if (isLive(booking) && booking.status !== 'held' && view.paymentLabel === 'Balance overdue') {
    alerts.push(
      <Notice
        key="overdue"
        tone="critical"
        title={`${formatMoney(view.outstanding, { cents: true })} overdue`}
        action={perms.recordPayment && canStore('payments') && <Button size="small" onClick={() => open('payment')}>Record payment</Button>}
      >
        The balance was due before today. The booking stays confirmed — it is never cancelled automatically — but check-in is blocked until it is settled.
      </Notice>,
    )
  }

  if (isLive(booking) && view.crewPending && days <= 7 && perms.operate) {
    const roles = view.checks.find((c) => c.id === 'crew')?.label ?? ''
    alerts.push(
      <Notice
        key="crew"
        tone={days <= 1 ? 'critical' : 'warning'}
        title={roles}
        action={<Button size="small" as={Link} {...tabLink('crew')}>Assign crew</Button>}
      >
        {days === 0 ? 'This trip departs today.' : `This trip departs in ${days} day${days === 1 ? '' : 's'}.`} A trip that needs a captain can’t be checked in until one has accepted.
      </Notice>,
    )
  }

  if (CONNECTED && booking.status === 'held') {
    const gate = booking.api?.documents?.confirmation
    const docs = /** @type {any[]} */ (gate && !gate.allowed ? (gate.outstanding ?? []) : [])
    alerts.push(
      <Notice
        key="held"
        tone="warning"
        title="On hold — not confirmed yet"
        action={perms.operate && <Button size="small" variant="primary" onClick={() => open('confirm')}>Confirm booking</Button>}
      >
        The seats are held for this booking.{' '}
        {docs.length
          ? `It can be confirmed once ${listJoin(docs.map((d) => `the ${d.name ?? d.template_code}`))} ${docs.length === 1 ? 'is' : 'are'} signed.`
          : 'Confirm it once the customer has agreed.'}
      </Notice>,
    )
  }
  if (booking.quote?.state === 'accepted' && booking.quote.bookingId) {
    alerts.push(
      <Notice
        key="accepted"
        tone="success"
        title={`Booked as ${booking.quote.bookingId}`}
        action={<Button size="small" as={BookingLink} bookingId={booking.quote.bookingId}>Open {booking.quote.bookingId}</Button>}
      >
        The customer accepted this quote. It’s kept as it was priced.
      </Notice>,
    )
  }
  if (booking.quote?.state === 'expired' || ((booking.quote?.state === 'sent' || booking.quote?.state === 'open') && booking.quote.expiresOn < today)) {
    alerts.push(
      <Notice
        key="expired"
        tone="critical"
        title="This quote has expired"
        action={
          perms.quote &&
          (CONNECTED ? (
            <Button size="small" as={Link} to={requoteLink(booking)}>
              Price it again
            </Button>
          ) : (
            <Button size="small" onClick={() => open('quote')}>Re-quote</Button>
          ))
        }
      >
        It expired on {formatCalendarDate(booking.quote.expiresOn, 'medium')}. A re-quote rechecks price and availability before the customer can accept.
      </Notice>,
    )
  }

  if (booking.quote?.state === 'superseded' && booking.quote.supersededBy) {
    alerts.push(
      <Notice
        key="superseded"
        title="Replaced by a newer quote"
        action={<Button size="small" as={BookingLink} bookingId={booking.quote.supersededBy}>Open {booking.quote.supersededBy}</Button>}
      >
        The customer can no longer accept this version.
      </Notice>,
    )
  }

  if (booking.rebookedTo) {
    alerts.push(
      <Notice
        key="rebooked"
        title={`Moved to ${booking.rebookedTo}`}
        action={<Button size="small" as={BookingLink} bookingId={booking.rebookedTo}>Open new booking</Button>}
      >
        Guests, answers and payments now live on the new booking. This record is kept for the audit trail.
      </Notice>,
    )
  }

  if (booking.rebookedFrom) {
    alerts.push(
      <Notice key="rebookedFrom" tone="success" title={`Rebooked from ${booking.rebookedFrom}`}>
        The original booking is kept, linked, with its full history. <BookingLink bookingId={booking.rebookedFrom} className="font-semibold underline">View original</BookingLink>
      </Notice>,
    )
  }

  if (booking.cancellation) {
    const c = booking.cancellation
    alerts.push(
      <Notice key="cancelled" tone={c.by === 'customer' ? 'critical' : 'info'} title={CANCELLATION_WORDS[c.by]}>
        {formatDateTime(c.at, booking.timezone, 'medium')} · {c.daysBefore} days before departure. “{c.reason}”
      </Notice>,
    )
  }

  if (!alerts.length) return null
  return <div className="mb-6 grid gap-2.5">{alerts}</div>
}
