import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { daySummary, hullDay } from '../../../../domain/calendar'
import { WEEKDAYS } from '../../../../domain/slots'
import { addDays, daysBetween, formatCalendarDate, startOfWeek } from '../../../../domain/time'
import { listJoin } from '../../../../lib/text'
import { DateNav } from '../../../../components/DateNav'
import { cx } from '../../../../lib/cx'

/**
 * The month (PRD §11.3 Screen 10): each day says how many trips sail, how
 * many departures are still open to sell, and which hulls can't sail — enough
 * to spot a thin weekend or a blocked week. A day opens its timeline.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yachts: import('../../../../domain/yachts').Yacht[],
 *   date: string,
 *   experienceId: string,
 *   dayHref: (date: string) => string,
 *   onDate: (date: string) => void,
 * }} props
 */
export function MonthView({ state, yachts, date, experienceId, dayHref, onDate }) {
  const today = state.workspace.today
  const month = date.slice(0, 7)
  const first = `${month}-01`
  const start = startOfWeek(first)
  // Whole weeks from the Monday on or before the 1st to the Sunday on or after the last day.
  const last = addDays(`${nextMonth(month)}-01`, -1)
  const weeks = Math.ceil((daysBetween(start, last) + 1) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(start, i)
    const summary = d.slice(0, 7) === month ? daySummary(yachts.map((y) => hullDay(state, y, d, { experienceId }))) : null
    return { date: d, summary }
  })
  const inMonth = cells.filter((c) => c.summary)
  const totals = {
    trips: inMonth.reduce((n, c) => n + (c.summary?.departures ?? 0), 0),
    guests: inMonth.reduce((n, c) => n + (c.summary?.guests ?? 0), 0),
    open: inMonth.filter((c) => c.date >= today).reduce((n, c) => n + (c.summary?.open ?? 0), 0),
  }

  return (
    <Panel>
      <PanelHead
        title={formatCalendarDate(first, 'month')}
        sub={`${totals.trips} trips · ${totals.guests} guests · ${totals.open} departures still open to sell`}
        action={
          <DateNav
            unit="month"
            date={date}
            isCurrent={today.slice(0, 7) === month}
            onStep={(n) => onDate(`${n > 0 ? nextMonth(month) : previousMonth(month)}-01`)}
            onToday={() => onDate(today)}
            onDate={onDate}
          />
        }
        className="max-[920px]:flex-col max-[920px]:items-start"
      />

      <div className="overflow-x-auto p-4 max-[600px]:p-2">
        <div className="grid min-w-[760px] grid-cols-7 gap-1.5">
          {WEEKDAYS.map((d) => (
            <span key={d.value} className="px-2 pb-1 text-[11px] font-[550] tracking-[0.8px] text-head uppercase">
              {d.short}
            </span>
          ))}
          {cells.map(({ date: d, summary }) => {
            if (!summary) return <span key={d} aria-hidden="true" className="min-h-[112px] rounded-2xl bg-white/25" />
            const blocked = summary.blocked
            const past = d < today
            const label = [
              formatCalendarDate(d, 'long'),
              `${summary.departures} trips, ${summary.guests} guests`,
              `${summary.open} open to sell`,
              blocked.length ? `${listJoin(blocked.map((b) => b.yacht.name))} can’t sail` : null,
            ]
              .filter(Boolean)
              .join('. ')
            return (
              <Link
                key={d}
                to={dayHref(d)}
                aria-label={label}
                aria-current={d === today ? 'date' : undefined}
                className={cx(
                  'flex min-h-[112px] flex-col gap-1 rounded-2xl border px-2.5 py-2 text-[11px] leading-snug transition-colors hover:border-accent/40 hover:bg-white',
                  d === today ? 'border-accent bg-white ring-2 ring-accent/15' : 'border-white/70 bg-white/70',
                  past && 'opacity-70',
                )}
              >
                <span className={cx('text-sm font-semibold tabular-nums', d === today ? 'text-accent' : 'text-ink')}>{Number(d.slice(8))}</span>
                {summary.departures > 0 && (
                  <span className="text-ink-soft">
                    {summary.departures} trip{summary.departures === 1 ? '' : 's'} · {summary.guests} guests
                  </span>
                )}
                {summary.open > 0 && !past && <span className="font-medium text-accent">{summary.open} open</span>}
                {summary.attention > 0 && !past && <span className="text-status-warning-fg">{summary.attention} need attention</span>}
                {blocked.length > 0 && (
                  <span className="mt-auto truncate rounded-md bg-status-warning-bg px-1.5 py-0.5 text-status-warning-fg">
                    {blocked.length === yachts.length && yachts.length > 1 ? 'No sailing' : `${listJoin(blocked.map((b) => b.yacht.name))} blocked`}
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      </div>
    </Panel>
  )
}

/** "2026-10" after "2026-09". @param {string} month YYYY-MM */
function nextMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** "2026-08" before "2026-09". @param {string} month YYYY-MM */
function previousMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

