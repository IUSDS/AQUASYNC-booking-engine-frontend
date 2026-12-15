import { useState } from 'react'
import { Icon } from '../../../../ui/Icon'
import { BookingLink } from '../../../../components/BookingLink'
import { PartiesDialog } from './PartiesDialog'
import { TONE_STYLE, describeItem } from '../tones'
import { cx } from '../../../../lib/cx'

const BASE = 'block w-full rounded-xl px-2.5 py-2 text-left text-[11px] leading-snug transition-[translate,box-shadow] hover:-translate-y-px hover:shadow-[0_6px_14px_#1a2b4420]'

/**
 * A departure in a week cell: start time, what it is, and its state or seats
 * — the same tones as the timeline, one line each. A booking opens over the
 * calendar; a departure opens the slot editor.
 *
 * @param {{
 *   item: import('../../../../domain/calendar').LaneItem,
 *   onOpenSlot: (slotId: string) => void,
 * }} props
 */
export function SlotChip({ item, onOpenSlot }) {
  const [partiesOpen, setPartiesOpen] = useState(false)
  const words = describeItem(item)
  const detail =
    item.kind === 'booking' && item.booking
      ? words.status ?? `${item.booking.id} · ${item.booking.guests} guests`
      : item.kind === 'departure' && item.seats
        ? words.status ?? `${item.seats.confirmed + item.seats.held}/${item.seats.total} seats`
        : words.status

  const body = (
    <>
      <span className="flex items-center justify-between gap-1.5">
        <strong className="font-semibold tabular-nums">{words.start}</strong>
        {(item.tone === 'attention' || item.conflict) && <Icon name="warning" size={12} className="text-[#f0b449]" />}
        {item.tone === 'held' && <Icon name="clock" size={12} />}
      </span>
      <span className={cx('block truncate font-medium', item.tone === 'cancelled' && 'line-through')}>{words.title}</span>
      {detail && <span className="block truncate opacity-80">{detail}</span>}
    </>
  )
  const className = cx(BASE, TONE_STYLE[item.tone], item.conflict && 'ring-2 ring-status-critical-fg')

  if (item.kind === 'booking' && item.booking) {
    return (
      <BookingLink bookingId={item.booking.id} aria-label={words.aria} className={className}>
        {body}
      </BookingLink>
    )
  }
  const slot = item.slot
  if (slot) {
    return (
      <button type="button" onClick={() => onOpenSlot(slot.id)} aria-label={words.aria} className={className}>
        {body}
      </button>
    )
  }
  return (
    <>
      <button type="button" onClick={() => setPartiesOpen(true)} aria-label={words.aria} className={className}>
        {body}
      </button>
      {partiesOpen && <PartiesDialog item={item} onClose={() => setPartiesOpen(false)} />}
    </>
  )
}
