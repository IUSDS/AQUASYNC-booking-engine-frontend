import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel } from '../../../ui/Panel'
import { EmptyState } from '../../../ui/EmptyState'
import { TextLink } from '../../../ui/TextLink'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { bookingPath } from '../../../hooks/useBookingQuickView'
import { bookingView } from '../../../domain/bookings'
import { bookingTabs } from './detail/tabs'
import { BOOKING_MODULES, bookingHeading, findBooking, useBookingHydration } from './detail/record'
import { BookingBadges, BookingLinks } from './detail/BookingHeader'
import { BookingBody } from './detail/BookingBody'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { waitingOn } from '../../../api/source'

/**
 * Booking Detail (PRD §11.3 Screen 20) — the screen every role converges on.
 *
 * The header answers "whose trip, what, when, and where does it stand" before
 * any tab is opened. Alerts under it name whatever blocks the trip, each with
 * the action that fixes it. Tabs are routes, so a tab can be linked to
 * directly ("send me the payments tab for AQ-1048").
 *
 * The same shell serves a quote: the composer lives in the actions panel, and
 * accepting the quote advances this same record rather than creating another
 * (v2.1).
 *
 * Elsewhere in the console a booking opens over the page instead — the quick
 * view (BookingQuickView.jsx) — with this page one click away. Both show the
 * same body (detail/BookingBody.jsx).
 *
 * Connected, the booking is read again in full when it's opened — its price
 * lines and timeline aren't in the list — and the Documents tab is the
 * booking service's documents.
 */
export function BookingDetailPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, BOOKING_MODULES)
  if (waiting) return <ModuleLoad {...waiting} />
  return <BookingDetail />
}

function BookingDetail() {
  const { bookingId = '', tab = '' } = useParams()
  const state = useWorkspace()
  const navigate = useNavigate()
  const booking = findBooking(state, bookingId)
  useBookingHydration(booking)

  if (!booking) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="book" title={`No booking ${bookingId}`} action={<TextLink to="/bookings">Back to bookings</TextLink>}>
          The reference may be mistyped, or the booking belongs to another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const role = state.session.role
  const tabs = bookingTabs(role)
  const current = tabs.find((t) => t.path === tab)
  if (!current) return <Navigate to={bookingPath(bookingId, tabs[0].path)} replace />

  const view = bookingView(booking, state)
  const heading = bookingHeading(booking, view)

  return (
    <>
      <Link to="/bookings" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> All bookings
      </Link>

      <PageHeader className="mt-4" eyebrow={heading.eyebrow} title={heading.title} sub={heading.sub} actions={<BookingLinks booking={booking} view={view} role={role} />}>
        <BookingBadges booking={booking} view={view} className="mt-4 flex flex-wrap gap-1.5" />
      </PageHeader>

      <BookingBody key={booking.id} booking={booking} view={view} state={state} tabs={tabs} current={current} onMoved={(nextId) => navigate(bookingPath(nextId))} />
    </>
  )
}
