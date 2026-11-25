import { localTime } from '../../../domain/time'

/**
 * The booking form, filled in for this departure — "Book" on the calendar
 * lands on a form that already knows the yacht, trip, date and time.
 *
 * @param {import('../../../domain/calendar').SlotView} v
 */
export function bookSlotHref(v) {
  const p = new URLSearchParams({
    yacht: v.slot.yachtId,
    experience: v.slot.experienceId,
    date: v.date,
    time: localTime(v.slot.starts_at, v.slot.timezone),
  })
  if (v.slot.variantId) p.set('variant', v.slot.variantId)
  return `/bookings/new?${p}`
}

/**
 * A calendar view with a departure open in the editor.
 *
 * @param {string} slotId
 * @param {string} date
 */
export function slotHref(slotId, date) {
  return `/calendar?${new URLSearchParams({ date, slot: slotId })}`
}

/** "8:30 AM" for minutes after local midnight. @param {number} minutes */
export function minuteLabel(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** "8 AM" for a whole hour after local midnight. @param {number} hour */
export function hourLabel(hour) {
  const h = ((hour % 24) + 24) % 24
  return `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`
}
