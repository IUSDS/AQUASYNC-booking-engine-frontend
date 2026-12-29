import { clockNow, commit, getState } from './store'
import { get } from './http'
import { CONNECTED, whenLoaded } from './source'
import { money } from '../domain/money'
import { addDays, addMinutes, apiInstant, localDate, zonedInstant } from '../domain/time'
import { lookup, offeringFor, termsFor } from '../domain/bookings'
import { NO_CANCELLATION, NO_DEPOSIT, tierHours, weatherFromTreatment } from '../domain/policy'
import { tripMinutes } from '../domain/experiences'
import { BOOKING_STATUS } from '../domain/status'

/**
 * Bookings and quotes as the Booking Engine API keeps them, read into the
 * console's booking records.
 *
 * The API's booking is leaner than the console's: a party size rather than
 * named guests by age, documents per booking rather than a waiver per guest,
 * and its money as a ledger total (`money.paid_cents`) — the payments and
 * refunds behind it are read when they're shown (`api.ledger`, by
 * api/livePayments.js). What the console has no API source for is left empty, and
 * the screens hide what they can't show (`guestList`, `noShow` in
 * api/source.js). The API's own fields ride along in `api`.
 *
 * A booking's id in the console is its reference (`BK-1004`), so links and
 * headers read as staff say it; `api.id` is the UUID the endpoints take.
 * A quote has no reference, so it gets a short one from its UUID (`Q-B0FBBF`).
 *
 * The list endpoint leaves out price lines; a live trip ahead has its
 * documents and crew read with it, and the rest — price lines, timeline — are
 * read when the booking is opened (`hydrateBooking`).
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 */

const BOOKINGS = '/v2/bookings'
const QUOTES = '/v2/quotes'
const PAGE = 500
const QUOTE_PAGE = 200

/** "2027-08-15T13:00:00+00:00" → the same instant as the calendar writes it, so a booking sits on its departure. */
export const utc = (/** @type {string | null | undefined} */ ts) => (ts ? new Date(/** @type {string} */ (apiInstant(ts))).toISOString() : '')

/** Crew roles arrive lower-case. @param {string} role */
export const roleIn = (role) => role.charAt(0).toUpperCase() + role.slice(1)

/** The API's statuses, and the console's for them. A cancellation's reason says who called it off. */
const STATUS_IN = /** @type {Record<string, Booking['status']>} */ ({ hold: 'held', confirmed: 'confirmed', in_progress: 'in_progress', completed: 'completed' })

/** @param {any} r @returns {Booking['status']} */
function statusIn(r) {
  if (r.status === 'cancelled') return r.cancellation_reason === 'customer_request' ? 'cancelled_by_customer' : 'cancelled_by_operator'
  return STATUS_IN[r.status] ?? 'confirmed'
}

/** The console's status as the API names it. @param {string} status */
export const statusOut = (status) => (status === 'held' ? 'hold' : status.startsWith('cancelled') ? 'cancelled' : status)

/** Why a booking was cancelled, as the API's reasons read. */
export const CANCEL_REASONS = {
  customer_request: 'The customer asked',
  weather: 'Weather',
  operational_issue: 'An operational problem',
  yacht_unavailable: 'The yacht isn’t available',
  schedule_conflict: 'A clash in the schedule',
  duplicate_booking: 'Booked twice',
  other: 'Something else',
}

/** Where a booking came from: the console's channels, else the API's default, staff. @param {string | null | undefined} source */
const channelIn = (source) => (source && ['website', 'widget', 'phone', 'walk_in', 'partner'].includes(source) ? source : 'admin')

/**
 * A price line as the console draws it. A discount or credit is negative in
 * the API and a positive amount the console takes off (`DEDUCTIONS`).
 *
 * @param {any} l
 * @param {string} currency
 */
export function lineFromApi(l, currency) {
  const deduction = l.kind === 'discount' || l.kind === 'credit'
  const quantity = Number(l.quantity ?? 1)
  const unit = l.unit_amount_cents ?? null
  return {
    kind: l.kind ?? 'base',
    label: l.label ?? '',
    detail: quantity !== 1 && unit !== null ? `${quantity} × ${(Math.abs(unit) / 100).toFixed(2)}` : undefined,
    amount: money(deduction ? Math.abs(l.amount_cents ?? 0) : (l.amount_cents ?? 0), currency),
    api: { kind: l.kind ?? 'base', basis: l.basis ?? 'flat', quantity, unit_amount_cents: unit, taxable: l.taxable ?? true, sort_order: l.sort_order ?? 0 },
  }
}

/**
 * A quote's lines from its totals, for a quote the list sent without them.
 *
 * @param {any} q
 * @param {string} currency
 */
function linesFromTotals(q, currency) {
  return [
    ['base', 'Charter', q.subtotal_cents],
    ['addon', 'Add-ons', q.addon_cents],
    ['fee', 'Fees', q.fee_cents],
    ['gratuity', 'Gratuity', q.gratuity_cents],
    ['tax', 'Taxes', q.tax_cents],
    ['discount', 'Discounts', q.discount_cents],
    ['credit', 'Credit', q.credit_cents],
  ]
    .filter(([, , cents]) => cents)
    .map(([kind, label, cents]) => ({ kind: /** @type {string} */ (kind), label: /** @type {string} */ (label), amount: money(Math.abs(/** @type {number} */ (cents)), currency) }))
}

/**
 * The terms a booking or quote was sold on, from the cancellation snapshot the
 * API took — a JSON string on a booking, an object on a quote. Without one
 * (bookings made before snapshots), today's terms for the trip.
 *
 * @param {State} s
 * @param {unknown} raw
 * @param {{ yachtId: string, experienceId: string, depositPolicyId?: string | null, depositType?: string | null, depositRefundable?: boolean | null }} trip
 * @returns {import('../domain/policy').Terms}
 */
export function termsFromApi(s, raw, trip) {
  /** @type {any} */
  let snap = raw
  if (typeof raw === 'string') {
    try {
      snap = JSON.parse(raw)
    } catch {
      snap = null
    }
  }
  if (!snap || typeof snap !== 'object') return fallbackTerms(s, trip)
  const depositId = snap.deposit?.policy_id ?? trip.depositPolicyId ?? null
  const library = s.depositPolicies.find((p) => p.id === depositId)
  const type = snap.deposit?.deposit_type ?? trip.depositType ?? library?.type ?? null
  const cancellation = {
    id: snap.policy_id ?? '',
    name: snap.name ?? 'Cancellation policy',
    version: snap.version ? String(snap.version) : '',
    tiers: (Array.isArray(snap.tiers) ? snap.tiers : [])
      .map((/** @type {any} */ t) => ({ minHours: tierHours(t), refundPercent: Number(t.refund_percent ?? 0), fee: money(t.fee_cents ?? 0), appliesTo: t.applies_to ?? 'total' }))
      .sort((/** @type {{ minHours: number }} */ a, /** @type {{ minHours: number }} */ b) => b.minHours - a.minHours),
    freeRebookDays: 0,
    rebookFee: money(0),
    weatherTreatment: snap.weather_treatment ?? 'full_refund',
  }
  const deposit = type
    ? {
        id: depositId ?? '',
        name: library?.name ?? 'Deposit',
        version: '',
        type,
        percent: library?.percent ?? null,
        amount: library?.amount ?? null,
        stages: [],
        balanceDaysBefore: library?.balanceDaysBefore ?? null,
        refundable: snap.deposit?.is_refundable ?? trip.depositRefundable ?? library?.refundable ?? true,
      }
    : NO_DEPOSIT
  return /** @type {any} */ ({ cancellation, deposit, weather: weatherFromTreatment(cancellation) })
}

/** @param {State} s @param {{ yachtId: string, experienceId: string }} trip */
function fallbackTerms(s, trip) {
  if (offeringFor(s, trip.yachtId, trip.experienceId) || (s.cancellationPolicies.length && s.depositPolicies.length)) {
    try {
      return termsFor(s, trip.yachtId, trip.experienceId)
    } catch {
      // A library without a weather policy: fall through to the neutral terms.
    }
  }
  return /** @type {any} */ ({ cancellation: NO_CANCELLATION, deposit: NO_DEPOSIT, weather: weatherFromTreatment(NO_CANCELLATION) })
}

/**
 * What's due when: the deposit the booking was made with, then the rest by
 * the deposit policy's day — or with the booking when there's no split.
 *
 * @param {{ total: number, deposit: number, currency: string, bookedOn: string, departure: string, balanceDaysBefore: number | null, balanceDueOn?: string | null }} x
 */
function scheduleFor({ total, deposit, currency, bookedOn, departure, balanceDaysBefore, balanceDueOn = null }) {
  if (total <= 0) return []
  if (deposit <= 0 || deposit >= total) return [{ id: 'full', label: 'Full payment', due_date: bookedOn, amount: money(total, currency) }]
  const due = balanceDueOn ?? (balanceDaysBefore === null ? departure : addDays(departure, -balanceDaysBefore))
  return [
    { id: 'deposit', label: 'Deposit', due_date: bookedOn, amount: money(deposit, currency) },
    { id: 'balance', label: 'Balance', due_date: due < bookedOn ? bookedOn : due, amount: money(total - deposit, currency) },
  ]
}

/**
 * The named-guest list the console keeps, for a party the API only counts:
 * the lead guest by name, the rest as places.
 *
 * @param {string} id
 * @param {number} size
 * @param {string} lead
 */
function placesFor(id, size, lead) {
  return Array.from({ length: Math.max(1, size) }, (_, i) => ({ id: `${id}-g${i + 1}`, name: i === 0 ? lead : null, type: /** @type {const} */ ('adult'), waiver: /** @type {const} */ ('awaiting'), answers: {} }))
}

/** The time zone a yacht's trips are told in. @param {State} s @param {string} yachtId @param {string | null} [given] */
const zoneOf = (s, yachtId, given = null) => lookup(s).yachts.get(yachtId)?.timezone ?? given ?? s.workspace.timezone

/**
 * A document on a booking as the console lists it. Nothing in it says how it
 * was signed (a signature in front of staff records an address too), except
 * that one ticked at a widget's checkout is issued already signed, in the same
 * instant. The booking's timeline says it for the rest: see `signedHow`.
 *
 * @param {any} d
 * @param {string} [how] `SIGNED_VIA` (domain/documents.js), where it's known.
 */
export function documentFromApi(d, how = '') {
  return {
    id: d.id,
    name: d.name ?? d.template_code ?? 'Document',
    version: d.template_version ? `v${d.template_version}` : '',
    status: /** @type {string} */ ({ pending: 'awaiting', signed: 'signed', declined: 'declined', voided: 'voided' }[/** @type {string} */ (d.status)] ?? d.status),
    signedAt: apiInstant(d.signed_at) ?? null,
    signedBy: d.signer_name ?? '',
    signedVia: how || (d.signed_at && d.signed_at === d.created_at ? 'checkout' : ''),
    api: {
      code: d.template_code ?? '',
      kind: d.kind ?? '',
      required: Boolean(d.is_required),
      beforeConfirmation: Boolean(d.required_before_confirmation),
      signerEmail: d.signer_email ?? null,
      declinedAt: apiInstant(d.declined_at) ?? null,
      declineReason: d.decline_reason ?? null,
      voidedAt: apiInstant(d.voided_at) ?? null,
      tokenExpiresAt: apiInstant(d.token_expires_at) ?? null,
      verified: d.content_verified ?? null,
      signUrl: d.sign_url ?? null,
      // The signature's evidence, kept for staff: where it was signed from, the browser, and a fingerprint of the wording signed.
      evidence: {
        ip: d.signer_ip ?? null,
        browser: d.signer_user_agent ?? null,
        templateVersion: d.template_version ?? null,
        contentHash: d.content_hash ?? null,
      },
    },
  }
}

/**
 * How each document was signed, from the booking's timeline: in front of
 * staff, from its link, or ticked at a widget's checkout, where the entry says
 * neither.
 *
 * @param {any[]} events
 * @returns {Map<string, string>} By document id.
 */
const signedHow = (events) =>
  new Map(
    events
      .filter((e) => e.event === 'DOCUMENT_SIGNED' && e.metadata?.document_id)
      .map((e) => [e.metadata.document_id, e.metadata.signed_at_dock === true ? 'dock' : e.metadata.signed_at_dock === false ? 'link' : 'checkout']),
  )

/**
 * Documents just read, with how each was signed: from the timeline read beside
 * them, or as the record already had it.
 *
 * @param {ReturnType<typeof documentFromApi>[]} documents
 * @param {Booking | undefined} before
 * @param {Map<string, string>} [how]
 */
const withHow = (documents, before, how = new Map()) => {
  const known = new Map(/** @type {any[]} */ (before?.documents ?? []).map((d) => [d.id, d.signedVia]))
  return documents.map((d) => ({ ...d, signedVia: how.get(d.id) || known.get(d.id) || d.signedVia }))
}

/** A crew assignment as the console keeps it. @param {any} a */
export function assignmentFromApi(a) {
  return {
    id: a.id,
    role: roleIn(a.role ?? 'crew'),
    crewId: a.assignee_id,
    state: a.status,
    at: apiInstant(a.responded_at ?? a.offered_at ?? a.created_at) ?? clockNow(),
    by: '',
    note: a.note ?? null,
  }
}

/** Timeline events in the words the console's history uses. */
const EVENT_WORDS = {
  BOOKING_CREATED: 'Booking created',
  STATUS_CHANGED: 'Status changed',
  BOOKING_EDITED: 'Details edited',
  BOOKING_REPRICED: 'Price changed',
  BOOKING_RESCHEDULED: 'Rescheduled',
  BOOKING_CANCELLED: 'Booking cancelled',
  CREW_ASSIGNED: 'Crew assigned',
  CREW_ACCEPTED: 'Crew accepted',
  CREW_DECLINED: 'Crew declined',
  CREW_RELEASED: 'Crew released',
  CREW_OVERRIDE: 'Confirmed without the crew it needs',
  PAYMENT_RECORDED: 'Payment recorded',
  PAYMENT_VOIDED: 'Payment voided',
  REFUND_RECORDED: 'Refund recorded',
  REFUND_VOIDED: 'Refund voided',
  PAYMENT_REVIEWED: 'Payment checked',
  DOCUMENT_ISSUED: 'Document issued',
  DOCUMENT_SIGNED: 'Document signed',
  DOCUMENT_DECLINED: 'Document declined',
  DOCUMENT_VOIDED: 'Document voided',
}

/** The API's status in the console's words. @param {string | null | undefined} status */
export const statusLabel = (status) => (status ? (BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (STATUS_IN[status] ?? status)] ?? (status === 'cancelled' ? 'Cancelled' : status)) : '')

/**
 * One timeline event as a history entry. Who did it is named when the actor
 * is someone the console knows — staff or crew — and "Staff" otherwise.
 *
 * @param {State} s
 * @param {any} e
 */
function eventFromApi(s, e) {
  const words = EVENT_WORDS[/** @type {keyof typeof EVENT_WORDS} */ (e.event)] ?? String(e.event ?? 'Change').replace(/_/g, ' ').toLowerCase()
  const move = e.event === 'STATUS_CHANGED' && (e.from_status || e.to_status) ? ` · ${statusLabel(e.from_status)} → ${statusLabel(e.to_status)}` : ''
  const actor = e.actor_id ? (s.staff.find((u) => u.id === e.actor_id)?.name ?? lookup(s).crew.get(e.actor_id)?.name ?? 'Staff') : 'System'
  return { id: e.id ?? `${e.event}-${e.occurred_at}`, at: apiInstant(e.occurred_at) ?? clockNow(), actor, action: `${words}${move}`, ...(e.detail ? { reason: String(e.detail) } : {}) }
}

/**
 * A booking from the API as the store keeps it. What a later read adds —
 * price lines, local times, documents, crew, the timeline — is kept from the
 * record it replaces when this read didn't carry it.
 *
 * @param {any} r
 * @param {State} s
 * @param {Booking & { api?: any }} [before]
 * @returns {Booking}
 */
export function bookingFromApi(r, s, before) {
  const id = r.reference ?? r.id
  const yachtId = r.yacht_id ?? before?.yachtId ?? ''
  const experienceId = r.tour_type_id ?? before?.experienceId ?? ''
  const timezone = zoneOf(s, yachtId, r.timezone ?? before?.timezone)
  const currency = r.currency ?? r.money?.currency ?? 'usd'
  const total = r.money?.total_cents ?? r.total_cents ?? 0
  const deposit = r.money?.deposit_due_cents ?? r.deposit_due_cents ?? 0
  const startsAt = utc(r.starts_at)
  const bookedAt = /** @type {string} */ (apiInstant(r.created_at)) || clockNow()
  const terms = termsFromApi(s, r.cancellation_policy_snapshot, { yachtId, experienceId })
  const lines = Array.isArray(r.price_lines) ? r.price_lines.map((/** @type {any} */ l) => lineFromApi(l, currency)) : null
  const contact = { name: r.customer_name ?? '', email: r.customer_email || null, phone: r.customer_phone || null }
  const status = statusIn(r)
  const reason = /** @type {keyof typeof CANCEL_REASONS} */ (r.cancellation_reason)
  return /** @type {Booking} */ ({
    id,
    customerId: r.customer_id,
    contact,
    yachtId,
    experienceId,
    offeringId: r.offering_id ?? before?.offeringId ?? '',
    variantId: null,
    channel: channelIn(r.source),
    status,
    starts_at: startsAt,
    ends_at: utc(r.ends_at),
    timezone,
    bookedAt,
    party: { adults: r.party_size ?? 1, children: 0, infants: 0 },
    guests: before && before.guests.length === r.party_size && before.contact?.name === contact.name ? before.guests : placesFor(id, r.party_size ?? 1, contact.name),
    answers: {},
    notes: r.notes ?? '',
    addons: [],
    custom: [],
    gratuityPercent: 0,
    price: { lines: lines ?? before?.price.lines ?? [], total: money(total, currency), rate: null },
    terms,
    schedule: scheduleFor({
      total,
      deposit,
      currency,
      bookedOn: localDate(bookedAt, timezone),
      departure: startsAt ? localDate(startsAt, timezone) : localDate(bookedAt, timezone),
      balanceDaysBefore: terms.deposit.balanceDaysBefore ?? null,
    }),
    payments: [],
    refunds: [],
    documents: before?.documents ?? [],
    waiversRequired: false,
    documentVersions: {},
    assignments: before?.assignments ?? [],
    resources: [],
    crewOverride: null,
    checkIn: null,
    damageHold: null,
    departedAt: status === 'in_progress' || status === 'completed' ? startsAt : null,
    returnedAt: null,
    quote: null,
    cancellation:
      status === 'cancelled_by_customer' || status === 'cancelled_by_operator'
        ? {
            by: status === 'cancelled_by_customer' ? 'customer' : reason === 'weather' ? 'operator_weather' : 'operator',
            at: apiInstant(r.cancelled_at) ?? bookedAt,
            reason: r.cancellation_note || CANCEL_REASONS[reason] || 'Cancelled',
            daysBefore: Math.max(0, Math.floor((Date.parse(startsAt) - Date.parse(/** @type {string} */ (apiInstant(r.cancelled_at)) || bookedAt)) / 86400000)),
          }
        : null,
    flag: null,
    rebookedFrom: null,
    rebookedTo: null,
    requests: [],
    audit: before?.audit ?? [],
    api: {
      kind: 'booking',
      id: r.id,
      reference: r.reference ?? null,
      availabilityId: r.availability_id ?? null,
      quoteId: r.quote_id ?? null,
      chartermode: r.charter_mode ?? null,
      source: r.source ?? null,
      // A booking a widget made: which widget, and the guest's answers to its questions, as asked then.
      widgetId: r.widget_id ?? null,
      answers: Array.isArray(r.booking_answers)
        ? r.booking_answers
            .map((/** @type {any} */ a) => ({ question: String(a?.question ?? a?.label ?? a?.question_id ?? 'Question'), answer: a?.answer === true ? 'Yes' : a?.answer === false ? 'No' : String(a?.answer ?? '') }))
            .filter((/** @type {{ answer: string }} */ a) => a.answer !== '')
        : [],
      cancellationReason: r.cancellation_reason ?? null,
      money: {
        total,
        deposit,
        paid: r.money?.paid_cents ?? 0,
        balance: r.money?.balance_cents ?? total,
        state: r.money?.payment_state ?? 'unpaid',
        depositSatisfied: r.money?.deposit_satisfied ?? false,
      },
      lines: lines !== null || Boolean(before?.api?.lines),
      documents: before?.api?.documents ?? null,
      crew: before?.api?.crew ?? false,
      timeline: before?.api?.timeline ?? false,
      ledger: before?.api?.ledger ?? null,
    },
  })
}

/** @param {'bookings' | 'quotes'} module @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(module, status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, [module]: { status, error } } }))
}

/**
 * Every page of a list endpoint.
 *
 * @param {string} path
 * @param {string | null} key The list's key, or null for a bare array.
 * @param {number} size
 * @param {Record<string, string>} [filters] Sent with every page.
 * @returns {Promise<{ ok: true, rows: any[] } | { ok: false, error: string }>}
 */
async function readAll(path, key, size, filters = {}) {
  /** @type {any[]} */
  const rows = []
  for (let offset = 0; ; offset += size) {
    const page = await get(path, { query: { ...filters, limit: size, offset } })
    if (!page.ok) return { ok: false, error: page.error }
    const list = key ? page.data?.[key] : page.data
    if (!Array.isArray(list)) return { ok: false, error: 'The booking service sent a list in a shape this console doesn’t read.' }
    rows.push(...list)
    if (list.length < size) return { ok: true, rows }
  }
}

/** Trips still to sail or under way — what the operator acts on, so their documents and crew are read up front. @param {Booking} b @param {string} now */
const ahead = (b, now) => ['held', 'confirmed', 'in_progress'].includes(b.status) && b.ends_at > now

/**
 * A booking's documents and the confirmation gate, as the record keeps them.
 *
 * @param {string} uuid
 */
async function readDocuments(uuid) {
  const r = await get(`${BOOKINGS}/${uuid}/documents`)
  if (!r.ok) return r
  return {
    ok: /** @type {const} */ (true),
    documents: (r.data?.documents ?? []).map((/** @type {any} */ d) => documentFromApi(d)),
    gate: { summary: r.data?.summary ?? null, confirmation: r.data?.confirmation ?? null, checkIn: r.data?.check_in ?? null },
  }
}

/** @param {string} uuid */
async function readCrew(uuid) {
  const r = await get(`/v2/admin/bookings/${uuid}/assignments`)
  if (!r.ok) return r
  return { ok: /** @type {const} */ (true), assignments: (r.data?.assignments ?? []).map(assignmentFromApi) }
}

/**
 * Bookings, a page at a time, with each trip ahead's documents and crew. The
 * yachts and offerings come first: a booking is told in its yacht's zone.
 */
export async function loadBookings() {
  if (!CONNECTED || getState().sync.bookings?.status === 'loading') return
  setSync('bookings', 'loading')
  await whenLoaded(['yachts', 'offerings'])
  const list = await readAll(BOOKINGS, 'bookings', PAGE)
  if (!list.ok) return setSync('bookings', 'error', list.error)
  const s = getState()
  const records = list.rows.map((r) => bookingFromApi(r, s))
  const now = s.workspace.now
  const live = records.filter((b) => ahead(b, now))
  const extras = await Promise.all(live.map((b) => Promise.all([readDocuments(b.api.id), readCrew(b.api.id)])))
  const failed = extras.flat().find((x) => !x.ok)
  if (failed && !failed.ok) return setSync('bookings', 'error', failed.error)
  const byId = new Map(live.map((b, i) => [b.id, extras[i]]))
  commit((st) => ({
    ...st,
    // Quotes are their own module; they share the list.
    bookings: [
      ...st.bookings.filter((b) => b.status === 'quote'),
      ...records.map((b) => {
        const got = byId.get(b.id)
        if (!got) return b
        const [docs, crew] = /** @type {[any, any]} */ (got)
        return { ...b, documents: docs.documents, assignments: crew.assignments, api: { ...b.api, documents: docs.gate, crew: true } }
      }),
    ],
    sync: { ...st.sync, bookings: { status: 'ready', error: null } },
  }))
}

/**
 * Read everything about one booking — the full record with its price lines,
 * its timeline, documents and crew — when it's opened, or after a change.
 *
 * @param {string} id The console id (reference) or the UUID.
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function hydrateBooking(id) {
  const b = getState().bookings.find((x) => x.id === id || x.api?.id === id)
  const uuid = b?.api?.id ?? id
  const [detail, timeline, docs, crew] = await Promise.all([get(`${BOOKINGS}/${uuid}`), get(`${BOOKINGS}/${uuid}/timeline`), readDocuments(uuid), readCrew(uuid)])
  if (!detail.ok) return detail
  commit((st) => {
    const before = st.bookings.find((x) => x.api?.id === detail.data.id)
    const record = bookingFromApi(detail.data, st, before)
    const next = {
      ...record,
      ...(timeline.ok ? { audit: (timeline.data?.timeline ?? []).map((/** @type {any} */ e) => eventFromApi(st, e)).sort((/** @type {any} */ x, /** @type {any} */ y) => x.at.localeCompare(y.at)) } : {}),
      ...(docs.ok ? { documents: withHow(docs.documents, before, signedHow(timeline.ok ? (timeline.data?.timeline ?? []) : [])) } : {}),
      ...(crew.ok ? { assignments: crew.assignments } : {}),
      api: { ...record.api, lines: true, timeline: timeline.ok || record.api.timeline, ...(docs.ok ? { documents: docs.gate } : {}), ...(crew.ok ? { crew: true } : {}) },
    }
    return { ...st, bookings: before ? st.bookings.map((x) => (x === before ? next : x)) : [...st.bookings, next] }
  })
  const missed = [timeline, docs, crew].find((x) => !x.ok)
  return missed && !missed.ok ? { ok: false, error: missed.error } : { ok: true }
}

/**
 * Put one booking the API returned into the store, keeping what was read
 * about it before.
 *
 * @param {any} r
 * @returns {Booking}
 */
export function keepBooking(r) {
  /** @type {Booking | undefined} */
  let kept
  commit((st) => {
    const before = st.bookings.find((x) => x.api?.id === r.id)
    kept = bookingFromApi(r, st, before)
    return { ...st, bookings: before ? st.bookings.map((x) => (x === before ? /** @type {Booking} */ (kept) : x)) : [...st.bookings, /** @type {Booking} */ (kept)] }
  })
  return /** @type {Booking} */ (kept)
}

/** Read a booking's documents again — after one is signed, declined, voided or confirmation was refused. @param {string} id */
export async function refreshDocuments(id) {
  const b = getState().bookings.find((x) => x.id === id)
  if (!b?.api) return { ok: /** @type {const} */ (false), error: 'This booking no longer exists.' }
  const docs = await readDocuments(b.api.id)
  if (!docs.ok) return docs
  commit((st) => ({ ...st, bookings: st.bookings.map((x) => (x.id === id ? { ...x, documents: withHow(docs.documents, x), api: { ...x.api, documents: docs.gate } } : x)) }))
  return { ok: /** @type {const} */ (true) }
}

/** Read a booking's crew again. @param {string} id */
export async function refreshCrew(id) {
  const b = getState().bookings.find((x) => x.id === id)
  if (!b?.api) return { ok: /** @type {const} */ (false), error: 'This booking no longer exists.' }
  const crew = await readCrew(b.api.id)
  if (!crew.ok) return crew
  commit((st) => ({ ...st, bookings: st.bookings.map((x) => (x.id === id ? { ...x, assignments: crew.assignments, api: { ...x.api, crew: true } } : x)) }))
  return { ok: /** @type {const} */ (true) }
}

/* ---------------------------------------------------------------------------
   Quotes
--------------------------------------------------------------------------- */

/** A quote's short reference — the API gives it none. @param {string} uuid */
export const quoteReference = (uuid) => `Q-${uuid.replace(/-/g, '').slice(0, 6).toUpperCase()}`

/**
 * The note on a quote the console makes only to price a staff booking: the API
 * books nothing without a quote, so every phone booking makes one first.
 */
export const BOOKING_QUOTE_NOTE = 'Priced for a staff booking. [console-booking]'

/**
 * The note on a booking made from a quote the API had to price again for the
 * trip's length (`convertQuoteOnline`). It marks its own new quote as used,
 * not the one the customer was sent, so this is what ties the two together.
 *
 * @param {string} reference
 */
export const bookedFromNote = (reference) => `Booked from quote ${reference}.`

/**
 * Whether a quote is an offer to a customer, which the quotes list shows. Two
 * kinds aren't: the console's own, made to price a booking (above), and the
 * ones a booking widget makes each time a guest changes their trip. The API
 * marks both (`source`, `purpose`) and lists staff offers unless asked for
 * more; a backend from before that tells them apart only by the tags in their
 * notes, `[console-booking]` and `[widget-guests …]`, so those are checked too.
 *
 * @param {any} q
 */
const isOffer = (q) => q.source !== 'widget' && (q.purpose ?? 'offer') === 'offer' && !/\[console-booking\]|\[widget-guests /.test(q.notes ?? '')

/** What the quotes list asks for: staff offers, the API's own default since it marks where a quote came from. */
const OFFERS = { source: 'staff', purpose: 'offer' }

/**
 * A quote from the API as a booking record in the `quote` status — how the
 * console has always listed quotes. Its departure time is known when it was
 * priced on a departure the calendar has; a quote priced on a date alone has
 * none until it's booked (`api.time`).
 *
 * @param {any} q
 * @param {State} s
 * @param {Booking & { api?: any }} [before]
 * @param {{ time?: string | null }} [extra] What the console knows that the API didn't keep — the time asked for.
 * @returns {Booking}
 */
export function quoteFromApi(q, s, before, extra = {}) {
  const uuid = String(q.id ?? q.quote_id)
  const id = quoteReference(uuid)
  const offering = s.offerings.find((o) => o.id === q.offering_id)
  const yachtId = offering?.yachtId ?? before?.yachtId ?? ''
  const experienceId = q.tour_type_id ?? offering?.experienceId ?? ''
  const timezone = zoneOf(s, yachtId)
  const currency = q.currency ?? 'usd'
  const slot = q.availability_id ? s.slots.find((x) => x.id === q.availability_id) : null
  const time = slot ? null : (extra.time ?? before?.api?.time ?? null)
  const experience = lookup(s).experiences.get(experienceId)
  // Priced on a date alone, the API keeps the tour's own length whichever variant was asked for: the variant says how long this trip is.
  const minutes = experience && q.variant_id && !q.availability_id ? tripMinutes(experience, q.variant_id) : (q.duration_minutes ?? (experience ? tripMinutes(experience, null) : 240))
  const startsAt = slot?.starts_at ?? zonedInstant(q.trip_date, time ?? '00:00', timezone)
  const createdAt = /** @type {string} */ (apiInstant(q.created_at)) || clockNow()
  const customer = q.customer_id ? lookup(s).customers.get(q.customer_id) : null
  // Booked from: the booking that names it, or the one the service stamped on it when it was converted.
  const booked = s.bookings.find((b) => b.status !== 'quote' && ((b.api?.quoteId && b.api.quoteId === uuid) || (q.booking_id && b.api?.id === q.booking_id) || b.notes?.includes(bookedFromNote(id))))
  const expiresAt = /** @type {string} */ (apiInstant(q.expires_at)) || createdAt
  const lines = Array.isArray(q.lines) ? q.lines.map((/** @type {any} */ l) => lineFromApi(l, currency)) : null
  return /** @type {Booking} */ ({
    id,
    customerId: q.customer_id ?? '',
    contact: customer ? { name: customer.name, email: customer.email, phone: customer.phone } : { name: 'No customer named', email: null, phone: null },
    yachtId,
    experienceId,
    offeringId: q.offering_id ?? '',
    variantId: q.variant_id ?? null,
    channel: 'admin',
    status: 'quote',
    starts_at: startsAt,
    ends_at: slot?.ends_at ?? addMinutes(startsAt, minutes),
    timezone,
    bookedAt: createdAt,
    party: { adults: q.party_size ?? 1, children: 0, infants: 0 },
    guests: placesFor(id, q.party_size ?? 1, customer?.name ?? ''),
    answers: {},
    notes: q.notes ?? '',
    addons: [],
    custom: [],
    gratuityPercent: Number(q.gratuity_percent ?? 0) || 0,
    price: { lines: lines ?? (before?.api?.lines ? before.price.lines : linesFromTotals(q, currency)), total: money(q.total_cents ?? 0, currency), rate: null },
    terms: termsFromApi(s, q.cancellation_policy_snapshot, {
      yachtId,
      experienceId,
      depositPolicyId: q.deposit_policy_id,
      depositType: q.deposit_type,
      depositRefundable: q.deposit_is_refundable,
    }),
    schedule: [],
    payments: [],
    refunds: [],
    documents: [],
    waiversRequired: false,
    documentVersions: {},
    assignments: [],
    resources: [],
    crewOverride: null,
    checkIn: null,
    damageHold: null,
    departedAt: null,
    returnedAt: null,
    quote: {
      state: booked || q.booking_id || q.converted_at ? 'accepted' : q.is_expired || q.status === 'expired' ? 'expired' : 'open',
      version: 1,
      expiresOn: localDate(expiresAt, timezone),
      sentAt: null,
      ...(booked ? { bookingId: booked.id } : {}),
    },
    cancellation: null,
    flag: null,
    rebookedFrom: null,
    rebookedTo: null,
    requests: [],
    audit: [{ id: `${id}-created`, at: createdAt, actor: q.created_by ? (s.staff.find((u) => u.id === q.created_by)?.name ?? 'Staff') : 'Staff', action: 'Quote priced', reason: q.notes || undefined }],
    api: {
      kind: 'quote',
      id: uuid,
      availabilityId: q.availability_id ?? null,
      tripDate: q.trip_date,
      time,
      timeKnown: Boolean(slot) || Boolean(time),
      durationMinutes: minutes,
      // The length the API keeps with the quote, and prices it again at.
      pricedMinutes: q.duration_minutes ?? minutes,
      // What else it was priced on, to ask for the same price again.
      inputs: { variant_id: q.variant_id ?? null, add_ons: q.add_on_selection ?? [], discount_code: q.discount_code ?? null, credit_codes: q.credit_codes ?? [], gratuity_percent: q.gratuity_percent ?? null, pickup_location_id: q.pickup_location_id ?? null },
      expiresAt,
      deposit: q.deposit_due_cents ?? 0,
      balanceDueOn: q.balance_due_on ?? null,
      discountCode: q.discount_code ?? null,
      explain: q.explain_snapshot ?? null,
      lines: lines !== null || Boolean(before?.api?.lines),
    },
  })
}

/** Quotes, newest first, each marked accepted once a booking was made from it. Only offers to a customer: see `isOffer`. */
export async function loadQuotes() {
  if (!CONNECTED || getState().sync.quotes?.status === 'loading') return
  setSync('quotes', 'loading')
  await whenLoaded(['yachts', 'offerings', 'customers', 'bookings', 'departures'])
  const list = await readAll(QUOTES, null, QUOTE_PAGE, OFFERS)
  if (!list.ok) return setSync('quotes', 'error', list.error)
  commit((st) => {
    const before = new Map(st.bookings.filter((b) => b.status === 'quote').map((b) => [b.api?.id, b]))
    return {
      ...st,
      bookings: [...st.bookings.filter((b) => b.status !== 'quote'), ...list.rows.filter(isOffer).map((q) => quoteFromApi(q, st, before.get(q.id ?? q.quote_id)))],
      sync: { ...st.sync, quotes: { status: 'ready', error: null } },
    }
  })
}

/**
 * Keep a quote the API returned.
 *
 * @param {any} q
 * @param {{ time?: string | null }} [extra]
 */
export function keepQuote(q, extra = {}) {
  /** @type {Booking | undefined} */
  let kept
  commit((st) => {
    const before = st.bookings.find((x) => x.api?.id === (q.id ?? q.quote_id))
    kept = quoteFromApi(q, st, before, extra)
    return { ...st, bookings: before ? st.bookings.map((x) => (x === before ? /** @type {Booking} */ (kept) : x)) : [...st.bookings, /** @type {Booking} */ (kept)] }
  })
  return /** @type {Booking} */ (kept)
}

/** Read a quote's lines when it's opened. @param {string} id */
export async function hydrateQuote(id) {
  const b = getState().bookings.find((x) => x.id === id)
  if (!b?.api) return { ok: /** @type {const} */ (false), error: 'This quote no longer exists.' }
  const r = await get(`${QUOTES}/${b.api.id}`)
  if (!r.ok) return r
  keepQuote(r.data)
  return { ok: /** @type {const} */ (true) }
}
