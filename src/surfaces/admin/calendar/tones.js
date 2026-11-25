import { minuteLabel } from './links'

/**
 * How each kind of calendar block looks — shared by the timeline and the
 * week grid, so a held departure is the same thing in both.
 *
 * Colour is never the only signal: every block also says what it is in words
 * (`describeItem`), and the legend spells the colours out.
 */
export const TONE_STYLE = {
  booked: 'bg-deep-slot text-white',
  attention: 'bg-deep-slot text-white shadow-[inset_4px_0_0_#f0b449]',
  past: 'bg-[#e3e9f1] text-ink-soft',
  shared: 'border border-accent/25 bg-accent-wash text-ink',
  open: 'border border-dashed border-accent/55 bg-white/90 text-accent-strong',
  held: 'border border-status-active-fg/35 bg-status-active-bg text-status-active-fg',
  closed: 'border border-dashed border-hairline bg-status-neutral-bg/80 text-muted',
  cancelled: 'border border-dashed border-status-critical-fg/35 bg-white/70 text-status-critical-fg',
  blocked: 'border border-dashed border-status-warning-fg/40 bg-white/75 text-status-warning-fg',
  unavailable: 'border border-dashed border-hairline bg-white/75 text-muted',
}

/** Tones that take the hull out of use, so their setup and turnaround are drawn. */
export const HOLDS_HULL = new Set(['booked', 'attention', 'past', 'shared', 'held'])

/**
 * The words on a calendar block: what it is, when, and anything staff need
 * to act on — plus the full sentence a screen reader hears.
 *
 * @param {import('../../../domain/calendar').LaneItem} item
 */
export function describeItem(item) {
  const b = item.booking
  const sv = item.slot
  const first = item.bookings[0] ?? null

  const title = sv?.title ?? first?.experience?.name ?? 'Departure'
  const time = b
    ? `${b.timeLabel}–${b.endTimeLabel}`
    : sv
      ? `${sv.timeLabel}–${sv.endTimeLabel}`
      : first
        ? `${first.timeLabel}–${first.endTimeLabel}`
        : ''
  const start = b?.timeLabel ?? sv?.timeLabel ?? first?.timeLabel ?? ''
  const zone = b?.zone ?? sv?.zone ?? first?.zone ?? ''

  /** @type {string | null} */
  let status = null
  let sub = time
  let who = ''
  if (item.kind === 'booking' && b) {
    sub = `${time} · ${b.guests} guests`
    who = `${b.id}, ${b.customer?.name ?? 'guest'}`
    status =
      item.tone === 'past'
        ? b.statusLabel
        : b.flagged
          ? 'Needs re-accommodation'
          : b.crewPending
            ? (b.checks.find((c) => c.id === 'crew')?.label ?? 'Crew not confirmed')
            : b.paymentLabel === 'Balance overdue'
              ? 'Balance overdue'
              : null
  } else if (item.kind === 'departure' && item.seats) {
    const { confirmed, held, total } = item.seats
    const left = Math.max(0, total - confirmed - held)
    sub = item.tone === 'past' ? `${time} · ${confirmed} sailed` : `${time} · ${left} of ${total} left`
    who = `${item.bookings.length} ${item.bookings.length === 1 ? 'party' : 'parties'}, ${confirmed} booked${held ? `, ${held} held` : ''}`
    status = sv && !['open', 'full', 'sailed'].includes(sv.state.key) ? sv.state.label : left === 0 && total > 0 ? 'Full' : null
  } else if (sv) {
    status = sv.state.label
  }

  if (item.conflict) status = status ? `Conflict · ${status}` : 'Conflict'
  const hull = HOLDS_HULL.has(item.tone)
    ? `Hull out ${minuteLabel(item.from)} to ${minuteLabel(item.to)}, with setup, breakdown and turnaround.`
    : ''
  const reason = sv && !['open', 'booked', 'sailed'].includes(sv.state.key) ? sv.state.reason : ''
  const aria = [`${title}, ${time} ${zone}`, status, who, reason, hull].filter(Boolean).join('. ')

  return { title, start, sub, status, aria }
}
