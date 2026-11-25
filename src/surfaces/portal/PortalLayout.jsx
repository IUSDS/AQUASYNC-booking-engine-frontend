import { Suspense } from 'react'
import { Navigate, NavLink, Outlet } from 'react-router-dom'
import { PageSkeleton } from '../../ui/Skeleton'
import { cx } from '../../lib/cx'
import { textOn } from '../../domain/settings'
import { brandStyle, usePortal } from './usePortal'

const TABS = [
  { to: '/my-trips', label: 'Trips', end: true },
  { to: '/my-trips/quotes', label: 'Quotes' },
  { to: '/my-trips/documents', label: 'Documents' },
  { to: '/my-trips/profile', label: 'Profile' },
]

/**
 * The company's mark: their logo, or their initials on their colour.
 *
 * @param {{ branding: import('../../api/store').WorkspaceState['workspace']['branding'], company: string }} props
 */
export function BrandMark({ branding: b, company }) {
  return (
    <span className="flex items-center gap-3">
      {b.logoImage ? (
        <img src={b.logoImage} alt="" className="h-9 w-auto max-w-[120px] object-contain" />
      ) : (
        <span aria-hidden="true" className="grid size-9 place-items-center text-sm font-bold" style={{ background: b.primary, color: textOn(b.primary), borderRadius: Math.min(b.radius, 14) }}>
          {b.logoText}
        </span>
      )}
      <span className="text-[15px] font-semibold tracking-[-0.2px]">{company}</span>
    </span>
  )
}

/**
 * My Trips (PRD §10): the customer's side of the booking, in the operator's
 * brand — no console chrome, nothing staff-only. Signed out goes to sign-in.
 */
export function PortalLayout() {
  const { state, customer } = usePortal()
  if (!customer) return <Navigate to="/my-trips/sign-in" replace />
  const { workspace } = state
  const office = workspace.letterhead

  return (
    <div className="min-h-svh bg-[#f4f7fb] text-ink" style={brandStyle(workspace.branding)}>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4 max-[600px]:px-4">
          <BrandMark branding={workspace.branding} company={workspace.company} />
          <span className="text-[13px] text-muted max-[600px]:hidden">My Trips</span>
          <nav aria-label="My Trips" className="ml-auto flex gap-1 overflow-x-auto max-[600px]:order-last max-[600px]:-mx-4 max-[600px]:ml-0 max-[600px]:w-[calc(100%+32px)] max-[600px]:px-4">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) => cx('rounded-btn px-3.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors', isActive ? 'bg-accent-wash text-accent' : 'text-ink-soft hover:bg-[#eef2f7]')}
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] px-6 pt-8 pb-16 max-[600px]:px-4 max-[600px]:pt-6">
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-[1040px] flex-wrap justify-between gap-3 px-6 py-6 text-xs text-muted max-[600px]:px-4">
          <span>
            {office.legalName} · {office.address}
          </span>
          <span>
            <a href={`tel:${office.phone.replace(/\s/g, '')}`} className="hover:text-ink">
              {office.phone}
            </a>{' '}
            ·{' '}
            <a href={`mailto:${office.email}`} className="hover:text-ink">
              {office.email}
            </a>
          </span>
        </div>
      </footer>
    </div>
  )
}
