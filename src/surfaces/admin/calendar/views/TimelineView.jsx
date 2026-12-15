import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Icon } from '../../../../ui/Icon'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useClock } from '../../../../hooks/useClock'
import { daySummary, hullDay } from '../../../../domain/calendar'
import { YACHT_STATUS } from '../../../../domain/status'
import { addDays, formatCalendarDate, localDate, minuteOfDay, startOfWeek, zoneLabel, zonedInstant } from '../../../../domain/time'
import { listJoin } from '../../../../lib/text'
import { DateNav } from '../../../../components/DateNav'
import { LaneBlock } from '../components/LaneBlock'
import { TimelineLegend } from '../components/TimelineLegend'
import { hourLabel, minuteLabel } from '../links'
import { cx } from '../../../../lib/cx'

/** Height of one row of blocks in a lane, and the lane's padding above and below. */
const ROW = 58
const PAD = 8
/** The yacht column. */
const LABEL = 212

/**
 * The per-yacht timeline (PRD §11.3 Screen 11, and the Day view of Screen 10):
 * one lane per hull, the day's hours across, "the screen that prevents
 * double-bookings".
 *
 * Private charters carry their setup, breakdown and turnaround either side;
 * shared departures fill as seats sell; departures still for sale sit dashed
 * between them; a hull that can't sail is striped across its whole lane.
 * Clicking an empty stretch of a lane lists what can be done there — add a
 * departure, book it, block the hull — and clicking a blocked lane, or its
 * label, what blocks it and how to change or lift that.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yachts: import('../../../../domain/yachts').Yacht[],
 *   date: string,
 *   experienceId: string,
 *   canSchedule: boolean,
 *   canBlock: boolean,
 *   onOpenSlot: (slotId: string) => void,
 *   onHere: (at: { yachtId: string, date: string, time?: string }) => void,
 *   onDate: (date: string) => void,
 * }} props
 */
export function TimelineView({ state, yachts, date, experienceId, canSchedule, canBlock, onOpenSlot, onHere, onDate }) {
  const today = state.workspace.today
  const zone = state.workspace.timezone
  const now = useClock(60000)
  const days = yachts.map((y) => hullDay(state, y, date, { experienceId }))
  const summary = daySummary(days)

  // Six in the morning to ten at night, stretched for anything outside it.
  let from = 6 * 60
  let to = 22 * 60
  for (const d of days) {
    for (const i of d.items) {
      from = Math.min(from, Math.floor(i.from / 60) * 60)
      to = Math.max(to, Math.ceil(i.to / 60) * 60)
    }
  }
  const range = { from: Math.max(0, from), to: Math.min(24 * 60, to) }
  const hours = Array.from({ length: (range.to - range.from) / 60 + 1 }, (_, i) => range.from / 60 + i)
  const nowMinute = localDate(now, zone) === date ? minuteOfDay(now, zone) : null

  const monday = startOfWeek(date)
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i)
    return { date: d, summary: daySummary(yachts.map((y) => hullDay(state, y, d, { experienceId }))) }
  })

  const zones = new Set(yachts.map((y) => y.timezone))
  const laneZone = [...zones][0] ?? zone
  const sub = [
    `${summary.departures} ${summary.departures === 1 ? 'trip' : 'trips'} · ${summary.guests} guests`,
    `${summary.open} open to sell`,
    summary.blocked.length ? `${listJoin(summary.blocked.map((d) => d.yacht.name))} can’t sail` : null,
    zones.size > 1 ? 'each marina’s local time' : `times in ${zoneLabel(zonedInstant(date, '12:00', laneZone), laneZone)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Panel>
      <PanelHead
        title={formatCalendarDate(date, 'long')}
        sub={sub}
        action={
          <DateNav unit="day" date={date} isCurrent={date === today} onStep={(n) => onDate(addDays(date, n))} onToday={() => onDate(today)} onDate={onDate} />
        }
        className="max-[920px]:flex-col max-[920px]:items-start"
      />

      <nav aria-label="Days this week" className="flex gap-1.5 overflow-x-auto border-b border-line-soft/60 px-[25px] py-3 [scrollbar-width:none] max-[600px]:px-4">
        {week.map((d) => (
          <button
            key={d.date}
            type="button"
            onClick={() => onDate(d.date)}
            aria-current={d.date === date ? 'date' : undefined}
            className={cx(
              'grid min-w-[92px] shrink-0 gap-0.5 rounded-[14px] px-3 py-2 text-left transition-colors',
              d.date === date ? 'bg-accent text-white' : 'text-ink-soft hover:bg-accent-wash',
            )}
          >
            <span className={cx('text-[11px]', d.date === date ? 'text-white/80' : 'text-muted')}>
              {formatCalendarDate(d.date, 'dow')}
              {d.date === today ? ' · today' : ''}
            </span>
            <strong className="text-sm font-semibold tabular-nums">{formatCalendarDate(d.date, 'short')}</strong>
            <span className={cx('text-[11px] tabular-nums', d.date === date ? 'text-white/80' : 'text-muted')}>
              {d.summary.departures} {d.summary.departures === 1 ? 'trip' : 'trips'} · {d.summary.open} open
            </span>
          </button>
        ))}
      </nav>

      <div role="region" aria-label={`Yacht timeline, ${formatCalendarDate(date, 'long')}`} tabIndex={0} className="overflow-x-auto focus-visible:outline-offset-[-3px]">
        <div className="min-w-[1040px]">
          <div className="grid border-b border-line-soft/70 bg-[#f6f8fb]/80" style={{ gridTemplateColumns: `${LABEL}px 1fr` }}>
            <div className="sticky left-0 z-[6] bg-[#f6f8fb] px-5 py-3 text-[11px] font-[550] tracking-[0.8px] text-head uppercase">Yacht</div>
            <div className="relative h-12" aria-hidden="true">
              {hours.map((h) =>
                (h - hours[0]) % 2 === 0 && h * 60 < range.to ? (
                  <span
                    key={h}
                    className="absolute top-2 pl-1.5 text-[11px] whitespace-nowrap text-muted"
                    style={{ left: `${((h * 60 - range.from) / (range.to - range.from)) * 100}%` }}
                  >
                    {hourLabel(h)}
                  </span>
                ) : null,
              )}
              {nowMinute !== null && nowMinute >= range.from && nowMinute <= range.to && (
                <span
                  className="absolute bottom-1 -translate-x-1/2 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white"
                  style={{ left: `${((nowMinute - range.from) / (range.to - range.from)) * 100}%` }}
                >
                  {minuteLabel(nowMinute)}
                </span>
              )}
            </div>
          </div>

          {days.map((day) => (
            <Lane
              key={day.yacht.id}
              day={day}
              range={range}
              hours={hours}
              nowMinute={nowMinute}
              canSchedule={canSchedule}
              canBlock={canBlock}
              onOpenSlot={onOpenSlot}
              onHere={onHere}
            />
          ))}
          {!days.length && <p className="px-6 py-10 text-center text-[13px] text-muted">No yachts match these filters.</p>}
        </div>
      </div>

      <TimelineLegend timeline />
    </Panel>
  )
}

/**
 * @param {{
 *   day: import('../../../../domain/calendar').HullDay,
 *   range: { from: number, to: number },
 *   hours: number[],
 *   nowMinute: number | null,
 *   canSchedule: boolean,
 *   canBlock: boolean,
 *   onOpenSlot: (slotId: string) => void,
 *   onHere: (at: { yachtId: string, date: string, time?: string }) => void,
 * }} props
 */
function Lane({ day, range, hours, nowMinute, canSchedule, canBlock, onOpenSlot, onHere }) {
  const span = range.to - range.from
  const at = (/** @type {number} */ minute) => `${((minute - range.from) / span) * 100}%`
  const blocked = Boolean(day.block || day.outOfService)
  // An open stretch can be sold or blocked; a blocked one says why, and can be changed or lifted.
  const actionable = blocked ? Boolean(day.block) && canBlock : canSchedule || canBlock
  const { yacht } = day

  /** @param {import('react').MouseEvent<HTMLDivElement>} event */
  const pickHere = (event) => {
    if (!actionable || event.target !== event.currentTarget) return
    const box = event.currentTarget.getBoundingClientRect()
    const minute = Math.floor((range.from + ((event.clientX - box.left) / box.width) * span) / 15) * 15
    const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
    onHere({ yachtId: yacht.id, date: day.date, time: blocked ? undefined : time })
  }

  return (
    <div className="grid border-b border-line-soft/60 last:border-b-0" style={{ gridTemplateColumns: `${LABEL}px 1fr` }}>
      <div className="sticky left-0 z-[6] flex flex-col justify-center gap-1 border-r border-line-soft/60 bg-[#fbfcfe] px-5 py-3">
        <Link to={`/fleet/${yacht.id}`} className="w-fit font-medium text-ink hover:text-accent hover:underline">
          {yacht.name}
        </Link>
        <span className="truncate text-xs text-muted">{yacht.subtitle}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          Up to {yacht.capacity} guests
          {yacht.status !== 'active' && <StatusBadge status={YACHT_STATUS[/** @type {keyof typeof YACHT_STATUS} */ (yacht.status)]} className="px-2 py-0.5 text-[10px]" />}
        </span>
      </div>

      {/* A mouse shortcut: "Add departure", "Block dates" and a blocked lane's label are the keyboard paths. */}
      <div
        className={cx('relative', actionable && (blocked ? 'cursor-pointer' : 'cursor-copy'))}
        style={{ minHeight: day.rows * ROW + PAD * 2 }}
        onClick={pickHere}
        title={
          actionable
            ? blocked
              ? `Click to change or lift what blocks ${yacht.name}`
              : `Click an empty stretch to add a departure or block time on ${yacht.name}`
            : undefined
        }
      >
        {hours.map((h) => (
          <span key={h} aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-line-soft/60" style={{ left: at(h * 60) }} />
        ))}
        {nowMinute !== null && nowMinute > range.from && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 bg-[#eef2f7]/70" style={{ width: at(Math.min(nowMinute, range.to)) }} />
        )}
        {day.sunset && day.sunset.minute > range.from && day.sunset.minute < range.to && (
          <span
            aria-hidden="true"
            title={`Sunset ${day.sunset.label}`}
            className="pointer-events-none absolute inset-y-0 border-l border-dashed border-[#e0a33a]/80"
            style={{ left: at(day.sunset.minute) }}
          />
        )}
        {blocked && (
          <div className="blocked-hatch pointer-events-none absolute inset-0">
            {actionable ? (
              <button
                type="button"
                onClick={() => onHere({ yachtId: yacht.id, date: day.date })}
                aria-label={`${day.block ? `${day.block.label} · ${day.block.detail}` : day.outOfService} — change or lift it`}
                className="pointer-events-auto absolute top-2 right-3 z-[4] flex max-w-[60%] items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-status-warning-fg shadow-[0_2px_6px_#1a2b4412] transition-colors hover:bg-white hover:underline"
              >
                <Icon name="wrench" size={12} className="shrink-0" />
                <span className="truncate">{day.block ? `${day.block.label} · ${day.block.detail}` : day.outOfService}</span>
              </button>
            ) : (
              <span className="absolute top-2 right-3 max-w-[60%] truncate rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-status-warning-fg shadow-[0_2px_6px_#1a2b4412]">
                {day.block ? `${day.block.label} · ${day.block.detail}` : day.outOfService}
              </span>
            )}
          </div>
        )}

        {day.items.map((item) => (
          <LaneBlock key={item.key} item={item} range={range} top={PAD + item.row * ROW} height={ROW - 8} onOpenSlot={onOpenSlot} />
        ))}

        {!day.items.length && !blocked && (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-xs text-faint">
            Nothing scheduled{canSchedule ? ' — click to add a departure or block the day' : canBlock ? ' — click to block the day' : ''}
          </span>
        )}
        {nowMinute !== null && nowMinute >= range.from && nowMinute <= range.to && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-[5] w-0.5 -translate-x-1/2 bg-accent" style={{ left: at(nowMinute) }} />
        )}
      </div>
    </div>
  )
}
