import { useState } from 'react'
import { Icon } from '../../../../ui/Icon'
import { BookingLink } from '../../../../components/BookingLink'
import { PartiesDialog } from './PartiesDialog'
import { HOLDS_HULL, TONE_STYLE, describeItem } from '../tones'
import { cx } from '../../../../lib/cx'

const BASE =
  'absolute z-[2] block rounded-[11px] text-left transition-[translate,box-shadow] hover:z-[3] hover:-translate-y-px hover:shadow-[0_8px_18px_#1a2b4426] focus-visible:z-[3]'

/**
 * One trip or departure on a hull's lane (PRD §11.3 Screen 11).
 *
 * Anything that takes the hull out of use is drawn with its buffers either
 * side — setup, then the guests aboard, then breakdown and turnaround — so a
 * gap that looks free but isn't reads as taken ("staff must be able to see why
 * an apparently free gap is not sellable"). A departure still for sale is
 * drawn as its guest window only, dashed.
 *
 * A booking opens over the calendar (the booking quick view); a departure
 * opens the slot editor; a shared departure sold without a slot lists its
 * parties.
 *
 * @param {{
 *   item: import('../../../../domain/calendar').LaneItem,
 *   range: { from: number, to: number },
 *   top: number,
 *   height: number,
 *   onOpenSlot: (slotId: string) => void,
 * }} props
 */
export function LaneBlock({ item, range, top, height, onOpenSlot }) {
  const [partiesOpen, setPartiesOpen] = useState(false)
  const withBuffers = HOLDS_HULL.has(item.tone)
  const from = Math.max(withBuffers ? item.from : item.start, range.from)
  const to = Math.min(withBuffers ? item.to : item.end, range.to)
  const span = range.to - range.from
  const style = {
    left: `${((from - range.from) / span) * 100}%`,
    width: `${Math.max(0.5, ((to - from) / span) * 100)}%`,
    top,
    height,
  }
  const whole = (withBuffers ? item.to - item.from : item.end - item.start) || 1
  const share = (/** @type {number} */ minutes) => `${(minutes / whole) * 100}%`
  const words = describeItem(item)
  const seats = item.seats && item.tone !== 'past' ? item.seats : null

  const body = (
    <span
      className={cx(
        'flex h-full min-w-0 items-stretch overflow-hidden rounded-[11px]',
        item.conflict && 'ring-2 ring-status-critical-fg ring-offset-1 ring-offset-white',
      )}
    >
      {withBuffers && item.buffers.setup > 0 && (
        <span aria-hidden="true" className="buffer-hatch shrink-0" style={{ width: share(item.buffers.setup) }} />
      )}
      <span className={cx('relative flex min-w-0 flex-1 flex-col justify-center px-2.5', TONE_STYLE[item.tone], !withBuffers && 'rounded-[11px]')}>
        <span className="flex min-w-0 items-center gap-1 text-[12px] leading-tight font-semibold">
          {(item.tone === 'attention' || item.conflict) && <Icon name="warning" size={12} className="text-[#f0b449]" />}
          {item.tone === 'held' && <Icon name="clock" size={12} />}
          <span className={cx('truncate', item.tone === 'cancelled' && 'line-through')}>{words.title}</span>
        </span>
        <span className={cx('mt-0.5 truncate text-[11px] leading-tight opacity-80', seats && 'mb-1.5')}>
          {words.status ? `${words.status} · ${words.sub}` : words.sub}
        </span>
        {seats && (
          <span aria-hidden="true" className="absolute inset-x-2.5 bottom-[7px] flex h-1 overflow-hidden rounded-full bg-white/85">
            <span className="bg-accent" style={{ width: `${seats.total ? (seats.confirmed / seats.total) * 100 : 0}%` }} />
            <span className="held-stripes" style={{ width: `${seats.total ? (seats.held / seats.total) * 100 : 0}%` }} />
          </span>
        )}
      </span>
      {withBuffers && item.buffers.breakdown > 0 && (
        <span aria-hidden="true" className="buffer-hatch shrink-0" style={{ width: share(item.buffers.breakdown) }} />
      )}
      {withBuffers && item.buffers.turnaround > 0 && (
        <span aria-hidden="true" className="turnaround-hatch shrink-0" style={{ width: share(item.buffers.turnaround) }} />
      )}
    </span>
  )

  if (item.kind === 'booking' && item.booking) {
    return (
      <BookingLink bookingId={item.booking.id} aria-label={words.aria} title={words.aria} className={BASE} style={style}>
        {body}
      </BookingLink>
    )
  }
  const slot = item.slot
  if (slot) {
    return (
      <button type="button" onClick={() => onOpenSlot(slot.id)} aria-label={words.aria} title={words.aria} className={BASE} style={style}>
        {body}
      </button>
    )
  }
  // A shared departure sold without a slot — its parties, each a booking.
  return (
    <>
      <button type="button" onClick={() => setPartiesOpen(true)} aria-label={words.aria} title={words.aria} className={BASE} style={style}>
        {body}
      </button>
      {partiesOpen && <PartiesDialog item={item} onClose={() => setPartiesOpen(false)} />}
    </>
  )
}
