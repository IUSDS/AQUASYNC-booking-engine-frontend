import { statusPhrase } from './yachts'
import { noticeWords } from './addons'

/**
 * Availability reason codes (PRD §7.4).
 *
 * The availability engine answers in machine codes; design owns the words.
 * Every code has two renderings — a soft one for customers and a precise one for
 * staff — and no screen ever shows the code itself.
 *
 * Staff messages take the context the check produced, so they can say which
 * booking collided or how many seats remain instead of a generic "unavailable".
 *
 * @typedef {'CAPACITY_UNAVAILABLE'|'VESSEL_UNAVAILABLE'|'VESSEL_IN_MAINTENANCE'
 *   |'PAST_CUTOFF'|'TOO_FAR_AHEAD'|'PARTY_SIZE_INVALID'|'CREW_UNAVAILABLE'
 *   |'ADDON_LEAD_TIME'|'RESOURCE_UNAVAILABLE'|'QUOTE_EXPIRED'|'PRICE_CHANGED'
 *   |'SLOT_CLOSED'|'BLACKED_OUT'|'OUT_OF_SEASON'|'PRODUCT_UNAVAILABLE'} ReasonCode
 *
 * @typedef {{
 *   remaining?: number,
 *   ceiling?: number,
 *   conflict?: string,
 *   window?: string,
 *   addon?: string,
 *   leadMinutes?: number,
 *   status?: string,
 *   detail?: string,
 *   min?: number,
 *   max?: number,
 *   why?: string,
 *   role?: string,
 * }} ReasonContext
 */

/** @type {Record<ReasonCode, { customer: string, staff: (ctx: ReasonContext) => string }>} */
const REASONS = {
  CAPACITY_UNAVAILABLE: {
    customer: 'This departure is full. Here are the nearest available times.',
    staff: (c) =>
      c.remaining === undefined
        ? 'No capacity left on this departure.'
        : `Only ${c.remaining} seat${c.remaining === 1 ? '' : 's'} left on this departure.`,
  },
  VESSEL_UNAVAILABLE: {
    customer: 'This yacht is already reserved at that time.',
    staff: (c) =>
      c.status
        ? `The yacht is ${statusPhrase(c.status)} and not taking bookings.`
        : c.conflict
          ? `Overlaps ${c.conflict}, including setup, breakdown and turnaround.`
          : 'The yacht is reserved at this time, including turnaround.',
  },
  VESSEL_IN_MAINTENANCE: {
    customer: 'This yacht isn’t available on that date.',
    staff: (c) => `The yacht is blocked for maintenance${c.window ? ` (${c.window})` : ''}.`,
  },
  PAST_CUTOFF: {
    customer: 'Bookings for this departure have closed.',
    staff: () => 'The departure time has passed or is inside the booking cutoff.',
  },
  TOO_FAR_AHEAD: {
    customer: 'We aren’t taking bookings that far ahead yet.',
    staff: () => 'The date is beyond the experience’s booking horizon.',
  },
  PARTY_SIZE_INVALID: {
    customer: 'That party size isn’t available for this experience.',
    staff: (c) =>
      c.min && c.min > 1
        ? `This trip needs at least ${c.min} guests${c.max ? ` and takes up to ${c.max}` : ''}.`
        : c.max
          ? `This trip takes up to ${c.max} guests.${c.why ? ` ${c.why}` : ''}`
          : c.ceiling
            ? `Party exceeds the insured limit of ${c.ceiling} guests.`
            : 'Party size is outside the allowed range.',
  },
  CREW_UNAVAILABLE: {
    customer: 'This time isn’t available. Please choose another.',
    staff: (c) =>
      c.role
        ? `${c.max && c.max > 1 ? `${c.max} ${c.role.toLowerCase()}s are needed and ${c.remaining ? `only ${c.remaining} is` : 'none are'}` : `No ${c.role.toLowerCase()} is`} free, qualified on this yacht and certified for this trip.`
        : 'No qualified captain is available for this departure.',
  },
  ADDON_LEAD_TIME: {
    customer: 'This extra needs more notice.',
    staff: (c) => `${c.addon ?? 'This add-on'} needs ${noticeWords(c.leadMinutes ?? 1440)} notice.`,
  },
  RESOURCE_UNAVAILABLE: {
    customer: 'This extra is sold out for that time.',
    staff: (c) => c.detail ?? `${c.addon ?? 'The resource'} is fully allocated for this window.`,
  },
  QUOTE_EXPIRED: {
    customer: 'This quote has expired. Request an updated quote.',
    staff: () => 'The quote passed its expiry date. Re-quote to refresh price and availability.',
  },
  PRICE_CHANGED: {
    customer: 'The price has changed since your quote.',
    staff: () => 'The resolved price differs from the quoted price.',
  },
  SLOT_CLOSED: {
    customer: 'This departure isn’t available.',
    staff: (c) => c.detail ?? 'The slot is closed.',
  },
  BLACKED_OUT: {
    customer: 'We aren’t sailing on that date.',
    staff: (c) => `The date is blacked out${c.window ? ` (${c.window})` : ''}.`,
  },
  OUT_OF_SEASON: {
    customer: 'This experience isn’t running on that date.',
    staff: (c) => `The date is outside the offering’s operating season${c.window ? ` (${c.window})` : ''}.`,
  },
  PRODUCT_UNAVAILABLE: {
    customer: 'This experience isn’t available on this yacht.',
    staff: (c) => c.detail ?? 'The offering is not active.',
  },
}

/**
 * @param {ReasonCode} code
 * @param {'customer'|'staff'} audience
 * @param {ReasonContext} [context]
 */
export function reasonMessage(code, audience, context = {}) {
  const reason = REASONS[code]
  if (!reason) return 'This isn’t available.'
  return audience === 'customer' ? reason.customer : reason.staff(context)
}
