import { Link, matchPath, useLocation } from 'react-router-dom'
import { bookingPath, isPlainClick, useBookingQuickView } from '../hooks/useBookingQuickView'

/**
 * A link to a booking that opens it over the current page — the operator
 * keeps their place on the calendar, the crew board or a report.
 *
 * It is a real link to the booking's page, so a middle click, Ctrl/⌘-click or
 * "Open in new tab" still gets the whole page, and screen readers announce it
 * as a link. On the booking's own page it is just that link.
 *
 * Works as `as` for Button: `<Button as={BookingLink} bookingId="AQ-1054">`.
 *
 * @param {{
 *   bookingId: string,
 *   tab?: string,
 *   onClick?: (event: import('react').MouseEvent<HTMLAnchorElement>) => void,
 *   children?: import('react').ReactNode,
 * } & Omit<import('react').AnchorHTMLAttributes<HTMLAnchorElement>, 'onClick'>} props
 */
export function BookingLink({ bookingId, tab = '', onClick, children, ...rest }) {
  const { open } = useBookingQuickView()
  const { pathname } = useLocation()
  const here = matchPath('/bookings/:bookingId/*', pathname)?.params.bookingId === bookingId

  return (
    <Link
      {...rest}
      to={bookingPath(bookingId, tab)}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented || here || !isPlainClick(event)) return
        event.preventDefault()
        open(bookingId, tab)
      }}
    >
      {children}
    </Link>
  )
}
