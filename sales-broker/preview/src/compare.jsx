import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../../src/ui/Icon'
import { cx } from '../../../src/lib/cx'
import { claimOf, chipText, featureOf, KINDS, PRODUCTS } from './lib/compare'
import { usePreview } from './lib/context'

const TONE = {
  lead: 'bg-accent text-white hover:bg-accent-strong',
  built: 'bg-[#e4ecf8] text-ink-soft hover:bg-[#d6e2f3]',
  same: 'bg-[#eceff3] text-ink-soft hover:bg-[#e0e5eb]',
  behind: 'bg-[#f8ecd2] text-[#6f4a10] hover:bg-[#f3e2bd]',
}
const DOT = { lead: 'bg-white', built: 'bg-accent', same: 'bg-[#8896a8]', behind: 'bg-[#b27a1e]' }

/** The finding in a few words, beside the feature it's about. Opens the comparison. @param {{ id: string, dark?: boolean, className?: string }} props */
export function Compare({ id, dark, className }) {
  const { compare, open, setOpen } = usePreview()
  const { pathname } = useLocation()
  if (!compare) return null
  const f = featureOf(id)
  const on = open.id === id && open.on === pathname
  return (
    <button
      type="button"
      data-compare={id}
      aria-expanded={on}
      aria-label={`${chipText(f)}. How “${f.name}” compares`}
      onClick={() => setOpen(on ? { id: '', on: '' } : { id, on: pathname })}
      className={cx(
        'relative ml-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 align-middle font-sans text-xs leading-4 font-medium tracking-normal whitespace-nowrap transition-colors after:absolute after:-inset-y-2.5 after:inset-x-0',
        dark ? 'bg-white/15 text-white hover:bg-white/25' : TONE[f.kind],
        on && (dark ? 'ring-2 ring-white' : 'ring-2 ring-deep'),
        className,
      )}
    >
      <span aria-hidden="true" className={cx('size-1.5 rounded-full', dark ? 'bg-white' : DOT[f.kind])} />
      {chipText(f)}
    </button>
  )
}

/** Where one feature comes from and how it differs. Sits beside the page, so the feature stays in view. */
export function ComparePanel() {
  const { compare, open, setOpen } = usePreview()
  const { pathname } = useLocation()
  const f = compare && open.on === pathname ? featureOf(open.id) : undefined
  const title = useRef(/** @type {HTMLHeadingElement | null} */ (null))
  const id = f?.id

  // Keep the feature in sight: bring it on screen, and take the other side if the panel would cover it.
  useEffect(() => {
    const panel = title.current?.closest('aside')
    if (!id || !panel) return undefined
    title.current?.focus({ preventScroll: true })
    const frame = requestAnimationFrame(() => {
      const chip = document.querySelector(`[data-compare="${id}"]`)
      if (!chip) return
      const phone = window.innerWidth <= 600
      if (phone) document.body.style.paddingBottom = '78svh' // room to scroll above the sheet
      const { top, bottom, right } = chip.getBoundingClientRect()
      if (top < 60 || bottom > window.innerHeight * (phone ? 0.2 : 0.75)) window.scrollBy(0, top - (phone ? 60 : 220))
      panel.dataset.side = !phone && right > window.innerWidth - 440 ? 'left' : 'right'
    })
    return () => {
      cancelAnimationFrame(frame)
      document.body.style.paddingBottom = ''
    }
  }, [id])

  const close = () => {
    setOpen({ id: '', on: '' })
    const from = /** @type {HTMLElement | null} */ (document.querySelector(`main [data-compare="${id}"], [data-compare="${id}"]`))
    from?.focus({ preventScroll: true })
  }

  if (!f) return null
  const claims = PRODUCTS.map((p) => ({ p, ...claimOf(f, p) }))
  const said = claims.filter((c) => c.text).sort((a, b) => Number(b.state === 'yes') - Number(a.state === 'yes'))
  const names = (/** @type {string} */ state) => claims.filter((c) => c.state === state).map((c) => c.p.name).join(', ')

  return (
    <aside
      aria-label="How this compares"
      onKeyDown={(e) => e.key === 'Escape' && close()}
      className="fixed inset-y-3 right-3 z-40 data-[side=left]:right-auto data-[side=left]:left-3 flex w-[min(420px,calc(100vw-24px))] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_24px_70px_#17263847] max-[600px]:inset-x-0 max-[600px]:top-auto max-[600px]:bottom-0 max-[600px]:max-h-[78svh] max-[600px]:w-full max-[600px]:rounded-b-none"
    >
      <div className="flex items-start gap-3 border-b border-line-soft/60 px-6 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <h2 ref={title} tabIndex={-1} className="font-display text-[21px] leading-tight font-[550] tracking-[-0.5px] outline-none">{f.name}</h2>
          <p className="mt-1.5 text-[13px] leading-snug text-muted"><strong className="font-semibold text-ink">{chipText(f)}.</strong> {f.note ?? KINDS[f.kind].text}.</p>
        </div>
        <button type="button" onClick={close} aria-label="Close the comparison" className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-full hover:bg-[#eef2f8]"><Icon name="close" size={18} /></button>
      </div>
      <div className="thin-scroll flex-1 overflow-y-auto overscroll-contain px-6 py-5 text-[14px] leading-relaxed">
        <h3 className="font-semibold">Where it comes from</h3>
        <p className="mt-1 text-ink-soft">{f.idea}</p>
        <div className="mt-5 rounded-2xl bg-[#edf3fc] px-4 py-3.5">
          <h3 className="font-semibold">What ours does</h3>
          <p className="mt-1">{f.ours}</p>
        </div>
        <h3 className="mt-5 font-semibold">The catch</h3>
        <p className="mt-1 text-ink-soft">{f.limit}</p>

        <h3 className="mt-6 font-semibold">What others describe</h3>
        {said.length > 0 && (
          <ul className="mt-2 divide-y divide-line-soft/60 border-y border-line-soft/60">
            {said.map(({ p, state, text }) => (
              <li key={p.key} className="py-2.5">
                <span className="flex items-baseline justify-between gap-3"><Source p={p} /><span className="text-xs text-muted">{state === 'yes' ? 'Describes this' : 'Describes part'}</span></span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-soft">{text}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[13px] leading-snug text-muted">{names('no') && <>Not described: {names('no')}. </>}{names('unknown') && <>Not checked: {names('unknown')}.</>}</p>
      </div>
      <div className="border-t border-line-soft/60 px-6 py-3.5 text-xs leading-snug text-muted">
        <Link to="/compare" className="mb-1 inline-flex min-h-8 items-center text-[13px] font-medium text-accent-strong hover:underline">See every feature side by side</Link>
        <p>Planned for release {f.release}. From public pages read in December 2026. We haven’t used these products.</p>
      </div>
    </aside>
  )
}

/** A product’s name, linked to the page we read. */
export const Source = ({ p }) => (
  <a href={p.url} target="_blank" rel="noreferrer" className="font-medium underline decoration-ink/25 underline-offset-4 hover:decoration-ink">{p.name}<span className="sr-only"> (opens its website)</span></a>
)
