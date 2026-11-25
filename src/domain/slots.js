import { inSeason } from './offerings'
import { sunsetAt } from './sun'
import { listJoin } from '../lib/text'
import { addMinutes, formatClock, localTime, weekdayOf, zonedInstant } from './time'

/**
 * Slots and schedule templates — what a record means, without reference to
 * bookings (SDD §3.7, §6.3, PRD §11.3 Screens 10–13).
 *
 * A slot is one dated departure of one offering: "Sunset cruise on Serenity,
 * Fri Sep 11, 5:45 PM". Slots come from three places — a schedule template,
 * a one-time departure a person adds, or a charter window drawn around an
 * enquiry — and are never deleted: staff close one to stop selling it, or
 * cancel it, which turns each booking on it into a task.
 *
 * A slot stores only what an operator decided. Its capacity may be left to
 * the offering; confirmed and held seats are never stored at all, they are
 * counted from the bookings and holds that point at it (`domain/calendar.js`).
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['slots'][number]} Slot
 * @typedef {State['scheduleTemplates'][number]} Template
 * @typedef {State['holds'][number]} Hold
 */

export const SLOT_STATUS = {
  open: 'Open',
  closed: 'Closed',
  cancelled: 'Cancelled',
}

export const SLOT_SOURCES = {
  template: 'Schedule',
  one_time: 'One-time departure',
  charter_window: 'Charter window',
}

export const TEMPLATE_STATUS = {
  active: 'Active',
  paused: 'Paused',
  // Connected only: a schedule taken out of use for good — the API keeps it, and what it built.
  archived: 'Archived',
}

/** Monday first — how an operator reads a week. `value` is `Date#getUTCDay()`. */
export const WEEKDAYS = [
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
  { value: 0, short: 'Sun', long: 'Sunday' },
]

/** Sunset departures are rounded down to the quarter hour, so the drift reads as a timetable and guests never miss the light. */
const SUNSET_STEP_MINUTES = 15

/* ---------------------------------------------------------------------------
   Words
--------------------------------------------------------------------------- */

/**
 * "Every day", "Weekdays", "Weekends", "Thu–Sun", "Tue, Thu and Sat".
 *
 * @param {number[]} days
 */
export function daysLabel(days) {
  const ordered = WEEKDAYS.filter((d) => days.includes(d.value))
  if (!ordered.length) return 'No days'
  if (ordered.length === 7) return 'Every day'
  const set = ordered.map((d) => d.value).join()
  if (set === '1,2,3,4,5') return 'Weekdays'
  if (set === '6,0') return 'Weekends'
  // A run of three or more days in the Monday-first week reads as a range.
  const positions = ordered.map((d) => WEEKDAYS.indexOf(d))
  const consecutive = positions.every((p, i) => i === 0 || p === positions[i - 1] + 1)
  if (consecutive && ordered.length >= 3) return `${ordered[0].short}–${ordered[ordered.length - 1].short}`
  return listJoin(ordered.map((d) => d.short))
}

/** "1 h 45 min before sunset", "2 h before sunset". @param {number} minutes */
export function sunsetOffsetLabel(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const parts = [h ? `${h} h` : null, m ? `${m} min` : null].filter(Boolean)
  return `${parts.join(' ') || '0 min'} before sunset`
}

/** "10:00 AM", "1 h 45 min before sunset" — or, for a schedule the API made, after sunrise. @param {Pick<Template, 'anchor'|'time'|'offsetMinutes'>} t */
export function startLabel(t) {
  if (/** @type {string} */ (t.anchor) === 'sunrise') return sunsetOffsetLabel(t.offsetMinutes ?? 0).replace('before sunset', 'after sunrise')
  return t.anchor === 'sunset' ? sunsetOffsetLabel(t.offsetMinutes ?? 0) : formatClock(t.time ?? '00:00')
}

/** "Tue, Thu and Sat · 10:00 AM". @param {Pick<Template, 'days'|'anchor'|'time'|'offsetMinutes'>} t */
export function recurrenceLabel(t) {
  return `${daysLabel(t.days)} · ${startLabel(t)}`
}

/* ---------------------------------------------------------------------------
   Slots
--------------------------------------------------------------------------- */

/** The id a template gives the slot it generates on a date — one per template per day. */
export const slotKey = (/** @type {string} */ templateId, /** @type {string} */ date) => `${templateId}@${date}`

/**
 * Whether a booking was sold on this slot. A departure is matched on its
 * offering and start; a charter window takes any booking of its offering that
 * starts inside it.
 *
 * @param {Pick<Slot, 'offeringId'|'source'|'starts_at'|'ends_at'>} slot
 * @param {{ offeringId: string, starts_at: string }} booking
 */
export function isOnSlot(slot, booking) {
  if (booking.offeringId !== slot.offeringId) return false
  if (slot.source === 'charter_window') return booking.starts_at >= slot.starts_at && booking.starts_at < slot.ends_at
  return booking.starts_at === slot.starts_at
}

/**
 * The slot a trip at this time on this offering would be sold on, if there is
 * one. A live slot wins over a cancelled one at the same time — staff can put
 * a departure back by adding a new one.
 *
 * @param {State} s
 * @param {string} offeringId
 * @param {string} startsAt
 * @returns {Slot | null}
 */
export function slotFor(s, offeringId, startsAt) {
  const matches = s.slots.filter((sl) => isOnSlot(sl, { offeringId, starts_at: startsAt }))
  return matches.find((sl) => sl.status !== 'cancelled') ?? matches[0] ?? null
}

/** Holds still counting against a slot. @param {State} s @param {string} slotId */
export function activeHolds(s, slotId) {
  return s.holds.filter((h) => h.slotId === slotId && h.status === 'active')
}

/**
 * The slot's guest capacity and why: its own figure if staff set one, else the
 * offering's — and never above the yacht's ceiling (PRD §4 Principles 3–4).
 *
 * @param {Pick<Slot, 'capacity'>} slot
 * @param {import('./offerings').Offering} offering
 */
export function slotCapacity(slot, offering) {
  const inherited = offering.capacity.value
  const ceiling = offering.capacity.ceiling
  const own = slot.capacity ?? null
  const value = Math.max(0, Math.min(own ?? inherited, ceiling))
  return {
    value,
    source: /** @type {'slot'|'offering'} */ (own === null ? 'offering' : 'slot'),
    inherited,
    ceiling,
    explanation:
      own === null
        ? `From the offering: ${inherited}. ${offering.yacht.name} is insured for ${ceiling}.`
        : own > ceiling
          ? `Set to ${own} on this departure, capped at ${offering.yacht.name}’s insured limit of ${ceiling}.`
          : `Set on this departure. The offering sells ${inherited}; ${offering.yacht.name} is insured for ${ceiling}.`,
  }
}

/* ---------------------------------------------------------------------------
   Templates
--------------------------------------------------------------------------- */

/**
 * Whether a template's pattern covers a date, and if not, why — the weekday,
 * the template's own date range, or the offering's operating season. The
 * generation horizon is not a reason: it says how far ahead to build, not
 * which dates belong.
 *
 * @param {Pick<Template, 'days'|'validFrom'|'validTo'>} t
 * @param {{ from: string, to: string } | null | undefined} season
 * @param {string} date
 * @returns {null | 'weekday' | 'range' | 'season'}
 */
export function outsidePattern(t, season, date) {
  if (!t.days.includes(weekdayOf(date))) return 'weekday'
  if (date < t.validFrom || (t.validTo && date > t.validTo)) return 'range'
  if (!inSeason(season, date)) return 'season'
  return null
}

/**
 * When a template's departure on a date starts and ends. A sunset-anchored
 * template works it out from that evening's sunset at the departure point,
 * so the slot drifts with the season (SDD §5.3.3).
 *
 * @param {Pick<Template, 'anchor'|'time'|'offsetMinutes'>} t
 * @param {string} date
 * @param {{ timezone: string, coordinates: import('./sun').Coordinates | null, minutes: number }} at
 * @returns {{ ok: true, time: string, starts_at: string, ends_at: string, sunset: string | null } | { ok: false, error: string }}
 */
export function departureOn(t, date, { timezone, coordinates, minutes }) {
  if (t.anchor === 'sunset') {
    if (!coordinates) return { ok: false, error: 'The departure point has no coordinates, so sunset can’t be worked out.' }
    const sunset = sunsetAt(date, coordinates)
    if (!sunset) return { ok: false, error: 'The sun doesn’t set on this date at the departure point.' }
    const [h, m] = localTime(addMinutes(sunset, -(t.offsetMinutes ?? 0)), timezone).split(':').map(Number)
    const rounded = Math.floor((h * 60 + m) / SUNSET_STEP_MINUTES) * SUNSET_STEP_MINUTES
    const time = `${String(Math.floor(rounded / 60)).padStart(2, '0')}:${String(rounded % 60).padStart(2, '0')}`
    const starts_at = zonedInstant(date, time, timezone)
    return { ok: true, time, starts_at, ends_at: addMinutes(starts_at, minutes), sunset }
  }
  if (!t.time) return { ok: false, error: 'Set a departure time.' }
  const starts_at = zonedInstant(date, t.time, timezone)
  return { ok: true, time: t.time, starts_at, ends_at: addMinutes(starts_at, minutes), sunset: null }
}

/**
 * The coordinates sunset is worked out for: the yacht's home marina (its own,
 * else its fleet's), or its region's default point. An offering that departs
 * from somewhere else has none on file, and a
 * sunset-anchored template on it can't be built (SDD §5.3.3 validation).
 *
 * @param {import('./offerings').Offering} offering
 * @returns {import('./sun').Coordinates | null}
 */
export function departureCoordinates(offering) {
  if (offering.departurePoint.source === 'offering') return null
  return offering.yacht.coordinates ?? null
}
