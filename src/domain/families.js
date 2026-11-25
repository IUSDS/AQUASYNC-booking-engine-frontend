import { money } from './money'

/**
 * The nine charter experience families (SDD §5.3, PRD §11.3 Screen 6).
 *
 * None of them is a special case in code — each is a starting configuration
 * of the same tour type. Creating an experience "from" a family copies these
 * values into a draft, which the operator then edits; nothing links back, so
 * changing a family later never changes a tenant's product.
 *
 * Add-on ids are suggestions: only the ones the tenant actually sells are
 * copied across.
 *
 * @typedef {'private_charter'|'shared_tour'|'sunset'|'half_day'|'full_day'|'fishing'|'corporate'|'wedding'|'custom'} Family
 */

/** @param {string} id @param {string} label @param {number} minutes @param {Partial<{ startFrom: string, startTo: string, priceModifierPercent: number, minGuests: number }>} [extra] */
const variant = (id, label, minutes, extra = {}) => ({
  id,
  label,
  durationMinutes: minutes,
  startFrom: extra.startFrom ?? null,
  startTo: extra.startTo ?? null,
  priceModifierPercent: extra.priceModifierPercent ?? 0,
  minGuests: extra.minGuests ?? null,
})

const EMERGENCY = { id: 'emergency', label: 'Emergency contact (name and phone)', type: 'text', required: true, perGuest: false }
const DIETARY = { id: 'dietary', label: 'Dietary requirements', type: 'text', required: false, perGuest: true }
const SWIMMERS = { id: 'swimmers', label: 'Will anyone be swimming?', type: 'yes_no', required: false, perGuest: false }
const OCCASION = {
  id: 'occasion',
  label: 'Are you celebrating anything?',
  type: 'choice',
  options: ['Nothing in particular', 'Birthday', 'Anniversary', 'Proposal', 'Wedding', 'Corporate'],
  required: false,
  perGuest: false,
}

/**
 * @type {Record<Family, {
 *   label: string, blurb: string,
 *   template: Omit<import('./experiences').ExperienceTemplate, 'name'>,
 * }>}
 */
export const FAMILIES = {
  private_charter: {
    label: 'Private charter',
    blurb: 'The whole vessel for one party, sold by the length of the window.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 240, defaultCapacity: 12, defaultPrice: money(200000),
      variants: [variant('three', '3 hours', 180, { priceModifierPercent: -20 }), variant('four', '4 hours', 240), variant('six', '6 hours', 360, { priceModifierPercent: 40 })],
      crewRequirements: [{ role: 'Mate', count: 1, aboveGuests: 12, aboveMinutes: null }],
      addons: ['paddleboards', 'picnic', 'champagne', 'photographer', 'extra-hour'],
      questions: [EMERGENCY, OCCASION, DIETARY, SWIMMERS],
      bookingWindowDays: 365, cutoffMinutes: 1440, onlineBooking: true, cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    },
  },
  shared_tour: {
    label: 'Shared tour',
    blurb: 'Seats on a scheduled departure, sold to separate parties.',
    template: {
      mode: 'shared', basis: 'per_person', durationMinutes: 120, defaultCapacity: 20, defaultPrice: money(9500),
      variants: [],
      crewRequirements: [],
      addons: ['photographer'],
      questions: [EMERGENCY, SWIMMERS],
      bookingWindowDays: 90, cutoffMinutes: 120, onlineBooking: true, cancellationPolicyId: 'flexible', depositPolicyId: 'pay-in-full', weatherPolicyId: 'same-day',
    },
  },
  sunset: {
    label: 'Sunset cruise',
    blurb: 'A premium departure timed to the sunset, private or shared.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 120, defaultCapacity: 12, defaultPrice: money(160000),
      variants: [],
      crewRequirements: [],
      addons: ['champagne', 'photographer'],
      questions: [EMERGENCY, OCCASION, DIETARY],
      bookingWindowDays: 120, cutoffMinutes: 240, onlineBooking: true, cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    },
  },
  half_day: {
    label: 'Half-day charter',
    blurb: 'Four private hours, morning or afternoon — two a day per hull.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 240, defaultCapacity: 12, defaultPrice: money(190000),
      variants: [
        variant('morning', 'Morning', 240, { startFrom: '08:00', startTo: '10:30' }),
        variant('afternoon', 'Afternoon', 240, { startFrom: '13:00', startTo: '15:30', priceModifierPercent: 10 }),
      ],
      crewRequirements: [],
      addons: ['paddleboards', 'picnic', 'extra-hour'],
      questions: [EMERGENCY, DIETARY, SWIMMERS],
      bookingWindowDays: 180, cutoffMinutes: 1440, onlineBooking: true, cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    },
  },
  full_day: {
    label: 'Full-day charter',
    blurb: 'Six to eight hours with a destination and lunch — one per hull per day.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 480, defaultCapacity: 12, defaultPrice: money(360000),
      variants: [variant('six', '6 hours', 360), variant('eight', '8 hours', 480, { priceModifierPercent: 25 })],
      crewRequirements: [{ role: 'Mate', count: 1, aboveGuests: null, aboveMinutes: null }],
      addons: ['picnic', 'paddleboards', 'photographer'],
      questions: [EMERGENCY, DIETARY, SWIMMERS],
      bookingWindowDays: 180, cutoffMinutes: 2880, onlineBooking: true, cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
      minTurnaroundMinutes: 60,
    },
  },
  fishing: {
    label: 'Fishing charter',
    blurb: 'Defined by species, water and gear. Only suitable hulls can run it.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 240, defaultCapacity: 6, defaultPrice: money(85000),
      variants: [
        variant('inshore', 'Inshore · 4 hours', 240, { startFrom: '06:00', startTo: '09:00' }),
        variant('nearshore', 'Nearshore · 6 hours', 360, { startFrom: '05:30', startTo: '08:00', priceModifierPercent: 45 }),
      ],
      crewRequirements: [{ role: 'Mate', count: 1, aboveGuests: null, aboveMinutes: 300 }],
      addons: ['photographer'],
      questions: [
        EMERGENCY,
        { id: 'licence', label: 'Fishing licence', type: 'choice', options: ['I have one', 'Please arrange one', 'Not sure'], required: true, perGuest: true },
      ],
      bookingWindowDays: 90, cutoffMinutes: 720, onlineBooking: true, cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
      eligibleCategories: ['Sportfish', 'Motor yacht'],
    },
  },
  corporate: {
    label: 'Corporate event',
    blurb: 'Team days and client hosting, usually quoted and invoiced.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 240, defaultCapacity: 12, defaultPrice: money(280000),
      variants: [],
      crewRequirements: [{ role: 'Host', count: 1, aboveGuests: null, aboveMinutes: null }],
      addons: ['champagne', 'photographer', 'picnic'],
      questions: [
        EMERGENCY,
        { id: 'po', label: 'Purchase order reference', type: 'text', required: false, perGuest: false },
        { id: 'headcount', label: 'Expected headcount', type: 'number', required: true, perGuest: false },
      ],
      bookingWindowDays: 365, cutoffMinutes: 4320, onlineBooking: false, cancellationPolicyId: 'event', depositPolicyId: 'event-stages', weatherPolicyId: 'event-weather',
    },
  },
  wedding: {
    label: 'Wedding charter',
    blurb: 'Ceremony and reception afloat, booked months ahead, with long setup.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 300, defaultCapacity: 12, defaultPrice: money(450000),
      variants: [],
      crewRequirements: [
        { role: 'Mate', count: 1, aboveGuests: null, aboveMinutes: null },
        { role: 'Host', count: 1, aboveGuests: null, aboveMinutes: null },
      ],
      addons: ['champagne', 'photographer'],
      questions: [EMERGENCY, DIETARY, { id: 'ceremony', label: 'Ceremony time', type: 'text', required: false, perGuest: false }],
      bookingWindowDays: 540, cutoffMinutes: 10080, onlineBooking: false, cancellationPolicyId: 'event', depositPolicyId: 'event-stages', weatherPolicyId: 'event-weather',
      setupMinutes: 90, breakdownMinutes: 60,
    },
  },
  custom: {
    label: 'Custom yacht experience',
    blurb: 'The escape hatch — photo shoots, ceremonies, anything bespoke. Staff-quoted.',
    template: {
      mode: 'exclusive', basis: 'per_charter', durationMinutes: 240, defaultCapacity: 12, defaultPrice: null,
      variants: [],
      crewRequirements: [],
      addons: [],
      questions: [EMERGENCY],
      bookingWindowDays: 730, cutoffMinutes: 2880, onlineBooking: false, cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    },
  },
}

/** @param {string} family */
export const familyLabel = (family) =>
  FAMILIES[/** @type {Family} */ (family)]?.label ??
  // A family the booking service was given that isn't one of the nine reads as written: "sailing" → "Sailing".
  (family ? family.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Custom')
