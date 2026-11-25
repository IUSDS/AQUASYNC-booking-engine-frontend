import { checkAvailability, lookup, offeringFor, termsFor } from '../../../domain/bookings'
import { permittedAddons, tripMinutes, variantFor } from '../../../domain/experiences'
import { reasonMessage } from '../../../domain/reasons'
import { noticeWords } from '../../../domain/addons'
import { addMinutes, localDate, localTime, minutesBetween, zonedInstant } from '../../../domain/time'
import { priceTrip } from '../../../api/bookings'
import { freeFor, plural } from '../../../domain/resources'
import { CONNECTED } from '../../../api/source'

/**
 * The trip being put together in the quote composer or the manual booking
 * form, and everything derived from it: the offering it resolves to, the
 * instant it starts, the add-ons that are still possible, availability, price
 * and the terms it would be sold under.
 *
 * @typedef {{
 *   yachtId: string,
 *   experienceId: string,
 *   variantId: string | null,
 *   date: string,
 *   time: string,
 *   party: { adults: number, children: number, infants: number },
 *   addons: Record<string, number>,
 * }} TripDraft
 *
 * @typedef {import('../../../api/store').WorkspaceState} State
 */

/**
 * A draft that starts from an existing booking.
 *
 * @param {State['bookings'][number]} b
 * @returns {TripDraft}
 */
export function draftFromBooking(b) {
  return {
    yachtId: b.yachtId,
    experienceId: b.experienceId,
    variantId: b.variantId ?? null,
    date: localDate(b.starts_at, b.timezone),
    time: localTime(b.starts_at, b.timezone),
    party: { ...b.party },
    addons: Object.fromEntries(b.addons.map((a) => [a.addonId, a.quantity])),
  }
}

/**
 * The new-booking form, filled in from a quote, to price it again — the
 * booking service's quotes can't be changed, so a new price is a new quote.
 *
 * @param {{ yachtId: string, experienceId: string, variantId?: string | null, customerId: string, starts_at: string, timezone: string, guests: unknown[], api?: { timeKnown?: boolean } }} b
 */
export function requoteLink(b) {
  const params = new URLSearchParams({
    yacht: b.yachtId,
    experience: b.experienceId,
    date: localDate(b.starts_at, b.timezone),
    ...(b.api?.timeKnown === false ? {} : { time: localTime(b.starts_at, b.timezone) }),
    ...(b.variantId ? { variant: b.variantId } : {}),
    ...(b.customerId ? { customer: b.customerId } : {}),
    party: String(b.guests.length),
    settlement: 'quote',
  })
  return `/bookings/new?${params}`
}

/**
 * Experiences this yacht sells right now — only an active offering of a
 * published experience is sellable.
 *
 * @param {State} s
 * @param {string} yachtId
 */
export function experiencesFor(s, yachtId) {
  return lookup(s)
    .offeringList.filter((o) => o.yachtId === yachtId && o.status === 'active' && o.experience.status === 'published')
    .map((o) => o.experience)
}

/**
 * @param {State} s
 * @param {TripDraft} d
 * @param {{
 *   ignore?: string[],
 *   custom?: { label: string, amount_cents: number, reason: string }[],
 *   gratuityPercent?: number,
 *   customerId?: string | null,
 *   discountCode?: string | null,
 *   creditCode?: string | null,
 * }} [options]
 */
export function evaluateTrip(s, d, { ignore = [], custom = [], gratuityPercent = 0, customerId = null, discountCode = null, creditCode = null } = {}) {
  const l = lookup(s)
  const yacht = l.yachts.get(d.yachtId)
  const experience = l.experiences.get(d.experienceId)
  const offering = offeringFor(s, d.yachtId, d.experienceId)
  const variant = experience ? variantFor(experience, d.variantId) : null
  const guests = d.party.adults + d.party.children + d.party.infants
  const valid = Boolean(yacht && experience && d.date && d.time)
  const startsAt = valid ? zonedInstant(d.date, d.time, yacht.timezone) : null
  const minutesAhead = startsAt ? minutesBetween(s.workspace.now, startsAt) : 0

  // An add-on backed by a resource says how many are free for this trip.
  const roughEnd = startsAt && experience ? addMinutes(startsAt, tripMinutes(experience, variant?.id ?? null)) : null
  const addonOptions = permittedAddons(s, experience).map(({ addon, price, required, preselected, overridden }) => {
    const locked = Boolean(startsAt && addon.leadMinutes > 0 && minutesAhead < addon.leadMinutes)
    // One the tour type ticks to start with is on the booking until someone sets it to none.
    const chosen = d.addons[addon.id] ?? (preselected ? 1 : 0)
    const resource = addon.resourceId ? s.resources.find((r) => r.id === addon.resourceId) : null
    const room = resource && startsAt && roughEnd && yacht ? freeFor(s, resource, { starts_at: startsAt, ends_at: roughEnd, timezone: yacht.timezone }, ignore) : null
    return {
      addon: { ...addon, price },
      quantity: required ? Math.max(1, chosen) : chosen,
      required,
      overridden,
      locked,
      lockedReason: locked ? reasonMessage('ADDON_LEAD_TIME', 'staff', { addon: addon.name, leadMinutes: addon.leadMinutes }) : null,
      stock: resource && room ? { free: room.free, packages: Math.floor(room.free / (addon.unitsPer ?? 1)), label: `${room.free} ${plural(resource, room.free)} free then` } : null,
    }
  })
  const addons = addonOptions
    .filter((a) => a.quantity > 0 && !a.locked)
    .map((a) => ({ addonId: a.addon.id, quantity: a.quantity }))
  const extraMinutes = addons.reduce((m, a) => m + (l.addons.get(a.addonId)?.extendsMinutes ?? 0) * a.quantity, 0)
  const requiredLate = addonOptions.find((a) => a.required && a.locked)

  /** @type {ReturnType<typeof checkAvailability>} */
  let availability = valid
    ? checkAvailability(s, { yachtId: d.yachtId, experienceId: d.experienceId, variantId: variant?.id ?? null, startsAt, guests, extraMinutes, ignore, addons })
    : { ok: false, code: null, message: 'Choose a yacht, experience, date and time.', notes: [] }
  if (availability.ok && requiredLate) {
    availability = {
      ok: false,
      code: 'ADDON_LEAD_TIME',
      message: `${experience?.name} includes ${requiredLate.addon.name}, which needs ${noticeWords(requiredLate.addon.leadMinutes)} notice.`,
      notes: [],
    }
  }
  // Connected, the booking service prices the trip, and the form shows its answer — or why it can't.
  if (availability.ok && offering && !offering.price.amount && !CONNECTED) {
    availability = { ok: false, code: null, message: `${offering.name} has no price yet — set one on the offering.`, notes: [] }
  }

  const price =
    valid && guests > 0
      ? priceTrip(s, { yachtId: d.yachtId, experienceId: d.experienceId, variantId: variant?.id ?? null, startsAt, guests, addons, custom, gratuityPercent, customerId, discountCode, creditCode })
      : null

  return {
    yacht,
    experience,
    offering,
    variant,
    guests,
    startsAt,
    endsAt: startsAt && experience ? addMinutes(startsAt, tripMinutes(experience, variant?.id ?? null) + extraMinutes) : null,
    addonOptions,
    addons,
    availability,
    price,
    terms: yacht && experience ? termsFor(s, yacht.id, experience.id) : null,
  }
}
