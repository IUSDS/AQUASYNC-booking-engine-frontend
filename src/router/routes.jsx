import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ConsoleLayout } from '../surfaces/admin/layout/ConsoleLayout'
import { DashboardPage } from '../surfaces/admin/dashboard/DashboardPage'
import { SectionPlaceholder } from '../surfaces/admin/SectionPlaceholder'
import { NAV_ITEMS } from '../surfaces/admin/layout/navigation'
import { RequireAccess } from './RequireAccess'
import { NotConnectedYet } from '../components/NotConnectedYet'

/**
 * Route table for the Admin Console.
 *
 * Declarative routes rather than a data router: the loader/action machinery
 * would be ~15 KB gzipped of code this app never calls.
 *
 * The dashboard is bundled with the shell because it is the landing route —
 * code-splitting it would cost a round trip on the one page that must be fast.
 * Every other section is `React.lazy`, so the entry bundle stays flat as the
 * console grows. The shell's `<Suspense>` shows a page skeleton meanwhile.
 */

const BookingsListPage = lazy(() =>
  import('../surfaces/admin/bookings/BookingsListPage').then((m) => ({ default: m.BookingsListPage })),
)
const BookingDetailPage = lazy(() =>
  import('../surfaces/admin/bookings/BookingDetailPage').then((m) => ({ default: m.BookingDetailPage })),
)
const NewBookingPage = lazy(() =>
  import('../surfaces/admin/bookings/NewBookingPage').then((m) => ({ default: m.NewBookingPage })),
)
const FleetPage = lazy(() => import('../surfaces/admin/fleet/FleetPage').then((m) => ({ default: m.FleetPage })))
const YachtPage = lazy(() => import('../surfaces/admin/fleet/yacht/YachtPage').then((m) => ({ default: m.YachtPage })))
const FleetSetupPage = lazy(() =>
  import('../surfaces/admin/fleet/setup/FleetSetupPage').then((m) => ({ default: m.FleetSetupPage })),
)
const MaintenancePage = lazy(() =>
  import('../surfaces/admin/fleet/maintenance/MaintenancePage').then((m) => ({ default: m.MaintenancePage })),
)
const ExperiencesPage = lazy(() =>
  import('../surfaces/admin/catalog/experiences/ExperiencesPage').then((m) => ({ default: m.ExperiencesPage })),
)
const ExperiencePage = lazy(() =>
  import('../surfaces/admin/catalog/experiences/builder/ExperiencePage').then((m) => ({ default: m.ExperiencePage })),
)
const AddOnsPage = lazy(() => import('../surfaces/admin/catalog/addons/AddOnsPage').then((m) => ({ default: m.AddOnsPage })))
const OfferingsPage = lazy(() =>
  import('../surfaces/admin/catalog/offerings/OfferingsPage').then((m) => ({ default: m.OfferingsPage })),
)
const OfferingPage = lazy(() =>
  import('../surfaces/admin/catalog/offerings/detail/OfferingPage').then((m) => ({ default: m.OfferingPage })),
)
const ItemsPage = lazy(() => import('../surfaces/admin/online/items/ItemsPage').then((m) => ({ default: m.ItemsPage })))
const FlowsPage = lazy(() => import('../surfaces/admin/online/flows/FlowsPage').then((m) => ({ default: m.FlowsPage })))
const FlowPage = lazy(() => import('../surfaces/admin/online/flows/FlowPage').then((m) => ({ default: m.FlowPage })))
const EmbedsPage = lazy(() => import('../surfaces/admin/online/embeds/EmbedsPage').then((m) => ({ default: m.EmbedsPage })))
const WidgetSetupPage = lazy(() => import('../surfaces/admin/online/embeds/WidgetPage').then((m) => ({ default: m.WidgetPage })))
const CalendarPage = lazy(() => import('../surfaces/admin/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage })))
const TemplatePage = lazy(() =>
  import('../surfaces/admin/calendar/templates/TemplatePage').then((m) => ({ default: m.TemplatePage })),
)
const PricingPage = lazy(() => import('../surfaces/admin/pricing/PricingPage').then((m) => ({ default: m.PricingPage })))
const RateCardPage = lazy(() =>
  import('../surfaces/admin/pricing/rates/RateCardPage').then((m) => ({ default: m.RateCardPage })),
)
const PolicyPage = lazy(() =>
  import('../surfaces/admin/pricing/policies/PolicyPage').then((m) => ({ default: m.PolicyPage })),
)
const CrewPage = lazy(() => import('../surfaces/admin/crew/CrewPage').then((m) => ({ default: m.CrewPage })))
const CrewMemberPage = lazy(() =>
  import('../surfaces/admin/crew/people/CrewMemberPage').then((m) => ({ default: m.CrewMemberPage })),
)
const CustomersPage = lazy(() => import('../surfaces/admin/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })))
const CustomerPage = lazy(() => import('../surfaces/admin/customers/CustomerPage').then((m) => ({ default: m.CustomerPage })))
const SalesPage = lazy(() => import('../surfaces/admin/sales/SalesPage').then((m) => ({ default: m.SalesPage })))
const EnquiryPage = lazy(() => import('../surfaces/admin/sales/EnquiryPage').then((m) => ({ default: m.EnquiryPage })))
const ProposalBuilderPage = lazy(() => import('../surfaces/admin/sales/ProposalBuilderPage').then((m) => ({ default: m.ProposalBuilderPage })))
const PaymentsPage = lazy(() => import('../surfaces/admin/payments/PaymentsPage').then((m) => ({ default: m.PaymentsPage })))
const DocumentsPage = lazy(() => import('../surfaces/admin/documents/DocumentsPage').then((m) => ({ default: m.DocumentsPage })))
const DocumentTemplatePage = lazy(() =>
  import('../surfaces/admin/documents/TemplatePage').then((m) => ({ default: m.TemplatePage })),
)
const SignedCopyPage = lazy(() =>
  import('../surfaces/admin/documents/SignedCopyPage').then((m) => ({ default: m.SignedCopyPage })),
)
const IntegrationsPage = lazy(() =>
  import('../surfaces/admin/integrations/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })),
)
const ReportsPage = lazy(() => import('../surfaces/admin/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const SettingsPage = lazy(() => import('../surfaces/admin/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const OnboardingPage = lazy(() => import('../surfaces/admin/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })))
const DaySheetPage = lazy(() => import('../surfaces/admin/daysheet/DaySheetPage').then((m) => ({ default: m.DaySheetPage })))
const CheckInPage = lazy(() =>
  import('../surfaces/admin/daysheet/checkin/CheckInPage').then((m) => ({ default: m.CheckInPage })),
)
const ManifestPage = lazy(() =>
  import('../surfaces/admin/daysheet/manifest/ManifestPage').then((m) => ({ default: m.ManifestPage })),
)

// Staff sign-in (Screen 1), outside the console shell it leads into.
const LoginPage = lazy(() => import('../surfaces/admin/login/LoginPage').then((m) => ({ default: m.LoginPage })))

// The crew app (PRD §12): its own shell, outside the console, and its own chunks.
const crew = () => import('../surfaces/crew/CrewPages')
const CrewLayout = lazy(() => import('../surfaces/crew/CrewLayout').then((m) => ({ default: m.CrewLayout })))
const CrewLoginPage = lazy(() => import('../surfaces/crew/CrewAccount').then((m) => ({ default: m.CrewLoginPage })))
const CrewProfilePage = lazy(() => import('../surfaces/crew/CrewAccount').then((m) => ({ default: m.CrewProfilePage })))
const CrewTodayPage = lazy(() => crew().then((m) => ({ default: m.CrewTodayPage })))
const CrewOffersPage = lazy(() => crew().then((m) => ({ default: m.CrewOffersPage })))
const CrewOfferPage = lazy(() => crew().then((m) => ({ default: m.CrewOfferPage })))
const CrewTripPage = lazy(() => crew().then((m) => ({ default: m.CrewTripPage })))
const CrewManifestPage = lazy(() => crew().then((m) => ({ default: m.CrewManifestPage })))
const CrewSchedulePage = lazy(() => crew().then((m) => ({ default: m.CrewSchedulePage })))

// My Trips, the customer portal (PRD §10): the same arrangement, in the operator's brand.
const portal = () => import('../surfaces/portal/PortalTrips')
const PortalLayout = lazy(() => import('../surfaces/portal/PortalLayout').then((m) => ({ default: m.PortalLayout })))
const PortalSignInPage = lazy(() => import('../surfaces/portal/PortalSignIn').then((m) => ({ default: m.PortalSignInPage })))
const PortalLinkPage = lazy(() => import('../surfaces/portal/PortalSignIn').then((m) => ({ default: m.PortalLinkPage })))
const PortalTripsPage = lazy(() => portal().then((m) => ({ default: m.PortalTripsPage })))
const PortalQuotesPage = lazy(() => portal().then((m) => ({ default: m.PortalQuotesPage })))
const PortalQuotePage = lazy(() => portal().then((m) => ({ default: m.PortalQuotePage })))
const PortalDocumentsPage = lazy(() => portal().then((m) => ({ default: m.PortalDocumentsPage })))
const PortalTripPage = lazy(() => import('../surfaces/portal/PortalTrip').then((m) => ({ default: m.PortalTripPage })))
const PortalSignPage = lazy(() => import('../surfaces/portal/PortalSign').then((m) => ({ default: m.PortalSignPage })))
const PortalProfilePage = lazy(() => import('../surfaces/portal/PortalProfile').then((m) => ({ default: m.PortalProfilePage })))

// The booking widget (PRD §8): the guest's checkout, outside the console. `embed.js` frames it on the operator's site.
const WidgetPage = lazy(() => import('../surfaces/widget/WidgetPage').then((m) => ({ default: m.WidgetPage })))
// A published booking widget by its public key — the Booking Engine's widget API when connected, the sample workspace's otherwise.
const JourneyPage = lazy(() => import('../surfaces/widget/journey/JourneyPage').then((m) => ({ default: m.JourneyPage })))
// A guest's own order from a widget, by the order's private link.
const OrderPage = lazy(() => import('../surfaces/widget/journey/OrderPage').then((m) => ({ default: m.OrderPage })))

// A client's proposal, by its private link.
const ProposalPage = lazy(() => import('../surfaces/proposal/ProposalPage').then((m) => ({ default: m.ProposalPage })))

/** The crew app's shell is a chunk too: a blank page of the right colour meanwhile. */
const crewFallback = <div className="min-h-svh bg-shell" />
const portalFallback = <div className="min-h-svh bg-[#f4f7fb]" />
const loginFallback = <div className="min-h-svh bg-page" />

const FLOWS_WAIT = 'Booking flows aren’t kept by the booking service yet, so there’s nowhere to save one. Your items are live — they’re your offerings.'

/** Sections with a real page. Everything else in the nav resolves to a placeholder. */
const BUILT = new Set(['dashboard', 'calendar', 'bookings', 'daysheet', 'fleet', 'experiences', 'offerings', 'items', 'flows', 'embeds', 'pricing', 'crew', 'sales', 'customers', 'payments', 'documents', 'integrations', 'reports', 'settings', 'onboarding'])

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <Suspense fallback={loginFallback}>
            <LoginPage />
          </Suspense>
        }
      />
      <Route
        path="/crew-app/login"
        element={
          <Suspense fallback={crewFallback}>
            <NotConnectedYet section="The crew app" why="The crew app reads its trips and answers offers through the booking service, which isn’t connected for crew yet. Record a crew member’s answer from the booking’s Crew tab." back={null} page>
              <CrewLoginPage />
            </NotConnectedYet>
          </Suspense>
        }
      />
      <Route
        path="/crew-app"
        element={
          <Suspense fallback={crewFallback}>
            <NotConnectedYet section="The crew app" why="The crew app reads its trips and answers offers through the booking service, which isn’t connected for crew yet. Record a crew member’s answer from the booking’s Crew tab." back={null} page>
              <CrewLayout />
            </NotConnectedYet>
          </Suspense>
        }
      >
        <Route index element={<CrewTodayPage />} />
        <Route path="offers" element={<CrewOffersPage />} />
        <Route path="offers/:bookingId/:assignmentId" element={<CrewOfferPage />} />
        <Route path="trips/:bookingId" element={<CrewTripPage />} />
        <Route path="trips/:bookingId/manifest" element={<CrewManifestPage />} />
        <Route path="schedule" element={<CrewSchedulePage />} />
        <Route path="profile" element={<CrewProfilePage />} />
        <Route path="*" element={<Navigate to="/crew-app" replace />} />
      </Route>

      <Route
        path="/book"
        element={
          <Suspense fallback={loginFallback}>
            <NotConnectedYet section="The booking widget" why="Online checkout holds a departure, then books and takes the deposit through the booking service — which waits on payments being connected. Staff can book from the console meanwhile." back={null} page>
              <WidgetPage />
            </NotConnectedYet>
          </Suspense>
        }
      />
      <Route
        path="/book/:publicKey"
        element={
          <Suspense fallback={loginFallback}>
            <JourneyPage />
          </Suspense>
        }
      />
      <Route
        path="/book/:publicKey/order"
        element={
          <Suspense fallback={loginFallback}>
            <OrderPage />
          </Suspense>
        }
      />
      <Route
        path="/proposal"
        element={
          <Suspense fallback={portalFallback}>
            <ProposalPage />
          </Suspense>
        }
      />
      <Route
        path="/my-trips/sign-in"
        element={
          <Suspense fallback={portalFallback}>
            <NotConnectedYet section="My Trips" why="My Trips signs guests in and lets them pay and sign through the booking service, which isn’t connected for guests yet. Share a document’s signing link from the booking instead." back={null} page>
              <PortalSignInPage />
            </NotConnectedYet>
          </Suspense>
        }
      />
      <Route
        path="/my-trips/link/:token"
        element={
          <Suspense fallback={portalFallback}>
            <NotConnectedYet section="My Trips" why="My Trips signs guests in and lets them pay and sign through the booking service, which isn’t connected for guests yet. Share a document’s signing link from the booking instead." back={null} page>
              <PortalLinkPage />
            </NotConnectedYet>
          </Suspense>
        }
      />
      <Route
        path="/my-trips"
        element={
          <Suspense fallback={portalFallback}>
            <NotConnectedYet section="My Trips" why="My Trips signs guests in and lets them pay and sign through the booking service, which isn’t connected for guests yet. Share a document’s signing link from the booking instead." back={null} page>
              <PortalLayout />
            </NotConnectedYet>
          </Suspense>
        }
      >
        <Route index element={<PortalTripsPage />} />
        <Route path="trips/:bookingId" element={<PortalTripPage />} />
        <Route path="trips/:bookingId/sign/:docKey" element={<PortalSignPage />} />
        <Route path="quotes" element={<PortalQuotesPage />} />
        <Route path="quotes/:bookingId" element={<PortalQuotePage />} />
        <Route path="documents" element={<PortalDocumentsPage />} />
        <Route path="profile" element={<PortalProfilePage />} />
        <Route path="*" element={<Navigate to="/my-trips" replace />} />
      </Route>

      <Route path="/" element={<ConsoleLayout />}>
        <Route
          index
          element={
            <RequireAccess page="dashboard">
              <DashboardPage />
            </RequireAccess>
          }
        />

        <Route
          path="calendar/templates/:templateId"
          element={
            <RequireAccess page="calendar">
              <TemplatePage />
            </RequireAccess>
          }
        />
        <Route
          path="calendar/:view?"
          element={
            <RequireAccess page="calendar">
              <CalendarPage />
            </RequireAccess>
          }
        />

        <Route
          path="bookings"
          element={
            <RequireAccess page="bookings">
              <BookingsListPage />
            </RequireAccess>
          }
        />
        <Route
          path="bookings/new"
          element={
            <RequireAccess page="booking-new">
              <NewBookingPage />
            </RequireAccess>
          }
        />
        <Route
          path="bookings/:bookingId/:tab?"
          element={
            <RequireAccess page="booking-detail">
              <BookingDetailPage />
            </RequireAccess>
          }
        />

        <Route
          path="day-sheet"
          element={
            <RequireAccess page="daysheet">
              <NotConnectedYet section="The day sheet" why="Check-in, departure and return aren’t in the booking service yet. Mark a trip completed from its booking.">
                <DaySheetPage />
              </NotConnectedYet>
            </RequireAccess>
          }
        />
        <Route
          path="day-sheet/check-in/:bookingId"
          element={
            <RequireAccess page="dock-checkin">
              <NotConnectedYet section="Check-in" why="Check-in, departure and return aren’t in the booking service yet. Mark a trip completed from its booking.">
                <CheckInPage />
              </NotConnectedYet>
            </RequireAccess>
          }
        />
        <Route
          path="day-sheet/manifest/:bookingId"
          element={
            <RequireAccess page="dock-manifest">
              <NotConnectedYet section="The manifest" why="Check-in, departure and return aren’t in the booking service yet. Mark a trip completed from its booking.">
                <ManifestPage />
              </NotConnectedYet>
            </RequireAccess>
          }
        />

        <Route
          path="fleet"
          element={
            <RequireAccess page="fleet">
              <FleetPage />
            </RequireAccess>
          }
        />
        <Route
          path="fleet/maintenance/:view?"
          element={
            <RequireAccess page="fleet">
              <MaintenancePage />
            </RequireAccess>
          }
        />
        <Route
          path="fleet/setup/:view?"
          element={
            <RequireAccess page="fleet">
              <FleetSetupPage />
            </RequireAccess>
          }
        />
        <Route
          path="fleet/:yachtId/:tab?"
          element={
            <RequireAccess page="fleet">
              <YachtPage />
            </RequireAccess>
          }
        />

        <Route
          path="experiences"
          element={
            <RequireAccess page="experiences">
              <ExperiencesPage />
            </RequireAccess>
          }
        />
        <Route
          path="experiences/:experienceId/:tab?"
          element={
            <RequireAccess page="experiences">
              <ExperiencePage />
            </RequireAccess>
          }
        />
        <Route
          path="add-ons"
          element={
            <RequireAccess page="experiences">
              <AddOnsPage />
            </RequireAccess>
          }
        />
        <Route
          path="offerings"
          element={
            <RequireAccess page="offerings">
              <OfferingsPage />
            </RequireAccess>
          }
        />
        <Route
          path="offerings/:offeringId"
          element={
            <RequireAccess page="offerings">
              <OfferingPage />
            </RequireAccess>
          }
        />

        {/* Online booking. Items are offerings and widgets are the booking service's own, so
            both are live when connected; booking flows have no place in it yet. */}
        <Route
          path="items"
          element={
            <RequireAccess page="items">
              <ItemsPage />
            </RequireAccess>
          }
        />
        <Route
          path="flows"
          element={
            <RequireAccess page="flows">
              <NotConnectedYet section="Booking flows" why={FLOWS_WAIT} back={{ to: '/items', label: 'Go to items' }}>
                <FlowsPage />
              </NotConnectedYet>
            </RequireAccess>
          }
        />
        <Route
          path="flows/:flowId"
          element={
            <RequireAccess page="flows">
              <NotConnectedYet section="Booking flows" why={FLOWS_WAIT} back={{ to: '/items', label: 'Go to items' }}>
                <FlowPage />
              </NotConnectedYet>
            </RequireAccess>
          }
        />
        <Route
          path="embeds"
          element={
            <RequireAccess page="embeds">
              <EmbedsPage />
            </RequireAccess>
          }
        />
        <Route
          path="embeds/:widgetId"
          element={
            <RequireAccess page="embeds">
              <WidgetSetupPage />
            </RequireAccess>
          }
        />

        <Route
          path="pricing/rate-cards/:cardId"
          element={
            <RequireAccess page="pricing">
              <RateCardPage />
            </RequireAccess>
          }
        />
        <Route
          path="pricing/policies/:kind/:policyId"
          element={
            <RequireAccess page="pricing">
              <PolicyPage />
            </RequireAccess>
          }
        />
        <Route
          path="pricing/:view?"
          element={
            <RequireAccess page="pricing">
              <PricingPage />
            </RequireAccess>
          }
        />

        <Route
          path="crew/people/:crewId"
          element={
            <RequireAccess page="crew">
              <CrewMemberPage />
            </RequireAccess>
          }
        />
        <Route
          path="crew/:view?"
          element={
            <RequireAccess page="crew">
              <CrewPage />
            </RequireAccess>
          }
        />

        <Route
          path="sales"
          element={
            <RequireAccess page="sales">
              <SalesPage />
            </RequireAccess>
          }
        />
        <Route
          path="sales/:enquiryId"
          element={
            <RequireAccess page="sales">
              <EnquiryPage />
            </RequireAccess>
          }
        />
        <Route
          path="sales/:enquiryId/proposals/:proposalId"
          element={
            <RequireAccess page="sales">
              <ProposalBuilderPage />
            </RequireAccess>
          }
        />
        <Route
          path="customers"
          element={
            <RequireAccess page="customers">
              <CustomersPage />
            </RequireAccess>
          }
        />
        <Route
          path="customers/:customerId/:tab?"
          element={
            <RequireAccess page="customers">
              <CustomerPage />
            </RequireAccess>
          }
        />

        <Route
          path="payments/:view?"
          element={
            <RequireAccess page="payments">
              <NotConnectedYet section="Payments" why="Payments, refunds and collections are kept in the booking service and will list here once they’re connected. Each booking shows what’s paid and what’s still due.">
                <PaymentsPage />
              </NotConnectedYet>
            </RequireAccess>
          }
        />

        <Route
          path="documents/templates/:templateId"
          element={
            <RequireAccess page="documents">
              <DocumentTemplatePage />
            </RequireAccess>
          }
        />
        <Route
          path="documents/signed/:bookingId/:docKey"
          element={
            <RequireAccess page="documents">
              <SignedCopyPage />
            </RequireAccess>
          }
        />
        <Route
          path="documents/:view?"
          element={
            <RequireAccess page="documents">
              <DocumentsPage />
            </RequireAccess>
          }
        />

        <Route
          path="integrations/:view?"
          element={
            <RequireAccess page="integrations">
              <IntegrationsPage />
            </RequireAccess>
          }
        />

        <Route
          path="reports/:view?"
          element={
            <RequireAccess page="reports">
              <ReportsPage />
            </RequireAccess>
          }
        />

        <Route
          path="settings/:view?"
          element={
            <RequireAccess page="settings">
              <SettingsPage />
            </RequireAccess>
          }
        />

        <Route
          path="onboarding"
          element={
            <RequireAccess page="onboarding">
              <OnboardingPage />
            </RequireAccess>
          }
        />

        {/* Every nav destination resolves, so navigation can be walked end to
            end before the sections behind it exist. */}
        {NAV_ITEMS.filter((item) => !BUILT.has(item.id)).map((item) => (
          <Route
            key={item.id}
            path={item.path.slice(1)}
            element={
              <RequireAccess page={item.id}>
                <SectionPlaceholder />
              </RequireAccess>
            }
          />
        ))}

        <Route path="*" element={<SectionPlaceholder />} />
      </Route>
    </Routes>
  )
}
