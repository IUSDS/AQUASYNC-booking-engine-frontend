import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../../ui/Icon'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useClock } from '../../../hooks/useClock'
import { formatMoney } from '../../../domain/money'
import { canAccess } from './navigation'

/**
 * The one alert that follows staff everywhere (PRD §17, SDD §6.10): money the
 * gateway captured for a booking that was never written. Shown to whoever can
 * resolve it, on every page but the queue itself, until someone does.
 */
export function OrphanBanner() {
  const state = useWorkspace()
  const now = useClock(30000)
  const { pathname } = useLocation()
  const open = state.orphanedPayments.filter((o) => o.status === 'open')
  if (!open.length || !canAccess(state.session.role, 'payments') || pathname.startsWith('/payments/orphaned')) return null
  const first = open[0]
  const minutes = Math.max(0, Math.round((Date.parse(now) - Date.parse(first.capturedAt)) / 60000))

  return (
    <div role="alert" className="mx-[30px] mb-1 flex flex-wrap items-center gap-3 rounded-[18px] bg-status-critical-fg px-5 py-3 text-[13px] text-white max-[1250px]:mx-6 max-[600px]:mx-4 print:hidden">
      <Icon name="warning" size={18} />
      <p className="min-w-0 flex-1">
        <strong className="font-semibold">Orphaned payment</strong> — {formatMoney(first.amount, { cents: true })} captured from {first.contact.name}{' '}
        {minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`} ago, with no booking.
        {open.length > 1 ? ` ${open.length - 1} more waiting.` : ''}
      </p>
      <Link to="/payments/orphaned" className="rounded-pill bg-white px-4 py-1.5 text-xs font-semibold text-status-critical-fg hover:bg-[#fde9e8]">
        Resolve now
      </Link>
    </div>
  )
}
