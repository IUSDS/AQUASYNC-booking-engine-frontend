import { FORMS } from './data'
import { addBusinessDays, addCalendarDays, addMins, clock, dateOf, daysBetween, minsBetween } from './time'
import { usdShort } from './money'

/** The yacht on a sale or appointment, ours or another firm's. */
export const yachtOf = (/** @type {any} */ db, /** @type {string} */ id) => db.listings.find((/** @type {any} */ l) => l.id === id) ?? db.outsideYachts.find((/** @type {any} */ l) => l.id === id)
export const contactOf = (/** @type {any} */ db, /** @type {string | null} */ id) => db.contacts.find((/** @type {any} */ c) => c.id === id)
export const staffOf = (/** @type {any} */ db, /** @type {string} */ id) => db.staff.find((/** @type {any} */ s) => s.id === id)
export const nameOf = (/** @type {any} */ db, /** @type {string} */ id) => staffOf(db, id)?.name ?? contactOf(db, id)?.name ?? id
export const buyerName = (/** @type {any} */ db, /** @type {any} */ sale) => sale.buyerName ?? contactOf(db, sale.buyer)?.name

export const STAGES = [['contract', 'Under contract'], ['inspection', 'Inspection'], ['decision', 'Buyer’s decision'], ['closing', 'Closing'], ['closed', 'Closed']]
export const stageName = (/** @type {string} */ s) => (s === 'fell' ? 'Fell through' : (STAGES.find(([k]) => k === s)?.[1] ?? s))
export const BUYER_STAGES = [['new', 'New'], ['qualified', 'Qualified'], ['shortlist', 'Shortlist'], ['viewing', 'Viewing'], ['offer', 'Offer']]
export const SELLER_STAGES = [['new', 'New'], ['qualified', 'Qualified'], ['valued', 'Valued'], ['sent', 'Agreement sent'], ['signed', 'Signed']]
export const LISTING_STATUS = { preparing: 'Preparing', live: 'Live', contract: 'Under contract', sold: 'Sold', withdrawn: 'Withdrawn', expired: 'Expired' }

export const activeSales = (/** @type {any} */ db) => db.sales.filter((/** @type {any} */ s) => !['closed', 'fell'].includes(s.stage))
export const activeSaleFor = (/** @type {any} */ db, /** @type {string} */ listing) => activeSales(db).find((/** @type {any} */ s) => s.listing === listing)

/** Open dates on active sales, soonest first. */
export const openDeadlines = (/** @type {any} */ db) =>
  activeSales(db)
    .flatMap((/** @type {any} */ sale) => sale.deadlines.filter((/** @type {any} */ d) => !d.done).map((/** @type {any} */ d) => ({ ...d, sale, late: d.due < db.now })))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => a.due.localeCompare(b.due))

/** What silence means on this date, in a sentence. */
export function silence(/** @type {any} */ d, /** @type {any} */ sale) {
  if (d.kind === 'decision') return `On this contract, ${FORMS[sale.form].text}.`
  if (d.kind === 'deposit') return 'If it isn’t received, the seller can cancel.'
  if (d.kind === 'survey') return 'After this date the buyer loses the right to inspect.'
  if (d.kind === 'closing') return 'If nobody closes or agrees a new date, the contract is in default.'
  return ''
}

/** The dates a new sale starts with, worked out from the contract form. */
export function planDates(/** @type {string} */ accepted, /** @type {string} */ form, /** @type {string} */ owner) {
  const f = FORMS[form]
  const row = (/** @type {string} */ id, /** @type {string} */ kind, /** @type {string} */ name, /** @type {string} */ day, t = '17:00') => ({ id, kind, name, due: `${day}T${t}`, owner, done: '', result: '', history: [] })
  return [
    row('d1', 'deposit', 'Deposit due', addBusinessDays(accepted, f.depositDays)),
    row('d2', 'survey', 'Survey and sea trial done by', addCalendarDays(accepted, f.decisionDays - 4)),
    row('d3', 'decision', 'Buyer’s decision due', addCalendarDays(accepted, f.decisionDays)),
    row('d4', 'closing', 'Closing', addCalendarDays(accepted, f.closingDays), '12:00'),
  ]
}

export const TURNAROUND = 90

/** What stands in the way of a showing: trips with their turnaround, and other appointments. */
export function clashes(/** @type {any} */ db, /** @type {string} */ listing, /** @type {string} */ at, /** @type {number} */ mins, ignore = '') {
  const end = addMins(at, mins)
  const hits = (/** @type {string} */ a, /** @type {string} */ b) => at < b && end > a
  return [
    ...db.charters.filter((/** @type {any} */ c) => c.listing === listing && hits(c.at, addMins(c.end, TURNAROUND))).map((/** @type {any} */ c) => ({ kind: 'charter', free: addMins(c.end, TURNAROUND), text: `${c.what}, ${clock(c.at)} to ${clock(c.end)}. Crew need until ${clock(addMins(c.end, TURNAROUND))} to turn the yacht around.` })),
    ...db.appointments.filter((/** @type {any} */ a) => a.listing === listing && a.id !== ignore && a.status === 'booked' && hits(a.at, addMins(a.at, a.mins))).map((/** @type {any} */ a) => ({ kind: 'appointment', free: addMins(a.at, a.mins), text: `${a.kind} already booked, ${clock(a.at)} to ${clock(addMins(a.at, a.mins))}.` })),
  ]
}

/** What a preparing listing still lacks. */
export const readiness = (/** @type {any} */ l) => [
  { key: 'agreement', what: 'Listing agreement signed', done: Boolean(l.agreement?.signed) },
  { key: 'price', what: 'Asking price set', done: l.price > 0 },
  { key: 'photos', what: 'At least three photos', done: l.photos.length >= 3 },
  { key: 'words', what: 'Description written', done: l.words.trim().length > 0 },
  { key: 'specs', what: 'Key specifications filled in', done: Boolean(l.length && l.year && l.cabins && l.engines) },
]

/** How a yacht fits a buyer's brief, each point in words. */
export function fit(/** @type {any} */ b, /** @type {any} */ l) {
  const out = /** @type {{ ok: boolean, text: string }[]} */ ([])
  const say = (/** @type {boolean} */ ok, /** @type {string} */ text) => out.push({ ok, text })
  const over = l.price - b.budget
  say(over <= 0, over <= 0 ? 'Within budget' : `${usdShort(over)} over budget`)
  say(l.type === b.type, l.type === b.type ? l.type : `${l.type}, not a ${b.type.toLowerCase()}`)
  if (l.length < b.min) say(false, `${b.min - l.length} ft shorter than asked`)
  else if (l.length > b.max) say(false, `${l.length - b.max} ft longer than asked`)
  else say(true, `${l.length} ft, inside ${b.min} to ${b.max}`)
  say(l.year >= b.from, l.year >= b.from ? `Built ${l.year}` : `${b.from - l.year} years older than asked`)
  if (l.cabins) say(l.cabins >= b.cabins, l.cabins >= b.cabins ? `${l.cabins} cabins` : `${b.cabins - l.cabins} fewer cabins than asked`)
  return out
}
export const matches = (/** @type {any} */ db, /** @type {any} */ buyer) =>
  db.listings
    .filter((/** @type {any} */ l) => l.status === 'live' || buyer.shortlist.includes(l.id))
    .map((/** @type {any} */ l) => ({ l, why: fit(buyer.brief, l) }))
    .map((/** @type {any} */ m) => ({ ...m, ok: m.why.filter((/** @type {any} */ w) => w.ok).length }))
    .filter((/** @type {any} */ m) => m.ok >= 3 && m.why[1].ok)
    .sort((/** @type {any} */ a, /** @type {any} */ b) => b.ok - a.ok)

/** Listing agreements that need a decision soon: the notice date for ones that renew, the end date for ones that don't. */
export const agreementDates = (/** @type {any} */ db) =>
  db.listings
    .filter((/** @type {any} */ l) => ['live', 'contract'].includes(l.status) && l.agreement?.signed)
    .map((/** @type {any} */ l) => {
      const a = l.agreement
      const notice = new Date(Date.parse(`${a.to}T00:00Z`) - a.noticeDays * 86400000).toISOString().slice(0, 10)
      return { l, when: a.renews ? notice : a.to, text: a.renews ? 'Last day to give notice, or it renews for a year' : 'Agreement ends and doesn’t renew' }
    })
    .filter((/** @type {any} */ x) => daysBetween(db.now, x.when) <= 120 && daysBetween(db.now, x.when) >= -5)
    .sort((/** @type {any} */ a, /** @type {any} */ b) => a.when.localeCompare(b.when))

export const waiting = (/** @type {any} */ db, /** @type {any} */ e) => minsBetween(e.at, e.replied || db.now)
export const daysLive = (/** @type {any} */ db, /** @type {any} */ l) => (l.listed ? daysBetween(l.listed, dateOf(db.now)) : 0)
