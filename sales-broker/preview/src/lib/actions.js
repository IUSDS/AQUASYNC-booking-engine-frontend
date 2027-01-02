import { FIRM, FORMS } from './data'
import { usd } from './money'
import { buyerName, contactOf, planDates, yachtOf } from './rules'
import { dateOf, dayLong, dayShort } from './time'

/**
 * What a person can do. Each function edits a draft copy of the records and
 * may return the words for the confirmation.
 */
let n = 0
const id = (/** @type {string} */ p) => `${p}x${(n += 1)}`
const find = (/** @type {any[]} */ list, /** @type {string} */ x) => list.find((r) => r.id === x)
const log = (/** @type {any} */ db, /** @type {any} */ sale, /** @type {string} */ text) => sale.log.unshift([db.now, db.me, text])

export const setClock = (now) => (db) => {
  db.now = now
}
export const signInAs = (who) => (db) => {
  db.me = who
}

/* Enquiries */
export const addEnquiry = (e) => (db) => {
  const contact = db.contacts.find((c) => c.email.toLowerCase() === e.email.trim().toLowerCase()) ?? null
  const listing = e.listing ? find(db.listings, e.listing) : null
  const owner = listing?.broker ?? contact?.broker ?? db.duty
  const why = listing ? `${listing.name}’s broker` : contact ? 'Already their broker' : 'Duty broker'
  db.enquiries.unshift({ id: id('e'), kind: 'buy', source: 'Typed in', phone: '', at: db.now, replied: '', ...e, contact: contact?.id ?? null, owner, why })
}
export const assignEnquiry = (eid, owner) => (db) => {
  Object.assign(find(db.enquiries, eid), { owner, why: 'Assigned by hand' })
  return 'Enquiry reassigned'
}
export const replyEnquiry = (eid) => (db) => {
  find(db.enquiries, eid).replied = db.now
  return 'Reply recorded'
}
export const convertEnquiry = (eid, as) => (db) => {
  const e = find(db.enquiries, eid)
  if (!e.contact) {
    const cid = id('c')
    db.contacts.unshift({ id: cid, name: e.name, roles: [], phone: e.phone, email: e.email, city: '', broker: e.owner, since: dateOf(db.now), related: [], prefers: '' })
    e.contact = cid
  }
  const c = contactOf(db, e.contact)
  const role = as === 'buyer' ? 'Buyer' : 'Seller'
  if (!c.roles.includes(role)) c.roles.push(role)
  if (as === 'buyer') {
    const l = e.listing ? find(db.listings, e.listing) : null
    db.buyers.unshift({ id: e.contact, contact: e.contact, broker: e.owner, stage: 'new', brief: { budget: l?.price ?? 0, min: l ? l.length - 5 : 40, max: l ? l.length + 5 : 60, type: l?.type ?? 'Motor yacht', from: l ? l.year - 2 : 2015, cabins: l?.cabins ?? 2, place: 'Not asked yet', use: 'Not asked yet', money: 'Not asked yet', when: 'Not asked yet', trade: '' }, next: { what: 'Call to fill in the brief', due: dateOf(db.now) }, shortlist: l ? [l.id] : [], opened: '', likes: [] })
  } else db.sellers.unshift({ id: id('sl'), contact: e.contact, broker: e.owner, stage: 'new', yacht: e.message.split(',')[0], year: 0, length: 0, type: 'Motor yacht', place: '', value: 0, comps: [], next: { what: 'Call the owner', due: dateOf(db.now) } })
  e.converted = as
  return `${c.name} added to ${as === 'buyer' ? 'Buyers' : 'Sellers'}`
}

/* Listings */
export const addListing = (l) => (db) => {
  const lid = id('y')
  db.listings.unshift({ id: lid, ref: `MR-${1049 + n}`, visibility: 'public', charters: false, publications: [], prices: [{ at: dateOf(db.now), from: null, to: l.price, why: 'Set when the listing was added' }], status: 'preparing', broker: db.me, seller: null, listed: '', photos: [], words: '', beam: '', draft_ft: '', engines: '', hours: 0, hull: '', cruise: 0, sleeps: 0, cabins: 0, model: '', agreement: { type: 'Central listing', from: dateOf(db.now), to: `${Number(db.now.slice(0, 4)) + 1}${db.now.slice(4, 10)}`, renews: true, noticeDays: 30, protectionMonths: 6, rate: 10, minimum: 0, signed: false }, ...l })
  return `${l.name} added to Preparing`
}
export const patchListing = (lid, patch, say) => (db) => {
  Object.assign(find(db.listings, lid), patch)
  return say
}
export const changePrice = (lid, to, why) => (db) => {
  const l = find(db.listings, lid)
  l.prices.push({ at: dateOf(db.now), from: l.price, to, why })
  l.price = to
  return `Asking price is now ${usd(to)}`
}
export const signAgreement = (lid) => (db) => {
  const l = find(db.listings, lid)
  l.agreement.signed = true
  const s = db.sellers.find((x) => x.listing === lid)
  if (s) Object.assign(s, { stage: 'signed', next: null })
  const g = db.signing.find((x) => x.what.startsWith(l.name) && x.what.includes('listing agreement'))
  if (g) g.state = 'Signed'
  return 'Agreement recorded as signed'
}
export const putLive = (lid) => (db) => {
  const l = find(db.listings, lid)
  Object.assign(l, { status: 'live', listed: dateOf(db.now), publications: ['Our website', 'Listing network A', 'Listing network B'].map((site, i) => ({ site, on: i === 0, updated: i === 0 ? dateOf(db.now) : '', views: 0 })) })
  return `${l.name} is live`
}
export const togglePublication = (lid, site) => (db) => {
  const p = find(db.listings, lid).publications.find((x) => x.site === site)
  p.on = !p.on
  p.updated = dateOf(db.now)
  return p.on ? `Marked as on ${site}` : `Marked as taken off ${site}`
}

/* Buyers and sellers */
export const moveBuyer = (bid, stage) => (db) => {
  find(db.buyers, bid).stage = stage
}
export const setNext = (list, rid, next) => (db) => {
  find(db[list], rid).next = next
  return next ? 'Next step saved' : 'Next step done'
}
export const toggleShortlist = (bid, lid) => (db) => {
  const b = find(db.buyers, bid)
  b.shortlist = b.shortlist.includes(lid) ? b.shortlist.filter((x) => x !== lid) : [...b.shortlist, lid]
  if (b.shortlist.length && ['new', 'qualified'].includes(b.stage)) b.stage = 'shortlist'
}
export const likeYacht = (bid, lid) => (db) => {
  const b = find(db.buyers, bid)
  b.opened = db.now
  b.likes = b.likes.includes(lid) ? b.likes.filter((x) => x !== lid) : [...b.likes, lid]
}
export const saveBrief = (bid, brief) => (db) => {
  const b = find(db.buyers, bid)
  b.brief = { ...b.brief, ...brief }
  if (b.stage === 'new') b.stage = 'qualified'
  return 'Brief saved'
}
export const moveSeller = (sid, stage) => (db) => {
  find(db.sellers, sid).stage = stage
}
export const valueSeller = (sid, value) => (db) => {
  Object.assign(find(db.sellers, sid), { value, stage: 'valued', next: { what: 'Send the listing agreement', due: dateOf(db.now) } })
  return 'Valuation saved'
}
export const signSeller = (sid) => (db) => {
  const s = find(db.sellers, sid)
  if (s.listing) return signAgreement(s.listing)(db)
  const [builder, ...model] = s.yacht.split(' ')
  addListing({ name: `${s.yacht}`, builder, model: model.join(' '), year: s.year, length: s.length, type: s.type, place: s.place, price: s.value, seller: s.contact })(db)
  const l = db.listings[0]
  l.agreement.signed = true
  Object.assign(s, { stage: 'signed', listing: l.id, next: null })
  return 'Signed. The listing is open under Preparing.'
}

/* Offers and sales */
export const addOffer = (o) => (db) => {
  const prior = db.offers.find((x) => x.listing === o.listing && x.buyer === o.buyer && x.status === 'open')
  if (prior) prior.status = 'countered'
  db.offers.push({ id: id('o'), deposit: 10, conditions: 'Survey and sea trial', at: db.now, status: 'open', answers: prior?.id, ...o })
  const b = find(db.buyers, o.buyer)
  if (b) b.stage = 'offer'
  return o.by === 'seller' ? `Counter-offer of ${usd(o.amount)} recorded` : `Offer of ${usd(o.amount)} recorded`
}
export const answerOffer = (oid, status) => (db) => {
  find(db.offers, oid).status = status
  return status === 'backup' ? 'Kept as a backup offer' : 'Offer declined'
}
export const acceptOffer = (oid, form, otherFirm) => (db) => {
  const o = find(db.offers, oid)
  const l = find(db.listings, o.listing)
  const b = find(db.buyers, o.buyer)
  o.status = 'accepted'
  l.status = 'contract'
  const sid = id('s')
  b.sale = sid
  b.stage = 'offer'
  const both = b.broker !== l.broker && !otherFirm
  const firm = otherFirm ? { name: otherFirm, share: 50 } : null
  db.sales.unshift({ id: sid, listing: l.id, buyer: b.id, form, stage: 'contract', price: o.amount, accepted: db.now, broker: l.broker, deadlines: planDates(db.now, form, l.broker), deposit: { due: Math.round((o.amount * o.deposit) / 100), holder: 'Our trust account', entries: [] }, inspection: { surveyor: 'Not booked yet', yard: '', items: [] }, checklist: db.settings.checklist.map((what, i) => ({ id: `k${i}`, what, done: false })),
    people: [['Buyer', contactOf(db, b.contact).name, contactOf(db, b.contact).city], ['Buyer’s broker', find(db.staff, b.broker).name, FIRM.name], ['Seller', contactOf(db, l.seller)?.name ?? 'Not set', ''], ['Seller’s broker', find(db.staff, l.broker).name, FIRM.name]],
    commission: { rate: l.agreement.rate, otherFirm: firm, referral: null, house: db.settings.house, brokers: both ? [{ id: l.broker, share: 50 }, { id: b.broker, share: 50 }] : [{ id: l.broker, share: 100 }], status: 'expected' }, log: [[db.now, db.me, `Offer of ${usd(o.amount)} accepted. Sale opened.`]] })
  return { text: `Accepted. The sale of ${l.name} is open.`, go: `/sales/${sid}` }
}
const moveOn = (/** @type {any} */ sale, /** @type {string} */ to) => {
  const order = ['contract', 'inspection', 'decision', 'closing', 'closed']
  if (order.indexOf(to) > order.indexOf(sale.stage)) sale.stage = to
}
export const finishDeadline = (sid, did, result) => (db) => {
  const s = find(db.sales, sid)
  const d = find(s.deadlines, did)
  Object.assign(d, { done: db.now, result })
  if (d.kind === 'deposit') moveOn(s, 'inspection')
  if (d.kind === 'survey') moveOn(s, 'decision')
  if (d.kind === 'decision') moveOn(s, 'closing')
  log(db, s, `${d.name}: ${result.toLowerCase()}`)
  return d.kind === 'decision' ? 'Acceptance recorded. The sale moves to closing.' : 'Recorded'
}
export const moveDeadline = (sid, did, to, why, agreed) => (db) => {
  const s = find(db.sales, sid)
  const d = find(s.deadlines, did)
  d.history.push({ from: d.due, to, why, agreed, at: db.now })
  log(db, s, `Moved “${d.name}” from ${dayShort(d.due)} to ${dayShort(to)}`)
  d.due = to
  return `New date: ${dayLong(to)}`
}
export const fallThrough = (sid, reason) => (db) => {
  const s = find(db.sales, sid)
  Object.assign(s, { stage: 'fell', closed: dateOf(db.now), reason })
  s.commission.status = 'cancelled'
  log(db, s, `Sale fell through. ${reason}`)
  const l = find(db.listings, s.listing)
  if (l) l.status = 'live'
  const b = find(db.buyers, s.buyer)
  if (b) Object.assign(b, { sale: undefined, stage: 'shortlist', next: { what: 'Ask what they’d like to see next', due: dateOf(db.now) } })
  return l ? `${l.name} is live again` : 'Sale marked as fallen through'
}
export const closeSale = (sid) => (db) => {
  const s = find(db.sales, sid)
  Object.assign(s, { stage: 'closed', closed: dateOf(db.now) })
  s.deadlines.forEach((d) => { if (!d.done) Object.assign(d, { done: db.now, result: 'Closed' }) })
  s.commission.status = 'earned'
  log(db, s, 'Sale closed. Commission earned.')
  const l = find(db.listings, s.listing)
  if (l) l.status = 'sold'
  return `${yachtOf(db, s.listing).name} is sold. Congratulations to ${buyerName(db, s)}.`
}
export const addDeposit = (sid, what, amount, note) => (db) => {
  const s = find(db.sales, sid)
  s.deposit.entries.push({ id: id('p'), what, amount, at: dateOf(db.now), by: db.me, note })
  log(db, s, `Deposit entry: ${what.toLowerCase()}, ${usd(amount)}`)
  const d = s.deadlines.find((x) => x.kind === 'deposit' && !x.done)
  if (what === 'Received' && d) {
    Object.assign(d, { done: db.now, result: 'Received' })
    moveOn(s, 'inspection')
  }
  return `${what}: ${usd(amount)} recorded`
}
export const toggleCheck = (sid, kid) => (db) => {
  const s = find(db.sales, sid)
  const k = find(s.checklist, kid)
  k.done = !k.done
  log(db, s, `${k.done ? 'Ticked' : 'Unticked'} “${k.what}”`)
}
export const addInspection = (sid, item, surveyor) => (db) => {
  const s = find(db.sales, sid)
  s.inspection.items.push(item)
  if (surveyor) s.inspection.surveyor = surveyor
  log(db, s, `${item.what} booked`)
  return `${item.what} booked`
}
export const setCommission = (sid, commission, why) => (db) => {
  const s = find(db.sales, sid)
  s.commission = { ...commission, status: s.commission.status }
  log(db, s, `Changed the commission split. ${why}`)
  return 'Commission split saved'
}
export const payCommission = (sid) => (db) => {
  find(db.sales, sid).commission.status = 'paid'
  return 'Marked as paid'
}

/* Calendar */
export const bookAppointment = (a) => (db) => {
  db.appointments.push({ id: id('a'), status: 'booked', broker: db.me, ...a })
  const b = find(db.buyers, a.buyer)
  if (b && ['new', 'qualified', 'shortlist'].includes(b.stage)) b.stage = 'viewing'
  return `${a.kind} booked. ${yachtOf(db, a.listing).name} is closed for that time.`
}
export const recordOutcome = (aid, status, interest, note) => (db) => {
  const a = find(db.appointments, aid)
  Object.assign(a, { status, interest, note })
  if (status !== 'attended' || a.kind !== 'Showing') return 'Outcome recorded'
  if (!db.introductions.some((i) => i.listing === a.listing && i.buyer === a.buyer)) db.introductions.unshift({ listing: a.listing, buyer: a.buyer, at: dateOf(a.at), by: a.broker, how: 'Attended a showing' })
  return 'Outcome recorded. The buyer is on the shown register.'
}
export const cancelAppointment = (aid) => (db) => {
  find(db.appointments, aid).status = 'cancelled'
  return 'Canceled. The yacht is free again.'
}

/* Everything else */
export const addNote = (on, text, open) => (db) => {
  db.notes.unshift({ id: id('n'), on, by: db.me, at: db.now, open, text })
  return open ? 'Note saved for the firm' : 'Private note saved'
}
export const addFile = (f) => (db) => {
  db.files.unshift({ id: id('f'), by: db.me, at: dateOf(db.now), ...f })
  return `${f.name} added`
}
export const setAccess = (fid, access) => (db) => {
  find(db.files, fid).access = access
  return `Access is now: ${access.toLowerCase()}`
}
export const markSigned = (gid) => (db) => {
  const g = find(db.signing, gid)
  g.state = 'Signed'
  const l = db.listings.find((x) => g.what === `${x.name} listing agreement`)
  if (l) signAgreement(l.id)(db)
  return 'Recorded as signed'
}
export const saveSettings = (patch, say = 'Settings saved') => (db) => {
  Object.assign(db.settings, patch)
  return say
}
export const setDuty = (who) => (db) => {
  db.duty = who
  return 'Duty broker changed'
}
export const patchStaff = (sid, patch, say) => (db) => {
  Object.assign(find(db.staff, sid), patch)
  return say
}
export const invite = (name, email) => (db) => {
  db.staff.push({ id: id('u'), name, email, role: 'Broker', admin: false, licensed: false, active: true, invited: true })
  return `Invitation prepared for ${name}`
}
export const formName = (/** @type {string} */ f) => FORMS[f].name
