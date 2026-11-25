import { isCaptured } from './bookings'

/**
 * Events and webhooks (PRD §11.3 Screen 32, SDD §10.5, §8.5): every recorded
 * fact about a booking — and a few about the schedule — written to the outbox
 * in the same commit as the change itself, then delivered to each subscribed
 * endpoint, signed, retried with backoff and dead-lettered when it can't get
 * through.
 *
 * Nothing calls "emit". `deriveEvents` compares the state before and after a
 * commit and names what happened, so an action can't change a booking and
 * forget to tell anyone.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 */

/** The payload version every event carries (SDD §8.5 `X-Api-Version`). */
export const API_VERSION = '2026-07-01'

/** The event catalog (SDD §10.5): what each event means and when it's sent. */
export const EVENT_TYPES = {
  BOOKING_CREATED: { group: 'Bookings', when: 'A booking or a quote is created — online, by phone, at the dock, or recovered from a captured payment.' },
  BOOKING_CONFIRMED: { group: 'Bookings', when: 'A booking is confirmed: paid online, booked by staff, or a quote accepted.' },
  BOOKING_UPDATED: { group: 'Bookings', when: 'The date, yacht, party size or price of a booking changes, or a check-in is undone.' },
  BOOKING_CANCELLED: { group: 'Bookings', when: 'A booking is cancelled, by the customer or by the operator.' },
  BOOKING_REBOOKED: { group: 'Bookings', when: 'A booking is moved to another date or yacht. A new booking is created for the new trip.' },
  BOOKING_CHECKED_IN: { group: 'Trip day', when: 'The party is checked in at the dock.' },
  BOOKING_COMPLETED: { group: 'Trip day', when: 'The boat is back and the trip is complete.' },
  BOOKING_NO_SHOW: { group: 'Trip day', when: 'The party didn’t arrive and was marked a no-show.' },
  PAYMENT_CAPTURED: { group: 'Money', when: 'Money is taken: online, by phone, at the dock, or by the collection sweep.' },
  PAYMENT_FAILED: { group: 'Money', when: 'A charge is declined, or waits on the customer’s bank (3-D Secure).' },
  REFUND_ISSUED: { group: 'Money', when: 'A refund is made, from the booking’s cancellation terms.' },
  BALANCE_DUE_SOON: { group: 'Money', when: 'An instalment falls due within three days. Sent by the morning collection sweep.' },
  CREW_ASSIGNED: { group: 'Crew', when: 'A crew member accepts a role on a trip.' },
  CREW_DECLINED: { group: 'Crew', when: 'A crew member declines an offer.' },
  DOCUMENT_SIGNED: { group: 'Documents', when: 'A charter agreement or a guest’s waiver is signed.' },
  AVAILABILITY_CANCELLED: { group: 'Schedule', when: 'A departure is cancelled on the calendar.' },
  MAINTENANCE_SCHEDULED: { group: 'Schedule', when: 'A yacht is booked out for maintenance.' },
}

/** @typedef {keyof typeof EVENT_TYPES} EventType */

/** Minutes after each failed attempt before the next: 7 attempts over a day and a half, then the dead-letter queue. */
export const RETRY_MINUTES = [1, 5, 30, 120, 360, 1440]
export const MAX_ATTEMPTS = RETRY_MINUTES.length + 1

/** Booking statuses that mean "confirmed or beyond". */
const CONFIRMED = new Set(['confirmed', 'checked_in', 'in_progress', 'completed'])

/** The event a booking's new status announces. */
const STATUS_EVENTS = /** @type {Record<string, EventType>} */ ({
  confirmed: 'BOOKING_CONFIRMED',
  cancelled_by_customer: 'BOOKING_CANCELLED',
  cancelled_by_operator: 'BOOKING_CANCELLED',
  rebooked: 'BOOKING_REBOOKED',
  checked_in: 'BOOKING_CHECKED_IN',
  completed: 'BOOKING_COMPLETED',
  no_show: 'BOOKING_NO_SHOW',
})

/**
 * The full snapshot a booking event carries — v1.0's versioning discipline:
 * a consumer never has to call back to know what the booking is now.
 *
 * @param {{ yachts: { id: string, name: string }[], experiences: { id: string, name: string }[] }} s
 * @param {Booking} b
 */
export function bookingPayload(s, b) {
  const captured = b.payments.filter(isCaptured).reduce((n, p) => n + p.amount.amount_cents, 0)
  const refunded = b.refunds.reduce((n, r) => n + r.amount.amount_cents, 0)
  const currency = b.price.total.currency
  return {
    booking_id: b.id,
    status: b.status,
    channel: b.channel,
    yacht: { id: b.yachtId, name: s.yachts.find((y) => y.id === b.yachtId)?.name ?? null },
    experience: { id: b.experienceId, name: s.experiences.find((x) => x.id === b.experienceId)?.name ?? null },
    starts_at: b.starts_at,
    ends_at: b.ends_at,
    timezone: b.timezone,
    party: b.party,
    total: { amount_cents: b.price.total.amount_cents, currency },
    paid: { amount_cents: captured - refunded, currency },
    customer: { id: b.customerId, name: b.contact?.name ?? null, email: b.contact?.email ?? null },
  }
}

/**
 * Name what happened between two states. Each event is a type, the record it
 * is about and its payload; ids and timestamps are added by the store.
 *
 * @param {State} prev
 * @param {State} next
 * @returns {{ type: EventType, subject: string, data: Record<string, unknown> }[]}
 */
export function deriveEvents(prev, next) {
  /** @type {{ type: EventType, subject: string, data: Record<string, unknown> }[]} */
  const out = []
  if (prev.bookings !== next.bookings) {
    const before = new Map(prev.bookings.map((b) => [b.id, b]))
    for (const b of next.bookings) {
      const a = before.get(b.id)
      if (a === b) continue
      const booking = bookingPayload(next, b)
      /** @param {EventType} type @param {Record<string, unknown>} [extra] */
      const push = (type, extra = {}) => out.push({ type, subject: b.id, data: { booking, ...extra } })
      if (!a) {
        push('BOOKING_CREATED', b.rebookedFrom ? { rebooked_from: b.rebookedFrom } : {})
        if (CONFIRMED.has(b.status)) push('BOOKING_CONFIRMED')
      } else if (a.status !== b.status) {
        const type = STATUS_EVENTS[b.status]
        if (type) push(type, b.status === 'rebooked' ? { rebooked_to: b.rebookedTo } : {})
        else push('BOOKING_UPDATED', { change: `status ${a.status} → ${b.status}` })
      } else if (a.starts_at !== b.starts_at || a.yachtId !== b.yachtId || a.guests.length !== b.guests.length || a.price.total.amount_cents !== b.price.total.amount_cents) {
        push('BOOKING_UPDATED', { change: a.guests.length !== b.guests.length ? 'party' : a.starts_at !== b.starts_at ? 'date' : a.yachtId !== b.yachtId ? 'yacht' : 'price' })
      }

      const paid = new Set((a?.payments ?? []).map((p) => p.id))
      for (const p of b.payments) {
        if (paid.has(p.id) || p.transferredFrom) continue
        push(isCaptured(p) ? 'PAYMENT_CAPTURED' : 'PAYMENT_FAILED', {
          payment: { id: p.id, amount: p.amount, method: p.method, reference: p.reference, state: p.state ?? 'captured', ...(p.error ? { error: p.error } : {}), automatic: Boolean(p.auto) },
        })
      }
      // A refund is issued when the gateway confirms it, not when it's asked for.
      const wasDone = new Set((a?.refunds ?? []).filter((r) => r.state === 'completed').map((r) => r.id))
      for (const r of b.refunds) {
        if (wasDone.has(r.id) || r.kind === 'chargeback' || r.state !== 'completed') continue
        push('REFUND_ISSUED', { refund: { id: r.id, amount: r.amount, reference: r.reference, percent: r.percent ?? null } })
      }
      if (a) {
        for (const d of b.documents) {
          const was = a.documents.find((x) => x.id === d.id)
          if (d.status === 'signed' && was?.status !== 'signed') push('DOCUMENT_SIGNED', { document: { kind: 'agreement', version: d.version, signed_by: d.signedBy, via: d.signedVia ?? 'email' } })
        }
        for (const g of b.guests) {
          const was = a.guests.find((x) => x.id === g.id)
          if (g.waiver === 'signed' && was && was.waiver !== 'signed') push('DOCUMENT_SIGNED', { document: { kind: 'waiver', version: g.waiverVersion ?? null, guest_id: g.id, via: g.signedVia ?? 'email' } })
        }
      }
      const held = new Map((a?.assignments ?? []).map((x) => [x.id, x.state]))
      for (const x of b.assignments) {
        const was = held.get(x.id)
        if (x.state === was) continue
        const crew = next.crew.find((c) => c.id === x.crewId)
        if (x.state === 'accepted') push('CREW_ASSIGNED', { assignment: { role: x.role, crew_id: x.crewId, name: crew?.name ?? null } })
        if (x.state === 'declined') push('CREW_DECLINED', { assignment: { role: x.role, crew_id: x.crewId, name: crew?.name ?? null } })
      }
    }
  }
  if (prev.slots !== next.slots) {
    const before = new Map(prev.slots.map((x) => [x.id, x.status]))
    for (const slot of next.slots) {
      if (slot.status === 'cancelled' && before.get(slot.id) !== 'cancelled') {
        out.push({ type: 'AVAILABILITY_CANCELLED', subject: slot.id, data: { departure: { id: slot.id, offering_id: slot.offeringId, yacht_id: slot.yachtId, starts_at: slot.starts_at } } })
      }
    }
  }
  if (prev.maintenance !== next.maintenance) {
    const known = new Set(prev.maintenance.map((m) => m.id))
    for (const m of next.maintenance) {
      if (!known.has(m.id)) out.push({ type: 'MAINTENANCE_SCHEDULED', subject: m.id, data: { maintenance: { id: m.id, yacht_id: m.yachtId, from: m.from, to: m.to, reason: m.reason ?? m.title ?? null } } })
    }
  }
  if (prev.sweeps !== next.sweeps && next.sweeps.length > prev.sweeps.length) {
    // The morning sweep tells integrations what falls due in the next three days, once per instalment.
    const today = next.workspace.today
    const soon = new Set((next.events ?? []).filter((e) => e.type === 'BALANCE_DUE_SOON').map((e) => `${e.subject}:${/** @type {any} */ (e.data).line_id}`))
    for (const b of next.bookings.filter((x) => x.status === 'confirmed')) {
      const captured = b.payments.filter(isCaptured).reduce((n, p) => n + p.amount.amount_cents, 0)
      let pool = captured
      for (const line of b.schedule) {
        const covered = Math.min(pool, line.amount.amount_cents)
        pool -= covered
        const days = Math.round((Date.parse(`${line.due_date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000)
        if (covered >= line.amount.amount_cents || days < 1 || days > 3 || soon.has(`${b.id}:${line.id}`)) continue
        out.push({ type: 'BALANCE_DUE_SOON', subject: b.id, data: { booking: bookingPayload(next, b), line_id: line.id, due_date: line.due_date, amount: { amount_cents: line.amount.amount_cents - covered, currency: line.amount.currency } } })
      }
    }
  }
  return out
}

/**
 * @param {{ events: string[], status: string }} w
 * @param {string} type
 */
export const subscribes = (w, type) => w.status === 'active' && (w.events.includes('*') || w.events.includes(type))

/**
 * When a delivery's next attempt is due after `attempts` failures, or null
 * when it's out of attempts.
 *
 * @param {string} lastAt
 * @param {number} attempts
 */
export function nextAttemptAt(lastAt, attempts) {
  const wait = RETRY_MINUTES[attempts - 1]
  return wait === undefined ? null : new Date(Date.parse(lastAt) + wait * 60000).toISOString()
}

/**
 * The body a webhook receives for an event — exactly what's signed.
 *
 * @param {{ id: string, type: string, occurredAt: string, apiVersion: string, data: unknown }} event
 * @param {string} company
 */
export function webhookBody(event, company) {
  return JSON.stringify({ id: event.id, event: event.type, occurred_at: event.occurredAt, api_version: event.apiVersion, company, data: event.data }, null, 2)
}

/**
 * Why a callback URL can't be used (SDD §13 "SSRF"): it must be HTTPS to a
 * public host — never this machine, a private network, a cloud metadata
 * address, or a URL carrying credentials.
 *
 * @param {string} raw
 * @returns {string | null}
 */
export function urlProblem(raw) {
  let url
  try {
    url = new URL(raw.trim())
  } catch {
    return 'Enter the full address, starting https://'
  }
  if (url.protocol !== 'https:') return 'Webhooks are only sent over HTTPS.'
  if (url.username || url.password) return 'Don’t put a username or password in the address — every delivery is signed instead.'
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  const privateV4 = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || privateV4.test(host) || host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return 'That address points inside a private network. Webhooks only go to public addresses.'
  }
  if (!host.includes('.')) return 'Use a full domain name, like hooks.example.com.'
  if (url.port && url.port !== '443') return 'Use the standard HTTPS port (443).'
  return null
}

/**
 * A delivery's state in words.
 *
 * @param {{ status: string }} d
 */
export const deliveryLabel = (d) => ({ pending: 'Pending', succeeded: 'Delivered', retrying: 'Retrying', dead: 'Dead-lettered', failed: 'Test failed' })[d.status] ?? d.status

/**
 * Whether a dead-lettered delivery has since got through — replayed, and the
 * replay delivered. It stays in the log as it was; it's just no longer owed.
 *
 * @param {State['webhookDeliveries']} all
 * @param {State['webhookDeliveries'][number]} d
 */
export const resolved = (all, d) => all.some((x) => x.eventId === d.eventId && x.webhookId === d.webhookId && x.status === 'succeeded')

/**
 * Dead-lettered deliveries still owed to an endpoint that exists.
 *
 * @param {State} s
 */
export function owedDead(s) {
  const live = new Set(s.webhooks.map((w) => w.id))
  return s.webhookDeliveries.filter((d) => d.status === 'dead' && live.has(d.webhookId) && !resolved(s.webhookDeliveries, d))
}

/**
 * How one subscription is doing, from its deliveries in the last week.
 *
 * @param {State} s
 * @param {string} webhookId
 * @param {string} now
 */
export function webhookHealth(s, webhookId, now) {
  const since = new Date(Date.parse(now) - 7 * 86400000).toISOString()
  const mine = s.webhookDeliveries.filter((d) => d.webhookId === webhookId)
  const recent = mine.filter((d) => d.createdAt >= since)
  const ok = recent.filter((d) => d.status === 'succeeded').length
  const last = [...mine].sort((a, b) => (b.attempts.at(-1)?.at ?? b.createdAt).localeCompare(a.attempts.at(-1)?.at ?? a.createdAt))[0] ?? null
  const dead = mine.filter((d) => d.status === 'dead' && !resolved(mine, d)).length
  const retrying = mine.filter((d) => d.status === 'retrying').length
  return {
    recent: recent.length,
    rate: recent.length ? Math.round((ok / recent.length) * 100) : null,
    last,
    retrying,
    dead,
    label: dead ? 'Failing' : retrying ? 'Retrying' : mine.length ? 'Healthy' : 'No deliveries yet',
  }
}

/**
 * A short signature for display, standing in for the HMAC the dispatcher
 * computes with the subscription's secret (which the platform never shows
 * again after creation).
 *
 * @param {string} body
 * @param {string} key
 */
export function signatureFor(body, key) {
  let h = 0x811c9dc5
  const text = `${key}.${body}`
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `${h.toString(16).padStart(8, '0')}${((h ^ 0x5bd1e995) >>> 0).toString(16).padStart(8, '0')}`
}
