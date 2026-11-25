import { contactOf, isLive, lookup, scheduleLines } from './bookings'
import { isErased } from './customers'
import { openRequest } from './requests'

export { openRequest }
import { formatMoney } from './money'
import { daysBetween, formatCalendarDate, localDate } from './time'

/**
 * The customer portal, "My Trips" (PRD §10): a customer's own trips, quotes,
 * documents and details, read for one person. Everything is the booking as
 * it was agreed — the price and terms snapshots — never today's rates.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 */

/** Trips still to come, from the customer's side. A hold mid-checkout isn't one yet. */
const UPCOMING = new Set(['pending_payment', 'confirmed', 'checked_in', 'in_progress'])
/** Trips that are over, one way or another. */
const PAST = new Set(['completed', 'no_show', 'cancelled_by_customer', 'cancelled_by_operator', 'rebooked'])

/** How long an emailed sign-in link works. */
export const LINK_MINUTES = 15

/**
 * Where an emailed sign-in link stands: good to use, already used by this
 * device (so you're in), or why not. A link works once, for
 * {@link LINK_MINUTES} minutes.
 *
 * @param {State} s
 * @param {string} token
 * @param {string} now
 * @returns {{ ok: true, signedIn: boolean } | { ok: false, reason: 'invalid' | 'used' | 'expired' | 'gone', email: string, error: string }}
 */
export function linkStatus(s, token, now) {
  const link = s.portalLinks.find((l) => l.token === token)
  if (!link) return { ok: false, reason: 'invalid', email: '', error: 'This sign-in link isn’t one we recognise. Send yourself a new one.' }
  // The same link opened twice in a row (a second render, a refresh) keeps you signed in.
  if (link.usedAt && s.portalSession?.token === token) return { ok: true, signedIn: true }
  if (link.usedAt) return { ok: false, reason: 'used', email: link.email, error: 'This link has already been used — each one signs you in once. Send yourself a new one.' }
  if (now > link.expiresAt) return { ok: false, reason: 'expired', email: link.email, error: `This link has expired — links work for ${LINK_MINUTES} minutes. Send yourself a new one.` }
  const c = s.customers.find((x) => x.id === link.customerId)
  if (!c || isErased(c)) return { ok: false, reason: 'gone', email: '', error: 'There’s no account for this link any more.' }
  return { ok: true, signedIn: false }
}

/** How a sent quote can still be shown: live, or expired within this many days. */
const EXPIRED_QUOTE_DAYS = 30

/**
 * A customer's trips: what's ahead, soonest first; what's behind, latest
 * first; and the quotes they were sent.
 *
 * @param {State} s
 * @param {string} customerId
 */
export function myTrips(s, customerId) {
  const today = s.workspace.today
  const mine = s.bookings.filter((b) => b.customerId === customerId)
  return {
    upcoming: mine.filter((b) => UPCOMING.has(b.status)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    past: mine.filter((b) => PAST.has(b.status)).sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
    quotes: mine
      .filter((b) => b.status === 'quote' && b.quote && (b.quote.state === 'sent' || b.quote.state === 'expired') && daysBetween(b.quote.expiresOn, today) <= EXPIRED_QUOTE_DAYS)
      .sort((a, b) => /** @type {NonNullable<Booking['quote']>} */ (a.quote).expiresOn.localeCompare(/** @type {NonNullable<Booking['quote']>} */ (b.quote).expiresOn)),
  }
}

/**
 * The facts a guest wants about their trip, in their words.
 *
 * @param {State} s
 * @param {Booking} b
 */
export function tripFacts(s, b) {
  const l = lookup(s)
  const yacht = l.yachts.get(b.yachtId) ?? null
  const experience = l.experiences.get(b.experienceId) ?? null
  return {
    yacht,
    experience,
    photo: yacht ? (yacht.media.find((m) => m.hero) ?? yacht.media[0] ?? null) : null,
    marina: yacht?.marina ?? '',
    date: localDate(b.starts_at, b.timezone),
    party: partyWords(b.party),
    lead: contactOf(b, s)?.name ?? '',
  }
}

/**
 * "6 guests · 4 adults, 2 children"
 *
 * @param {{ adults: number, children: number, infants: number }} party
 */
export function partyWords(party) {
  const size = party.adults + party.children + party.infants
  const parts = [
    party.adults && `${party.adults} adult${party.adults === 1 ? '' : 's'}`,
    party.children && `${party.children} ${party.children === 1 ? 'child' : 'children'}`,
    party.infants && `${party.infants} infant${party.infants === 1 ? '' : 's'}`,
  ].filter(Boolean)
  return `${size} guest${size === 1 ? '' : 's'}${parts.length > 1 ? ` · ${parts.join(', ')}` : ''}`
}

/**
 * Every signature the trip needs, each with where it stands. The key is the
 * one the signing page and the signed copy use: 'agreement', or a guest's id.
 *
 * @param {State} s
 * @param {Booking} b
 */
export function myDocuments(s, b) {
  const lead = contactOf(b, s)?.name ?? 'the lead guest'
  const agreement = b.documents.find((d) => d.name === 'Charter agreement')
  /** @type {{ key: string, kind: 'agreement' | 'waiver', title: string, who: string, signed: boolean, signedAt: string | null, signedBy: string | null, via: string | null }[]} */
  const docs = []
  if (agreement) {
    docs.push({ key: 'agreement', kind: 'agreement', title: 'Charter agreement', who: lead, signed: agreement.status === 'signed', signedAt: agreement.signedAt ?? null, signedBy: agreement.signedBy ?? null, via: agreement.signedVia ?? null })
  }
  if (b.waiversRequired !== false) {
    b.guests.forEach((g, i) => {
      docs.push({ key: g.id, kind: 'waiver', title: 'Guest waiver', who: g.name ?? `Guest ${i + 1}`, signed: g.waiver === 'signed', signedAt: g.signedAt ?? null, signedBy: g.waiver === 'signed' ? g.name : null, via: g.signedVia ?? null })
    })
  }
  return docs
}

/**
 * What the customer should do next on a trip, most pressing first — the
 * hints on the trips list ("Balance due in 5 days", "1 document to sign").
 *
 * @param {State} s
 * @param {Booking} b
 * @returns {{ id: string, text: string, tone: 'critical' | 'warning' | 'info' | 'success' }[]}
 */
export function nextSteps(s, b) {
  const today = s.workspace.today
  if (!isLive(b) || b.status === 'in_progress') return []
  /** @type {ReturnType<typeof nextSteps>} */
  const steps = []
  const line = scheduleLines(b, today).find((l) => l.state !== 'paid')
  if (line) {
    const days = daysBetween(today, line.due_date)
    const amount = formatMoney(line.remaining, { cents: true })
    steps.push(
      line.state === 'overdue'
        ? { id: 'pay', tone: 'critical', text: `${line.label} of ${amount} overdue` }
        : { id: 'pay', tone: days <= 7 ? 'warning' : 'info', text: days === 0 ? `${line.label} of ${amount} due today` : `${line.label} due in ${days} day${days === 1 ? '' : 's'}` },
    )
  }
  const unsigned = myDocuments(s, b).filter((d) => !d.signed).length
  if (unsigned) steps.push({ id: 'sign', tone: 'warning', text: `${unsigned} document${unsigned === 1 ? '' : 's'} to sign` })
  const request = openRequest(b)
  if (request) steps.push({ id: 'request', tone: 'info', text: 'Reschedule requested — we’ll reply by email' })
  if (!steps.length && localDate(b.starts_at, b.timezone) === today) steps.push({ id: 'ready', tone: 'success', text: 'All set — see you at the dock' })
  return steps
}

/**
 * The damage hold, explained before it happens and accounted for after.
 *
 * @param {State} s
 * @param {Booking} b
 * @returns {{ title: string, text: string } | null}
 */
export function holdExplained(s, b) {
  if (s.workspace.modules?.damageHolds === false) return null
  const amount = lookup(s).experiences.get(b.experienceId)?.damageHold ?? null
  const hold = b.damageHold
  if (hold?.state === 'captured' && hold.captured) {
    return { title: `${formatMoney(hold.captured, { cents: true })} of your damage hold was charged`, text: `${hold.reason ?? 'For damage found after the trip'}. The rest of the ${formatMoney(hold.amount)} hold was released.` }
  }
  if (hold?.state === 'released') return { title: 'Your damage hold was released', text: `Nothing was charged. The ${formatMoney(hold.amount)} authorization drops off your card within a few days.` }
  if (hold?.state === 'authorized') return { title: `A ${formatMoney(hold.amount)} hold is on your card`, text: 'It’s released after the trip unless something is damaged — then only the cost of the damage is charged, and we tell you why.' }
  if (!amount) return null
  return { title: `A ${formatMoney(amount)} damage hold at check-in`, text: 'At the dock we place a hold on your card — not a charge. It’s released after the trip unless something is damaged; then only the cost of the damage is charged, and we tell you why.' }
}

/**
 * The refund preview in plain language (PRD §10.2 Screen 3 "a trust moment"):
 * the tier that applies and the money, from the terms the customer agreed to.
 *
 * @param {Booking} b
 * @param {ReturnType<typeof import('../api/bookings').previewCancellation>} p
 */
export function refundWords(b, p) {
  const back = formatMoney(p.amount, { cents: true })
  const paid = formatMoney(p.paid, { cents: true })
  const kept = p.retained.amount_cents > 0 ? formatMoney(p.retained, { cents: true }) : null
  return {
    headline: p.amount.amount_cents > 0 ? `You’d get ${back} back` : p.paid.amount_cents > 0 ? 'No refund at this point' : 'Nothing has been paid yet',
    when: `You’re ${p.days === 0 ? 'less than a day' : `${p.days} day${p.days === 1 ? '' : 's'}`} before departure, so this applies: ${p.tier.charAt(0).toLowerCase()}${p.tier.slice(1)}.`,
    money: p.paid.amount_cents > 0 ? `Of the ${paid} you’ve paid, ${back} goes back to the card you paid with${kept ? `, and ${kept} is kept` : ''}.` : 'There’s nothing to refund.',
    credit: p.creditBack && p.creditBack.amount.amount_cents > 0 ? `${formatMoney(p.creditBack.amount, { cents: true })} of the gift credit you used goes back on it.` : null,
    terms: `${b.terms.cancellation.name} v${b.terms.cancellation.version} — the terms you agreed to when you booked.`,
  }
}

/**
 * A sent quote's countdown, in words.
 *
 * @param {Booking} b
 * @param {string} today
 */
export function quoteCountdown(b, today) {
  const q = b.quote
  if (!q) return { text: '', expired: true }
  const days = daysBetween(today, q.expiresOn)
  if (q.state === 'expired' || days < 0) return { text: `Expired ${formatCalendarDate(q.expiresOn, 'medium')}`, expired: true }
  return { text: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`, expired: false }
}

