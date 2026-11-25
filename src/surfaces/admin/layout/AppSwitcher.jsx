import { Link } from 'react-router-dom'
import { Modal } from '../../../ui/Modal'
import { Icon } from '../../../ui/Icon'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { cx } from '../../../lib/cx'

/**
 * The platform's apps, as one operator sees them — the console, the guest's
 * booking widget and My Trips, and the crew app. The sample data is shared, so
 * a booking made in the widget shows up in the console and in My Trips.
 *
 * Apps the platform will have but this build doesn't yet are listed, and say
 * so, rather than lead nowhere.
 */
const APPS = [
  { to: '/', title: 'Operator console', sub: 'Catalog, calendar, bookings, and finance' },
  { to: null, title: 'Customer booking site', sub: 'Browse yachts and book on the company’s own site' },
  { to: '/book', title: 'Booking widget', sub: 'Compact, step-by-step booking flow' },
  { to: '/my-trips', title: 'My Trips portal', sub: 'Payments, documents, and trip changes' },
  { to: '/crew-app', title: 'Crew app', sub: 'Assignment offers, manifests, and trip actions' },
  { to: null, title: 'Platform console', sub: 'Tenant and plan management' },
  { to: null, title: 'Developer portal', sub: 'API and webhook documentation' },
]

/**
 * @param {{ open: boolean, onClose: () => void }} props
 */
export function AppSwitcher({ open, onClose }) {
  const { workspace } = useWorkspace()
  const row = 'flex w-full items-center gap-3.5 rounded-[18px] border border-line p-[17px] text-left'
  const mark = (/** @type {boolean} */ live) => (
    <span aria-hidden="true" className={cx('grid size-[38px] shrink-0 place-items-center rounded-full', live ? 'bg-[#e5edfb] text-accent' : 'bg-[#eef1f5] text-faint')}>
      <Icon name="grid" size={20} />
    </span>
  )

  return (
    <Modal open={open} onClose={onClose} title={`Explore ${workspace.company}`} size="wide">
      <p className="mb-5 text-[15px] text-muted">Connected interfaces, using shared sample records.</p>
      <ul className="grid gap-[9px]">
        {APPS.map((app) => (
          <li key={app.title}>
            {app.to ? (
              <Link to={app.to} onClick={onClose} className={cx(row, 'transition-colors hover:bg-[#eff5ff]')}>
                {mark(true)}
                <span>
                  <strong className="block text-[15px] font-semibold text-ink">{app.title}</strong>
                  <small className="mt-[5px] block text-[13px] text-muted">{app.sub}</small>
                </span>
              </Link>
            ) : (
              <div aria-disabled="true" className={cx(row, 'cursor-default bg-[#f8fafc]')}>
                {mark(false)}
                <span className="min-w-0 flex-1">
                  <strong className="block text-[15px] font-semibold text-ink-soft">{app.title}</strong>
                  <small className="mt-[5px] block text-[13px] text-muted">{app.sub}</small>
                </span>
                <span className="shrink-0 rounded-full bg-status-neutral-bg px-2.5 py-1 text-[11px] font-medium text-status-neutral-fg">Not in this build yet</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  )
}
