import { clockNow, commit, getState, newId } from './store'
import { fail } from './audit'
import { allocationsFor, bookedAddons, extraMinutes, lateAddon, priceTrip, resizeGuests } from './bookings'
import { CHANNELS, checkAvailability, lookup, nextReference, offeringFor, termsFor } from '../domain/bookings'
import { liveQuestions, tripMinutes, variantFor } from '../domain/experiences'
import { noticeWords } from '../domain/addons'
import { isErased } from '../domain/customers'
import { currentVersions } from '../domain/documents'
import { formatMoney } from '../domain/money'
import { paymentSchedule } from '../domain/pricing'
import { addDays, addMinutes, formatDateTime, localDate } from '../domain/time'
import { LINK_MINUTES } from '../domain/portal'

/**
 * Online checkout (PRD §8.2 Screens 5–8, §13.1, §13.3) — the booking
 * widget's actions, shaped like the endpoints that will replace them: hold a
 * departure (`POST /availabilities/{id}/hold`), pay and book against the hold,
 * or save the trip as a quote.
 *
 * Each checks again what the widget already showed, as a server would: the
 * departure is still free, the extras can still be arranged, the price is the
 * one the guest saw. Nothing is booked until the deposit is taken, and a
 * declined card keeps the hold until it runs out on its own.
 *
 * The sample workspace takes no real payment and sends no email: the card is
 * checked for shape only, and what would be sent lands in `mailbox`.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 * @typedef {{ adults: number, children: number, infants: number }} Party
 * @typedef {{
 *   slotId: string,
 *   party: Party,
 *   addons: { addonId: string, quantity: number }[],
 *   answers: Record<string, string>,
 *   notes: string,
 *   promo: string,
 * }} Trip
 * @typedef {{ name: string, email: string, phone: string }} Contact
 */

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** An unguessable token. */
function token() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** @param {Party} p */
const sizeOf = (p) => p.adults + p.children + p.infants

/**
 * The trip as it stands now, priced and checked — or the sentence that says
 * why it can't be sold. Online rules: the guest's cutoff and booking window,
 * extras that need notice refused rather than noted.
 *
 * @param {State} s
 * @param {Trip} trip
 * @param {string | null} holdId The guest's own hold, which mustn't count against them.
 */
function readTrip(s, trip, holdId) {
  const slot = s.slots.find((sl) => sl.id === trip.slotId)
  if (!slot || slot.status !== 'open') return /** @type {const} */ ({ error: 'This departure isn’t available any more. Choose another time.' })
  const l = lookup(s)
  const yacht = l.yachts.get(slot.yachtId)
  const experience = l.experiences.get(slot.experienceId)
  if (!yacht || !experience || experience.onlineBooking === false) return /** @type {const} */ ({ error: 'This trip can’t be booked online. Contact us and we’ll arrange it.' })
  const guests = sizeOf(trip.party)
  if (trip.party.adults < 1) return /** @type {const} */ ({ error: 'At least one adult needs to come along.' })
  const addons = bookedAddons(s, experience.id, trip.addons)
  const extra = extraMinutes(s, addons)
  const check = checkAvailability(s, {
    yachtId: yacht.id,
    experienceId: experience.id,
    variantId: slot.variantId,
    startsAt: slot.starts_at,
    guests,
    extraMinutes: extra,
    addons,
    online: true,
    ignoreHolds: holdId ? [holdId] : [],
  })
  if (!check.ok) return /** @type {const} */ ({ error: check.message, code: check.code })
  const late = lateAddon(s, addons, slot.starts_at, experience)
  if (late) return /** @type {const} */ ({ error: `${late.name} needs ${noticeWords(late.leadMinutes)} notice. Take it off, or choose a later departure.` })
  const priced = priceTrip(s, { yachtId: yacht.id, experienceId: experience.id, variantId: slot.variantId, startsAt: slot.starts_at, guests, addons, discountCode: trip.promo.trim() || null })
  if (!priced) return /** @type {const} */ ({ error: 'This trip can’t be priced online right now. Contact us and we’ll quote it.' })
  if (priced.why.discounts.codeProblem) return /** @type {const} */ ({ error: priced.why.discounts.codeProblem })
  return { slot, yacht, experience, guests, addons, extra, priced }
}

/**
 * Hold the departure while the guest gives their details and pays — the
 * company's hold length (15 minutes unless it sets its own). The seats, or
 * the whole yacht on a private charter, come back on their own if it runs out.
 *
 * @param {Trip & { channel?: 'widget' | 'website' }} input
 * @returns {Result & { expiresAt?: string }}
 */
export function placeHold(input) {
  const s = getState()
  const trip = readTrip(s, input, null)
  if ('error' in trip) return fail(trip.error)
  const missing = liveQuestions(trip.experience).find((q) => q.required && !q.perGuest && !input.answers[q.id]?.trim())
  if (missing) return fail(`Answer “${missing.label}” first.`)
  const minutes = s.workspace.scheduling?.holdMinutes ?? 15
  const at = clockNow()
  const hold = {
    id: newId('hold'),
    slotId: trip.slot.id,
    seats: trip.guests,
    channel: input.channel ?? 'widget',
    token: `h_${token().slice(0, 6)}`,
    startedAt: at,
    expiresAt: addMinutes(at, minutes),
    status: 'active',
  }
  commit((st) => ({ ...st, holds: [...st.holds, hold] }))
  return { ok: true, id: hold.id, expiresAt: hold.expiresAt }
}

/**
 * Let the guest's hold go — they've gone back to change the date or the
 * party, or started again. A hold already over needs nothing.
 *
 * @param {string} id
 * @returns {Result}
 */
export function releaseCheckoutHold(id) {
  const hold = getState().holds.find((h) => h.id === id)
  if (!hold || hold.status !== 'active') return { ok: true }
  commit((st) => ({
    ...st,
    holds: st.holds.map((h) => (h.id === id ? { ...h, status: 'released', releasedBy: 'Customer', reason: 'The guest changed their trip before paying.' } : h)),
  }))
  return { ok: true }
}

/**
 * Whether a card is plausible: a Luhn-valid number, an expiry that hasn't
 * passed and a security code. The sample checks shape only; a real gateway
 * decides.
 *
 * @param {{ number: string, expiry: string, cvc: string }} card
 * @param {string} today
 */
function cardProblem(card, today) {
  const digits = card.number.replace(/[\s-]/g, '')
  if (!/^\d{13,19}$/.test(digits)) return 'Enter the card number.'
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) d = d * 2 > 9 ? d * 2 - 9 : d * 2
    sum += d
  }
  if (sum % 10 !== 0) return 'That card number isn’t right — check it and try again.'
  const m = card.expiry.replace(/\s/g, '').match(/^(\d{2})\/(\d{2})$/)
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return 'Enter the expiry as MM/YY.'
  if (`20${m[2]}-${m[1]}` < today.slice(0, 7)) return 'This card has expired. Use another card.'
  if (!/^\d{3,4}$/.test(card.cvc.trim())) return 'Enter the 3- or 4-digit security code.'
  return null
}

/** The test card that's always declined — so the sample can show a decline. */
export const DECLINED_CARD = '4000 0000 0000 0002'

/**
 * A customer record for this email: theirs if they've booked before, else a
 * new one. Returns the customer list to commit and the id.
 *
 * @param {State} s
 * @param {Contact} contact
 * @param {string} firstVia
 */
function customerFor(s, contact, firstVia) {
  const email = contact.email.trim().toLowerCase()
  const known = s.customers.find((c) => !isErased(c) && c.email?.toLowerCase() === email)
  if (known) return { id: known.id, customers: s.customers, isNew: false }
  const id = newId('c')
  const at = clockNow()
  return {
    id,
    isNew: true,
    customers: [
      ...s.customers,
      {
        id,
        name: contact.name.trim(),
        email,
        phone: contact.phone.trim(),
        language: 'en',
        tags: [],
        notes: [],
        consents: [],
        privacyRequests: [],
        erasedAt: null,
        since: s.workspace.today,
        firstVia,
        createdAt: at,
        updatedAt: at,
        audit: [{ id: newId('audit'), at, actor: contact.name.trim(), action: `Customer record created · ${firstVia}` }],
      },
    ],
  }
}

/** @param {Contact} c */
function contactProblem(c) {
  if (!c.name.trim()) return 'Enter the lead guest’s name.'
  if (!EMAIL.test(c.email.trim())) return 'Enter an email address — your confirmation goes there.'
  return null
}

/**
 * A My Trips sign-in link for the guest, good for the usual link time.
 *
 * @param {string} customerId
 * @param {string} email
 * @param {string} at
 */
const portalLink = (customerId, email, at) => ({
  token: token(),
  email: email.trim().toLowerCase(),
  customerId,
  issuedAt: at,
  expiresAt: new Date(Date.parse(at) + LINK_MINUTES * 60000).toISOString(),
  usedAt: null,
})

/**
 * Pay the deposit (or the whole price, when that's the terms) and book the
 * trip against the guest's hold.
 *
 * Refused, with the reason and a `code` to branch on, when the hold has run
 * out (`HOLD_EXPIRED` — start again, never a dead end), the card is declined
 * (`CARD_DECLINED` — the hold stays), or the price is no longer the one the
 * guest saw (`PRICE_CHANGED` — both totals, never a silent change).
 *
 * @param {{
 *   holdId: string,
 *   trip: Trip,
 *   contact: Contact,
 *   consents: { terms: boolean, marketing: boolean },
 *   card: { number: string, expiry: string, cvc: string },
 *   expectedTotal: import('../domain/money').Money,
 * }} input
 * @returns {Result & { code?: string, token?: string }}
 */
export function completeCheckout(input) {
  const s = getState()
  const now = clockNow()
  const hold = s.holds.find((h) => h.id === input.holdId)
  if (!hold || hold.status !== 'active' || hold.expiresAt <= now) {
    return { ok: false, code: 'HOLD_EXPIRED', error: 'Your reservation window ended, so the departure was released. Check availability again — your choices are kept.' }
  }
  if (hold.slotId !== input.trip.slotId) return fail('Your reservation is for a different departure. Check availability again.')
  const who = contactProblem(input.contact)
  if (who) return fail(who)
  if (!input.consents.terms) return fail('Agree to the booking terms and cancellation policy to book.')
  const card = cardProblem(input.card, s.workspace.today)
  if (card) return { ok: false, code: 'CARD_INVALID', error: card }

  const trip = readTrip(s, input.trip, hold.id)
  if ('error' in trip) return fail(trip.error)
  const { slot, yacht, experience, guests, addons, extra, priced } = trip
  if (priced.total.amount_cents !== input.expectedTotal.amount_cents) {
    return {
      ok: false,
      code: 'PRICE_CHANGED',
      error: `The price changed while you were checking out: it was ${formatMoney(input.expectedTotal, { cents: true })} and is now ${formatMoney(priced.total, { cents: true })}. Review the new price, then pay.`,
    }
  }
  if (input.card.number.replace(/[\s-]/g, '') === DECLINED_CARD.replace(/\s/g, '')) {
    return { ok: false, code: 'CARD_DECLINED', error: `Your card was declined. Nothing was charged, and your reservation is still held — try another card.` }
  }

  const terms = termsFor(s, yacht.id, experience.id)
  const departure = localDate(slot.starts_at, yacht.timezone)
  const schedule = paymentSchedule({ total: priced.total, deposit: terms.deposit, bookedOn: s.workspace.today, departureDate: departure })
  const due = schedule[0]
  const ref = nextReference(s)
  const contact = { name: input.contact.name.trim(), email: input.contact.email.trim().toLowerCase(), phone: input.contact.phone.trim() }
  const { id: customerId, customers: withCustomer } = customerFor(s, contact, `${CHANNELS.widget.toLowerCase()} booking ${ref}`)
  const customers = withCustomer.map((c) =>
    c.id === customerId
      ? { ...c, consents: [...c.consents, { id: newId(`${customerId}-consent`), kind: 'marketing_email', granted: input.consents.marketing, at: now, source: 'checkout', by: 'Customer', note: `Booking ${ref}` }] }
      : c,
  )
  const reference = `pi_${token().slice(0, 14)}`
  const link = portalLink(customerId, contact.email, now)
  const paid = formatMoney(due.amount, { cents: true })

  /** @type {State['bookings'][number]} */
  const record = {
    id: ref,
    customerId,
    contact,
    yachtId: yacht.id,
    experienceId: experience.id,
    offeringId: offeringFor(s, yacht.id, experience.id)?.id ?? '',
    variantId: slot.variantId,
    channel: 'widget',
    status: 'confirmed',
    starts_at: slot.starts_at,
    ends_at: addMinutes(slot.starts_at, tripMinutes(experience, slot.variantId) + extra),
    timezone: yacht.timezone,
    bookedAt: now,
    party: { ...input.trip.party },
    guests: resizeGuests(ref, [{ id: `${ref}-g1`, name: contact.name, type: 'adult', waiver: 'awaiting', answers: {} }], input.trip.party),
    answers: Object.fromEntries(Object.entries(input.trip.answers).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
    notes: input.trip.notes.trim(),
    addons,
    custom: [],
    gratuityPercent: 0,
    price: { lines: priced.lines, total: priced.total, rate: priced.rate },
    terms,
    schedule,
    payments: [{ id: `${ref}-p1`, at: now, amount: due.amount, method: 'card', reference, lineId: due.id, state: 'captured', auto: false }],
    refunds: [],
    documents: experience.documents.agreement
      ? [{ id: `${ref}-agreement`, name: 'Charter agreement', version: currentVersions(s).agreement ?? 'v2.1', status: 'awaiting', signedAt: null, signedBy: contact.name }]
      : [],
    waiversRequired: experience.documents.waiver,
    documentVersions: currentVersions(s),
    assignments: [],
    resources: allocationsFor(s, { yachtId: yacht.id, experienceId: experience.id, guests, addons }),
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
      { id: newId('audit'), at: now, actor: contact.name, action: 'Booking created · booking widget checkout' },
      { id: newId('audit'), at: now, actor: 'System', action: `Terms snapshotted (${terms.cancellation.name} v${terms.cancellation.version}) · payment schedule written` },
      { id: newId('audit'), at: now, actor: 'System', action: `Payment ${reference} of ${paid} captured · ${due.label.toLowerCase()}` },
      { id: newId('audit'), at: now, actor: 'System', action: `Confirmation emailed to ${contact.email}` },
    ],
  }

  commit((st) => ({
    ...st,
    customers,
    bookings: [...st.bookings, record],
    holds: st.holds.map((h) => (h.id === hold.id ? { ...h, status: 'converted', bookingId: ref } : h)),
    portalLinks: [...st.portalLinks, link],
    mailbox: [
      {
        id: newId('mail'),
        at: now,
        to: contact.email,
        subject: `Booking confirmed · ${ref} · ${st.workspace.company}`,
        text: `Hi ${contact.name.split(' ')[0]}, you’re booked: ${experience.name} on ${yacht.name}, ${formatDateTime(slot.starts_at, yacht.timezone)}. We’ve taken ${paid}. Sign your documents and manage your trip in My Trips.`,
        link: `/my-trips/link/${link.token}`,
      },
      ...st.mailbox,
    ].slice(0, 50),
  }))
  return { ok: true, id: ref, token: link.token }
}

/**
 * Email the trip as a quote (PRD §8.2 Screen 5 "Email me this quote"): the
 * same lines, saved with an expiry, for the guest to book later from My
 * Trips. It holds nothing — the departure stays on sale until someone books.
 *
 * @param {{ trip: Trip, contact: Contact }} input
 * @returns {Result & { expiresOn?: string }}
 */
export function emailQuote(input) {
  const s = getState()
  const who = contactProblem({ ...input.contact, name: input.contact.name || 'Guest' })
  if (who) return fail(who)
  const trip = readTrip(s, input.trip, null)
  if ('error' in trip) return fail(trip.error)
  const { slot, yacht, experience, addons, extra, priced } = trip
  const now = clockNow()
  const ref = nextReference(s)
  const contact = { name: input.contact.name.trim() || 'Guest', email: input.contact.email.trim().toLowerCase(), phone: '' }
  const { id: customerId, customers } = customerFor(s, contact, `${CHANNELS.widget.toLowerCase()} quote ${ref}`)
  const expiresOn = addDays(s.workspace.today, 7)
  const link = portalLink(customerId, contact.email, now)

  /** @type {State['bookings'][number]} */
  const record = {
    id: ref,
    customerId,
    contact,
    yachtId: yacht.id,
    experienceId: experience.id,
    offeringId: offeringFor(s, yacht.id, experience.id)?.id ?? '',
    variantId: variantFor(experience, slot.variantId)?.id ?? null,
    channel: 'widget',
    status: 'quote',
    starts_at: slot.starts_at,
    ends_at: addMinutes(slot.starts_at, tripMinutes(experience, slot.variantId) + extra),
    timezone: yacht.timezone,
    bookedAt: now,
    party: { ...input.trip.party },
    guests: resizeGuests(ref, [{ id: `${ref}-g1`, name: contact.name, type: 'adult', waiver: 'awaiting', answers: {} }], input.trip.party),
    answers: Object.fromEntries(Object.entries(input.trip.answers).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
    notes: input.trip.notes.trim(),
    addons,
    custom: [],
    gratuityPercent: 0,
    price: { lines: priced.lines, total: priced.total, rate: priced.rate },
    terms: termsFor(s, yacht.id, experience.id),
    schedule: [],
    payments: [],
    refunds: [],
    documents: [],
    waiversRequired: experience.documents.waiver,
    documentVersions: {},
    assignments: [],
    resources: [],
    crewOverride: null,
    checkIn: null,
    damageHold: null,
    departedAt: null,
    returnedAt: null,
    quote: { state: 'sent', version: 1, expiresOn, sentAt: now },
    cancellation: null,
    flag: null,
    rebookedFrom: null,
    rebookedTo: null,
    audit: [
      { id: newId('audit'), at: now, actor: contact.name, action: 'Quote created · booking widget' },
      { id: newId('audit'), at: now, actor: 'System', action: `Quote emailed to ${contact.email}` },
    ],
  }

  commit((st) => ({
    ...st,
    customers,
    bookings: [...st.bookings, record],
    portalLinks: [...st.portalLinks, link],
    mailbox: [
      {
        id: newId('mail'),
        at: now,
        to: contact.email,
        subject: `Your quote · ${experience.name} on ${yacht.name} · ${st.workspace.company}`,
        text: `Here’s your quote for ${formatDateTime(slot.starts_at, yacht.timezone)}: ${formatMoney(priced.total, { cents: true })}. It’s good until ${expiresOn}. The departure isn’t held — book in My Trips while it’s still free.`,
        link: `/my-trips/link/${link.token}`,
      },
      ...st.mailbox,
    ].slice(0, 50),
  }))
  return { ok: true, id: ref, expiresOn }
}
