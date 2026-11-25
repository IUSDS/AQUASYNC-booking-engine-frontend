import { bookingView, checkAvailability, isLive, lookup } from './bookings'
import { MAINTENANCE_KINDS, blockOn, isInFleet, occupiedWindow, statusPhrase, windowLabel } from './yachts'
import { cutoffLabel, inStartBand, startBandLabel, tripBuffers, tripMinutes, variantFor } from './experiences'
import { activeHolds, departureCoordinates, departureOn, isOnSlot, outsidePattern, slotCapacity } from './slots'
import { departureRate } from './rates'
import { inSeason, seasonLabel } from './offerings'
import { OFFERING_STATUS } from './status'
import { sunsetAt } from './sun'
import {
  addDays,
  addMinutes,
  formatCalendarDate,
  formatClock,
  formatDuration,
  formatTime,
  localDate,
  minuteOfDay,
  minutesBetween,
  zonedInstant,
  zoneLabel,
} from './time'

/**
 * Calendar selectors — the questions that need slots, bookings and holds
 * together (PRD §11.3 Screens 10–13, SDD §6.3).
 *
 * The calendar is the one place staff see both what is booked and what is
 * still for sale (PRD v2.1 design note), so every slot is answered in the
 * terms the booking form uses: confirmed, held and total seats and — when it
 * can't be sold — the reason in words, from the same availability check.
 *
 * Nothing that can be counted is stored. Confirmed seats are the bookings on
 * a slot, held seats the checkouts in progress on it.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['slots'][number]} Slot
 * @typedef {State['scheduleTemplates'][number]} Template
 * @typedef {import('./bookings').BookingView} BookingView
 * @typedef {import('./yachts').Yacht} Yacht
 */

/**
 * Bookings the calendar draws: the ones holding the hull, and the ones that
 * sailed. A quote holds nothing and a cancelled trip gave the hull back.
 *
 * @param {State['bookings'][number]} b
 */
export const onCalendar = (b) => isLive(b) || b.status === 'completed' || b.status === 'no_show'

const byStart = (/** @type {{ booking: { starts_at: string } }} */ a, /** @type {{ booking: { starts_at: string } }} */ b) =>
  a.booking.starts_at.localeCompare(b.booking.starts_at)

/* ---------------------------------------------------------------------------
   Index — slots and bookings by hull and local day, built once per snapshot
--------------------------------------------------------------------------- */

/** @type {WeakMap<State, ReturnType<typeof buildIndex>>} */
const indexes = new WeakMap()

/** @param {State} s */
function buildIndex(s) {
  /** @type {Map<string, Slot[]>} */
  const slots = new Map()
  /** @type {Map<string, State['bookings']>} */
  const bookings = new Map()
  /** @type {Map<string, Slot[]>} */
  const byTemplate = new Map()
  const push = (/** @type {Map<string, any[]>} */ map, /** @type {string} */ key, /** @type {any} */ value) => {
    const list = map.get(key)
    if (list) list.push(value)
    else map.set(key, [value])
  }
  for (const sl of s.slots) {
    push(slots, `${sl.yachtId}|${localDate(sl.starts_at, sl.timezone)}`, sl)
    if (sl.templateId) push(byTemplate, sl.templateId, sl)
  }
  for (const b of s.bookings) {
    if (onCalendar(b)) push(bookings, `${b.yachtId}|${localDate(b.starts_at, b.timezone)}`, b)
  }
  return { slots, bookings, byTemplate }
}

/** @param {State} s */
function index(s) {
  let i = indexes.get(s)
  if (!i) {
    i = buildIndex(s)
    indexes.set(s, i)
  }
  return i
}

/**
 * Slots and calendar bookings on one hull on one local day.
 *
 * @param {State} s
 * @param {string} yachtId
 * @param {string} date
 */
export function onHullDay(s, yachtId, date) {
  const i = index(s)
  return { slots: i.slots.get(`${yachtId}|${date}`) ?? [], bookings: i.bookings.get(`${yachtId}|${date}`) ?? [] }
}

/**
 * Yachts the calendar has lanes for: in the fleet (not a draft, not retired),
 * narrowed by fleet or yacht.
 *
 * @param {State} s
 * @param {{ fleet?: string, yacht?: string }} [filters]
 */
export function calendarYachts(s, { fleet = '', yacht = '' } = {}) {
  return lookup(s).yachtList.filter((y) => isInFleet(y) && (!fleet || y.fleetId === fleet) && (!yacht || y.id === yacht))
}

/* ---------------------------------------------------------------------------
   One slot
--------------------------------------------------------------------------- */

export const SLOT_STATES = {
  open: 'Open',
  booked: 'Booked',
  held: 'Held',
  full: 'Full',
  closed: 'Closed',
  cancelled: 'Cancelled',
  blocked: 'Blocked',
  unavailable: 'Unavailable',
  sailed: 'Sailed',
  unsold: 'Unsold',
}

/** @typedef {keyof typeof SLOT_STATES} SlotStateKey */

/**
 * What the API says about a departure it holds — its seats, who's on it and
 * what blocks it — or null for a departure of the sample workspace.
 *
 * @param {Slot} slot
 * @returns {{ full: boolean, confirmed: number, held: number, blockedBy: { type: string, id: string }[], bookings: { id: string, reference: string, status: string, guests: number, customer: string }[] } | null}
 */
export const apiOf = (slot) => /** @type {any} */ (slot).api ?? null

/** @type {WeakMap<State, Map<string, ReturnType<typeof buildSlotView>>>} */
const slotViews = new WeakMap()

/**
 * @param {State} s
 * @param {Slot} slot
 */
function buildSlotView(s, slot) {
  const l = lookup(s)
  const offering = l.resolvedOfferings.get(slot.offeringId) ?? null
  const yacht = l.yachts.get(slot.yachtId) ?? null
  const experience = l.experiences.get(slot.experienceId) ?? null
  const variant = experience ? variantFor(experience, slot.variantId) : null
  const exclusive = experience?.mode !== 'shared'
  const tz = slot.timezone
  const date = localDate(slot.starts_at, tz)

  const bookings = s.bookings
    .filter((b) => onCalendar(b) && isOnSlot(slot, b))
    .map((b) => bookingView(b, s))
    .sort(byStart)
  const holds = activeHolds(s, slot.id)
  const capacity = offering ? slotCapacity(slot, offering) : null
  const total = capacity?.value ?? 0
  // Connected, the API counts the seats; bookings and holds aren't read here yet.
  const api = apiOf(slot)
  const confirmed = api ? api.confirmed : bookings.filter((v) => v.booking.status !== 'held').reduce((n, v) => n + v.guests, 0)
  const held = api
    ? api.held
    : holds.reduce((n, h) => n + h.seats, 0) + bookings.filter((v) => v.booking.status === 'held').reduce((n, v) => n + v.guests, 0)
  const remaining = exclusive ? (confirmed || held ? 0 : total) : Math.max(0, total - confirmed - held)
  const buffers = yacht && experience ? tripBuffers(yacht, experience) : null

  const state = slotState(s, { slot, offering, yacht, experience, variant, exclusive, bookings, confirmed, held, total, remaining })

  return {
    id: slot.id,
    slot,
    offering,
    yacht,
    experience,
    variant,
    mode: /** @type {'exclusive'|'shared'} */ (exclusive ? 'exclusive' : 'shared'),
    /** A charter window's own name ("Garcia wedding"), else the experience's. */
    title: slot.label ?? experience?.name ?? 'Departure',
    date,
    dateLabel: formatCalendarDate(date, 'weekday'),
    timeLabel: formatTime(slot.starts_at, tz),
    endTimeLabel: formatTime(slot.ends_at, tz),
    zone: zoneLabel(slot.starts_at, tz),
    minutes: minutesBetween(slot.starts_at, slot.ends_at),
    capacity,
    price: offering ? departureRate(s, { slot, offering, date, today: s.workspace.today }) : null,
    bookings,
    /** Connected: who the API has on it — reference, customer, party, status. */
    apiBookings: api?.bookings ?? [],
    holds,
    confirmed,
    held,
    total,
    remaining,
    buffers,
    occupied: buffers ? occupiedWindow(slot, buffers) : { from: slot.starts_at, to: slot.ends_at },
    state,
    bookable: state.key === 'open',
  }
}

/**
 * What a slot is doing and why, most decisive first: cancelled, departed,
 * closed, taken — and only then the full availability check, so an open
 * slot that can't actually be sold says what stops it (the hull's in
 * maintenance, a buffer runs into another trip, no captain is free).
 *
 * @param {State} s
 * @param {{
 *   slot: Slot, offering: import('./offerings').Offering | null, yacht: Yacht | null,
 *   experience: import('./experiences').Experience | null, variant: import('./experiences').Variant | null,
 *   exclusive: boolean, bookings: BookingView[], confirmed: number, held: number, total: number, remaining: number,
 * }} v
 * @returns {{ key: SlotStateKey, label: string, reason: string, notes: string[] }}
 */
function slotState(s, v) {
  const { slot } = v
  const say = (/** @type {SlotStateKey} */ key, /** @type {string} */ reason, /** @type {string[]} */ notes = []) => ({
    key,
    label: SLOT_STATES[key],
    reason,
    notes,
  })

  if (slot.status === 'cancelled') return say('cancelled', slot.cancelledReason || 'Cancelled by staff.')
  if (slot.starts_at <= s.workspace.now) {
    return v.bookings.length || v.confirmed > 0
      ? say('sailed', `${v.confirmed} guest${v.confirmed === 1 ? '' : 's'} booked.`)
      : say('unsold', 'Nothing was sold on it.')
  }
  if (slot.status === 'closed') return say('closed', slot.closedReason || 'Closed by staff — not on sale.')
  const api = apiOf(slot)
  if (v.exclusive && v.confirmed > 0) {
    if (api) {
      const first = api.bookings[0]
      return say('booked', first ? `${first.reference} · ${first.customer || 'Guest'} · ${first.guests} guests` : `${v.confirmed} guests booked.`)
    }
    const first = v.bookings[0]
    return say('booked', `${first.id} · ${first.customer?.name ?? 'Guest'} · ${first.guests} guests`)
  }
  if (v.exclusive && v.held > 0) return say('held', 'A customer is checking out for the whole yacht.')
  if (!v.exclusive && v.total > 0 && v.remaining === 0) {
    return say('full', v.held ? `All ${v.total} seats are sold or held.` : `All ${v.total} seats are sold.`)
  }
  if (!v.offering || !v.experience) return say('unavailable', 'The offering it belongs to no longer exists.')
  // Connected, the API says what blocks it; the full check (crew, cutoff, season) is asked for on the departure.
  if (api) {
    const block = api.blockedBy[0]
    if (block) return say('blocked', block.type === 'maintenance' ? 'The yacht is blocked for maintenance.' : 'The date is blacked out.')
    if (api.full) return say('full', `All ${v.total} seats are sold or held.`)
    return say('open', v.exclusive ? 'Free on the booking service’s calendar.' : `${v.remaining} of ${v.total} seats left.`)
  }

  const guests = Math.max(v.offering.party.min, v.variant?.minGuests ?? 1)
  const trip = tripMinutes(v.experience, slot.variantId)
  const check = checkAvailability(s, {
    yachtId: slot.yachtId,
    experienceId: slot.experienceId,
    variantId: slot.variantId,
    startsAt: slot.starts_at,
    guests,
    // A charter window can run longer than the trip it sells.
    extraMinutes: Math.max(0, minutesBetween(slot.starts_at, slot.ends_at) - trip),
  })
  if (check.ok) {
    return say(
      'open',
      v.exclusive ? 'Free, including setup, breakdown and turnaround.' : `${v.remaining} of ${v.total} seats left.`,
      check.notes,
    )
  }
  const blocked =
    check.code === 'VESSEL_IN_MAINTENANCE' || check.code === 'BLACKED_OUT' || (check.code === 'VESSEL_UNAVAILABLE' && v.yacht?.status !== 'active')
  return say(blocked ? 'blocked' : check.code === 'CAPACITY_UNAVAILABLE' ? 'full' : 'unavailable', check.message)
}

/**
 * Everything a slot chip, row or editor shows about a slot. Cached per state
 * snapshot, like booking views.
 *
 * @param {State} s
 * @param {Slot} slot
 */
export function slotView(s, slot) {
  let cache = slotViews.get(s)
  if (!cache) {
    cache = new Map()
    slotViews.set(s, cache)
  }
  let v = cache.get(slot.id)
  if (!v) {
    v = buildSlotView(s, slot)
    cache.set(slot.id, v)
  }
  return v
}

/** @typedef {ReturnType<typeof buildSlotView>} SlotView */

/**
 * The slot a booking was sold on, if it was sold on one.
 *
 * @param {State} s
 * @param {State['bookings'][number]} b
 */
export function slotOf(s, b) {
  return onHullDay(s, b.yachtId, localDate(b.starts_at, b.timezone)).slots.find((sl) => sl.status !== 'cancelled' && isOnSlot(sl, b)) ?? null
}

/**
 * Slots whose date falls in a range, soonest first — the "what's open" scan
 * (PRD Screen 10 design note).
 *
 * @param {State} s
 * @param {{ from: string, to: string, yachtIds: string[], experienceId?: string }} range
 */
export function slotsBetween(s, { from, to, yachtIds, experienceId = '' }) {
  return s.slots
    .filter((sl) => yachtIds.includes(sl.yachtId) && (!experienceId || sl.experienceId === experienceId))
    .map((sl) => slotView(s, sl))
    .filter((v) => v.date >= from && v.date <= to)
    .sort((a, b) => a.slot.starts_at.localeCompare(b.slot.starts_at))
}

/**
 * @typedef {{
 *   kind: 'one_time' | 'charter_window',
 *   offeringId: string,
 *   variantId: string | null,
 *   date: string,
 *   time: string,
 *   endTime: string,
 *   capacity: number | null,
 * }} SlotDraft
 */

/**
 * Whether a departure can be added — or an unsold one moved — as drafted, and
 * what staff should know before it is (PRD Screen 12).
 *
 * A booking already on the hull at that time, a blocked day, a date outside
 * the season or a duplicate stops it. Another open departure at the same time
 * doesn't: staff may offer the hull two ways and let whichever sells first
 * take it — the calendar then shows the other as unavailable. That, and any
 * online-only rule the time would break, comes back as a warning.
 *
 * @param {State} s
 * @param {SlotDraft} d
 * @param {Slot | null} [existing] The slot being edited.
 */
export function checkSlotDraft(s, d, existing = null) {
  const offering = lookup(s).resolvedOfferings.get(d.offeringId) ?? null
  /** @type {string[]} */
  const warnings = []
  const fail = (/** @type {string} */ error) => ({ ok: /** @type {const} */ (false), error, warnings, offering, starts_at: null, ends_at: null })
  if (!offering) return fail('Choose what this departure sells.')
  const { yacht, experience } = offering
  if (d.kind === 'charter_window' && experience.mode === 'shared') {
    return fail(`A charter window is a private charter. ${experience.name} is shared — add a one-time departure instead.`)
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !CLOCK.test(d.time)) return fail('Set the date and the departure time — 00:00 to 23:59.')

  const starts_at = zonedInstant(d.date, d.time, yacht.timezone)
  const variant = d.kind === 'one_time' ? variantFor(experience, d.variantId) : null
  const trip = tripMinutes(experience, variant?.id ?? null)
  let ends_at = addMinutes(starts_at, trip)
  if (d.kind === 'charter_window') {
    if (!CLOCK.test(d.endTime) || d.endTime <= d.time) return fail('The window has to end after it starts, on the same day.')
    ends_at = zonedInstant(d.date, d.endTime, yacht.timezone)
    if (minutesBetween(starts_at, ends_at) < trip) {
      warnings.push(`${experience.name} normally runs ${formatDuration(trip)}; this window is shorter.`)
    }
  }
  // Changing only the capacity, price or note of a departure doesn't place it
  // again — the hull rules below apply to a new one, or one being moved.
  const placing = !existing || starts_at !== existing.starts_at || ends_at !== existing.ends_at

  if (placing) {
    if (offering.status !== 'active') {
      return fail(`${offering.name} is ${OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (offering.status)].toLowerCase()}. Activate it before adding departures.`)
    }
    if (experience.status !== 'published') return fail(`${experience.name} isn’t published, so nothing on it can be sold.`)
    if (yacht.status !== 'active') return fail(`${yacht.name} is ${statusPhrase(yacht.status)} and isn’t taking bookings.`)
    if (starts_at <= s.workspace.now) return fail('That time has already passed.')
  }

  if (d.capacity !== null) {
    if (!Number.isInteger(d.capacity) || d.capacity < 1) return fail('Capacity is a whole number of guests, or leave it to the offering.')
    if (d.capacity > offering.capacity.ceiling) {
      return fail(`${yacht.name} is insured for ${offering.capacity.ceiling} guests. That limit has no override.`)
    }
  }
  if (existing) {
    const v = slotView(s, existing)
    const need = v.mode === 'shared' ? v.confirmed + v.held : Math.max(0, ...v.bookings.map((b) => b.guests))
    const capacity = Math.min(d.capacity ?? offering.capacity.value, offering.capacity.ceiling)
    if (capacity < need) return fail(`${need} ${v.mode === 'shared' ? 'seats are already sold or held' : 'guests are already booked'} on it, so it can’t drop to ${capacity}.`)
  }
  if (!placing) return { ok: /** @type {const} */ (true), error: null, warnings: [], offering, starts_at, ends_at }

  if (!inSeason(offering.season, d.date)) return fail(`That date is outside ${offering.name}’s operating season (${seasonLabel(offering.season)}).`)
  const block = blockOn(s, yacht.id, d.date)
  if (block) {
    return fail(
      block.type === 'maintenance'
        ? `${yacht.name} is blocked for maintenance ${windowLabel(block.record)} (${block.record.reason}).`
        : `${block.record.name} closes ${windowLabel(block.record)} to charters.`,
    )
  }

  const l = lookup(s)
  const mine = occupiedWindow({ starts_at, ends_at }, offering.buffers)
  const { slots, bookings } = onHullDay(s, yacht.id, d.date)
  for (const b of bookings) {
    if (!isLive(b) || (existing && isOnSlot(existing, b))) continue
    if (experience.mode === 'shared' && b.offeringId === offering.id && b.starts_at === starts_at) continue
    const theirs = occupiedWindow(b, tripBuffers(yacht, l.experiences.get(b.experienceId)))
    if (mine.from < theirs.to && theirs.from < mine.to) {
      return fail(`${yacht.name} is out on ${b.id} from ${formatTime(b.starts_at, b.timezone)} to ${formatTime(b.ends_at, b.timezone)}, and setup and turnaround don’t fit around it.`)
    }
  }
  const duplicate = slots.find((sl) => sl.id !== existing?.id && sl.status !== 'cancelled' && sl.offeringId === offering.id && sl.starts_at === starts_at)
  if (duplicate) return fail(`There is already a ${formatTime(starts_at, yacht.timezone)} ${experience.name} departure that day.`)
  for (const sl of slots) {
    if (sl.id === existing?.id || sl.status !== 'open') continue
    const theirs = occupiedWindow(sl, tripBuffers(yacht, l.experiences.get(sl.experienceId)))
    if (mine.from < theirs.to && theirs.from < mine.to) {
      const v = slotView(s, sl)
      warnings.push(
        `Overlaps the ${v.timeLabel} ${v.title}${v.state.key === 'held' ? ', which a customer is checking out right now' : ''}. Whichever sells first takes the hull; the other becomes unavailable.`,
      )
    }
  }

  if (variant && !inStartBand(variant, d.time)) {
    warnings.push(`Outside the ${variant.label} start band (${startBandLabel(variant)}) — staff can sell it, customers online can’t.`)
  }
  const hoursAhead = minutesBetween(s.workspace.now, starts_at) / 60
  if (hoursAhead * 60 < experience.cutoffMinutes) warnings.push(`Inside the ${cutoffLabel(experience.cutoffMinutes)} online cutoff — only staff can sell it.`)
  if (hoursAhead / 24 > experience.bookingWindowDays) {
    warnings.push(`Further ahead than the ${experience.bookingWindowDays} days customers can book ${experience.name} online — staff can still sell it.`)
  }

  return { ok: /** @type {const} */ (true), error: null, warnings, offering, starts_at, ends_at }
}

/* ---------------------------------------------------------------------------
   The per-yacht timeline (PRD Screen 11)
--------------------------------------------------------------------------- */

/**
 * @typedef {'booked'|'attention'|'past'|'shared'|'open'|'held'|'closed'|'cancelled'|'blocked'|'unavailable'} LaneTone
 *
 * @typedef {{
 *   key: string,
 *   kind: 'booking' | 'departure' | 'slot',
 *   experienceId: string,
 *   start: number,
 *   end: number,
 *   from: number,
 *   to: number,
 *   buffers: { setup: number, breakdown: number, turnaround: number },
 *   booking: BookingView | null,
 *   bookings: BookingView[],
 *   slot: SlotView | null,
 *   seats: { confirmed: number, held: number, total: number } | null,
 *   tone: LaneTone,
 *   holdsHull: boolean,
 *   conflict: boolean,
 *   row: number,
 * }} LaneItem
 */

/** @param {BookingView} v @param {State} s */
function bookingTone(v, s) {
  if (!isLive(v.booking) || v.booking.ends_at <= s.workspace.now) return 'past'
  if (v.flagged || v.crewPending || v.paymentLabel === 'Balance overdue') return 'attention'
  return 'booked'
}

/**
 * A shared departure reads as its slot until someone books it; after that, as
 * its parties — past once it has sailed, flagged if any party needs a hand.
 *
 * @param {SlotView | null} sv
 * @param {BookingView[]} views
 * @param {State} s
 * @returns {LaneTone}
 */
function departureTone(sv, views, s) {
  if (sv && !views.length) return slotTone(sv)
  if (views.every((v) => !isLive(v.booking) || v.booking.ends_at <= s.workspace.now)) return 'past'
  if (views.some((v) => v.flagged || v.crewPending)) return 'attention'
  return 'shared'
}

/** @param {SlotView} v @returns {LaneTone} */
function slotTone(v) {
  const k = v.state.key
  if (k === 'sailed' || k === 'unsold') return 'past'
  if (k === 'booked') return 'booked'
  if (k === 'full') return 'shared'
  return k
}

/**
 * What one hull is doing on one day: every trip with its setup, breakdown and
 * turnaround, every departure still for sale, and whatever stops the hull
 * sailing — laid out in rows so nothing overlaps on screen, with real
 * overlaps flagged as conflicts.
 *
 * Positions are minutes after local midnight in the yacht's own zone, so a
 * fleet across two zones still reads as each marina's day.
 *
 * @param {State} s
 * @param {Yacht} yacht
 * @param {string} date
 * @param {{ experienceId?: string }} [filters]
 */
export function hullDay(s, yacht, date, { experienceId = '' } = {}) {
  const l = lookup(s)
  const { slots, bookings } = onHullDay(s, yacht.id, date)
  const tz = yacht.timezone
  const modeOf = (/** @type {string} */ id) => l.experiences.get(id)?.mode ?? 'exclusive'

  /** @param {string} startsAt @param {string} endsAt @param {string} expId */
  const place = (startsAt, endsAt, expId) => {
    const b = tripBuffers(yacht, l.experiences.get(expId))
    const start = minuteOfDay(startsAt, tz)
    const end = start + minutesBetween(startsAt, endsAt)
    return {
      start,
      end,
      from: start - b.setup.minutes,
      to: end + b.breakdown.minutes + b.turnaround.minutes,
      buffers: { setup: b.setup.minutes, breakdown: b.breakdown.minutes, turnaround: b.turnaround.minutes },
    }
  }

  /** @type {LaneItem[]} */
  const items = []

  // Private charters — one block per booking, on its slot if it has one.
  const privateTrips = bookings.filter((b) => modeOf(b.experienceId) !== 'shared')
  for (const b of privateTrips) {
    const view = bookingView(b, s)
    const slot = slots.find((sl) => sl.status !== 'cancelled' && isOnSlot(sl, b))
    items.push({
      key: b.id,
      kind: 'booking',
      experienceId: b.experienceId,
      ...place(b.starts_at, b.ends_at, b.experienceId),
      booking: view,
      bookings: [view],
      slot: slot ? slotView(s, slot) : null,
      seats: null,
      tone: bookingTone(view, s),
      holdsHull: true,
      conflict: false,
      row: 0,
    })
  }

  // Shared departures — one block per departure, carrying every party on it.
  /** @type {Map<string, { slot: Slot | null, bookings: State['bookings'] }>} */
  const departures = new Map()
  for (const sl of slots) {
    if (modeOf(sl.experienceId) === 'shared') departures.set(`${sl.offeringId}|${sl.starts_at}`, { slot: sl, bookings: [] })
  }
  for (const b of bookings) {
    if (modeOf(b.experienceId) !== 'shared') continue
    const key = `${b.offeringId}|${b.starts_at}`
    const d = departures.get(key) ?? { slot: null, bookings: [] }
    d.bookings.push(b)
    departures.set(key, d)
  }
  for (const [key, d] of departures) {
    const views = d.bookings.map((b) => bookingView(b, s)).sort(byStart)
    const sv = d.slot ? slotView(s, d.slot) : null
    const first = d.slot ?? d.bookings[0]
    const endsAt = d.slot?.ends_at ?? d.bookings.reduce((max, b) => (b.ends_at > max ? b.ends_at : max), d.bookings[0].ends_at)
    const offering = l.resolvedOfferings.get(first.offeringId)
    items.push({
      key: d.slot?.id ?? key,
      kind: 'departure',
      experienceId: first.experienceId,
      ...place(first.starts_at, endsAt, first.experienceId),
      booking: null,
      bookings: views,
      slot: sv,
      seats: sv
        ? { confirmed: sv.confirmed, held: sv.held, total: sv.total }
        : { confirmed: views.reduce((n, v) => n + v.guests, 0), held: 0, total: offering?.capacity.value ?? 0 },
      tone: departureTone(sv, views, s),
      holdsHull: views.some((v) => isLive(v.booking)) || (sv?.held ?? 0) > 0,
      conflict: false,
      row: 0,
    })
  }

  // Private departures with nothing sold — open, held, closed or blocked.
  for (const sl of slots) {
    if (modeOf(sl.experienceId) === 'shared') continue
    if (privateTrips.some((b) => isOnSlot(sl, b))) continue
    const v = slotView(s, sl)
    items.push({
      key: sl.id,
      kind: 'slot',
      experienceId: sl.experienceId,
      ...place(sl.starts_at, sl.ends_at, sl.experienceId),
      booking: null,
      bookings: [],
      slot: v,
      seats: null,
      tone: slotTone(v),
      holdsHull: v.state.key === 'held',
      conflict: false,
      row: 0,
    })
  }

  const shown = experienceId ? items.filter((i) => i.experienceId === experienceId) : items

  // Two things holding the hull at once is a conflict — the double-booking
  // this screen exists to prevent (PRD Screen 11).
  const holding = shown.filter((i) => i.holdsHull && i.tone !== 'past')
  for (const a of holding) {
    for (const b of holding) {
      if (a !== b && a.from < b.to && b.from < a.to) a.conflict = true
    }
  }

  // Lay blocks out in rows by their hull time, buffers included.
  shown.sort((a, b) => a.from - b.from || a.start - b.start)
  /** @type {number[]} */
  const rowEnds = []
  for (const item of shown) {
    let row = rowEnds.findIndex((end) => end <= item.from)
    if (row === -1) {
      row = rowEnds.length
      rowEnds.push(item.to)
    } else {
      rowEnds[row] = item.to
    }
    item.row = row
  }

  const block = blockOn(s, yacht.id, date)
  const coordinates = yacht.coordinates
  const sunset = coordinates ? sunsetAt(date, coordinates) : null

  return {
    yacht,
    date,
    items: shown,
    rows: Math.max(1, rowEnds.length),
    block: block
      ? block.type === 'maintenance'
        ? {
            type: /** @type {const} */ ('maintenance'),
            label: MAINTENANCE_KINDS[/** @type {keyof typeof MAINTENANCE_KINDS} */ (block.record.kind)] ?? 'Maintenance',
            detail: `${block.record.reason} · ${windowLabel(block.record)}`,
          }
        : { type: /** @type {const} */ ('blackout'), label: block.record.name, detail: `${block.record.reason || 'Closed'} · ${windowLabel(block.record)}` }
      : null,
    // A yacht's status is a fact about now, not a record of the past: the days
    // before it went out of service keep what they were.
    outOfService: yacht.status !== 'active' && date >= s.workspace.today ? `${yacht.name} is ${statusPhrase(yacht.status)}` : null,
    sunset: sunset ? { minute: minuteOfDay(sunset, tz), label: formatTime(sunset, tz) } : null,
  }
}

/** @typedef {ReturnType<typeof hullDay>} HullDay */

/**
 * The headline figures for a set of hull-days: trips sailing, guests aboard,
 * departures still for sale, hulls that can't sail.
 *
 * @param {HullDay[]} days
 */
export function daySummary(days) {
  let departures = 0
  let guests = 0
  let open = 0
  let attention = 0
  for (const day of days) {
    for (const item of day.items) {
      const sold = item.bookings.filter((v) => onCalendar(v.booking))
      if (sold.length) {
        departures += 1
        guests += sold.reduce((n, v) => n + v.guests, 0)
      }
      if (item.slot?.bookable) open += 1
      if (item.tone === 'attention' || item.conflict) attention += 1
    }
  }
  const blocked = days.filter((d) => d.block || d.outOfService)
  return { departures, guests, open, attention, blocked }
}

/* ---------------------------------------------------------------------------
   Schedule templates (PRD Screen 13)
--------------------------------------------------------------------------- */

/**
 * @typedef {Pick<Template,
 *   'offeringId'|'name'|'days'|'anchor'|'time'|'offsetMinutes'|'variantId'|'capacity'|'validFrom'|'validTo'|'horizonDays'|'status'
 * > & { moreTimes?: string[] }} TemplateDraft `moreTimes`: a new schedule's other daily starts, beside `time`.
 */

/**
 * What a template list row shows: what it sells, how far ahead it has built,
 * how much of that has sold, and its last run.
 *
 * @param {State} s
 * @param {Template} t
 */
export function templateView(s, t) {
  const offering = lookup(s).resolvedOfferings.get(t.offeringId) ?? null
  const slots = index(s).byTemplate.get(t.id) ?? []
  const today = s.workspace.today
  const future = slots.filter((sl) => localDate(sl.starts_at, sl.timezone) >= today)
  const sold = future.filter((sl) => (apiOf(sl)?.confirmed ?? 0) > 0 || s.bookings.some((b) => isLive(b) && isOnSlot(sl, b)))
  const runs = s.generationRuns.filter((r) => r.templateId === t.id).sort((a, b) => b.at.localeCompare(a.at))
  const through = slots.reduce((max, sl) => {
    const d = localDate(sl.starts_at, sl.timezone)
    return d > max ? d : max
  }, '')
  return {
    template: t,
    offering,
    upcoming: future.filter((sl) => sl.status === 'open').length,
    sold: sold.length,
    through: through || null,
    lastRun: runs[0] ?? null,
    runs,
  }
}

/**
 * The first thing wrong with a template draft, in words — or null. The same
 * rules the save enforces (SDD §5.12 "schedule template"): a non-empty day
 * mask, a start that parses, a horizon inside the tenant's ceiling, and a
 * capacity the hull can carry.
 *
 * @param {State} s
 * @param {TemplateDraft} d
 * @param {{ serviceRule?: boolean }} [options] `serviceRule`: space several starts the way the booking service does (see `startTimesProblem`).
 */
export function templateProblem(s, d, { serviceRule = false } = {}) {
  const offering = lookup(s).resolvedOfferings.get(d.offeringId)
  if (!offering) return 'Choose the offering this schedule sells.'
  if (!d.name.trim()) return 'Give the schedule a name staff will recognise — “Weekend sunsets”.'
  if (!d.days.length) return 'Pick at least one day of the week.'
  if (d.anchor === 'fixed' && !CLOCK.test(d.time ?? '')) return 'Set the departure time — 00:00 (midnight) to 23:59.'
  if (d.anchor === 'sunset') {
    if (!Number.isInteger(d.offsetMinutes) || (d.offsetMinutes ?? -1) < 0 || (d.offsetMinutes ?? 0) > 360) {
      return 'Set how long before sunset it leaves — between 0 and 360 minutes.'
    }
    if (!departureCoordinates(offering)) {
      return `${offering.name} departs from ${offering.departurePoint.value}, which has no coordinates on file, so sunset can’t be worked out. Use a fixed time.`
    }
  }
  const variant = variantFor(offering.experience, d.variantId)
  if (offering.experience.variants.length && !variant) return 'Choose the variant it runs as.'
  if (d.anchor === 'fixed' && variant && d.time && !inStartBand(variant, d.time)) {
    return `${formatClock(d.time)} is outside the ${variant.label} start band (${startBandLabel(variant)}), so these departures couldn’t be sold online.`
  }
  if (d.capacity !== null) {
    if (!Number.isInteger(d.capacity) || d.capacity < 1) return 'Capacity is a whole number of guests, or blank to use the offering’s.'
    if (d.capacity > offering.capacity.ceiling) {
      return `${offering.yacht.name} is insured for ${offering.capacity.ceiling} guests. That limit has no override.`
    }
  }
  const max = s.workspace.scheduling.maxHorizonDays
  if (!Number.isInteger(d.horizonDays) || d.horizonDays < 1 || d.horizonDays > max) {
    return `Build between 1 and ${max} days ahead.`
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.validFrom)) return 'Set the first date it runs.'
  if (d.validTo && d.validTo < d.validFrom) return 'The last date can’t be before the first.'
  return startTimesProblem(offering, d, { serviceRule })
}

/** A local start, 00:00 to 23:59. Midnight is a time like any other; 24:00 isn't one. */
export const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/

/** @param {string} t "HH:MM" */
const minutesOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
/** @param {number} m minutes since midnight */
const clockOf = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/**
 * A schedule that leaves more than once a day (`moreTimes` beside `time`) is
 * one schedule per start, made together — all of them or none. Each start
 * has to leave the yacht time to come back, clear the guests off, turn round
 * and get ready again: the trip, then breakdown and turnaround, then the next
 * trip's setup — the same rule the booking service applies. The refusal names
 * the earliest start that works.
 *
 * Connected (`serviceRule`), the booking service takes setup and breakdown
 * from the tour type alone and the turnaround from the yacht or the tour
 * type, whichever is longer — the console's company defaults aren't on it —
 * so the check here is never stricter than the one it makes.
 *
 * @param {import('./offerings').Offering} offering
 * @param {TemplateDraft} d
 * @param {{ serviceRule?: boolean }} [options]
 */
export function startTimesProblem(offering, d, { serviceRule = false } = {}) {
  const more = d.moreTimes ?? []
  if (!more.length) return null
  if (d.anchor !== 'fixed') return 'Only a schedule at set times can leave more than once a day — a sunset departure leaves once.'
  const times = [d.time ?? '', ...more]
  if (times.some((t) => !CLOCK.test(t))) return 'Set every departure time — 00:00 (midnight) to 23:59.'
  const twice = times.find((t, i) => times.indexOf(t) !== i)
  if (twice) return `${formatClock(twice)} is in the list twice.`
  const variant = variantFor(offering.experience, d.variantId)
  const outside = variant ? times.find((t) => !inStartBand(variant, t)) : null
  if (variant && outside) return `${formatClock(outside)} is outside the ${variant.label} start band (${startBandLabel(variant)}), so those departures couldn’t be sold online.`
  const trip = tripMinutes(offering.experience, d.variantId)
  const x = offering.experience
  const b = serviceRule
    ? {
        setup: { minutes: x.setupMinutes ?? 0 },
        breakdown: { minutes: x.breakdownMinutes ?? 0 },
        turnaround: { minutes: Math.max(offering.yacht.buffers.turnaround.minutes, x.minTurnaroundMinutes ?? 0) },
      }
    : tripBuffers(offering.yacht, x)
  const ordered = [...times].sort()
  for (let i = 1; i < ordered.length; i++) {
    const earlier = ordered[i - 1]
    const ends = minutesOf(earlier) + trip
    const free = ends + b.breakdown.minutes + b.turnaround.minutes + b.setup.minutes
    if (minutesOf(ordered[i]) < free) {
      return free >= 24 * 60
        ? `${formatClock(ordered[i])} is too soon after the ${formatClock(earlier)} departure. That trip ends at ${formatClock(clockOf(ends))} and the yacht needs ${free - ends} more minutes to turn round, so nothing else fits that day.`
        : `${formatClock(ordered[i])} is too soon after the ${formatClock(earlier)} departure. That trip ends at ${formatClock(clockOf(ends))} and the yacht needs ${free - ends} more minutes to turn round, so the next start is ${formatClock(clockOf(free))} or later.`
    }
  }
  return null
}

/**
 * Whatever already holds the hull at that time, in words — or null.
 * Closed and cancelled slots don't hold it; another open departure does,
 * because a generator never puts one hull out twice (SDD §5.12 "produced
 * slots respect turnaround").
 *
 * @param {State} s
 * @param {import('./offerings').Offering} offering
 * @param {{ starts_at: string, ends_at: string }} trip
 * @param {string[]} ignoreSlotIds
 */
export function hullClash(s, offering, trip, ignoreSlotIds = []) {
  const { yacht } = offering
  const l = lookup(s)
  const mine = occupiedWindow(trip, offering.buffers)
  const date = localDate(trip.starts_at, yacht.timezone)
  const { slots, bookings } = onHullDay(s, yacht.id, date)
  const shared = offering.experience.mode === 'shared'
  for (const b of bookings) {
    if (!isLive(b)) continue
    if (shared && b.offeringId === offering.id && b.starts_at === trip.starts_at) continue
    const theirs = occupiedWindow(b, tripBuffers(yacht, l.experiences.get(b.experienceId)))
    if (mine.from < theirs.to && theirs.from < mine.to) {
      return `${b.id} (${formatTime(b.starts_at, b.timezone)}–${formatTime(b.ends_at, b.timezone)})`
    }
  }
  for (const sl of slots) {
    if (ignoreSlotIds.includes(sl.id) || sl.status !== 'open') continue
    const theirs = occupiedWindow(sl, tripBuffers(yacht, l.experiences.get(sl.experienceId)))
    if (mine.from < theirs.to && theirs.from < mine.to) {
      return `the ${formatTime(sl.starts_at, sl.timezone)} ${sl.label ?? l.experiences.get(sl.experienceId)?.name ?? 'departure'}`
    }
  }
  return null
}

/** Live bookings or holds on a slot — what a template must never overwrite. @param {State} s @param {Slot} slot */
function salesOn(s, slot) {
  const sold = s.bookings.filter((b) => isLive(b) && isOnSlot(slot, b)).length
  const held = activeHolds(s, slot.id).length
  return { sold, held, any: sold + held > 0 }
}

const OUTSIDE = {
  weekday: 'No longer one of its days',
  range: 'Outside its dates',
  season: 'Outside the operating season',
}

/**
 * @typedef {{
 *   date: string, time?: string, slot?: Slot, starts_at?: string, ends_at?: string,
 *   capacity?: number | null, reason?: string, changes?: string[],
 * }} PlanRow
 */

/**
 * The dry run (PRD Screen 13, §13.4): exactly what applying this template
 * would create, change, close, leave alone and skip — nothing is written.
 *
 * Built from tomorrow to the horizon (or the template's last date). A slot
 * that carries a booking or a hold is never changed or closed; it is listed
 * as kept, with why. A new departure is skipped, with the reason, when the
 * hull is blocked or already out at that time — including a sunset slot that
 * has drifted into another trip's turnaround.
 *
 * @param {State} s
 * @param {TemplateDraft} d
 * @param {string | null} [templateId] The template being edited, if any.
 */
export function previewGeneration(s, d, templateId = null) {
  const offering = lookup(s).resolvedOfferings.get(d.offeringId) ?? null
  /** @type {PlanRow[]} */ const create = []
  /** @type {PlanRow[]} */ const update = []
  /** @type {PlanRow[]} */ const keep = []
  /** @type {PlanRow[]} */ const skip = []
  /** @type {PlanRow[]} */ const close = []
  let unchanged = 0
  let outOfSeason = 0
  let suppressedCount = 0
  const today = s.workspace.today
  const from = addDays(today, 1) > d.validFrom ? addDays(today, 1) : d.validFrom
  const horizonEnd = addDays(today, d.horizonDays)
  const to = d.validTo && d.validTo < horizonEnd ? d.validTo : horizonEnd
  const empty = { offering, from, to, create, update, keep, skip, close, unchanged, outOfSeason, suppressed: null }
  if (!offering) return empty

  const { yacht, experience } = offering
  const tz = yacht.timezone
  const coordinates = departureCoordinates(offering)
  const minutes = tripMinutes(experience, d.variantId)
  const variant = variantFor(experience, d.variantId)

  // New departures stop while the hull or the product can't sell (SDD §4.10);
  // changes to the ones already made still go through.
  const suppressedReason =
    d.status === 'paused'
      ? 'The schedule is paused.'
      : yacht.status !== 'active'
        ? `${yacht.name} is ${statusPhrase(yacht.status)}.`
        : offering.status !== 'active'
          ? `${offering.name} is ${OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (offering.status)].toLowerCase()}.`
          : experience.status !== 'published'
            ? `${experience.name} isn’t published.`
            : null

  // A departure whose capacity staff changed by hand keeps it: only one still
  // following the template's old figure takes the new one.
  const before = templateId ? (s.scheduleTemplates.find((t) => t.id === templateId) ?? null) : null
  const followsTemplate = (/** @type {Slot} */ sl) => (sl.capacity ?? null) === (before?.capacity ?? null)

  /** @type {Map<string, Slot>} */
  const existing = new Map()
  if (templateId) {
    for (const sl of index(s).byTemplate.get(templateId) ?? []) {
      const date = localDate(sl.starts_at, sl.timezone)
      if (date >= from) existing.set(date, sl)
    }
  }

  for (let date = from; date <= to; date = addDays(date, 1)) {
    const outside = outsidePattern(d, offering.season, date)
    if (outside) {
      if (outside === 'season') outOfSeason += 1
      continue
    }
    const prev = existing.get(date) ?? null
    existing.delete(date)
    const dep = departureOn(d, date, { timezone: tz, coordinates, minutes })
    if (!dep.ok) {
      skip.push({ date, reason: dep.error })
      continue
    }
    if (variant && !inStartBand(variant, dep.time)) {
      skip.push({ date, time: dep.time, reason: `${formatClock(dep.time)} falls outside the ${variant.label} start band (${startBandLabel(variant)}).` })
      continue
    }

    if (prev) {
      if (prev.status === 'cancelled') {
        keep.push({ date, slot: prev, reason: 'Cancelled by staff — left cancelled.' })
        continue
      }
      /** @type {string[]} */
      const changes = []
      if (prev.starts_at !== dep.starts_at) changes.push(`${formatTime(prev.starts_at, prev.timezone)} → ${formatTime(dep.starts_at, tz)}`)
      else if (prev.ends_at !== dep.ends_at) changes.push(`returns ${formatTime(prev.ends_at, prev.timezone)} → ${formatTime(dep.ends_at, tz)}`)
      if ((prev.capacity ?? null) !== d.capacity && followsTemplate(prev)) {
        changes.push(`capacity ${prev.capacity ?? 'from the offering'} → ${d.capacity ?? 'from the offering'}`)
      }
      if ((prev.variantId ?? null) !== (d.variantId ?? null)) changes.push(`runs as ${variant?.label ?? 'the standard trip'}`)
      if (!changes.length) {
        unchanged += 1
        continue
      }
      const sales = salesOn(s, prev)
      if (sales.any) {
        keep.push({
          date,
          slot: prev,
          changes,
          reason: `${[sales.sold && `${sales.sold} booking${sales.sold === 1 ? '' : 's'}`, sales.held && `${sales.held} hold${sales.held === 1 ? '' : 's'}`].filter(Boolean).join(' and ')} on it — left at ${formatTime(prev.starts_at, prev.timezone)}.`,
        })
        continue
      }
      const clash = prev.starts_at !== dep.starts_at || prev.ends_at !== dep.ends_at ? hullClash(s, offering, dep, [prev.id]) : null
      if (clash) {
        keep.push({ date, slot: prev, changes, reason: `At ${formatTime(dep.starts_at, tz)} it would overlap ${clash}, including turnaround — left as it is.` })
        continue
      }
      update.push({
        date,
        slot: prev,
        time: dep.time,
        starts_at: dep.starts_at,
        ends_at: dep.ends_at,
        capacity: followsTemplate(prev) ? d.capacity : (prev.capacity ?? null),
        changes,
      })
      continue
    }

    if (suppressedReason) {
      suppressedCount += 1
      continue
    }
    const block = blockOn(s, yacht.id, date)
    if (block) {
      skip.push({
        date,
        time: dep.time,
        reason:
          block.type === 'maintenance'
            ? `${yacht.name} is blocked for maintenance (${block.record.reason}, ${windowLabel(block.record)}).`
            : `${block.record.name} — no sailing ${windowLabel(block.record)}.`,
      })
      continue
    }
    const clash = hullClash(s, offering, dep)
    if (clash) {
      skip.push({ date, time: dep.time, reason: `Would overlap ${clash}, including turnaround.` })
      continue
    }
    create.push({ date, time: dep.time, starts_at: dep.starts_at, ends_at: dep.ends_at })
  }

  // Departures the new pattern no longer makes. Past the horizon they are left
  // alone — the horizon says how far ahead to build, not which dates belong.
  for (const [date, prev] of existing) {
    const outside = outsidePattern(d, offering.season, date)
    if (!outside || prev.status !== 'open') continue
    if (date > to && outside !== 'range') continue
    const sales = salesOn(s, prev)
    if (sales.any) {
      keep.push({ date, slot: prev, reason: `${OUTSIDE[outside]}, but it has ${sales.sold ? `${sales.sold} booking${sales.sold === 1 ? '' : 's'}` : 'a hold'} — left open.` })
    } else {
      close.push({ date, slot: prev, reason: `${OUTSIDE[outside]}.` })
    }
  }

  const sortRows = (/** @type {PlanRow[]} */ rows) => rows.sort((a, b) => a.date.localeCompare(b.date))
  return {
    ...empty,
    create: sortRows(create),
    update: sortRows(update),
    keep: sortRows(keep),
    skip: sortRows(skip),
    close: sortRows(close),
    unchanged,
    outOfSeason,
    suppressed: suppressedReason && suppressedCount ? { reason: suppressedReason, count: suppressedCount } : null,
  }
}

/** @typedef {ReturnType<typeof previewGeneration>} GenerationPlan */

/**
 * What a draft's start works out to on a few dates across the season — the
 * builder shows it so a sunset anchor's drift is visible before saving.
 *
 * @param {import('./offerings').Offering} offering
 * @param {Pick<TemplateDraft, 'anchor'|'time'|'offsetMinutes'|'variantId'>} d
 * @param {string[]} dates
 */
export function departureSamples(offering, d, dates) {
  const coordinates = departureCoordinates(offering)
  const minutes = tripMinutes(offering.experience, d.variantId)
  return dates.map((date) => {
    const dep = departureOn(d, date, { timezone: offering.yacht.timezone, coordinates, minutes })
    return {
      date,
      departs: dep.ok ? formatTime(dep.starts_at, offering.yacht.timezone) : null,
      returns: dep.ok ? formatTime(dep.ends_at, offering.yacht.timezone) : null,
      sunset: dep.ok && dep.sunset ? formatTime(dep.sunset, offering.yacht.timezone) : null,
      zone: dep.ok ? zoneLabel(dep.starts_at, offering.yacht.timezone) : '',
    }
  })
}
