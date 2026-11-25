import { Icon } from '../ui/Icon'
import { cx } from '../lib/cx'

/**
 * Seats on a departure (PRD §11.3 Screen 10 — "capacity indicator (confirmed /
 * held / total) or exclusivity marker").
 *
 * A shared departure fills up, so it draws a bar — booked, held, free — and
 * says the same in words. A private one sells the whole vessel to one party,
 * so there is nothing to fill: it says that instead. Same component on the
 * calendar, the open-slots list and the slot editor, so the three can never
 * disagree about what "held" looks like.
 *
 * @param {{
 *   mode: 'exclusive' | 'shared',
 *   confirmed: number,
 *   held: number,
 *   total: number,
 *   compact?: boolean,
 *   className?: string,
 * }} props
 */
export function CapacityIndicator({ mode, confirmed, held, total, compact = false, className }) {
  if (mode === 'exclusive') {
    return (
      <span className={cx('inline-flex items-center gap-1.5 text-xs text-muted', className)}>
        <Icon name="ship" size={13} />
        {compact ? `Private · up to ${total}` : `Private · whole vessel · up to ${total} guests`}
      </span>
    )
  }

  const free = Math.max(0, total - confirmed - held)
  const pct = (/** @type {number} */ n) => `${total ? Math.min(100, (n / total) * 100) : 0}%`
  const words = `${confirmed} booked${held ? `, ${held} held` : ''}, ${free} of ${total} free`

  return (
    <span className={cx('grid min-w-0 gap-1.5', compact ? 'w-full' : 'w-full max-w-[220px]', className)}>
      <span role="img" aria-label={words} className="flex h-1.5 overflow-hidden rounded-full bg-ring-track">
        <span className="bg-accent" style={{ width: pct(confirmed) }} />
        <span className="held-stripes" style={{ width: pct(held) }} />
      </span>
      <span aria-hidden="true" className="truncate text-xs text-muted tabular-nums">
        {compact ? (
          <>
            {confirmed + held}/{total} seats{held ? ` · ${held} held` : ''}
          </>
        ) : (
          <>
            <strong className="font-semibold text-ink">{confirmed}</strong> booked
            {held ? ` · ${held} held` : ''} · {free} of {total} free
          </>
        )}
      </span>
    </span>
  )
}
