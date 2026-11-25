import { Suspense, useEffect, useRef } from 'react'
import { Navigate, NavLink, Outlet } from 'react-router-dom'
import { Icon } from '../../ui/Icon'
import { Avatar } from '../../ui/Avatar'
import { PageSkeleton } from '../../ui/Skeleton'
import { useToast } from '../../hooks/useToast'
import { syncQueue } from '../../api/crewApp'
import { myWork } from '../../domain/crewApp'
import { cx } from '../../lib/cx'
import { useCrew } from './useCrew'

const TABS = [
  { to: '/crew-app', label: 'Today', icon: 'ship', end: true },
  { to: '/crew-app/offers', label: 'Offers', icon: 'bell' },
  { to: '/crew-app/schedule', label: 'Schedule', icon: 'calendar' },
  { to: '/crew-app/profile', label: 'Profile', icon: 'person' },
]

/**
 * The crew app (PRD §12): a phone-first shell of its own — no console chrome
 * — with the signal state always in sight, and a tab bar a thumb can reach.
 * Offline-first: everything already loaded stays readable without signal,
 * actions queue, and the queue syncs by itself the moment signal returns.
 */
export function CrewLayout() {
  const { state, person, online, queue } = useCrew()
  const toast = useToast()
  const wasOnline = useRef(online)

  // Back in signal with something waiting: send it.
  useEffect(() => {
    if (online && !wasOnline.current && queue.length) {
      const r = syncQueue()
      toast(r.conflicts ? `${r.synced} sent · ${r.conflicts} couldn’t be — see the note on Today` : `${r.synced} action${r.synced === 1 ? '' : 's'} sent`)
    }
    wasOnline.current = online
  }, [online, queue.length, toast])

  useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'manifest'
    link.href = '/crew.webmanifest'
    document.head.appendChild(link)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/crew-sw.js', { scope: '/crew-app' }).catch(() => {})
    // Fetch every crew screen now, while there's signal, so each one opens
    // later without it — the service worker keeps what's fetched.
    import('./CrewPages')
    import('./CrewAccount')
    return () => link.remove()
  }, [])

  if (!person) return <Navigate to="/crew-app/login" replace />
  const offers = myWork(state, person.id).offers.length

  return (
    <div className="crew-shell min-h-svh bg-shell pb-[84px] text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[560px] items-center gap-3 px-4 py-3">
          <span className="font-display text-[19px] font-medium tracking-[-0.5px]">
            Aqua<span className="text-wordmark">Sync</span> <span className="text-muted">Crew</span>
          </span>
          <span className={cx('ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold', online ? 'bg-status-default-bg text-status-default-fg' : 'bg-status-warning-bg text-status-warning-fg')} role="status">
            <span className={cx('size-1.5 rounded-full', online ? 'bg-status-default-fg' : 'bg-status-warning-fg')} aria-hidden="true" />
            {online ? 'Online' : 'No signal'}
          </span>
          <NavLink to="/crew-app/profile" aria-label="Your profile">
            {person.photo ? <img src={person.photo} alt="" className="size-9 rounded-full object-cover" /> : <Avatar name={person.name} />}
          </NavLink>
        </div>
        {(!online || queue.length > 0) && (
          <div className={cx('px-4 py-2 text-center text-[12.5px] font-medium', online ? 'bg-accent-wash text-tab-selected-fg' : 'bg-status-warning-bg text-status-warning-fg')}>
            {online
              ? `${queue.length} action${queue.length === 1 ? '' : 's'} waiting to sync`
              : `Offline — your trips and manifests are still here.${queue.length ? ` ${queue.length} action${queue.length === 1 ? '' : 's'} will sync when you’re back in signal.` : ' Anything you do waits to sync.'}`}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-[560px] px-4 pt-4">
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>

      <nav aria-label="Crew app" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-[560px] grid-cols-4">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) => cx('relative flex min-h-[64px] flex-col items-center justify-center gap-1 text-[11px] font-semibold', isActive ? 'text-accent' : 'text-muted')}
            >
              <Icon name={/** @type {any} */ (t.icon)} size={20} />
              {t.label}
              {t.label === 'Offers' && offers > 0 && <span className="absolute top-2 right-[calc(50%-20px)] grid min-w-[18px] place-items-center rounded-full bg-status-critical-fg px-1 text-[10px] text-white">{offers}</span>}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
