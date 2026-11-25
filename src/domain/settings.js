/**
 * Settings & branding (PRD §11.3 Screen 34): the choices a company makes
 * once and everything else reads — currency, locale, units, the booking
 * reference, default policies, how the booking site looks, where it lives,
 * who emails come from, who can sign in and what they see, and which modules
 * the plan switches on.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 */

export const CURRENCIES = { USD: 'US dollar · $', EUR: 'Euro · €', GBP: 'Pound sterling · £', AUD: 'Australian dollar · A$' }
export const LOCALES = { 'en-US': 'English (US) · Sep 11, 2026 · $1,250.00', 'en-GB': 'English (UK) · 11 Sep 2026 · £1,250.00', 'es-US': 'Español (EE. UU.) · 11 sept 2026', 'fr-FR': 'Français · 11 sept. 2026 · 1 250,00 €' }
export const TIMEZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Pacific/Honolulu', 'Europe/London', 'Europe/Madrid', 'Australia/Sydney']
export const MEASUREMENTS = { imperial: 'Feet and knots', metric: 'Metres and knots' }
export const FONTS = { 'DM Sans': 'DM Sans — clean, modern', Manrope: 'Manrope — geometric, confident', Georgia: 'Georgia — classic serif' }
export const BUTTON_STYLES = { pill: 'Pill', rounded: 'Rounded', square: 'Square' }

/**
 * The emails the platform sends, each with its default wording. Staff can
 * override the subject and opening paragraph; the booking details, price
 * breakdown and links are always added below and can't be edited out.
 */
export const EMAIL_TEMPLATES = {
  booking_confirmation: { label: 'Booking confirmation', when: 'When a booking is confirmed.', subject: 'You’re booked: {{trip}} on {{departure}}', intro: 'Thank you, {{first_name}} — your trip is confirmed. Everything you need is below, with the documents to sign before you sail.' },
  quote: { label: 'Quote', when: 'When staff send a quote.', subject: 'Your quote for {{trip}}', intro: 'Here’s the quote we discussed, {{first_name}}. It holds until the date shown; accept it online and the trip is yours.' },
  payment_reminder: { label: 'Balance reminder', when: 'Three days before an instalment is due, and when an automatic charge fails.', subject: 'Your balance for {{trip}} is due {{due_date}}', intro: 'A reminder, {{first_name}}: the balance for your trip is due soon. Pay it in My Trips, or reply and we’ll call you.' },
  documents: { label: 'Documents to sign', when: 'With the confirmation, and whenever staff resend them.', subject: 'Before you sail: sign your charter agreement and waivers', intro: 'Each guest signs their own waiver — share this link with your party. It takes a minute on a phone.' },
  trip_reminder: { label: 'Trip reminder', when: 'The day before departure.', subject: 'Tomorrow: {{trip}} from {{marina}}', intro: 'We’re looking forward to tomorrow, {{first_name}}. Arrive 20 minutes early; the safety briefing is attached.' },
  review_request: { label: 'Review request', when: 'When the boat is back and the trip completes.', subject: 'Thanks for sailing with {{company}}', intro: 'We hope you had a wonderful day on the water. Would you tell us how it went?' },
  cancellation: { label: 'Cancellation', when: 'When a booking is cancelled, by them or by us.', subject: 'Your booking {{booking}} is cancelled', intro: 'Your booking has been cancelled. Any refund due is on its way to the card you paid with.' },
}

/** What the email placeholders fill in. */
export const EMAIL_PLACEHOLDERS = ['first_name', 'company', 'trip', 'departure', 'marina', 'booking', 'due_date']

/**
 * Modules the plan switches on (PRD Screen 34). A module that's off takes its
 * screens out of the navigation and its step out of the flow; nothing it
 * recorded is deleted.
 */
export const MODULES = {
  dock: { label: 'Dock mode', what: 'The day sheet, check-in on a tablet and the passenger manifest.', onPlan: true },
  damageHolds: { label: 'Damage holds', what: 'Authorise a card hold at check-in for tour types that ask for one.', onPlan: true },
  resources: { label: 'Resources & equipment', what: 'Paddleboards, tenders and the like, with stock checked at booking.', onPlan: true },
  integrations: { label: 'Integrations', what: 'Webhooks to your accounting, CRM and chat.', onPlan: true },
  memberships: { label: 'Memberships & points', what: 'Annual memberships, member pricing and a points ledger.', onPlan: false },
  marketplace: { label: 'Marketplace listings', what: 'Sell your departures on partner marketplaces.', onPlan: false },
}

/** @typedef {keyof typeof MODULES} ModuleKey */

/**
 * Is a module switched on? Anything not recorded is on — a module only goes
 * away when someone turns it off.
 *
 * @param {{ modules?: Record<string, boolean> } | undefined} workspace
 * @param {string} key
 */
export const moduleOn = (workspace, key) => workspace?.modules?.[key] !== false

/** @param {string} hex */
function luminance(hex) {
  const n = hex.replace('#', '')
  const full = n.length === 3 ? n.split('').map((c) => c + c).join('') : n
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * WCAG contrast ratio between two colours (1 to 21).
 *
 * @param {string} a
 * @param {string} b
 */
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return Math.round(((x + 0.05) / (y + 0.05)) * 10) / 10
}

/** @param {string} hex */
export const isHex = (hex) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)

/**
 * The text colour that reads on a background — white or near-black, whichever
 * has more contrast.
 *
 * @param {string} hex
 */
export const textOn = (hex) => (contrast(hex, '#ffffff') >= contrast(hex, '#14202f') ? '#ffffff' : '#14202f')

export { formatLength } from './units'

/** The custom-domain states, in order (PRD Screen 34 "status states"). */
export const DOMAIN_STATES = {
  pending_dns: { label: 'Waiting for DNS', step: 1 },
  verifying: { label: 'Issuing certificate', step: 2 },
  active: { label: 'Live', step: 3 },
  failed: { label: 'Check the record', step: 1 },
}

/** The address the booking site is served from on the platform. @param {State} s */
export const platformHost = (s) => `${s.workspace.domains.subdomain}.aquasync.app`

/**
 * Why a subdomain can't be used.
 *
 * @param {string} name
 */
export function subdomainProblem(name) {
  if (!/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(name)) return 'Use 3–32 lowercase letters, numbers or hyphens, starting and ending with a letter or number.'
  if (['www', 'app', 'admin', 'api', 'mail', 'aquasync', 'help', 'status'].includes(name)) return 'That name is reserved.'
  return null
}

/**
 * Why a custom domain can't be used.
 *
 * @param {string} host
 */
export function hostProblem(host) {
  const h = host.trim().toLowerCase()
  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(h)) return 'Enter a domain like book.yourcompany.com.'
  if (h.split('.').length < 3) return 'Use a subdomain, like book.yourcompany.com — the bare domain usually hosts your main website.'
  if (h.endsWith('.aquasync.app')) return 'That’s a platform address. Use your own domain.'
  return null
}

export { scopedState, scopeLabel } from './scope'
