import { bookableYachts, lookup } from './bookings'
import { slotsBetween } from './calendar'
import { formatMoney, money } from './money'
import { inSeason } from './offerings'
import { addDays, apiInstant, formatCalendarDate, formatDateRange, localDate, minutesBetween } from './time'

/**
 * Sales — enquiries, the deal pipeline and proposals.
 *
 * An enquiry is one person asking about a charter, whether they've booked
 * before or not. It moves through the stages below until it's booked or lost,
 * and always carries one next step, so nothing waits on someone remembering.
 * A proposal is a shortlist of yachts sent to them as a private link.
 *
 * Records keep the booking service's own field names (`full_name`,
 * `budget_cents`, …) on the sample workspace too: one shape for both. The
 * list leaves out `activities` and `proposals`; a deal read in full has them.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['enquiries'][number]} Enquiry
 * @typedef {NonNullable<Enquiry['proposals']>[number]} Proposal
 * @typedef {Proposal['options'][number]} ProposalOption
 * @typedef {'new'|'qualified'|'proposal'|'contract'|'deposit'|'booked'|'lost'} Stage
 */

/** The stages a live deal moves through, in order, and what each one means. */
export const OPEN_STAGES = /** @type {{ key: Stage, label: string, hint: string }[]} */ ([
  { key: 'new', label: 'New', hint: 'Not answered yet' },
  { key: 'qualified', label: 'Qualified', hint: 'You know what they want' },
  { key: 'proposal', label: 'Proposal', hint: 'Yachts sent to choose from' },
  { key: 'contract', label: 'Contract', hint: 'Yacht chosen, papers to sign' },
  { key: 'deposit', label: 'Deposit', hint: 'Signed, waiting for money' },
])

/** @type {Record<Stage, string>} */
export const STAGE_LABELS = { new: 'New', qualified: 'Qualified', proposal: 'Proposal', contract: 'Contract', deposit: 'Deposit', booked: 'Booked', lost: 'Lost' }

/** The badge for a stage (domain/status.js). @param {string} stage */
export const stageBadge = (stage) => `Deal ${STAGE_LABELS[/** @type {Stage} */ (stage)]?.toLowerCase() ?? stage}`

/** @type {Record<string, string>} */
export const SOURCES = {
  website: 'Website form',
  chat: 'Booking chat',
  phone: 'Phone',
  email: 'Email',
  walk_in: 'Walk-in',
  referral: 'Referral',
  social: 'Social media',
  other: 'Other',
}

/** The sources staff can choose; the website's own two set themselves. */
export const STAFF_SOURCES = ['phone', 'email', 'walk_in', 'referral', 'social', 'other']

export const OCCASIONS = ['Birthday', 'Anniversary', 'Marriage proposal', 'Bachelor or bachelorette', 'Family day', 'Corporate event', 'Wedding', 'Fishing', 'Just for fun']

export const LOST_REASONS = ['Price was too high', 'Yacht not available', 'Booked somewhere else', 'Dates changed', 'Never replied', 'Not a real enquiry']

/** What staff can log. */
export const LOGGABLE = [
  { value: 'note', label: 'Note' },
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'text', label: 'Text' },
  { value: 'meeting', label: 'Meeting' },
]

/** @type {Record<string, string>} */
const ACTIVITY_LABELS = {
  created: 'Enquiry received',
  client_message: 'Message from the client',
  edited: 'Details changed',
  note: 'Note',
  call: 'Call',
  email: 'Email',
  text: 'Text',
  meeting: 'Meeting',
  proposal_sent: 'Proposal sent',
  proposal_viewed: 'Client opened the proposal',
  proposal_approved: 'Client approved the proposal',
  proposal_declined: 'Client turned the proposal down',
  proposal_revoked: 'Proposal withdrawn',
}

/** @param {string} kind */
export const activityLabel = (kind) =>
  kind.startsWith('stage:') ? `Moved to ${STAGE_LABELS[/** @type {Stage} */ (kind.slice(6))] ?? kind.slice(6)}` : (ACTIVITY_LABELS[kind] ?? kind)

export const CLOSED = ['booked', 'lost']

/** @param {Pick<Enquiry, 'stage'>} e */
export const isOpen = (e) => !CLOSED.includes(e.stage)

/** The next step's time has come. @param {Enquiry} e @param {string} now */
export const isDue = (e, now) => isOpen(e) && Boolean(e.next_step_at) && new Date(/** @type {string} */ (e.next_step_at)) <= new Date(now)

/** A deal nobody has a next step on. @param {Enquiry} e */
export const isAdrift = (e) => isOpen(e) && !e.next_step

/** What a deal is worth: what staff put or the client approved, else their budget. @param {Enquiry} e */
export const dealValue = (e) => money(e.value_cents ?? e.budget_cents ?? 0, e.currency)

/** "Jan 9", "Jan 9–12", "Around Jan 9", or null. @param {Pick<Enquiry, 'date_from'|'date_to'|'dates_flexible'>} e */
export function datesLabel(e) {
  if (!e.date_from) return null
  const label = e.date_to && e.date_to !== e.date_from ? formatDateRange(e.date_from, e.date_to) : formatCalendarDate(e.date_from)
  return e.dates_flexible ? `Around ${label}` : label
}

/** The brief in one line: "Birthday · 12 guests · Oct 3 · Sarasota". @param {Enquiry} e */
export const briefLine = (e) =>
  [e.occasion, e.guests && `${e.guests} guest${e.guests === 1 ? '' : 's'}`, datesLabel(e), e.destination].filter(Boolean).join(' · ') || e.interest || 'No details yet'

/** "just now", "25 min ago", "3 hours ago", "2 days ago", "in 4 hours". @param {string} at @param {string} now */
export function sinceLabel(at, now) {
  const n = minutesBetween(/** @type {string} */ (apiInstant(at)), now)
  const m = Math.abs(n)
  if (m < 2) return 'just now'
  const unit = (/** @type {number} */ v, /** @type {string} */ name) => `${v} ${name}${v === 1 ? '' : 's'}`
  const words = m < 60 ? `${m} min` : m < 60 * 36 ? unit(Math.round(m / 60), 'hour') : unit(Math.round(m / 1440), 'day')
  return n > 0 ? `${words} ago` : `in ${words}`
}

/** @typedef {{ q?: string, owner?: string, view?: string, stage?: string }} SalesFilter */

/**
 * The deals a filter leaves, most pressing first: due steps by how long
 * they've waited, then what's coming up, then the rest by latest activity.
 *
 * @param {State} s
 * @param {SalesFilter} filter `view`: open (default), due, booked, lost
 * @param {string} now
 */
export function salesRows(s, { q = '', owner = '', view = 'open' }, now) {
  const words = q.trim().toLowerCase()
  const digits = words.replace(/\D/g, '')
  return s.enquiries
    .filter((e) => (view === 'due' ? isDue(e, now) || isAdrift(e) : view === 'open' ? isOpen(e) : e.stage === view))
    .filter((e) => !owner || (owner === 'none' ? !e.owner_id : e.owner_id === owner))
    .filter(
      (e) =>
        !words ||
        [e.full_name, e.email, e.reference, e.occasion, e.destination, e.interest].some((v) => v?.toLowerCase().includes(words)) ||
        (digits.length > 2 && (e.phone ?? '').replace(/\D/g, '').includes(digits)),
    )
    .sort((a, b) => {
      if (!isOpen(a) || !isOpen(b)) return (b.closed_at ?? b.last_activity_at).localeCompare(a.closed_at ?? a.last_activity_at)
      if (a.next_step_at && b.next_step_at) return new Date(a.next_step_at).getTime() - new Date(b.next_step_at).getTime()
      if (a.next_step_at || b.next_step_at) return a.next_step_at ? -1 : 1
      return b.last_activity_at.localeCompare(a.last_activity_at)
    })
}

/**
 * The figures above the pipeline.
 *
 * @param {State} s
 * @param {string} now
 */
export function salesOverview(s, now) {
  const open = s.enquiries.filter(isOpen)
  const booked = s.enquiries.filter((e) => e.stage === 'booked')
  const lost = s.enquiries.filter((e) => e.stage === 'lost')
  const month = s.workspace.today.slice(0, 7)
  const tz = s.workspace.timezone
  const wonThisMonth = booked.filter((e) => e.closed_at && localDate(e.closed_at, tz).startsWith(month))
  const total = (/** @type {Enquiry[]} */ list) => money(list.reduce((n, e) => n + dealValue(e).amount_cents, 0), s.workspace.currency.toLowerCase())
  return {
    open: open.length,
    openValue: total(open),
    unanswered: open.filter((e) => !e.first_response_at).length,
    due: open.filter((e) => isDue(e, now) || isAdrift(e)).length,
    wonThisMonth: wonThisMonth.length,
    wonValue: total(wonThisMonth),
    booked: booked.length,
    lost: lost.length,
    winRate: booked.length + lost.length ? Math.round((booked.length / (booked.length + lost.length)) * 100) : null,
  }
}

/* ---------------------------------------------------------------------------
   Proposals
--------------------------------------------------------------------------- */

/** @type {Record<string, string>} */
const PROPOSAL_LABELS = { draft: 'Draft', sent: 'Sent', approved: 'Approved', declined: 'Turned down', revoked: 'Withdrawn', replaced: 'Superseded' }

/** A proposal's status as a badge. @param {{ status: string, expired: boolean, view_count: number }} p */
export function proposalBadge(p) {
  if (p.status === 'sent' && p.expired) return 'Expired'
  if (p.status === 'sent' && p.view_count > 0) return 'Opened'
  return PROPOSAL_LABELS[p.status] ?? p.status
}

/** "$2,050", "From $1,200" for a shortlist. @param {Pick<Proposal, 'options'|'currency'>} p */
export function proposalPrice(p) {
  if (!p.options.length) return null
  const low = Math.min(...p.options.map((o) => o.price_cents))
  return `${p.options.length > 1 ? 'From ' : ''}${formatMoney(money(low, p.currency))}`
}

/** The client's private page. The token sits after the #, so it never reaches a server's log. @param {string} token */
export const proposalLink = (token) => `${window.location.origin}/proposal#${token}`

/**
 * Whether staff can send a draft, and if not, the first thing missing.
 *
 * @param {{ title: string, valid_until: string | null, options: { yacht_name: string | null, price_cents: number | null }[] }} p
 * @param {string} today
 * @returns {string | null}
 */
export function proposalProblem(p, today) {
  if (!p.title.trim()) return 'Give the proposal a title.'
  if (!p.options.length) return 'Add at least one yacht.'
  if (p.options.some((o) => !o.yacht_name?.trim())) return 'Name every yacht on the shortlist.'
  const unpriced = p.options.find((o) => o.price_cents === null)
  if (unpriced) return `Set a price for ${unpriced.yacht_name}.`
  if (p.valid_until && p.valid_until < today) return 'The last day to approve is already past.'
  return null
}

/* ---------------------------------------------------------------------------
   Matching the fleet to a brief
--------------------------------------------------------------------------- */

/**
 * What a trip's listed price comes to for a party: one sold by the seat is
 * multiplied out, so it compares fairly with a whole yacht.
 *
 * @param {import('./offerings').Offering} o
 * @param {number | null} guests
 */
export function partyPrice(o, guests) {
  const listed = o.price.amount
  if (!listed || !o.experience.basis?.startsWith('per_person')) return listed
  return money(listed.amount_cents * Math.max(guests ?? 1, o.experience.minimumGuests ?? 1), listed.currency)
}

/**
 * The trips in the fleet that fit what someone asked for, best first. A yacht
 * too small for the party is left out; the rest are scored, and each says
 * why it fits and what to check. One trip per yacht unless `all`.
 *
 * @param {State} s
 * @param {Pick<Enquiry, 'guests'|'date_from'|'date_to'|'budget_cents'|'destination'|'interest'|'occasion'>} brief
 * @param {{ all?: boolean }} [options]
 */
export function matchFleet(s, brief, { all = false } = {}) {
  const bookable = new Set(bookableYachts(s).map((y) => y.id))
  const place = brief.destination?.toLowerCase().trim() ?? ''
  const wanted = `${brief.interest ?? ''} ${brief.occasion ?? ''}`.toLowerCase()
  const from = brief.date_from && brief.date_from >= s.workspace.today ? brief.date_from : null
  const to = from ? (brief.date_to && brief.date_to >= from ? brief.date_to : from) : null

  const found = lookup(s)
    .offeringList.filter((o) => o.selling && bookable.has(o.yachtId))
    .filter((o) => !brief.guests || o.capacity.value >= brief.guests)
    .map((o) => {
      let score = 0
      const fits = []
      const checks = []
      if (brief.guests) {
        fits.push(`Takes up to ${o.capacity.value}`)
        // A yacht much bigger than the party is a worse fit than one its size.
        score += 20 - Math.min(20, o.capacity.value - brief.guests)
      }
      if (wanted.includes(o.yacht.name.toLowerCase())) {
        fits.push('They asked for this yacht')
        score += 60
      }
      if (wanted.includes(o.experience.name.toLowerCase())) score += 25
      const regions = s.regions.filter((r) => o.yacht.regionIds.includes(r.id)).map((r) => r.name)
      if (place) {
        if ([o.yacht.marina, ...regions].some((x) => x && (x.toLowerCase().includes(place) || place.includes(x.toLowerCase())))) {
          fits.push(`Sails from ${o.yacht.marina || regions[0]}`)
          score += 30
        } else if (o.yacht.marina) checks.push(`Sails from ${o.yacht.marina}`)
      }
      const price = partyPrice(o, brief.guests)
      if (price && brief.budget_cents) {
        if (price.amount_cents <= brief.budget_cents) {
          fits.push('Within budget')
          score += 30
        } else {
          checks.push(`${formatMoney(money(price.amount_cents - brief.budget_cents, price.currency))} over budget`)
          score -= 20
        }
      }
      if (from && to) {
        if (o.season && !inSeason(o.season, from) && !inSeason(o.season, to)) {
          checks.push('Out of season then')
          score -= 60
        } else {
          const free = departuresFor(s, o.id, from, to).length
          if (free) {
            fits.push(`${free} free departure${free === 1 ? '' : 's'} on their dates`)
            score += 40
          } else checks.push('No open departure on their dates')
        }
      }
      return { offering: o, score, fits, checks, price }
    })
    .sort((a, b) => b.score - a.score || a.offering.name.localeCompare(b.offering.name))
  if (all) return found
  const seen = new Set()
  return found.filter((m) => !seen.has(m.offering.yachtId) && seen.add(m.offering.yachtId))
}

/**
 * The departures still on sale for one trip between two dates.
 *
 * @param {State} s
 * @param {string} offeringId
 * @param {string} from
 * @param {string} [to]
 */
export function departuresFor(s, offeringId, from, to = from) {
  const o = lookup(s).resolvedOfferings.get(offeringId)
  if (!o) return []
  // An open-ended brief shouldn't read a year of departures.
  const last = to > addDays(from, 31) ? addDays(from, 31) : to
  return slotsBetween(s, { from, to: last, yachtIds: [o.yachtId], experienceId: o.experienceId }).filter((v) => v.bookable && v.slot.offeringId === offeringId)
}
