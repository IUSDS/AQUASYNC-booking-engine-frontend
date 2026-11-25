import { StatusBadge } from './StatusBadge'
import { formatMoney } from '../domain/money'
import { formatCalendarDate, relativeDay } from '../domain/time'
import { cx } from '../lib/cx'

const DOT = {
  paid: 'bg-accent text-white',
  overdue: 'bg-status-critical-fg text-white',
  due: 'bg-status-warning-fg text-white',
  scheduled: 'bg-white text-muted ring-1 ring-hairline',
}

/**
 * The one payment-schedule tracker (PRD §13.10) — reused by the portal, the
 * admin booking and check-in.
 *
 * A vertical path: each instalment is a stop with its amount, its due date in
 * words ("due in 8 days") and its state, and the line between stops fills as
 * money arrives. `action` lets the host surface put its own control on the next
 * unpaid line — "Pay now" for a customer, "Record payment" for staff.
 *
 * @param {{
 *   lines: ReturnType<typeof import('../domain/bookings').scheduleLines>,
 *   today: string,
 *   action?: (line: ReturnType<typeof import('../domain/bookings').scheduleLines>[number]) => import('react').ReactNode,
 *   footnote?: import('react').ReactNode,
 * }} props
 */
export function PaymentScheduleTracker({ lines, today, action, footnote }) {
  const nextUnpaid = lines.find((l) => l.state !== 'paid')

  return (
    <div>
      <ol className="relative">
        {lines.map((line, i) => (
          <li key={line.id} className="relative flex gap-4 pb-6 last:pb-0">
            {i < lines.length - 1 && (
              <span
                aria-hidden="true"
                className={cx(
                  'absolute top-8 bottom-0 left-[13px] w-0.5 rounded-full',
                  line.state === 'paid' ? 'bg-accent/60' : 'bg-hairline',
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cx('relative z-10 grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold', DOT[line.state])}
            >
              {line.state === 'paid' ? '✓' : i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div>
                <p className="text-sm font-medium text-ink">{line.label}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {line.state === 'paid'
                    ? `Paid · was due ${formatCalendarDate(line.due_date, 'medium')}`
                    : `Due ${formatCalendarDate(line.due_date, 'medium')} · ${relativeDay(line.due_date, today)}`}
                </p>
                {line.state !== 'paid' && line.paid.amount_cents > 0 && (
                  <p className="mt-0.5 text-xs text-muted">
                    {formatMoney(line.paid, { cents: true })} paid · {formatMoney(line.remaining, { cents: true })} remaining
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm tabular-nums">{formatMoney(line.amount, { cents: true })}</span>
                <StatusBadge status={line.stateLabel} />
              </div>
              {action && line === nextUnpaid && <div className="basis-full">{action(line)}</div>}
            </div>
          </li>
        ))}
      </ol>
      {footnote && <p className="mt-4 text-xs leading-relaxed text-muted">{footnote}</p>}
    </div>
  )
}
