import { checkAvailability, lookup, termsFor } from '../../domain/bookings'
import { liveQuestions, permittedAddons, tripMinutes } from '../../domain/experiences'
import { noticeWords } from '../../domain/addons'
import { paymentSchedule } from '../../domain/pricing'
import { slotView } from '../../domain/calendar'
import { freeFor } from '../../domain/resources'
import { addDays, addMinutes, localDate, minutesBetween } from '../../domain/time'
import { extraMinutes, priceTrip } from '../../api/bookings'

/**
 * The booking widget's reading of the workspace (PRD §8): what a guest can
 * book online, which days and departures are open to them and why not, and
 * what their trip comes to. Everything is the console's own rules asked in
 * the customer's voice — `checkAvailability` with `online`, the one pricing
 * pipeline through `priceTrip` — so the widget can't sell what staff couldn't.
 *
 * @typedef {import('../../api/store').WorkspaceState} State
 * @typedef {{ adults: number, children: number, infants: number }} Party
 * @typedef {{
 *   experienceId: string,
 *   yachtId: string,
 *   month: string,
 *   date: string,
 *   slotId: string,
 *   party: Party,
 *   addons: Record<string, number>,
 *   answers: Record<string, string>,
 *   notes: string,
 *   promo: string,
 * }} CheckoutDraft
 */

/** The checkout's steps after the trip is chosen (PRD §21.1). */
export const STEPS = ['Date & party', 'Options', 'Price review', 'Guest details', 'Payment']

/** "1 hour", "90 minutes". @param {number} minutes */
const lengthWords = (minutes) => (minutes % 60 === 0 ? `${minutes / 60} hour${minutes === 60 ? '' : 's'}` : `${minutes} minutes`)

/** @param {Party} p */
export const partySize = (p) => p.adults + p.children + p.infants

/**
 * Experiences a guest can book online, each with the yachts that run it: a
 * published tour type sold online, on an active offering of a yacht in
 * service. The from-price is the lowest base rate among them.
 *
 * @param {State} s
 */
export function onlineCatalog(s) {
  const l = lookup(s)
  return s.experiences
    .filter((x) => x.status === 'published' && x.onlineBooking !== false)
    .map((x) => {
      const offerings = l.offeringList.filter((o) => o.experienceId === x.id && o.selling && o.price.amount)
      const yachts = offerings.map((o) => ({ offering: o, yacht: /** @type {NonNullable<ReturnType<typeof l.yachts.get>>} */ (l.yachts.get(o.yachtId)) }))
      const prices = offerings.map((o) => /** @type {import('../../domain/money').Money} */ (o.price.amount))
      const from = prices.length ? prices.reduce((a, b) => (b.amount_cents < a.amount_cents ? b : a)) : null
      return { experience: x, yachts, from }
    })
    .filter((c) => c.yachts.length > 0)
}

/** "2026-09" → the first and last day of that month. @param {string} month */
const monthRange = (month) => {
  const from = `${month}-01`
  return { from, to: addDays(addDays(from, 32).slice(0, 7) + '-01', -1) }
}

/**
 * One departure as the guest sees it: when, how many seats are left or that
 * the boat is theirs, the price from, and — when it can't be booked — the
 * reason in plain words.
 *
 * @param {State} s
 * @param {State['slots'][number]} slot
 * @param {{ guests: number, holdId?: string }} q
 */
function departureFor(s, slot, { guests, holdId }) {
  const v = slotView(s, slot)
  const check = checkAvailability(s, {
    yachtId: slot.yachtId,
    experienceId: slot.experienceId,
    variantId: slot.variantId,
    startsAt: slot.starts_at,
    guests: Math.max(1, guests),
    online: true,
    ignoreHolds: holdId ? [holdId] : [],
  })
  return {
    id: slot.id,
    slot,
    startsAt: slot.starts_at,
    timeLabel: v.timeLabel,
    endTimeLabel: v.endTimeLabel,
    zone: v.zone,
    shared: v.mode === 'shared',
    seatsLeft: v.remaining,
    price: v.price?.amount ?? null,
    ok: check.ok,
    code: check.code,
    reason: check.ok ? null : check.message,
  }
}

/** Refusals that are about room aboard — the party, or seats — rather than the day. */
const FULL = new Set(['CAPACITY_UNAVAILABLE', 'PARTY_SIZE_INVALID'])

/**
 * The open, future departures of an offering in a date range.
 *
 * @param {State} s
 * @param {string} offeringId
 * @param {{ from: string, to: string }} range
 */
function offeringSlots(s, offeringId, { from, to }) {
  return s.slots
    .filter((sl) => sl.offeringId === offeringId && sl.status === 'open' && sl.starts_at > s.workspace.now)
    .filter((sl) => {
      const d = localDate(sl.starts_at, sl.timezone)
      return d >= from && d <= to
    })
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
}

/**
 * Each day of a month for the calendar: whether a party this size could book
 * a departure that day (`open`), could but for room aboard (`full`), has
 * departures closed for another reason — too soon, the boat's away
 * (`closed`) — or has none (absent).
 *
 * @param {State} s
 * @param {{ offeringId: string, month: string, guests: number, holdId?: string }} q
 * @returns {Map<string, 'open' | 'full' | 'closed'>}
 */
export function monthAvailability(s, { offeringId, month, guests, holdId }) {
  const rank = { closed: 0, full: 1, open: 2 }
  /** @type {Map<string, 'open' | 'full' | 'closed'>} */
  const days = new Map()
  for (const slot of offeringSlots(s, offeringId, monthRange(month))) {
    const date = localDate(slot.starts_at, slot.timezone)
    const d = departureFor(s, slot, { guests, holdId })
    const kind = d.ok ? 'open' : d.code && FULL.has(d.code) ? 'full' : 'closed'
    const had = days.get(date)
    if (!had || rank[kind] > rank[had]) days.set(date, kind)
  }
  return days
}

/**
 * The departures on one day, soonest first.
 *
 * @param {State} s
 * @param {{ offeringId: string, date: string, guests: number, holdId?: string }} q
 */
export function departuresOn(s, { offeringId, date, guests, holdId }) {
  return offeringSlots(s, offeringId, { from: date, to: date }).map((slot) => departureFor(s, slot, { guests, holdId }))
}

/**
 * The first day from `from` with a departure this party could book, within
 * the experience's booking window — where the calendar opens.
 *
 * @param {State} s
 * @param {{ offeringId: string, from: string, guests: number, days?: number }} q
 */
export function firstOpenDate(s, { offeringId, from, guests, days = 120 }) {
  const slot = offeringSlots(s, offeringId, { from, to: addDays(from, days) }).find((sl) => departureFor(s, sl, { guests }).ok)
  return slot ? localDate(slot.starts_at, slot.timezone) : null
}

/**
 * Everything the checkout steps and the summary show for a draft: the add-ons
 * on offer with what limits each, the questions, whether the departure can
 * still be booked, the price and how it's paid.
 *
 * @param {State} s
 * @param {CheckoutDraft} d
 * @param {{ holdId?: string }} [options]
 */
export function evaluateCheckout(s, d, { holdId } = {}) {
  const l = lookup(s)
  const yacht = l.yachts.get(d.yachtId) ?? null
  const experience = l.experiences.get(d.experienceId) ?? null
  const offering = l.offeringList.find((o) => o.yachtId === d.yachtId && o.experienceId === d.experienceId) ?? null
  const slot = s.slots.find((sl) => sl.id === d.slotId) ?? null
  const guests = partySize(d.party)
  const startsAt = slot?.starts_at ?? null
  const minutesAhead = startsAt ? minutesBetween(s.workspace.now, startsAt) : 0
  const roughEnd = startsAt && experience ? addMinutes(startsAt, tripMinutes(experience, slot?.variantId ?? null)) : null

  const addonOptions = permittedAddons(s, experience).map(({ addon, price, required, preselected }) => {
    const locked = Boolean(startsAt && addon.leadMinutes > 0 && minutesAhead < addon.leadMinutes)
    const chosen = d.addons[addon.id] ?? (preselected ? 1 : 0)
    const resource = addon.resourceId ? s.resources.find((r) => r.id === addon.resourceId) : null
    const room = resource && startsAt && roughEnd && yacht ? freeFor(s, resource, { starts_at: startsAt, ends_at: roughEnd, timezone: yacht.timezone }) : null
    const packages = room ? Math.floor(room.free / (addon.unitsPer ?? 1)) : null
    return {
      addon: { ...addon, price },
      quantity: locked ? 0 : required ? Math.max(1, chosen) : chosen,
      required,
      locked,
      lockedReason: locked ? `Needs ${noticeWords(addon.leadMinutes)} notice` : null,
      most: Math.min(addon.maxQuantity || 1, packages ?? Infinity),
      left: room && resource ? `${packages} left for this trip` : null,
      soldOut: packages === 0,
      extends: addon.extendsMinutes > 0 ? `Adds ${lengthWords(addon.extendsMinutes)} to the trip` : null,
    }
  })
  const addons = addonOptions.filter((a) => a.quantity > 0).map((a) => ({ addonId: a.addon.id, quantity: a.quantity }))
  const extra = extraMinutes(s, addons)
  const questions = liveQuestions(experience).filter((q) => !q.perGuest)

  const availability =
    yacht && experience && slot
      ? checkAvailability(s, { yachtId: yacht.id, experienceId: experience.id, variantId: slot.variantId, startsAt: slot.starts_at, guests, extraMinutes: extra, online: true, addons, ignoreHolds: holdId ? [holdId] : [] })
      : { ok: false, code: null, message: 'Choose a departure.', notes: [] }

  const price =
    yacht && experience && slot && guests > 0
      ? priceTrip(s, { yachtId: yacht.id, experienceId: experience.id, variantId: slot.variantId, startsAt: slot.starts_at, guests, addons, discountCode: d.promo.trim() || null })
      : null
  const terms = yacht && experience ? termsFor(s, yacht.id, experience.id) : null
  const date = slot ? localDate(slot.starts_at, slot.timezone) : d.date
  const schedule = price && terms && date ? paymentSchedule({ total: price.total, deposit: terms.deposit, bookedOn: s.workspace.today, departureDate: date }) : []

  return {
    yacht,
    experience,
    offering,
    slot,
    departure: slot ? departureFor(s, slot, { guests, holdId }) : null,
    guests,
    startsAt,
    endsAt: startsAt && experience ? addMinutes(startsAt, tripMinutes(experience, slot?.variantId ?? null) + extra) : null,
    addonOptions,
    addons,
    questions,
    availability,
    price,
    promoProblem: price?.why.discounts.codeProblem ?? null,
    terms,
    schedule,
    dueNow: schedule[0] ?? null,
  }
}

/** @typedef {ReturnType<typeof evaluateCheckout>} CheckoutView */

/** What the add-on step still needs before going on: a required answer. @param {CheckoutView} v @param {Record<string, string>} answers */
export function missingAnswer(v, answers) {
  return v.questions.find((q) => q.required && !answers[q.id]?.trim()) ?? null
}

/** "2 adults, 1 child". @param {Party} p */
export function partyWords(p) {
  const part = (/** @type {number} */ n, /** @type {string} */ one, /** @type {string} */ many) => (n ? `${n} ${n === 1 ? one : many}` : '')
  return [part(p.adults, 'adult', 'adults'), part(p.children, 'child', 'children'), part(p.infants, 'infant', 'infants')].filter(Boolean).join(', ') || 'No guests'
}
