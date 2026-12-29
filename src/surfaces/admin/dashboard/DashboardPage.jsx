import { useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { Button } from '../../../ui/Button'
import { Panel, PanelHead } from '../../../ui/Panel'
import { TextLink } from '../../../ui/TextLink'
import { EmptyState } from '../../../ui/EmptyState'
import { BookingsTable } from '../../../components/BookingsTable'
import { WelcomeBar } from './components/WelcomeBar'
import { FleetCapacityStrip } from './components/FleetCapacityStrip'
import { SummaryNumbers } from './components/SummaryNumbers'
import { padCount } from '../../../lib/text'
import { FleetPhotoCard } from './components/FleetPhotoCard'
import { BookedRevenueCard } from './components/BookedRevenueCard'
import { DepartureReadinessCard } from './components/DepartureReadinessCard'
import { OperationsCard } from './components/OperationsCard'
import { WorkspaceLinksCard } from './components/WorkspaceLinksCard'
import { DepartureScheduleCard } from './components/DepartureScheduleCard'
import { FleetInView } from './components/FleetInView'
import { LocationsBand } from './components/LocationsBand'
import { OutboxDialog } from './components/OutboxDialog'
import { UpkeepPanel } from './components/UpkeepPanel'
import { CONNECTED } from '../../../api/source'
import {
  dashboardSummary,
  fleetInView,
  fleetLocations,
  monthLabel,
  operationsTasks,
  revenueByYacht,
  weekStrip,
} from '../../../domain/dashboard'
import { formatDate, zoneLabel } from '../../../domain/time'
import { bookableYachts, contactOf } from '../../../domain/bookings'
import { openRequests } from '../../../domain/requests'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { canAccess } from '../layout/navigation'
import { formatMoney } from '../../../domain/money'

/**
 * Admin Global Dashboard (PRD §11.3 Screen 2).
 *
 * Exceptions before statistics: the operations queue gets a full-height column
 * of its own, because the question this screen answers is "what will stop a
 * boat leaving today?" — not "how did we do?".
 *
 * The page composes; it does not calculate. Every figure comes from
 * `domain/dashboard`, so the day sheet and the reports screen can show the same
 * numbers without a second implementation.
 */
export function DashboardPage() {
  const state = useWorkspace()
  const navigate = useNavigate()
  const { workspace } = state
  const user = state.staff.find((u) => u.id === state.session.userId)
  const zone = zoneLabel(workspace.now, workspace.timezone)

  const summary = useMemo(() => dashboardSummary(state), [state])
  const tasks = useMemo(() => {
    // An orphaned payment — money taken, no booking — leads the queue for whoever can resolve it (PRD §11.3 Screen 2).
    const orphans = canAccess(state.session.role, 'payments')
      ? state.orphanedPayments
          .filter((o) => o.status === 'open')
          .map((o) => ({ id: o.id, bookingId: '', to: '/payments/orphaned', title: 'Resolve orphaned payment', detail: `${o.contact.name} · ${formatMoney(o.amount)} with no booking`, icon: /** @type {const} */ ('warning') }))
      : []
    // A guest who asked in My Trips to move their trip is waiting on a reply.
    const requests = canAccess(state.session.role, 'booking-detail')
      ? openRequests(state).map((b) => ({ id: `${b.id}:request`, bookingId: b.id, title: 'Reply to reschedule request', detail: `${contactOf(b, state)?.name ?? 'Guest'} · ${b.id}`, icon: /** @type {const} */ ('calendar') }))
      : []
    return [...orphans, ...requests, ...operationsTasks(summary.departures, summary.upcomingFlagged)]
  }, [summary, state])
  const revenue = useMemo(() => revenueByYacht(summary.departures, bookableYachts(state)), [summary.departures, state])
  const fleet = useMemo(() => fleetInView(state), [state])
  const locations = useMemo(() => fleetLocations(state), [state])
  const [outboxOpen, setOutboxOpen] = useState(false)
  const { openApps } = /** @type {{ openApps: () => void }} */ (useOutletContext())

  return (
    <>
      {/* The page's own shortcuts: the setup checklist, and what the platform has queued for guests. */}
      <div className="mb-[22px] flex flex-wrap gap-2.5">
        {canAccess(state.session.role, 'onboarding', workspace.modules) && (
          <Button as={Link} to="/onboarding">
            Operator onboarding
          </Button>
        )}
        <Button onClick={() => setOutboxOpen(true)}>Notification outbox</Button>
      </div>

      <WelcomeBar
        name={user?.name ?? ''}
        company={workspace.company}
        dateLabel={formatDate(workspace.now, workspace.timezone, 'long')}
        onNewBooking={() => navigate('/bookings/new')}
      />

      <section className="mb-[30px] grid grid-cols-[minmax(340px,1.4fr)_1fr] items-end gap-[55px] max-[1250px]:gap-[25px] max-[920px]:grid-cols-1 max-[920px]:gap-[23px] max-[600px]:mb-6 max-[600px]:gap-[22px]">
        <FleetCapacityStrip
          staffed={summary.staffed}
          unstaffed={summary.unstaffed}
          yachtsInService={summary.yachtsInService}
          yachtsTotal={summary.yachtsTotal}
        />

        <SummaryNumbers
          items={[
            { icon: 'ship', value: padCount(summary.departures.length), label: 'Departures today' },
            { icon: 'users', value: String(summary.guests), label: 'Expected guests' },
            { icon: 'book', value: padCount(summary.openQuotes), label: 'Open quotes' },
          ]}
        />
      </section>

      <FleetInView yachts={fleet} />

      <section className="grid grid-cols-[1fr_1fr_1fr_1.05fr] items-stretch gap-3 max-[1250px]:grid-cols-3 max-[920px]:grid-cols-2 max-[600px]:grid-cols-1 max-[600px]:gap-[13px]">
        <FleetPhotoCard yachtsReady={summary.yachtsInService} />

        <BookedRevenueCard total={summary.bookedRevenue} byYacht={revenue} />

        <DepartureReadinessCard
          percent={summary.readyPercent}
          ready={summary.ready}
          total={summary.departures.length}
        />

        <OperationsCard tasks={tasks} readyPercent={summary.readyPercent} />

        <WorkspaceLinksCard
          links={[
            { label: 'Fleet & experiences', meta: `${summary.yachtsTotal} vessels`, to: '/fleet' },
            { label: 'Quotes & reservations', meta: `${state.bookings.length} records`, to: '/bookings' },
            { label: 'Crew & qualifications', meta: 'Manage', to: '/crew' },
            { label: 'Workspace setup', meta: 'Review', to: '/settings' },
          ]}
        />

        <DepartureScheduleCard
          week={weekStrip(workspace.today)}
          selectedDate={workspace.today}
          departures={summary.departures.slice(0, 2)}
          monthLabel={monthLabel(workspace.today)}
        />
      </section>

      <LocationsBand locations={locations} />

      <Panel className="mt-[22px]">
        <PanelHead
          title="Today’s bookings"
          sub="Every departure, one connected record."
          divider={false}
          action={<TextLink to={`/bookings?from=${workspace.today}&to=${workspace.today}`}>All bookings</TextLink>}
        />
        <BookingsTable
          rows={summary.departures}
          today={workspace.today}
          label="Today’s bookings"
          empty={<EmptyState icon="calendar" title="No departures scheduled for this date." />}
        />
      </Panel>

      {CONNECTED && canAccess(state.session.role, 'fleet') && <UpkeepPanel state={state} />}

      <div className="mt-[19px] flex flex-wrap items-center justify-between gap-[15px] text-[11px] text-faint">
        <span>
          {CONNECTED ? '' : 'Sample workspace · '}All departure times in {zone}
        </span>
        <button type="button" onClick={openApps} className="text-[11px] text-muted hover:text-accent hover:underline">
          Explore customer & crew apps
        </button>
      </div>

      <OutboxDialog open={outboxOpen} onClose={() => setOutboxOpen(false)} mailbox={state.mailbox} timeZone={workspace.timezone} />
    </>
  )
}
