import { formatMoney, money, sumMoney, subtractMoney } from './money'
import { BOOKING_STATUS, EXPERIENCE_STATUS, OFFERING_STATUS, QUOTE_STATE } from './status'
import { reasonMessage } from './reasons'
import { snapshotTerms } from './policy'
import { CREW_TRAVEL_MINUTES, awayLabel, awayOn, certificateWarning, hoursLabel, priorityLabel, priorityOn, roleProblem } from './crew'
import { demandFor, requirementsFor, shortfall } from './resources'
import { listJoin } from '../lib/text'
import { CONNECTED } from '../api/source'
import { blockOn, isInFleet, occupiedWindow, resolveYacht, windowLabel } from './yachts'
import { cutoffLabel, inStartBand, mergeCrew, ruleApplies, startBandLabel, tripBuffers, tripMinutes, variantFor } from './experiences'
import { inSeason, resolveOffering, seasonLabel } from './offerings'
import { isOnSlot, slotCapacity, slotFor } from './slots'
import {
  addMinutes,
  daysBetween,
  formatCalendarDate,
  formatDate,
  formatTime,
  localDate,
  localTime,
  minutesBetween,
  zoneLabel,
} from './time'

/**
 * Booking selectors — everything a screen shows about a booking that is not
 * stored on it.
 *
 * Payment progress, document readiness, crew coverage and quote expiry are all
 * derived here from the raw record, never stored alongside it, so they cannot
 * drift out of step. The list, the detail page, the dashboard and the day sheet
 * all read the same answers.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 */

export const CHANNELS = {
  website: 'Website',
  widget: 'Booking widget',
  phone: 'Phone',
  walk_in: 'Walk-in',
  partner: 'Partner API',
  // The booking service's own default for a booking made through it.
  admin: 'Staff',
}

/** Statuses that hold inventory: the hull is committed to this trip. */
const LIVE = new Set(['held', 'pending_payment', 'confirmed', 'checked_in', 'in_progress'])

/** Statuses that end a booking. Nothing more can be done except read it. */
const CLOSED = new Set([
  'completed',
  'cancelled_by_customer',
  'cancelled_by_operator',
  'rebooked',
  'no_show',
  'expired',
  'abandoned',
])

/** @param {Booking} b */
export const isLive = (b) => LIVE.has(b.status)
/** @param {Booking} b */
export const isClosed = (b) => CLOSED.has(b.status)
/** @param {Booking} b */
export const isQuote = (b) => b.status === 'quote'
/** @param {Booking} b */
export const isCancelled = (b) => b.status === 'cancelled_by_customer' || b.status === 'cancelled_by_operator'

/* ---------------------------------------------------------------------------
   Lookups
--------------------------------------------------------------------------- */

/** @type {WeakMap<State, ReturnType<typeof buildLookup>>} */
const lookups = new WeakMap()

/** @param {State} s */
function buildLookup(s) {
  const index = (list) => new Map(list.map((x) => [x.id, x]))
  const yachts = s.yachts.map((y) => resolveYacht(y, s))
  const yachtMap = index(yachts)
  const experienceMap = index(s.experiences)
  const resolved = s.offerings
    .filter((o) => yachtMap.has(o.yachtId) && experienceMap.has(o.experienceId))
    .map((o) => resolveOffering(s, o, yachtMap.get(o.yachtId), experienceMap.get(o.experienceId)))
  return {
    /** Resolved yachts: guest ceiling, marina, zone and buffers filled in (domain/yachts.js). */
    yachts: yachtMap,
    yachtList: yachts,
    fleets: index(s.fleets),
    experiences: experienceMap,
    offerings: index(s.offerings),
    /** Resolved offerings: capacity, price, policy, crew and buffers down the chain (domain/offerings.js). */
    resolvedOfferings: index(resolved),
    offeringList: resolved,
    customers: index(s.customers),
    crew: index(s.crew),
    addons: index(s.addons),
    bookings: index(s.bookings),
  }
}

/**
 * Id → record maps, built once per state snapshot.
 *
 * @param {State} s
 */
export function lookup(s) {
  let l = lookups.get(s)
  if (!l) {
    l = buildLookup(s)
    lookups.set(s, l)
  }
  return l
}

/**
 * Every resolved yacht, in fleet order — drafts and retired hulls included.
 *
 * @param {State} s
 */
export function allYachts(s) {
  return lookup(s).yachtList
}

/**
 * Yachts a booking can be placed on: published and not retired. A hull in
 * maintenance is still listed — the availability check says why a date fails.
 *
 * @param {State} s
 */
export function bookableYachts(s) {
  return lookup(s).yachtList.filter(isInFleet)
}

/**
 * The resolved offering for a yacht and an experience, or null when this yacht
 * doesn't run it.
 *
 * @param {State} s
 * @param {string} yachtId
 * @param {string} experienceId
 */
export function offeringFor(s, yachtId, experienceId) {
  return lookup(s).offeringList.find((o) => o.yachtId === yachtId && o.experienceId === experienceId) ?? null
}

/**
 * The terms a new booking on this yacht and experience is sold under —
 * offering, then tour type, then the company default — as the snapshot the
 * booking will keep.
 *
 * @param {State} s
 * @param {string} yachtId
 * @param {string} experienceId
 * @returns {import('./policy').Terms}
 */
export function termsFor(s, yachtId, experienceId) {
  const offering = offeringFor(s, yachtId, experienceId)
  if (offering) {
    const t = offering.terms
    return snapshotTerms({ cancellation: t.cancellation.policy, deposit: t.deposit.policy, weather: t.weather.policy })
  }
  const x = s.experiences.find((e) => e.id === experienceId)
  /** @template {{ id: string }} P @param {P[]} list @param {string | undefined} id */
  const pick = (list, id) => list.find((p) => p.id === id) ?? list[0]
  return snapshotTerms({
    cancellation: pick(s.cancellationPolicies, x?.cancellationPolicyId),
    deposit: pick(s.depositPolicies, x?.depositPolicyId),
    weather: pick(s.weatherPolicies, x?.weatherPolicyId),
  })
}

/**
 * The lead guest as this booking recorded them (SDD §3.11): the snapshot taken
 * when it was made, so a later profile edit can't rewrite a past manifest.
 * Falls back to the customer record for a booking made before snapshots.
 *
 * @param {Booking} b
 * @param {State} s
 * @returns {{ name: string, email: string | null, phone: string | null } | null}
 */
export function contactOf(b, s) {
  if (b.contact) return b.contact
  const c = lookup(s).customers.get(b.customerId)
  return c ? { name: c.name, email: c.email, phone: c.phone } : null
}

/* ---------------------------------------------------------------------------
   Money
--------------------------------------------------------------------------- */

/**
 * A payment record that moved money. Failed attempts and charges waiting on
 * the customer (3-D Secure) stay on the booking as history, but count for
 * nothing. Records from before payment states existed were all captures.
 *
 * @param {{ state?: string }} p
 */
export const isCaptured = (p) => (p.state ?? 'captured') === 'captured'

/**
 * Everything captured from the customer, before refunds. Connected, the
 * booking service's ledger total — its payments aren't read one by one yet,
 * and its total is already net of refunds.
 *
 * @param {Booking} b
 */
export function amountCaptured(b) {
  if (b.api?.money) return money(b.api.money.paid, b.price.total.currency)
  return sumMoney(b.payments.filter(isCaptured).map((p) => p.amount), b.price.total.currency)
}

/** @param {Booking} b */
export function amountRefunded(b) {
  return sumMoney(b.refunds.map((r) => r.amount), b.price.total.currency)
}

/** Net money held against the booking. @param {Booking} b */
export function amountPaid(b) {
  return subtractMoney(amountCaptured(b), amountRefunded(b))
}

/** What is still owed. Never below zero; nothing is owed on a closed booking. @param {Booking} b */
export function outstanding(b) {
  if (isQuote(b) || isClosed(b)) return money(0, b.price.total.currency)
  const owed = b.price.total.amount_cents - amountCaptured(b).amount_cents
  return money(Math.max(0, owed), b.price.total.currency)
}

/**
 * Schedule lines with their live state. Captured money is allocated to lines in
 * order, so a part-payment settles the deposit before it touches the balance.
 *
 * @param {Booking} b
 * @param {string} today
 */
export function scheduleLines(b, today) {
  let pool = amountCaptured(b).amount_cents
  return b.schedule.map((line) => {
    const applied = Math.min(pool, line.amount.amount_cents)
    pool -= applied
    const settled = applied >= line.amount.amount_cents
    const dueIn = daysBetween(today, line.due_date)
    /** @type {'paid'|'overdue'|'due'|'scheduled'} */
    const state = settled ? 'paid' : dueIn < 0 ? 'overdue' : dueIn === 0 ? 'due' : 'scheduled'
    return {
      ...line,
      paid: money(applied, line.amount.currency),
      remaining: money(line.amount.amount_cents - applied, line.amount.currency),
      state,
      stateLabel: { paid: 'Paid', overdue: 'Overdue', due: 'Due', scheduled: 'Scheduled' }[state],
    }
  })
}

/**
 * The payment badge: where the money stands, in the words PRD §7.2 uses.
 *
 * @param {Booking} b
 * @param {string} today
 * @returns {string | null}
 */
export function paymentLabel(b, today) {
  if (isQuote(b)) return null
  const captured = amountCaptured(b).amount_cents
  const refunded = amountRefunded(b).amount_cents

  if (isClosed(b)) {
    if (refunded > 0) return refunded >= captured ? 'Refunded' : 'Partially refunded'
    if (b.refunds.some((r) => r.state === 'requested')) return 'Refund requested'
    return captured > 0 ? 'Paid in full' : 'No payment due'
  }

  const lines = scheduleLines(b, today)
  if (!lines.length) return 'No payment due'
  if (lines.every((l) => l.state === 'paid')) return 'Paid in full'
  if (lines.some((l) => l.state === 'overdue')) return 'Balance overdue'
  if (lines.some((l) => l.state === 'due')) return captured > 0 ? 'Balance due' : 'Deposit due'
  return captured > 0 ? 'Deposit paid' : 'No payment due'
}

/* ---------------------------------------------------------------------------
   Documents, crew, readiness
--------------------------------------------------------------------------- */

/**
 * Signatures this booking still needs. What is required was fixed when it was
 * booked — the experience's document settings at the time — so a later change
 * to the experience never makes an old booking look incomplete.
 *
 * @param {Booking} b
 */
export function documentStatus(b) {
  if (b.api?.kind === 'booking') return apiDocumentStatus(b)
  const agreement = b.documents.find((d) => d.name === 'Charter agreement') ?? null
  const waiversRequired = b.waiversRequired !== false
  const signedWaivers = b.guests.filter((g) => g.waiver === 'signed').length
  const agreementSigned = agreement ? agreement.status === 'signed' : true
  return {
    agreementRequired: Boolean(agreement),
    agreementSigned,
    waiversRequired,
    waiversSigned: signedWaivers,
    waiversTotal: b.guests.length,
    complete: agreementSigned && (!waiversRequired || signedWaivers === b.guests.length),
  }
}

/**
 * Connected, the documents the booking service issued for the booking — one
 * of each its tour type asks for, signed once for the party. A voided one
 * doesn't count; the service issues it again before it confirms. Until a
 * booking's documents are read they're taken as complete, so nothing is
 * flagged on a guess.
 *
 * @param {Booking} b
 */
function apiDocumentStatus(b) {
  const live = b.documents.filter((d) => d.status !== 'voided' && (d.api?.required || d.api?.beforeConfirmation))
  const signed = live.filter((d) => d.status === 'signed').length
  const known = b.api?.documents !== null && b.api?.documents !== undefined
  return {
    agreementRequired: live.length > 0,
    agreementSigned: !known || signed === live.length,
    waiversRequired: false,
    waiversSigned: 0,
    waiversTotal: 0,
    complete: !known || signed === live.length,
    required: live.length,
    signed,
  }
}

/** Minutes the guests are aboard. @param {{ starts_at: string, ends_at: string }} b */
const tripLength = (b) => Math.round((new Date(b.ends_at).getTime() - new Date(b.starts_at).getTime()) / 60000)

/**
 * The roles this trip needs, each paired with who fills it. Requirements merge
 * per role — the yacht's baseline, then the experience, then the offering
 * (SDD §4.6) — and apply by party size or trip length ("mate required above
 * 12 guests", "mate on trips over 5 h").
 *
 * @param {Booking} b
 * @param {State} s
 */
export function crewSlots(b, s) {
  const { yachts, experiences, crew, resolvedOfferings } = lookup(s)
  const yacht = yachts.get(b.yachtId)
  const experience = experiences.get(b.experienceId)
  const offering = resolvedOfferings.get(b.offeringId)
  const rules = offering?.yachtId === b.yachtId ? offering.crew : yacht ? mergeCrew(yacht, experience, null) : []
  const size = b.guests.length
  const minutes = tripLength(b)
  /** @type {{ key: string, role: string, assignment: Booking['assignments'][number] | null, person: State['crew'][number] | null, requiredBecause?: string }[]} */
  const slots = []
  const seen = new Map()
  for (const req of rules) {
    if (!ruleApplies(req, size, minutes)) continue
    const taken = b.assignments.filter((a) => a.role === req.role && a.state !== 'declined' && a.state !== 'released')
    const start = seen.get(req.role) ?? 0
    for (let i = 0; i < req.count; i++) {
      const assignment = taken[start + i] ?? null
      slots.push({
        key: `${req.role}-${start + i}`,
        role: req.role,
        assignment,
        person: assignment ? crew.get(assignment.crewId) ?? null : null,
        requiredBecause: req.aboveGuests
          ? `Required above ${req.aboveGuests} guests`
          : req.aboveMinutes
            ? `Required on trips over ${Math.round(req.aboveMinutes / 60)} hours`
            : req.source === 'experience'
              ? `Required for ${experience?.name ?? 'this experience'}`
              : req.source === 'offering'
                ? 'Required on this offering'
                : undefined,
      })
    }
    seen.set(req.role, start + req.count)
  }
  return slots
}

/** A slot counts as filled once someone has accepted it (PRD §11.3 Screen 25). */
const FILLED = new Set(['accepted', 'completed'])

/**
 * What stands between this trip and check-in (PRD §11.3 Screen 28).
 *
 * @param {Booking} b
 * @param {State} s
 */
export function readiness(b, s) {
  const slots = crewSlots(b, s)
  // Accepted isn't enough if something has broken since — a lapsed licence, time off.
  const unfilled = slots.filter(
    (slot) =>
      !slot.assignment ||
      !FILLED.has(slot.assignment.state) ||
      (slot.person && isLive(b) && b.status !== 'in_progress' && !crewEligibility(s, slot.person, tripFor(b, slot.role)).ok),
  )
  const docs = documentStatus(b)
  const owed = outstanding(b)
  const checks = [
    {
      id: 'crew',
      ok: unfilled.length === 0,
      label:
        unfilled.length === 0
          ? 'Crew confirmed'
          : `${listJoin([...new Set(unfilled.map((u) => u.role))].map((r, i) => (i === 0 ? r : r.toLowerCase())))} not confirmed`,
    },
    {
      id: 'documents',
      ok: docs.complete,
      label: 'required' in docs
        ? docs.complete
          ? docs.required
            ? `${docs.required === 1 ? 'Document' : 'Documents'} signed`
            : 'No documents required'
          : `${docs.required - docs.signed} of ${docs.required} ${docs.required === 1 ? 'document' : 'documents'} unsigned`
        : docs.complete
        ? docs.agreementRequired && docs.waiversRequired
          ? 'Agreement and waivers signed'
          : docs.agreementRequired
            ? 'Agreement signed'
            : docs.waiversRequired
              ? 'Waivers signed'
              : 'No documents required'
        : !docs.agreementSigned
          ? 'Charter agreement unsigned'
          : `${docs.waiversTotal - docs.waiversSigned} of ${docs.waiversTotal} waivers unsigned`,
    },
    {
      id: 'balance',
      ok: owed.amount_cents === 0,
      label: owed.amount_cents === 0 ? 'Balance settled' : `${formatMoney(owed, { cents: true })} outstanding`,
    },
  ]
  return { checks, ready: checks.every((c) => c.ok), unfilledRoles: unfilled.map((u) => u.role) }
}

/**
 * The quote badge, with "expiring" surfaced two days out.
 *
 * @param {Booking} b
 * @param {string} today
 */
export function quoteLabel(b, today) {
  if (!b.quote) return null
  if ((b.quote.state === 'sent' || b.quote.state === 'open') && daysBetween(today, b.quote.expiresOn) <= 2) {
    return daysBetween(today, b.quote.expiresOn) < 0 ? QUOTE_STATE.expired : 'Quote expiring'
  }
  return QUOTE_STATE[b.quote.state]
}

/* ---------------------------------------------------------------------------
   The row view
--------------------------------------------------------------------------- */

/** @type {WeakMap<State, Map<string, ReturnType<typeof buildView>>>} */
const views = new WeakMap()

/**
 * @param {Booking} b
 * @param {State} s
 */
function buildView(b, s) {
  const { yachts, experiences, customers, resolvedOfferings } = lookup(s)
  const today = s.workspace.today
  const tz = b.timezone
  const ready = readiness(b, s)
  const captain = crewSlots(b, s).find((slot) => slot.role === 'Captain')
  const experience = experiences.get(b.experienceId)
  const offering = resolvedOfferings.get(b.offeringId) ?? null
  const variant = experience && b.variantId ? variantFor(experience, b.variantId) : null
  return {
    id: b.id,
    booking: b,
    customer: customers.get(b.customerId),
    yacht: yachts.get(b.yachtId),
    experience,
    offering,
    variantLabel: variant?.label ?? null,
    departurePoint: offering?.departurePoint.value ?? yachts.get(b.yachtId)?.marina ?? '',
    date: localDate(b.starts_at, tz),
    dateLabel: formatDate(b.starts_at, tz, 'short'),
    // A connected quote priced on a date alone has no time until it's booked.
    timeLabel: b.api?.timeKnown === false ? 'Time to agree' : formatTime(b.starts_at, tz),
    endTimeLabel: formatTime(b.ends_at, tz),
    zone: zoneLabel(b.starts_at, tz),
    guests: b.guests.length,
    total: b.price.total,
    paid: amountPaid(b),
    outstanding: outstanding(b),
    status: b.status,
    statusLabel: b.quote && isQuote(b) ? quoteLabel(b, today) : BOOKING_STATUS[b.status],
    paymentLabel: paymentLabel(b, today),
    quoteExpiresOn: b.quote?.expiresOn ?? null,
    captainName: captain?.person && captain.assignment && FILLED.has(captain.assignment.state) ? captain.person.name : null,
    crewPending: ready.unfilledRoles.length > 0,
    documentsComplete: documentStatus(b).complete,
    ready: ready.ready,
    checks: ready.checks,
    flagged: Boolean(b.flag),
    channelLabel: CHANNELS[b.channel] ?? b.channel,
  }
}

/** @typedef {ReturnType<typeof buildView>} BookingView */

/**
 * The denormalised booking a list row or card renders. Cached per state
 * snapshot, so a list re-derives only when something actually changed.
 *
 * @param {Booking} b
 * @param {State} s
 */
export function bookingView(b, s) {
  let cache = views.get(s)
  if (!cache) {
    cache = new Map()
    views.set(s, cache)
  }
  let v = cache.get(b.id)
  if (!v) {
    v = buildView(b, s)
    cache.set(b.id, v)
  }
  return v
}

/** @param {State} s */
export function allBookingViews(s) {
  return s.bookings.map((b) => bookingView(b, s))
}

/* ---------------------------------------------------------------------------
   Lists: queues, filters, sorting
--------------------------------------------------------------------------- */

export const QUEUES = [
  { id: 'all', label: 'All' },
  { id: 'attention', label: 'Needs attention' },
  { id: 'ready', label: 'Ready for check-in' },
  { id: 'quotes', label: 'Quotes' },
  { id: 'closed', label: 'Closed' },
]

/**
 * @param {BookingView} v
 * @param {string} queue
 */
export function inQueue(v, queue) {
  const b = v.booking
  switch (queue) {
    case 'attention':
      return isLive(b) && (!v.ready || v.flagged || v.paymentLabel === 'Balance overdue')
    case 'ready':
      return isLive(b) && v.ready && !v.flagged
    case 'quotes':
      return isQuote(b)
    case 'closed':
      return isClosed(b)
    default:
      return true
  }
}

/** Status filter options — lifecycle states plus the four quote states (PRD §11.3 Screen 19). */
export const STATUS_FILTERS = [
  // Connected, staff bookings start on hold until they're confirmed.
  ...(CONNECTED ? [{ value: 'held', label: 'On hold' }] : []),
  { value: 'confirmed', label: 'Confirmed' },
  ...(CONNECTED ? [] : [{ value: 'checked_in', label: 'Checked in' }]),
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled_by_customer', label: 'Cancelled by customer' },
  { value: 'cancelled_by_operator', label: 'Cancelled by operator' },
  // The booking service has no check-in, rebooked or no-show status.
  ...(CONNECTED
    ? []
    : [
        { value: 'rebooked', label: 'Rebooked' },
        { value: 'no_show', label: 'No-show' },
      ]),
  ...(CONNECTED ? [{ value: 'quote:open', label: 'Quote · open' }] : [{ value: 'quote:draft', label: 'Quote · draft' }, { value: 'quote:sent', label: 'Quote · sent' }]),
  { value: 'quote:accepted', label: 'Quote · accepted' },
  { value: 'quote:expired', label: 'Quote · expired' },
  ...(CONNECTED ? [] : [{ value: 'quote:superseded', label: 'Quote · superseded' }]),
]

export const PAYMENT_FILTERS = [
  'Deposit due',
  'Deposit paid',
  'Balance due',
  'Balance overdue',
  'Paid in full',
  'Refunded',
  'Partially refunded',
]

/**
 * @typedef {{
 *   q?: string, queue?: string, status?: string, payment?: string, yacht?: string,
 *   experience?: string, channel?: string, from?: string, to?: string, flagged?: boolean,
 * }} BookingFilters
 */

/**
 * @param {BookingView[]} list
 * @param {BookingFilters} f
 */
export function filterBookings(list, f) {
  const q = f.q?.trim().toLowerCase()
  return list.filter((v) => {
    const b = v.booking
    if (f.queue && !inQueue(v, f.queue)) return false
    if (f.status) {
      if (f.status.startsWith('quote:')) {
        if (b.quote?.state !== f.status.slice(6)) return false
      } else if (b.status !== f.status) return false
    }
    if (f.payment && v.paymentLabel !== f.payment) return false
    if (f.yacht && b.yachtId !== f.yacht) return false
    if (f.experience && b.experienceId !== f.experience) return false
    if (f.channel && b.channel !== f.channel) return false
    if (f.from && v.date < f.from) return false
    if (f.to && v.date > f.to) return false
    if (f.flagged && !v.flagged) return false
    if (q) {
      const haystack = [v.id, v.customer?.name, v.customer?.email, v.yacht?.name, v.experience?.name]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })
}

export const SORTS = {
  departure: (a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at),
  reference: (a, b) => a.id.localeCompare(b.id),
  guest: (a, b) => (a.customer?.name ?? '').localeCompare(b.customer?.name ?? ''),
  total: (a, b) => a.total.amount_cents - b.total.amount_cents,
  party: (a, b) => a.guests - b.guests,
}

/**
 * @param {BookingView[]} list
 * @param {string} [key]
 * @param {'asc'|'desc'} [dir]
 */
export function sortBookings(list, key = 'departure', dir = 'asc') {
  const compare = SORTS[key] ?? SORTS.departure
  const sorted = [...list].sort(compare)
  return dir === 'desc' ? sorted.reverse() : sorted
}

/* ---------------------------------------------------------------------------
   Availability and eligibility
--------------------------------------------------------------------------- */

/** How a status reads in "… is still a draft, so it isn't on sale". */
const NOT_ON_SALE = { draft: 'still a draft', paused: 'paused', retired: 'retired' }

/**
 * Can this yacht run this experience at this time for this party?
 *
 * Mirrors the availability engine's checks in the order it runs them, and
 * answers with a reason code plus the wording for whoever asked (PRD §7.4).
 * The server remains the authority — this is what lets a form explain itself
 * before the request is made.
 *
 * Some rules only bind online sales: the cutoff, the booking horizon and a
 * variant's start band. Staff can book past them — a phone booking two hours
 * before departure is normal — so for staff they come back as `notes` beside
 * an `ok` answer rather than as a refusal.
 *
 * Crew is checked as feasibility, not assignment: every role the trip needs
 * has enough qualified, certified people free (SDD §6.2). Resources are checked
 * against what other live bookings hold in the window — mandatory
 * requirements and the stock behind chosen add-ons alike.
 *
 * @param {State} s
 * @param {{
 *   yachtId: string, experienceId: string, variantId?: string | null, startsAt: string, guests: number,
 *   extraMinutes?: number, ignore?: string[], online?: boolean,
 *   addons?: { addonId: string, quantity: number }[],
 *   ignoreHolds?: string[],
 * }} q
 * @returns {{ ok: boolean, code: import('./reasons').ReasonCode | null, message: string, notes: string[] }}
 */
export function checkAvailability(
  s,
  { yachtId, experienceId, variantId = null, startsAt, guests, extraMinutes = 0, ignore = [], online = false, addons = [], ignoreHolds = [] },
) {
  const { yachts, experiences } = lookup(s)
  const yacht = yachts.get(yachtId)
  const experience = experiences.get(experienceId)
  const offering = offeringFor(s, yachtId, experienceId)
  /** @type {string[]} */
  const notes = []
  const fail = (/** @type {import('./reasons').ReasonCode} */ code, /** @type {import('./reasons').ReasonContext} */ context = {}) => ({
    ok: false,
    code,
    message: reasonMessage(code, online ? 'customer' : 'staff', context),
    notes,
  })

  if (!yacht || !experience || !offering) {
    return fail('PRODUCT_UNAVAILABLE', { detail: `${yacht?.name ?? 'This yacht'} doesn’t run ${experience?.name ?? 'this experience'}.` })
  }
  if (experience.status !== 'published') {
    return fail('PRODUCT_UNAVAILABLE', { detail: `${experience.name} is ${NOT_ON_SALE[experience.status] ?? EXPERIENCE_STATUS[experience.status].toLowerCase()}, so it isn’t on sale.` })
  }
  if (offering.status !== 'active') {
    return fail('PRODUCT_UNAVAILABLE', { detail: `${offering.name} is ${NOT_ON_SALE[offering.status] ?? OFFERING_STATUS[offering.status].toLowerCase()}.` })
  }

  // A departure staff closed or cancelled sells nothing new. A booking already
  // on it keeps sailing, so changing that booking is still allowed.
  const slot = slotFor(s, offering.id, startsAt)
  const alreadyOn = slot ? s.bookings.some((b) => ignore.includes(b.id) && isLive(b) && isOnSlot(slot, b)) : false
  if (slot && slot.status !== 'open' && !alreadyOn) {
    return fail('SLOT_CLOSED', {
      detail:
        slot.status === 'cancelled'
          ? 'This departure was cancelled.'
          : `This departure is closed${slot.closedReason ? `: ${slot.closedReason.replace(/\.$/, '')}.` : '.'}`,
    })
  }
  const capacity = slot ? slotCapacity(slot, offering) : offering.capacity

  const variant = variantFor(experience, variantId)
  const { min } = offering.party
  const max = Math.min(offering.party.max, capacity.value)
  if (guests < 1 || guests > max) return fail('PARTY_SIZE_INVALID', { max, why: capacity.explanation })
  const minimum = Math.max(min, variant?.minGuests ?? 1)
  if (guests < minimum) return fail('PARTY_SIZE_INVALID', { min: minimum, max })

  if (startsAt <= s.workspace.now) return fail('PAST_CUTOFF')
  const hoursAhead = minutesBetween(s.workspace.now, startsAt) / 60
  if (hoursAhead * 60 < experience.cutoffMinutes) {
    if (online) return fail('PAST_CUTOFF')
    notes.push(`Inside the ${cutoffLabel(experience.cutoffMinutes)} online cutoff — only staff can book it now.`)
  }
  if (hoursAhead / 24 > experience.bookingWindowDays) {
    if (online) return fail('TOO_FAR_AHEAD')
    notes.push(`Further ahead than the ${experience.bookingWindowDays}-day window customers can book online.`)
  }

  const date = localDate(startsAt, yacht.timezone)
  if (!inSeason(offering.season, date)) return fail('OUT_OF_SEASON', { window: seasonLabel(offering.season) })
  if (variant && !inStartBand(variant, localTime(startsAt, yacht.timezone))) {
    if (online) return fail('SLOT_CLOSED')
    notes.push(`${variant.label} departures usually start ${startBandLabel(variant)}.`)
  }

  const block = blockOn(s, yachtId, date)
  if (block?.type === 'maintenance') {
    return fail('VESSEL_IN_MAINTENANCE', { window: `${block.record.reason}, ${windowLabel(block.record)}` })
  }
  if (block?.type === 'blackout') {
    return fail('BLACKED_OUT', { window: `${block.record.name}, ${windowLabel(block.record)}` })
  }
  if (yacht.status !== 'active') return fail('VESSEL_UNAVAILABLE', { status: yacht.status })

  // Each trip on the hull carries its own buffers: a celebration's long setup
  // reserves more of the day than a sunset cruise's.
  const endsAt = addMinutes(startsAt, tripMinutes(experience, variantId) + extraMinutes)
  const mine = occupiedWindow({ starts_at: startsAt, ends_at: endsAt }, offering.buffers)
  const others = s.bookings.filter((b) => b.yachtId === yachtId && isLive(b) && !ignore.includes(b.id))
  const overlapping = others.filter((b) => {
    const theirs = occupiedWindow(b, tripBuffers(yacht, experiences.get(b.experienceId)))
    return mine.from < theirs.to && theirs.from < mine.to
  })

  // A checkout in progress holds its seats — or, for a private charter, the
  // whole hull — until it converts or runs out (SDD §3.8). The checkout asking
  // passes its own hold in `ignoreHolds`, so its seats don't count against it.
  const holding = s.holds
    .filter((h) => h.status === 'active' && !ignoreHolds.includes(h.id))
    .map((hold) => ({ hold, on: s.slots.find((x) => x.id === hold.slotId) }))
    .filter(({ on }) => {
      if (!on || on.yachtId !== yachtId || on.status === 'cancelled') return false
      const theirs = occupiedWindow(on, tripBuffers(yacht, experiences.get(on.experienceId)))
      return mine.from < theirs.to && theirs.from < mine.to
    })

  const sameSharedDeparture = (/** @type {{ experienceId: string, starts_at: string }} */ b) =>
    experience.mode === 'shared' && b.experienceId === experienceId && b.starts_at === startsAt
  const blocking = overlapping.find((b) => !sameSharedDeparture(b))
  if (blocking) {
    return fail('VESSEL_UNAVAILABLE', {
      conflict: `${blocking.id} (${formatTime(blocking.starts_at, blocking.timezone)}–${formatTime(blocking.ends_at, blocking.timezone)})`,
    })
  }
  const blockingHold = holding.find(({ on }) => on && !sameSharedDeparture(on))
  if (blockingHold?.on) {
    return fail('VESSEL_UNAVAILABLE', {
      conflict: `a checkout in progress on the ${formatTime(blockingHold.on.starts_at, blockingHold.on.timezone)} departure (held until ${formatTime(blockingHold.hold.expiresAt, yacht.timezone)})`,
    })
  }

  const seats = capacity.value
  const seated =
    overlapping.reduce((n, b) => n + b.guests.length, 0) + holding.reduce((n, { hold }) => n + hold.seats, 0)
  if (seated + guests > seats) {
    return fail('CAPACITY_UNAVAILABLE', { remaining: Math.max(0, seats - seated) })
  }

  // Feasibility, not assignment (SDD §6.2): for every role this trip needs at
  // this party size and length, enough qualified, certified people are free.
  const minutes = minutesBetween(startsAt, endsAt)
  const trip = { id: ignore[0] ?? '', yachtId, starts_at: startsAt, ends_at: endsAt, timezone: yacht.timezone, guests }
  for (const rule of offering.crew.filter((r) => ruleApplies(r, guests, minutes))) {
    const free = s.crew.filter((c) => c.roles.includes(rule.role) && crewEligibility(s, c, { ...trip, role: rule.role }).ok).length
    if (free < rule.count) return fail('CREW_UNAVAILABLE', { role: rule.role, remaining: free, max: rule.count })
  }

  // Mandatory resources, and the stock behind any add-ons, for the trip window.
  const demand = demandFor(s, { requirements: requirementsFor(offering, experience), guests, addons })
  // With the resources module off, equipment isn't tracked, so it can't stop a sale.
  const short = s.workspace.modules?.resources === false ? null : shortfall(s, demand, { starts_at: startsAt, ends_at: endsAt, timezone: yacht.timezone }, ignore)
  if (short) return fail('RESOURCE_UNAVAILABLE', { addon: short.resource.name, detail: short.message })

  return {
    ok: true,
    code: null,
    message:
      experience.mode === 'shared'
        ? `${seats - seated - guests} of ${seats} seats left after this booking.`
        : 'The yacht is free, including setup, breakdown and turnaround.',
    notes,
  }
}

/**
 * Assignments that take someone's time: proposed on the board, offered, or
 * accepted, on a trip that is still going ahead.
 *
 * @param {State} s
 * @param {string} crewId
 * @param {string} [except] A booking to leave out — the one being staffed.
 */
export function crewCommitments(s, crewId, except = '') {
  return s.bookings
    .filter((b) => b.id !== except && isLive(b))
    .flatMap((b) => b.assignments.filter((a) => a.crewId === crewId && COMMITTED.has(a.state)).map((a) => ({ booking: b, assignment: a })))
}

/** Assignment states that hold a person's time. */
const COMMITTED = new Set(['proposed', 'offered', 'accepted'])

/**
 * Everything that stands between a person and a role on a trip (PRD §11.3
 * Screen 25, SDD §7.9), in the order staff would check it — and the warnings
 * that don't block but should be seen. The wording is what goes on screen:
 * "STCW Basic Safety expired Sep 5", "Away · Time off · Sep 24 – Sep 27",
 * "Would work 13 h on Sat, Sep 12 — the limit is 12 h".
 *
 * @param {State} s
 * @param {State['crew'][number]} person
 * @param {{ id: string, yachtId: string, starts_at: string, ends_at: string, timezone: string, role: string, guests: number }} trip
 */
export function crewEligibility(s, person, trip) {
  /** @type {string[]} */
  const problems = []
  /** @type {string[]} */
  const warnings = []
  const date = localDate(trip.starts_at, trip.timezone)
  const yacht = lookup(s).yachts.get(trip.yachtId)

  if (person.status !== 'active') problems.push('Not currently active')
  const away = awayOn(s.crewUnavailability, person.id, date)
  if (away) problems.push(`Away — ${awayLabel(away)}`)
  const role = roleProblem(person, trip.role, { date, guests: trip.guests })
  if (role) problems.push(role)
  const priority = priorityOn(person, trip.yachtId)
  if (priority === null && yacht?.requireQualification !== false) problems.push(`Not checked out on ${yacht?.name ?? 'this yacht'}`)

  const commitments = crewCommitments(s, person.id, trip.id)
  const clash = commitments.find(
    ({ booking: b }) => trip.starts_at < addMinutes(b.ends_at, CREW_TRAVEL_MINUTES) && b.starts_at < addMinutes(trip.ends_at, CREW_TRAVEL_MINUTES),
  )
  if (clash) {
    const verb = clash.assignment.state === 'proposed' ? 'Proposed for' : clash.assignment.state === 'offered' ? 'Offered' : 'On'
    problems.push(`${verb} ${clash.booking.id} at ${formatTime(clash.booking.starts_at, clash.booking.timezone)}`)
  }
  const dayMinutes =
    commitments
      .filter(({ booking: b }) => localDate(b.starts_at, b.timezone) === date)
      .reduce((n, { booking: b }) => n + minutesBetween(b.starts_at, b.ends_at), 0) + minutesBetween(trip.starts_at, trip.ends_at)
  if (!clash && dayMinutes > person.maxDailyHours * 60) {
    problems.push(`Would work ${hoursLabel(dayMinutes)} on ${formatCalendarDate(date, 'weekday')} — the limit is ${person.maxDailyHours} h`)
  }

  const expiring = certificateWarning(person, s.workspace.today, trip.role)
  if (expiring && !role) warnings.push(expiring)
  if (priority !== null && priority > 1) warnings.push(`${priorityLabel(priority)} on ${yacht?.name ?? 'this yacht'}`)
  return { ok: problems.length === 0, problems, warnings, priority, dayMinutes }
}

/**
 * The first reason a person can't take a role on a trip, or null.
 *
 * @param {State} s
 * @param {State['crew'][number]} person
 * @param {Parameters<typeof crewEligibility>[2]} trip
 */
export function crewIneligibility(s, person, trip) {
  return crewEligibility(s, person, trip).problems[0] ?? null
}

/**
 * Everyone who works in a role, best first: eligible before not, then the
 * yacht's regular crew before its back-ups, then by name.
 *
 * @param {State} s
 * @param {Parameters<typeof crewEligibility>[2]} trip
 */
export function crewCandidates(s, trip) {
  return s.crew
    .filter((c) => c.roles.includes(trip.role) && c.status !== 'inactive')
    .map((person) => ({ person, ...crewEligibility(s, person, trip) }))
    .sort((a, b) => Number(b.ok) - Number(a.ok) || (a.priority ?? 99) - (b.priority ?? 99) || a.person.name.localeCompare(b.person.name))
}

/**
 * A trip as eligibility checks see it, for a booking and one of its roles.
 *
 * @param {Booking} b
 * @param {string} role
 */
export const tripFor = (b, role) => ({ id: b.id, yachtId: b.yachtId, starts_at: b.starts_at, ends_at: b.ends_at, timezone: b.timezone, role, guests: b.guests.length })

/* ---------------------------------------------------------------------------
   Misc
--------------------------------------------------------------------------- */

/** The next free booking reference. @param {State} s */
export function nextReference(s) {
  // Numbers keep counting across a prefix change, so a reference is never reused.
  const n = Math.max(1000, ...s.bookings.map((b) => Number(b.id.match(/-(\d+)$/)?.[1] ?? 0)))
  return `${s.workspace.referencePrefix ?? 'AQ'}-${n + 1}`
}

/** Days from today to the departure date. @param {Booking} b @param {string} today */
export function daysBeforeDeparture(b, today) {
  return daysBetween(today, localDate(b.starts_at, b.timezone))
}

