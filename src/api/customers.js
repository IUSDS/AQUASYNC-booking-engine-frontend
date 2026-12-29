import { clockNow, commit, getState, newId } from './store'
import { actorName, entry, fail } from './audit'
import {
  CONSENT_KINDS,
  CONSENT_SOURCES,
  LANGUAGES,
  PRIVACY_CHANNELS,
  PRIVACY_KINDS,
  STAFF_SOURCES,
  consentLabel,
  consentNow,
  customerExport,
  dueFrom,
  erasurePlan,
  isErased,
  normaliseEmail,
} from '../domain/customers'
import { listJoin } from '../lib/text'
import { CONNECTED } from './source'
import { del, get, patch, post } from './http'
import { apiInstant, localDate } from '../domain/time'

/**
 * Customer actions (PRD §11.3 Screen 30, SDD §3.11, §13.6). Each returns
 * `{ ok }` or `{ ok: false, error }` with a sentence fit to show, and writes an
 * audit entry on the customer — and on their bookings where it touches them.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['customers'][number]} Customer
 * @typedef {import('./audit').Result} Result
 */

const STALE = 'Someone else changed this customer after you opened it. Close this and open it again to see their change.'
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const MAX_TAGS = 12

/** @param {string} id */
const find = (id) => getState().customers.find((c) => c.id === id)

/**
 * @param {string} id
 * @param {(c: Customer, s: State) => Customer} update
 */
function updateCustomer(id, update) {
  commit((s) => ({ ...s, customers: s.customers.map((c) => (c.id === id ? update(c, s) : c)) }))
}

/** Statuses whose booking hasn't happened yet — their contact follows the profile. */
const AHEAD = new Set(['quote', 'held', 'pending_payment', 'confirmed'])

/**
 * Add a customer, or correct their details. Matched on email (SDD §3.11), so
 * a second record for the same address is refused — open theirs instead.
 * Bookings still ahead take the new details; trips already sailed keep what
 * they said at the time.
 *
 * @param {string | null} id
 * @param {{ name: string, email: string, phone: string, language: string }} input
 * @param {string | null} [openedAt]
 * @returns {Result & { updatedAt?: string, duplicateId?: string, updatedBookings?: string[] }}
 */
export function saveCustomer(id, input, openedAt = null) {
  const s = getState()
  const current = id ? find(id) : null
  if (id && !current) return fail('This customer no longer exists.')
  if (current && isErased(current)) return fail('This customer was erased. Their details can’t be added back.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  const name = input.name.trim().replace(/\s+/g, ' ')
  const email = normaliseEmail(input.email)
  const phone = input.phone.trim()
  if (name.length < 2) return fail('Enter their name.')
  if (!EMAIL.test(email)) return fail('Enter an email address — it’s how the customer record is matched.')
  if (phone && phone.replace(/\D/g, '').length < 7) return fail('That phone number looks too short. Include the country code, like +1 941 555 0148.')
  if (!LANGUAGES[/** @type {keyof typeof LANGUAGES} */ (input.language)]) return fail('Choose the language they’d like emails in.')
  const twin = s.customers.find((c) => c.id !== id && !isErased(c) && c.email && normaliseEmail(c.email) === email)
  if (twin) return { ok: false, error: `${email} is already ${twin.name}’s. Open their record instead of making a second one.`, duplicateId: twin.id }

  const at = clockNow()
  if (!current) {
    const customerId = newId('c')
    commit((st) => ({
      ...st,
      customers: [
        ...st.customers,
        {
          id: customerId,
          name,
          email,
          phone,
          language: input.language,
          tags: [],
          notes: [],
          consents: [],
          privacyRequests: [],
          erasedAt: null,
          since: st.workspace.today,
          firstVia: `added by ${actorName(st)}`,
          createdAt: at,
          updatedAt: at,
          audit: [entry(st, 'Customer record created')],
        },
      ],
    }))
    return { ok: true, id: customerId }
  }

  const changed = [
    current.name !== name && 'name',
    (current.email ?? '') !== email && 'email',
    (current.phone ?? '') !== phone && 'phone',
    current.language !== input.language && 'language',
  ].filter(Boolean)
  if (!changed.length) return fail('Nothing has changed.')
  const ahead = s.bookings.filter((b) => b.customerId === current.id && AHEAD.has(b.status) && b.starts_at > s.workspace.now)
  commit((st) => ({
    ...st,
    customers: st.customers.map((c) =>
      c.id === current.id ? { ...c, name, email, phone, language: input.language, updatedAt: at, audit: [...c.audit, entry(st, `Details changed · ${listJoin(/** @type {string[]} */ (changed))}`)] } : c,
    ),
    bookings: st.bookings.map((b) =>
      ahead.includes(b)
        ? {
            ...b,
            contact: { name, email, phone },
            // The lead guest is the customer; their name follows unless the guest list says otherwise.
            guests: b.guests.map((g, i) => (i === 0 && g.name === (b.contact?.name ?? current.name) ? { ...g, name } : g)),
            audit: [...b.audit, entry(st, 'Lead guest’s contact updated from the customer record')],
          }
        : b,
    ),
  }))
  return { ok: true, id: current.id, updatedAt: at, updatedBookings: ahead.map((b) => b.id) }
}

/**
 * Replace a customer's tags. Free text, trimmed, no duplicates (ignoring case).
 *
 * @param {string} id
 * @param {string[]} tags
 * @returns {Result}
 */
export function setTags(id, tags) {
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  if (isErased(c)) return fail('This customer was erased.')
  /** @type {string[]} */
  const clean = []
  for (const raw of tags) {
    const t = raw.trim().replace(/\s+/g, ' ')
    if (!t) continue
    if (t.length > 24) return fail(`“${t.slice(0, 24)}…” is too long — keep a tag under 24 characters.`)
    if (!clean.some((x) => x.toLowerCase() === t.toLowerCase())) clean.push(t)
  }
  if (clean.length > MAX_TAGS) return fail(`Keep it to ${MAX_TAGS} tags.`)
  const added = clean.filter((t) => !c.tags.includes(t))
  const removed = c.tags.filter((t) => !clean.includes(t))
  if (!added.length && !removed.length) return fail('Nothing has changed.')
  const words = [added.length && `added ${listJoin(added)}`, removed.length && `removed ${listJoin(removed)}`].filter(Boolean).join('; ')
  updateCustomer(id, (x, st) => ({ ...x, tags: clean, audit: [...x.audit, entry(st, `Tags ${words}`)] }))
  return { ok: true }
}

/**
 * Add an internal note — never shown to the customer.
 *
 * @param {string} id
 * @param {string} text
 * @returns {Result}
 */
export function addNote(id, text) {
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  if (isErased(c)) return fail('This customer was erased.')
  const t = text.trim()
  if (t.length < 2) return fail('Write the note first.')
  if (t.length > 1000) return fail('Keep a note under 1,000 characters.')
  updateCustomer(id, (x, st) => ({
    ...x,
    notes: [{ id: newId(`${id}-n`), at: clockNow(), by: actorName(st), text: t }, ...x.notes],
    audit: [...x.audit, entry(st, 'Note added')],
  }))
  return { ok: true }
}

/**
 * Remove a note. Only whoever wrote it, or the owner, can.
 *
 * @param {string} id
 * @param {string} noteId
 * @returns {Result}
 */
export function removeNote(id, noteId) {
  const s = getState()
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  const note = c.notes.find((n) => n.id === noteId)
  if (!note) return fail('That note was already removed.')
  if (note.by !== actorName(s) && s.session.role !== 'Owner admin') return fail(`Only ${note.by} or the owner can remove this note.`)
  updateCustomer(id, (x, st) => ({ ...x, notes: x.notes.filter((n) => n.id !== noteId), audit: [...x.audit, entry(st, `Note by ${note.by} removed`)] }))
  return { ok: true }
}

/**
 * Record a consent given or withdrawn through staff — on the phone, by email,
 * in person. A grant needs a note saying how they agreed: it's the evidence if
 * anyone asks. A withdrawal never does, and takes effect at once.
 *
 * @param {string} id
 * @param {{ kind: string, granted: boolean, source: string, note: string }} input
 * @returns {Result}
 */
export function recordConsent(id, { kind, granted, source, note }) {
  const s = getState()
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  if (isErased(c)) return fail('This customer was erased.')
  const k = /** @type {keyof typeof CONSENT_KINDS} */ (kind)
  if (!CONSENT_KINDS[k]) return fail('Choose which consent this is.')
  if (!STAFF_SOURCES.includes(/** @type {any} */ (source))) return fail('Say how they told you.')
  const now = consentNow(c, k)
  if (now && now.granted === granted) return fail(`${CONSENT_KINDS[k].label}: already ${consentLabel(c, k).toLowerCase()}.`)
  if (granted && note.trim().length < 5) return fail('Say how they agreed — the words they used, or the form. It’s the record if anyone asks.')
  updateCustomer(id, (x, st) => ({
    ...x,
    consents: [...x.consents, { id: newId(`${id}-${kind}`), kind, granted, at: clockNow(), source, by: actorName(s), note: note.trim() }],
    audit: [...x.audit, entry(st, `${CONSENT_KINDS[k].label} ${granted ? 'opted in' : 'opted out'} · ${CONSENT_SOURCES[/** @type {keyof typeof CONSENT_SOURCES} */ (source)].toLowerCase()}`)],
  }))
  return { ok: true }
}

/**
 * Log a privacy request — to erase their data, or send it to them. It's due a
 * month from when it arrived, whoever logs it and whenever.
 *
 * @param {string} id
 * @param {{ kind: string, via: string, receivedOn: string, note: string }} input
 * @returns {Result}
 */
export function logPrivacyRequest(id, { kind, via, receivedOn, note }) {
  const s = getState()
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  if (isErased(c)) return fail('This customer was already erased.')
  const k = /** @type {keyof typeof PRIVACY_KINDS} */ (kind)
  if (!PRIVACY_KINDS[k]) return fail('Choose what they asked for.')
  if (!PRIVACY_CHANNELS[/** @type {keyof typeof PRIVACY_CHANNELS} */ (via)]) return fail('Say how the request arrived.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) return fail('Enter the date it arrived.')
  if (receivedOn > s.workspace.today) return fail('A request can’t arrive in the future.')
  if (c.privacyRequests.some((r) => r.kind === kind && r.status === 'open')) return fail(`${c.name} already has an open ${PRIVACY_KINDS[k].short.toLowerCase()} request.`)
  const dueOn = dueFrom(receivedOn)
  updateCustomer(id, (x, st) => ({
    ...x,
    privacyRequests: [
      ...x.privacyRequests,
      { id: newId('pr'), kind, via, receivedOn, dueOn, status: 'open', note: note.trim(), loggedBy: actorName(st), closedAt: null, closedBy: null, outcome: null },
    ],
    audit: [...x.audit, entry(st, `${PRIVACY_KINDS[k].short} request logged · received ${receivedOn} · due ${dueOn}`)],
  }))
  return { ok: true }
}

/**
 * Decline a privacy request — identity not confirmed, a legal hold — with the
 * reason, which is what goes back to the customer.
 *
 * @param {string} id
 * @param {string} requestId
 * @param {{ reason: string }} input
 * @returns {Result}
 */
export function declinePrivacyRequest(id, requestId, { reason }) {
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  const r = c.privacyRequests.find((x) => x.id === requestId)
  if (!r || r.status !== 'open') return fail('This request is already closed.')
  if (reason.trim().length < 5) return fail('Give the reason — it goes back to the customer.')
  updateCustomer(id, (x, st) => ({
    ...x,
    privacyRequests: x.privacyRequests.map((p) => (p.id === requestId ? { ...p, status: 'declined', outcome: reason.trim(), closedAt: clockNow(), closedBy: actorName(st) } : p)),
    audit: [...x.audit, entry(st, `${PRIVACY_KINDS[/** @type {keyof typeof PRIVACY_KINDS} */ (r.kind)].short} request declined`, reason.trim())],
  }))
  return { ok: true }
}

/**
 * Prepare everything held about the customer, to send them. Closes an open
 * export request.
 *
 * @param {string} id
 * @returns {Result & { data?: object, filename?: string }}
 */
export function exportCustomerData(id) {
  const s = getState()
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  if (isErased(c)) return fail('This customer was erased — there is nothing left to export.')
  const data = customerExport(s, c)
  const at = clockNow()
  updateCustomer(id, (x, st) => ({
    ...x,
    privacyRequests: x.privacyRequests.map((p) => (p.kind === 'export' && p.status === 'open' ? { ...p, status: 'completed', outcome: 'Data sent', closedAt: at, closedBy: actorName(st) } : p)),
    audit: [...x.audit, entry(st, 'Personal data exported')],
  }))
  return { ok: true, data, filename: `${c.name.replace(/[^\w]+/g, '-').toLowerCase()}-${s.workspace.today}.json` }
}

/** @param {string} t */
const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Erase a customer (SDD §13.6): scrub the record and pseudonymise every
 * booking's snapshot of them — names, contact details, answers, notes and the
 * history's mentions of them — while the amounts, dates, payments and policy
 * terms stay for the statutory retention period. Refused while they have a
 * trip still ahead or credit we owe them. Confirmed by typing their name.
 *
 * @param {string} id
 * @param {{ confirm: string, reason: string }} input
 * @returns {Result}
 */
export function eraseCustomer(id, { confirm, reason }) {
  const s = getState()
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  if (isErased(c)) return fail('This customer was already erased.')
  if (s.session.role !== 'Owner admin') return fail('Only the owner can erase a customer.')
  const plan = erasurePlan(s, c)
  if (plan.blockers.length) return fail(plan.blockers[0])
  if (confirm.trim().toLowerCase() !== c.name.trim().toLowerCase()) return fail(`Type ${c.name} exactly, to confirm.`)
  if (!plan.request && reason.trim().length < 5) return fail('There’s no open erasure request — say why you’re erasing them.')

  const at = clockNow()
  const actor = actorName(s)
  const pii = [c.name, c.email, c.phone, ...s.bookings.filter((b) => b.customerId === id).flatMap((b) => [b.contact?.name, b.contact?.email, b.contact?.phone, ...b.guests.map((g) => g.name)])]
    .filter((x) => typeof x === 'string' && x.trim().length >= 3)
  const pattern = pii.length ? new RegExp([...new Set(pii)].map((x) => escape(/** @type {string} */ (x))).sort((a, b) => b.length - a.length).join('|'), 'gi') : null
  const scrub = (/** @type {string | undefined} */ t) => (t && pattern ? t.replace(pattern, '[erased]') : t)
  const ref = plan.request ? `request ${plan.request.id}` : 'no request on file'

  commit((st) => ({
    ...st,
    customers: st.customers.map((x) =>
      x.id === id
        ? {
            ...x,
            name: 'Erased customer',
            email: null,
            phone: null,
            language: 'en',
            tags: [],
            notes: [],
            consents: [],
            erasedAt: at,
            updatedAt: at,
            privacyRequests: x.privacyRequests.map((p) => ({ ...p, note: '', ...(p.status === 'open' && p.kind === 'erasure' ? { status: 'completed', outcome: 'Erased', closedAt: at, closedBy: actor } : {}) })),
            // The record's own history mentions them by name; it goes, and one line says why.
            audit: [{ id: newId('audit'), at, actor, action: `Record erased · ${ref}`, ...(plan.request ? {} : { reason: scrub(reason.trim()) }) }],
          }
        : x,
    ),
    bookings: st.bookings.map((b) => {
      if (b.customerId !== id) return b
      const quoteOpen = b.status === 'quote' && (b.quote?.state === 'draft' || b.quote?.state === 'sent')
      return {
        ...b,
        contact: { name: 'Erased customer', email: null, phone: null },
        guests: b.guests.map((g) => ({ ...g, name: null, answers: {}, erased: true })),
        answers: {},
        notes: '',
        documents: b.documents.map((d) => (d.signedBy ? { ...d, signedBy: 'Erased' } : d)),
        quote: quoteOpen && b.quote ? { ...b.quote, state: 'expired' } : b.quote,
        audit: [
          ...b.audit.map((e) => ({ ...e, action: /** @type {string} */ (scrub(e.action)), ...(e.reason ? { reason: scrub(e.reason) } : {}) })),
          { id: newId('audit'), at, actor, action: quoteOpen ? 'Customer erased · quote withdrawn' : 'Customer erased · details pseudonymised, amounts kept' },
        ],
      }
    }),
    credits: st.credits.map((x) => (x.customerId === id ? { ...x, holder: 'Erased customer' } : x)),
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Connected: the Booking Engine API's customers
--------------------------------------------------------------------------- */

const PATH = '/v2/customers'
const PAGE = 500

/**
 * A customer as the store keeps it. The API has a name, email, phone, company
 * name and one notes field; the console's tags, dated notes, consents and
 * privacy requests have nowhere to live there (`customerProfile`,
 * `customerPrivacy` in api/source.js), so a connected record carries none.
 * An archived customer keeps their place, marked by `archivedAt`.
 *
 * The API's list leaves out the postal code, country and language; only one
 * customer read on their own has them. `detailed` says this record does:
 * until then they're blank because they're not known (`readCustomer`).
 *
 * @param {any} r
 * @param {string} tz
 * @returns {Customer}
 */
export function customerFromApi(r, tz) {
  const createdAt = /** @type {string} */ (apiInstant(r.created_at)) || clockNow()
  // Marketing consent only ever turns on in the API, with when and where (`widget:<id>` from a widget's checkout).
  const consentAt = /** @type {string} */ (apiInstant(r.marketing_consent_at)) || createdAt
  const consentFrom = String(r.marketing_consent_source ?? '')
  const detailed = 'postal_code' in r
  return /** @type {Customer} */ ({
    id: r.id,
    name: r.full_name ?? '',
    email: r.email || null,
    phone: r.phone || null,
    language: detailed ? r.language || 'en' : '',
    postalCode: r.postal_code ?? '',
    country: r.country ?? '',
    detailed,
    tags: [],
    notes: [],
    consents: r.marketing_consent
      ? [{ kind: 'marketing_email', granted: true, at: consentAt, source: consentFrom.startsWith('widget') ? 'checkout' : consentFrom || 'checkout', note: consentFrom.startsWith('widget') ? 'Ticked at a booking widget’s checkout' : '' }]
      : [],
    privacyRequests: [],
    erasedAt: null,
    since: localDate(createdAt, tz),
    firstVia: '',
    createdAt,
    updatedAt: /** @type {string} */ (apiInstant(r.updated_at)) || createdAt,
    audit: [],
    companyName: r.company_name ?? '',
    apiNotes: r.notes ?? '',
    archivedAt: r.status === 'archived' ? /** @type {string} */ (apiInstant(r.archived_at)) || createdAt : null,
  })
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, customers: { status, error } } }))
}

/** @param {Customer} record */
function keepCustomer(record) {
  commit((s) => ({ ...s, customers: s.customers.some((c) => c.id === record.id) ? s.customers.map((c) => (c.id === record.id ? record : c)) : [...s.customers, record] }))
}

/** Every customer, archived ones too, a page at a time — the list has no count. */
export async function loadCustomers() {
  if (!CONNECTED || getState().sync.customers?.status === 'loading') return
  setSync('loading')
  /** @type {any[]} */
  const rows = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await get(PATH, { query: { limit: PAGE, offset } })
    if (!page.ok) return setSync('error', page.error)
    const list = page.data?.customers
    if (!Array.isArray(list)) return setSync('error', 'The booking service sent its customers in a shape this console doesn’t read.')
    rows.push(...list)
    if (list.length < PAGE) break
  }
  commit((s) => ({
    ...s,
    customers: rows.map((r) => customerFromApi(r, s.workspace.timezone)),
    sync: { ...s.sync, customers: { status: 'ready', error: null } },
  }))
}

/**
 * Read one customer in full — the list has no postal code, country or
 * language — when their page or their details are opened.
 *
 * @param {string} id
 * @returns {Promise<Result>}
 */
export async function readCustomer(id) {
  if (!CONNECTED || /** @type {any} */ (find(id))?.detailed) return { ok: true }
  const r = await get(`${PATH}/${id}`)
  if (!r.ok) return fail(r.error)
  keepCustomer(customerFromApi(r.data, getState().workspace.timezone))
  return { ok: true }
}

/**
 * A save the API refused for an address already on file. It says whose only
 * by the address, and every customer is loaded, so look them up.
 *
 * @param {import('./http').HttpFailure} r
 * @param {string} email
 * @param {string | null} id
 * @returns {{ ok: false, error: string, duplicateId?: string }}
 */
function conflict(r, email, id) {
  if (r.code !== 'CUSTOMER_CONFLICT') return { ok: false, error: r.error }
  const twin = getState().customers.find((c) => c.id !== id && c.email && normaliseEmail(c.email) === email)
  return twin ? { ok: false, error: `${email} is already ${twin.name}’s. Open their record instead of making a second one.`, duplicateId: twin.id } : { ok: false, error: r.error }
}

/**
 * Add a customer, or correct their details, in the booking service — the
 * same checks as `saveCustomer`, plus the company name and the notes the API
 * keeps. Bookings still ahead take the new name, email and phone: the API
 * keeps its own copy of them on each booking, which a customer edit doesn't
 * touch, so each is changed in turn.
 *
 * @param {string | null} id
 * @param {{ name: string, email: string, phone: string, companyName?: string, notes?: string, postalCode?: string, country?: string, language?: string }} input
 * @param {string | null} [openedAt]
 * @returns {Promise<Result & { updatedAt?: string, duplicateId?: string, updatedBookings?: string[], warning?: string }>}
 */
export async function saveCustomerOnline(id, input, openedAt = null) {
  const s = getState()
  const current = id ? find(id) : null
  if (id && !current) return fail('This customer no longer exists.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  const name = input.name.trim().replace(/\s+/g, ' ')
  const email = normaliseEmail(input.email)
  const phone = input.phone.trim()
  const companyName = (input.companyName ?? current?.companyName ?? '').trim()
  const notes = (input.notes ?? current?.apiNotes ?? '').trim()
  // Kept by the API since November 2026, for the contacts report: where they live and the language they read.
  const postalCode = (input.postalCode ?? /** @type {any} */ (current)?.postalCode ?? '').trim()
  const country = (input.country ?? /** @type {any} */ (current)?.country ?? '').trim().toUpperCase()
  const language = input.language ?? current?.language ?? 'en'
  if (postalCode.length > 20) return fail('Keep the postal code under 20 characters.')
  if (country && !/^[A-Z]{2}$/.test(country)) return fail('Enter the country as its two-letter code, like US or GB.')
  // The API takes a two-letter code or nothing at all, and nothing leaves the country as it was.
  if (!country && /** @type {any} */ (current)?.country) return fail('A country can’t be cleared once it’s saved. Put it back, or enter another.')
  if (name.length < 2) return fail('Enter their name.')
  if (!EMAIL.test(email)) return fail('Enter an email address — it’s how the customer record is matched.')
  if (phone && phone.replace(/\D/g, '').length < 7) return fail('That phone number looks too short. Include the country code, like +1 941 555 0148.')
  if (notes.length > 2000) return fail('Keep the notes under 2,000 characters.')
  const twin = s.customers.find((c) => c.id !== id && c.email && normaliseEmail(c.email) === email)
  if (twin) return { ok: false, error: `${email} is already ${twin.name}’s. Open their record instead of making a second one.`, duplicateId: twin.id }

  if (!current) {
    const r = await post(PATH, { full_name: name, email, phone: phone || null, company_name: companyName || null, notes: notes || null, postal_code: postalCode || null, country: country || null, ...(input.language ? { language } : {}) })
    if (!r.ok) return conflict(r, email, null)
    const record = customerFromApi(r.data, s.workspace.timezone)
    keepCustomer(record)
    return { ok: true, id: record.id }
  }

  /** @type {Record<string, string>} */
  const body = {}
  if (current.name !== name) body.full_name = name
  if ((current.email ?? '') !== email) body.email = email
  // An empty string clears a phone, a company or the notes; null would be skipped.
  if ((current.phone ?? '') !== phone) body.phone = phone
  if ((current.companyName ?? '') !== companyName) body.company_name = companyName
  if ((current.apiNotes ?? '') !== notes) body.notes = notes
  if ((/** @type {any} */ (current).postalCode ?? '') !== postalCode) body.postal_code = postalCode
  if ((/** @type {any} */ (current).country ?? '') !== country) body.country = country
  if ((current.language ?? 'en') !== language) body.language = language
  if (!Object.keys(body).length) return fail('Nothing has changed.')
  const r = await patch(`${PATH}/${current.id}`, body)
  if (!r.ok) return conflict(r, email, current.id)
  const record = customerFromApi(r.data, s.workspace.timezone)
  keepCustomer(record)

  const contactChanged = 'full_name' in body || 'email' in body || 'phone' in body
  const ahead = contactChanged ? getState().bookings.filter((b) => b.customerId === current.id && b.api && AHEAD.has(b.status) && b.starts_at > s.workspace.now) : []
  if (!ahead.length) return { ok: true, id: current.id, updatedAt: record.updatedAt, updatedBookings: [] }
  const { updateContact } = await import('./liveBookings')
  const results = await Promise.all(ahead.map((b) => updateContact(b.id, { name, email, phone })))
  const missed = ahead.filter((_, i) => !results[i].ok).map((b) => b.id)
  return {
    ok: true,
    id: current.id,
    updatedAt: record.updatedAt,
    updatedBookings: ahead.filter((b) => !missed.includes(b.id)).map((b) => b.id),
    ...(missed.length
      ? { warning: `Saved, but ${listJoin(missed)} still show${missed.length === 1 ? 's' : ''} the old details. Open ${missed.length === 1 ? 'it' : 'them'} and change the guest’s details there.` }
      : {}),
  }
}

/**
 * Archive a customer the business is done with, or bring them back. The API
 * refuses while they have a trip on hold, confirmed or under way. An archived
 * customer can still be booked; they're only left out of the list.
 *
 * @param {string} id
 * @param {boolean} archived
 * @returns {Promise<Result>}
 */
export async function setCustomerArchived(id, archived) {
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  if (Boolean(c.archivedAt) === archived) return fail(archived ? `${c.name} is already archived.` : `${c.name} isn’t archived.`)
  const r = await patch(`${PATH}/${id}`, { status: archived ? 'archived' : 'active' })
  if (!r.ok) {
    const live = r.problem?.live_bookings
    return fail(
      typeof live === 'number'
        ? `${c.name} has ${live} booking${live === 1 ? '' : 's'} on hold, confirmed or under way. Cancel or complete ${live === 1 ? 'it' : 'them'} before archiving.`
        : r.error,
    )
  }
  keepCustomer(customerFromApi(r.data, getState().workspace.timezone))
  return { ok: true }
}

/**
 * Delete a customer added by mistake. Only one nothing refers to: once they
 * have a booking, a quote, a payment or a credit note the API refuses, and
 * archiving is the way.
 *
 * @param {string} id
 * @returns {Promise<Result>}
 */
export async function deleteCustomer(id) {
  const c = find(id)
  if (!c) return fail('This customer no longer exists.')
  const r = await del(`${PATH}/${id}`)
  if (!r.ok) {
    const p = r.problem ?? {}
    const uses = /** @type {[string, string][]} */ ([['bookings', 'booking'], ['quotes', 'quote'], ['payments', 'payment'], ['credit_notes', 'credit note']])
      .filter(([k]) => p[k] > 0)
      .map(([k, word]) => `${p[k]} ${word}${p[k] === 1 ? '' : 's'}`)
    return fail(uses.length ? `${c.name} still has ${listJoin(uses)}. Archive them instead.` : r.error)
  }
  commit((s) => ({ ...s, customers: s.customers.filter((x) => x.id !== id) }))
  return { ok: true }
}

/**
 * Customers already on file who may be the same person — the same phone, or a
 * very similar name — for a warning before a second record is made. The
 * booking service only refuses the same email.
 *
 * @param {{ name: string, email: string, phone: string }} input
 * @returns {Promise<{ id: string, name: string, contact: string, on: string }[]>} Empty when it can't be checked: a warning never stops a save.
 */
export async function possibleTwins({ name, email, phone }) {
  const r = await get(`${PATH}/duplicates`, { query: { full_name: name.trim(), email: email.trim(), phone: phone.trim() } })
  if (!r.ok) return []
  const words = /** @type {Record<string, string>} */ ({ email: 'same email', phone: 'same phone', name: 'similar name' })
  return (r.data?.candidates ?? []).slice(0, 3).map((/** @type {any} */ c) => ({
    id: c.id,
    name: c.full_name ?? '',
    contact: [c.email, c.phone].filter(Boolean).join(' · '),
    on: [c.matched_on].flat().map((/** @type {string} */ m) => words[m] ?? m).join(', '),
  }))
}
