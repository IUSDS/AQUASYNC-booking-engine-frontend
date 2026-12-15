import { Link } from 'react-router-dom'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { StatusBadge } from '../../../../components/StatusBadge'
import { canAccess } from '../../layout/navigation'

/**
 * Where a booking stands, in badges — under the header on its page and at the
 * top of the quick view.
 *
 * @param {{
 *   booking: import('../../../../api/store').WorkspaceState['bookings'][number],
 *   view: import('../../../../domain/bookings').BookingView,
 *   className?: string,
 * }} props
 */
export function BookingBadges({ booking, view, className }) {
  return (
    <div className={className ?? 'flex flex-wrap gap-1.5'}>
      <StatusBadge status={view.statusLabel} />
      {view.paymentLabel && <StatusBadge status={view.paymentLabel} />}
      {view.flagged && <StatusBadge status="Needs re-accommodation" />}
      {booking.status !== 'quote' && !view.documentsComplete && ['confirmed', 'checked_in'].includes(booking.status) && <StatusBadge status="Documents pending" />}
    </div>
  )
}

/**
 * The ways from a booking to the records around it: its customer, and its day
 * on the yacht's lane — the trip with its setup and turnaround, and what's
 * either side of it.
 *
 * @param {{
 *   booking: import('../../../../api/store').WorkspaceState['bookings'][number],
 *   view: import('../../../../domain/bookings').BookingView,
 *   role: import('../../layout/navigation').Role,
 *   size?: 'default' | 'small',
 * }} props
 */
export function BookingLinks({ booking, view, role, size = 'default' }) {
  const icon = size === 'small' ? 15 : 16
  return (
    <>
      {canAccess(role, 'customers') && view.customer && (
        <Button as={Link} size={size} to={`/customers/${booking.customerId}`}>
          <Icon name="person" size={icon} />
          Customer record
        </Button>
      )}
      {canAccess(role, 'calendar') && (
        <Button as={Link} size={size} to={`/calendar?date=${view.date}&yacht=${booking.yachtId}`}>
          <Icon name="calendar" size={icon} />
          View on calendar
        </Button>
      )}
    </>
  )
}
