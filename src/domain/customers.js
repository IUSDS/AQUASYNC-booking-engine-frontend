import { amountPaid, isCancelled, isLive, isQuote, lookup } from './bookings'
import { creditBalance, creditState } from './charges'
import { formatMoney, sumMoney } from './money'
import { addDays, daysBetween, formatCalendarDate, localDate } from './time'

/**
 * Customers (PRD §11.3 Screen 30, SDD §3.11): the person behind the bookings,
 * as one durable record — every trip and quote, what they've agreed to, what
 * staff have noted, and their privacy requests.
 *
 * Nothing here is stored that can be derived: the lifecycle (lead → customer
 * → repeat → dormant | erased), trip counts and lifetime value all come from
 * the bookings. Consents are a history; the latest record per kind holds.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['customers'][number]} Customer
 * @typedef {State['bookings'][number]} Booking
 */

/** The kinds of consent the platform records (SDD §3.11 "marketing and privacy consents"). */
export const CONSENT_KINDS = {
  marketing_email: { label: 'Marketing emails', hint: 'Offers and news. Booking emails — confirmations, reminders, receipts — are sent regardless.' },
  marketing_sms: { label: 'Marketing texts', hint: 'Offers by text message. Trip-day texts are sent regardless.' },
  photo_release: { label: 'Photos may be shared', hint: 'Photos taken aboard may appear on our website and social channels.' },
}

/** Where a consent record came from. The first four are the customer's own; staff record the rest, with how they asked. */
export const CONSENT_SOURCES = {
  checkout: 'At checkout',
  portal: 'In My Trips',
  unsubscribe: 'Unsubscribe link',
  import: 'Imported',
  phone: 'By phone',
  email: 'By email',
  in_person: 'In person',
  form: 'On a signed form',
}

/** What staff can name as the source when they record a change. */
export const STAFF_SOURCES = /** @type {const} */ (['phone', 'email', 'in_person', 'form'])

export const LANGUAGES = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', it: 'Italian' }

export const PRIVACY_KINDS = {
  erasure: { label: 'Erase their data', short: 'Erasure' },
  export: { label: 'Send them their data', short: 'Data export' },
}

export const PRIVACY_CHANNELS = { email: 'By email', phone: 'By phone', portal: 'In My Trips', in_person: 'In person', post: 'By post' }

/** A privacy request must be answered within a month of receipt (GDPR Art. 12). */
export const PRIVACY_DUE_DAYS = 30

/** No trip for this long and nothing booked: dormant. */
export const DORMANT_MONTHS = 18

/** Financial and contractual records are kept for seven years (SDD §13.5). */
export const RETENTION_YEARS = 7

/** Bookings that went ahead from our side — the boat was held for them. */
const WENT_AHEAD = new Set(['confirmed', 'checked_in', 'in_progress', 'completed'])

/** Bookings that were real bookings at some point, not just a quote or a checkout that lapsed. */
const BOOKED = new Set([...WENT_AHEAD, 'cancelled_by_customer', 'cancelled_by_operator', 'no_show', 'rebooked'])

/** @param {string} email */
export const normaliseEmail = (email) => email.trim().toLowerCase()

/** @param {Customer} c */
export const isErased = (c) => Boolean(c.erasedAt)

/**
 * The latest record of one consent kind, or null if it was never asked.
 *
 * @param {Customer} c
 * @param {keyof typeof CONSENT_KINDS} kind
 */
export function consentNow(c, kind) {
  return [...c.consents].filter((x) => x.kind === kind).sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null
}

/**
 * "Opted in" / "Opted out" / "Not asked" — the badge for a consent kind.
 *
 * @param {Customer} c
 * @param {keyof typeof CONSENT_KINDS} kind
 */
export function consentLabel(c, kind) {
  const now = consentNow(c, kind)
  return now ? (now.granted ? 'Opted in' : 'Opted out') : 'Not asked'
}

/**
 * Everything the customer page and list need about one customer, derived
 * from their bookings.
 *
 * @param {State} s
 * @param {Customer} c
 */
export function customerSummary(s, c) {
  const today = s.workspace.today
  const all = s.bookings.filter((b) => b.customerId === c.id).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const quotes = all.filter(isQuote)
  const booked = all.filter((b) => BOOKED.has(b.status))
  const wentAhead = all.filter((b) => WENT_AHEAD.has(b.status))
  const sailed = all.filter((b) => b.status === 'completed')
  const upcoming = all.filter((b) => isLive(b) && b.ends_at > s.workspace.now)
  const openQuotes = quotes.filter((b) => (b.quote?.state === 'draft' || b.quote?.state === 'sent' || b.quote?.state === 'open') && b.quote.expiresOn >= today)
  const currency = all[0]?.price.total.currency ?? 'USD'
  const lifetime = sumMoney(booked.map((b) => amountPaid(b)), currency)
  const lastTrip = sailed.at(-1) ?? null
  const nextTrip = upcoming[0] ?? null
  const lastActive = [lastTrip ? localDate(lastTrip.ends_at, lastTrip.timezone) : null, ...all.map((b) => b.bookedAt.slice(0, 10)), c.createdAt.slice(0, 10)]
    .filter((x) => x !== null)
    .sort()
    .at(-1)

  /** @type {'Erased' | 'Archived' | 'Lead' | 'Customer' | 'Repeat' | 'Dormant'} */
  let lifecycle
  if (isErased(c)) lifecycle = 'Erased'
  else if (c.archivedAt) lifecycle = 'Archived'
  else if (!upcoming.length && lastActive && daysBetween(lastActive, today) > DORMANT_MONTHS * 30.4) lifecycle = 'Dormant'
  else if (!booked.length) lifecycle = 'Lead'
  else if (wentAhead.length >= 2) lifecycle = 'Repeat'
  else lifecycle = 'Customer'

  return {
    bookings: all,
    quotes,
    booked,
    sailed,
    upcoming,
    openQuotes,
    cancelled: all.filter(isCancelled),
    noShows: all.filter((b) => b.status === 'no_show'),
    lifetime,
    lastTrip,
    nextTrip,
    lastActive: lastActive ?? null,
    lifecycle,
    openRequests: c.privacyRequests.filter((r) => r.status === 'open'),
  }
}

/** @typedef {ReturnType<typeof customerSummary>} CustomerSummary */

/**
 * The customer list, with each row's summary. Filters are what the list
 * page offers; the search matches name, email or phone digits.
 *
 * @param {State} s
 * @param {{ q?: string, lifecycle?: string, tag?: string, consent?: string }} [filter]
 */
export function customerRows(s, { q = '', lifecycle = '', tag = '', consent = '' } = {}) {
  const query = q.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  return s.customers
    .map((c) => ({ customer: c, summary: customerSummary(s, c) }))
    .filter(({ customer: c, summary }) => {
      if (lifecycle ? summary.lifecycle !== lifecycle : summary.lifecycle === 'Erased' || summary.lifecycle === 'Archived') return false
      if (tag && !c.tags.includes(tag)) return false
      if (consent === 'marketing_in' && consentLabel(c, 'marketing_email') !== 'Opted in') return false
      if (consent === 'not_asked' && consentLabel(c, 'marketing_email') !== 'Not asked') return false
      if (!query) return true
      const text = `${c.name} ${c.email ?? ''}`.toLowerCase()
      return text.includes(query) || (digits.length >= 4 && (c.phone ?? '').replace(/\D/g, '').includes(digits))
    })
}

/** @typedef {ReturnType<typeof customerRows>[number]} CustomerRow */

export const CUSTOMER_SORTS = {
  name: (/** @type {CustomerRow} */ a, /** @type {CustomerRow} */ b) => a.customer.name.localeCompare(b.customer.name),
  value: (/** @type {CustomerRow} */ a, /** @type {CustomerRow} */ b) => a.summary.lifetime.amount_cents - b.summary.lifetime.amount_cents,
  active: (/** @type {CustomerRow} */ a, /** @type {CustomerRow} */ b) => (a.summary.lastActive ?? '').localeCompare(b.summary.lastActive ?? ''),
  trips: (/** @type {CustomerRow} */ a, /** @type {CustomerRow} */ b) => a.summary.booked.length - b.summary.booked.length,
}

/**
 * The list page's headline figures.
 *
 * @param {State} s
 */
export function customersOverview(s) {
  const rows = s.customers.map((c) => ({ customer: c, summary: customerSummary(s, c) }))
  const live = rows.filter((r) => r.summary.lifecycle !== 'Erased' && r.summary.lifecycle !== 'Archived')
  const count = (/** @type {string} */ k) => live.filter((r) => r.summary.lifecycle === k).length
  const booked = live.filter((r) => r.summary.lifecycle === 'Customer' || r.summary.lifecycle === 'Repeat').length
  return {
    total: live.length,
    leads: count('Lead'),
    repeat: count('Repeat'),
    dormant: count('Dormant'),
    erased: rows.filter((r) => r.summary.lifecycle === 'Erased').length,
    repeatRate: booked ? Math.round((count('Repeat') / booked) * 100) : 0,
    optedIn: live.filter((r) => consentLabel(r.customer, 'marketing_email') === 'Opted in').length,
    counts: {
      Lead: count('Lead'),
      Customer: count('Customer'),
      Repeat: count('Repeat'),
      Dormant: count('Dormant'),
      Erased: rows.filter((r) => r.summary.lifecycle === 'Erased').length,
      Archived: rows.filter((r) => r.summary.lifecycle === 'Archived').length,
    },
    requests: privacyQueue(s),
  }
}

/**
 * Every privacy request still open, soonest due first, with how long is left.
 *
 * @param {State} s
 */
export function privacyQueue(s) {
  const today = s.workspace.today
  return s.customers
    .flatMap((c) => c.privacyRequests.filter((r) => r.status === 'open').map((r) => ({ customer: c, request: r, daysLeft: daysBetween(today, r.dueOn) })))
    .sort((a, b) => a.request.dueOn.localeCompare(b.request.dueOn))
}

/**
 * "Due Oct 4 · in 23 days" / "Overdue since Oct 4".
 *
 * @param {{ dueOn: string }} r
 * @param {string} today
 */
export function dueLabel(r, today) {
  const n = daysBetween(today, r.dueOn)
  if (n < 0) return `Overdue since ${formatCalendarDate(r.dueOn)}`
  return `Due ${formatCalendarDate(r.dueOn)} · ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}`
}

/** @param {string} receivedOn */
export const dueFrom = (receivedOn) => addDays(receivedOn, PRIVACY_DUE_DAYS)

/**
 * Tags already in use, most used first — the suggestions when tagging.
 *
 * @param {State} s
 */
export function tagsInUse(s) {
  /** @type {Map<string, number>} */
  const counts = new Map()
  for (const c of s.customers) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}

/**
 * What erasing this customer would do, before anything is done (PRD Screen 30
 * "clear consequences messaging", SDD §13.6): what blocks it, what is
 * scrubbed, what is pseudonymised and what is kept, and for how long.
 *
 * @param {State} s
 * @param {Customer} c
 */
export function erasurePlan(s, c) {
  const l = lookup(s)
  const summary = customerSummary(s, c)
  const today = s.workspace.today
  /** @type {string[]} */
  const blockers = []
  for (const b of s.bookings.filter((x) => x.customerId === c.id && isLive(x))) {
    blockers.push(
      `${b.id} is still ${b.status.replace(/_/g, ' ')} for ${formatCalendarDate(localDate(b.starts_at, b.timezone), 'medium')} on ${l.yachts.get(b.yachtId)?.name ?? 'a yacht'} — cancel it or let it sail first. We can’t run a trip for someone we hold no details for.`,
    )
  }
  const credits = s.credits.filter((x) => x.customerId === c.id && creditBalance(x).amount_cents > 0 && !['Void', 'Expired', 'Used'].includes(creditState(x, today)))
  for (const x of credits) {
    blockers.push(`${x.code} still holds ${formatMoney(creditBalance(x), { cents: true })} for them — refund or void it first, or the money we owe them is lost with the record.`)
  }
  const pastBookings = summary.bookings.filter((b) => !isLive(b))
  return {
    blockers,
    canErase: blockers.length === 0 && !isErased(c),
    bookings: pastBookings.length,
    guests: pastBookings.reduce((n, b) => n + b.guests.length, 0),
    quotesWithdrawn: summary.openQuotes.length,
    paid: summary.lifetime,
    keepUntil: addDays(today, Math.round(RETENTION_YEARS * 365.25)).slice(0, 4),
    request: c.privacyRequests.find((r) => r.kind === 'erasure' && r.status === 'open') ?? null,
  }
}

/**
 * Everything held about a customer, as the data export sends it: the profile,
 * consents, notes, requests and each booking's own record of them.
 *
 * @param {State} s
 * @param {Customer} c
 */
export function customerExport(s, c) {
  const l = lookup(s)
  return {
    exportedFrom: s.workspace.company,
    customer: { id: c.id, name: c.name, email: c.email, phone: c.phone, language: c.language, createdAt: c.createdAt, tags: c.tags },
    consents: c.consents.map(({ kind, granted, at, source, note }) => ({ kind: CONSENT_KINDS[/** @type {keyof typeof CONSENT_KINDS} */ (kind)]?.label ?? kind, granted, at, source: CONSENT_SOURCES[/** @type {keyof typeof CONSENT_SOURCES} */ (source)] ?? source, note })),
    notes: c.notes.map(({ at, by, text }) => ({ at, by, text })),
    privacyRequests: c.privacyRequests.map(({ kind, via, receivedOn, status, outcome }) => ({ kind, via, receivedOn, status, outcome })),
    bookings: s.bookings
      .filter((b) => b.customerId === c.id)
      .map((b) => ({
        reference: b.id,
        status: b.status,
        trip: l.experiences.get(b.experienceId)?.name ?? null,
        yacht: l.yachts.get(b.yachtId)?.name ?? null,
        departs: b.starts_at,
        contact: b.contact,
        guests: b.guests.map((g) => ({ name: g.name, type: g.type, answers: g.answers })),
        answers: b.answers,
        notes: b.notes,
        total: formatMoney(b.price.total, { cents: true }),
        paid: formatMoney(amountPaid(b), { cents: true }),
      })),
  }
}
