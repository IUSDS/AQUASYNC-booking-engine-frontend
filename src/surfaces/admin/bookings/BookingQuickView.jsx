import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { EmptyState } from '../../../ui/EmptyState'
import { Skeleton } from '../../../ui/Skeleton'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { bookingPath, useBookingQuickView } from '../../../hooks/useBookingQuickView'
import { bookingView } from '../../../domain/bookings'
import { waitingOn } from '../../../api/source'
import { canAccess } from '../layout/navigation'
import { bookingTabs } from './detail/tabs'
import { BOOKING_MODULES, bookingHeading, findBooking, useBookingHydration } from './detail/record'
import { BookingBadges, BookingLinks } from './detail/BookingHeader'

// The frame opens at once; the tabs and their dialogs come with the first booking opened.
const BookingBody = lazy(() => import('./detail/BookingBody').then((m) => ({ default: m.BookingBody })))

/**
 * A booking opened over the page the operator is on — from the calendar, a
 * table, the crew board, a report — so looking at one never costs them their
 * place (hooks/useBookingQuickView.js holds it in the address).
 *
 * It is the whole booking, not a summary: the same alerts, tabs, actions and
 * dialogs as its page, so most work on it is done right here. "Open full page"
 * at the top right goes to the booking's own page, on the tab that's open.
 *
 * @param {{ bookingId: string, tab: string }} props
 */
export function BookingQuickView({ bookingId, tab }) {
  const state = useWorkspace()
  const quick = useBookingQuickView()
  const role = state.session.role
  const allowed = canAccess(role, 'booking-detail', state.workspace.modules)
  const waiting = allowed ? waitingOn(state, BOOKING_MODULES) : null
  const booking = allowed && !waiting ? findBooking(state, bookingId) : null
  useBookingHydration(booking)

  const tabs = bookingTabs(role)
  const current = tabs.find((t) => t.path === tab) ?? tabs[0]
  const view = booking ? bookingView(booking, state) : null
  const heading = booking && view ? bookingHeading(booking, view) : null

  const fullPage = (
    <Button as={Link} size="small" to={bookingPath(booking?.id ?? bookingId, booking && current ? current.path : '')} title="Open this booking’s own page">
      <Icon name="external" size={15} />
      <span className="max-[600px]:sr-only">Open full page</span>
    </Button>
  )

  return (
    <Modal
      open
      size="full"
      onClose={quick.close}
      eyebrow={heading?.eyebrow ?? 'Booking'}
      title={heading?.title ?? (waiting ? `Opening ${bookingId}…` : bookingId)}
      description={heading?.sub}
      actions={allowed && current ? fullPage : undefined}
    >
      {!allowed || !current ? (
        <EmptyState icon="book" title="Bookings aren’t open to your role">
          Ask an owner or operations to look at this booking.
        </EmptyState>
      ) : waiting ? (
        <ModuleLoad {...waiting} />
      ) : !booking || !view ? (
        <EmptyState icon="book" title={`No booking ${bookingId}`} action={<Button onClick={quick.close}>Close</Button>}>
          The reference may be mistyped, or the booking belongs to another workspace.
        </EmptyState>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <BookingBadges booking={booking} view={view} />
            <div className="flex flex-wrap gap-2">
              <BookingLinks booking={booking} view={view} role={role} size="small" />
            </div>
          </div>
          <Suspense fallback={<BodySkeleton />}>
            <BookingBody key={booking.id} booking={booking} view={view} state={state} tabs={tabs} current={current} onTab={quick.setTab} onMoved={(nextId) => quick.open(nextId)} preview={false} />
          </Suspense>
        </>
      )}
    </Modal>
  )
}

/** The tabs and two columns, while they load the first time. */
function BodySkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="mb-6 h-11 rounded-pill" width="min(560px, 100%)" />
      <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-5 max-[1100px]:grid-cols-1">
        <Skeleton className="h-72 rounded-[22px]" />
        <Skeleton className="h-72 rounded-[22px]" />
      </div>
    </div>
  )
}
