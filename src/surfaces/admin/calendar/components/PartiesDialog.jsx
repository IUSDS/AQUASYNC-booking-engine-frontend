import { Link } from 'react-router-dom'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { StatusBadge } from '../../../../components/StatusBadge'
import { BookingLink } from '../../../../components/BookingLink'
import { describeItem } from '../tones'

/**
 * The parties on a shared departure that was sold without a slot — each one
 * opens its booking over the calendar, so working through them never leaves
 * the day.
 *
 * @param {{ item: import('../../../../domain/calendar').LaneItem, onClose: () => void }} props
 */
export function PartiesDialog({ item, onClose }) {
  const words = describeItem(item)
  const first = item.bookings[0]
  const guests = item.bookings.reduce((n, v) => n + v.guests, 0)

  return (
    <Modal
      open
      onClose={onClose}
      title={words.title}
      description={first ? `${first.yacht?.name ?? ''} · ${first.dateLabel}, ${first.timeLabel} ${first.zone} · ${item.bookings.length} part${item.bookings.length === 1 ? 'y' : 'ies'}, ${guests} guests` : undefined}
      footer={
        first && (
          <Button as={Link} to={`/bookings?yacht=${first.booking.yachtId}&from=${first.date}&to=${first.date}`}>
            See them in the bookings list
          </Button>
        )
      }
    >
      <ul className="grid gap-1.5">
        {item.bookings.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-white px-3.5 py-2.5 text-[13px] shadow-[inset_0_0_0_1px_#e1e7ef]">
            <span>
              <BookingLink bookingId={v.id} className="font-semibold text-accent hover:underline">
                {v.id}
              </BookingLink>{' '}
              · {v.customer?.name} · {v.guests} guests
            </span>
            <span className="flex flex-wrap gap-1.5">
              <StatusBadge status={v.statusLabel} />
              {v.paymentLabel && <StatusBadge status={v.paymentLabel} />}
              {v.flagged && <StatusBadge status="Needs re-accommodation" />}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
