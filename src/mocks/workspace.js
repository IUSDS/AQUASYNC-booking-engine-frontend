import { enquiries, proposalTokens } from './sales'
import { money } from '../domain/money'
import { addDays, addMinutes, formatTime, zonedInstant } from '../domain/time'
import { paymentSchedule } from '../domain/pricing'
import { priceSnapshot, quoteTrip } from '../domain/quote'
import { snapshotTerms } from '../domain/policy'
import { demandFor, requirementsFor } from '../domain/resources'
import { expectedPayouts } from '../domain/payments'
import { API_VERSION, MAX_ATTEMPTS, RETRY_MINUTES, bookingPayload, signatureFor, webhookBody } from '../domain/events'
import { endpointResponse } from './endpoints'
import { departureOn, isOnSlot, outsidePattern, slotKey } from '../domain/slots'
import { tripBuffers, tripMinutes } from '../domain/experiences'
import { CERTIFICATE_KINDS, blankSpecs, occupiedWindow, statusPhrase, yachtBuffers } from '../domain/yachts'
import { resolveFleet } from '../domain/fleetSetup'
import { bookingFlows } from './flows'
import { regionPhotos, widgets } from './widgets'

/**
 * Sample workspace data.
 *
 * Shaped the way the API will send it (SDD §8.1): records reference each other
 * by id, money is `{ amount_cents, currency }`, instants are UTC ISO strings
 * paired with the zone they operate in, and statuses are machine codes. Price
 * lines, payment schedules and audit trails are produced by the same domain
 * functions the screens use, so the sample numbers always reconcile.
 *
 * The seed mirrors the approved prototype's fleet, crew and today's five
 * departures, and adds enough history around them that every booking state the
 * PRD names (§7.3) has at least one real example.
 */

const TZ = 'America/New_York'

export const workspace = {
  company: 'KokomoYachts',
  /** The prototype's fixed "today". Real builds read both from the server. */
  today: '2026-09-11',
  now: zonedInstant('2026-09-11', '08:30', TZ),
  timezone: TZ,
  place: 'Sarasota',
  /** Company defaults a yacht inherits unless it sets its own (Screen 4 "Turnaround"). */
  defaults: { setupMinutes: 15, breakdownMinutes: 15, turnaroundMinutes: 30 },
  /**
   * Schedule generation (SDD §6.3): templates build departures this many days
   * ahead, up to the tenant's ceiling; a checkout hold lasts this long.
   */
  scheduling: { horizonDays: 120, maxHorizonDays: 365, holdMinutes: 15 },
  /** Company settings (PRD Screen 34). Currency is fixed once a booking exists in it. */
  currency: 'USD',
  locale: 'en-US',
  measurement: 'imperial',
  referencePrefix: 'AQ',
  taxDisplay: 'exclusive',
  /** The library policies a new tour type starts from. */
  defaultPolicies: { cancellation: 'standard', deposit: 'deposit-30', weather: 'standard-weather' },
  /** The booking site and widget's look — the tenant layer over the platform theme (PRD §20). */
  branding: { logoText: 'KY', logoImage: null, primary: '#1f4fbf', accent: '#0f9d8a', surface: '#ffffff', font: 'DM Sans', radius: 14, buttonStyle: 'pill' },
  /** Where the booking site lives. */
  domains: {
    subdomain: 'kokomoyachts',
    custom: { host: 'charters.kokomoyachts.example', status: 'pending_dns', addedAt: zonedInstant('2026-09-10', '16:20', TZ), checkedAt: zonedInstant('2026-09-10', '16:21', TZ), issuedAt: null, lastError: 'No CNAME record found yet.' },
  },
  /** Who booking emails come from, and whether the sending domain is proven. */
  email: {
    senderName: 'KokomoYachts',
    fromAddress: 'bookings@kokomoyachts.example',
    replyTo: 'charters@kokomoyachts.example',
    records: { spf: 'verified', dkim: 'verified', dmarc: 'missing' },
  },
  /** The platform plan and what it switches on (PRD Screen 34 "module toggles"). */
  plan: { name: 'Growth', price: money(24900), interval: 'month', renewsOn: '2026-10-01', card: 'Visa ending 4242', seats: 10 },
  modules: { dock: true, damageHolds: true, resources: true, integrations: true },
  /** What heads every document and email (PRD Screen 31 "tenant letterhead"). */
  letterhead: {
    legalName: 'Kokomo Yachts LLC',
    address: '2 Marina Plaza, Suite 4, Sarasota, FL 34236',
    phone: '+1 941 555 0100',
    email: 'charters@kokomoyachts.example',
    website: 'kokomoyachts.example',
    footer: 'USCG-documented vessels · Licensed and insured charter operator in the State of Florida',
  },
}

/**
 * Staff and their access (PRD Screen 34): a role, the fleets they see (every
 * fleet, or some), whether they've set up MFA (mandatory for the owner).
 */
const person = (p) => ({ fleetIds: ['*'], status: 'active', mfa: true, invitedAt: null, invitedBy: null, lastActiveAt: zonedInstant('2026-09-11', '08:00', TZ), ...p })
export const staff = [
  person({ id: 'u-hasnat', name: 'Hasnat Siddiqui', email: 'hasnat@kokomoyachts.example', role: 'Owner admin', lastActiveAt: zonedInstant('2026-09-11', '08:30', TZ) }),
  person({ id: 'u-rachel', name: 'Rachel Moore', email: 'rachel@kokomoyachts.example', role: 'Ops' }),
  person({ id: 'u-omar', name: 'Omar Haddad', email: 'omar@kokomoyachts.example', role: 'Finance', lastActiveAt: zonedInstant('2026-09-10', '17:40', TZ) }),
  person({ id: 'u-tess', name: 'Tess Alvarez', email: 'tess@kokomoyachts.example', role: 'Dock', mfa: false, lastActiveAt: zonedInstant('2026-09-10', '09:45', TZ) }),
  person({ id: 'u-ines', name: 'Inés Duarte', email: 'ines@kokomoyachts.example', role: 'Ops', fleetIds: ['tampa-bay'], lastActiveAt: zonedInstant('2026-09-09', '15:10', TZ) }),
  person({ id: 'u-marco', name: 'Marco Reyes', email: 'marco.reyes@kokomoyachts.example', role: 'Ops', fleetIds: ['tampa-bay'], status: 'invited', mfa: false, lastActiveAt: null, invitedAt: zonedInstant('2026-09-09', '11:00', TZ), invitedBy: 'Hasnat Siddiqui' }),
]

/** API keys for the tenant's own integrations. Shown once; only the prefix is kept. */
export const apiKeys = [
  { id: 'key-website', name: 'Website availability feed', prefix: 'aq_live_7f3c', scopes: ['read'], createdAt: zonedInstant('2026-07-02', '10:00', TZ), createdBy: 'Hasnat Siddiqui', lastUsedAt: zonedInstant('2026-09-11', '08:27', TZ), revokedAt: null },
  { id: 'key-old', name: 'Old booking form', prefix: 'aq_live_1b90', scopes: ['read', 'write'], createdAt: zonedInstant('2026-03-14', '10:00', TZ), createdBy: 'Hasnat Siddiqui', lastUsedAt: zonedInstant('2026-06-30', '19:02', TZ), revokedAt: zonedInstant('2026-07-02', '10:05', TZ) },
]

/** The tenant's own SaaS invoices — never mixed with customer money (SDD §5.8). */
export const invoices = [
  { id: 'inv-2026-09', period: 'September 2026', amount: money(24900), status: 'paid', issuedOn: '2026-09-01', paidOn: '2026-09-01' },
  { id: 'inv-2026-08', period: 'August 2026', amount: money(24900), status: 'paid', issuedOn: '2026-08-01', paidOn: '2026-08-01' },
  { id: 'inv-2026-07', period: 'July 2026', amount: money(24900), status: 'paid', issuedOn: '2026-07-01', paidOn: '2026-07-01' },
]

/** Every change to the company's settings. */
export const settingsAudit = [
  { id: 'sa-1', at: zonedInstant('2026-08-02', '10:00', TZ), actor: 'Hasnat Siddiqui', action: 'Review request email reworded' },
  { id: 'sa-2', at: zonedInstant('2026-09-10', '16:20', TZ), actor: 'Hasnat Siddiqui', action: 'Custom domain charters.kokomoyachts.example added' },
]

/** Email template overrides. Anything not overridden sends the platform's wording. */
export const emailOverrides = [
  {
    key: 'review_request',
    subject: 'How was your day on the water, {{first_name}}?',
    intro: 'Thank you for sailing with us. If you have two minutes, we’d love to hear how it went — every review is read by the captain.',
    updatedAt: zonedInstant('2026-08-02', '10:00', TZ),
    updatedBy: 'Hasnat Siddiqui',
  },
]

/** Quote rules. Prices themselves come from seasons, rate cards, fees and taxes below. */
export const pricingRules = {
  /** Quotes above this total need an owner's approval before they are sent. */
  approvalThreshold: money(1000000),
}

/**
 * The policy library (PRD §11.3 Screen 17). Each policy is versioned: the
 * current terms sit on the record, earlier versions in `history`, and every
 * booking keeps a copy of the version it was sold under.
 */
const published = (/** @type {string} */ date, /** @type {string} */ by = 'Hasnat Siddiqui') => ({
  publishedAt: zonedInstant(date, '09:00', TZ),
  publishedBy: by,
})

export const cancellationPolicies = [
  {
    id: 'standard',
    name: 'Standard charter',
    version: '2.1',
    summary: 'Our usual terms for private charters.',
    tiers: [
      { minHours: 720, refundPercent: 100 },
      { minHours: 168, refundPercent: 50 },
      { minHours: 0, refundPercent: 0 },
    ],
    freeRebookDays: 14,
    rebookFee: money(15000),
    ...published('2026-03-02'),
    history: [
      {
        version: '2.0',
        ...published('2025-11-01'),
        tiers: [
          { minHours: 720, refundPercent: 100 },
          { minHours: 336, refundPercent: 50 },
          { minHours: 0, refundPercent: 0 },
        ],
        freeRebookDays: 14,
        rebookFee: money(15000),
        note: 'Half refund from 30 to 14 days.',
      },
    ],
    audit: [
      { id: 'standard-a1', at: zonedInstant('2025-11-01', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v2.0' },
      { id: 'standard-a2', at: zonedInstant('2026-03-02', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v2.1 · half refund now runs to 7 days', reason: 'Matching what competitors in Sarasota offer.' },
    ],
  },
  {
    id: 'flexible',
    name: 'Flexible shared trip',
    version: '1.3',
    summary: 'For per-seat trips that are easy to resell.',
    tiers: [
      { minHours: 48, refundPercent: 100 },
      { minHours: 24, refundPercent: 50 },
      { minHours: 0, refundPercent: 0 },
    ],
    freeRebookDays: 2,
    rebookFee: money(0),
    ...published('2026-01-15'),
    history: [],
    audit: [{ id: 'flexible-a1', at: zonedInstant('2026-01-15', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.3' }],
  },
  {
    id: 'event',
    name: 'Special event',
    version: '1.0',
    summary: 'Weddings and celebrations, booked months ahead.',
    tiers: [
      { minHours: 2160, refundPercent: 100 },
      { minHours: 720, refundPercent: 50 },
      { minHours: 0, refundPercent: 0 },
    ],
    freeRebookDays: 30,
    rebookFee: money(25000),
    ...published('2026-02-10'),
    history: [],
    audit: [{ id: 'event-a1', at: zonedInstant('2026-02-10', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
].map((p) => ({
  ...p,
  // The API's: a short code, the customer-facing wording, and archiving.
  code: /** @type {string | null} */ (null),
  displayText: '',
  status: 'active',
}))

export const depositPolicies = [
  {
    id: 'deposit-30',
    name: '30% deposit',
    version: '1.0',
    summary: 'The standard split for private charters.',
    type: 'percent', percent: 30, amount: null,
    stages: [],
    balanceDaysBefore: 14,
    refundable: true,
    ...published('2025-11-01'),
    history: [],
    audit: [{ id: 'deposit-30-a1', at: zonedInstant('2025-11-01', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
  {
    id: 'pay-in-full',
    name: 'Paid in full',
    version: '1.0',
    summary: 'Shared trips and anything sold close to departure.',
    type: 'full', percent: null, amount: null,
    stages: [],
    balanceDaysBefore: 0,
    refundable: true,
    ...published('2025-11-01'),
    history: [],
    audit: [{ id: 'pay-in-full-a1', at: zonedInstant('2025-11-01', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
  {
    id: 'event-stages',
    name: 'Event · three instalments',
    version: '1.0',
    summary: 'A quarter to book, a quarter at 90 days, the balance at 30.',
    type: 'percent', percent: 25, amount: null,
    stages: [{ percent: 25, daysBefore: 90 }],
    balanceDaysBefore: 30,
    refundable: false,
    ...published('2026-02-10'),
    history: [],
    audit: [{ id: 'event-stages-a1', at: zonedInstant('2026-02-10', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
  {
    id: 'fixed-500',
    name: '$500 deposit',
    version: '1.0',
    summary: 'A flat deposit for corporate and custom quotes.',
    type: 'fixed', percent: null, amount: money(50000),
    stages: [],
    balanceDaysBefore: 21,
    refundable: true,
    ...published('2026-05-04'),
    history: [],
    audit: [{ id: 'fixed-500-a1', at: zonedInstant('2026-05-04', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
].map((p) => ({ ...p, code: /** @type {string | null} */ (null), status: 'active' }))

export const weatherPolicies = [
  {
    id: 'standard-weather',
    name: 'Standard weather call',
    version: '1.0',
    summary: 'The day-before call for private charters.',
    decisionHours: 24,
    offers: ['full_refund', 'credit', 'reschedule'],
    captainDecides: true,
    ...published('2025-11-01'),
    history: [],
    audit: [{ id: 'standard-weather-a1', at: zonedInstant('2025-11-01', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
  {
    id: 'same-day',
    name: 'Same-day call',
    version: '1.0',
    summary: 'Short shared trips, called on the morning.',
    decisionHours: 3,
    offers: ['full_refund', 'credit', 'reschedule'],
    captainDecides: true,
    ...published('2025-11-01'),
    history: [],
    audit: [{ id: 'same-day-a1', at: zonedInstant('2025-11-01', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
  {
    id: 'event-weather',
    name: 'Events · postpone first',
    version: '1.0',
    summary: 'Celebrations are moved, not refunded.',
    decisionHours: 48,
    offers: ['reschedule', 'credit'],
    captainDecides: false,
    ...published('2026-02-10'),
    history: [],
    audit: [{ id: 'event-weather-a1', at: zonedInstant('2026-02-10', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Published v1.0' }],
  },
]

/**
 * Seasons (PRD §11.3 Screen 14): the Gulf coast year. Base seasons tile the
 * calendar without overlapping; holidays and tarpon season sit on top.
 */
export const seasons = [
  {
    id: 'high', name: 'High season', layer: 'base', tone: 'amber',
    note: 'Snowbirds and spring break. Book-out risk on weekends.',
    ranges: [{ from: '2026-02-01', to: '2026-04-30' }, { from: '2026-12-15', to: '2027-04-30' }],
  },
  {
    id: 'shoulder', name: 'Shoulder', layer: 'base', tone: 'sea',
    note: '',
    ranges: [
      { from: '2026-01-01', to: '2026-01-31' },
      { from: '2026-05-01', to: '2026-06-14' },
      { from: '2026-10-01', to: '2026-12-14' },
      { from: '2027-05-01', to: '2027-06-14' },
    ],
  },
  {
    id: 'low', name: 'Low season', layer: 'base', tone: 'sky',
    note: 'Summer storms and school holidays end. Afternoon trips run short.',
    ranges: [{ from: '2026-06-15', to: '2026-09-30' }, { from: '2027-06-15', to: '2027-09-30' }],
  },
  {
    id: 'holidays', name: 'Holidays', layer: 'overlay', tone: 'coral',
    note: 'Independence Day, Thanksgiving, Christmas to New Year.',
    ranges: [
      { from: '2026-07-03', to: '2026-07-05' },
      { from: '2026-11-26', to: '2026-11-29' },
      { from: '2026-12-24', to: '2027-01-01' },
      { from: '2027-07-02', to: '2027-07-05' },
    ],
  },
  {
    id: 'tarpon', name: 'Tarpon season', layer: 'overlay', tone: 'violet',
    note: 'Species season for the fishing charters.',
    ranges: [{ from: '2026-05-01', to: '2026-07-15' }, { from: '2027-05-01', to: '2027-07-15' }],
  },
].map((x) => ({
  ...x,
  // Connected, the API layers seasons by priority; the sample workspace by base and special period.
  code: /** @type {string | null} */ (null),
  priority: /** @type {number | null} */ (null),
  status: 'active',
  updatedAt: zonedInstant('2025-11-01', '09:00', TZ),
  audit: [{ id: `${x.id}-a1`, at: zonedInstant('2025-11-01', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Season created' }],
}))

const WEEKEND = [6, 0]

/** @param {string} id @param {string} label @param {object} selectors @param {object} price */
const entry = (id, label, selectors, price) => ({
  id, label, seasonId: null, days: null, variantId: null, lead: null, party: null, ...selectors, price,
})
const adjust = (/** @type {number} */ percent) => ({ type: 'adjust', percent })
const set = (/** @type {number} */ cents, basis = 'per_charter') => ({ type: 'set', amount: money(cents), basis, minimumGuests: null })

/**
 * @param {{ id: string, lineage?: string, name: string, version: number, scope: object, status: string,
 *   validFrom: string, validTo: string | null, entries: object[], note?: string, created: string, published?: string | null, extra?: object[] }} c
 */
function card(c) {
  const created = zonedInstant(c.created, '09:30', TZ)
  const published = c.published ? zonedInstant(c.published, '11:00', TZ) : null
  return {
    id: c.id,
    lineage: c.lineage ?? c.id,
    name: c.name,
    version: c.version,
    scope: c.scope,
    status: c.status,
    validFrom: c.validFrom,
    validTo: c.validTo,
    entries: c.entries,
    note: c.note ?? '',
    createdAt: created,
    createdBy: 'Hasnat Siddiqui',
    publishedAt: published,
    publishedBy: published ? 'Hasnat Siddiqui' : null,
    updatedAt: published ?? created,
    audit: [
      { id: `${c.id}-a1`, at: created, actor: 'Hasnat Siddiqui', action: c.version > 1 ? `Version ${c.version} drafted from v${c.version - 1}` : 'Draft created' },
      ...(published ? [{ id: `${c.id}-a2`, at: published, actor: 'Hasnat Siddiqui', action: `Published v${c.version}` }] : []),
      ...(c.extra ?? []),
    ],
  }
}

/**
 * Rate cards (PRD §11.3 Screen 15). Tour-type cards mostly move each yacht's
 * own base rate by a percentage, so one card prices every hull fairly;
 * Serenity's half-day has its own card with set prices. The 2027 half-day
 * card is a draft: next year's prices, not yet in force.
 */
export const rateCards = [
  card({
    id: 'half-day-2026-v1', lineage: 'half-day-2026', name: 'Half-day rates 2026', version: 1,
    scope: { kind: 'experience', id: 'half-day' }, status: 'superseded', validFrom: '2026-01-01', validTo: '2026-12-31',
    created: '2025-10-20', published: '2025-11-01',
    entries: [entry('hd1-weekend', 'Weekend rate', { days: WEEKEND }, adjust(10)), entry('hd1-high', 'High season', { seasonId: 'high' }, adjust(15))],
    extra: [{ id: 'half-day-2026-v1-a3', at: zonedInstant('2026-03-02', '10:00', TZ), actor: 'Hasnat Siddiqui', action: 'Superseded by v2' }],
  }),
  card({
    id: 'half-day-2026-v2', lineage: 'half-day-2026', name: 'Half-day rates 2026', version: 2,
    scope: { kind: 'experience', id: 'half-day' }, status: 'published', validFrom: '2026-01-01', validTo: '2026-12-31',
    created: '2026-02-26', published: '2026-03-02',
    note: 'High season up to +20%, and a separate rate for high-season weekends.',
    entries: [
      entry('hd-weekend', 'Weekend rate', { days: WEEKEND }, adjust(10)),
      entry('hd-high', 'High season', { seasonId: 'high' }, adjust(20)),
      entry('hd-high-weekend', 'High-season weekend', { seasonId: 'high', days: WEEKEND }, adjust(30)),
      entry('hd-holiday', 'Holiday rate', { seasonId: 'holidays' }, adjust(25)),
    ],
  }),
  card({
    id: 'half-day-2027-v1', lineage: 'half-day-2027', name: 'Half-day rates 2027', version: 1,
    scope: { kind: 'experience', id: 'half-day' }, status: 'draft', validFrom: '2027-01-01', validTo: '2027-12-31',
    created: '2026-09-04',
    note: 'Next year’s prices — publish before the January brochure goes out.',
    entries: [
      entry('hd27-weekend', 'Weekend rate', { days: WEEKEND }, adjust(12)),
      entry('hd27-high', 'High season', { seasonId: 'high' }, adjust(22)),
      entry('hd27-high-weekend', 'High-season weekend', { seasonId: 'high', days: WEEKEND }, adjust(34)),
      entry('hd27-holiday', 'Holiday rate', { seasonId: 'holidays' }, adjust(25)),
    ],
  }),
  card({
    id: 'serenity-half-day-2026-v1', name: 'Serenity half-day 2026', version: 1,
    scope: { kind: 'offering', id: 'serenity-half-day' }, status: 'published', validFrom: '2026-01-01', validTo: '2026-12-31',
    created: '2026-03-03', published: '2026-03-04',
    note: 'The flagship sells at set prices rather than the tour type’s percentages.',
    entries: [
      entry('sh-weekend', 'Weekend rate', { days: WEEKEND }, set(225000)),
      entry('sh-high', 'High season', { seasonId: 'high' }, set(245000)),
      entry('sh-high-weekend', 'High-season weekend', { seasonId: 'high', days: WEEKEND }, set(265000)),
      entry('sh-holiday', 'Holiday rate', { seasonId: 'holidays' }, set(270000)),
    ],
  }),
  card({
    id: 'sunset-2026-v1', name: 'Sunset cruise rates 2026', version: 1,
    scope: { kind: 'experience', id: 'sunset' }, status: 'published', validFrom: '2026-01-01', validTo: '2026-12-31',
    created: '2025-10-20', published: '2025-11-01',
    entries: [
      entry('su-weekend', 'Weekend rate', { days: WEEKEND }, adjust(10)),
      entry('su-high', 'High season', { seasonId: 'high' }, adjust(15)),
      entry('su-holiday', 'Holiday rate', { seasonId: 'holidays' }, adjust(25)),
    ],
  }),
  card({
    id: 'coastal-2026-v1', name: 'Coastal escape rates 2026', version: 1,
    scope: { kind: 'experience', id: 'coastal' }, status: 'published', validFrom: '2026-01-01', validTo: '2026-12-31',
    created: '2025-10-20', published: '2025-11-01',
    entries: [
      entry('co-weekend', 'Weekend rate', { days: WEEKEND }, adjust(10)),
      entry('co-high', 'High season', { seasonId: 'high' }, adjust(20)),
      entry('co-six-high', '6 hours in high season', { variantId: 'six', seasonId: 'high' }, adjust(70)),
    ],
  }),
  card({
    id: 'dolphin-2026-v1', name: 'Dolphin adventure rates 2026', version: 1,
    scope: { kind: 'experience', id: 'dolphin' }, status: 'published', validFrom: '2026-01-01', validTo: '2026-12-31',
    created: '2025-10-20', published: '2025-11-01',
    note: 'Shared trip: fill late seats, reward groups.',
    entries: [
      entry('do-weekend', 'Weekend rate', { days: WEEKEND }, adjust(10)),
      entry('do-last-minute', 'Last-minute seats', { lead: { minDays: 0, maxDays: 2 } }, adjust(-15)),
      entry('do-group', 'Group rate', { party: { min: 10, max: null } }, set(8500, 'per_person')),
    ],
  }),
  card({
    id: 'celebration-2026-v1', name: 'Celebration rates 2026', version: 1,
    scope: { kind: 'experience', id: 'celebration' }, status: 'published', validFrom: '2026-01-01', validTo: '2026-12-31',
    created: '2026-02-10', published: '2026-02-10',
    entries: [
      entry('ce-weekend', 'Weekend rate', { days: WEEKEND }, adjust(10)),
      entry('ce-high', 'High season', { seasonId: 'high' }, adjust(15)),
    ],
  }),
]

const ruleAudit = (/** @type {string} */ id, /** @type {string} */ action, date = '2025-11-01') => [
  { id: `${id}-a1`, at: zonedInstant(date, '09:00', TZ), actor: 'Hasnat Siddiqui', action },
]

/** Fee rules (PRD §11.3 Screen 16). */
export const feeRules = [
  {
    id: 'fuel', name: 'Fuel surcharge', line: 'surcharge', calc: 'fixed', percent: null, amount: money(10000), per: 'booking',
    taxable: true, scope: { kind: 'company' }, mode: 'exclusive', validFrom: null, validTo: null, status: 'active',
    note: 'Private charters burn the tank; shared trips have it in the seat price.',
    updatedAt: zonedInstant('2025-11-01', '09:00', TZ), audit: ruleAudit('fuel', 'Fee created'),
  },
  {
    id: 'service', name: 'Service fee', line: 'fee', calc: 'percent', percent: 5, amount: null, per: 'booking',
    taxable: true, scope: { kind: 'company' }, mode: 'any', validFrom: null, validTo: null, status: 'active', note: '',
    updatedAt: zonedInstant('2025-11-01', '09:00', TZ), audit: ruleAudit('service', 'Fee created'),
  },
  {
    id: 'cleanup', name: 'Celebration clean-up', line: 'fee', calc: 'fixed', percent: null, amount: money(15000), per: 'booking',
    taxable: true, scope: { kind: 'experience', ids: ['celebration'] }, mode: 'any', validFrom: null, validTo: null, status: 'paused',
    note: 'Paused while the decorator package includes clean-up.',
    updatedAt: zonedInstant('2026-04-12', '09:00', TZ), audit: [...ruleAudit('cleanup', 'Fee created', '2026-02-10'), { id: 'cleanup-a2', at: zonedInstant('2026-04-12', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Paused', reason: 'Decorator now includes clean-up in their package.' }],
  },
]

/**
 * Tax rules. Sample assumptions for the demonstration workspace — Florida's
 * state rate plus Sarasota County's surtax — not tax advice.
 */
export const taxRules = [
  {
    id: 'fl-state', name: 'Florida sales tax', jurisdiction: 'State of Florida', percent: 6, treatment: 'additive',
    appliesTo: { charter: true, addons: true, fees: true, gratuity: false }, order: 1, compound: false,
    scope: /** @type {import('../domain/charges').RuleScope} */ ({ kind: 'company' }), validFrom: null, validTo: null, status: 'active',
    updatedAt: zonedInstant('2025-11-01', '09:00', TZ), audit: ruleAudit('fl-state', 'Tax created'),
  },
  {
    id: 'sarasota', name: 'Sarasota County surtax', jurisdiction: 'Sarasota County', percent: 1, treatment: 'additive',
    appliesTo: { charter: true, addons: true, fees: true, gratuity: false }, order: 2, compound: false,
    scope: { kind: 'company' }, validFrom: null, validTo: null, status: 'active',
    updatedAt: zonedInstant('2025-11-01', '09:00', TZ), audit: ruleAudit('sarasota', 'Tax created'),
  },
]

/** Discounts (PRD §11.3 Screen 16). */
export const discounts = [
  {
    id: 'weekday10', code: 'WEEKDAY10', name: 'Weekday saver', calc: 'percent', percent: 10, amount: null,
    validFrom: '2026-01-01', validTo: '2026-12-31', days: [1, 2, 3, 4], minLeadDays: null,
    usageLimit: 200, perCustomerLimit: 1, scope: { kind: 'company' }, stacks: false, status: 'active',
    note: 'Mon–Thu departures. One use per customer.',
    updatedAt: zonedInstant('2026-01-02', '09:00', TZ), audit: ruleAudit('weekday10', 'Discount created', '2026-01-02'),
  },
  {
    id: 'early-bird', code: null, name: 'Early-bird saving', calc: 'percent', percent: 5, amount: null,
    validFrom: '2026-01-01', validTo: null, days: null, minLeadDays: 90,
    usageLimit: null, perCustomerLimit: null, scope: { kind: 'experience', ids: ['half-day', 'coastal', 'celebration'] }, stacks: true, status: 'active',
    note: 'Applied automatically when a private charter is booked 90 days or more ahead.',
    updatedAt: zonedInstant('2026-01-02', '09:00', TZ), audit: ruleAudit('early-bird', 'Discount created', '2026-01-02'),
  },
  {
    id: 'corp250', code: 'CORP250', name: 'Corporate partner', calc: 'fixed', percent: null, amount: money(25000),
    validFrom: '2026-03-01', validTo: '2026-12-31', days: null, minLeadDays: null,
    usageLimit: 20, perCustomerLimit: null, scope: { kind: 'experience', ids: ['celebration', 'half-day'] }, stacks: true, status: 'paused',
    note: 'For the Lido Key hotel concierge desks. Paused until the new agreement is signed.',
    updatedAt: zonedInstant('2026-08-15', '09:00', TZ), audit: [...ruleAudit('corp250', 'Discount created', '2026-03-01'), { id: 'corp250-a2', at: zonedInstant('2026-08-15', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Paused', reason: 'Partner agreement up for renewal.' }],
  },
]

/** Credit notes and gift certificates. */
export const credits = [
  {
    id: 'gc-demo-100', code: 'GC-DEMO-100', kind: 'gift_certificate', customerId: null, holder: 'Bearer',
    amount: money(10000), issuedOn: '2026-06-01', expiresOn: '2027-06-01', reason: 'Sold at the Sarasota boat show', sourceBookingId: null,
    status: 'active', redemptions: [],
    audit: [{ id: 'gc-demo-100-a1', at: zonedInstant('2026-06-01', '12:00', TZ), actor: 'Rachel Moore', action: 'Gift certificate issued · $100' }],
  },
  {
    id: 'cr-goodwill-hannah', code: 'CR-GW-2041', kind: 'credit_note', customerId: 'c-hannah', holder: 'Hannah Kim',
    amount: money(20000), issuedOn: '2026-07-14', expiresOn: '2027-07-14', reason: 'Goodwill — engine trouble cut her July trip short',
    sourceBookingId: null, status: 'active',
    redemptions: [],
    audit: [{ id: 'cr-gw-a1', at: zonedInstant('2026-07-14', '16:20', TZ), actor: 'Hasnat Siddiqui', action: 'Credit note issued · $200', reason: 'Engine trouble cut the July trip short.' }],
  },
  {
    id: 'gc-mothers-day', code: 'GC-4417', kind: 'gift_certificate', customerId: null, holder: 'Bearer',
    amount: money(50000), issuedOn: '2026-05-01', expiresOn: '2027-05-01', reason: 'Mother’s Day gift, bought online', sourceBookingId: null,
    status: 'active',
    redemptions: [],
    audit: [{ id: 'gc-4417-a1', at: zonedInstant('2026-05-01', '09:14', TZ), actor: 'System', action: 'Gift certificate bought online · $500' }],
  },
]

const SET_UP = zonedInstant('2025-11-01', '09:00', TZ)
/** A reference record's bookkeeping, as the API returns it: archived, never deleted. */
const reference = { status: 'active', archivedAt: /** @type {string | null} */ (null), createdAt: SET_UP, updatedAt: SET_UP }

/**
 * Regions (SDD §4.1): where the boats operate. A region carries the zone its
 * fleets' departures are shown in, and a default point for sunset when a
 * marina has none.
 */
export const regions = [
  { id: 'gulf-coast', name: 'Florida Gulf Coast', timezone: /** @type {string | null} */ (TZ), coordinates: /** @type {{ lat: number, lng: number } | null} */ ({ lat: 27.3364, lng: -82.5307 }), status: 'active', createdAt: SET_UP, updatedAt: SET_UP },
]

/**
 * Marinas: where the boats are kept. A marina's position is what sunset-anchored
 * schedules are worked out for (SDD §5.3.3). `photo` names a picture of the
 * place from `LOCATION_PHOTOS` — the API keeps none, so it's the sample's own.
 */
export const marinas = [
  { id: 'marina-jack', name: 'Marina Jack, Sarasota', regionId: /** @type {string | null} */ ('gulf-coast'), coordinates: /** @type {{ lat: number, lng: number } | null} */ ({ lat: 27.3336, lng: -82.5446 }), photo: /** @type {string | null} */ ('marina-sarasota'), ...reference },
  { id: 'vinoy', name: 'Vinoy Marina, St. Petersburg', regionId: 'gulf-coast', coordinates: { lat: 27.7747, lng: -82.6263 }, photo: 'st-petersburg', ...reference },
]

/**
 * Pickup points (SDD §5.9): where guests can be met — the marina, or a hotel
 * dock along the bay — with what a pickup there adds to the price and how
 * long the boat takes to get there. Archived rather than deleted — the API's
 * active flag.
 */
export const pickups = [
  { id: 'marina-jack-dock', name: 'Marina Jack, dock B', regionId: /** @type {string | null} */ ('gulf-coast'), address: '2 Marina Plaza, Sarasota, FL 34236', coordinates: /** @type {{ lat: number, lng: number } | null} */ ({ lat: 27.3364, lng: -82.5458 }), surcharge: money(0), travelMinutes: 0, status: 'active', createdAt: SET_UP, updatedAt: SET_UP },
  { id: 'ritz-dock', name: 'Ritz-Carlton beach dock', regionId: 'gulf-coast', address: '1111 Ritz-Carlton Dr, Sarasota, FL 34236', coordinates: { lat: 27.3289, lng: -82.547 }, surcharge: money(4500), travelMinutes: 15, status: 'active', createdAt: SET_UP, updatedAt: SET_UP },
  { id: 'longboat-dock', name: 'Longboat Key public dock', regionId: 'gulf-coast', address: '', coordinates: null, surcharge: money(7500), travelMinutes: 25, status: 'archived', createdAt: SET_UP, updatedAt: SET_UP },
]

/**
 * Fleets group yachts and give them their region and home marina (PRD §11.3
 * Screen 3) — and through those, the zone and the sunset point. A yacht
 * overrides the marina or zone only when it differs.
 */
export const fleets = [
  { id: 'sarasota', name: 'Sarasota Bay', code: /** @type {string | null} */ ('SRQ'), regionId: /** @type {string | null} */ ('gulf-coast'), homeMarinaId: /** @type {string | null} */ ('marina-jack'), operatingSeasonId: /** @type {string | null} */ (null), ...reference },
  { id: 'tampa-bay', name: 'Tampa Bay', code: 'TPA', regionId: 'gulf-coast', homeMarinaId: 'vinoy', operatingSeasonId: null, ...reference },
]

/** @param {string} id @param {string} name @param {string | null} hullType @param {string | null} propulsion @param {number} displayOrder */
const category = (id, name, hullType, propulsion, displayOrder) => ({ id, name, slug: /** @type {string | null} */ (id), hullType, propulsion, displayOrder, icon: /** @type {string | null} */ (null), ...reference })

/** What kind of boat each yacht is (SDD §4.2). Experiences say which they can run on. */
export const yachtCategories = [
  category('catamaran', 'Catamaran', 'catamaran', null, 0),
  category('motor-yacht', 'Motor yacht', 'monohull', 'power', 1),
  category('sailing-catamaran', 'Sailing catamaran', 'catamaran', 'sail', 2),
  category('sailing-yacht', 'Sailing yacht', 'monohull', 'sail', 3),
  category('power-catamaran', 'Power catamaran', 'catamaran', 'power', 4),
  category('sportfish', 'Sportfish', 'monohull', 'power', 5),
]

/** @param {string} id @param {string} name @param {string} group */
const amenity = (id, name, group) => ({ id, name, group: /** @type {string | null} */ (group), icon: /** @type {string | null} */ (null), filterable: true, ...reference })

/**
 * The tenant's amenity vocabulary (SDD §4.5) — yachts pick from it (Screen 4
 * "Amenities"), and the booking site filters on it. Grouped the API's way.
 */
export const amenityVocabulary = [
  amenity('air-conditioning', 'Air conditioning', 'comfort'),
  amenity('shade', 'Shaded seating', 'comfort'),
  amenity('shower', 'Freshwater deck shower', 'comfort'),
  amenity('bluetooth', 'Bluetooth audio', 'entertainment'),
  amenity('wifi', 'Wi-Fi', 'entertainment'),
  amenity('swim-platform', 'Swim platform', 'water_toys'),
  amenity('paddleboards', 'Paddleboards', 'water_toys'),
  amenity('snorkel', 'Snorkel sets', 'water_toys'),
  amenity('float', 'Floating mat', 'water_toys'),
  amenity('life-raft', 'Life raft', 'safety'),
  amenity('refrigerator', 'Refrigerator', 'galley'),
  amenity('ice-maker', 'Ice maker', 'galley'),
  amenity('grill', 'Grill', 'galley'),
  amenity('drinking-water', 'Drinking water', 'galley'),
  amenity('boarding-assist', 'Accessible boarding assistance', 'accessibility'),
]

/** @param {string} id @param {string} file @param {string} category @param {string} caption @param {string} alt @param {boolean} [hero] */
const photo = (id, file, category, caption, alt, hero = false) => ({ id, file, url: /** @type {string | null} */ (null), src: /** @type {string | null} */ (null), category, caption, alt, hero })

/**
 * A certificate as the API keeps it (SDD §7.4). Issued a year before it
 * expires; the three the PRD requires are mandatory, so an expired one blocks
 * publishing.
 *
 * @param {string} id @param {string} kind @param {string} reference @param {string} issuer @param {string} expires
 */
const cert = (id, kind, reference, issuer, expires) => ({
  id, kind, reference, issuer,
  mandatory: Boolean(CERTIFICATE_KINDS[/** @type {keyof typeof CERTIFICATE_KINDS} */ (kind)]?.mandatory),
  issuedOn: /** @type {string | null} */ (addDays(expires, -365)),
  expires: /** @type {string | null} */ (expires),
  file: /** @type {{ name: string, type: string, size: number, url?: string | null } | null | undefined} */ (null),
  createdAt: zonedInstant(addDays(expires, -365), '09:00', TZ),
})

export const yachts = [
  {
    id: 'serenity',
    name: 'Serenity',
    slug: /** @type {string | null} */ ('serenity'),
    fleetId: 'sarasota',
    categoryId: 'catamaran',
    hullId: 'LGC65014K526',
    registration: 'FL 4471 RS',
    regionId: /** @type {string | null} */ (null),
    homeMarinaId: /** @type {string | null} */ (null),
    timezoneOverride: null,
    capacityMax: /** @type {number | null} */ (null),
    status: 'active',
    specs: {
      ...blankSpecs(),
      lengthFt: 65, beamFt: 33, draftFt: 5.1,
      builder: 'Lagoon', model: '65', year: 2022,
      engineMake: 'Volvo Penta D4', engineCount: 2, horsepower: 600, cruiseKnots: 9, maxKnots: 12, fuel: 'Diesel',
      cabins: 3, heads: 2,
      insuredCapacity: 22, certifiedCapacity: 25, minCrew: 1, lifeJacketsAdult: 26, lifeJacketsChild: 8,
      fuelPolicy: 'included',
      petsAllowed: false, smokingAllowed: false,
      accessibility: 'Wide boarding ramp and crew-assisted boarding. No wheelchair access below deck.',
      description: 'A 65-foot Lagoon with room to spread out — a shaded flybridge with the best view on the bay, a wide aft deck for lunch at anchor, and twin swim steps straight into the water. Three air-conditioned cabins if anyone needs a break from the sun.',
      guidelines: 'Arrive 15 minutes before departure. Bring sunscreen, a towel and a light layer for the ride home. Coolers are welcome; glass bottles stay in the galley.',
    },
    media: [
      photo('serenity-1', 'catamaran-calm', 'Exterior', 'Serenity at anchor', 'A white sailing catamaran at anchor on calm blue water off a sandbar', true),
      photo('serenity-2', 'yacht-interior', 'Interior', 'Main salon and galley', 'A yacht salon with cream sofas, wood cabinetry and wide windows onto the sea'),
      photo('serenity-3', 'yacht-dining', 'Deck', 'Lunch on the aft deck', 'Friends sharing lunch and wine at a table on deck'),
      photo('serenity-4', 'dolphins', 'Experience', 'Dolphins in Sarasota Bay', 'Two dolphins swimming side by side in clear water'),
    ],
    amenities: [
      { amenityId: 'air-conditioning', quantity: null, note: 'Salon and cabins' },
      { amenityId: 'shade', quantity: null, note: 'Flybridge bimini' },
      { amenityId: 'bluetooth', quantity: null, note: '' },
      { amenityId: 'swim-platform', quantity: null, note: 'Twin sugar-scoop steps' },
      { amenityId: 'paddleboards', quantity: 2, note: '' },
      { amenityId: 'refrigerator', quantity: null, note: '' },
      { amenityId: 'drinking-water', quantity: null, note: '' },
      { amenityId: 'boarding-assist', quantity: null, note: '' },
    ],
    certificates: [
      cert('serenity-reg', 'registration', 'FL 4471 RS', 'Florida HSMV', '2027-06-30'),
      cert('serenity-ins', 'insurance', 'MM-22-88410', 'Markel Marine', '2027-03-31'),
      cert('serenity-ins-2025', 'insurance', 'MM-21-88410', 'Markel Marine', '2026-03-31'),
      cert('serenity-srv', 'survey', 'GCS-2025-114', 'Gulf Coast Surveyors', '2027-01-15'),
      cert('serenity-coi', 'coi', 'COI 1187734', 'US Coast Guard', '2027-08-01'),
    ],
    crewRequirements: [
      { role: 'Captain', count: 1, aboveGuests: null },
      { role: 'Mate', count: 1, aboveGuests: 12 },
    ],
    requireQualification: true,
    turnaround: { setupMinutes: null, breakdownMinutes: null, turnaroundMinutes: null },
    audit: [
      { id: 'serenity-a1', at: zonedInstant('2025-11-02', '09:20', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Active' },
    ],
  },
  {
    id: 'sea-breeze',
    name: 'Sea Breeze',
    slug: /** @type {string | null} */ ('sea-breeze'),
    fleetId: 'tampa-bay',
    categoryId: 'motor-yacht',
    hullId: 'PRD54022J021',
    registration: 'FL 2208 SB',
    regionId: /** @type {string | null} */ (null),
    homeMarinaId: /** @type {string | null} */ (null),
    timezoneOverride: null,
    capacityMax: /** @type {number | null} */ (null),
    status: 'active',
    specs: {
      ...blankSpecs(),
      lengthFt: 54, beamFt: 16, draftFt: 3.6,
      builder: 'Pardo', model: '54', year: 2021,
      engineMake: 'Volvo Penta IPS 800', engineCount: 2, horsepower: 1200, cruiseKnots: 28, maxKnots: 36, fuel: 'Diesel',
      cabins: 2, heads: 1,
      insuredCapacity: 12, certifiedCapacity: 14, minCrew: 1, lifeJacketsAdult: 14, lifeJacketsChild: 4,
      fuelPolicy: 'metered',
      petsAllowed: true, smokingAllowed: false,
      accessibility: 'Stepped boarding from the dock. Not suitable for wheelchairs.',
      description: 'A fast, sleek Pardo 54 that gets you down the coast and out to the beaches quickly. A big sun pad on the bow, a shaded cockpit table for six, and a swim platform for stops along the way.',
      guidelines: 'Arrive 15 minutes before departure. Soft-soled shoes only on deck. The ride can be brisk at speed — hats with a strap stay on.',
    },
    media: [
      photo('sea-breeze-1', 'motor-yacht-aerial', 'Exterior', 'Sea Breeze under way', 'A white motor yacht seen from above, cutting across turquoise water', true),
      photo('sea-breeze-2', 'yacht-interior', 'Interior', 'Salon', 'A yacht salon with cream sofas and a wood galley'),
      photo('sea-breeze-3', 'yacht-dining', 'Deck', 'Cockpit dining', 'Friends at a table on deck with wine and bread'),
    ],
    amenities: [
      { amenityId: 'air-conditioning', quantity: null, note: '' },
      { amenityId: 'bluetooth', quantity: null, note: '' },
      { amenityId: 'swim-platform', quantity: null, note: 'Hydraulic platform' },
      { amenityId: 'float', quantity: 1, note: '' },
      { amenityId: 'refrigerator', quantity: null, note: '' },
      { amenityId: 'ice-maker', quantity: null, note: '' },
    ],
    certificates: [
      cert('sea-breeze-reg', 'registration', 'FL 2208 SB', 'Florida HSMV', '2027-02-28'),
      cert('sea-breeze-ins', 'insurance', 'MM-21-60132', 'Markel Marine', '2027-01-31'),
      cert('sea-breeze-srv', 'survey', 'GCS-2024-087', 'Gulf Coast Surveyors', '2026-09-30'),
    ],
    crewRequirements: [{ role: 'Captain', count: 1, aboveGuests: null }],
    requireQualification: true,
    turnaround: { setupMinutes: null, breakdownMinutes: null, turnaroundMinutes: null },
    audit: [
      { id: 'sea-breeze-a1', at: zonedInstant('2025-11-02', '09:24', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Active' },
    ],
  },
  {
    id: 'azure',
    name: 'Azure',
    slug: /** @type {string | null} */ ('azure'),
    fleetId: 'sarasota',
    categoryId: 'motor-yacht',
    hullId: 'ABS52019F819',
    registration: 'FL 3390 AZ',
    regionId: /** @type {string | null} */ (null),
    homeMarinaId: /** @type {string | null} */ (null),
    timezoneOverride: null,
    capacityMax: /** @type {number | null} */ (null),
    status: 'maintenance',
    specs: {
      ...blankSpecs(),
      lengthFt: 52, beamFt: 15, draftFt: 3.9,
      builder: 'Absolute', model: '52 Fly', year: 2019,
      engineMake: 'Volvo Penta IPS 600', engineCount: 2, horsepower: 870, cruiseKnots: 24, maxKnots: 31, fuel: 'Diesel',
      cabins: 3, heads: 2,
      insuredCapacity: 12, certifiedCapacity: 12, minCrew: 1, lifeJacketsAdult: 14, lifeJacketsChild: 4,
      fuelPolicy: 'included',
      petsAllowed: false, smokingAllowed: false,
      accessibility: '',
    },
    media: [
      photo('azure-1', 'motor-yacht-turquoise', 'Exterior', 'Azure at anchor', 'A white motor yacht at anchor on clear turquoise water', true),
      photo('azure-3', 'motor-yacht', 'Exterior', 'Off the keys', 'A white motor yacht at anchor off a wooded shore'),
      photo('azure-2', 'yacht-interior', 'Interior', 'Salon and galley', 'A yacht salon with wood cabinetry and sea views'),
    ],
    amenities: [
      { amenityId: 'air-conditioning', quantity: null, note: '' },
      { amenityId: 'bluetooth', quantity: null, note: '' },
      { amenityId: 'swim-platform', quantity: null, note: '' },
      { amenityId: 'snorkel', quantity: 6, note: '' },
      { amenityId: 'refrigerator', quantity: null, note: '' },
    ],
    certificates: [
      cert('azure-reg', 'registration', 'FL 3390 AZ', 'Florida HSMV', '2027-05-31'),
      cert('azure-ins', 'insurance', 'CH-19-44871', 'Chubb Marine', '2026-11-05'),
      cert('azure-srv', 'survey', 'GCS-2025-032', 'Gulf Coast Surveyors', '2027-04-30'),
    ],
    crewRequirements: [{ role: 'Captain', count: 1, aboveGuests: null }],
    requireQualification: true,
    turnaround: { setupMinutes: null, breakdownMinutes: null, turnaroundMinutes: null },
    audit: [
      { id: 'azure-a1', at: zonedInstant('2025-11-02', '09:27', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Active' },
      { id: 'azure-a2', at: zonedInstant('2026-09-09', '11:58', TZ), actor: 'Rachel Moore', action: 'Status changed · Active → Maintenance', reason: 'Injector fault found at inspection — engine service Sep 11–14.' },
    ],
  },
  {
    id: 'wanderlust',
    name: 'Wanderlust',
    slug: /** @type {string | null} */ ('wanderlust'),
    fleetId: 'sarasota',
    categoryId: 'sailing-catamaran',
    hullId: 'BLI42023C114',
    registration: 'FL 5127 WL',
    regionId: /** @type {string | null} */ (null),
    homeMarinaId: /** @type {string | null} */ (null),
    timezoneOverride: null,
    capacityMax: /** @type {number | null} */ (null),
    status: 'active',
    specs: {
      ...blankSpecs(),
      lengthFt: 42, beamFt: 23, draftFt: 3.7,
      builder: 'Bali', model: '4.2', year: 2023,
      engineMake: 'Yanmar', engineCount: 2, horsepower: 90, cruiseKnots: 7, maxKnots: 9, fuel: 'Diesel',
      cabins: 4, heads: 4,
      insuredCapacity: 12, certifiedCapacity: 12, minCrew: 1, lifeJacketsAdult: 14, lifeJacketsChild: 6,
      fuelPolicy: 'included',
      petsAllowed: false, smokingAllowed: false,
      accessibility: 'Level boarding from the finger pier.',
      description: 'A Bali 4.2 sailing catamaran — steady underfoot, with a forward cockpit for watching the sunset and a big open saloon that joins the aft deck. The quiet way to see the bay.',
      guidelines: 'Arrive 15 minutes before departure. Bring a layer: evenings under sail get cool. Soft shoes or bare feet on deck.',
    },
    media: [
      photo('wanderlust-2', 'catamaran', 'Exterior', 'At anchor', 'A white sailing catamaran at anchor in turquoise water beside a wooded shore', true),
      photo('wanderlust-1', 'sunset-sailing', 'Experience', 'Golden hour on the bay', 'A sailing yacht lit by the setting sun on calm water'),
    ],
    amenities: [
      { amenityId: 'shade', quantity: null, note: '' },
      { amenityId: 'bluetooth', quantity: null, note: '' },
      { amenityId: 'swim-platform', quantity: null, note: '' },
      { amenityId: 'paddleboards', quantity: 1, note: '' },
      { amenityId: 'refrigerator', quantity: null, note: '' },
    ],
    certificates: [
      cert('wanderlust-reg', 'registration', 'FL 5127 WL', 'Florida HSMV', '2027-09-30'),
      cert('wanderlust-ins', 'insurance', 'MM-23-10457', 'Markel Marine', '2027-05-31'),
      cert('wanderlust-srv', 'survey', 'GCS-2025-201', 'Gulf Coast Surveyors', '2027-02-28'),
    ],
    crewRequirements: [{ role: 'Captain', count: 1, aboveGuests: null }],
    requireQualification: true,
    // Sails are furled and flaked between charters — the company's 30 minutes isn't enough.
    turnaround: { setupMinutes: null, breakdownMinutes: null, turnaroundMinutes: 45 },
    audit: [
      { id: 'wanderlust-a1', at: zonedInstant('2026-03-14', '10:05', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Active' },
    ],
  },
  {
    id: 'halcyon',
    name: 'Halcyon',
    slug: /** @type {string | null} */ ('halcyon'),
    fleetId: 'tampa-bay',
    categoryId: 'power-catamaran',
    hullId: '',
    registration: 'FL 9012 HC',
    regionId: /** @type {string | null} */ (null),
    homeMarinaId: /** @type {string | null} */ (null),
    timezoneOverride: null,
    capacityMax: /** @type {number | null} */ (null),
    status: 'draft',
    specs: {
      ...blankSpecs(),
      lengthFt: 44, beamFt: 20, draftFt: 3.2,
      builder: 'Aquila', model: '44', year: 2024,
      engineMake: 'Yamaha outboards', engineCount: 2, horsepower: 600, cruiseKnots: 22, maxKnots: 30, fuel: 'Gasoline',
      cabins: 2, heads: 2,
      insuredCapacity: 0, certifiedCapacity: 16, minCrew: 1, lifeJacketsAdult: 18, lifeJacketsChild: 6,
      fuelPolicy: null,
      petsAllowed: false, smokingAllowed: false,
      accessibility: '',
    },
    media: [],
    amenities: [
      { amenityId: 'shade', quantity: null, note: '' },
      { amenityId: 'bluetooth', quantity: null, note: '' },
    ],
    certificates: [
      cert('halcyon-reg', 'registration', 'FL 9012 HC', 'Florida HSMV', '2027-08-31'),
      cert('halcyon-srv', 'survey', 'GCS-2026-155', 'Gulf Coast Surveyors', '2027-07-31'),
    ],
    crewRequirements: [{ role: 'Captain', count: 1, aboveGuests: null }],
    requireQualification: true,
    turnaround: { setupMinutes: null, breakdownMinutes: null, turnaroundMinutes: null },
    audit: [
      { id: 'halcyon-a1', at: zonedInstant('2026-09-03', '16:40', TZ), actor: 'Hasnat Siddiqui', action: 'Draft profile created' },
    ],
  },
]

const QUESTIONS = {
  dietary: { id: 'dietary', label: 'Dietary requirements', type: 'text', perGuest: true, required: false },
  occasion: {
    id: 'occasion',
    label: 'Are you celebrating anything?',
    type: 'choice',
    options: ['Nothing in particular', 'Birthday', 'Anniversary', 'Proposal', 'Wedding', 'Corporate'],
    perGuest: false,
    required: false,
  },
  emergency: { id: 'emergency', label: 'Emergency contact (name and phone)', type: 'text', perGuest: false, required: true },
  swimmers: { id: 'swimmers', label: 'Will anyone be swimming?', type: 'yes_no', perGuest: false, required: false },
}

/** @param {string} id @param {string} label @param {number} minutes @param {object} [extra] */
const variant = (id, label, minutes, extra = {}) => ({
  id, label, durationMinutes: minutes, startFrom: null, startTo: null, priceModifierPercent: 0, minGuests: null, ...extra,
})

/**
 * An add-on offered on a tour type, on its terms there: a price, a cap per
 * booking or a notice of its own (null keeps the add-on's), and whether it's
 * required or ticked to start with. A required add-on is always ticked.
 *
 * @param {string} addonId
 * @param {{ priceOverride?: import('../domain/money').Money, required?: boolean, preselected?: boolean }} [extra]
 */
const offer = (addonId, extra = {}) => ({
  addonId,
  priceOverride: extra.priceOverride ?? null,
  required: extra.required ?? false,
  preselected: extra.required ?? extra.preselected ?? false,
  maxQuantity: /** @type {number | null} */ (null),
  leadMinutes: /** @type {number | null} */ (null),
})

const BOTH_DOCUMENTS = { agreement: true, waiver: true, briefing: true }

/**
 * Tour types (SDD §3.5, PRD §11.3 Screens 6–7). Each is defined once for the
 * company and offered on the yachts it suits. Two are drafts, so the publish
 * checklist and the offering matrix's "not eligible" cells have real examples.
 */
export const experiences = [
  {
    id: 'half-day',
    name: 'Private half-day charter',
    family: 'half_day',
    status: 'published',
    basis: 'per_charter', minimumGuests: null, defaultCapacity: 12, defaultPrice: money(190000), cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    durationMinutes: 240,
    variants: [
      variant('morning', 'Morning', 240, { startFrom: '08:00', startTo: '10:30' }),
      variant('afternoon', 'Afternoon', 240, { startFrom: '13:00', startTo: '15:30', priceModifierPercent: 10 }),
    ],
    mode: 'exclusive', setupMinutes: null, breakdownMinutes: null, minTurnaroundMinutes: null,
    crewRequirements: [],
    summary: 'Four hours on the bay — just your party and the crew.',
    description: 'The whole yacht for four hours. Cruise Sarasota Bay, anchor off Lido Key for a swim and a paddle, and set your own pace — your captain shapes the day around you.',
    itinerary: 'Board at the marina · cruise the bay · swim and paddle stop off Lido Key · return along the keys.',
    media: [photo('half-day-1', 'catamaran', 'Experience', 'At anchor off Lido Key', 'A white sailing catamaran at anchor in turquoise water', true)],
    addons: [offer('paddleboards'), offer('efoil'), offer('picnic'), offer('champagne'), offer('photographer'), offer('extra-hour')],
    resourceRequirements: [],
    damageHold: null,
    documents: BOTH_DOCUMENTS,
    questions: [QUESTIONS.dietary, QUESTIONS.occasion, QUESTIONS.emergency, QUESTIONS.swimmers],
    bookingWindowDays: 180, cutoffMinutes: 1440, onlineBooking: true,
    eligibleCategoryIds: /** @type {string[]} */ ([]), minAge: null, safetyNotes: '',
    audit: [{ id: 'half-day-a1', at: zonedInstant('2025-11-01', '15:10', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Published' }],
  },
  {
    id: 'sunset',
    name: 'Sunset cruise',
    family: 'sunset',
    status: 'published',
    basis: 'per_charter', minimumGuests: null, defaultCapacity: 12, defaultPrice: money(180000), cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    durationMinutes: 120,
    variants: [],
    mode: 'exclusive', setupMinutes: null, breakdownMinutes: null, minTurnaroundMinutes: null,
    crewRequirements: [],
    summary: 'Two golden hours on the water as the sun goes down.',
    description: 'Leave the dock in the late-afternoon light and watch the sun set over the Gulf with a drink in hand. Private for your party, with a captain who knows the best spot on the night.',
    itinerary: 'Board an hour before sunset · cruise to Big Pass · sunset at anchor · return under the lights.',
    media: [photo('sunset-1', 'sunset-sailing', 'Experience', 'Sunset over the Gulf', 'A sailing yacht lit by the setting sun on calm water', true)],
    addons: [offer('champagne'), offer('photographer')],
    resourceRequirements: [],
    damageHold: null,
    documents: BOTH_DOCUMENTS,
    questions: [QUESTIONS.dietary, QUESTIONS.occasion, QUESTIONS.emergency],
    bookingWindowDays: 120, cutoffMinutes: 240, onlineBooking: true,
    eligibleCategoryIds: /** @type {string[]} */ ([]), minAge: null, safetyNotes: '',
    audit: [{ id: 'sunset-a1', at: zonedInstant('2025-11-01', '15:14', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Published' }],
  },
  {
    id: 'coastal',
    name: 'Coastal escape',
    family: 'private_charter',
    status: 'published',
    basis: 'per_charter', minimumGuests: null, defaultCapacity: 12, defaultPrice: money(160000), cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    durationMinutes: 240,
    variants: [variant('four', '4 hours', 240), variant('six', '6 hours', 360, { priceModifierPercent: 45 })],
    mode: 'exclusive', setupMinutes: null, breakdownMinutes: null, minTurnaroundMinutes: null,
    crewRequirements: [],
    summary: 'Private hours along the Gulf coast, with beach stops on the way.',
    description: 'Head out along the barrier islands with room to explore — beach stops, dolphins, lunch at anchor. The day adapts to the weather and to your group.',
    itinerary: 'Depart the marina · Shell Key · lunch at anchor · Fort De Soto · return.',
    media: [photo('coastal-1', 'motor-yacht', 'Experience', 'Along the coast', 'A white motor yacht on turquoise water off a green shoreline', true)],
    addons: [offer('paddleboards'), offer('efoil'), offer('picnic'), offer('photographer'), offer('extra-hour')],
    resourceRequirements: [],
    damageHold: money(30000),
    documents: BOTH_DOCUMENTS,
    questions: [QUESTIONS.dietary, QUESTIONS.emergency, QUESTIONS.swimmers],
    bookingWindowDays: 180, cutoffMinutes: 1440, onlineBooking: true,
    eligibleCategoryIds: /** @type {string[]} */ ([]), minAge: null, safetyNotes: '',
    audit: [{ id: 'coastal-a1', at: zonedInstant('2025-11-01', '15:20', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Published' }],
  },
  {
    id: 'dolphin',
    name: 'Dolphin adventure',
    family: 'shared_tour',
    status: 'published',
    basis: 'per_person', minimumGuests: null, defaultCapacity: 20, defaultPrice: money(9500), cancellationPolicyId: 'flexible', depositPolicyId: 'pay-in-full', weatherPolicyId: 'same-day',
    durationMinutes: 120,
    variants: [],
    mode: 'shared', setupMinutes: null, breakdownMinutes: null, minTurnaroundMinutes: null,
    crewRequirements: [],
    summary: 'A shared two-hour trip to find Sarasota Bay’s dolphins.',
    description: 'Join a small group aboard for two hours on the bay looking for bottlenose dolphins, manatees and wading birds. Your captain narrates the wildlife along the way.',
    itinerary: 'Board at Marina Jack · New Pass · dolphin grounds off Longboat Key · return.',
    media: [photo('dolphin-1', 'dolphins', 'Experience', 'Bottlenose dolphins', 'Two dolphins swimming side by side in clear water', true)],
    addons: [],
    resourceRequirements: [],
    damageHold: null,
    documents: BOTH_DOCUMENTS,
    questions: [QUESTIONS.emergency, QUESTIONS.swimmers],
    bookingWindowDays: 90, cutoffMinutes: 120, onlineBooking: true,
    eligibleCategoryIds: /** @type {string[]} */ ([]), minAge: null,
    safetyNotes: 'Children under 12 wear a life jacket on deck at all times.',
    audit: [{ id: 'dolphin-a1', at: zonedInstant('2025-11-01', '15:26', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Published' }],
  },
  {
    id: 'celebration',
    name: 'Celebration charter',
    family: 'private_charter',
    status: 'published',
    basis: 'per_charter', minimumGuests: null, defaultCapacity: 12, defaultPrice: money(240000), cancellationPolicyId: 'event', depositPolicyId: 'event-stages', weatherPolicyId: 'event-weather',
    durationMinutes: 180,
    variants: [],
    mode: 'exclusive', setupMinutes: 45, breakdownMinutes: 30, minTurnaroundMinutes: null,
    crewRequirements: [{ role: 'Host', count: 1, aboveGuests: null, aboveMinutes: null }],
    summary: 'Three private hours for birthdays, anniversaries and proposals.',
    description: 'A private charter set up for your occasion — decorations, a toast, and a crew who knows when to disappear. Ceremonies are welcome; we plan the details with you beforehand.',
    itinerary: 'Board with your guests · celebration cruise · toast at anchor · return.',
    media: [photo('celebration-1', 'yacht-dining', 'Experience', 'A toast on deck', 'Friends sharing lunch and wine at a table on deck', true)],
    addons: [offer('champagne', { priceOverride: money(10000) }), offer('photographer'), offer('picnic')],
    resourceRequirements: [{ resourceId: 'guest-slip', quantity: 1, per: 'booking', mandatory: true }],
    damageHold: money(50000),
    documents: BOTH_DOCUMENTS,
    questions: [QUESTIONS.dietary, QUESTIONS.occasion, QUESTIONS.emergency],
    bookingWindowDays: 365, cutoffMinutes: 4320, onlineBooking: false,
    eligibleCategoryIds: /** @type {string[]} */ ([]), minAge: null, safetyNotes: '',
    audit: [{ id: 'celebration-a1', at: zonedInstant('2026-02-10', '11:02', TZ), actor: 'Hasnat Siddiqui', action: 'Published · Draft → Published' }],
  },
  {
    id: 'island-day',
    name: 'Full-day island escape',
    family: 'full_day',
    status: 'draft',
    basis: 'per_charter', minimumGuests: null, defaultCapacity: 12, defaultPrice: money(360000), cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    durationMinutes: 480,
    variants: [variant('six', '6 hours', 360), variant('eight', '8 hours', 480, { priceModifierPercent: 25 })],
    mode: 'exclusive', setupMinutes: null, breakdownMinutes: null, minTurnaroundMinutes: 60,
    crewRequirements: [{ role: 'Mate', count: 1, aboveGuests: null, aboveMinutes: null }],
    summary: 'A whole day out to the islands, with lunch aboard.',
    description: '',
    itinerary: 'Depart early · Egmont Key · lunch at anchor · afternoon snorkel · back by sunset.',
    media: [],
    addons: [offer('picnic', { required: true }), offer('paddleboards'), offer('photographer')],
    resourceRequirements: [{ resourceId: 'tender', quantity: 1, per: 'booking', mandatory: true }],
    damageHold: money(50000),
    documents: BOTH_DOCUMENTS,
    questions: [QUESTIONS.dietary, QUESTIONS.emergency, QUESTIONS.swimmers],
    bookingWindowDays: 180, cutoffMinutes: 2880, onlineBooking: true,
    eligibleCategoryIds: /** @type {string[]} */ ([]), minAge: null, safetyNotes: '',
    audit: [{ id: 'island-day-a1', at: zonedInstant('2026-09-02', '10:15', TZ), actor: 'Hasnat Siddiqui', action: 'Draft created from the Full-day charter family' }],
  },
  {
    id: 'inshore-fishing',
    name: 'Inshore fishing trip',
    family: 'fishing',
    status: 'draft',
    basis: 'per_charter', minimumGuests: null, defaultCapacity: 6, defaultPrice: money(85000), cancellationPolicyId: 'standard', depositPolicyId: 'deposit-30', weatherPolicyId: 'standard-weather',
    durationMinutes: 240,
    variants: [
      variant('inshore', 'Inshore · 4 hours', 240, { startFrom: '06:00', startTo: '09:00' }),
      variant('nearshore', 'Nearshore · 6 hours', 360, { startFrom: '05:30', startTo: '08:00', priceModifierPercent: 45 }),
    ],
    mode: 'exclusive', setupMinutes: 20, breakdownMinutes: 30, minTurnaroundMinutes: null,
    crewRequirements: [{ role: 'Mate', count: 1, aboveGuests: null, aboveMinutes: 300 }],
    summary: 'Snook, redfish and trout on the grass flats and mangroves.',
    description: 'Light-tackle fishing on the bay’s grass flats and mangrove edges with a captain who reads the tides. Rods, tackle and live bait are aboard; bring a hat and patience.',
    itinerary: 'Early start · bait up at the marina · the flats · mangrove edges · back mid-morning.',
    media: [],
    addons: [offer('photographer')],
    resourceRequirements: [{ resourceId: 'tackle', quantity: 1, per: 'guest', mandatory: true }],
    damageHold: null,
    documents: BOTH_DOCUMENTS,
    questions: [
      QUESTIONS.emergency,
      { id: 'licence', label: 'Fishing licence', type: 'choice', options: ['I have one', 'Please arrange one', 'Not sure'], perGuest: true, required: true },
    ],
    bookingWindowDays: 90, cutoffMinutes: 720, onlineBooking: true,
    eligibleCategoryIds: ['sportfish', 'motor-yacht'], minAge: 6, safetyNotes: 'Closed-toe shoes on deck.',
    audit: [{ id: 'inshore-fishing-a1', at: zonedInstant('2026-09-08', '14:30', TZ), actor: 'Hasnat Siddiqui', action: 'Draft created from the Fishing charter family' }],
  },
]

/**
 * @param {string} id @param {string} yachtId @param {string} experienceId
 * @param {object} [extra] Anything this pairing sets for itself.
 */
const offering = (id, yachtId, experienceId, extra = {}) => ({
  id, yachtId, experienceId,
  status: 'active',
  capacityOverride: null, priceOverride: null, minParty: null, maxParty: null,
  crewOverrides: [], resourceRequirements: null, departurePoint: null, season: null,
  headline: '', description: '', media: [],
  cancellationPolicyId: null, depositPolicyId: null,
  audit: [{ id: `${id}-a1`, at: zonedInstant('2025-11-02', '09:40', TZ), actor: 'Hasnat Siddiqui', action: 'Activated · Draft → Active' }],
  ...extra,
})

/**
 * Offerings — which yacht runs which experience (SDD §3.6). An override is set
 * only where this pairing differs from its tour type: Serenity seats more,
 * Wanderlust's sunset sail runs only in season, Azure's coastal trip is paused.
 */
export const offerings = [
  offering('serenity-half-day', 'serenity', 'half-day', { capacityOverride: 22, priceOverride: money(205000) }),
  offering('serenity-sunset', 'serenity', 'sunset', { capacityOverride: 20 }),
  offering('serenity-dolphin', 'serenity', 'dolphin'),
  offering('serenity-celebration', 'serenity', 'celebration', { capacityOverride: 22, priceOverride: money(260000) }),
  offering('sea-breeze-coastal', 'sea-breeze', 'coastal'),
  offering('sea-breeze-half-day', 'sea-breeze', 'half-day'),
  offering('sea-breeze-celebration', 'sea-breeze', 'celebration'),
  offering('azure-half-day', 'azure', 'half-day', { priceOverride: money(195000) }),
  offering('azure-coastal', 'azure', 'coastal', {
    status: 'paused',
    priceOverride: money(165000),
    audit: [
      { id: 'azure-coastal-a1', at: zonedInstant('2025-11-02', '09:40', TZ), actor: 'Hasnat Siddiqui', action: 'Activated · Draft → Active' },
      { id: 'azure-coastal-a2', at: zonedInstant('2026-08-28', '16:05', TZ), actor: 'Hasnat Siddiqui', action: 'Paused · Active → Paused', reason: 'Sea Breeze covers the coastal route this season.' },
    ],
  }),
  offering('wanderlust-sunset', 'wanderlust', 'sunset', {
    priceOverride: money(135000),
    season: { from: '03-01', to: '11-30' },
    headline: 'Sunset under sail',
    description: 'The engines go quiet and the sails go up for the last hour of light — the most peaceful way to see the sun go down.',
  }),
  offering('wanderlust-half-day', 'wanderlust', 'half-day', { priceOverride: money(170000) }),
  offering('sea-breeze-inshore-fishing', 'sea-breeze', 'inshore-fishing', {
    status: 'draft',
    audit: [{ id: 'sea-breeze-inshore-fishing-a1', at: zonedInstant('2026-09-08', '14:36', TZ), actor: 'Hasnat Siddiqui', action: 'Draft offering created' }],
  }),
]

/**
 * The add-on catalog (SDD §5.9): extras defined once and offered on the tour
 * types they suit. The quantities bound what one booking may buy — stock is
 * the resource's, which an add-on points at. Only an active add-on sells.
 *
 * @param {{ id: string, name: string, category: string, price: import('../domain/money').Money, leadMinutes: number, maxQuantity: number, description?: string, basis?: string, resourceId?: string | null, unitsPer?: number, extendsMinutes?: number, sortOrder?: number, status?: string }} a
 */
const addon = (a) => ({
  description: '',
  basis: 'flat',
  taxable: true,
  minQuantity: 1,
  extendsMinutes: 0,
  resourceId: /** @type {string | null} */ (null),
  unitsPer: 1,
  sortOrder: 0,
  status: 'active',
  ...a,
  createdAt: SET_UP,
  updatedAt: SET_UP,
})

export const addons = [
  addon({ id: 'paddleboards', name: 'Paddleboard package', category: 'water_toys', price: money(8000), leadMinutes: 0, maxQuantity: 4, resourceId: 'paddleboards', unitsPer: 2, description: '2 boards per package', sortOrder: 1 }),
  addon({ id: 'efoil', name: 'E-foil session', category: 'water_toys', price: money(25000), leadMinutes: 1440, maxQuantity: 4, resourceId: 'efoils', description: 'One e-foil with an instructor for an hour', sortOrder: 2 }),
  addon({ id: 'picnic', name: 'Coastal picnic', category: 'food_beverage', price: money(15000), leadMinutes: 1440, maxQuantity: 1, sortOrder: 3 }),
  addon({ id: 'champagne', name: 'Champagne toast', category: 'food_beverage', price: money(12000), leadMinutes: 1440, maxQuantity: 2, sortOrder: 4 }),
  addon({ id: 'photographer', name: 'On-board photographer', category: 'services', price: money(45000), leadMinutes: 4320, maxQuantity: 1, sortOrder: 5 }),
  addon({ id: 'extra-hour', name: 'Extra hour', category: 'time', price: money(35000), leadMinutes: 0, maxQuantity: 1, extendsMinutes: 60, sortOrder: 6 }),
  addon({ id: 'snorkel', name: 'Snorkel kit', category: 'water_toys', price: money(2500), leadMinutes: 0, maxQuantity: 12, basis: 'flat', status: 'draft', description: 'Mask, snorkel and fins, sanitised between trips.', sortOrder: 7 }),
]

/**
 * Customers (SDD §3.11, PRD Screen 30): one durable record per person who
 * books, matched on email. Consents are a history — each grant or withdrawal
 * with when, where and who — and the latest per kind is what holds. Notes are
 * internal, tags are free text.
 */
const customer = (p) => {
  const created = zonedInstant(p.since, '10:00', TZ)
  return {
    language: 'en',
    tags: [],
    notes: [],
    consents: [],
    privacyRequests: [],
    erasedAt: null,
    ...p,
    createdAt: created,
    updatedAt: created,
    audit: [{ id: `${p.id}-a1`, at: created, actor: 'System', action: `Customer record created · ${p.firstVia}` }],
  }
}

/** A consent record: granted or withdrawn, and how we know. */
const consent = (id, kind, granted, date, time, source, by = 'Customer', note = '') => ({
  id: `${id}-${kind}-${date}`,
  kind,
  granted,
  at: zonedInstant(date, time, TZ),
  source,
  by,
  note,
})

export const customers = [
  customer({
    id: 'c-charlotte', name: 'Charlotte Williams', email: 'charlotte.williams@example.com', phone: '+1 941 555 0148',
    since: '2026-07-20', firstVia: 'website booking AQ-1048',
    tags: ['VIP', 'Anniversary'],
    notes: [
      { id: 'c-charlotte-n1', at: zonedInstant('2026-07-21', '09:15', TZ), by: 'Rachel Moore', text: 'Celebrates their anniversary every September. Prefers Serenity and a stop at Lido Key.' },
    ],
    consents: [consent('c-charlotte', 'marketing_email', true, '2026-07-20', '18:40', 'checkout'), consent('c-charlotte', 'photo_release', true, '2026-07-20', '18:40', 'checkout')],
  }),
  customer({
    id: 'c-michael', name: 'Michael Anderson', email: 'm.anderson@example.com', phone: '+1 727 555 0162',
    since: '2026-08-14', firstVia: 'phone booking AQ-1049', tags: ['Local'],
    consents: [consent('c-michael', 'marketing_email', false, '2026-08-14', '11:20', 'phone', 'Rachel Moore', 'Declined when asked on the call')],
  }),
  customer({
    id: 'c-olivia', name: 'Olivia Thompson', email: 'olivia.t@example.com', phone: '+1 941 555 0177',
    since: '2026-08-20', firstVia: 'booking widget AQ-1050',
    consents: [
      consent('c-olivia', 'marketing_email', true, '2026-08-20', '18:40', 'checkout'),
      consent('c-olivia', 'marketing_email', false, '2026-09-02', '07:12', 'unsubscribe'),
    ],
  }),
  customer({
    id: 'c-david', name: 'David Chen', email: 'david.chen@example.com', phone: '+1 813 555 0120',
    since: '2026-08-05', firstVia: 'website booking AQ-1051', tags: ['Corporate'],
    notes: [
      { id: 'c-david-n1', at: zonedInstant('2026-08-06', '14:02', TZ), by: 'Hasnat Siddiqui', text: 'Books team events for Chen & Partners. Receipts to accounts@chenpartners.example.' },
    ],
    consents: [consent('c-david', 'marketing_email', true, '2026-08-05', '18:40', 'checkout'), consent('c-david', 'photo_release', false, '2026-08-05', '18:40', 'checkout')],
  }),
  customer({
    id: 'c-sophia', name: 'Sophia Martinez', email: 'sophia.martinez@example.com', phone: '+1 941 555 0199', language: 'es',
    since: '2026-09-01', firstVia: 'phone quote AQ-1047', tags: ['Birthday event'],
  }),
  customer({
    id: 'c-emily', name: 'Emily Parker', email: 'emily.parker@example.com', phone: '+1 941 555 0105',
    since: '2026-08-02', firstVia: 'website booking AQ-1041',
    consents: [consent('c-emily', 'marketing_email', true, '2026-08-02', '18:40', 'checkout'), consent('c-emily', 'marketing_sms', true, '2026-08-02', '18:40', 'checkout')],
  }),
  customer({
    id: 'c-noah', name: 'Noah Bennett', email: 'noah.bennett@example.com', phone: '+1 727 555 0131',
    since: '2026-08-10', firstVia: 'website booking AQ-1044',
    consents: [consent('c-noah', 'marketing_email', true, '2026-08-10', '18:40', 'checkout')],
    privacyRequests: [
      { id: 'pr-noah-1', kind: 'erasure', via: 'email', receivedOn: '2026-09-04', dueOn: '2026-10-04', status: 'open', note: 'Asked by email after cancelling: “please delete everything you hold about me.”', loggedBy: 'Rachel Moore', closedAt: null, closedBy: null, outcome: null },
    ],
  }),
  customer({
    id: 'c-ava', name: 'Ava Robinson', email: 'ava.robinson@example.com', phone: '+1 941 555 0183',
    since: '2026-08-01', firstVia: 'booking widget AQ-1045',
  }),
  customer({
    id: 'c-liam', name: 'Liam O’Connor', email: 'liam.oconnor@example.com', phone: '+1 813 555 0114',
    since: '2026-08-12', firstVia: 'phone booking AQ-1046',
  }),
  customer({
    id: 'c-grace', name: 'Grace Lee', email: 'grace.lee@example.com', phone: '+1 941 555 0156',
    since: '2026-09-02', firstVia: 'website booking AQ-1053', tags: ['Family'],
    consents: [consent('c-grace', 'marketing_email', true, '2026-09-02', '18:40', 'checkout')],
  }),
  customer({
    id: 'c-hannah', name: 'Hannah Kim', email: 'hannah.kim@example.com', phone: '+1 941 555 0172',
    since: '2026-08-18', firstVia: 'website booking AQ-1054',
  }),
  customer({
    id: 'c-isabella', name: 'Isabella Garcia', email: 'isabella.garcia@example.com', phone: '+1 941 555 0190',
    since: '2026-09-09', firstVia: 'phone quote AQ-1055', tags: ['Wedding'],
  }),
  customer({
    id: 'c-lucas', name: 'Lucas Wright', email: 'lucas.wright@example.com', phone: '+1 727 555 0145',
    since: '2026-08-25', firstVia: 'website quote AQ-1056',
  }),
  customer({
    id: 'c-mia', name: 'Mia Johnson', email: 'mia.johnson@example.com', phone: '+1 941 555 0167',
    since: '2026-08-01', firstVia: 'website booking AQ-1057',
  }),
  customer({
    id: 'c-benjamin', name: 'Benjamin Scott', email: 'ben.scott@example.com', phone: '+1 813 555 0138',
    since: '2026-09-07', firstVia: 'phone booking AQ-1058',
  }),
]

/** A certificate on file. @param {string} kind @param {string} number @param {string} issuer @param {string} issuedOn @param {string} expiresOn */
const licence = (kind, number, issuer, issuedOn, expiresOn) => ({ id: `${kind}-${number.slice(-4)}`, kind, number, issuer, issuedOn, expiresOn })
const USCG = 'U.S. Coast Guard NMC'
const RED_CROSS = 'American Red Cross'

/**
 * @param {{ id: string, name: string, roles: string[], employment: string, joined: string,
 *   email: string, phone: string, maxDailyHours?: number, certificates: object[],
 *   qualifications: { yachtId: string, priority: number }[], notes?: string, status?: string }} p
 */
const crewMember = (p) => ({
  status: 'active',
  maxDailyHours: 12,
  notes: '',
  photo: /** @type {string | null} */ (null),
  ...p,
  updatedAt: zonedInstant(p.joined, '09:00', TZ),
  audit: [{ id: `${p.id}-a1`, at: zonedInstant(p.joined, '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Added to the crew roster' }],
})

/**
 * The crew roster (PRD §11.3 Screen 24). Each person holds roles and
 * certificates, is checked out on some yachts with a rank there (1 = the
 * regular crew), and has a daily-hour limit the assignment board enforces.
 */
export const crew = [
  crewMember({
    id: 'james-mitchell', name: 'James Mitchell', roles: ['Captain'], employment: 'staff', joined: '2024-03-01',
    email: 'james.mitchell@kokomoyachts.example', phone: '+1 941 555 0201',
    certificates: [licence('uscg_master', 'ML-2210487', USCG, '2022-06-30', '2027-06-30'), licence('first_aid', 'RC-55120', RED_CROSS, '2025-03-01', '2027-03-01')],
    qualifications: [{ yachtId: 'serenity', priority: 1 }, { yachtId: 'sea-breeze', priority: 2 }, { yachtId: 'wanderlust', priority: 2 }],
  }),
  crewMember({
    id: 'emma-rodriguez', name: 'Emma Rodriguez', roles: ['Captain'], employment: 'staff', joined: '2024-05-12',
    email: 'emma.rodriguez@kokomoyachts.example', phone: '+1 941 555 0202',
    certificates: [licence('uscg_master', 'ML-2318804', USCG, '2022-02-28', '2027-02-28'), licence('first_aid', 'RC-55388', RED_CROSS, '2024-10-08', '2026-10-08')],
    qualifications: [{ yachtId: 'sea-breeze', priority: 1 }, { yachtId: 'wanderlust', priority: 1 }, { yachtId: 'azure', priority: 2 }],
  }),
  crewMember({
    id: 'daniel-brooks', name: 'Daniel Brooks', roles: ['Captain', 'Mate'], employment: 'contractor', joined: '2025-01-20', maxDailyHours: 10,
    email: 'dbrooks.marine@example.com', phone: '+1 727 555 0203',
    certificates: [licence('uscg_master', 'ML-2101356', USCG, '2022-04-30', '2027-04-30'), licence('first_aid', 'RC-56021', RED_CROSS, '2025-08-12', '2027-08-12'), licence('stcw', 'ST-77812', USCG, '2023-04-30', '2028-04-30')],
    qualifications: [{ yachtId: 'serenity', priority: 2 }, { yachtId: 'wanderlust', priority: 3 }],
    notes: 'Contract skipper — books his own days; confirm a week ahead.',
  }),
  crewMember({
    id: 'marco-silva', name: 'Marco Silva', roles: ['Captain'], employment: 'contractor', joined: '2025-04-02', maxDailyHours: 10,
    email: 'marco.silva.captain@example.com', phone: '+1 941 555 0204',
    certificates: [licence('uscg_oupv', 'OU-4471029', USCG, '2021-10-02', '2026-10-02'), licence('first_aid', 'RC-57140', RED_CROSS, '2025-01-15', '2027-01-15')],
    qualifications: [{ yachtId: 'azure', priority: 1 }, { yachtId: 'sea-breeze', priority: 3 }],
    notes: 'Six-pack licence: up to 6 passengers. Master’s exam booked for November.',
  }),
  crewMember({
    id: 'priya-shah', name: 'Priya Shah', roles: ['Mate', 'Deckhand'], employment: 'staff', joined: '2024-06-01',
    email: 'priya.shah@kokomoyachts.example', phone: '+1 941 555 0205',
    certificates: [licence('stcw', 'ST-80115', USCG, '2022-01-15', '2027-01-15'), licence('first_aid', 'RC-58233', RED_CROSS, '2025-06-01', '2027-06-01')],
    qualifications: [{ yachtId: 'serenity', priority: 1 }, { yachtId: 'sea-breeze', priority: 1 }],
  }),
  crewMember({
    id: 'alex-morgan', name: 'Alex Morgan', roles: ['Mate'], employment: 'staff', joined: '2025-02-10',
    email: 'alex.morgan@kokomoyachts.example', phone: '+1 941 555 0206',
    certificates: [licence('stcw', 'ST-81902', USCG, '2021-09-05', '2026-09-05')],
    qualifications: [{ yachtId: 'serenity', priority: 2 }],
    notes: 'STCW refresher booked — can’t crew until the new certificate is on file.',
  }),
  crewMember({
    id: 'lena-ortiz', name: 'Lena Ortiz', roles: ['Mate'], employment: 'staff', joined: '2025-09-15',
    email: 'lena.ortiz@kokomoyachts.example', phone: '+1 813 555 0207',
    certificates: [licence('stcw', 'ST-83350', USCG, '2025-11-01', '2030-11-01'), licence('first_aid', 'RC-59007', RED_CROSS, '2025-11-01', '2027-11-01')],
    qualifications: [{ yachtId: 'wanderlust', priority: 1 }, { yachtId: 'azure', priority: 1 }, { yachtId: 'sea-breeze', priority: 2 }],
  }),
  crewMember({
    id: 'tom-becker', name: 'Tom Becker', roles: ['Deckhand'], employment: 'contractor', joined: '2026-04-20', maxDailyHours: 10,
    email: 'tom.becker.deck@example.com', phone: '+1 941 555 0208',
    certificates: [licence('stcw', 'ST-84118', USCG, '2021-09-15', '2026-09-15')],
    qualifications: [{ yachtId: 'wanderlust', priority: 1 }, { yachtId: 'sea-breeze', priority: 2 }],
  }),
  crewMember({
    id: 'sofia-reyes', name: 'Sofia Reyes', roles: ['Host'], employment: 'staff', joined: '2024-07-01',
    email: 'sofia.reyes@kokomoyachts.example', phone: '+1 941 555 0209',
    certificates: [licence('food_handler', 'FH-22918', 'Florida DBPR', '2024-05-31', '2027-05-31'), licence('first_aid', 'RC-59561', RED_CROSS, '2025-05-31', '2027-05-31')],
    qualifications: [{ yachtId: 'serenity', priority: 1 }, { yachtId: 'sea-breeze', priority: 1 }],
  }),
]

/** Time off, sickness and other commitments (PRD Screen 24 "unavailability calendar"). */
export const crewUnavailability = [
  { id: 'away-alex-1', crewId: 'alex-morgan', from: '2026-09-11', to: '2026-09-12', kind: 'training', note: 'STCW refresher course, Tampa', createdBy: 'Rachel Moore', createdAt: zonedInstant('2026-09-01', '10:00', TZ) },
  { id: 'away-emma-1', crewId: 'emma-rodriguez', from: '2026-09-24', to: '2026-09-27', kind: 'time_off', note: 'Family wedding', createdBy: 'Rachel Moore', createdAt: zonedInstant('2026-08-20', '10:00', TZ) },
  { id: 'away-lena-1', crewId: 'lena-ortiz', from: '2026-09-18', to: '2026-09-21', kind: 'time_off', note: '', createdBy: 'Rachel Moore', createdAt: zonedInstant('2026-09-02', '10:00', TZ) },
  { id: 'away-daniel-1', crewId: 'daniel-brooks', from: '2026-10-01', to: '2026-10-04', kind: 'other_work', note: 'Delivery trip to Key West', createdBy: 'Rachel Moore', createdAt: zonedInstant('2026-09-05', '10:00', TZ) },
]

/**
 * Resources (PRD §11.3 Screen 26). Kept at the base marina and loaded onto
 * whichever yacht needs them; three paddleboards are at the repair shop.
 */
export const resources = [
  {
    id: 'paddleboards', name: 'Paddleboards', kind: 'water_toy', unit: 'board', quantity: 8, bufferMinutes: 30, status: 'active',
    note: 'Rinsed and racked between trips.',
    outOfService: [{ id: 'oos-pb-1', from: '2026-09-08', to: '2026-09-20', count: 3, reason: 'Fin boxes cracked — at Gulf Coast Board Repair' }],
  },
  {
    id: 'efoils', name: 'E-foils', kind: 'water_toy', unit: 'e-foil', quantity: 4, bufferMinutes: 60, status: 'active',
    note: 'Need an hour on charge between sessions.', outOfService: [],
  },
  {
    id: 'tender', name: 'Tender (RIB)', kind: 'tender', unit: 'tender', quantity: 1, bufferMinutes: 30, status: 'active',
    note: 'Shuttles guests ashore at island stops.', outOfService: [],
  },
  {
    id: 'guest-slip', name: 'Guest boarding slip · Marina Jack', kind: 'slip', unit: 'slip', quantity: 1, bufferMinutes: 45, status: 'active',
    note: 'The decorated slip celebrations board from.', outOfService: [],
  },
  {
    id: 'tackle', name: 'Fishing tackle sets', kind: 'equipment', unit: 'set', quantity: 6, bufferMinutes: 0, status: 'active',
    note: 'Rod, reel and tackle box.', outOfService: [],
  },
  {
    id: 'shuttle-van', name: 'Guest shuttle van', kind: 'vehicle', unit: 'van', quantity: 1, bufferMinutes: 30, status: 'retired',
    note: 'Sold in July — hotel pick-ups now go by taxi.', outOfService: [],
  },
].map((r) => ({ ...r, regionId: /** @type {string | null} */ (null), updatedAt: zonedInstant('2026-01-10', '09:00', TZ), audit: [{ id: `${r.id}-a1`, at: zonedInstant('2026-01-10', '09:00', TZ), actor: 'Hasnat Siddiqui', action: 'Added to the inventory' }] }))

/**
 * Maintenance windows (PRD §11.3 Screen 5). Only `scheduled`, `completed` and
 * `cancelled` are stored — "in progress" follows from the dates.
 */
export const maintenance = [
  {
    id: 'mw-azure-engine', yachtId: 'azure', kind: 'scheduled',
    from: '2026-09-11', to: '2026-09-14',
    reason: 'Engine service — replace port injectors', vendor: 'Gulf Marine Diesel',
    blocksBookings: true, status: 'scheduled',
    createdAt: zonedInstant('2026-09-09', '11:55', TZ), createdBy: 'Rachel Moore',
  },
  {
    id: 'mw-sea-breeze-survey', yachtId: 'sea-breeze', kind: 'survey',
    from: '2026-09-29', to: '2026-09-29',
    reason: 'Insurance survey renewal', vendor: 'Gulf Coast Surveyors',
    blocksBookings: true, status: 'scheduled',
    createdAt: zonedInstant('2026-09-02', '14:10', TZ), createdBy: 'Hasnat Siddiqui',
  },
  {
    id: 'mw-serenity-haul', yachtId: 'serenity', kind: 'haul_out',
    from: '2026-10-20', to: '2026-10-23',
    reason: 'Annual haul-out, antifouling and running gear', vendor: 'Snead Island Boat Works',
    blocksBookings: true, status: 'scheduled',
    createdAt: zonedInstant('2026-08-18', '10:30', TZ), createdBy: 'Hasnat Siddiqui',
  },
  {
    id: 'mw-wanderlust-rigging', yachtId: 'wanderlust', kind: 'unscheduled',
    from: '2026-08-24', to: '2026-08-25',
    reason: 'Furling line chafed through', vendor: 'Sarasota Rigging Co.',
    blocksBookings: true, status: 'completed', completedOn: '2026-08-25',
    createdAt: zonedInstant('2026-08-23', '18:20', TZ), createdBy: 'Rachel Moore',
  },
]

/** Closures that are not maintenance — holidays, harbour closures (Screen 5 "Blackouts"). */
export const blackouts = [
  {
    id: 'bo-thanksgiving', name: 'Thanksgiving Day', from: '2026-11-26', to: '2026-11-26',
    reason: 'Company holiday — no charters.', yachtIds: ['serenity', 'sea-breeze', 'azure', 'wanderlust'],
    status: 'active', createdAt: zonedInstant('2026-06-01', '09:00', TZ), createdBy: 'Hasnat Siddiqui',
  },
  {
    id: 'bo-boat-parade', name: 'Sarasota holiday boat parade', from: '2026-12-12', to: '2026-12-12',
    reason: 'Channel closed to charter traffic by the city.', yachtIds: ['serenity', 'azure', 'wanderlust'],
    status: 'active', createdAt: zonedInstant('2026-08-20', '15:45', TZ), createdBy: 'Rachel Moore',
  },
]

/** Work done on each hull: what, who, cost, engine hours, and when it's next due. */
export const serviceLog = [
  {
    id: 'log-serenity-500', yachtId: 'serenity', date: '2026-07-14', windowId: null,
    work: '500-hour service on both engines; impellers and fuel filters replaced',
    vendor: 'Gulf Marine Diesel', cost: money(326000), engineHours: 2488, nextServiceDue: '2026-10-20',
    recordedBy: 'Rachel Moore',
  },
  {
    id: 'log-sea-breeze-gen', yachtId: 'sea-breeze', date: '2026-06-02', windowId: null,
    work: 'Generator impeller and belts replaced',
    vendor: 'Gulf Marine Diesel', cost: money(62000), engineHours: 1905, nextServiceDue: '2026-12-02',
    recordedBy: 'Rachel Moore',
  },
  {
    id: 'log-azure-inspection', yachtId: 'azure', date: '2026-09-08', windowId: null,
    work: 'Pre-season inspection — injector fault on the port engine',
    vendor: 'Gulf Marine Diesel', cost: money(48000), engineHours: 1188, nextServiceDue: '2026-09-11',
    recordedBy: 'Rachel Moore',
  },
  {
    id: 'log-wanderlust-rigging', yachtId: 'wanderlust', date: '2026-08-25', windowId: 'mw-wanderlust-rigging',
    work: 'Replaced furling line; standing rigging inspected',
    vendor: 'Sarasota Rigging Co.', cost: money(84000), engineHours: 1412, nextServiceDue: '2026-12-01',
    recordedBy: 'Rachel Moore',
  },
]

/* ---------------------------------------------------------------------------
   Bookings
--------------------------------------------------------------------------- */

const COMPANIONS = [
  'Ethan Williams', 'Mason Clarke', 'Harper Hughes', 'Lucy Bell', 'Owen Price',
  'Chloe Ward', 'Henry Fox', 'Zoe Hart', 'Jack Reed', 'Ella Stone', 'Leo Grant',
  'Ruby Lane', 'Isaac Cole', 'Nora Blake', 'Caleb Ross', 'Stella Knight',
  'Wyatt Hale', 'Ivy Brooks', 'Julian West', 'Aria Fields', 'Miles Carter',
]

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]))
const YACHTS = byId(yachts)
const EXPERIENCES = byId(experiences)
const CUSTOMERS = byId(customers)
const ADDONS = byId(addons)

/** "2026-08-02", "10:15" → an instant in the workspace zone. */
const at = (date, time = '10:00') => zonedInstant(date, time, TZ)

/**
 * Build one booking record the way the API would return it.
 *
 * @param {{
 *   id: string, customer: string, yacht: string, experience: string,
 *   date: string, time: string, party: { adults: number, children?: number, infants?: number },
 *   channel: string, status: import('../domain/status').BookingStatus, bookedOn: string,
 *   paid?: 'none'|'deposit'|'full', named?: number, waiversSigned?: boolean,
 *   agreement?: 'signed'|'awaiting', crew?: { role: string, crewId: string, state: string }[],
 *   addons?: { id: string, quantity: number }[], custom?: { label: string, amount_cents: number, reason: string }[],
 *   gratuityPercent?: number, answers?: Record<string, string>, dietary?: Record<number, string>, variant?: string,
 *   notes?: string, quote?: object, cancellation?: object, flag?: object, extraAudit?: object[],
 *   discountCode?: string, creditCode?: string,
 * }} spec
 */
function booking(spec) {
  const yacht = YACHTS[spec.yacht]
  const experience = EXPERIENCES[spec.experience]
  const offering = offerings.find((o) => o.yachtId === yacht.id && o.experienceId === experience.id)
  const terms = snapshotTerms({
    cancellation: cancellationPolicies.find((p) => p.id === (offering.cancellationPolicyId ?? experience.cancellationPolicyId)),
    deposit: depositPolicies.find((p) => p.id === (offering.depositPolicyId ?? experience.depositPolicyId)),
    weather: weatherPolicies.find((p) => p.id === experience.weatherPolicyId),
  })
  const variant = experience.variants.find((v) => v.id === spec.variant) ?? experience.variants[0] ?? null
  const minutes = variant?.durationMinutes ?? experience.durationMinutes
  const party = { adults: spec.party.adults, children: spec.party.children ?? 0, infants: spec.party.infants ?? 0 }
  const partySize = party.adults + party.children + party.infants
  const chosenAddons = (spec.addons ?? []).map((a) => ({ addonId: a.id, quantity: a.quantity }))
  const extend = chosenAddons.reduce((m, a) => m + (ADDONS[a.addonId].extendsMinutes ?? 0) * a.quantity, 0)
  const starts_at = at(spec.date, spec.time)
  const customer = CUSTOMERS[spec.customer]

  const addonPrice = (/** @type {string} */ id) =>
    experience.addons.find((l) => l.addonId === id)?.priceOverride ?? ADDONS[id].price
  // Priced by the same pipeline checkout uses, as of the day it was booked.
  const quoted = quoteTrip(
    { seasons, rateCards, feeRules, taxRules, discounts, credits, bookings: [] },
    {
      offeringId: offering.id,
      experience,
      base: offering.priceOverride ?? experience.defaultPrice,
      variant,
      durationMinutes: minutes,
      date: spec.date,
      bookedOn: spec.bookedOn,
      guests: partySize,
      addons: chosenAddons.map((a) => ({ addon: { ...ADDONS[a.addonId], price: addonPrice(a.addonId) }, quantity: a.quantity })),
      custom: spec.custom,
      gratuityPercent: spec.gratuityPercent,
      customerId: customer.id,
      discountCode: spec.discountCode,
      creditCode: spec.creditCode,
      today: spec.bookedOn,
    },
  )
  if (!quoted) throw new Error(`${spec.id} has no price`)
  const price = priceSnapshot(quoted)

  const isQuote = spec.status === 'quote' || spec.quote?.state === 'superseded'
  const schedule = isQuote
    ? []
    : paymentSchedule({ total: price.total, deposit: terms.deposit, bookedOn: spec.bookedOn, departureDate: spec.date })

  const bookedAt = at(spec.bookedOn, '10:12')
  const payments = []
  if (spec.paid === 'deposit' || spec.paid === 'full') {
    payments.push({
      id: `${spec.id}-p1`,
      at: bookedAt,
      amount: schedule[0].amount,
      method: spec.channel === 'phone' ? 'card_by_phone' : 'card',
      reference: `pi_3Q${spec.id.slice(3)}A7xL`,
      lineId: schedule[0].id,
      state: 'captured',
      auto: false,
    })
  }
  if (spec.paid === 'full' && schedule[1]) {
    payments.push({
      id: `${spec.id}-p2`,
      at: at(schedule[1].due_date, '07:00'),
      amount: schedule[1].amount,
      method: 'card',
      reference: `pi_3Q${spec.id.slice(3)}B2kN`,
      lineId: schedule[1].id,
      state: 'captured',
      // The balance was taken by the collection sweep, off-session, on its due date.
      auto: true,
    })
  }

  const named = spec.named ?? partySize
  const guests = Array.from({ length: partySize }, (_, i) => {
    const type = i < party.adults ? 'adult' : i < party.adults + party.children ? 'child' : 'infant'
    const name = i === 0 ? customer.name : i < named ? COMPANIONS[(i + spec.id.charCodeAt(5)) % COMPANIONS.length] : null
    return {
      id: `${spec.id}-g${i + 1}`,
      name,
      type,
      waiver: spec.waiversSigned && name ? 'signed' : 'awaiting',
      ...(spec.waiversSigned && name ? { signedAt: at(spec.bookedOn, `19:${String(i * 4).padStart(2, '0')}`), signedVia: 'email', waiverVersion: 'v1.4' } : {}),
      answers: spec.dietary?.[i] ? { dietary: spec.dietary[i] } : {},
    }
  })

  const documents = [
    {
      id: `${spec.id}-agreement`,
      name: 'Charter agreement',
      version: 'v2.1',
      status: spec.agreement ?? (spec.waiversSigned ? 'signed' : 'awaiting'),
      signedAt: (spec.agreement ?? (spec.waiversSigned ? 'signed' : 'awaiting')) === 'signed' ? at(spec.bookedOn, '18:40') : null,
      signedBy: customer.name,
      signedVia: 'email',
    },
  ]

  const audit = [
    {
      id: `${spec.id}-a1`,
      at: bookedAt,
      actor: spec.channel === 'phone' ? 'Rachel Moore' : 'Customer',
      action: isQuote ? 'Quote created' : `Booking created · ${CHANNEL_WORDS[spec.channel]}`,
    },
  ]
  if (!isQuote) {
    audit.push({ id: `${spec.id}-a2`, at: bookedAt, actor: 'System', action: `Terms snapshotted (${terms.cancellation.name} v${terms.cancellation.version}) · payment schedule written` })
  }
  payments.forEach((p, i) =>
    audit.push({ id: `${spec.id}-ap${i}`, at: p.at, actor: 'Stripe', action: `Payment captured · ${schedule[i].label}` }),
  )
  if (documents[0].signedAt) {
    audit.push({ id: `${spec.id}-ad`, at: documents[0].signedAt, actor: customer.name, action: 'Charter agreement signed' })
  }
  const assignments = (spec.crew ?? []).map((a, i) => ({ id: `${spec.id}-crew-${i + 1}`, ...a, at: at(spec.bookedOn, '15:30'), by: 'Rachel Moore' }))
  for (const a of spec.crew ?? []) {
    const person = crew.find((c) => c.id === a.crewId)
    audit.push({
      id: `${spec.id}-ac-${a.crewId}`,
      at: at(spec.bookedOn, '15:30'),
      actor: 'Rachel Moore',
      action: `${a.role} ${a.state === 'accepted' ? 'assigned' : 'offered'} · ${person.name}`,
    })
  }
  audit.push(...(spec.extraAudit ?? []))

  return {
    id: spec.id,
    customerId: spec.customer,
    // What the booking said about its lead guest at the time — a later profile
    // edit can't rewrite a past manifest (SDD §3.11).
    contact: { name: customer.name, email: customer.email, phone: customer.phone },
    yachtId: yacht.id,
    experienceId: experience.id,
    offeringId: offering.id,
    variantId: variant?.id ?? null,
    channel: spec.channel,
    status: spec.status,
    starts_at,
    ends_at: addMinutes(starts_at, minutes + extend),
    timezone: TZ,
    bookedAt,
    party,
    guests,
    answers: spec.answers ?? {},
    notes: spec.notes ?? '',
    addons: chosenAddons,
    custom: spec.custom ?? [],
    gratuityPercent: spec.gratuityPercent ?? 0,
    price,
    terms,
    schedule,
    payments,
    refunds: spec.refunds ?? [],
    documents,
    waiversRequired: experience.documents.waiver,
    // The version of each document this booking was sold with (Screen 31).
    documentVersions: isQuote ? {} : { agreement: 'v2.1', waiver: 'v1.4', briefing: 'v1.0' },
    assignments,
    // What it was allocated when booked; quotes hold nothing until accepted.
    resources: isQuote
      ? []
      : demandFor({ addons }, { requirements: requirementsFor(offering, experience), guests: partySize, addons: chosenAddons }),
    crewOverride: null,
    // The dock's record: who was here, the hold on the card, when it sailed and came back.
    checkIn: null,
    damageHold: null,
    departedAt: null,
    returnedAt: null,
    quote: spec.quote ?? null,
    cancellation: spec.cancellation ?? null,
    flag: spec.flag ?? null,
    rebookedFrom: null,
    rebookedTo: null,
    audit: audit.sort((a, b) => a.at.localeCompare(b.at)),
  }
}

const CHANNEL_WORDS = {
  website: 'website',
  widget: 'booking widget',
  phone: 'phone',
  walk_in: 'walk-in',
  partner: 'partner API',
}

export const bookings = [
  booking({
    id: 'AQ-1041', customer: 'c-emily', yacht: 'serenity', experience: 'half-day',
    date: '2026-09-05', time: '10:00', party: { adults: 6 }, channel: 'website',
    status: 'completed', bookedOn: '2026-08-02', paid: 'full', waiversSigned: true,
    crew: [{ role: 'Captain', crewId: 'james-mitchell', state: 'completed' }],
    answers: { emergency: 'Tom Parker · +1 941 555 0106', occasion: 'Birthday' },
    extraAudit: [
      { id: 'AQ-1041-x1', at: at('2026-09-05', '09:41'), actor: 'Tess Alvarez', action: 'Checked in · 6 of 6 guests' },
      { id: 'AQ-1041-x2', at: at('2026-09-05', '10:04'), actor: 'James Mitchell', action: 'Trip departed' },
      { id: 'AQ-1041-x3', at: at('2026-09-05', '14:02'), actor: 'James Mitchell', action: 'Trip returned · completed' },
    ],
  }),
  booking({
    id: 'AQ-1044', customer: 'c-noah', yacht: 'sea-breeze', experience: 'coastal',
    date: '2026-09-26', time: '11:00', party: { adults: 5 }, channel: 'website',
    status: 'cancelled_by_customer', bookedOn: '2026-08-10', paid: 'deposit', waiversSigned: false,
    answers: { emergency: 'Kate Bennett · +1 727 555 0132' },
    cancellation: { by: 'customer', at: at('2026-09-03', '16:20'), reason: 'Family emergency — unable to travel.', daysBefore: 23 },
    refunds: [{ id: 'AQ-1044-r1', at: at('2026-09-03', '16:21'), amount: money(0), state: 'completed', reference: 're_3Q1044', percent: 50 }],
    extraAudit: [
      { id: 'AQ-1044-x1', at: at('2026-09-03', '16:20'), actor: 'Customer', action: 'Cancelled by customer · 50% refund tier (23 days before departure)', reason: 'Family emergency — unable to travel.' },
    ],
  }),
  booking({
    id: 'AQ-1045', customer: 'c-ava', yacht: 'wanderlust', experience: 'sunset',
    date: '2026-09-09', time: '18:15', party: { adults: 4 }, channel: 'widget',
    status: 'cancelled_by_operator', bookedOn: '2026-08-01', paid: 'full', waiversSigned: true,
    crew: [{ role: 'Captain', crewId: 'daniel-brooks', state: 'released' }],
    answers: { emergency: 'Sam Robinson · +1 941 555 0184', occasion: 'Anniversary' },
    cancellation: { by: 'operator_weather', weatherOption: 'full_refund', at: at('2026-09-08', '17:05'), reason: 'Small craft advisory issued for Sarasota Bay.', daysBefore: 1 },
    extraAudit: [
      { id: 'AQ-1045-x1', at: at('2026-09-08', '17:05'), actor: 'Hasnat Siddiqui', action: 'Cancelled by operator · weather · full refund', reason: 'Small craft advisory issued for Sarasota Bay.' },
    ],
  }),
  booking({
    id: 'AQ-1046', customer: 'c-liam', yacht: 'sea-breeze', experience: 'half-day',
    date: '2026-09-10', time: '09:00', party: { adults: 4 }, channel: 'phone',
    status: 'no_show', bookedOn: '2026-08-12', paid: 'full', waiversSigned: true, discountCode: 'WEEKDAY10',
    crew: [{ role: 'Captain', crewId: 'emma-rodriguez', state: 'released' }],
    answers: { emergency: 'Aoife O’Connor · +1 813 555 0115' },
    extraAudit: [
      { id: 'AQ-1046-x1', at: at('2026-09-10', '09:40'), actor: 'Tess Alvarez', action: 'Marked no-show', reason: 'Party did not arrive; two calls unanswered.' },
    ],
  }),
  booking({
    id: 'AQ-1047', customer: 'c-sophia', yacht: 'sea-breeze', experience: 'celebration',
    date: '2026-09-19', time: '16:30', party: { adults: 8 }, channel: 'phone',
    status: 'quote', bookedOn: '2026-09-01', named: 1,
    quote: { state: 'superseded', version: 1, expiresOn: '2026-09-15', sentAt: at('2026-09-01', '11:05'), supersededBy: 'AQ-1052' },
    extraAudit: [
      { id: 'AQ-1047-x1', at: at('2026-09-01', '11:05'), actor: 'Rachel Moore', action: 'Quote sent to sophia.martinez@example.com' },
      { id: 'AQ-1047-x2', at: at('2026-09-04', '14:10'), actor: 'Rachel Moore', action: 'Superseded by re-quote AQ-1052', reason: 'Customer asked to add a birthday décor package.' },
    ],
  }),
  booking({
    id: 'AQ-1048', customer: 'c-charlotte', yacht: 'serenity', experience: 'half-day',
    date: '2026-09-11', time: '10:00', party: { adults: 6, children: 2 }, channel: 'website',
    status: 'confirmed', bookedOn: '2026-07-20', paid: 'deposit', waiversSigned: true,
    addons: [{ id: 'paddleboards', quantity: 1 }],
    crew: [{ role: 'Captain', crewId: 'james-mitchell', state: 'accepted' }],
    answers: { emergency: 'Robert Williams · +1 941 555 0149', occasion: 'Anniversary', swimmers: 'Yes' },
    dietary: { 0: 'Vegetarian', 3: 'Nut allergy' },
    notes: 'Anniversary — would love a stop at Lido Key for photos.',
  }),
  booking({
    id: 'AQ-1049', customer: 'c-michael', yacht: 'sea-breeze', experience: 'coastal',
    date: '2026-09-11', time: '11:00', party: { adults: 6 }, channel: 'phone',
    status: 'confirmed', bookedOn: '2026-08-14', paid: 'full', waiversSigned: true,
    addons: [{ id: 'paddleboards', quantity: 2 }],
    crew: [{ role: 'Captain', crewId: 'emma-rodriguez', state: 'accepted' }],
    answers: { emergency: 'Laura Anderson · +1 727 555 0163', swimmers: 'No' },
    // Quoted on the phone first, accepted three days later.
    quote: { state: 'accepted', version: 1, expiresOn: '2026-08-21', sentAt: at('2026-08-11', '15:20') },
    extraAudit: [
      { id: 'AQ-1049-q1', at: at('2026-08-11', '15:20'), actor: 'Rachel Moore', action: 'Quote sent to m.anderson@example.com' },
      { id: 'AQ-1049-q2', at: at('2026-08-14', '10:11'), actor: 'Customer', action: 'Quote accepted · converted to booking' },
    ],
  }),
  booking({
    id: 'AQ-1050', customer: 'c-olivia', yacht: 'wanderlust', experience: 'sunset',
    date: '2026-09-11', time: '17:30', party: { adults: 10 }, channel: 'widget',
    status: 'confirmed', bookedOn: '2026-08-20', paid: 'deposit', named: 7, waiversSigned: true, agreement: 'signed',
    answers: { emergency: 'Grant Thompson · +1 941 555 0178', occasion: 'Birthday' },
  }),
  booking({
    id: 'AQ-1051', customer: 'c-david', yacht: 'serenity', experience: 'sunset',
    date: '2026-09-11', time: '17:45', party: { adults: 12 }, channel: 'website',
    status: 'confirmed', bookedOn: '2026-08-05', paid: 'full', waiversSigned: true,
    addons: [{ id: 'champagne', quantity: 1 }],
    crew: [{ role: 'Captain', crewId: 'james-mitchell', state: 'accepted' }],
    answers: { emergency: 'Wei Chen · +1 813 555 0121', occasion: 'Corporate' },
  }),
  booking({
    id: 'AQ-1052', customer: 'c-sophia', yacht: 'sea-breeze', experience: 'celebration',
    date: '2026-09-19', time: '16:30', party: { adults: 8 }, channel: 'phone',
    status: 'quote', bookedOn: '2026-09-04', named: 1,
    custom: [{ label: 'Birthday décor package', amount_cents: 25000, reason: 'Customer request — balloons, banner and table styling.' }],
    quote: { state: 'sent', version: 2, expiresOn: '2026-09-18', sentAt: at('2026-09-04', '14:12'), supersedes: 'AQ-1047' },
    answers: { occasion: 'Birthday' },
    extraAudit: [
      { id: 'AQ-1052-x1', at: at('2026-09-04', '14:12'), actor: 'Rachel Moore', action: 'Quote sent to sophia.martinez@example.com · supersedes AQ-1047' },
      { id: 'AQ-1052-x2', at: at('2026-09-06', '20:31'), actor: 'Customer', action: 'Quote viewed' },
    ],
  }),
  booking({
    id: 'AQ-1053', customer: 'c-grace', yacht: 'serenity', experience: 'dolphin',
    date: '2026-09-12', time: '10:00', party: { adults: 2, children: 2 }, channel: 'website',
    status: 'confirmed', bookedOn: '2026-09-02', paid: 'full', waiversSigned: false, agreement: 'signed',
    crew: [{ role: 'Captain', crewId: 'daniel-brooks', state: 'accepted' }],
    answers: { emergency: 'Min Lee · +1 941 555 0157', swimmers: 'Yes' },
  }),
  booking({
    id: 'AQ-1054', customer: 'c-hannah', yacht: 'wanderlust', experience: 'half-day',
    date: '2026-09-19', time: '09:00', party: { adults: 8 }, channel: 'website',
    status: 'confirmed', bookedOn: '2026-08-18', paid: 'deposit', named: 3, waiversSigned: false,
    crew: [{ role: 'Captain', crewId: 'emma-rodriguez', state: 'offered' }],
    answers: { emergency: 'Joon Kim · +1 941 555 0173' },
  }),
  booking({
    id: 'AQ-1055', customer: 'c-isabella', yacht: 'serenity', experience: 'celebration',
    date: '2026-10-17', time: '15:00', party: { adults: 20 }, channel: 'phone',
    status: 'quote', bookedOn: '2026-09-09', named: 1, gratuityPercent: 18,
    custom: [
      { label: 'Ceremony setup and breakdown', amount_cents: 60000, reason: 'Wedding ceremony on the foredeck — 90 min setup.' },
      { label: 'Wedding host', amount_cents: 40000, reason: 'Additional crew member to coordinate the ceremony.' },
    ],
    quote: { state: 'draft', version: 1, expiresOn: '2026-09-25', sentAt: null },
    answers: { occasion: 'Wedding' },
    notes: 'Ceremony at 3:30 PM. Couple will bring their own officiant.',
  }),
  booking({
    id: 'AQ-1056', customer: 'c-lucas', yacht: 'sea-breeze', experience: 'coastal',
    date: '2026-09-26', time: '10:00', party: { adults: 6 }, channel: 'website',
    status: 'quote', bookedOn: '2026-08-25', named: 1,
    quote: { state: 'expired', version: 1, expiresOn: '2026-09-08', sentAt: at('2026-08-25', '10:15') },
    extraAudit: [
      { id: 'AQ-1056-x1', at: at('2026-09-08', '23:59'), actor: 'System', action: 'Quote expired without acceptance' },
    ],
  }),
  booking({
    id: 'AQ-1057', customer: 'c-mia', yacht: 'azure', experience: 'half-day',
    date: '2026-09-13', time: '10:00', party: { adults: 7 }, channel: 'website',
    status: 'confirmed', bookedOn: '2026-08-01', paid: 'full', waiversSigned: true,
    crew: [{ role: 'Captain', crewId: 'marco-silva', state: 'accepted' }],
    answers: { emergency: 'Chris Johnson · +1 941 555 0168' },
    flag: {
      kind: 'reaccommodation',
      reason: 'Azure is in scheduled maintenance (engine service) Sep 11–14.',
      raisedAt: at('2026-09-09', '12:00'),
      source: { type: 'maintenance', id: 'mw-azure-engine' },
    },
    extraAudit: [
      { id: 'AQ-1057-x1', at: at('2026-09-09', '12:00'), actor: 'System', action: 'Re-accommodation task raised · maintenance window overlaps this trip' },
    ],
  }),
  booking({
    id: 'AQ-1058', customer: 'c-benjamin', yacht: 'sea-breeze', experience: 'half-day',
    date: '2026-10-03', time: '09:00', party: { adults: 5 }, channel: 'phone',
    status: 'confirmed', bookedOn: '2026-09-07', paid: 'deposit', waiversSigned: true,
    answers: { emergency: 'Amy Scott · +1 813 555 0139' },
    quote: { state: 'accepted', version: 1, expiresOn: '2026-09-10', sentAt: at('2026-09-03', '10:05') },
    extraAudit: [
      { id: 'AQ-1058-q1', at: at('2026-09-03', '10:05'), actor: 'Rachel Moore', action: 'Quote sent to ben.scott@example.com' },
      { id: 'AQ-1058-q2', at: at('2026-09-07', '10:11'), actor: 'Customer', action: 'Quote accepted · converted to booking' },
    ],
  }),
  booking({
    id: 'AQ-1059', customer: 'c-charlotte', yacht: 'wanderlust', experience: 'sunset',
    date: '2026-10-10', time: '18:00', party: { adults: 4 }, channel: 'website',
    status: 'confirmed', bookedOn: '2026-09-09', paid: 'deposit', named: 2, waiversSigned: false, creditCode: 'GC-4417',
    crew: [{ role: 'Captain', crewId: 'daniel-brooks', state: 'accepted' }],
    answers: { emergency: 'Robert Williams · +1 941 555 0149', occasion: 'Nothing in particular' },
  }),
]

// A credit's ledger lists every booking that drew on it.
for (const b of bookings) {
  const line = b.price.lines.find((l) => l.kind === 'credit')
  const credit = line && credits.find((c) => c.id === line.ref)
  if (credit) credit.redemptions.push({ id: `${credit.id}-r${credit.redemptions.length + 1}`, bookingId: b.id, at: b.bookedAt, amount: line.amount })
}

// Refund amounts follow the booking's own policy, so derive rather than restate.
for (const b of bookings) {
  const paid = b.payments.reduce((s, p) => s + p.amount.amount_cents, 0)
  if (b.id === 'AQ-1044') b.refunds[0].amount = money(Math.round(paid / 2))
  if (b.id === 'AQ-1045') {
    b.refunds = [{ id: 'AQ-1045-r1', at: at('2026-09-08', '17:06'), amount: money(paid), state: 'completed', reference: 're_3Q1045', percent: 100 }]
  }
}

/* ---------------------------------------------------------------------------
   Document templates (PRD Screen 31)
--------------------------------------------------------------------------- */

/** A version of a template, as written and published. */
const docVersion = (version, status, title, sections, changeNote, created, published = created) => ({
  version,
  status,
  title,
  sections,
  changeNote,
  createdAt: at(created, '11:00'),
  createdBy: 'Hasnat Siddiqui',
  publishedAt: status === 'draft' ? null : at(published, '12:00'),
  publishedBy: status === 'draft' ? null : 'Hasnat Siddiqui',
})

const AGREEMENT_V20 = [
  { heading: 'The charter', body: '{{company}} agrees to provide {{trip}} aboard {{yacht}} for {{lead_guest}} and party ({{guests}} guests) on {{departure}}, departing {{marina}}. Booking {{booking}}.' },
  { heading: 'Price and payment', body: 'The total price is {{total}}, paid as set out in the booking’s payment schedule. Any balance must be paid before boarding.' },
  { heading: 'Cancellation', body: 'If you cancel: {{cancellation}}.' },
  { heading: 'Conduct aboard', body: 'The captain is responsible for the vessel and everyone on it. Every guest follows the captain’s instructions, including any decision to change the route or return early for safety.' },
]
const AGREEMENT_V21 = [
  ...AGREEMENT_V20.slice(0, 3),
  { heading: 'Weather', body: 'If the captain or a marine advisory makes the trip unsafe, we will offer to move it or refund it under the weather terms on your booking. A trip cut short for safety is not refunded pro rata.' },
  AGREEMENT_V20[3],
  { heading: 'Damage', body: 'The lead guest is responsible for damage caused by the party beyond normal wear. Where the trip takes a damage hold, it is authorised on a card at check-in and released after the trip unless something is damaged.' },
]
const WAIVER_V13 = [
  { heading: 'Risks', body: 'I, {{signer}}, understand that time on the water carries risks — slips and falls, sun and heat, sea conditions and swimming — and I take part in {{trip}} on {{yacht}} of my own free will.' },
  { heading: 'Safety', body: 'I will follow the crew’s safety briefing and instructions and wear a life jacket when told to.' },
]
const WAIVER_V14 = [
  WAIVER_V13[0],
  { heading: 'Safety', body: 'I will follow the crew’s safety briefing and instructions, wear a life jacket when told to, and not swim or use water toys unless the captain says it is safe.' },
  { heading: 'Health', body: 'I confirm that the health and swimming information given for me is true, and that I will tell the captain about anything that could affect my safety aboard.' },
  { heading: 'Release', body: 'To the extent the law allows, I release {{company}}, its captain and crew from claims for injury or loss arising from the ordinary risks of the trip, except where caused by their negligence.' },
]
const BRIEFING_V10 = [
  { heading: 'Before you board', body: 'Arrive 20 minutes early at {{marina}}. Wear soft-soled shoes. Bring sun protection and water.' },
  { heading: 'Life jackets', body: 'Life jackets for every guest, adult and child sizes, are in the marked lockers. Children under 13 wear one at all times on deck.' },
  { heading: 'In an emergency', body: 'Listen to the captain. Move to the stern, put on your life jacket, and stay with the boat. Fire extinguishers and the first-aid kit are by the helm.' },
]
const BRIEFING_V11 = [
  ...BRIEFING_V10,
  { heading: 'Water toys', body: 'Paddleboards and e-foils are used only when the captain says the water is clear, one rider at a time, with a life vest and within sight of the boat.' },
]

export const documentTemplates = [
  {
    id: 'agreement',
    kind: 'agreement',
    name: 'Charter agreement',
    versions: [
      docVersion('v2.0', 'superseded', 'Charter agreement', AGREEMENT_V20, 'First version on the platform.', '2026-03-02'),
      docVersion('v2.1', 'published', 'Charter agreement', AGREEMENT_V21, 'Adds the weather and damage-hold clauses.', '2026-06-10'),
    ],
    audit: [
      { id: 'dt-agr-1', at: at('2026-03-02', '12:00'), actor: 'Hasnat Siddiqui', action: 'v2.0 published' },
      { id: 'dt-agr-2', at: at('2026-06-10', '12:00'), actor: 'Hasnat Siddiqui', action: 'v2.1 published · adds the weather and damage-hold clauses' },
    ],
  },
  {
    id: 'waiver',
    kind: 'waiver',
    name: 'Guest waiver',
    versions: [
      docVersion('v1.3', 'superseded', 'Guest waiver and release', WAIVER_V13, 'First version on the platform.', '2026-03-02'),
      docVersion('v1.4', 'published', 'Guest waiver and release', WAIVER_V14, 'Adds the health declaration and the release; water toys only when the captain says so.', '2026-06-10'),
    ],
    audit: [
      { id: 'dt-wv-1', at: at('2026-03-02', '12:00'), actor: 'Hasnat Siddiqui', action: 'v1.3 published' },
      { id: 'dt-wv-2', at: at('2026-06-10', '12:00'), actor: 'Hasnat Siddiqui', action: 'v1.4 published · adds the health declaration and the release' },
    ],
  },
  {
    id: 'briefing',
    kind: 'briefing',
    name: 'Safety briefing',
    versions: [
      docVersion('v1.0', 'published', 'Safety briefing', BRIEFING_V10, 'First version on the platform.', '2026-03-02'),
      docVersion('v1.1', 'draft', 'Safety briefing', BRIEFING_V11, 'Adds water toys, now that e-foils are offered.', '2026-09-08'),
    ],
    audit: [
      { id: 'dt-br-1', at: at('2026-03-02', '12:00'), actor: 'Hasnat Siddiqui', action: 'v1.0 published' },
      { id: 'dt-br-2', at: at('2026-09-08', '11:00'), actor: 'Hasnat Siddiqui', action: 'v1.1 drafted · adds water toys' },
    ],
  },
]

/* ---------------------------------------------------------------------------
   Collection — automatic balance charges that didn't go through
--------------------------------------------------------------------------- */

/**
 * The collection sweep (SDD §5.8) charges each balance on its due date at
 * 7:00, then retries a declined card 1, 3 and 7 days later; a charge that
 * needs the customer's bank to confirm (3-D Secure) waits for them. Each
 * failure emails the customer. Nothing is ever cancelled for it.
 */
const DECLINE_WORDS = {
  card_declined: 'card declined',
  expired_card: 'card expired',
  requires_action: 'needs the customer to confirm it (3-D Secure)',
}
const COLLECTION_FAILURES = { 'AQ-1048': 'expired_card', 'AQ-1050': 'requires_action', 'AQ-1054': 'card_declined' }

for (const b of bookings) {
  const error = COLLECTION_FAILURES[b.id]
  if (!error) continue
  const line = b.schedule[1]
  const email = CUSTOMERS[b.customerId].email
  const offsets = error === 'requires_action' ? [0] : [0, 1, 3, 7]
  offsets
    .map((d) => addDays(line.due_date, d))
    .filter((date) => date <= workspace.today)
    .forEach((date, i) => {
      b.payments.push({
        id: `${b.id}-a${i + 1}`,
        at: at(date, '07:00'),
        amount: line.amount,
        method: 'card',
        reference: `pi_3Q${b.id.slice(3)}F${i + 1}`,
        lineId: line.id,
        state: error === 'requires_action' ? 'requires_action' : 'failed',
        error,
        auto: true,
      })
      b.audit.push(
        { id: `${b.id}-ac${i + 1}`, at: at(date, '07:00'), actor: 'System', action: `Automatic balance charge ${i ? `retry ${i} ` : ''}failed · ${DECLINE_WORDS[error]}` },
        { id: `${b.id}-ar${i + 1}`, at: at(date, '07:01'), actor: 'System', action: `Balance reminder emailed to ${email}` },
      )
    })
  b.audit.sort((x, y) => x.at.localeCompare(y.at))
}

// A trip that has sailed carries the dock's record of it.
{
  const b = bookings.find((x) => x.id === 'AQ-1041')
  b.checkIn = { at: at('2026-09-05', '09:41'), by: 'Tess Alvarez', arrived: b.guests.map((g) => g.id), seconds: 96 }
  b.departedAt = at('2026-09-05', '10:04')
  b.returnedAt = at('2026-09-05', '14:02')
}

/** Each morning's sweep: what it charged, what failed, whom it reminded. */
export const sweeps = (() => {
  /** @type {Map<string, { charged: string[], failed: string[], reminded: string[] }>} */
  const days = new Map()
  for (const b of bookings) {
    for (const p of b.payments.filter((x) => x.auto)) {
      const date = p.at.slice(0, 10)
      const d = days.get(date) ?? { charged: [], failed: [], reminded: [] }
      if (p.state === 'captured') d.charged.push(b.id)
      else d.failed.push(b.id)
      if (p.state !== 'captured') d.reminded.push(b.id)
      days.set(date, d)
    }
  }
  if (!days.has(workspace.today)) days.set(workspace.today, { charged: [], failed: [], reminded: [] })
  return [...days.entries()]
    .filter(([date]) => date <= workspace.today)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => ({ id: `sweep-${date}`, ranAt: at(date, '07:00'), by: 'System', ...d }))
})()

/* ---------------------------------------------------------------------------
   Disputes, orphaned payments, payouts
--------------------------------------------------------------------------- */

/** Chargebacks (SDD §7.8), with the deadline to answer and the outcome. */
export const disputes = [
  {
    id: 'dp-1041',
    reference: 'dp_1Q41xFv9',
    bookingId: 'AQ-1041',
    paymentId: 'AQ-1041-p2',
    amount: bookings.find((b) => b.id === 'AQ-1041').payments.find((x) => x.id === 'AQ-1041-p2').amount,
    reason: 'not_as_described',
    claim: 'Cardholder says the charter was cut short by an hour and wants the balance back.',
    openedOn: '2026-09-09',
    respondBy: '2026-09-23',
    status: 'needs_response',
    evidence: [],
    statement: '',
    submittedAt: null,
    submittedBy: null,
    outcome: null,
    outcomeOn: null,
  },
]

/**
 * A payment the gateway captured whose booking was never written (SDD §6.10)
 * — the checkout hold ran out while the bank checked the card. The worst
 * failure in a booking engine, so it's never silent.
 */
export const orphanedPayments = [
  {
    id: 'op-7f3c',
    reference: 'pi_3QOrph7f3cKd',
    amount: money(178075),
    capturedAt: at(workspace.today, '08:14'),
    channel: 'website',
    customerId: 'c-lucas',
    contact: { name: 'Lucas Wright', email: 'lucas.wright@example.com', phone: '+1 727 555 0145' },
    attempt: {
      yachtId: 'wanderlust',
      experienceId: 'sunset',
      variantId: null,
      starts_at: '2026-09-12T21:30:00.000Z',
      ends_at: '2026-09-12T23:30:00.000Z',
      party: { adults: 4, children: 0, infants: 0 },
      answers: { emergency: 'Ella Wright · +1 727 555 0146', occasion: 'Nothing in particular' },
      holdToken: 'h_77ac2e',
    },
    failure: 'The checkout hold ran out while his bank was confirming the card (3-D Secure took 17 minutes), so the booking was never written. The gateway captured the payment anyway.',
    status: 'open',
    bookingId: null,
    resolution: null,
    resolvedAt: null,
    resolvedBy: null,
    refundReference: null,
  },
]

/**
 * The gateway's payouts to the company's bank, as its reports state them —
 * built from the same arithmetic reconciliation checks against, then marked
 * with what really happened: one arrived $25.00 short (the card terminal's
 * monthly rental, taken from the balance).
 */
export const payouts = expectedPayouts({ bookings, disputes, orphans: orphanedPayments }, TZ)
  .filter((p) => p.date <= workspace.today)
  .map((p) => ({
    id: `po_${p.date.replace(/-/g, '')}`,
    arrivedOn: p.date,
    amount: money(p.date === '2026-09-04' ? p.net - 2500 : p.net),
    charges: p.charges.length,
    reportedFees: money(p.fees + (p.date === '2026-09-04' ? 2500 : 0)),
  }))

/** Staff's explanations for payout variances. */
export const payoutNotes = []

/** Every reconciliation run: the nightly job's, and any run by hand. */
export const reconciliationRuns = [
  { id: 'rec-2026-09-11', ranAt: at(workspace.today, '02:00'), by: 'System', variances: 1, status: 'Needs attention' },
  { id: 'rec-2026-09-10', ranAt: at('2026-09-10', '02:00'), by: 'System', variances: 1, status: 'Needs attention' },
]

/* ---------------------------------------------------------------------------
   Integrations — webhook subscriptions, the outbox, deliveries (Screen 32)
--------------------------------------------------------------------------- */

/** The tenant's webhook subscriptions. Secrets are shown once; only a hint is kept. */
export const webhooks = [
  {
    id: 'wh-ledgerbridge',
    url: 'https://hooks.ledgerbridge.example/aquasync/3f9a',
    description: 'Accounting sync — LedgerBridge posts payments and refunds to the books',
    events: ['PAYMENT_CAPTURED', 'REFUND_ISSUED', 'BOOKING_CANCELLED'],
    status: 'active',
    secretHint: 'whsec_…8d2Q',
    secretVersion: 1,
    secretRotatedAt: at('2026-08-01', '10:00'),
    previousSecretUntil: null,
    pausedAt: null,
    pausedReason: null,
    createdAt: at('2026-08-01', '10:00'),
    createdBy: 'Hasnat Siddiqui',
    updatedAt: at('2026-08-01', '10:00'),
    audit: [{ id: 'wh-lb-a1', at: at('2026-08-01', '10:00'), actor: 'Hasnat Siddiqui', action: 'Subscription created · 3 events' }],
  },
  {
    id: 'wh-harbourline',
    url: 'https://crm.harbourline.example/webhooks/aquasync',
    description: 'Harbourline CRM — every booking, payment and guest update',
    events: ['*'],
    status: 'active',
    secretHint: 'whsec_…Wm7f',
    secretVersion: 1,
    secretRotatedAt: at('2026-08-15', '14:30'),
    previousSecretUntil: null,
    pausedAt: null,
    pausedReason: null,
    createdAt: at('2026-08-15', '14:30'),
    createdBy: 'Hasnat Siddiqui',
    updatedAt: at('2026-08-15', '14:30'),
    audit: [{ id: 'wh-hl-a1', at: at('2026-08-15', '14:30'), actor: 'Hasnat Siddiqui', action: 'Subscription created · every event' }],
  },
  {
    id: 'wh-opschannel',
    url: 'https://hooks.chat.example/services/T0IUS/B0OPS/ops-alerts',
    description: 'Ops channel alerts',
    events: ['BOOKING_CONFIRMED', 'BOOKING_CANCELLED', 'CREW_DECLINED', 'PAYMENT_FAILED'],
    status: 'paused',
    secretHint: 'whsec_…k4Lz',
    secretVersion: 1,
    secretRotatedAt: at('2026-08-20', '09:00'),
    previousSecretUntil: null,
    pausedAt: at('2026-09-06', '08:00'),
    pausedReason: 'Too noisy during regatta week — back on after the 20th',
    createdAt: at('2026-08-20', '09:00'),
    createdBy: 'Hasnat Siddiqui',
    updatedAt: at('2026-09-06', '08:00'),
    audit: [
      { id: 'wh-op-a1', at: at('2026-08-20', '09:00'), actor: 'Hasnat Siddiqui', action: 'Subscription created · 4 events' },
      { id: 'wh-op-a2', at: at('2026-09-06', '08:00'), actor: 'Hasnat Siddiqui', action: 'Paused', reason: 'Too noisy during regatta week — back on after the 20th' },
    ],
  },
]

/** The outbox since Sep 1 (SDD §10.5): every fact the seed bookings record, as events. */
export const events = (() => {
  const since = at('2026-09-01', '00:00')
  const lib = { yachts, experiences }
  /** @type {{ id: string, type: string, subject: string, occurredAt: string, apiVersion: string, data: Record<string, unknown> }[]} */
  const out = []
  const add = (type, b, occurredAt, extra = {}, status = b.status) => {
    if (occurredAt < since || occurredAt > workspace.now) return
    out.push({ id: '', type, subject: b.id, occurredAt, apiVersion: API_VERSION, data: { booking: { ...bookingPayload(lib, b), status }, ...extra } })
  }
  for (const b of bookings) {
    const quote = b.status === 'quote'
    add('BOOKING_CREATED', b, b.bookedAt, {}, quote ? 'quote' : 'confirmed')
    if (!quote) add('BOOKING_CONFIRMED', b, new Date(Date.parse(b.bookedAt) + 1000).toISOString(), {}, 'confirmed')
    for (const p of b.payments) {
      add(p.state === 'captured' ? 'PAYMENT_CAPTURED' : 'PAYMENT_FAILED', b, p.at, { payment: { id: p.id, amount: p.amount, method: p.method, reference: p.reference, state: p.state, ...(p.error ? { error: p.error } : {}), automatic: Boolean(p.auto) } }, 'confirmed')
    }
    for (const r of b.refunds) add('REFUND_ISSUED', b, r.at, { refund: { id: r.id, amount: r.amount, reference: r.reference, percent: r.percent } })
    if (b.cancellation) add('BOOKING_CANCELLED', b, b.cancellation.at)
    if (b.checkIn) add('BOOKING_CHECKED_IN', b, b.checkIn.at, {}, 'checked_in')
    if (b.returnedAt) add('BOOKING_COMPLETED', b, b.returnedAt, {}, 'completed')
    const noShow = b.audit.find((e) => e.action === 'Marked no-show')
    if (noShow) add('BOOKING_NO_SHOW', b, noShow.at)
  }
  return out.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).map((e, i) => ({ ...e, id: `ev_${(1000 + i).toString(36)}${e.subject.slice(3)}` }))
})()

/**
 * Each event's delivery to each subscription that wanted it, with every
 * attempt. Harbourline moved its endpoint at 9:00 on Sep 9, so since then the
 * old address answers 410: those deliveries are retrying or dead-lettered.
 */
export const webhookDeliveries = (() => {
  const moved = at('2026-09-09', '09:00')
  const out = []
  for (const e of events) {
    for (const w of webhooks) {
      if (e.occurredAt < w.createdAt) continue
      if (!(w.events.includes('*') || w.events.includes(e.type))) continue
      if (w.pausedAt && e.occurredAt >= w.pausedAt) continue
      const body = webhookBody(e, workspace.company)
      const failing = w.id === 'wh-harbourline' && e.occurredAt >= moved
      const attempts = []
      let t = e.occurredAt
      for (let n = 1; n <= (failing ? MAX_ATTEMPTS : 1) && t <= workspace.now; n++) {
        const res = failing ? endpointResponse(w.url, body) : { ...endpointResponse('https://ok.example', body) }
        attempts.push({ at: t, url: w.url, code: res.code, ms: res.ms, body: res.body, error: failing ? `HTTP ${res.code}` : null, signature: `t=${Math.floor(Date.parse(t) / 1000)},v1=${signatureFor(body, `${w.id}:1`)}` })
        if (!failing) break
        const wait = RETRY_MINUTES[n - 1]
        if (wait === undefined) break
        t = new Date(Date.parse(t) + wait * 60000).toISOString()
      }
      const done = !failing
      const dead = failing && attempts.length >= MAX_ATTEMPTS
      out.push({
        id: `dl_${e.id.slice(3)}${w.id.slice(3, 6)}`,
        webhookId: w.id,
        eventId: e.id,
        status: done ? 'succeeded' : dead ? 'dead' : 'retrying',
        attempts,
        nextAttemptAt: done || dead ? null : t,
        createdAt: e.occurredAt,
        replayOf: null,
      })
    }
  }
  return out
})()

/* ---------------------------------------------------------------------------
   Schedule — templates, slots, holds, generation log
--------------------------------------------------------------------------- */

/**
 * @param {string} id @param {string} offeringId @param {string} name
 * @param {object} rule The days, the start and anything else this template sets.
 */
const template = (id, offeringId, name, rule) => ({
  id, offeringId, name,
  days: /** @type {number[]} */ ([]),
  anchor: /** @type {'fixed'|'sunset'} */ ('fixed'),
  time: /** @type {string | null} */ (null),
  offsetMinutes: /** @type {number | null} */ (null),
  variantId: /** @type {string | null} */ (null),
  capacity: /** @type {number | null} */ (null),
  validFrom: '2026-03-01',
  validTo: /** @type {string | null} */ (null),
  horizonDays: workspace.scheduling.horizonDays,
  status: /** @type {'active'|'paused'} */ ('active'),
  createdAt: zonedInstant('2026-02-20', '10:00', TZ),
  createdBy: 'Hasnat Siddiqui',
  audit: /** @type {{ id: string, at: string, actor: string, action: string, reason?: string }[]} */ ([]),
  ...rule,
  // The version an editor opened; every save moves it on (PRD §23.3).
  updatedAt: /** @type {string} */ (rule.createdAt ?? zonedInstant('2026-02-20', '10:00', TZ)),
})

/**
 * Schedule templates (SDD §6.3, PRD §11.3 Screen 13). Each builds one
 * offering's departures on a weekly pattern, 120 days ahead. They are laid out
 * so no two put the same hull out at once; the sunset ones follow the sun, so
 * Serenity's leaves at 5:45 PM tonight and at 3:45 PM by Christmas.
 */
export const scheduleTemplates = [
  template('tpl-serenity-half-day', 'serenity-half-day', 'Weekday private mornings', { days: [1, 3, 5], time: '10:00', variantId: 'morning' }),
  template('tpl-serenity-dolphin', 'serenity-dolphin', 'Dolphin mornings', { days: [2, 4, 6], time: '10:00' }),
  template('tpl-serenity-sunset', 'serenity-sunset', 'Weekend sunsets', { days: [5, 6, 0], anchor: 'sunset', offsetMinutes: 105 }),
  template('tpl-sea-breeze-coastal', 'sea-breeze-coastal', 'Coastal weekdays', { days: [1, 2, 3, 4, 5], time: '11:00', variantId: 'four' }),
  template('tpl-sea-breeze-half-day', 'sea-breeze-half-day', 'Weekend mornings', { days: [6, 0], time: '09:00', variantId: 'morning' }),
  template('tpl-wanderlust-sunset', 'wanderlust-sunset', 'Sunset under sail', {
    days: [4, 5, 6, 0], anchor: 'sunset', offsetMinutes: 120,
    validFrom: '2026-03-14', createdAt: zonedInstant('2026-03-14', '10:30', TZ),
  }),
  template('tpl-wanderlust-half-day', 'wanderlust-half-day', 'Weekend mornings', {
    days: [6, 0], time: '09:00', variantId: 'morning',
    validFrom: '2026-03-14', createdAt: zonedInstant('2026-03-14', '10:32', TZ),
  }),
  template('tpl-azure-half-day', 'azure-half-day', 'Private mornings', { days: [2, 3, 4, 5, 6, 0], time: '10:00', variantId: 'morning' }),
]

const OFFERINGS = byId(offerings)
const FLEETS = byId(fleets)

/** The sample schedule starts on the Monday of the sample week. */
const SCHEDULE_FROM = '2026-09-07'

/**
 * What a template needs to know about its offering — the zone, the
 * coordinates sunset is worked out for, and the trip's length.
 *
 * @param {(typeof scheduleTemplates)[number]} t
 */
function templateContext(t) {
  const o = OFFERINGS[t.offeringId]
  const y = YACHTS[o.yachtId]
  const fleet = resolveFleet(FLEETS[y.fleetId], /** @type {any} */ ({ regions, marinas, workspace }))
  const experience = EXPERIENCES[o.experienceId]
  return {
    offering: o,
    yacht: y,
    experience,
    timezone: y.timezoneOverride || fleet.timezone,
    coordinates: o.departurePoint ? null : fleet.coordinates,
    minutes: tripMinutes(experience, t.variantId),
  }
}

/** A slot record as the API returns it. @param {object} fields */
const slot = (fields) => ({
  variantId: /** @type {string | null} */ (null),
  capacity: /** @type {number | null} */ (null),
  priceOverride: /** @type {import('../domain/money').Money | null} */ (null),
  status: /** @type {'open'|'closed'|'cancelled'} */ ('open'),
  templateId: /** @type {string | null} */ (null),
  label: /** @type {string | null} */ (null),
  note: '',
  closedReason: /** @type {string | null} */ (null),
  cancelledReason: /** @type {string | null} */ (null),
  audit: /** @type {{ id: string, at: string, actor: string, action: string, reason?: string }[]} */ ([]),
  ...fields,
  updatedAt: fields.createdAt,
})

/**
 * A template's departures from the start of the sample week to its horizon,
 * built with the same rule the template builder previews. The nightly run
 * adds one day at the far end, so each slot is dated from the night it was
 * made.
 *
 * @param {(typeof scheduleTemplates)[number]} t
 */
function generate(t) {
  const c = templateContext(t)
  // A hull out of service stops the nightly run extending its schedule
  // (SDD §4.10) — Azure's stopped when it went into maintenance on Sep 9.
  const through = addDays(c.yacht.status === 'active' ? workspace.today : '2026-09-09', t.horizonDays)
  const out = []
  for (let date = SCHEDULE_FROM; date <= through; date = addDays(date, 1)) {
    if (outsidePattern(t, c.offering.season, date)) continue
    const d = departureOn(t, date, c)
    if (!d.ok) continue
    const generatedOn = addDays(date, -t.horizonDays)
    out.push(
      slot({
        id: slotKey(t.id, date),
        offeringId: c.offering.id,
        yachtId: c.yacht.id,
        experienceId: c.experience.id,
        variantId: t.variantId,
        starts_at: d.starts_at,
        ends_at: d.ends_at,
        timezone: c.timezone,
        capacity: t.capacity,
        source: 'template',
        templateId: t.id,
        createdAt: generatedOn > t.createdAt.slice(0, 10) ? at(generatedOn, '02:00') : t.createdAt,
        createdBy: 'Nightly schedule',
      }),
    )
  }
  return out
}

/**
 * Departures added by hand: a charter window around a wedding enquiry, and
 * another far beyond the 120-day schedule — the normal path for weddings
 * (SDD §5.3.8, PRD §24).
 */
const charterWindows = [
  slot({
    id: 'slot-garcia-wedding', offeringId: 'serenity-celebration', yachtId: 'serenity', experienceId: 'celebration',
    starts_at: at('2026-10-17', '15:00'), ends_at: at('2026-10-17', '18:00'), timezone: TZ,
    source: 'charter_window', label: 'Garcia wedding',
    note: 'Ceremony on the foredeck at 3:30 PM. Kept open for the couple while quote AQ-1055 is with them.',
    createdAt: at('2026-09-09', '10:20'), createdBy: 'Rachel Moore',
  }),
  slot({
    id: 'slot-moreau-wedding', offeringId: 'serenity-celebration', yachtId: 'serenity', experienceId: 'celebration',
    starts_at: at('2027-05-22', '16:00'), ends_at: at('2027-05-22', '20:00'), timezone: TZ,
    source: 'charter_window', label: 'Moreau wedding',
    note: 'Enquiry by phone. Beyond the 120-day schedule, so added by hand.',
    createdAt: at('2026-09-10', '15:05'), createdBy: 'Hasnat Siddiqui',
  }),
]

const LIVE = ['held', 'pending_payment', 'confirmed', 'checked_in', 'in_progress']

/**
 * A one-time departure for each live booking the schedule doesn't cover — a
 * sailing staff added at a guest's request before it was sold.
 *
 * @param {ReturnType<typeof generate>} generated
 */
function oneTimeSlots(generated) {
  return bookings
    .filter((b) => LIVE.includes(b.status) && !generated.some((sl) => isOnSlot(sl, b)))
    .map((b) =>
      slot({
        id: `slot-${b.id}`,
        offeringId: b.offeringId,
        yachtId: b.yachtId,
        experienceId: b.experienceId,
        variantId: b.variantId,
        starts_at: b.starts_at,
        ends_at: addMinutes(b.starts_at, tripMinutes(EXPERIENCES[b.experienceId], b.variantId)),
        timezone: b.timezone,
        source: 'one_time',
        note: 'Added at the guest’s request, outside the usual schedule.',
        createdAt: addMinutes(b.bookedAt, -30),
        createdBy: 'Rachel Moore',
      }),
    )
}

/** A slot's hull time, buffers included. @param {{ yachtId: string, experienceId: string, starts_at: string, ends_at: string }} sl */
function hullTime(sl) {
  const y = YACHTS[sl.yachtId]
  return occupiedWindow(sl, tripBuffers({ ...y, buffers: yachtBuffers(y, workspace.defaults) }, EXPERIENCES[sl.experienceId]))
}

/**
 * Every slot. Where a departure added by hand overlaps a scheduled one on the
 * same hull, staff closed the scheduled one — closed, not deleted, with the
 * reason on it.
 */
function seedSlots() {
  const generated = scheduleTemplates.flatMap(generate)
  const added = [...charterWindows, ...oneTimeSlots(generated)]
  const reconciled = generated.map((sl) => {
    const mine = hullTime(sl)
    const clash = added.find((x) => {
      if (x.yachtId !== sl.yachtId) return false
      const theirs = hullTime(x)
      return mine.from < theirs.to && theirs.from < mine.to
    })
    if (!clash) return sl
    const reason = clash.label
      ? `Closed for the ${clash.label} charter window.`
      : `Closed — the ${formatTime(clash.starts_at, clash.timezone)} departure replaces it.`
    return {
      ...sl,
      status: 'closed',
      closedReason: reason,
      updatedAt: clash.createdAt,
      audit: [{ id: `${sl.id}-a1`, at: clash.createdAt, actor: clash.createdBy, action: 'Closed · Open → Closed', reason }],
    }
  })
  return [...reconciled, ...added].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
}

export const slots = seedSlots()

/**
 * Checkout holds (SDD §3.8): seats set aside for 15 minutes while a customer
 * pays. Two are in progress on tomorrow's departures and run out a few
 * minutes after the console opens; the third already lapsed and gave its
 * seats back.
 */
export const holds = [
  {
    id: 'hold-2f7a', slotId: slotKey('tpl-serenity-dolphin', '2026-09-12'), seats: 3, channel: 'website', token: 'h_2f7a91',
    startedAt: addMinutes(workspace.now, -3), expiresAt: addMinutes(workspace.now, 12), status: 'active',
  },
  {
    id: 'hold-8c1d', slotId: slotKey('tpl-serenity-sunset', '2026-09-12'), seats: 6, channel: 'widget', token: 'h_8c1d04',
    startedAt: addMinutes(workspace.now, -6), expiresAt: addMinutes(workspace.now, 9), status: 'active',
  },
  {
    id: 'hold-41be', slotId: slotKey('tpl-wanderlust-half-day', '2026-09-12'), seats: 4, channel: 'website', token: 'h_41be77',
    startedAt: addMinutes(workspace.now, -52), expiresAt: addMinutes(workspace.now, -37), status: 'expired',
  },
]

/**
 * The generation log (SDD §6.3 "schedule_generation_runs"): the last two
 * nightly passes that changed something. Each extends a template one day
 * further out — or, for a hull out of service, says why it didn't.
 */
function nightlyRuns() {
  const runs = []
  for (const night of ['2026-09-10', '2026-09-11']) {
    for (const t of scheduleTemplates) {
      const c = templateContext(t)
      const date = addDays(night, t.horizonDays)
      const covered = !outsidePattern(t, c.offering.season, date)
      const suppressed = c.yacht.status !== 'active'
      if (!covered) continue
      runs.push({
        id: `run-${t.id}-${night}`,
        templateId: t.id,
        at: at(night, '02:00'),
        actor: 'Nightly schedule',
        trigger: 'nightly',
        created: suppressed ? 0 : 1,
        updated: 0,
        closed: 0,
        kept: 0,
        skipped: suppressed ? 1 : 0,
        notes: suppressed ? [`${c.yacht.name} is ${statusPhrase(c.yacht.status)} — no new departures until it returns to service.`] : [],
        through: date,
      })
    }
  }
  return runs.sort((a, b) => b.at.localeCompare(a.at))
}

export const generationRuns = nightlyRuns()

/** Everything the store starts from. */
export function createSeed() {
  return structuredClone({
    workspace,
    // The sample workspace opens signed in; signing out shows the staff sign-in (Screen 1).
    session: { userId: 'u-hasnat', role: 'Owner admin', signedIn: true },
    pendingLogin: null,
    loginLocks: /** @type {Record<string, { count: number, until: string | null }>} */ ({}),
    staff,
    pricingRules,
    seasons,
    rateCards,
    feeRules,
    taxRules,
    discounts,
    credits,
    cancellationPolicies,
    depositPolicies,
    weatherPolicies,
    regions,
    marinas,
    pickups,
    fleets,
    yachtCategories,
    amenityVocabulary,
    yachts,
    experiences,
    offerings,
    // Online booking: how items are grouped for guests, the first being the default (domain/embeds.js).
    bookingFlows,
    // Booking widgets for the operator's website, and the cover photo each region shows on one (domain/widgets.js).
    widgets,
    regionPhotos,
    addons,
    customers,
    crew,
    crewUnavailability,
    resources,
    enquiries,
    // The sample proposals' client links; connected, the booking service keeps them.
    proposalTokens,
    maintenance,
    blackouts,
    serviceLog,
    bookings,
    scheduleTemplates,
    slots,
    holds,
    generationRuns,
    documentTemplates,
    // Connected, which tour types ask for which document — on the sample workspace that's each tour type's own `documents`.
    documentLinks: /** @type {{ id: string, tourTypeId: string, templateId: string, code: string, isRequired: boolean, beforeConfirmation: boolean, status: 'active' | 'archived' }[]} */ ([]),
    // The crew app on this device: who's signed in, whether there's signal, what's waiting to sync.
    crewSession: null,
    crewDevice: { offline: false },
    crewQueue: [],
    crewSyncLog: [],
    // My Trips on this device: who's signed in, the sign-in links sent, and what the platform would have emailed.
    portalSession: null,
    portalLinks: [],
    mailbox: [],
    apiKeys,
    invoices,
    settingsAudit,
    emailOverrides,
    webhooks,
    events,
    webhookDeliveries,
    sweeps,
    disputes,
    orphanedPayments,
    payouts,
    payoutNotes,
    reconciliationRuns,
    // What a console connected to the API has loaded from it, per module (api/source.js). The sample workspace loads nothing.
    sync: /** @type {Record<string, { status: 'idle' | 'loading' | 'ready' | 'error', error: string | null }>} */ ({}),
  })
}
