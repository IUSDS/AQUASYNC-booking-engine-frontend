import { Icon } from '../ui/Icon'
import { cx } from '../lib/cx'

/**
 * Back, forward, back to now — and a date field to jump anywhere, because a
 * wedding in May is thirty clicks away by arrows.
 *
 * Shared by the calendar and the day sheet; `large` gives the dock tablet
 * 44 px targets.
 *
 * @param {{
 *   unit: 'day' | 'week' | 'month',
 *   date: string,
 *   isCurrent: boolean,
 *   onStep: (direction: -1 | 1) => void,
 *   onToday: () => void,
 *   onDate: (date: string) => void,
 *   large?: boolean,
 * }} props
 */
export function DateNav({ unit, date, isCurrent, onStep, onToday, onDate, large = false }) {
  const step = cx('grid place-items-center rounded-full text-ink-soft transition-colors hover:bg-white', large ? 'size-11' : 'size-9')
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-0.5 rounded-pill border border-white/80 bg-[#eef2f8] p-1">
        <button type="button" onClick={() => onStep(-1)} aria-label={`Previous ${unit}`} className={step}>
          <Icon name="chevronLeft" size={large ? 19 : 17} />
        </button>
        <button
          type="button"
          onClick={onToday}
          disabled={isCurrent}
          className={cx(
            'rounded-full font-medium text-ink-soft transition-colors hover:bg-white disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent',
            large ? 'px-4 py-3 text-sm' : 'px-3.5 py-2 text-[13px]',
          )}
        >
          {unit === 'day' ? 'Today' : `This ${unit}`}
        </button>
        <button type="button" onClick={() => onStep(1)} aria-label={`Next ${unit}`} className={step}>
          <Icon name="chevronRight" size={large ? 19 : 17} />
        </button>
      </div>
      <input
        type="date"
        value={date}
        aria-label="Go to date"
        onChange={(e) => e.target.value && onDate(e.target.value)}
        className={cx(
          'rounded-xl border border-field-line bg-white/90 text-sm text-ink transition-colors hover:border-hairline focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none',
          large ? 'h-[52px] px-4' : 'px-3 py-2',
        )}
      />
    </div>
  )
}
