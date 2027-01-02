import { Link } from 'react-router-dom'
import { TONE_CLASS } from '../../../src/domain/status'
import { cx } from '../../../src/lib/cx'
import { usePreview } from './lib/context'
import { PHOTOS } from './lib/photos'

/** @type {Record<string, keyof typeof TONE_CLASS>} */
const TONES = {
  Live: 'success', 'Under contract': 'active', Preparing: 'warning', Sold: 'neutral', Withdrawn: 'neutral', Expired: 'critical',
  Inspection: 'active', 'Buyer’s decision': 'warning', Closing: 'success', Closed: 'neutral', 'Fell through': 'critical', 'Date passed': 'critical',
  'Awaiting an answer': 'warning', Countered: 'neutral', Accepted: 'success', Declined: 'critical', Backup: 'active',
  Booked: 'active', Attended: 'success', 'No-show': 'critical', Canceled: 'neutral', 'Needs an outcome': 'warning',
  Expected: 'active', Earned: 'success', Paid: 'neutral', Cancelled: 'neutral', 'Awaiting signature': 'warning', Signed: 'success',
  'Firm only': 'neutral', Public: 'success', 'Buyer’s side': 'warning', 'Both sides': 'active', Waiting: 'warning', Replied: 'success',
}

/** A state, always in words. @param {{ children: string, className?: string }} props */
export function Tag({ children, className }) {
  return <span className={cx('inline-flex items-center rounded-[20px] px-[11px] py-1.5 text-[11px] font-medium whitespace-nowrap', TONE_CLASS[TONES[children] ?? 'neutral'], className)}>{children}</span>
}

/** Which release a part belongs to. Shown only when "Release labels" is on. @param {{ n: 1 | 2 | 3 }} props */
export function Release({ n }) {
  const { labels } = usePreview()
  if (!labels) return null
  return <span className={cx('ml-2 inline-flex rounded-md border px-1.5 py-0.5 align-middle font-sans text-[11px] font-medium tracking-normal whitespace-nowrap', n === 1 ? 'border-accent/40 text-accent-strong' : 'border-[#c9a45a] text-status-warning-fg')}>Release {n}</span>
}

/** @param {{ name: string, alt: string, className?: string }} props */
export function Photo({ name, alt, className }) {
  if (!PHOTOS[name]) {
    return (
      <span className={cx('grid place-items-center bg-linear-to-br from-[#e3ecf8] to-[#cfdcee] text-center text-xs text-muted', className)}>
        <span className="px-2">No photo yet</span>
      </span>
    )
  }
  return <img src={PHOTOS[name]} alt={alt} className={cx('object-cover', className)} />
}

/** A link in running text. @param {{ to: string, children: import('react').ReactNode, className?: string }} props */
export function A({ to, children, className }) {
  return (
    <Link to={to} className={cx('font-medium text-accent-strong hover:underline', className)}>
      {children}
    </Link>
  )
}

/** Where a sale has got to. @param {{ stages: string[][], at: string, quiet?: boolean }} props */
export function Track({ stages, at, quiet }) {
  const i = stages.findIndex(([k]) => k === at)
  return (
    <ol className={cx('grid gap-1.5', quiet ? '' : 'max-[600px]:gap-1')} style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
      {stages.map(([k, name], n) => (
        <li key={k} aria-current={n === i ? 'step' : undefined} className="min-w-0">
          <span className={cx('block h-1.5 rounded-full', n < i ? 'bg-accent' : n === i ? 'bg-deep' : 'bg-[#d5deeb]')} />
          <span className={cx('mt-2 block text-xs leading-snug', n === i ? 'font-semibold text-ink' : 'text-muted', quiet && n !== i && 'max-[900px]:sr-only')}>{name}</span>
        </li>
      ))}
    </ol>
  )
}

/** Two to four choices in a pill. @param {{ label: string, value: string, onChange: (v: string) => void, options: string[][] }} props */
export function Switcher({ label, value, onChange, options }) {
  return (
    <div role="group" aria-label={label} className="glass flex w-fit rounded-pill p-1">
      {options.map(([k, name]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={cx('rounded-[25px] px-3.5 py-2 text-xs font-medium whitespace-nowrap', value === k ? 'bg-tab-selected text-tab-selected-fg' : 'text-tab-idle hover:bg-white/70')}>
          {name}
        </button>
      ))}
    </div>
  )
}

/** @param {{ on: boolean, onChange: () => void, label: string }} props */
export function Toggle({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', on ? 'bg-accent' : 'bg-[#c3cede]')}>
      <span className={cx('absolute top-0.5 size-5 rounded-full bg-white transition-[left]', on ? 'left-[22px]' : 'left-0.5')} />
    </button>
  )
}
