import { TONE_STYLE } from '../tones'
import { cx } from '../../../../lib/cx'

const KEYS = [
  { label: 'Private charter', swatch: TONE_STYLE.booked },
  { label: 'Needs attention', swatch: TONE_STYLE.attention },
  { label: 'Shared departure — bar shows seats sold', swatch: TONE_STYLE.shared },
  { label: 'Open to sell', swatch: TONE_STYLE.open },
  { label: 'Held in checkout', swatch: TONE_STYLE.held },
  { label: 'Closed or unavailable', swatch: TONE_STYLE.closed },
  { label: 'Setup · breakdown', swatch: 'buffer-hatch' },
  { label: 'Turnaround', swatch: 'turnaround-hatch border border-accent/15' },
  { label: 'Hull can’t sail', swatch: 'blocked-hatch border border-status-warning-fg/20' },
]

/**
 * What the calendar's colours and patterns mean, in words (PRD §7.6 — never
 * colour alone).
 *
 * @param {{ timeline?: boolean, className?: string }} props
 */
export function TimelineLegend({ timeline = false, className }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-soft/70 px-[25px] py-4 text-xs text-muted max-[600px]:px-4', className)}>
      {KEYS.filter((k) => timeline || !k.swatch.includes('hatch') || k.swatch.includes('blocked')).map((k) => (
        <span key={k.label} className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={cx('h-3 w-5 rounded', k.swatch)} />
          {k.label}
        </span>
      ))}
      {timeline && (
        <>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-3.5 border-l border-dashed border-[#e0a33a]" />
            Sunset
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-3.5 w-0.5 bg-accent" />
            Now
          </span>
        </>
      )}
    </div>
  )
}
