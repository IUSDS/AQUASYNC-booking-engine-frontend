import { Link, useNavigate } from 'react-router-dom'
import { Card } from '../../../../ui/Card'
import { Icon } from '../../../../ui/Icon'
import { initialsOf } from '../../../../lib/text'
import { YachtThumb } from '../../../../components/YachtThumb'
import { cx } from '../../../../lib/cx'
import { useBookingQuickView } from '../../../../hooks/useBookingQuickView'

/**
 * The week strip plus the next departures off the dock.
 *
 * Every time here is labelled with its zone. Fleets span timezones and the
 * console resolves times yacht → region → company (PRD §7.6, §23.4), so a bare
 * "10:00" is never enough.
 *
 * @param {{
 *   week: { day: string, date: string, number: string }[],
 *   selectedDate: string,
 *   departures: import('../../../../domain/bookings').BookingView[],
 *   monthLabel: string,
 * }} props
 */
export function DepartureScheduleCard({ week, selectedDate, departures, monthLabel }) {
  const navigate = useNavigate()
  const quick = useBookingQuickView()

  return (
    <Card
      className="col-start-2 col-span-2 min-h-[265px] p-[22px] max-[1250px]:col-span-full max-[1250px]:col-start-1 max-[1250px]:min-h-[270px] max-[920px]:row-start-4 max-[600px]:col-auto max-[600px]:row-auto min-[1500px]:min-h-[300px]"
      enter={3}
    >
      <div className="mb-[15px] flex items-center justify-between gap-2.5">
        <h2 className="font-display text-[19px] font-[550] tracking-[-0.45px]">
          Departure schedule
        </h2>
        <Link
          to="/calendar"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          {monthLabel}
          <Icon name="arrow" size={14} />
        </Link>
      </div>

      <div className="mb-[13px] flex justify-between gap-2 border-b border-dashed border-hairline pb-3.5">
        {week.map((day) => (
          <button
            key={day.date}
            onClick={() => navigate(`/calendar?date=${day.date}`)}
            aria-current={day.date === selectedDate ? 'date' : undefined}
            className={cx(
              'grid gap-1.5 rounded-[13px] px-3 py-[7px] text-[11px] transition-colors max-[600px]:px-2',
              day.date === selectedDate
                ? 'bg-accent text-white'
                : 'text-[#8795a9] hover:bg-accent-wash',
            )}
          >
            <span>{day.day}</span>
            <strong className="text-sm font-medium">{day.number}</strong>
          </button>
        ))}
      </div>

      {departures.map((booking, index) => (
        <div
          key={booking.id}
          className="mt-2.5 grid grid-cols-[72px_1fr] items-center gap-[13px]"
        >
          <span className="text-[11px] text-[#71819a]">
            {booking.timeLabel}
            <br />
            <small>{booking.zone}</small>
          </span>
          <button
            onClick={() => quick.open(booking.id)}
            className={cx(
              'flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-opacity hover:opacity-90',
              index === 0 ? 'bg-deep-slot text-white' : 'bg-[#eff3f9]',
            )}
          >
            <YachtThumb yacht={booking.yacht} className="size-10 max-[600px]:h-[38px] max-[600px]:w-9" />
            <span className="min-w-0 flex-1">
              <strong className="block text-xs font-medium max-[600px]:text-[13px]">
                {booking.experience?.name}
              </strong>
              <small className="mt-[3px] block text-[10px] opacity-66 max-[600px]:text-[11px]">
                {booking.yacht?.name} · {booking.guests} guests
              </small>
            </span>
            <span
              title={booking.captainName ?? 'Captain not confirmed'}
              className="grid size-7 shrink-0 place-items-center rounded-full border border-[#d6e1f1]/27 bg-white/14 text-[9px]"
            >
              {booking.captainName ? initialsOf(booking.captainName) : '—'}
            </span>
          </button>
        </div>
      ))}
    </Card>
  )
}
