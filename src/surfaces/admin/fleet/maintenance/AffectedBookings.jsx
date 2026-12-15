import { Icon } from '../../../../ui/Icon'
import { BookingLink } from '../../../../components/BookingLink'
import { cx } from '../../../../lib/cx'

/**
 * The bookings a window or blackout lands on, shown before it is saved
 * (PRD §13.5 — "before saving, the system lists every confirmed booking that
 * overlaps"). It states the promise in words every time: these become tasks,
 * nothing is cancelled. A booking opens over the dialog, so the window being
 * drawn up is still there when it's closed.
 *
 * @param {{
 *   views: import('../../../../domain/bookings').BookingView[],
 *   blocks: boolean,
 * }} props
 */
export function AffectedBookings({ views, blocks }) {
  const fresh = views.filter((v) => !v.booking.flag)
  const flagged = views.length - fresh.length

  if (!views.length) {
    return (
      <p className="flex items-center gap-2.5 rounded-xl bg-status-default-bg px-4 py-3 text-[13px] text-status-default-fg">
        <Icon name="check" size={16} />
        No bookings on these dates.
      </p>
    )
  }

  return (
    <section aria-label="Bookings on these dates" className={cx('rounded-2xl border px-4 py-3.5', blocks ? 'border-status-warning-fg/25 bg-status-warning-bg/60' : 'border-line bg-white')}>
      <p className="text-[13px] font-semibold text-ink">
        {views.length} booking{views.length === 1 ? '' : 's'} on these dates
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-soft">
        {blocks ? (
          <>
            {fresh.length > 0 && `${fresh.length} will get a re-accommodation task. `}
            {flagged > 0 && `${flagged} already ha${flagged === 1 ? 's' : 've'} one. `}
            <strong className="font-semibold">None will be cancelled, moved or refunded</strong> — staff rebook or refund each one.
          </>
        ) : (
          'This window doesn’t block bookings, so they are left as they are.'
        )}
      </p>
      <ul className="mt-3 grid max-h-48 gap-1.5 overflow-y-auto text-[13px]">
        {views.map((v) => (
          <li key={v.id} className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-lg bg-white/80 px-3 py-2">
            <span>
              <BookingLink bookingId={v.id} className="font-semibold text-accent hover:underline">
                {v.id}
              </BookingLink>{' '}
              · {v.customer?.name} · {v.guests} guests
            </span>
            <span className="text-xs text-muted">
              {v.yacht?.name} · {v.dateLabel}, {v.timeLabel} {v.zone}
              {v.booking.flag && ' · already flagged'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
