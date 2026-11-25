import { addMinutes, formatCalendarDate, formatTime, localDate } from './time'

/**
 * Resources (PRD §11.3 Screen 26, SDD §4.8): the scarce things a charter
 * needs that are neither the boat nor a person — a tender, paddleboards, the
 * guest slip, a van. Each has a quantity, may have units away for repair, and
 * is consumed in two ways:
 *  - **requirements** a tour type or offering declares ("1 tender per
 *    booking", "1 tackle set per guest"), mandatory or optional;
 *  - **add-ons** linked to a resource ("Paddleboard package" = 2 boards).
 *
 * A booking keeps what it was allocated (`booking.resources`). Availability is
 * the quantity, less units out of service that day, less the peak of what
 * other live bookings hold during the trip window plus the resource's own
 * turnaround — so four e-foils can't be sold five times on one afternoon.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['resources'][number]} Resource
 * @typedef {{ resourceId: string, quantity: number, per: 'booking'|'guest', mandatory: boolean }} ResourceRequirement
 * @typedef {{ resourceId: string, quantity: number, source: 'requirement'|'addon', ref: string | null, mandatory: boolean }} Allocation
 */

export const RESOURCE_KINDS = {
  tender: 'Tender',
  water_toy: 'Water toy',
  slip: 'Slip',
  vehicle: 'Vehicle',
  equipment: 'Equipment',
}

/** Bookings that hold their resources — the same set that holds a seat. */
const HOLDING = new Set(['held', 'pending_payment', 'confirmed', 'checked_in', 'in_progress'])

/**
 * The requirements that apply: the offering's own list if it set one, else
 * the tour type's.
 *
 * @param {{ resourceRequirements?: ResourceRequirement[] | null } | null | undefined} offering
 * @param {{ resourceRequirements?: ResourceRequirement[] } | null | undefined} experience
 */
export function requirementsFor(offering, experience) {
  return offering?.resourceRequirements ?? experience?.resourceRequirements ?? []
}

/**
 * What a trip consumes: its requirements, scaled per guest where they say so,
 * and the resources behind its add-ons.
 *
 * @param {{ addons: { id: string, resourceId?: string | null, unitsPer?: number }[] }} lib
 * @param {{ requirements: ResourceRequirement[], guests: number, addons: { addonId: string, quantity: number }[] }} trip
 * @returns {Allocation[]}
 */
export function demandFor(lib, { requirements, guests, addons }) {
  /** @type {Allocation[]} */
  const out = requirements.map((r) => ({
    resourceId: r.resourceId,
    quantity: r.per === 'guest' ? r.quantity * guests : r.quantity,
    source: /** @type {const} */ ('requirement'),
    ref: null,
    mandatory: r.mandatory,
  }))
  for (const a of addons) {
    const addon = lib.addons.find((x) => x.id === a.addonId)
    if (!addon?.resourceId || a.quantity < 1) continue
    out.push({ resourceId: addon.resourceId, quantity: a.quantity * (addon.unitsPer ?? 1), source: 'addon', ref: addon.id, mandatory: true })
  }
  return out.filter((x) => x.quantity > 0)
}

/**
 * Units away for repair on a date.
 *
 * @param {Resource} resource
 * @param {string} date
 */
export const outOn = (resource, date) =>
  resource.outOfService.filter((o) => o.from <= date && date <= o.to).reduce((n, o) => n + o.count, 0)

/** Usable units on a date. @param {Resource} resource @param {string} date */
export const usableOn = (resource, date) => (resource.status === 'active' ? Math.max(0, resource.quantity - outOn(resource, date)) : 0)

/**
 * The window a booking holds a resource for: the trip, plus the resource's
 * turnaround (charging, rinsing, the run back to the dock).
 *
 * @param {{ starts_at: string, ends_at: string }} trip
 * @param {Resource} resource
 */
export const holdWindow = (trip, resource) => ({ from: trip.starts_at, to: addMinutes(trip.ends_at, resource.bufferMinutes ?? 0) })

/**
 * How much of a resource other live bookings hold during a window — the peak,
 * not the sum, so two morning trips and one afternoon trip count as two.
 *
 * @param {{ bookings: State['bookings'] }} s
 * @param {Resource} resource
 * @param {{ from: string, to: string }} window
 * @param {string[]} [ignore] Booking ids left out (the one being changed).
 */
export function heldDuring(s, resource, window, ignore = []) {
  const holds = s.bookings
    .filter((b) => HOLDING.has(b.status) && !ignore.includes(b.id))
    .flatMap((b) =>
      (b.resources ?? [])
        .filter((r) => r.resourceId === resource.id)
        .map((r) => ({ booking: b, quantity: r.quantity, ...holdWindow(b, resource) })),
    )
    .filter((h) => h.from < window.to && window.from < h.to)
  if (!holds.length) return { peak: 0, holds }
  // The peak is reached at the start of one of the holds (or the window's start).
  const points = [window.from, ...holds.map((h) => h.from).filter((t) => t > window.from && t < window.to)]
  const peak = Math.max(...points.map((t) => holds.filter((h) => h.from <= t && t < h.to).reduce((n, h) => n + h.quantity, 0)))
  return { peak, holds }
}

/**
 * Units still free for a trip window.
 *
 * @param {{ bookings: State['bookings'] }} s
 * @param {Resource} resource
 * @param {{ starts_at: string, ends_at: string, timezone: string }} trip
 * @param {string[]} [ignore]
 */
export function freeFor(s, resource, trip, ignore = []) {
  const window = holdWindow(trip, resource)
  const usable = usableOn(resource, localDate(trip.starts_at, trip.timezone))
  const { peak } = heldDuring(s, resource, window, ignore)
  return { usable, held: peak, free: Math.max(0, usable - peak) }
}

/**
 * The first allocation a trip can't have, in words, or null when everything
 * fits: "Only 1 of 4 e-foils is free then — 2 are needed."
 *
 * @param {{ bookings: State['bookings'], resources: Resource[] }} s
 * @param {Allocation[]} demand
 * @param {{ starts_at: string, ends_at: string, timezone: string }} trip
 * @param {string[]} [ignore]
 */
export function shortfall(s, demand, trip, ignore = []) {
  /** @type {Map<string, number>} */
  const totals = new Map()
  for (const d of demand) totals.set(d.resourceId, (totals.get(d.resourceId) ?? 0) + d.quantity)
  for (const [resourceId, want] of totals) {
    const resource = s.resources.find((r) => r.id === resourceId)
    if (!resource) continue
    const { usable, free } = freeFor(s, resource, trip, ignore)
    if (want > free) {
      const out = resource.quantity - usable
      return {
        resource,
        want,
        free,
        message: `${free === 0 ? 'No' : `Only ${free} of ${resource.quantity}`} ${plural(resource, resource.quantity)} ${free === 1 ? 'is' : 'are'} free then${out > 0 ? ` (${out} out of service)` : ''} — ${want} ${want === 1 ? 'is' : 'are'} needed.`,
      }
    }
  }
  return null
}

/** "paddleboard" / "paddleboards". @param {Resource} r @param {number} n */
export function plural(r, n) {
  const unit = r.unit || r.name.toLowerCase()
  return n === 1 ? unit : unit.endsWith('s') ? unit : `${unit}s`
}

/**
 * Every window where live bookings already hold more than is usable — the
 * contention list (PRD Screen 26: "4 e-foils owned, 5 requested for Saturday
 * afternoon"). Each over-allocation is reported once per resource and day.
 *
 * @param {{ bookings: State['bookings'], resources: Resource[], workspace: { today: string, timezone: string } }} s
 */
export function contentions(s) {
  const today = s.workspace.today
  /** @type {{ resource: Resource, date: string, when: string, held: number, usable: number, bookingIds: string[] }[]} */
  const out = []
  for (const resource of s.resources.filter((r) => r.status === 'active')) {
    const seen = new Set()
    const live = s.bookings.filter((b) => HOLDING.has(b.status) && (b.resources ?? []).some((r) => r.resourceId === resource.id))
    for (const b of live) {
      const date = localDate(b.starts_at, b.timezone)
      if (date < today || seen.has(date)) continue
      const window = holdWindow(b, resource)
      const { peak, holds } = heldDuring(s, resource, window)
      const usable = usableOn(resource, date)
      if (peak > usable) {
        seen.add(date)
        out.push({
          resource,
          date,
          when: `${formatCalendarDate(date, 'weekday')} from ${formatTime(holds.map((h) => h.from).sort()[0], b.timezone)}`,
          held: peak,
          usable,
          bookingIds: [...new Set(holds.map((h) => h.booking.id))],
        })
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Tour types, offerings and add-ons that consume a resource — "used by".
 *
 * @param {Pick<State, 'experiences' | 'offerings' | 'addons'>} s
 * @param {string} resourceId
 */
export function resourceUsers(s, resourceId) {
  return {
    experiences: s.experiences.filter((x) => (x.resourceRequirements ?? []).some((r) => r.resourceId === resourceId)),
    offerings: s.offerings.filter((o) => (o.resourceRequirements ?? []).some((r) => r.resourceId === resourceId)),
    addons: s.addons.filter((a) => a.resourceId === resourceId),
  }
}

/** "1 per booking", "1 per guest · optional". @param {ResourceRequirement} r @param {Resource | undefined} resource */
export function requirementLabel(r, resource) {
  const unit = resource ? plural(resource, r.quantity) : 'units'
  return `${r.quantity} ${unit} per ${r.per === 'guest' ? 'guest' : 'booking'}${r.mandatory ? '' : ' · optional'}`
}

/**
 * The most units in use at once across overlapping departures — each holds
 * its quantity from start to end. A departure ending as another starts
 * doesn't overlap it.
 *
 * @param {{ startsAt: string, endsAt: string, quantity: number }[]} departures
 */
export function peakInUse(departures) {
  const edges = departures
    .flatMap((d) => [/** @type {const} */ ([d.startsAt, d.quantity]), /** @type {const} */ ([d.endsAt, -d.quantity])])
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1])
  let now = 0
  let peak = 0
  for (const [, change] of edges) {
    now += change
    peak = Math.max(peak, now)
  }
  return peak
}
