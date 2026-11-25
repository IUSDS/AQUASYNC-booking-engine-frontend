import { contactOf, documentStatus, isLive, lookup } from './bookings'
import { formatDateTime, localDate } from './time'
import { formatMoney } from './money'
import { describeCancellation } from './policy'

/**
 * Documents (PRD §11.3 Screen 31, SDD §6.12): the charter agreement, the
 * guest waiver and the safety briefing, each a versioned template on the
 * company's letterhead.
 *
 * A booking keeps the version of each document it was sold with
 * (`booking.documentVersions`); a guest keeps the version they signed. Once a
 * version is published its text never changes — editing makes a new draft —
 * so a signed copy can always be shown exactly as it was signed, and its
 * fingerprint proves it.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {State['documentTemplates'][number]} Template
 * @typedef {Template['versions'][number]} Version
 * @typedef {{ heading: string, body: string }} Section
 */

export const DOCUMENT_KINDS = {
  agreement: { label: 'Charter agreement', who: 'Signed once, by the lead guest, for the whole party', per: 'booking' },
  waiver: { label: 'Guest waiver', who: 'Signed by every guest, children through a parent', per: 'guest' },
  briefing: { label: 'Safety briefing', who: 'Sent to every guest before the trip and read by the captain at boarding', per: 'trip' },
}

/** @typedef {keyof typeof DOCUMENT_KINDS} DocumentKind */

/** What a template can fill in from the booking. */
export const PLACEHOLDERS = {
  company: 'Your company’s legal name',
  lead_guest: 'The lead guest’s name',
  signer: 'Whoever is signing',
  booking: 'The booking reference',
  trip: 'The tour type',
  yacht: 'The yacht',
  departure: 'Date, time and zone of departure',
  marina: 'Where the trip leaves from',
  guests: 'How many are in the party',
  total: 'The trip’s total price',
  cancellation: 'The cancellation terms, in words',
}

const TOKEN = /\{\{\s*([a-z_]+)\s*\}\}/g

/* ---------------------------------------------------------------------------
   The booking service's documents (connected)
--------------------------------------------------------------------------- */

/** The API's kinds of document, and the console's kind each reads as. */
export const API_KINDS = {
  charter_agreement: 'agreement',
  liability_waiver: 'waiver',
  safety_acknowledgement: 'briefing',
}

/**
 * What the booking service fills in when it issues a document. A field it
 * has no value for on a booking — a pickup point on a trip without one, a
 * phone number nobody gave — stops that document being issued, so the
 * descriptions say when each is there.
 */
export const MERGE_FIELDS = {
  customer_name: 'The lead guest’s name',
  customer_email: 'The lead guest’s email',
  customer_phone: 'The lead guest’s phone — only if they gave one',
  reference: 'The booking reference',
  party_size: 'How many are in the party',
  yacht_name: 'The yacht',
  tour_type_name: 'The tour type',
  starts_at_local: 'Departure, in the marina’s time',
  ends_at_local: 'Return, in the marina’s time',
  starts_at: 'Departure, in UTC',
  ends_at: 'Return, in UTC',
  timezone: 'The marina’s time zone',
  departure_marina: 'Where the trip leaves from',
  pickup_location: 'The pickup point — only on trips with one',
  booking_reference: 'The booking reference (another name for it)',
  'booking.reference': 'The booking reference',
  'booking.starts_at': 'Departure, in UTC',
  'booking.party_size': 'How many are in the party',
  'customer.full_name': 'The lead guest’s name',
  'customer.email': 'The lead guest’s email',
  'customer.phone': 'The lead guest’s phone — only if they gave one',
}

const API_TOKEN = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g

/** The merge fields a text uses, each once, in order. @param {string} text */
export const mergeFieldsIn = (text) => [...new Set([...text.matchAll(API_TOKEN)].map((m) => m[1]))]

/**
 * What's wrong with a draft on the booking service before it's saved: a name
 * and a body, and only fields it can fill — it would save an unknown one, and
 * then never issue the document.
 *
 * @param {{ name: string, body: string, letterhead: string, signatureBlock: string }} d
 */
export function apiDraftProblems(d) {
  /** @type {string[]} */
  const problems = []
  if (!d.name.trim()) problems.push('Give the document a name.')
  if (d.name.trim().length > 160) problems.push('Keep the name under 160 characters.')
  if (!d.body.trim()) problems.push('Write the document’s text — terms nobody can read aren’t terms anybody agreed to.')
  for (const field of mergeFieldsIn(`${d.letterhead}\n${d.body}\n${d.signatureBlock}`)) {
    if (!(field in MERGE_FIELDS)) problems.push(`{{${field}}} isn’t something the booking service can fill in.`)
  }
  return problems
}

/**
 * A document as the guest would see it: letterhead, text and signature
 * block, the merge fields filled from `values` and any it can't fill left
 * showing.
 *
 * @param {{ letterhead: string, body: string, signatureBlock: string }} d
 * @param {Record<string, string>} values
 */
export function renderApiDocument(d, values) {
  const fill = (/** @type {string} */ text) => text.replace(API_TOKEN, (m, k) => values[k] ?? m)
  return [d.letterhead, d.body, d.signatureBlock].map((x) => x.trim()).filter(Boolean).map(fill).join('\n\n')
}

/**
 * Example values for the preview, from the workspace where it has them.
 *
 * @param {State} s
 */
export function sampleMergeValues(s) {
  const l = lookup(s)
  const offering = l.offeringList.find((o) => o.status === 'active') ?? l.offeringList[0]
  const yacht = offering?.yacht ?? s.yachts[0]
  const tz = yacht?.timezone ?? s.workspace.timezone
  const starts = `${s.workspace.today}T14:00:00.000Z`
  const local = formatDateTime(starts, tz, 'long')
  return {
    customer_name: 'Alex Morgan',
    'customer.full_name': 'Alex Morgan',
    customer_email: 'alex@example.com',
    'customer.email': 'alex@example.com',
    customer_phone: '+1 941 555 0100',
    'customer.phone': '+1 941 555 0100',
    reference: 'BK-10423',
    booking_reference: 'BK-10423',
    'booking.reference': 'BK-10423',
    party_size: '6',
    'booking.party_size': '6',
    yacht_name: yacht?.name ?? 'Your yacht',
    tour_type_name: offering?.experience.name ?? 'Your trip',
    starts_at_local: local,
    ends_at_local: local,
    starts_at: starts,
    'booking.starts_at': starts,
    ends_at: starts,
    timezone: tz,
    departure_marina: offering?.departurePoint.value ?? yacht?.marina ?? 'The marina',
    pickup_location: 'Marina Jack',
  }
}

/**
 * A short fingerprint of a version's text (FNV-1a), printed on every signed
 * copy so anyone can see the copy matches the version it names.
 *
 * @param {Section[]} sections
 */
export function fingerprint(sections) {
  let h = 0x811c9dc5
  const text = sections.map((x) => `${x.heading}\n${x.body}`).join('\n\n')
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/** @param {Template} t */
export const publishedVersion = (t) => t.versions.find((v) => v.status === 'published') ?? null

/** @param {Template} t */
export const draftVersion = (t) => t.versions.find((v) => v.status === 'draft') ?? null

/**
 * @param {State} s
 * @param {DocumentKind} kind
 * @param {string} [version] Defaults to the published one.
 */
export function versionFor(s, kind, version) {
  const t = s.documentTemplates.find((x) => x.kind === kind)
  if (!t) return null
  return (version ? t.versions.find((v) => v.version === version) : publishedVersion(t)) ?? null
}

/**
 * The versions every new booking is sold with — the published one of each.
 *
 * @param {State} s
 */
export function currentVersions(s) {
  /** @type {Record<string, string>} */
  const out = {}
  for (const t of s.documentTemplates) {
    const v = publishedVersion(t)
    if (v) out[t.kind] = v.version
  }
  return out
}

/**
 * The next version number: a minor change bumps the point (v2.1 → v2.2), a
 * substantial one the whole number (v2.1 → v3.0).
 *
 * @param {string} current
 * @param {boolean} major
 */
export function nextVersion(current, major) {
  const [a, b] = current.replace(/^v/, '').split('.').map(Number)
  return major ? `v${a + 1}.0` : `v${a}.${(b || 0) + 1}`
}

/**
 * The values a template's placeholders take for a booking.
 *
 * @param {State} s
 * @param {Booking} b
 * @param {string} [signer]
 */
export function contextFor(s, b, signer) {
  const l = lookup(s)
  const c = contactOf(b, s)
  const yacht = l.yachts.get(b.yachtId)
  return {
    company: s.workspace.letterhead?.legalName ?? s.workspace.company,
    lead_guest: c?.name ?? 'the lead guest',
    signer: signer ?? c?.name ?? 'the guest',
    booking: b.id,
    trip: l.experiences.get(b.experienceId)?.name ?? 'the trip',
    yacht: yacht?.name ?? 'the yacht',
    departure: formatDateTime(b.starts_at, b.timezone, 'long'),
    marina: yacht?.marina ?? 'the marina',
    guests: String(b.guests.length),
    total: formatMoney(b.price.total, { cents: true }),
    cancellation: b.terms.cancellation.tiers?.length ? `${describeCancellation(b.terms.cancellation).join('; ')}` : `as set out in ${b.terms.cancellation.name} v${b.terms.cancellation.version}`,
  }
}

/**
 * A version's sections with the placeholders filled in. Anything unknown is
 * left visible, marked, rather than silently dropped.
 *
 * @param {Section[]} sections
 * @param {Record<string, string>} ctx
 */
export function renderSections(sections, ctx) {
  return sections.map((x) => ({
    heading: x.heading.replace(TOKEN, (m, k) => ctx[k] ?? m),
    body: x.body.replace(TOKEN, (m, k) => ctx[k] ?? m),
  }))
}

/**
 * What's wrong with a draft before it can be published: empty sections, and
 * placeholders the platform can't fill.
 *
 * @param {Section[]} sections
 * @param {string} title
 */
export function draftProblems(sections, title) {
  /** @type {string[]} */
  const problems = []
  if (!title.trim()) problems.push('Give the document a title.')
  if (!sections.length) problems.push('Add at least one section.')
  sections.forEach((x, i) => {
    if (!x.heading.trim()) problems.push(`Section ${i + 1} needs a heading.`)
    if (x.body.trim().length < 10) problems.push(`Section ${i + 1} (“${x.heading.trim() || 'untitled'}”) needs its text.`)
    for (const [, k] of `${x.heading} ${x.body}`.matchAll(TOKEN)) {
      if (!(k in PLACEHOLDERS)) problems.push(`{{${k}}} in “${x.heading.trim() || `section ${i + 1}`}” isn’t something the platform can fill in.`)
    }
  })
  return problems
}

/**
 * The booking a template is previewed against — the next live trip that uses
 * the document, so the preview reads like a real one.
 *
 * @param {State} s
 * @param {DocumentKind} kind
 */
export function sampleBooking(s, kind) {
  const l = lookup(s)
  const uses = (/** @type {Booking} */ b) => {
    const docs = l.experiences.get(b.experienceId)?.documents
    return Boolean(docs?.[kind])
  }
  return [...s.bookings].filter((b) => isLive(b) && uses(b)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0] ?? s.bookings.find((b) => b.status !== 'quote') ?? s.bookings[0]
}

/**
 * Which tour types ask for which documents (Screen 31), with how many trips
 * still ahead each requirement covers. Changing one affects bookings made
 * after it — a booking keeps what it was sold with.
 *
 * @param {State} s
 */
export function requirementsMatrix(s) {
  return s.experiences
    .filter((x) => x.status !== 'retired')
    .map((x) => ({
      experience: x,
      upcoming: s.bookings.filter((b) => b.experienceId === x.id && isLive(b)).length,
      /** Keyed by template id: on the sample workspace that's its kind; connected, its code. */
      required: /** @type {Record<string, boolean>} */ (Object.fromEntries(s.documentTemplates.map((t) => [t.id, isRequired(s, x, t)]))),
    }))
}

/**
 * Whether a tour type asks for a document: its own switch on the sample
 * workspace; connected, an active link to any version of it.
 *
 * @param {State} s
 * @param {{ id: string, documents: Record<string, boolean | undefined> }} x
 * @param {Template} t
 */
export function isRequired(s, x, t) {
  const code = /** @type {any} */ (t).code
  if (code) return s.documentLinks.some((l) => l.tourTypeId === x.id && l.code === code && l.status === 'active')
  return Boolean(x.documents[t.kind])
}

/**
 * Every signed document across the workspace, newest first: each agreement
 * and each guest's waiver, with the exact version signed.
 *
 * @param {State} s
 */
export function signedCopies(s) {
  const rows = []
  for (const b of s.bookings) {
    const who = contactOf(b, s)?.name ?? '—'
    // Connected, the booking service's documents — each its own, read with the booking.
    if (b.api) {
      for (const d of b.documents) {
        if (d.status !== 'signed' || !d.signedAt) continue
        rows.push({ key: `${b.id}:${d.id}`, booking: b, who, kind: /** @type {DocumentKind} */ ('agreement'), label: d.name, docKey: d.id, version: d.version, signer: d.signedBy || who, signedAt: d.signedAt, via: d.signedVia ?? 'link', fingerprint: null, api: true })
      }
      continue
    }
    for (const d of b.documents) {
      if (d.status !== 'signed' || !d.signedAt) continue
      const v = versionFor(s, 'agreement', d.version)
      rows.push({ key: `${b.id}:agreement`, booking: b, who, kind: /** @type {DocumentKind} */ ('agreement'), docKey: 'agreement', version: d.version, signer: d.signedBy ?? who, signedAt: d.signedAt, via: d.signedVia ?? 'email', fingerprint: v ? fingerprint(v.sections) : null })
    }
    for (const g of b.guests) {
      if (g.waiver !== 'signed' || !g.signedAt) continue
      const version = g.waiverVersion ?? b.documentVersions?.waiver ?? 'v1.4'
      const v = versionFor(s, 'waiver', version)
      rows.push({ key: `${b.id}:${g.id}`, booking: b, who, kind: /** @type {DocumentKind} */ ('waiver'), docKey: g.id, version, signer: g.name ?? 'Unnamed guest', signedAt: g.signedAt, via: g.signedVia ?? 'email', fingerprint: v ? fingerprint(v.sections) : null })
    }
  }
  return rows.sort((a, b) => b.signedAt.localeCompare(a.signedAt))
}

/**
 * Trips still ahead with something unsigned, departing soonest first — the
 * signature queue.
 *
 * @param {State} s
 */
export function signatureQueue(s) {
  const today = s.workspace.today
  return s.bookings
    .filter((b) => isLive(b) && b.status !== 'in_progress')
    .map((b) => ({ booking: b, contact: contactOf(b, s), docs: documentStatus(b), date: localDate(b.starts_at, b.timezone) }))
    .filter((x) => !x.docs.complete && x.date >= today)
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
}

/**
 * What publishing a new version of a document would touch: upcoming trips
 * where it's still unsigned move to the new text; anything signed keeps the
 * version it was signed on.
 *
 * @param {State} s
 * @param {DocumentKind} kind
 */
export function publishImpact(s, kind) {
  const live = s.bookings.filter((b) => isLive(b) && b.documentVersions?.[kind])
  const unsigned = live.filter((b) => (kind === 'agreement' ? b.documents.some((d) => d.status !== 'signed') : kind === 'waiver' ? b.guests.some((g) => g.waiver !== 'signed') : b.status === 'confirmed'))
  const signed = live.filter((b) => !unsigned.includes(b))
  return { moves: unsigned, keeps: signed }
}

/**
 * One signed copy, resolved: the booking, who signed, the exact version and
 * its text with the booking's details as they stood when it was signed —
 * what the signer saw. (Copies signed before the details were kept with the
 * signature read them from the booking.)
 *
 * @param {State} s
 * @param {string} bookingId
 * @param {string} docKey 'agreement', or a guest id for their waiver
 */
export function signedCopy(s, bookingId, docKey) {
  const b = s.bookings.find((x) => x.id === bookingId)
  if (!b) return null
  if (docKey === 'agreement') {
    const d = b.documents.find((x) => x.name === 'Charter agreement')
    if (!d) return null
    const v = versionFor(s, 'agreement', d.version)
    const signer = d.signedBy ?? contactOf(b, s)?.name ?? 'the lead guest'
    return { booking: b, kind: /** @type {DocumentKind} */ ('agreement'), version: v, signed: d.status === 'signed', signer, signedAt: d.signedAt, via: d.signedVia ?? 'email', sections: v ? renderSections(v.sections, d.context ?? contextFor(s, b, signer)) : [] }
  }
  const g = b.guests.find((x) => x.id === docKey)
  if (!g) return null
  const version = g.waiverVersion ?? b.documentVersions?.waiver
  const v = versionFor(s, 'waiver', version)
  const signer = g.name ?? 'the guest'
  return { booking: b, kind: /** @type {DocumentKind} */ ('waiver'), version: v, signed: g.waiver === 'signed', signer, signedAt: g.signedAt ?? null, via: g.signedVia ?? 'email', sections: v ? renderSections(v.sections, g.context ?? contextFor(s, b, signer)) : [] }
}

export const SIGNED_VIA = { email: 'From the confirmation email', portal: 'In My Trips', tablet: 'On the dock tablet', link: 'From the signing link', dock: 'In front of staff', checkout: 'Accepted at the widget’s checkout' }
