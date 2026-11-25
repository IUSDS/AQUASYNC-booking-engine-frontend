import { clockNow, commit, getState, newId, updateBooking } from './store'
import { actorName, entry, fail } from './audit'
import { money, formatMoney } from '../domain/money'
import { paymentSchedule, totalOf } from '../domain/pricing'
import { creditUse, discountIdsOf, priceSnapshot, quoteTrip } from '../domain/quote'
import { refundPreview } from '../domain/policy'
import {
  CHANNELS,
  contactOf,
  isCaptured,
  amountCaptured,
  amountPaid,
  checkAvailability,
  crewEligibility,
  daysBeforeDeparture,
  lookup,
  nextReference,
  offeringFor,
  outstanding,
  scheduleLines,
  termsFor,
} from '../domain/bookings'
import { addDays, addMinutes, localDate, minutesBetween, zonedInstant } from '../domain/time'
import { flagCause } from '../domain/fleet'
import { liveQuestions, permittedAddons, tripAddons, tripMinutes, variantFor } from '../domain/experiences'
import { noticeWords } from '../domain/addons'
import { slotFor } from '../domain/slots'
import { demandFor, requirementsFor, shortfall } from '../domain/resources'
import { currentVersions } from '../domain/documents'

/**
 * Booking actions.
 *
 * Shaped like the endpoints that will replace them: each takes an id and a
 * payload, validates, applies the change, and answers `{ ok: true }` or
 * `{ ok: false, error }` with a sentence fit to show the person who asked.
 *
 * Every action writes an audit entry naming the actor and, where the PRD
 * requires one, the reason (§23.6). Nothing here cancels, deletes or releases
 * anything as a side effect of something else (§4 Principle 5).
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {{ ok: true, id?: string } | { ok: false, error: string }} Result
 */

/* ---------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------- */

/** @param {string} id */
function find(id) {
  return getState().bookings.find((b) => b.id === id)
}

/**
 * Price a trip from its ingredients, the same way checkout will (SDD §5.5–5.6):
 * the departure's own price or the rate card in force, the variant's length
 * and modifier, the add-ons the experience permits — required ones always
 * included — then fees, taxes, discounts and any credit.
 *
 * `pin`, `discountIds` and `creditApplied` re-price a booking already made
 * (a bigger party, a new date) on the terms it was sold under, rather than
 * whatever has been published or redeemed since.
 *
 * Returns null when the pairing has no resolvable price.
 *
 * @param {State} s
 * @param {{
 *   yachtId: string, experienceId: string, variantId?: string | null, startsAt: string, guests: number,
 *   addons?: { addonId: string, quantity: number }[],
 *   custom?: { label: string, amount_cents: number, reason: string }[],
 *   gratuityPercent?: number,
 *   bookedOn?: string,
 *   customerId?: string | null,
 *   discountCode?: string | null,
 *   creditCode?: string | null,
 *   pin?: { cardId: string | null } | null,
 *   discountIds?: string[] | null,
 *   creditApplied?: { creditId: string, amount: import('../domain/money').Money } | null,
 * }} input
 */
export function priceTrip(s, { yachtId, experienceId, variantId = null, startsAt, guests, addons = [], custom = [], gratuityPercent = 0, bookedOn, customerId = null, discountCode = null, creditCode = null, pin = null, discountIds = null, creditApplied = null }) {
  const l = lookup(s)
  const yacht = l.yachts.get(yachtId)
  const experience = l.experiences.get(experienceId)
  const offering = offeringFor(s, yachtId, experienceId)
  if (!yacht || !experience || !offering) return null
  const slot = slotFor(s, offering.id, startsAt)
  return quoteTrip(s, {
    offeringId: offering.id,
    experience,
    base: offering.price.amount,
    slotPrice: slot?.priceOverride ?? null,
    variant: variantFor(experience, variantId),
    durationMinutes: tripMinutes(experience, variantId),
    date: localDate(startsAt, yacht.timezone),
    bookedOn: bookedOn ?? s.workspace.today,
    guests,
    addons: tripAddons(s, experience, addons).map((a) => ({ addon: a.addon, quantity: a.quantity })),
    custom,
    gratuityPercent,
    customerId,
    discountCode,
    creditCode,
    today: s.workspace.today,
    pin,
    discountIds,
    creditApplied,
  })
}

/**
 * A booking re-priced for a different party size, on the terms it was sold
 * under: the same rate card, discounts and credit, as of the day it was
 * booked — never whatever has been published since.
 *
 * @param {State} s
 * @param {Booking} b
 * @param {number} guests
 */
export function priceForParty(s, b, guests) {
  return priceTrip(s, {
    yachtId: b.yachtId,
    experienceId: b.experienceId,
    variantId: b.variantId,
    startsAt: b.starts_at,
    guests,
    addons: b.addons,
    custom: b.custom,
    gratuityPercent: b.gratuityPercent,
    bookedOn: localDate(b.bookedAt, b.timezone),
    customerId: b.customerId,
    pin: b.price.rate ? { cardId: b.price.rate.cardId } : null,
    discountIds: discountIdsOf(b.price),
    creditApplied: creditUse(b.price),
  })
}

/**
 * Record what a booking drew from a credit — or put it back — on the
 * credit's own ledger.
 *
 * @param {State} st
 * @param {string} bookingId
 * @param {{ creditId: string, amount: import('../domain/money').Money } | null} use
 * @param {'redeem'|'restore'} [how]
 * @param {string} [why] Said on the credit's history when something is put back.
 * @returns {State['credits']}
 */
function ledger(st, bookingId, use, how = 'redeem', why = '') {
  if (!use) return st.credits
  return st.credits.map((c) =>
    c.id !== use.creditId
      ? c
      : {
          ...c,
          redemptions: [
            ...c.redemptions,
            {
              id: newId(`${c.id}-r`),
              bookingId,
              at: clockNow(),
              amount: how === 'redeem' ? use.amount : money(-use.amount.amount_cents, use.amount.currency),
            },
          ],
          audit: [
            ...c.audit,
            entry(
              st,
              how === 'redeem'
                ? `Redeemed on ${bookingId} · ${formatMoney(use.amount, { cents: true })}`
                : `Restored from ${bookingId} · ${formatMoney(use.amount, { cents: true })}${why ? ` — ${why}` : ''}`,
            ),
          ],
        },
  )
}

/**
 * When a change re-prices a booking that a credit pays towards — a new date, a
 * smaller party — and the new price needs less of it, the rest goes back on
 * the credit. (It never draws more than it first did.)
 *
 * @param {State} st
 * @param {string} bookingId The booking that now holds the credit line.
 * @param {{ lines: { kind: string, ref?: string, amount: import('../domain/money').Money }[] }} before
 * @param {{ lines: { kind: string, ref?: string, amount: import('../domain/money').Money }[] }} after
 * @param {string} why
 */
function settleCredit(st, bookingId, before, after, why) {
  const was = creditUse(before)
  if (!was) return { credits: st.credits, returned: null }
  const now = creditUse(after)?.amount.amount_cents ?? 0
  const back = was.amount.amount_cents - now
  if (back <= 0) return { credits: st.credits, returned: null }
  const returned = { creditId: was.creditId, amount: money(back, was.amount.currency) }
  return { credits: ledger(st, bookingId, returned, 'restore', why), returned }
}

/**
 * What a booking is allocated: its requirements at this party size and the
 * resources behind its add-ons (SDD §4.8). Kept on the booking, so a later
 * change to a tour type's requirements doesn't move stock under a trip
 * already sold.
 *
 * @param {State} s
 * @param {{ yachtId: string, experienceId: string, guests: number, addons: { addonId: string, quantity: number }[] }} trip
 */
export function allocationsFor(s, { yachtId, experienceId, guests, addons }) {
  const offering = offeringFor(s, yachtId, experienceId)
  return demandFor(s, { requirements: requirementsFor(offering, offering?.experience ?? null), guests, addons })
}

/**
 * The captain rule at confirmation (PRD §11.3 Screen 25, SDD §7.9 rule 1): a
 * trip that needs a captain is confirmed by staff with one chosen — who gets
 * the offer — or with a recorded reason for confirming without. Online
 * checkout confirms on feasibility instead, and the trip appears on the
 * assignment board.
 *
 * @param {State} s
 * @param {{ id: string, yachtId: string, experienceId: string, starts_at: string, ends_at: string, timezone: string, guests: number }} trip
 * @param {{ captainId?: string | null, captainOverride?: string }} input
 * @param {Booking['assignments']} [existing] Assignments the trip already has.
 * @returns {{ ok: true, assignments: Booking['assignments'], override: Booking['crewOverride'], audit: string[] } | { ok: false, error: string }}
 */
function captainAtConfirmation(s, trip, { captainId = null, captainOverride = '' }, existing = []) {
  const offering = offeringFor(s, trip.yachtId, trip.experienceId)
  const needs = offering?.crew.some((r) => r.role === 'Captain')
  const has = existing.some((a) => a.role === 'Captain' && ['proposed', 'offered', 'accepted'].includes(a.state))
  if (!needs || has) return { ok: true, assignments: [], override: null, audit: [] }
  if (captainId) {
    const person = lookup(s).crew.get(captainId)
    if (!person) return { ok: false, error: 'Choose a captain from the roster.' }
    const check = crewEligibility(s, person, { ...trip, role: 'Captain' })
    if (!check.ok) return { ok: false, error: `${person.name} can’t captain this trip — ${lower(check.problems[0])}.` }
    return {
      ok: true,
      assignments: [{ id: newId(`${trip.id}-crew`), role: 'Captain', crewId: person.id, state: 'offered', at: clockNow(), by: actorName(s) }],
      override: null,
      audit: [`Captain offer sent to ${person.name}`],
    }
  }
  if (!captainOverride.trim()) {
    return { ok: false, error: 'Choose the captain, or say why this trip is confirmed without one — it can’t be checked in until a captain accepts.' }
  }
  return {
    ok: true,
    assignments: [],
    override: { reason: captainOverride.trim(), by: actorName(s), at: clockNow() },
    audit: [`Confirmed without a captain — ${captainOverride.trim()}`],
  }
}

/** @param {string} t */
const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1)

/**
 * The add-on lines to store on a booking: what was chosen, limited to what the
 * experience permits, with its required add-ons always present.
 *
 * @param {State} s
 * @param {string} experienceId
 * @param {{ addonId: string, quantity: number }[]} chosen
 */
export function bookedAddons(s, experienceId, chosen) {
  return tripAddons(s, lookup(s).experiences.get(experienceId), chosen).map(({ addonId, quantity }) => ({ addonId, quantity }))
}

/**
 * An add-on that can't be arranged in time for this departure, if any.
 *
 * @param {State} s
 * @param {{ addonId: string, quantity: number }[]} addons
 * @param {string} startsAt
 */
export function lateAddon(s, addons, startsAt, experience) {
  const minutesAhead = minutesBetween(s.workspace.now, startsAt)
  // The notice this tour type asks for it, else the add-on's own.
  const terms = new Map(permittedAddons(s, experience).map(({ addon }) => [addon.id, addon]))
  return addons.map((a) => terms.get(a.addonId) ?? lookup(s).addons.get(a.addonId)).find((addon) => addon && addon.leadMinutes > 0 && minutesAhead < addon.leadMinutes) ?? null
}

/** Extra minutes add-ons put on the schedule ("extra hour"). */
export function extraMinutes(s, addons) {
  const l = lookup(s)
  return addons.reduce((m, a) => m + (l.addons.get(a.addonId)?.extendsMinutes ?? 0) * a.quantity, 0)
}

/**
 * Resize the guest list to a new party, keeping everyone already named and
 * dropping unnamed places first.
 */
export function resizeGuests(bookingId, guests, party) {
  const want = { adult: party.adults, child: party.children, infant: party.infants }
  /** @type {typeof guests} */
  const next = []
  for (const type of /** @type {const} */ (['adult', 'child', 'infant'])) {
    const ofType = guests.filter((g) => g.type === type)
    const named = ofType.filter((g) => g.name)
    const unnamed = ofType.filter((g) => !g.name)
    const kept = [...named, ...unnamed].slice(0, want[type])
    while (kept.length < want[type]) {
      kept.push({ id: newId(`${bookingId}-g`), name: null, type, waiver: 'awaiting', answers: {} })
    }
    next.push(...kept)
  }
  // The lead guest stays first.
  return next.sort((a, b) => (a === guests[0] ? -1 : b === guests[0] ? 1 : 0))
}

/* ---------------------------------------------------------------------------
   Payments
--------------------------------------------------------------------------- */

export const PAYMENT_METHODS = {
  card: 'Card',
  card_by_phone: 'Card by phone',
  card_present: 'Card at the dock',
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  invoice: 'Invoice payment',
}

/**
 * Record a payment taken outside the online checkout (PRD §11.3 Screen 20).
 *
 * @param {string} id
 * @param {{ amount_cents: number, method: keyof typeof PAYMENT_METHODS, reference: string, note: string }} input
 * @returns {Result}
 */
export function recordPayment(id, { amount_cents, method, reference, note }) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This booking no longer exists.')
  const owed = outstanding(b).amount_cents
  if (!(amount_cents > 0)) return fail('Enter an amount above zero.')
  if (amount_cents > owed) return fail(`The most that can be recorded is ${formatMoney(money(owed), { cents: true })}.`)
  if (!note.trim()) return fail('Add a note so finance can trace this payment.')

  const line = scheduleLines(b, s.workspace.today).find((l) => l.state !== 'paid')
  const amount = money(amount_cents, b.price.total.currency)
  updateBooking(id, (x) => ({
    ...x,
    payments: [
      ...x.payments,
      { id: newId(`${id}-p`), at: clockNow(), amount, method, reference: reference.trim() || '—', lineId: line?.id ?? null },
    ],
    audit: [...x.audit, entry(s, `Payment recorded · ${PAYMENT_METHODS[method]} · ${formatMoney(amount, { cents: true })}`, note.trim())],
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Cancellation
--------------------------------------------------------------------------- */

/**
 * What cancelling right now would do, before anything is committed.
 *
 * The tier is chosen by the hours left before departure, as the ladder is
 * written; `days` is for the words around it.
 *
 * @param {Booking} b
 * @param {import('../domain/policy').CancellationInitiator} initiator
 * @param {{ today: string, now: string }} clock
 */
export function previewCancellation(b, initiator, { today, now }) {
  const days = Math.max(0, daysBeforeDeparture(b, today))
  const hoursBefore = Math.max(0, Math.floor(minutesBetween(now, b.starts_at) / 60))
  const paid = amountPaid(b)
  const deposit = b.schedule.find((l) => l.id === 'deposit')?.amount ?? null
  const refund = refundPreview({ terms: b.terms, paid, hoursBefore, initiator, deposit })
  // A gift certificate or credit spent on the trip follows the same rule as
  // cash: all of it back when we cancel, the tier's share when they do — and it
  // goes back on the credit, never out as cash.
  const spent = creditUse(b.price)
  const creditBack = spent
    ? {
        creditId: spent.creditId,
        spent: spent.amount,
        amount: initiator === 'customer' ? money(Math.round((spent.amount.amount_cents * refund.percent) / 100), spent.amount.currency) : spent.amount,
      }
    : null
  return { days, hoursBefore, paid, ...refund, creditBack }
}

/**
 * @param {string} id
 * @param {{
 *   initiator: import('../domain/policy').CancellationInitiator,
 *   weatherOption?: 'full_refund' | 'credit',
 *   reason: string,
 * }} input
 * @returns {Result}
 */
export function cancelBooking(id, { initiator, weatherOption = 'full_refund', reason }) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This booking no longer exists.')
  if (!reason.trim()) return fail('A reason is required to cancel a booking.')
  if (initiator === 'operator_weather' && !b.terms.weather.offers.includes(weatherOption)) {
    return fail(`${b.terms.weather.name} doesn’t offer a ${weatherOption === 'credit' ? 'credit' : 'refund'} for weather. Choose what it does offer.`)
  }
  const preview = previewCancellation(b, initiator, s.workspace)
  const asCredit = initiator === 'operator_weather' && weatherOption === 'credit'
  const refund = asCredit ? money(0, preview.amount.currency) : preview.amount
  const words = {
    customer: `Cancelled by customer · ${preview.percent}% refund tier (${preview.days} days before departure, ${b.terms.cancellation.name} v${b.terms.cancellation.version})`,
    operator_weather: asCredit ? 'Cancelled by operator · weather · credit issued' : 'Cancelled by operator · weather · full refund',
    operator: 'Cancelled by operator · full refund',
  }[initiator]
  // A gift certificate or credit spent on the trip goes back on it — in full
  // when we cancel, by the refund tier when they do.
  const spent = preview.creditBack && preview.creditBack.amount.amount_cents > 0 ? { creditId: preview.creditBack.creditId, amount: preview.creditBack.amount } : null
  const spentCode = spent ? s.credits.find((c) => c.id === spent.creditId)?.code : null
  const noteCode = `CR-${id.slice(3)}`

  updateBooking(id, (x) => ({
    ...x,
    status: initiator === 'customer' ? 'cancelled_by_customer' : 'cancelled_by_operator',
    cancellation: { by: initiator, weatherOption: initiator === 'operator_weather' ? weatherOption : undefined, at: clockNow(), reason: reason.trim(), daysBefore: preview.days },
    refunds:
      refund.amount_cents > 0
        ? [...x.refunds, { id: newId(`${id}-r`), at: clockNow(), amount: refund, state: 'requested', reference: x.payments.some((p) => isCaptured(p) && ['card', 'card_by_phone', 'card_present'].includes(p.method)) ? 'Pending with payment provider' : 'To pay back by hand', percent: preview.percent }]
        : x.refunds,
    credit: asCredit ? { amount: preview.amount, code: noteCode, issuedAt: clockNow() } : x.credit ?? null,
    assignments: x.assignments.map((a) => (a.state === 'declined' ? a : { ...a, state: 'released' })),
    audit: [
      ...x.audit,
      entry(s, words, reason.trim()),
      ...(refund.amount_cents > 0 ? [entry(s, `Refund requested · ${formatMoney(refund, { cents: true })}`)] : []),
      ...(asCredit ? [entry(s, `Credit note ${noteCode} issued · ${formatMoney(preview.amount, { cents: true })}`)] : []),
      ...(spent ? [entry(s, `${spentCode} · ${formatMoney(spent.amount, { cents: true })} put back on the credit`)] : []),
      entry(s, 'Crew and vessel reservation released'),
    ],
  }))
  if (spent || asCredit) {
    commit((st) => ({
      ...st,
      credits: [
        ...ledger(st, id, spent, 'restore', initiator === 'customer' ? `${preview.percent}% refund tier, as for cash` : 'cancelled by us'),
        ...(asCredit
          ? [
              {
                id: newId('credit'),
                code: noteCode,
                kind: /** @type {const} */ ('credit_note'),
                customerId: b.customerId,
                holder: lookup(st).customers.get(b.customerId)?.name ?? '',
                amount: preview.amount,
                issuedOn: st.workspace.today,
                expiresOn: addDays(st.workspace.today, 365),
                reason: `Weather cancellation of ${id}`,
                sourceBookingId: id,
                status: /** @type {const} */ ('active'),
                redemptions: [],
                audit: [entry(st, `Credit note issued · ${formatMoney(preview.amount, { cents: true })}`, reason.trim())],
              },
            ]
          : []),
      ],
    }))
  }
  return { ok: true }
}

/**
 * A party that never turned up (PRD §14.6). Their crew is released — unless
 * other parties are still sailing on the same shared departure, when the crew
 * moves to one of them: the boat still goes.
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Result}
 */
export function markNoShow(id, { reason }) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This booking no longer exists.')
  if (b.status !== 'confirmed' && b.status !== 'checked_in') return fail(`${b.id} is ${b.status.replace('_', ' ')}, so it can’t be a no-show.`)
  if (localDate(b.starts_at, b.timezone) > s.workspace.today) return fail('A party can only be a no-show on the day of the trip or after.')
  if (!reason.trim()) return fail('A reason is required.')
  const l = lookup(s)
  const heir =
    l.experiences.get(b.experienceId)?.mode === 'shared'
      ? s.bookings.find((x) => x.id !== b.id && x.offeringId === b.offeringId && x.starts_at === b.starts_at && (x.status === 'confirmed' || x.status === 'checked_in'))
      : undefined
  const crew = b.assignments.filter((a) => a.state === 'proposed' || a.state === 'offered' || a.state === 'accepted')
  updateBooking(id, (x) => ({
    ...x,
    status: 'no_show',
    assignments: x.assignments.map((a) => (crew.includes(a) ? { ...a, state: 'released' } : a)),
    audit: [...x.audit, entry(s, 'Marked no-show', reason.trim())],
  }))
  if (heir && crew.length) {
    updateBooking(heir.id, (x) => ({
      ...x,
      assignments: [...x.assignments, ...crew.map((a) => ({ ...a, id: newId(`${heir.id}-crew`) }))],
      audit: [...x.audit, entry(s, `Crew moved from ${b.id} (no-show) · ${crew.map((a) => `${a.role} ${l.crew.get(a.crewId)?.name ?? ''}`.trim()).join(', ')}`)],
    }))
  }
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Rebooking
--------------------------------------------------------------------------- */

/**
 * Check a proposed new slot and say what the move would cost.
 *
 * @param {State} s
 * @param {Booking} b
 * @param {{ yachtId: string, date: string, time: string }} slot
 */
export function previewRebook(s, b, { yachtId, date, time }) {
  const yacht = lookup(s).yachts.get(yachtId)
  if (!yacht || !date || !time) return { ok: false, message: 'Choose a yacht, date and time.' }
  const startsAt = zonedInstant(date, time, yacht.timezone)
  const availability = checkAvailability(s, {
    yachtId,
    experienceId: b.experienceId,
    variantId: b.variantId,
    startsAt,
    guests: b.guests.length,
    extraMinutes: extraMinutes(s, b.addons),
    ignore: [b.id],
    addons: b.addons,
  })
  const days = daysBeforeDeparture(b, s.workspace.today)
  const rules = b.terms.cancellation
  const feeApplies = days < rules.freeRebookDays && rules.rebookFee.amount_cents > 0
  return { ...availability, startsAt, feeApplies, fee: feeApplies ? rules.rebookFee : money(0), days }
}

/**
 * Move a booking to a new slot (PRD §13.9). The new booking is created — and
 * so holds the slot — before the old one is marked rebooked; payments move with
 * the guest and both records point at each other.
 *
 * @param {string} id
 * @param {{ yachtId: string, date: string, time: string, reason: string, waiveFee: boolean, waiveReason: string }} input
 * @returns {Result}
 */
export function rebookBooking(id, { yachtId, date, time, reason, waiveFee, waiveReason }) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This booking no longer exists.')
  if (!reason.trim()) return fail('A reason is required to rebook.')
  const check = previewRebook(s, b, { yachtId, date, time })
  if (!check.ok) return fail(check.message)
  if (check.feeApplies && waiveFee && !waiveReason.trim()) return fail('Say why the rebooking fee is waived.')

  const yacht = lookup(s).yachts.get(yachtId)
  const newRef = nextReference(s)
  const custom = [...b.custom]
  if (check.feeApplies && !waiveFee) {
    custom.push({ label: 'Rebooking fee', amount_cents: check.fee.amount_cents, reason: `Moved inside ${b.terms.cancellation.freeRebookDays} days of departure` })
  }
  const price = priceTrip(s, {
    yachtId,
    experienceId: b.experienceId,
    variantId: b.variantId,
    startsAt: check.startsAt,
    guests: b.guests.length,
    addons: b.addons,
    custom,
    gratuityPercent: b.gratuityPercent,
    customerId: b.customerId,
    discountIds: discountIdsOf(b.price),
    creditApplied: creditUse(b.price),
  })
  if (!price) return fail('This experience has no price on that yacht.')
  const today = s.workspace.today
  const schedule = paymentSchedule({ total: price.total, deposit: b.terms.deposit, bookedOn: today, departureDate: date })
  const duration = new Date(b.ends_at).getTime() - new Date(b.starts_at).getTime()

  /** @type {Booking} */
  const moved = {
    ...b,
    id: newRef,
    yachtId,
    offeringId: offeringFor(s, yachtId, b.experienceId)?.id ?? b.offeringId,
    status: 'confirmed',
    starts_at: check.startsAt,
    ends_at: new Date(new Date(check.startsAt).getTime() + duration).toISOString(),
    timezone: yacht.timezone,
    bookedAt: clockNow(),
    custom,
    price: priceSnapshot(price),
    schedule,
    resources: allocationsFor(s, { yachtId, experienceId: b.experienceId, guests: b.guests.length, addons: b.addons }),
    crewOverride: null,
    checkIn: null,
    damageHold: null,
    payments: b.payments.filter(isCaptured).map((p) => ({ ...p, id: newId(`${newRef}-p`), transferredFrom: b.id })),
    refunds: [],
    assignments: [],
    flag: null,
    requests: [],
    rebookedFrom: b.id,
    rebookedTo: null,
    audit: [
      entry(s, `Rebooked from ${b.id} · new slot held before the original was released`, reason.trim()),
      ...(b.payments.length ? [entry(s, `${formatMoney(amountCaptured(b), { cents: true })} in payments transferred from ${b.id}`)] : []),
      ...(check.feeApplies
        ? [entry(s, waiveFee ? 'Rebooking fee waived' : `Rebooking fee added · ${formatMoney(check.fee)}`, waiveFee ? waiveReason.trim() : undefined)]
        : []),
    ],
  }

  commit((st) => ({
    ...st,
    credits: settleCredit(st, newRef, b.price, moved.price, `the rebooked trip costs less`).credits,
    bookings: [
      ...st.bookings.map((x) =>
        x.id === id
          ? {
              ...x,
              status: 'rebooked',
              rebookedTo: newRef,
              flag: null,
              // A guest's request to move the trip is answered by the move itself.
              requests: (x.requests ?? []).map((r) => (r.state === 'open' ? { ...r, state: 'answered', answeredAt: clockNow(), answeredBy: actorName(st), answer: `Moved to ${newRef}` } : r)),
              payments: [],
              assignments: x.assignments.map((a) => ({ ...a, state: 'released' })),
              audit: [...x.audit, entry(st, `Rebooked to ${newRef} · payments and guests moved`, reason.trim())],
            }
          : x,
      ),
      moved,
    ],
  }))
  return { ok: true, id: newRef }
}

/**
 * Answer a guest's reschedule request from My Trips without moving the trip —
 * the date they asked for is taken, a fee applies, call us. The reply is
 * emailed to them; rebooking answers a request by itself.
 *
 * @param {string} id
 * @param {string} requestId
 * @param {{ answer: string }} input
 * @returns {Result}
 */
export function answerRequest(id, requestId, { answer }) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This booking no longer exists.')
  const r = (b.requests ?? []).find((x) => x.id === requestId)
  if (!r || r.state !== 'open') return fail('This request has already been answered.')
  if (answer.trim().length < 5) return fail('Write the reply the guest will get — what’s free, or what happens next.')
  const at = clockNow()
  const to = contactOf(b, s)?.email ?? null
  updateBooking(id, (x) => ({
    ...x,
    requests: (x.requests ?? []).map((y) => (y.id === requestId ? { ...y, state: 'answered', answeredAt: at, answeredBy: actorName(s), answer: answer.trim() } : y)),
    audit: [...x.audit, entry(s, `Replied to the reschedule request${to ? ` · emailed to ${to}` : ''}`, answer.trim())],
  }))
  if (to) {
    commit((st) => ({ ...st, mailbox: [{ id: newId('mail'), at, to: to.toLowerCase(), subject: `About moving ${id}`, text: answer.trim(), link: null }, ...st.mailbox].slice(0, 50) }))
  }
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Party, documents, crew
--------------------------------------------------------------------------- */

/**
 * Change the party size (PRD §11.3 Screen 20). Re-prices the per-head part of
 * the charter; the insured limit is never exceeded, with no override.
 *
 * @param {string} id
 * @param {{ adults: number, children: number, infants: number, reason: string }} input
 * @returns {Result}
 */
export function updateParty(id, { adults, children, infants, reason }) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This booking no longer exists.')
  const offering = offeringFor(s, b.yachtId, b.experienceId)
  const size = adults + children + infants
  if (adults < 1) return fail('At least one adult must travel.')
  if (!offering) return fail('This booking’s offering no longer exists.')
  if (size > offering.party.max) return fail(`${offering.name} takes up to ${offering.party.max} guests. ${offering.capacity.explanation}`)
  if (size < offering.party.min) return fail(`${offering.name} needs at least ${offering.party.min} guests.`)
  if (!reason.trim()) return fail('A reason is required.')

  const price = priceForParty(s, b, size)
  if (!price) return fail('This experience has no price on this yacht any more.')
  const resources = allocationsFor(s, { yachtId: b.yachtId, experienceId: b.experienceId, guests: size, addons: b.addons })
  const short = shortfall(s, resources, b, [b.id])
  if (short) return fail(short.message)
  const delta = price.total.amount_cents - b.price.total.amount_cents
  const schedule = b.schedule.map((line, i, all) =>
    i === all.length - 1 ? { ...line, amount: money(line.amount.amount_cents + delta, line.amount.currency) } : line,
  )

  const next = priceSnapshot(price)
  commit((st) => {
    const { credits, returned } = settleCredit(st, id, b.price, next, 'the party is smaller')
    return {
      ...st,
      credits,
      bookings: st.bookings.map((x) =>
        x.id !== id
          ? x
          : {
              ...x,
              party: { adults, children, infants },
              guests: resizeGuests(id, x.guests, { adults, children, infants }),
              price: next,
              schedule,
              resources,
              audit: [
                ...x.audit,
                entry(
                  st,
                  `Party changed from ${x.guests.length} to ${size} guests${delta ? ` · total ${delta > 0 ? 'up' : 'down'} ${formatMoney(money(Math.abs(delta)), { cents: true })}` : ''}`,
                  reason.trim(),
                ),
                ...(returned ? [entry(st, `${formatMoney(returned.amount, { cents: true })} of the credit put back — the smaller party needs less of it`)] : []),
              ],
            },
      ),
    }
  })
  return { ok: true }
}

/** @param {string} id @returns {Result} */
export function resendDocuments(id) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This booking no longer exists.')
  const email = contactOf(b, s)?.email
  if (!email) return fail('There’s no email address on this booking to send to.')
  updateBooking(id, (x) => ({ ...x, audit: [...x.audit, entry(s, `Documents to sign re-sent to ${email}`)] }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Quotes
--------------------------------------------------------------------------- */

/**
 * @typedef {{
 *   yachtId: string, experienceId: string, variantId: string | null, date: string, time: string,
 *   party: { adults: number, children: number, infants: number },
 *   addons: { addonId: string, quantity: number }[],
 *   custom: { label: string, amount_cents: number, reason: string }[],
 *   gratuityPercent: number, expiresOn: string, discountCode?: string,
 * }} QuoteDraft
 */

/**
 * Save a quote from the composer (PRD §11.3 Screen 18). A draft is edited in
 * place. A quote the customer has already been sent is never changed under
 * them: saving creates a superseding version with a new reference.
 *
 * @param {string} id
 * @param {QuoteDraft} draft
 * @returns {Result}
 */
export function saveQuote(id, draft) {
  const s = getState()
  const b = find(id)
  if (!b) return fail('This quote no longer exists.')
  const yacht = lookup(s).yachts.get(draft.yachtId)
  const offering = offeringFor(s, draft.yachtId, draft.experienceId)
  const size = draft.party.adults + draft.party.children + draft.party.infants
  if (!yacht) return fail('Choose a yacht.')
  if (!offering) return fail(`${yacht.name} doesn’t run this experience.`)
  if (size < 1 || size > offering.party.max) return fail(`${offering.name} takes up to ${offering.party.max} guests. ${offering.capacity.explanation}`)
  if (draft.custom.some((c) => !c.label.trim() || !c.reason.trim())) return fail('Every custom line needs a description and a reason.')
  if (!draft.expiresOn || draft.expiresOn < s.workspace.today) return fail('Choose an expiry date from today onwards.')

  const starts_at = zonedInstant(draft.date, draft.time, yacht.timezone)
  const experience = offering.experience
  const variant = variantFor(experience, draft.variantId)
  const addons = bookedAddons(s, draft.experienceId, draft.addons)
  const quoted = priceTrip(s, { ...draft, addons, startsAt: starts_at, guests: size, customerId: b.customerId, discountCode: draft.discountCode })
  if (!quoted) return fail('This experience has no price on that yacht yet.')
  if (quoted.why.discounts.codeProblem) return fail(quoted.why.discounts.codeProblem)
  const price = priceSnapshot(quoted)

  const shape = (x) => ({
    ...x,
    yachtId: draft.yachtId,
    experienceId: draft.experienceId,
    offeringId: offering.id,
    variantId: variant?.id ?? null,
    starts_at,
    ends_at: addMinutes(starts_at, tripMinutes(experience, draft.variantId) + extraMinutes(s, addons)),
    timezone: yacht.timezone,
    party: draft.party,
    guests: resizeGuests(x.id, x.guests, draft.party),
    addons,
    custom: draft.custom,
    gratuityPercent: draft.gratuityPercent,
    price,
  })

  if (b.quote?.state === 'draft') {
    updateBooking(id, (x) => ({
      ...shape(x),
      quote: { ...x.quote, expiresOn: draft.expiresOn },
      audit: [...x.audit, entry(s, `Quote updated · ${formatMoney(price.total, { cents: true })}`)],
    }))
    return { ok: true, id }
  }

  const newRef = nextReference(s)
  const next = shape({
    ...b,
    id: newRef,
    bookedAt: clockNow(),
    quote: { state: 'draft', version: (b.quote?.version ?? 1) + 1, expiresOn: draft.expiresOn, sentAt: null, supersedes: id },
    audit: [entry(s, `Re-quote of ${id} · version ${(b.quote?.version ?? 1) + 1}`)],
  })
  commit((st) => ({
    ...st,
    bookings: [
      ...st.bookings.map((x) =>
        x.id === id
          ? { ...x, quote: { ...x.quote, state: 'superseded', supersededBy: newRef }, audit: [...x.audit, entry(st, `Superseded by re-quote ${newRef}`)] }
          : x,
      ),
      next,
    ],
  }))
  return { ok: true, id: newRef }
}

/**
 * Whether sending this quote needs an owner's sign-off first.
 *
 * @param {State} s
 * @param {Booking} b
 */
export function needsApproval(s, b) {
  return b.price.total.amount_cents > s.pricingRules.approvalThreshold.amount_cents
}

/** @param {string} id @returns {Result} */
export function sendQuote(id) {
  const s = getState()
  const b = find(id)
  if (!b?.quote) return fail('This quote no longer exists.')
  if (b.quote.expiresOn < s.workspace.today) return fail('This quote has expired. Re-quote to refresh price and availability.')
  const approval = needsApproval(s, b)
  if (approval && s.session.role !== 'Owner admin') {
    return fail(`Quotes above ${formatMoney(s.pricingRules.approvalThreshold)} need an owner’s approval before they are sent.`)
  }
  const email = lookup(s).customers.get(b.customerId)?.email
  updateBooking(id, (x) => ({
    ...x,
    quote: { ...x.quote, state: 'sent', sentAt: clockNow() },
    audit: [
      ...x.audit,
      ...(approval ? [entry(s, `Approved above the ${formatMoney(s.pricingRules.approvalThreshold)} threshold`)] : []),
      entry(s, `${x.quote.sentAt ? 'Quote re-sent' : 'Quote sent'} to ${email}`),
    ],
  }))
  return { ok: true }
}

/**
 * Staff-side acceptance: the customer said yes on the phone. Rechecks
 * availability, snapshots the current terms, writes the payment schedule and
 * settles the first line if paid now (PRD §13.2).
 *
 * @param {string} id
 * @param {{ settlement: 'card_by_phone'|'invoice'|'cash', reference: string, captainId?: string | null, captainOverride?: string }} input
 * @returns {Result}
 */
export function convertQuote(id, { settlement, reference, captainId = null, captainOverride = '' }) {
  const s = getState()
  const b = find(id)
  if (!b?.quote) return fail('This quote no longer exists.')
  if (b.quote.expiresOn < s.workspace.today) return fail('This quote has expired. Re-quote so price and availability are rechecked.')
  const availability = checkAvailability(s, {
    yachtId: b.yachtId,
    experienceId: b.experienceId,
    variantId: b.variantId,
    startsAt: b.starts_at,
    guests: b.guests.length,
    extraMinutes: extraMinutes(s, b.addons),
    ignore: [b.id],
    addons: b.addons,
  })
  if (!availability.ok) return fail(availability.message)
  const captain = captainAtConfirmation(s, { ...b, guests: b.guests.length }, { captainId, captainOverride }, b.assignments)
  if (!captain.ok) return fail(captain.error)

  const terms = termsFor(s, b.yachtId, b.experienceId)
  const today = s.workspace.today
  const schedule = paymentSchedule({ total: b.price.total, deposit: terms.deposit, bookedOn: today, departureDate: localDate(b.starts_at, b.timezone) })
  const paidNow = settlement !== 'invoice'
  updateBooking(id, (x) => ({
    ...x,
    status: 'confirmed',
    quote: { ...x.quote, state: 'accepted' },
    terms,
    schedule,
    documentVersions: currentVersions(s),
    documents: x.documents.map((d) => (d.status === 'signed' ? d : { ...d, version: currentVersions(s).agreement ?? d.version })),
    resources: allocationsFor(s, { yachtId: x.yachtId, experienceId: x.experienceId, guests: x.guests.length, addons: x.addons }),
    assignments: [...x.assignments, ...captain.assignments],
    crewOverride: captain.override,
    payments: paidNow
      ? [...x.payments, { id: newId(`${id}-p`), at: clockNow(), amount: schedule[0].amount, method: settlement, reference: reference.trim() || '—', lineId: schedule[0].id, state: 'captured', auto: false }]
      : x.payments,
    audit: [
      ...x.audit,
      entry(s, 'Quote accepted · converted to booking'),
      entry(s, `Terms snapshotted (${terms.cancellation.name} v${terms.cancellation.version}) · payment schedule written`),
      ...captain.audit.map((a) => entry(s, a)),
      ...(paidNow ? [entry(s, `Payment recorded · ${PAYMENT_METHODS[settlement]} · ${formatMoney(schedule[0].amount, { cents: true })}`)] : [entry(s, 'Invoice issued for the first instalment')]),
    ],
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Manual booking
--------------------------------------------------------------------------- */

/**
 * @typedef {{
 *   customer: { id: string } | { name: string, email: string, phone: string },
 *   channel: 'phone'|'walk_in',
 *   yachtId: string, experienceId: string, variantId: string | null, date: string, time: string,
 *   party: { adults: number, children: number, infants: number },
 *   addons: { addonId: string, quantity: number }[],
 *   answers: Record<string, string>,
 *   notes: string,
 *   settlement: 'quote'|'card_by_phone'|'invoice'|'cash'|'comp',
 *   reference: string,
 *   compReason: string,
 *   expiresOn: string,
 *   discountCode?: string,
 *   creditCode?: string,
 *   captainId?: string | null,
 *   captainOverride?: string,
 * }} ManualBooking
 */

/**
 * Staff booking (PRD §11.3 Screen 21). Works with no payment gateway at all —
 * invoice, cash and comp settle offline — and never skips the terms snapshot.
 *
 * @param {ManualBooking} input
 * @returns {Result}
 */
export function createManualBooking(input) {
  const s = getState()
  const l = lookup(s)
  const yacht = l.yachts.get(input.yachtId)
  const experience = l.experiences.get(input.experienceId)
  if (!yacht || !experience) return fail('Choose a yacht and an experience.')
  const size = input.party.adults + input.party.children + input.party.infants
  const isQuoteOnly = input.settlement === 'quote'

  let customerId = 'id' in input.customer ? input.customer.id : null
  if (customerId && !l.customers.get(customerId)) return fail('That customer no longer exists — choose another.')
  if (customerId && l.customers.get(customerId)?.erasedAt) return fail('That customer was erased. Add them again as a new customer.')
  if (!customerId) {
    const c = /** @type {{ name: string, email: string, phone: string }} */ (input.customer)
    if (!c.name.trim() || !c.email.trim()) return fail('Enter the lead guest’s name and email.')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email.trim())) return fail('Enter the lead guest’s email address.')
    // One record per email (SDD §3.11): a returning guest is chosen, not re-added.
    const email = c.email.trim().toLowerCase()
    const twin = s.customers.find((x) => !x.erasedAt && x.email && x.email.toLowerCase() === email)
    if (twin) return fail(`${email} is already ${twin.name}’s customer record. Choose them as an existing customer instead.`)
  }
  if (input.settlement === 'comp' && !input.compReason.trim()) return fail('Say why this trip is complimentary.')

  const startsAt = zonedInstant(input.date, input.time, yacht.timezone)
  const addons = bookedAddons(s, experience.id, input.addons)
  const availability = checkAvailability(s, {
    yachtId: yacht.id,
    experienceId: experience.id,
    variantId: input.variantId,
    startsAt,
    guests: size,
    extraMinutes: extraMinutes(s, addons),
    addons,
  })
  if (!availability.ok && !isQuoteOnly) return fail(availability.message)
  const late = lateAddon(s, addons, startsAt, experience)
  if (late && !isQuoteOnly) return fail(`${late.name} needs ${noticeWords(late.leadMinutes)} notice, and this departure is sooner.`)
  const missing = liveQuestions(experience).find((q) => q.required && !q.perGuest && !input.answers[q.id]?.trim())
  if (missing && !isQuoteOnly) return fail(`Answer the required question: “${missing.label}”.`)

  const priced = priceTrip(s, {
    yachtId: yacht.id,
    experienceId: experience.id,
    variantId: input.variantId,
    startsAt,
    guests: size,
    addons,
    customerId,
    discountCode: input.discountCode,
    // A credit pays for a booking, not a quote; and a comp needs none.
    creditCode: isQuoteOnly || input.settlement === 'comp' ? null : input.creditCode,
  })
  if (!priced) return fail('This experience has no price on that yacht yet.')
  if (priced.why.discounts.codeProblem) return fail(priced.why.discounts.codeProblem)
  if (priced.why.creditProblem) return fail(priced.why.creditProblem)
  const lines = [...priced.lines]
  if (input.settlement === 'comp') {
    lines.push({ kind: 'credit', label: 'Complimentary', detail: 'Operator comp', reason: input.compReason.trim(), amount: priced.total })
  }
  const price = { lines, total: totalOf(lines, priced.total.currency), rate: priced.rate }
  const terms = termsFor(s, yacht.id, experience.id)
  const variant = variantFor(experience, input.variantId)
  const today = s.workspace.today
  const schedule = isQuoteOnly || price.total.amount_cents === 0
    ? []
    : paymentSchedule({ total: price.total, deposit: terms.deposit, bookedOn: today, departureDate: input.date })
  const ref = nextReference(s)
  const endsAt = addMinutes(startsAt, tripMinutes(experience, input.variantId) + extraMinutes(s, addons))
  const captain = isQuoteOnly
    ? /** @type {const} */ ({ ok: true, assignments: [], override: null, audit: [] })
    : captainAtConfirmation(s, { id: ref, yachtId: yacht.id, experienceId: experience.id, starts_at: startsAt, ends_at: endsAt, timezone: yacht.timezone, guests: size }, input)
  if (!captain.ok) return fail(captain.error)

  /** @type {State['customers']} */
  let customers = s.customers
  if (!customerId) {
    const c = /** @type {{ name: string, email: string, phone: string }} */ (input.customer)
    customerId = newId('c')
    customers = [
      ...s.customers,
      {
        id: customerId,
        name: c.name.trim(),
        email: c.email.trim().toLowerCase(),
        phone: c.phone.trim(),
        language: 'en',
        tags: [],
        notes: [],
        consents: [],
        privacyRequests: [],
        erasedAt: null,
        since: s.workspace.today,
        firstVia: `${(CHANNELS[/** @type {keyof typeof CHANNELS} */ (input.channel)] ?? input.channel).toLowerCase()} ${isQuoteOnly ? 'quote' : 'booking'} ${ref}`,
        createdAt: clockNow(),
        updatedAt: clockNow(),
        audit: [entry(s, `Customer record created · ${isQuoteOnly ? 'quote' : 'booking'} ${ref}`)],
      },
    ]
  }
  const customer = customers.find((c) => c.id === customerId)
  const paidNow = ['card_by_phone', 'cash'].includes(input.settlement)
  const actor = actorName(s)
  const at = clockNow()
  const guests = resizeGuests(ref, [{ id: `${ref}-g1`, name: customer.name, type: 'adult', waiver: 'awaiting', answers: {} }], input.party)

  /** @type {Booking} */
  const record = {
    id: ref,
    customerId,
    contact: { name: customer.name, email: customer.email, phone: customer.phone },
    yachtId: yacht.id,
    experienceId: experience.id,
    offeringId: offeringFor(s, yacht.id, experience.id)?.id ?? '',
    variantId: variant?.id ?? null,
    channel: input.channel,
    status: isQuoteOnly ? 'quote' : 'confirmed',
    starts_at: startsAt,
    ends_at: endsAt,
    timezone: yacht.timezone,
    bookedAt: at,
    party: input.party,
    guests,
    answers: input.answers,
    notes: input.notes.trim(),
    addons,
    custom: [],
    gratuityPercent: 0,
    price,
    terms,
    schedule,
    payments: paidNow && schedule.length
      ? [{ id: `${ref}-p1`, at, amount: schedule[0].amount, method: input.settlement, reference: input.reference.trim() || '—', lineId: schedule[0].id, state: 'captured', auto: false }]
      : [],
    refunds: [],
    documents: experience.documents.agreement
      ? [{ id: `${ref}-agreement`, name: 'Charter agreement', version: currentVersions(s).agreement ?? 'v2.1', status: 'awaiting', signedAt: null, signedBy: customer.name }]
      : [],
    waiversRequired: experience.documents.waiver,
    documentVersions: isQuoteOnly ? {} : currentVersions(s),
    assignments: captain.assignments,
    resources: isQuoteOnly ? [] : allocationsFor(s, { yachtId: yacht.id, experienceId: experience.id, guests: size, addons }),
    crewOverride: captain.override,
    checkIn: null,
    damageHold: null,
    departedAt: null,
    returnedAt: null,
    quote: isQuoteOnly ? { state: 'draft', version: 1, expiresOn: input.expiresOn, sentAt: null } : null,
    cancellation: null,
    flag: null,
    rebookedFrom: null,
    rebookedTo: null,
    audit: [
      { id: newId('audit'), at, actor, action: isQuoteOnly ? `Quote created · ${input.channel === 'phone' ? 'phone' : 'walk-in'}` : `Booking created · ${input.channel === 'phone' ? 'phone' : 'walk-in'}` },
      ...(isQuoteOnly ? [] : [{ id: newId('audit'), at, actor: 'System', action: `Terms snapshotted (${terms.cancellation.name} v${terms.cancellation.version}) · payment schedule written` }]),
      ...(input.settlement === 'comp' ? [{ id: newId('audit'), at, actor, action: 'Complimentary trip', reason: input.compReason.trim() }] : []),
      ...captain.audit.map((action) => ({ id: newId('audit'), at, actor, action })),
      ...(paidNow && schedule.length ? [{ id: newId('audit'), at, actor, action: `Payment recorded · ${PAYMENT_METHODS[input.settlement]} · ${formatMoney(schedule[0].amount, { cents: true })}` }] : []),
      ...(input.settlement === 'invoice' ? [{ id: newId('audit'), at, actor, action: 'Invoice issued for the first instalment' }] : []),
    ],
  }

  commit((st) => ({ ...st, customers, bookings: [...st.bookings, record], credits: isQuoteOnly ? st.credits : ledger(st, ref, creditUse(price)) }))
  return { ok: true, id: ref }
}

/**
 * Write the booking an online checkout should have written, around a payment
 * the gateway already captured (SDD §6.10, the orphaned-payment recovery).
 * Online bookings are confirmed on feasibility alone — the trip must still be
 * free — and the captured money is the first payment; it can't be more than
 * the trip now costs.
 *
 * @param {{
 *   customerId: string | null,
 *   contact: { name: string, email: string, phone: string },
 *   yachtId: string,
 *   experienceId: string,
 *   variantId: string | null,
 *   startsAt: string,
 *   party: { adults: number, children: number, infants: number },
 *   answers: Record<string, string>,
 *   channel: 'website' | 'widget',
 *   payment: { amount: import('../domain/money').Money, reference: string, at: string },
 *   because: string,
 * }} input
 * @returns {Result}
 */
export function bookCapturedCheckout(input) {
  const s = getState()
  const l = lookup(s)
  const yacht = l.yachts.get(input.yachtId)
  const experience = l.experiences.get(input.experienceId)
  if (!yacht || !experience) return fail('The yacht or tour this was for no longer exists — refund instead.')
  const size = input.party.adults + input.party.children + input.party.infants
  const availability = checkAvailability(s, { yachtId: yacht.id, experienceId: experience.id, variantId: input.variantId, startsAt: input.startsAt, guests: size, extraMinutes: 0, addons: [] })
  if (!availability.ok) return fail(`${availability.message} Refund instead.`)
  const priced = priceTrip(s, { yachtId: yacht.id, experienceId: experience.id, variantId: input.variantId, startsAt: input.startsAt, guests: size, addons: [], customerId: input.customerId })
  if (!priced) return fail('This trip has no price any more — refund instead.')
  if (input.payment.amount.amount_cents > priced.total.amount_cents) return fail(`They paid ${formatMoney(input.payment.amount, { cents: true })}, more than the trip now costs (${formatMoney(priced.total, { cents: true })}). Refund instead.`)

  const terms = termsFor(s, yacht.id, experience.id)
  const departure = localDate(input.startsAt, yacht.timezone)
  const schedule = paymentSchedule({ total: priced.total, deposit: terms.deposit, bookedOn: s.workspace.today, departureDate: departure })
  const ref = nextReference(s)
  const at = clockNow()

  /** @type {State['customers']} */
  let customers = s.customers
  let customerId = input.customerId && l.customers.get(input.customerId) && !l.customers.get(input.customerId)?.erasedAt ? input.customerId : null
  if (!customerId) {
    const email = input.contact.email.trim().toLowerCase()
    customerId = s.customers.find((c) => !c.erasedAt && c.email?.toLowerCase() === email)?.id ?? null
  }
  if (!customerId) {
    customerId = newId('c')
    customers = [
      ...s.customers,
      {
        id: customerId,
        name: input.contact.name,
        email: input.contact.email.trim().toLowerCase(),
        phone: input.contact.phone,
        language: 'en',
        tags: [],
        notes: [],
        consents: [],
        privacyRequests: [],
        erasedAt: null,
        since: s.workspace.today,
        firstVia: `${CHANNELS[input.channel].toLowerCase()} booking ${ref}`,
        createdAt: at,
        updatedAt: at,
        audit: [entry(s, `Customer record created · booking ${ref}`)],
      },
    ]
  }
  const guests = resizeGuests(ref, [{ id: `${ref}-g1`, name: input.contact.name, type: 'adult', waiver: 'awaiting', answers: {} }], input.party)

  /** @type {Booking} */
  const record = {
    id: ref,
    customerId,
    contact: { name: input.contact.name, email: input.contact.email, phone: input.contact.phone },
    yachtId: yacht.id,
    experienceId: experience.id,
    offeringId: offeringFor(s, yacht.id, experience.id)?.id ?? '',
    variantId: input.variantId,
    channel: input.channel,
    status: 'confirmed',
    starts_at: input.startsAt,
    ends_at: addMinutes(input.startsAt, tripMinutes(experience, input.variantId)),
    timezone: yacht.timezone,
    bookedAt: input.payment.at,
    party: input.party,
    guests,
    answers: input.answers,
    notes: '',
    addons: [],
    custom: [],
    gratuityPercent: 0,
    price: { lines: priced.lines, total: priced.total, rate: priced.rate },
    terms,
    schedule,
    payments: [{ id: `${ref}-p1`, at: input.payment.at, amount: input.payment.amount, method: 'card', reference: input.payment.reference, lineId: schedule[0]?.id ?? null, state: 'captured', auto: false }],
    refunds: [],
    documents: experience.documents.agreement ? [{ id: `${ref}-agreement`, name: 'Charter agreement', version: currentVersions(s).agreement ?? 'v2.1', status: 'awaiting', signedAt: null, signedBy: input.contact.name }] : [],
    waiversRequired: experience.documents.waiver,
    documentVersions: currentVersions(s),
    assignments: [],
    resources: allocationsFor(s, { yachtId: yacht.id, experienceId: experience.id, guests: size, addons: [] }),
    crewOverride: null,
    checkIn: null,
    damageHold: null,
    departedAt: null,
    returnedAt: null,
    quote: null,
    cancellation: null,
    flag: null,
    rebookedFrom: null,
    rebookedTo: null,
    audit: [
      { id: newId('audit'), at, actor: actorName(s), action: `Booking created · ${CHANNELS[input.channel].toLowerCase()} checkout recovered`, reason: input.because },
      { id: newId('audit'), at, actor: 'System', action: `Terms snapshotted (${terms.cancellation.name} v${terms.cancellation.version}) · payment schedule written` },
      { id: newId('audit'), at, actor: 'System', action: `Payment ${input.payment.reference} of ${formatMoney(input.payment.amount, { cents: true })} applied` },
      { id: newId('audit'), at, actor: 'System', action: `Confirmation emailed to ${input.contact.email}` },
    ],
  }
  commit((st) => ({ ...st, customers, bookings: [...st.bookings, record] }))
  return { ok: true, id: ref }
}

/* ---------------------------------------------------------------------------
   Re-accommodation
--------------------------------------------------------------------------- */

/**
 * Keep a flagged booking where it is, once the reason for the flag has gone —
 * the window was cancelled or the yacht is back in service (PRD §13.5). While
 * the cause still holds the flag can only be resolved by rebooking or
 * cancelling.
 *
 * @param {string} id
 * @returns {Result}
 */
export function clearReaccommodation(id) {
  const s = getState()
  const b = find(id)
  if (!b?.flag) return fail('This booking has no re-accommodation task.')
  const cause = flagCause(s, b)
  if (cause && !cause.cleared) return fail(`${cause.message} Rebook or cancel instead.`)
  updateBooking(id, (x) => ({
    ...x,
    flag: null,
    audit: [...x.audit, entry(s, 'Re-accommodation task closed · booking kept as it is', cause?.message)],
  }))
  return { ok: true }
}
