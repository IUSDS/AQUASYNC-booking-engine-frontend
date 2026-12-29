import { Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { ConsoleHeader } from './ConsoleHeader'
import { ConsoleFooter } from './ConsoleFooter'
import { SectionMenu } from './SectionMenu'
import { ProfileMenu } from './ProfileMenu'
import { AppSwitcher } from './AppSwitcher'
import { OrphanBanner } from './OrphanBanner'
import { ConnectionBanner } from './ConnectionBanner'
import { PageSkeleton } from '../../../ui/Skeleton'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { clockNow } from '../../../api/store'
import { sweepHolds } from '../../../api/holds'
import { dispatchWebhooks } from '../../../api/dispatch'
import { settleRefunds } from '../../../api/gateway'
import { issueCertificates } from '../../../api/certificates'
import { COMPANY_ID, CONNECTED, LIVE_MODULES, loadConnected, screenModules } from '../../../api/source'
import { listJoin } from '../../../lib/text'
import { QUICK_VIEW, QUICK_VIEW_TAB } from '../../../hooks/useBookingQuickView'
import { BookingQuickView } from '../bookings/BookingQuickView'

const AssistantPanel = lazy(() => import('../assistant/AssistantPanel').then((m) => ({ default: m.AssistantPanel })))

/** How often lapsed checkout holds are released — well inside a minute, so the calendar is never visibly behind. */
const HOLD_SWEEP_MS = 15000

/** How often waiting webhook deliveries are sent. */
const DISPATCH_MS = 4000

/**
 * The Admin Console shell.
 *
 * A tinted page behind a single rounded panel that holds the whole application.
 * The shell is the only place that knows about the outer padding, the max
 * width and the corner radius — screens render into `<Outlet />` and never
 * concern themselves with any of it.
 *
 * Sections load on demand; while one is fetched the page keeps its frame and
 * shows a skeleton of the content, so navigation never flashes blank.
 *
 * The shell also stands in for the server's workers: the hold-expiry sweep —
 * a checkout hold that runs out gives its seats back wherever the operator is
 * looking — and the webhook dispatcher.
 *
 * Connected to the API (api/source.js), it loads the modules that have moved
 * there as it opens — what the screen in front of the operator needs first,
 * then the rest — and the footer says which those are.
 */
export function ConsoleLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [appsOpen, setAppsOpen] = useState(false)
  // Once opened it stays mounted, so closing it doesn't lose the conversation.
  const [assistant, setAssistant] = useState(/** @type {'unused' | 'open' | 'closed'} */ ('unused'))
  const { session } = useWorkspace()
  const { pathname, search } = useLocation()
  const params = new URLSearchParams(search)
  const quickView = params.get(QUICK_VIEW)
  // It reads every record the office has, so it's for the roles that see them all.
  const hasAssistant = CONNECTED && (session.role === 'Owner admin' || session.role === 'Ops')

  useEffect(() => {
    const sweep = () => sweepHolds(clockNow())
    sweep()
    const timer = setInterval(sweep, HOLD_SWEEP_MS)
    return () => clearInterval(timer)
  }, [])

  // The gateway confirming refunds, and the webhook dispatcher: what the outbox wrote goes out within seconds.
  useEffect(() => {
    const send = () => {
      settleRefunds(clockNow())
      issueCertificates(clockNow())
      dispatchWebhooks(clockNow())
    }
    send()
    const timer = setInterval(send, DISPATCH_MS)
    return () => clearInterval(timer)
  }, [])

  // A booking opened over the page needs what the booking's own page needs, as soon as the screen does.
  const quickViewOpen = Boolean(quickView)
  useEffect(() => {
    if (CONNECTED) loadConnected([...screenModules(pathname), ...(quickViewOpen ? screenModules('/bookings/quick-view') : [])])
  }, [pathname, quickViewOpen])

  // Signed out: the console isn't there to see.
  if (session.signedIn === false) return <Navigate to="/login" replace />

  return (
    <div className="min-h-svh bg-page p-7 max-[1250px]:p-[18px] max-[600px]:bg-[#eaf0f8] max-[600px]:p-0 min-[1500px]:px-[50px] min-[1500px]:py-10 print:bg-white print:p-0">
      <div className="app-shell-surface mx-auto flex min-h-[calc(100svh-56px)] max-w-[1700px] flex-col overflow-clip rounded-shell shadow-[0_24px_60px_#35496722] max-[600px]:min-h-svh max-[600px]:rounded-none max-[600px]:shadow-none print:min-h-0 print:rounded-none print:shadow-none">
        <ConsoleHeader
          role={session.role}
          onOpenMenu={() => setMenuOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
          onSwitchApp={() => setAppsOpen(true)}
          onOpenAssistant={hasAssistant ? () => setAssistant(assistant === 'open' ? 'closed' : 'open') : undefined}
        />

        <ConnectionBanner />
        <OrphanBanner />

        <main className="flex-1 px-[30px] pt-6 pb-5 max-[1250px]:px-6 max-[1250px]:pt-5 max-[600px]:px-4 max-[600px]:pt-[19px] print:p-0">
          <Suspense fallback={<PageSkeleton />}>
            {/* A page can open the app switcher too — the dashboard's "Explore customer & crew apps". */}
            <Outlet context={{ openApps: () => setAppsOpen(true) }} />
          </Suspense>
        </main>

        <ConsoleFooter note={CONNECTED ? `Connected to the booking service as ${COMPANY_ID} · Live: ${listJoin(Object.values(LIVE_MODULES).map((m) => m.toLowerCase()))} · Payments, the day sheet, webhooks and API keys are read as you open them` : undefined} />
      </div>

      {/* A booking opened over whatever page is showing — see hooks/useBookingQuickView.js. */}
      {quickView && <BookingQuickView bookingId={quickView} tab={params.get(QUICK_VIEW_TAB) ?? ''} />}

      {hasAssistant && assistant !== 'unused' && (
        <Suspense fallback={null}>
          <AssistantPanel open={assistant === 'open'} onClose={() => setAssistant('closed')} />
        </Suspense>
      )}

      <SectionMenu open={menuOpen} onClose={() => setMenuOpen(false)} role={session.role} />
      <ProfileMenu open={profileOpen} onClose={() => setProfileOpen(false)} />
      <AppSwitcher open={appsOpen} onClose={() => setAppsOpen(false)} />
    </div>
  )
}
