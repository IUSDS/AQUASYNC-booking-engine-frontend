import { clockNow, commit, getState, newId, updateBooking } from './store'
import { actingAs, fail } from './audit'
import { cancelBooking, convertQuote } from './bookings'
import { logPrivacyRequest, saveCustomer } from './customers'
import { contactOf, scheduleLines } from '../domain/bookings'
import { CONSENT_KINDS, consentNow, isErased, PRIVACY_KINDS } from '../domain/customers'
import { contextFor, currentVersions } from '../domain/documents'
import { formatMoney } from '../domain/money'
import { addDays, formatCalendarDate } from '../domain/time'
import { LINK_MINUTES, linkStatus, openRequest } from '../domain/portal'

export { LINK_MINUTES }

/**
 * Customer portal actions (PRD §10). Sign-in is by emailed link — there are
 * no passwords. Every action is the signed-in customer's own, recorded in
 * their name, on bookings that are theirs.
 *
 * The sample workspace sends no email: what would have been sent lands in
 * `mailbox`, which the sign-in page shows as a sample inbox.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 */

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
/** @param {string} e */
const norm = (e) => e.trim().toLowerCase()

/** An unguessable token. */
function token() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** @param {State} s */
const me = (s) => {
  const id = s.portalSession?.customerId
  const c = id ? s.customers.find((x) => x.id === id) : null
  return c && !isErased(c) ? c : null
}

/**
 * A booking of the signed-in customer's — or why not.
 *
 * @param {State} s
 * @param {string} bookingId
 */
function mine(s, bookingId) {
  const c = me(s)
  if (!c) return /** @type {const} */ ({ error: 'You’ve been signed out. Sign in again to carry on.' })
  const b = s.bookings.find((x) => x.id === bookingId && x.customerId === c.id)
  if (!b) return /** @type {const} */ ({ error: 'This trip isn’t on your account.' })
  return { c, b }
}

/**
 * What the platform would have emailed.
 *
 * @param {State} st
 * @param {{ to: string, subject: string, text: string, link?: string | null }} m
 */
const mailed = (st, { to, subject, text, link = null }) => [{ id: newId('mail'), at: clockNow(), to: norm(to), subject, text, link }, ...st.mailbox].slice(0, 50)

/**
 * Email a sign-in link. The answer is the same whether or not the address
 * has booked, so nobody can find out who our customers are.
 *
 * @param {string} email
 * @returns {Result}
 */
export function requestSignInLink(email) {
  const s = getState()
  const address = norm(email)
  if (!EMAIL.test(address)) return fail('Enter the email you booked with.')
  const c = s.customers.find((x) => !isErased(x) && x.email && norm(x.email) === address)
  if (!c) return { ok: true }
  const t = token()
  const at = clockNow()
  commit((st) => ({
    ...st,
    portalLinks: [...st.portalLinks, { token: t, email: address, customerId: c.id, issuedAt: at, expiresAt: new Date(Date.parse(at) + LINK_MINUTES * 60000).toISOString(), usedAt: null }],
    mailbox: mailed(st, {
      to: address,
      subject: `Your link to My Trips · ${st.workspace.company}`,
      text: `Hi ${c.name.split(' ')[0]}, here’s your link to sign in to My Trips. It works once, for the next ${LINK_MINUTES} minutes. If you didn’t ask for it, ignore this email.`,
      link: `/my-trips/link/${t}`,
    }),
  }))
  return { ok: true }
}

/**
 * Open an emailed link: signed in, or why not ({@link linkStatus}).
 *
 * @param {string} t
 * @returns {Result}
 */
export function openSignInLink(t) {
  const s = getState()
  const status = linkStatus(s, t, clockNow())
  if (!status.ok) return fail(status.error)
  if (status.signedIn) return { ok: true }
  const link = /** @type {State['portalLinks'][number]} */ (s.portalLinks.find((l) => l.token === t))
  const c = /** @type {State['customers'][number]} */ (s.customers.find((x) => x.id === link.customerId))
  const at = clockNow()
  commit((st) => ({
    ...st,
    portalLinks: st.portalLinks.map((l) => (l.token === t ? { ...l, usedAt: at } : l)),
    portalSession: { customerId: c.id, token: t, signedInAt: at },
    customers: st.customers.map((x) => (x.id === c.id ? { ...x, audit: [...x.audit, { id: newId('audit'), at, actor: c.name, action: 'Signed in to My Trips' }] } : x)),
  }))
  return { ok: true }
}

/** @returns {Result} */
export function signOutPortal() {
  commit((s) => ({ ...s, portalSession: null }))
  return { ok: true }
}

/**
 * Pay what's due next — the next instalment's remainder — with the card on
 * file. The sample workspace charges nothing real.
 *
 * @param {string} bookingId
 * @returns {Result & { amount?: import('../domain/money').Money }}
 */
export function payOnline(bookingId) {
  const s = getState()
  const r = mine(s, bookingId)
  if ('error' in r) return fail(r.error)
  const { c, b } = r
  if (!['pending_payment', 'confirmed', 'checked_in'].includes(b.status)) return fail('There’s nothing to pay on this trip now.')
  const line = scheduleLines(b, s.workspace.today).find((l) => l.state !== 'paid')
  if (!line) return fail('This trip is paid in full.')
  const amount = line.remaining
  const at = clockNow()
  const words = `${line.label} · ${formatMoney(amount, { cents: true })}`
  updateBooking(bookingId, (x) => ({
    ...x,
    payments: [...x.payments, { id: newId(`${bookingId}-p`), at, amount, method: 'card', reference: `pi_${token().slice(0, 14)}`, lineId: line.id, state: 'captured', auto: false }],
    audit: [...x.audit, { id: newId('audit'), at, actor: c.name, action: `Paid online in My Trips · ${words}` }],
  }))
  commit((st) => ({
    ...st,
    mailbox: mailed(st, { to: c.email, subject: `Payment received · ${b.id}`, text: `Thanks — we’ve received ${formatMoney(amount, { cents: true })} for ${b.id} (${line.label.toLowerCase()}).` }),
  }))
  return { ok: true, amount }
}

/**
 * Sign the charter agreement, or a guest's waiver, in My Trips. Each guest
 * signs their own waiver — on the lead guest's phone if need be — giving
 * their name as they sign. A signature can't be changed once given.
 *
 * @param {string} bookingId
 * @param {string} docKey 'agreement', or the guest's id
 * @param {{ name: string, agreed: boolean, signature: string | null }} input
 * @returns {Result}
 */
export function signMyDocument(bookingId, docKey, { name, agreed, signature }) {
  const s = getState()
  const r = mine(s, bookingId)
  if ('error' in r) return fail(r.error)
  const { c, b } = r
  if (!['pending_payment', 'confirmed', 'checked_in'].includes(b.status)) return fail('This trip can’t be signed for any more.')
  if (!agreed) return fail('Tick that you’ve read it before you sign.')
  const signer = name.trim().replace(/\s+/g, ' ')
  if (signer.length < 2) return fail('Type your full name as you sign.')
  if (!signature) return fail('Sign in the box — with a finger, a stylus or the mouse.')
  if (signature.length > 250000) return fail('That signature is too detailed to save. Clear it and sign again.')
  const at = clockNow()
  const ctx = contextFor(s, b, signer)
  let what = ''
  if (docKey === 'agreement') {
    const agreement = b.documents.find((d) => d.name === 'Charter agreement')
    if (!agreement) return fail('This trip has no charter agreement to sign.')
    if (agreement.status === 'signed') return fail('The charter agreement is already signed.')
    what = `Charter agreement ${agreement.version}`
    updateBooking(bookingId, (x) => ({
      ...x,
      documents: x.documents.map((d) => (d.id === agreement.id ? { ...d, status: 'signed', signedAt: at, signedBy: signer, signedVia: 'portal', signature, context: ctx } : d)),
      audit: [...x.audit, { id: newId('audit'), at, actor: c.name, action: `${what} signed in My Trips by ${signer}` }],
    }))
  } else {
    const guest = b.guests.find((g) => g.id === docKey)
    if (!guest || b.waiversRequired === false) return fail('There’s no waiver to sign here.')
    if (guest.waiver === 'signed') return fail(`${guest.name ?? 'This guest'} has already signed.`)
    const version = b.documentVersions?.waiver ?? currentVersions(s).waiver
    what = `Waiver ${version ?? ''}`.trim()
    updateBooking(bookingId, (x) => ({
      ...x,
      guests: x.guests.map((g) => (g.id === docKey ? { ...g, name: g.name ?? signer, waiver: 'signed', signedAt: at, signedVia: 'portal', signature, waiverVersion: version, context: ctx } : g)),
      audit: [...x.audit, { id: newId('audit'), at, actor: c.name, action: `${what} signed in My Trips by ${signer}` }],
    }))
  }
  commit((st) => ({
    ...st,
    mailbox: mailed(st, { to: c.email, subject: `Signed: ${what} · ${b.id}`, text: `${signer} signed the ${what.toLowerCase()} for ${b.id}. A copy is in My Trips whenever you need it.` }),
  }))
  return { ok: true }
}

/**
 * Ask to move the trip. A request, not a change: the office replies with
 * what's free and any fee the terms set. One open request at a time.
 *
 * @param {string} bookingId
 * @param {{ dates: string[], note: string }} input
 * @returns {Result}
 */
export function requestReschedule(bookingId, { dates, note }) {
  const s = getState()
  const r = mine(s, bookingId)
  if ('error' in r) return fail(r.error)
  const { c, b } = r
  if (!['pending_payment', 'confirmed'].includes(b.status) || b.starts_at <= clockNow()) return fail('This trip can’t be moved online. Call us and we’ll help.')
  if (openRequest(b)) return fail('You’ve already asked to move this trip — we’ll reply by email.')
  const today = s.workspace.today
  const picked = [...new Set(dates.filter(Boolean))].sort()
  if (!picked.length) return fail('Choose at least one date that would suit you.')
  if (picked.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) return fail('Enter each date in full.')
  if (picked.some((d) => d <= today)) return fail('Choose dates from tomorrow on.')
  if (picked.some((d) => d > addDays(today, 365))) return fail('Choose dates within the next year.')
  const at = clockNow()
  const words = picked.map((d) => formatCalendarDate(d, 'weekday')).join(', ')
  updateBooking(bookingId, (x) => ({
    ...x,
    requests: [...(x.requests ?? []), { id: newId('req'), kind: 'reschedule', at, dates: picked, note: note.trim(), state: 'open', answeredAt: null, answeredBy: null, answer: null }],
    audit: [...x.audit, { id: newId('audit'), at, actor: c.name, action: `Asked to reschedule in My Trips · would suit ${words}`, ...(note.trim() ? { reason: note.trim() } : {}) }],
  }))
  commit((st) => ({
    ...st,
    mailbox: mailed(st, { to: c.email, subject: `We’ve got your request · ${b.id}`, text: `You asked to move ${b.id} to ${words}. We’ll check what’s free and reply by email — your trip stays as booked until you agree a new date.` }),
  }))
  return { ok: true }
}

/**
 * Cancel the trip, on the terms the customer agreed to — the refund the
 * preview showed, nothing else.
 *
 * @param {string} bookingId
 * @param {{ reason: string }} input
 * @returns {Result}
 */
export function cancelMyTrip(bookingId, { reason }) {
  const s = getState()
  const r = mine(s, bookingId)
  if ('error' in r) return fail(r.error)
  const { c, b } = r
  if (b.status === 'checked_in' || b.status === 'in_progress') return fail('You’re checked in for this trip — speak to the crew, or call us.')
  if (!['pending_payment', 'confirmed'].includes(b.status)) return fail('This trip can’t be cancelled.')
  if (b.starts_at <= clockNow()) return fail('This trip has already departed.')
  const result = actingAs(c.name, () => cancelBooking(bookingId, { initiator: 'customer', reason: reason.trim() || 'Cancelled online in My Trips' }))
  if (!result.ok) return result
  const refund = getState().bookings.find((x) => x.id === bookingId)?.refunds.at(-1)
  commit((st) => ({
    ...st,
    mailbox: mailed(st, {
      to: c.email,
      subject: `Cancelled · ${b.id}`,
      text: `Your trip ${b.id} is cancelled.${refund && refund.at >= s.workspace.now ? ` ${formatMoney(refund.amount, { cents: true })} is on its way back to the card you paid with.` : ''}`,
    }),
  }))
  return { ok: true }
}

/**
 * Accept a quote and pay the first instalment. Price and availability are
 * checked again; the office assigns the captain.
 *
 * @param {string} bookingId
 * @returns {Result}
 */
export function acceptQuote(bookingId) {
  const s = getState()
  const r = mine(s, bookingId)
  if ('error' in r) return fail(r.error)
  const { c, b } = r
  if (b.status !== 'quote' || b.quote?.state !== 'sent') return fail('This quote can’t be accepted any more — ask us for a fresh one.')
  const result = actingAs(c.name, () =>
    convertQuote(bookingId, { settlement: /** @type {any} */ ('card'), reference: `pi_${token().slice(0, 14)}`, captainOverride: 'Accepted online in My Trips — the office assigns the captain' }),
  )
  if (!result.ok) return result
  commit((st) => ({
    ...st,
    mailbox: mailed(st, { to: c.email, subject: `Booked · ${b.id}`, text: `Your trip ${b.id} is confirmed. Your documents to sign and the rest of the payment schedule are in My Trips.` }),
  }))
  return { ok: true }
}

/**
 * The customer's own name, phone and language. The email they sign in with
 * stays as it is — the office changes it.
 *
 * @param {{ name: string, phone: string, language: string }} input
 * @returns {Result}
 */
export function updateMyDetails({ name, phone, language }) {
  const c = me(getState())
  if (!c) return fail('You’ve been signed out. Sign in again to carry on.')
  return actingAs(c.name, () => saveCustomer(c.id, { name, email: /** @type {string} */ (c.email), phone, language }))
}

/**
 * Opt in or out. Either takes effect at once, recorded as the customer's own
 * choice, in My Trips.
 *
 * @param {string} kind
 * @param {boolean} granted
 * @returns {Result}
 */
export function setMyConsent(kind, granted) {
  const c = me(getState())
  if (!c) return fail('You’ve been signed out. Sign in again to carry on.')
  const k = /** @type {keyof typeof CONSENT_KINDS} */ (kind)
  if (!CONSENT_KINDS[k]) return fail('Choose which consent this is.')
  if (consentNow(c, k)?.granted === granted) return { ok: true }
  const at = clockNow()
  commit((st) => ({
    ...st,
    customers: st.customers.map((x) =>
      x.id === c.id
        ? {
            ...x,
            consents: [...x.consents, { id: newId(`${c.id}-${kind}`), kind, granted, at, source: 'portal', by: c.name, note: 'Their own choice, in My Trips' }],
            audit: [...x.audit, { id: newId('audit'), at, actor: c.name, action: `${CONSENT_KINDS[k].label} ${granted ? 'opted in' : 'opted out'} · in My Trips` }],
          }
        : x,
    ),
  }))
  return { ok: true }
}

/**
 * Ask for a copy of their data, or for it to be erased. Logged as a privacy
 * request, due a month from today.
 *
 * @param {string} kind 'export' | 'erasure'
 * @returns {Result}
 */
export function askAboutMyData(kind) {
  const s = getState()
  const c = me(s)
  if (!c) return fail('You’ve been signed out. Sign in again to carry on.')
  if (!PRIVACY_KINDS[/** @type {keyof typeof PRIVACY_KINDS} */ (kind)]) return fail('Choose what you’d like.')
  const open = c.privacyRequests.find((x) => x.kind === kind && x.status === 'open')
  if (open) return fail(`You’ve already asked — we’ll reply by ${formatCalendarDate(open.dueOn, 'medium')}.`)
  const result = actingAs(c.name, () => logPrivacyRequest(c.id, { kind, via: 'portal', receivedOn: s.workspace.today, note: 'Asked in My Trips' }))
  if (!result.ok) return result
  commit((st) => ({
    ...st,
    mailbox: mailed(st, {
      to: /** @type {string} */ (c.email),
      subject: kind === 'export' ? 'Your data request' : 'Your erasure request',
      text: kind === 'export' ? 'We’ll send you a copy of everything we hold about you within 30 days.' : 'We’ll erase your details within 30 days, keeping only what the law makes us keep for payments and signed documents.',
    }),
  }))
  return { ok: true }
}

/** The lead guest's email for a booking — where its mail goes. @param {State} s @param {State['bookings'][number]} b */
export const mailTo = (s, b) => contactOf(b, s)?.email ?? ''
