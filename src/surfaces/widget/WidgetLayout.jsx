import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { clockNow, getState, subscribe } from '../../api/store'
import { sweepHolds } from '../../api/holds'
import { brandStyle } from '../portal/usePortal'
import { wordmarkParts } from '../../lib/text'
import { cx } from '../../lib/cx'

/** How often an abandoned hold is looked for — the console shell's rhythm. */
const HOLD_SWEEP_MS = 15000

/**
 * The booking widget's frame (PRD §8): the operator's name and colours, a way
 * to My Trips, and the sweep that gives back a hold nobody finished — the
 * widget may be the only screen open.
 *
 * Embedded (`?embed=1`, what `embed.js` loads in its frame) it drops the page
 * chrome and tells the host page how tall it is, so the frame never scrolls
 * inside the operator's site.
 *
 * @param {{ embed: boolean, children: import('react').ReactNode }} props
 */
export function WidgetLayout({ embed, children }) {
  const state = useSyncExternalStore(subscribe, getState)
  const { workspace } = state
  const [lead, tail] = wordmarkParts(workspace.company)
  const root = useRef(/** @type {HTMLDivElement | null} */ (null))

  useEffect(() => {
    const sweep = () => sweepHolds(clockNow())
    sweep()
    const timer = setInterval(sweep, HOLD_SWEEP_MS)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!embed || window.parent === window || !root.current) return
    const post = () => window.parent.postMessage({ type: 'aquasync:widget-height', height: Math.ceil(root.current?.getBoundingClientRect().height ?? 0) }, '*')
    const observer = new ResizeObserver(post)
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [embed])

  if (embed) {
    return (
      <div ref={root} className="bg-transparent px-3 py-4 text-ink" style={brandStyle(workspace.branding)}>
        <main>{children}</main>
        <p className="mt-4 text-center text-[11px] text-muted">
          {workspace.company} · Powered by AquaSync
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-svh bg-page p-6 max-[900px]:p-3 max-[600px]:p-0" style={brandStyle(workspace.branding)}>
      <div ref={root} className="app-shell-surface mx-auto flex min-h-[calc(100svh-48px)] max-w-[1440px] flex-col overflow-hidden rounded-shell text-ink max-[900px]:min-h-[calc(100svh-24px)] max-[600px]:min-h-svh max-[600px]:rounded-none">
        <header className="flex flex-wrap items-center gap-4 px-[30px] pt-6 pb-4 max-[600px]:px-4 max-[600px]:pt-4">
          <span className="rounded-pill border border-[#8c9bb1] px-[19px] py-[9px] font-display text-[25px] font-medium tracking-[-1px] whitespace-nowrap max-[600px]:px-[15px] max-[600px]:py-2 max-[600px]:text-xl">
            {lead}
            {tail && <span className="text-wordmark">{tail}</span>}
          </span>
          <nav aria-label="Booking" className="glass ml-auto flex items-center gap-[3px] rounded-pill p-[5px]">
            <span aria-current="page" className="rounded-nav bg-deep px-[17px] py-3 text-sm font-medium text-white max-[600px]:px-3 max-[600px]:py-2.5 max-[600px]:text-xs">
              Book a trip
            </span>
            <Link to="/my-trips" className="rounded-nav px-[17px] py-3 text-sm font-medium text-ink-soft transition-colors hover:bg-[#e3ebfa] max-[600px]:px-3 max-[600px]:py-2.5 max-[600px]:text-xs">
              My Trips
            </Link>
          </nav>
        </header>

        <main className="flex-1 px-[30px] pt-4 pb-10 max-[600px]:px-4">{children}</main>

        <footer className={cx('flex flex-wrap items-center justify-between gap-3 border-t border-hairline/60 px-[33px] py-5 text-[11px] text-muted-soft', 'max-[600px]:px-4')}>
          <span>{workspace.company} · Powered by AquaSync</span>
          <span>Representative photography · sample workspace, no real payments</span>
          <span>
            {workspace.letterhead.phone} · {workspace.letterhead.email}
          </span>
        </footer>
      </div>
    </div>
  )
}
