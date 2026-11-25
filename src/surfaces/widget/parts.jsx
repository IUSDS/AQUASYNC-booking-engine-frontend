import { useClock } from '../../hooks/useClock'
import { Icon } from '../../ui/Icon'
import { addDays, formatCalendarDate } from '../../domain/time'
import { cx } from '../../lib/cx'
import { STEPS } from './checkout'

/**
 * Where the guest is in checkout. Steps behind them can be revisited; the
 * ones ahead can't be skipped to.
 *
 * @param {{ current: number, onGo: (step: number) => void }} props `current` is 1-based.
 */
export function Stepper({ current, onGo }) {
  return (
    <nav aria-label="Checkout steps" className="glass mb-5 inline-flex max-w-full gap-1 overflow-x-auto rounded-pill p-[5px] [scrollbar-width:none]">
      <ol className="flex gap-1">
        {STEPS.map((label, i) => {
          const n = i + 1
          const state = n === current ? 'current' : n < current ? 'done' : 'ahead'
          return (
            <li key={label}>
              <button
                type="button"
                disabled={state === 'ahead'}
                aria-current={state === 'current' ? 'step' : undefined}
                onClick={() => onGo(n)}
                className={cx(
                  'rounded-nav px-4 py-2.5 text-[13px] whitespace-nowrap transition-colors max-[600px]:px-3 max-[600px]:text-xs',
                  state === 'current' && 'bg-deep font-medium text-white',
                  state === 'done' && 'text-ink-soft hover:bg-[#e3ebfa]',
                  state === 'ahead' && 'cursor-default text-faint',
                )}
              >
                {n}. {label}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * One checkout step's card: its heading, the step, and Back / Continue.
 *
 * @param {{
 *   title: string,
 *   sub?: import('react').ReactNode,
 *   children: import('react').ReactNode,
 *   onBack?: () => void,
 *   next?: { label: string, onClick: () => void, disabled?: boolean, busy?: boolean },
 *   error?: string | null,
 *   aside?: import('react').ReactNode,
 * }} props
 */
export function StepPanel({ title, sub, children, onBack, next, error, aside }) {
  return (
    <section aria-labelledby="step-title" className="min-w-0 rounded-card bg-white/90 p-7 shadow-[0_18px_50px_#2846701a] max-[600px]:p-5">
      <h2 id="step-title" className="font-display text-[23px] font-[550] tracking-[-0.5px]">
        {title}
      </h2>
      {sub && <p className="mt-1.5 text-sm text-muted">{sub}</p>}
      <div className="mt-6">{children}</div>
      {error && (
        <p role="alert" className="mt-5 flex gap-2 rounded-2xl bg-status-critical-bg px-4 py-3 text-[13px] text-status-critical-fg">
          <Icon name="warning" size={16} className="mt-px" />
          {error}
        </p>
      )}
      {aside}
      {(onBack || next) && (
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          {onBack ? (
            <button type="button" onClick={onBack} className="rounded-btn border border-[#d8e1ee] bg-white px-[18px] py-[11px] text-[13px] font-medium hover:bg-accent-wash">
              Back
            </button>
          ) : (
            <span />
          )}
          {next && (
            <button
              type="button"
              onClick={next.onClick}
              disabled={next.disabled || next.busy}
              className="inline-flex items-center gap-2 rounded-btn bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
            >
              {next.busy ? 'One moment…' : next.label}
              {!next.busy && <Icon name="arrow" size={16} />}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * A count with − and + — guests of one kind, or how many of an extra.
 *
 * `compact` keeps the label for screen readers only — for a row that already names it.
 *
 * @param {{ label: string, hint?: string, value: number, min?: number, max?: number, onChange: (n: number) => void, disabled?: boolean, compact?: boolean }} props
 */
export function Counter({ label, hint, value, min = 0, max = 99, onChange, disabled = false, compact = false }) {
  const button = 'grid size-9 place-items-center rounded-full border border-field-line bg-white text-lg leading-none text-ink transition-colors hover:bg-accent-wash disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={compact ? 'sr-only' : 'min-w-0'}>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-2.5" role="group" aria-label={label}>
        <button type="button" className={button} disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer — ${label.toLowerCase()}`}>
          −
        </button>
        <output aria-live="polite" className="w-6 text-center text-base font-medium tabular-nums">
          {value}
        </output>
        <button type="button" className={button} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label={`More — ${label.toLowerCase()}`}>
          +
        </button>
      </span>
    </div>
  )
}

/**
 * The party by age: infants count toward the yacht's guest limit like
 * everyone else, and at least one adult comes along.
 *
 * @param {{ party: import('./checkout').Party, max: number, onChange: (p: import('./checkout').Party) => void }} props
 */
export function PartyPicker({ party, max, onChange }) {
  const total = party.adults + party.children + party.infants
  const room = Math.max(0, max - total)
  return (
    <div className="grid gap-3.5">
      <Counter label="Adults" hint="13 and over" value={party.adults} min={1} max={party.adults + room} onChange={(n) => onChange({ ...party, adults: n })} />
      <Counter label="Children" hint="2 to 12" value={party.children} max={party.children + room} onChange={(n) => onChange({ ...party, children: n })} />
      <Counter label="Infants" hint="Under 2 · count toward the guest limit" value={party.infants} max={party.infants + room} onChange={(n) => onChange({ ...party, infants: n })} />
    </div>
  )
}

/**
 * A month of days, each marked bookable, full or not sailing — the PRD's
 * "bookable-day indicators". Past days and days with nothing on can't be
 * chosen; a full or closed day can, to read why.
 *
 * @param {{
 *   month: string,
 *   today: string,
 *   days: Map<string, 'open' | 'full' | 'closed'>,
 *   selected: string,
 *   onSelect: (date: string) => void,
 *   onMonth: (month: string) => void,
 *   lastMonth: string,
 * }} props
 */
export function MonthCalendar({ month, today, days, selected, onSelect, onMonth, lastMonth }) {
  const first = `${month}-01`
  const offset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7
  const next = addDays(first, 32).slice(0, 7)
  const prev = addDays(first, -1).slice(0, 7)
  const count = Number(addDays(`${next}-01`, -1).slice(8))
  const dates = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const nav = 'rounded-btn border border-[#d8e1ee] bg-white px-4 py-2 text-[13px] font-medium hover:bg-accent-wash disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <button type="button" className={nav} disabled={prev < today.slice(0, 7)} onClick={() => onMonth(prev)}>
          <span aria-hidden="true">‹</span> Previous
        </button>
        <h3 className="text-[15px] font-semibold" aria-live="polite">
          {formatCalendarDate(first, 'month')}
        </h3>
        <button type="button" className={nav} disabled={next > lastMonth} onClick={() => onMonth(next)}>
          Next <span aria-hidden="true">›</span>
        </button>
      </div>
      <div className="grid grid-cols-7 gap-2 max-[600px]:gap-1">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <span key={d} aria-hidden="true" className="pb-1 text-center text-xs text-muted">
            {d}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {dates.map((date) => {
          const kind = date < today ? 'none' : (days.get(date) ?? 'none')
          const isSelected = date === selected
          return (
            <button
              key={date}
              type="button"
              disabled={kind === 'none'}
              aria-pressed={isSelected}
              aria-label={`${formatCalendarDate(date, 'long')}${kind === 'open' ? ', departures available' : kind === 'full' ? ', full for your party' : kind === 'closed' ? ', not bookable online' : ', no departures'}`}
              onClick={() => onSelect(date)}
              className={cx(
                'relative grid h-12 place-items-center rounded-xl border text-sm tabular-nums transition-colors max-[600px]:h-10 max-[600px]:rounded-lg',
                isSelected && 'border-accent bg-accent font-semibold text-white',
                !isSelected && kind === 'open' && 'border-[#d5e1f2] bg-white font-medium text-ink hover:border-accent hover:bg-accent-wash',
                !isSelected && kind === 'full' && 'border-[#e3e9f2] bg-[#f4f7fb] text-muted line-through decoration-muted/60 hover:bg-accent-wash',
                !isSelected && kind === 'closed' && 'border-[#e3e9f2] bg-[#f4f7fb] text-muted hover:bg-accent-wash',
                kind === 'none' && 'border-transparent bg-[#eef2f7]/70 text-faint',
              )}
            >
              {Number(date.slice(8))}
              {kind === 'open' && !isSelected && <span aria-hidden="true" className="absolute bottom-1.5 size-1 rounded-full bg-accent" />}
            </button>
          )
        })}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" /> Departures you can book
        </span>
        <span className="line-through decoration-muted/60">Full for your party</span>
      </p>
    </div>
  )
}

/**
 * The hold, counting down — calm, minutes and seconds (PRD §8.2 Screen 6).
 * When it has run out it says so rather than vanish.
 *
 * @param {{ expiresAt: string, expired: boolean }} props
 */
export function HoldBanner({ expiresAt, expired }) {
  const now = useClock(1000)
  const left = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.parse(now)) / 1000))
  const over = expired || left === 0
  return (
    <div role="status" className={cx('mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-5 py-3.5 text-sm', over ? 'bg-status-warning-bg text-status-warning-fg' : 'bg-deep text-white')}>
      <span className="flex items-center gap-2">
        <Icon name="clock" size={17} />
        {over ? 'Your reservation window has ended.' : 'Your departure is reserved while you finish.'}
      </span>
      {!over && (
        <strong className="font-display text-lg font-medium tabular-nums" aria-label={`${Math.floor(left / 60)} minutes ${left % 60} seconds left`}>
          {String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}
        </strong>
      )}
    </div>
  )
}
