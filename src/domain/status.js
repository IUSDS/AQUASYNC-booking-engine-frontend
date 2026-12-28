/**
 * The status system (PRD §7.3).
 *
 * One badge vocabulary, used identically across the console, the customer
 * portal, the crew app, the dock tablet and transactional email. Records carry
 * machine codes (the SDD's enums); the maps below turn a code into the words a
 * person reads, and every label resolves to one of five tones. A tone is never
 * the only signal — the label always carries the meaning too (PRD §7.6, WCAG).
 *
 * A booking's lifecycle and its payment progress are separate axes. "Confirmed"
 * says the trip is on; "Deposit paid" or "Balance overdue" says where the money
 * is. Keeping them apart means a booking can be both without a combined state
 * for every pairing.
 *
 * @typedef {'success'|'warning'|'critical'|'active'|'neutral'} StatusTone
 *
 * @typedef {'quote'|'held'|'pending_payment'|'confirmed'|'checked_in'|'in_progress'
 *   |'completed'|'cancelled_by_customer'|'cancelled_by_operator'|'rebooked'
 *   |'no_show'|'expired'|'abandoned'} BookingStatus
 *
 * @typedef {'draft'|'sent'|'open'|'accepted'|'expired'|'superseded'} QuoteState
 */

/** @type {Record<BookingStatus, string>} */
export const BOOKING_STATUS = {
  quote: 'Quote',
  held: 'Hold',
  pending_payment: 'Pending payment',
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled_by_customer: 'Cancelled by customer',
  cancelled_by_operator: 'Cancelled by operator',
  rebooked: 'Rebooked',
  no_show: 'No-show',
  expired: 'Expired',
  abandoned: 'Abandoned',
}

/** @type {Record<QuoteState, string>} */
export const QUOTE_STATE = {
  draft: 'Quote draft',
  sent: 'Quote sent',
  // Connected: priced by the booking service and valid until it expires — it has no draft or send.
  open: 'Quote open',
  accepted: 'Quote accepted',
  expired: 'Quote expired',
  superseded: 'Superseded',
}

export const YACHT_STATUS = {
  draft: 'Draft',
  active: 'Active',
  maintenance: 'Maintenance',
  offline: 'Offline',
  seasonal_layup: 'Seasonal layup',
  retired: 'Retired',
}

/** Tour type lifecycle (SDD §3.5). Retiring never deletes historical bookings. */
export const EXPERIENCE_STATUS = {
  draft: 'Draft',
  published: 'Published',
  paused: 'Paused',
  retired: 'Retired',
}

/** Offering lifecycle (SDD §3.6). Only an active offering is sellable. */
export const OFFERING_STATUS = {
  draft: 'Draft',
  active: 'Active',
  paused: 'Paused',
  retired: 'Retired',
}

export const ASSIGNMENT_STATE = {
  proposed: 'Proposed',
  offered: 'Offered',
  accepted: 'Accepted',
  declined: 'Declined',
  completed: 'Completed',
  released: 'Released',
}

export const DOCUMENT_STATE = {
  awaiting: 'Awaiting signature',
  signed: 'Signed',
  declined: 'Declined',
  voided: 'Voided',
  expired: 'Expired',
}

/** @type {Record<StatusTone, string>} */
export const TONE_CLASS = {
  success: 'bg-status-default-bg text-status-default-fg',
  warning: 'bg-status-warning-bg text-status-warning-fg',
  critical: 'bg-status-critical-bg text-status-critical-fg',
  active: 'bg-status-active-bg text-status-active-fg',
  neutral: 'bg-status-neutral-bg text-status-neutral-fg',
}

/**
 * Label → tone, grouped by the lifecycles PRD §7.3 enumerates. Adding a state
 * is a one-line change here rather than a change in every screen that renders
 * it.
 *
 * @type {Record<string, StatusTone>}
 */
const TONES = {
  // A departure on the booking site, for a party of a given size
  Bookable: 'success',
  'Not bookable': 'warning',
  // A step of the operator's setup checklist
  Configured: 'success',
  Required: 'warning',
  // Booking lifecycle
  Quote: 'neutral',
  Hold: 'active',
  'Pending payment': 'warning',
  Confirmed: 'success',
  'Checked in': 'active',
  'In progress': 'active',
  Completed: 'success',
  'Cancelled by customer': 'critical',
  'Cancelled by operator': 'critical',
  Cancelled: 'critical',
  Rebooked: 'neutral',
  'No-show': 'critical',
  Expired: 'critical',
  Abandoned: 'neutral',
  'Needs re-accommodation': 'warning',
  'Ready for check-in': 'success',

  // Payment progress
  'Deposit paid': 'success',
  'Paid in full': 'success',
  'Deposit due': 'warning',
  'Balance due': 'warning',
  'Balance overdue': 'critical',
  'Payment failed': 'critical',
  'Orphaned payment': 'critical',
  Refunded: 'success',
  'Partially refunded': 'warning',
  'Refund requested': 'warning',
  'No payment due': 'neutral',
  Disputed: 'critical',

  // Payment schedule lines
  Scheduled: 'neutral',
  Due: 'warning',
  Paid: 'success',
  Overdue: 'critical',
  Waived: 'neutral',

  // Quotes
  'Quote draft': 'neutral',
  'Quote sent': 'warning',
  'Quote open': 'active',
  'Quote expiring': 'warning',
  'Quote accepted': 'success',
  'Quote expired': 'critical',
  Superseded: 'neutral',

  // Sales — a deal's stage, and a proposal's status
  'Deal new': 'active',
  'Deal qualified': 'neutral',
  'Deal proposal': 'warning',
  'Deal contract': 'active',
  'Deal deposit': 'warning',
  'Deal booked': 'success',
  'Deal lost': 'critical',
  Opened: 'active',
  Approved: 'success',
  'Turned down': 'critical',
  Withdrawn: 'neutral',

  // Yacht / offering lifecycle
  Draft: 'neutral',
  Active: 'success',
  Published: 'success',
  Maintenance: 'warning',
  Offline: 'critical',
  'Seasonal layup': 'neutral',
  Paused: 'neutral',
  Retired: 'neutral',
  'Not offered': 'neutral',
  'Not selling': 'warning',
  'Quote only': 'neutral',

  // Certificates
  Valid: 'success',
  Expiring: 'warning',
  Missing: 'critical',

  // Calendar departures (slots) — "Paused" and "Active" also label templates
  Open: 'success',
  Booked: 'success',
  Held: 'active',
  Full: 'neutral',
  Closed: 'neutral',
  Blocked: 'warning',
  Unavailable: 'warning',
  Sailed: 'neutral',
  Unsold: 'neutral',

  // Maintenance windows and blackouts
  'Awaiting sign-off': 'warning',
  'In effect': 'active',
  Upcoming: 'neutral',
  Lifted: 'neutral',

  // Crew
  Proposed: 'neutral',
  Offered: 'active',
  Accepted: 'success',
  Declined: 'critical',
  Released: 'neutral',
  Unassigned: 'warning',
  'Captain needed': 'warning',
  Away: 'warning',
  'Over-booked': 'critical',
  Inactive: 'neutral',
  Eligible: 'success',
  'Not eligible': 'critical',
  'Certificate expired': 'critical',
  'Certificate expiring': 'warning',

  // Pricing — rate cards, rules, credits
  Archived: 'neutral',
  'In force': 'success',
  'Starts later': 'active',
  Ended: 'neutral',
  Unredeemed: 'success',
  'Partly used': 'active',
  Used: 'neutral',
  Void: 'critical',

  // Dock — check-in, damage holds, who's aboard
  'Hold needed': 'warning',
  'Check-in blocked': 'warning',
  'Hold authorized': 'active',
  'Hold released': 'neutral',
  'Damage charged': 'critical',
  Aboard: 'success',
  'Not here': 'neutral',
  Done: 'success',
  'To do': 'warning',

  // Customers — lifecycle (SDD §3.11), consents, privacy requests
  Lead: 'neutral',
  Customer: 'active',
  Repeat: 'success',
  Dormant: 'neutral',
  Erased: 'neutral',
  'Opted in': 'success',
  'Opted out': 'neutral',
  'Not asked': 'neutral',
  'Request open': 'warning',

  // Payments — attempts, disputes, reconciliation (SDD §3.13)
  Captured: 'success',
  'Requires action': 'warning',
  Chargeback: 'critical',
  'Needs response': 'critical',
  'Under review': 'active',
  Won: 'success',
  Lost: 'critical',
  Matched: 'success',
  Variance: 'critical',
  Explained: 'neutral',
  Balanced: 'success',
  'Needs attention': 'warning',

  // Integrations — webhook deliveries and endpoints
  Delivered: 'success',
  Pending: 'neutral',
  Retrying: 'warning',
  'Dead-lettered': 'critical',
  'Test failed': 'critical',
  Healthy: 'success',
  Failing: 'critical',
  'No deliveries yet': 'neutral',

  // Settings — domains, email, staff, keys, modules
  'Waiting for DNS': 'warning',
  'Issuing certificate': 'active',
  Live: 'success',
  'Check the record': 'critical',
  Verified: 'success',
  Recommended: 'warning',
  Customised: 'active',
  Standard: 'neutral',
  Invited: 'warning',
  Deactivated: 'neutral',
  'MFA on': 'success',
  'MFA off': 'warning',
  Revoked: 'neutral',
  'Not on plan': 'neutral',

  // Documents
  Sent: 'success',
  'Documents pending': 'warning',
  'Awaiting signature': 'warning',
  Signed: 'success',
  Voided: 'neutral',
}

/**
 * @param {string} status A display label.
 * @returns {StatusTone}
 */
export function toneFor(status) {
  return TONES[status] ?? 'neutral'
}
