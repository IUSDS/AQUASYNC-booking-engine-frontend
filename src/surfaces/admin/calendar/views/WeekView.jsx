import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Icon } from '../../../../ui/Icon'
import { StatusBadge } from '../../../../components/StatusBadge'
import { daySummary, hullDay } from '../../../../domain/calendar'
import { YACHT_STATUS } from '../../../../domain/status'
import { addDays, formatCalendarDate, formatDateRange, startOfWeek } from '../../../../domain/time'
import { DateNav } from '../../../../components/DateNav'
import { SlotChip } from '../components/SlotChip'
import { TimelineLegend } from '../components/TimelineLegend'
import { cx } from '../../../../lib/cx'

/**
 * The week (PRD §11.3 Screen 10): a row per yacht, a column per day — "what
 * is this hull doing this week?" at a glance, with every departure's state in
 * words. A day a hull can't sail is striped, with the reason on it. "Add" in
 * a day lists what can be done with it — a departure, a booking, a block —
 * and a blocked day's reason opens what can be done about the block.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yachts: import('../../../../domain/yachts').Yacht[],
 *   date: string,
 *   experienceId: string,
 *   canSchedule: boolean,
 *   canBlock: boolean,
 *   dayHref: (date: string) => string,
 *   onOpenSlot: (slotId: string) => void,
 *   onHere: (at: { yachtId: string, date: string }) => void,
 *   onDate: (date: string) => void,
 * }} props
 */
export function WeekView({ state, yachts, date, experienceId, canSchedule, canBlock, dayHref, onOpenSlot, onHere, onDate }) {
  const today = state.workspace.today
  const monday = startOfWeek(date)
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const rows = yachts.map((yacht) => ({ yacht, days: dates.map((d) => hullDay(state, yacht, d, { experienceId })) }))
  const totals = dates.map((_, i) => daySummary(rows.map((r) => r.days[i])))
  const week = daySummary(rows.flatMap((r) => r.days))
  const sunday = dates[6]

  return (
    <Panel>
      <PanelHead
        title={`${formatDateRange(monday, sunday)}, ${sunday.slice(0, 4)}`}
        sub={`${week.departures} trips · ${week.guests} guests · ${week.open} departures open to sell`}
        action={
          <DateNav
            unit="week"
            date={date}
            isCurrent={startOfWeek(today) === monday}
            onStep={(n) => onDate(addDays(date, n * 7))}
            onToday={() => onDate(today)}
            onDate={onDate}
          />
        }
        className="max-[920px]:flex-col max-[920px]:items-start"
      />

      <div role="region" aria-label={`Week of ${formatCalendarDate(monday, 'medium')}`} tabIndex={0} className="overflow-x-auto focus-visible:outline-offset-[-3px]">
        <table className="w-full min-w-[1120px] table-fixed border-collapse text-left">
          <colgroup>
            <col className="w-[172px]" />
            {dates.map((d) => (
              <col key={d} />
            ))}
          </colgroup>
          <thead>
            <tr className="bg-[#f6f8fb]/80">
              <th scope="col" className="sticky left-0 z-[2] bg-[#f6f8fb] px-5 py-3 text-[11px] font-[550] tracking-[0.8px] text-head uppercase">
                Yacht
              </th>
              {dates.map((d, i) => (
                <th key={d} scope="col" className="border-l border-line-soft/60 px-3 py-2.5 align-top font-normal">
                  <Link
                    to={dayHref(d)}
                    aria-current={d === today ? 'date' : undefined}
                    className={cx('group block rounded-xl px-2 py-1.5 transition-colors hover:bg-accent-wash', d === today && 'bg-accent-wash')}
                  >
                    <span className="block text-[11px] text-muted">{formatCalendarDate(d, 'dow')}{d === today ? ' · today' : ''}</span>
                    <span className="block text-sm font-semibold text-ink tabular-nums group-hover:text-accent">{formatCalendarDate(d, 'short')}</span>
                    <span className="block text-[11px] text-muted tabular-nums">
                      {totals[i].departures} {totals[i].departures === 1 ? 'trip' : 'trips'} · {totals[i].open} open
                    </span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ yacht, days }) => (
              <tr key={yacht.id} className="border-t border-line-soft/60">
                <th scope="row" className="sticky left-0 z-[2] border-r border-line-soft/60 bg-[#fbfcfe] px-5 py-3 text-left align-top font-normal">
                  <Link to={`/fleet/${yacht.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                    {yacht.name}
                  </Link>
                  <span className="mt-0.5 block truncate text-xs text-muted">{yacht.subtitle}</span>
                  {yacht.status !== 'active' && (
                    <StatusBadge status={YACHT_STATUS[/** @type {keyof typeof YACHT_STATUS} */ (yacht.status)]} className="mt-1.5 px-2 py-0.5 text-[10px]" />
                  )}
                </th>
                {days.map((day) => {
                  const blocked = Boolean(day.block || day.outOfService)
                  return (
                    <td
                      key={day.date}
                      className={cx('group relative border-l border-line-soft/60 px-2 py-2 align-top', blocked && 'blocked-hatch', day.date === today && !blocked && 'bg-accent-wash/30')}
                    >
                      {blocked &&
                        (day.block && canBlock ? (
                          <button
                            type="button"
                            onClick={() => onHere({ yachtId: yacht.id, date: day.date })}
                            aria-label={`${day.block.label} on ${yacht.name}, ${formatCalendarDate(day.date, 'weekday')} — change or lift it`}
                            className="mb-1.5 block w-full rounded-lg bg-white/85 px-2 py-1 text-left text-[10px] leading-snug font-medium text-status-warning-fg transition-colors hover:bg-white hover:underline"
                          >
                            {day.block.label}
                          </button>
                        ) : (
                          <p className="mb-1.5 rounded-lg bg-white/85 px-2 py-1 text-[10px] leading-snug font-medium text-status-warning-fg">
                            {day.block ? day.block.label : day.outOfService}
                          </p>
                        ))}
                      <div className="grid gap-1.5">
                        {day.items
                          .slice()
                          .sort((a, b) => a.start - b.start)
                          .map((item) => (
                            <SlotChip key={item.key} item={item} onOpenSlot={onOpenSlot} />
                          ))}
                      </div>
                      {(canSchedule || canBlock) && !blocked && (
                        <button
                          type="button"
                          onClick={() => onHere({ yachtId: yacht.id, date: day.date })}
                          aria-label={`Add a departure or block time on ${yacht.name}, ${formatCalendarDate(day.date, 'weekday')}`}
                          className={cx(
                            'mt-1.5 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-transparent py-1.5 text-[11px] font-medium text-accent transition-colors hover:border-accent/40 hover:bg-white/70 focus-visible:border-accent/40',
                            day.items.length ? 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100' : 'text-faint hover:text-accent',
                          )}
                        >
                          <Icon name="plus" size={12} />
                          Add
                        </button>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="px-6 py-10 text-center text-[13px] text-muted">No yachts match these filters.</p>}
      </div>

      <TimelineLegend />
    </Panel>
  )
}
