import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { YachtPreview } from '../../../components/YachtPreview'
import { Tabs } from '../../../ui/Tabs'
import { Panel } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { canAccess } from '../layout/navigation'
import { EmptyState } from '../../../ui/EmptyState'
import { TextLink } from '../../../ui/TextLink'
import { StatusBadge } from '../../../components/StatusBadge'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { bookingView } from '../../../domain/bookings'
import { formatDateTime } from '../../../domain/time'
import { tabsForRole, permissionsFor } from './detail/tabs'
import { BookingAlerts } from './detail/BookingAlerts'
import { BookingActions } from './detail/BookingActions'
import { OverviewTab } from './detail/OverviewTab'
import { GuestsTab } from './detail/GuestsTab'
import { PaymentsTab } from './detail/PaymentsTab'
import { DocumentsTab } from './detail/DocumentsTab'
import { CrewTab } from './detail/CrewTab'
import { TimelineTab } from './detail/TimelineTab'
import { BookingDialogs } from './dialogs/BookingDialogs'
import { ApiDocumentsTab } from './detail/ApiDocumentsTab'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { CONNECTED, canStore, waitingOn } from '../../../api/source'

const TAB_COMPONENTS = {
  overview: OverviewTab,
  guests: GuestsTab,
  payments: PaymentsTab,
  documents: DocumentsTab,
  crew: CrewTab,
  timeline: TimelineTab,
}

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
 * Connected, the booking is read again in full when it's opened — its price
 * lines and timeline aren't in the list — and the Documents tab is the
 * booking service's documents.
 *
 * @typedef {{ kind: string, payload?: any } | null} DialogState
 */
export function BookingDetailPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['bookings', 'quotes', 'customers', 'yachts', 'offerings', 'tourTypes', 'crew', 'crewRules'])
  if (waiting) return <ModuleLoad {...waiting} />
  return <BookingDetail />
}

function BookingDetail() {
  const { bookingId = '', tab = '' } = useParams()
  const state = useWorkspace()
  const navigate = useNavigate()
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {DialogState} */ (null))

  // A departure on the calendar links a booking by the service's id.
  const booking = state.bookings.find((b) => b.id === bookingId || b.api?.id === bookingId)
  const apiId = booking?.api?.id ?? null
  const isQuoteRecord = booking?.status === 'quote'
  useEffect(() => {
    if (!CONNECTED || !apiId) return
    const read = isQuoteRecord ? import('../../../api/bookingRecords').then((m) => m.hydrateQuote(apiId)) : import('../../../api/bookingRecords').then((m) => m.hydrateBooking(apiId))
    read.then((r) => {
      if (!r.ok) toast(`Some of this booking didn’t load: ${r.error}`)
    })
  }, [apiId, isQuoteRecord, toast])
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
  // Connected, a booking has a party size rather than named guests.
  const tabs = tabsForRole(role).filter((t) => t.key !== 'guests' || canStore('guestList'))
  const current = tabs.find((t) => t.path === tab)
  if (!current) {
    const first = tabs[0]
    return <Navigate to={`/bookings/${bookingId}${first.path ? `/${first.path}` : ''}`} replace />
  }

  const view = bookingView(booking, state)
  const perms = permissionsFor(role)
  const open = (/** @type {string} */ kind, /** @type {any} */ payload) => setDialog({ kind, payload })
  const Tab = current.key === 'documents' && booking.api?.kind === 'booking' ? ApiDocumentsTab : TAB_COMPONENTS[/** @type {keyof typeof TAB_COMPONENTS} */ (current.key)]
  const props = { booking, view, state, perms, open }

  return (
    <>
      <Link
        to="/bookings"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
      >
        <span aria-hidden="true">‹</span> All bookings
      </Link>

      <PageHeader
        className="mt-4"
        eyebrow={`${booking.id} · ${view.channelLabel}`}
        title={view.customer?.name ?? booking.contact?.name}
        sub={`${view.experience?.name} on ${view.yacht?.name} · ${formatDateTime(booking.starts_at, booking.timezone)}`}
        actions={
          <>
            {canAccess(role, 'customers') && view.customer && (
              <Button as={Link} to={`/customers/${booking.customerId}`}>
                <Icon name="person" size={16} />
                Customer record
              </Button>
            )}
            {canAccess(role, 'calendar') && (
              // The day on the yacht's lane: the trip with its setup and turnaround, and what's either side of it.
              <Button as={Link} to={`/calendar?date=${view.date}&yacht=${booking.yachtId}`}>
                <Icon name="calendar" size={16} />
                View on calendar
              </Button>
            )}
          </>
        }
      >
        <div className="mt-4 flex flex-wrap gap-1.5">
          <StatusBadge status={view.statusLabel} />
          {view.paymentLabel && <StatusBadge status={view.paymentLabel} />}
          {view.flagged && <StatusBadge status="Needs re-accommodation" />}
          {booking.status !== 'quote' && !view.documentsComplete && ['confirmed', 'checked_in'].includes(booking.status) && (
            <StatusBadge status="Documents pending" />
          )}
        </div>
      </PageHeader>

      <BookingAlerts {...props} />

      {view.yacht && <YachtPreview yacht={view.yacht} className="mb-6" />}

      <Tabs
        label="Booking sections"
        className="mb-6"
        items={tabs.map((t) => ({
          key: t.key,
          label: t.label,
          to: `/bookings/${booking.id}${t.path ? `/${t.path}` : ''}`,
          end: true,
        }))}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          <Tab {...props} />
        </div>
        <BookingActions {...props} />
      </div>

      <BookingDialogs
        dialog={dialog}
        booking={booking}
        view={view}
        state={state}
        onClose={() => setDialog(null)}
        onOpen={open}
        onDone={(message, nextId) => {
          setDialog(null)
          toast(message)
          if (nextId && nextId !== booking.id) navigate(`/bookings/${nextId}`)
        }}
      />
    </>
  )
}
