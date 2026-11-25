import { amountCaptured, amountPaid, amountRefunded, checkAvailability, contactOf, isCaptured, isLive, lookup, scheduleLines } from './bookings'
import { money, sumMoney } from './money'
import { addDays, daysBetween, localDate } from './time'

/**
 * Payments & reconciliation (PRD §11.3 Screen 23, SDD §3.13, §6.10, §7.8):
 * every movement of customer money, the plan for what's still to come, and
 * the checks that prove the two agree.
 *
 * The engine never stores card data, only gateway references. A payment
 * record is an attempt: captured, failed, or waiting on the customer
 * (3-D Secure). Failed attempts stay on the booking as history and count for
 * nothing. Captured − refunded is what a booking has paid, and the gateway's
 * payouts must add up to the same money, less its fees — reconciled nightly.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['bookings'][number]} Booking
 * @typedef {Booking['payments'][number]} Payment
 */

export const PAYMENT_STATES = { captured: 'Captured', failed: 'Failed', requires_action: 'Requires action' }

/** Why an automatic charge didn't go through, in the words the queue shows. */
export const DECLINES = {
  card_declined: 'Card declined',
  expired_card: 'Card expired',
  insufficient_funds: 'Insufficient funds',
  requires_action: 'Needs the customer to confirm it (3-D Secure)',
}

/**
 * A decline reason mid-sentence: "card expired", "needs the customer to
 * confirm it (3-D Secure)" — only the first letter drops, so names keep theirs.
 *
 * @param {string | undefined} code
 */
export const declineWords = (code) => {
  const t = DECLINES[/** @type {keyof typeof DECLINES} */ (code)] ?? 'Failed'
  return t.charAt(0).toLowerCase() + t.slice(1)
}

/** Methods that go through the card gateway — and so through its payouts. */
export const CARD_METHODS = new Set(['card', 'card_by_phone', 'card_present'])

/** An instalment is charged on its due date, then retried 1, 3 and 7 days later. After that it's staff's. */
export const RETRY_DAYS = [0, 1, 3, 7]

/** Card money reaches the bank two days after capture. */
export const PAYOUT_DAYS = 2

/** The gateway's price per card charge, which it takes from each payout. */
export const CARD_FEE = { percent: 2.9, fixed_cents: 30 }

/** What the gateway charges when a cardholder disputes a payment. */
export const DISPUTE_FEE_CENTS = 1500

export const DISPUTE_REASONS = {
  not_as_described: 'Not as described',
  not_received: 'Service not provided',
  cancelled: 'Cancelled but not refunded',
  duplicate: 'Charged twice',
  fraudulent: 'Not authorised by the cardholder',
}

export const DISPUTE_STATES = { needs_response: 'Needs response', under_review: 'Under review', won: 'Won', lost: 'Lost' }

/** @param {number} cents */
export const cardFee = (cents) => Math.round((cents * CARD_FEE.percent) / 100) + CARD_FEE.fixed_cents

/**
 * The card on file for off-session charges: a card the customer paid with
 * online or gave staff by phone (SDD §5.8 "saved payment method").
 *
 * @param {Booking} b
 */
export const savedCard = (b) => b.payments.some((p) => isCaptured(p) && (p.method === 'card' || p.method === 'card_by_phone') && !p.transferredFrom)

/* ---------------------------------------------------------------------------
   Payouts — pure, so the seed can build the gateway's records from the same
   arithmetic the reconciliation checks against
--------------------------------------------------------------------------- */

/**
 * The payouts the ledger expects, by the day each reaches the bank: card
 * charges, less refunds to cards, less disputed amounts the gateway holds
 * back (and returns if the dispute is won), less its fees.
 *
 * @param {{
 *   bookings: Booking[],
 *   disputes?: State['disputes'],
 *   orphans?: State['orphanedPayments'],
 * }} data
 * @param {string} timeZone
 */
export function expectedPayouts({ bookings, disputes = [], orphans = [] }, timeZone) {
  /** @type {Map<string, { date: string, charges: { ref: string, bookingId: string | null, cents: number, fee: number }[], refunds: { ref: string, bookingId: string | null, cents: number }[], held: { ref: string, bookingId: string, cents: number, fee: number }[], returned: { ref: string, bookingId: string, cents: number }[] }>} */
  const days = new Map()
  const day = (/** @type {string} */ date) => {
    let d = days.get(date)
    if (!d) {
      d = { date, charges: [], refunds: [], held: [], returned: [] }
      days.set(date, d)
    }
    return d
  }
  const arrives = (/** @type {string} */ iso) => addDays(localDate(iso, timeZone), PAYOUT_DAYS)

  for (const b of bookings) {
    const card = b.payments.filter((p) => isCaptured(p) && CARD_METHODS.has(p.method) && !p.transferredFrom)
    for (const p of card) day(arrives(p.at)).charges.push({ ref: p.reference, bookingId: b.id, cents: p.amount.amount_cents, fee: cardFee(p.amount.amount_cents) })
    // Refunds go back the way the money came: to the card when the booking was paid by card.
    if (!b.payments.some((p) => isCaptured(p) && CARD_METHODS.has(p.method))) continue
    for (const r of b.refunds) {
      if (r.state !== 'completed' || r.kind === 'chargeback') continue
      day(arrives(r.at)).refunds.push({ ref: r.reference, bookingId: b.id, cents: r.amount.amount_cents })
    }
  }
  for (const o of orphans) {
    day(arrives(o.capturedAt)).charges.push({ ref: o.reference, bookingId: o.bookingId ?? null, cents: o.amount.amount_cents, fee: cardFee(o.amount.amount_cents) })
    if (o.status === 'refunded' && o.resolvedAt) day(arrives(o.resolvedAt)).refunds.push({ ref: o.refundReference ?? o.reference, bookingId: null, cents: o.amount.amount_cents })
  }
  for (const d of disputes) {
    day(addDays(d.openedOn, PAYOUT_DAYS)).held.push({ ref: d.reference, bookingId: d.bookingId, cents: d.amount.amount_cents, fee: DISPUTE_FEE_CENTS })
    if (d.status === 'won' && d.outcomeOn) day(addDays(d.outcomeOn, PAYOUT_DAYS)).returned.push({ ref: d.reference, bookingId: d.bookingId, cents: d.amount.amount_cents })
  }

  return [...days.values()]
    .map((d) => {
      const sum = (/** @type {{ cents: number }[]} */ list) => list.reduce((n, x) => n + x.cents, 0)
      const fees = d.charges.reduce((n, c) => n + c.fee, 0) + d.held.reduce((n, h) => n + h.fee, 0)
      const gross = sum(d.charges) - sum(d.refunds) - sum(d.held) + sum(d.returned)
      return { ...d, gross, fees, net: gross - fees }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

/* ---------------------------------------------------------------------------
   The ledger
--------------------------------------------------------------------------- */

/**
 * Every movement of customer money, newest first: captures, failed attempts,
 * refunds, chargebacks, and payments captured without a booking.
 *
 * @param {State} s
 */
export function ledgerEntries(s) {
  /** @type {{ id: string, at: string, bookingId: string | null, who: string, kind: 'payment' | 'attempt' | 'refund' | 'chargeback', method: string, reference: string, cents: number, attemptedCents: number, status: string, detail: string, auto: boolean }[]} */
  const rows = []
  for (const b of s.bookings) {
    const who = contactOf(b, s)?.name ?? '—'
    for (const p of b.payments) {
      const captured = isCaptured(p)
      rows.push({
        id: p.id,
        at: p.at,
        bookingId: b.id,
        who,
        kind: captured ? 'payment' : 'attempt',
        method: p.method,
        reference: p.reference,
        cents: captured ? p.amount.amount_cents : 0,
        attemptedCents: p.amount.amount_cents,
        status: captured ? 'Captured' : p.state === 'requires_action' ? 'Requires action' : 'Payment failed',
        detail: captured
          ? `${b.schedule.find((l) => l.id === p.lineId)?.label ?? 'Payment'}${p.auto ? ' · automatic charge' : ''}${p.transferredFrom ? ` · moved from ${p.transferredFrom}` : ''}`
          : `${DECLINES[/** @type {keyof typeof DECLINES} */ (p.error)] ?? 'Not captured'} · ${b.schedule.find((l) => l.id === p.lineId)?.label ?? 'payment'}`,
        auto: Boolean(p.auto),
      })
    }
    for (const r of b.refunds) {
      const chargeback = r.kind === 'chargeback'
      rows.push({
        id: r.id,
        at: r.at,
        bookingId: b.id,
        who,
        kind: chargeback ? 'chargeback' : 'refund',
        method: chargeback ? 'card' : 'refund',
        reference: r.reference,
        cents: -r.amount.amount_cents,
        attemptedCents: r.amount.amount_cents,
        status: chargeback ? 'Chargeback' : r.state === 'completed' ? 'Refunded' : 'Refund requested',
        detail: chargeback ? `Dispute lost · ${r.disputeRef ?? ''}`.trim() : r.percent !== undefined && r.percent !== null ? `${r.percent}% under ${b.terms.cancellation.name}` : 'Refund',
        auto: false,
      })
    }
  }
  for (const o of s.orphanedPayments) {
    rows.push({
      id: o.id,
      at: o.capturedAt,
      bookingId: o.bookingId ?? null,
      who: o.contact.name,
      kind: 'payment',
      method: 'card',
      reference: o.reference,
      cents: o.amount.amount_cents,
      attemptedCents: o.amount.amount_cents,
      status: o.status === 'open' ? 'Orphaned payment' : 'Captured',
      detail: o.status === 'open' ? 'Captured without a booking' : o.status === 'completed' ? `Booking completed from it · ${o.bookingId}` : 'Captured without a booking · refunded in full',
      auto: false,
    })
    if (o.status === 'refunded' && o.resolvedAt) {
      rows.push({
        id: `${o.id}-refund`,
        at: o.resolvedAt,
        bookingId: null,
        who: o.contact.name,
        kind: 'refund',
        method: 'refund',
        reference: o.refundReference ?? o.reference,
        cents: -o.amount.amount_cents,
        attemptedCents: o.amount.amount_cents,
        status: 'Refunded',
        detail: 'Orphaned payment refunded in full',
        auto: false,
      })
    }
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at))
}

/** @typedef {ReturnType<typeof ledgerEntries>[number]} LedgerEntry */

/**
 * The ledger's totals for whatever is shown.
 *
 * @param {LedgerEntry[]} rows
 */
export function ledgerTotals(rows) {
  const captured = rows.filter((r) => r.kind === 'payment').reduce((n, r) => n + r.cents, 0)
  const refunded = -rows.filter((r) => r.kind === 'refund' || r.kind === 'chargeback').reduce((n, r) => n + r.cents, 0)
  return {
    captured: money(captured),
    refunded: money(refunded),
    net: money(captured - refunded),
    failed: rows.filter((r) => r.kind === 'attempt').length,
  }
}

/* ---------------------------------------------------------------------------
   Collection — instalments, the sweep, the overdue queue
--------------------------------------------------------------------------- */

/**
 * The automatic attempts made against one schedule line, oldest first.
 *
 * @param {Booking} b
 * @param {string} lineId
 */
export const attemptsOn = (b, lineId) => b.payments.filter((p) => p.auto && p.lineId === lineId).sort((a, c) => a.at.localeCompare(c.at))

/**
 * When the sweep will try a failed instalment again, or null when it won't —
 * the retries are used up, or only the customer can unblock it.
 *
 * @param {Payment[]} attempts
 * @param {string} timeZone
 * @param {string} today
 */
export function nextRetry(attempts, timeZone, today) {
  const failed = attempts.filter((p) => !isCaptured(p))
  if (!failed.length) return null
  if (failed.at(-1)?.state === 'requires_action') return null
  const first = localDate(failed[0].at, timeZone)
  return RETRY_DAYS.map((d) => addDays(first, d)).find((d) => d > today) ?? null
}

/**
 * Instalments past due on bookings still going ahead (PRD §13.10): each with
 * its attempts, the next retry and what staff can do. Nothing is ever
 * cancelled for a missed payment.
 *
 * @param {State} s
 */
export function overdueQueue(s) {
  const today = s.workspace.today
  return s.bookings
    .filter((b) => isLive(b))
    .flatMap((b) =>
      scheduleLines(b, today)
        .filter((l) => l.state === 'overdue' || l.state === 'due')
        .map((line) => {
          const attempts = attemptsOn(b, line.id)
          const last = attempts.at(-1) ?? null
          return {
            booking: b,
            contact: contactOf(b, s),
            line,
            daysOverdue: Math.max(0, daysBetween(line.due_date, today)),
            attempts,
            last,
            retry: nextRetry(attempts, b.timezone, today),
            card: savedCard(b),
            departsIn: daysBetween(today, localDate(b.starts_at, b.timezone)),
          }
        }),
    )
    .sort((a, b) => a.departsIn - b.departsIn || b.daysOverdue - a.daysOverdue)
}

/**
 * Instalments falling due in the next `days` days.
 *
 * @param {State} s
 * @param {number} [days]
 */
export function dueSoon(s, days = 14) {
  const today = s.workspace.today
  const until = addDays(today, days)
  return s.bookings
    .filter((b) => isLive(b))
    .flatMap((b) =>
      scheduleLines(b, today)
        .filter((l) => l.state === 'scheduled' && l.due_date <= until)
        .map((line) => ({ booking: b, contact: contactOf(b, s), line, card: savedCard(b) })),
    )
    .sort((a, b) => a.line.due_date.localeCompare(b.line.due_date))
}

/**
 * What the next sweep would do, line by line — charge, retry, or only
 * remind — so "Run the sweep" can say before it runs.
 *
 * @param {State} s
 */
export function sweepPlan(s) {
  const today = s.workspace.today
  const plan = []
  for (const item of overdueQueue(s)) {
    const tried = item.attempts.some((p) => localDate(p.at, item.booking.timezone) === today)
    if (tried) continue
    if (!item.card) plan.push({ ...item, action: /** @type {const} */ ('remind') })
    else if (!item.attempts.length || item.retry === today) plan.push({ ...item, action: /** @type {const} */ ('charge') })
    else if (item.last?.state === 'requires_action') plan.push({ ...item, action: /** @type {const} */ ('remind') })
  }
  return plan
}

/* ---------------------------------------------------------------------------
   Refunds and disputes
--------------------------------------------------------------------------- */

/**
 * Every refund, with the policy tier it applied and who started it.
 *
 * @param {State} s
 */
export function refundRows(s) {
  return s.bookings
    .flatMap((b) =>
      b.refunds
        .filter((r) => r.kind !== 'chargeback')
        .map((r) => ({
          refund: r,
          booking: b,
          contact: contactOf(b, s),
          initiator: b.cancellation?.by === 'customer' ? 'Customer' : b.cancellation?.by?.startsWith('operator') ? 'Operator' : 'Staff',
          policy: `${b.terms.cancellation.name} v${b.terms.cancellation.version}`,
          tier: r.percent ?? null,
          paid: amountCaptured(b),
          /** Paid by cash, bank or invoice: it can only go back by hand. */
          byHand: !b.payments.some((p) => isCaptured(p) && CARD_METHODS.has(p.method)),
        })),
    )
    .sort((a, b) => b.refund.at.localeCompare(a.refund.at))
}

/**
 * The evidence a booking can offer against a dispute, and whether each
 * piece exists — the records the engine kept for exactly this (SDD §6.12).
 *
 * @param {State} s
 * @param {Booking} b
 */
export function evidenceFor(s, b) {
  const tz = b.timezone
  const agreement = b.documents.find((d) => d.name === 'Charter agreement')
  const waivers = b.guests.filter((g) => g.waiver === 'signed').length
  const emails = b.audit.filter((e) => /emailed|sent to|re-sent/i.test(e.action))
  const left = b.departedAt
  const back = b.returnedAt
  const minutes = left && back ? Math.round((Date.parse(back) - Date.parse(left)) / 60000) : null
  const booked = Math.round((Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60000)
  const time = (/** @type {string} */ iso) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  return [
    { key: 'agreement', label: 'Signed charter agreement', available: agreement?.status === 'signed', detail: agreement?.status === 'signed' ? `${agreement.version}, signed by ${agreement.signedBy ?? 'the lead guest'}` : 'Not signed' },
    { key: 'waivers', label: 'Guest waivers', available: waivers > 0, detail: `${waivers} of ${b.guests.length} signed` },
    { key: 'terms', label: 'Terms they booked under', available: true, detail: `${b.terms.cancellation.name} v${b.terms.cancellation.version}, accepted at booking` },
    { key: 'checkin', label: 'Check-in record', available: Boolean(b.checkIn), detail: b.checkIn ? `${b.checkIn.arrived.length} of ${b.guests.length} checked in at ${time(b.checkIn.at)} by ${b.checkIn.by}` : 'Not checked in' },
    {
      key: 'trip',
      label: 'Departure and return',
      available: Boolean(left && back),
      detail: left && back ? `Left ${time(left)}, back ${time(back)} — ${minutes} of ${booked} minutes booked` : 'Not recorded',
    },
    { key: 'receipts', label: 'Payment receipts', available: b.payments.some(isCaptured), detail: b.payments.filter(isCaptured).map((p) => p.reference).join(', ') || 'None' },
    { key: 'messages', label: 'Emails sent to them', available: emails.length > 0, detail: emails.length ? `${emails.length} on record` : 'None on record' },
  ]
}

/**
 * Disputes, the most urgent first.
 *
 * @param {State} s
 */
export function disputeRows(s) {
  const today = s.workspace.today
  const l = lookup(s)
  return s.disputes
    .map((d) => {
      const b = l.bookings.get(d.bookingId) ?? null
      return { dispute: d, booking: b, contact: b ? contactOf(b, s) : null, daysLeft: daysBetween(today, d.respondBy), open: d.status === 'needs_response' || d.status === 'under_review' }
    })
    .sort((a, b) => Number(b.open) - Number(a.open) || a.daysLeft - b.daysLeft)
}

/* ---------------------------------------------------------------------------
   Orphaned payments (SDD §6.10) — the failure that must never be silent
--------------------------------------------------------------------------- */

/**
 * An orphaned payment and what can still be done with it: whether the trip
 * it was for can still be booked, and how long it has waited.
 *
 * @param {State} s
 * @param {State['orphanedPayments'][number]} o
 * @param {string} now
 */
export function orphanView(s, o, now) {
  const l = lookup(s)
  const a = o.attempt
  const guests = a.party.adults + a.party.children + a.party.infants
  const ends = a.ends_at
  const availability =
    o.status === 'open'
      ? checkAvailability(s, { yachtId: a.yachtId, experienceId: a.experienceId, variantId: a.variantId, startsAt: a.starts_at, guests, extraMinutes: 0, addons: [] })
      : null
  return {
    orphan: o,
    yacht: l.yachts.get(a.yachtId) ?? null,
    experience: l.experiences.get(a.experienceId) ?? null,
    guests,
    ends,
    minutes: Math.max(0, Math.round((Date.parse(now) - Date.parse(o.capturedAt)) / 60000)),
    sailed: a.starts_at <= now,
    canComplete: Boolean(availability?.ok) && a.starts_at > now,
    why: availability && !availability.ok ? availability.message : a.starts_at <= now ? 'The trip has already left.' : '',
  }
}

/** Open orphaned payments — what the console's banner counts. @param {State} s */
export const openOrphans = (s) => s.orphanedPayments.filter((o) => o.status === 'open')

/* ---------------------------------------------------------------------------
   Reconciliation (SDD §3.13 rule 2, §7.8)
--------------------------------------------------------------------------- */

/**
 * The nightly reconciliation, as of now: the ledger identity (captured −
 * refunded = paid), every gateway payout against what the ledger says it
 * should have been, payouts still on their way, and the money staff took
 * outside the gateway that only the till and the bank statement can confirm.
 *
 * @param {State} s
 */
export function reconciliation(s) {
  const today = s.workspace.today
  const tz = s.workspace.timezone
  const expected = expectedPayouts({ bookings: s.bookings, disputes: s.disputes, orphans: s.orphanedPayments }, tz)
  const arrived = expected.filter((e) => e.date <= today)
  const pending = expected.filter((e) => e.date > today)

  const payouts = [...s.payouts]
    .sort((a, b) => b.arrivedOn.localeCompare(a.arrivedOn))
    .map((po) => {
      const exp = arrived.find((e) => e.date === po.arrivedOn) ?? null
      const variance = po.amount.amount_cents - (exp?.net ?? 0)
      const note = s.payoutNotes.find((n) => n.payoutId === po.id) ?? null
      return { payout: po, expected: exp, variance, note, status: variance === 0 ? 'Matched' : note ? 'Explained' : 'Variance' }
    })
  const missing = arrived.filter((e) => e.net !== 0 && !s.payouts.some((po) => po.arrivedOn === e.date))

  const currency = s.bookings[0]?.price.total.currency ?? 'usd'
  const orphanHeld = s.orphanedPayments.filter((o) => o.status === 'open').reduce((n, o) => n + o.amount.amount_cents, 0)
  const orphanRefunded = s.orphanedPayments.filter((o) => o.status === 'refunded').reduce((n, o) => n + o.amount.amount_cents, 0)
  const orphanAll = s.orphanedPayments.filter((o) => o.status !== 'completed').reduce((n, o) => n + o.amount.amount_cents, 0)
  const captured = sumMoney(s.bookings.map(amountCaptured), currency).amount_cents + orphanAll
  const refunded = sumMoney(s.bookings.map(amountRefunded), currency).amount_cents + orphanRefunded
  const paid = sumMoney(s.bookings.map(amountPaid), currency).amount_cents + orphanHeld
  const overRefunded = s.bookings.filter((b) => amountRefunded(b).amount_cents > amountCaptured(b).amount_cents)
  const since = addDays(today, -30)
  const offline = s.bookings.flatMap((b) =>
    b.payments.filter((p) => isCaptured(p) && !CARD_METHODS.has(p.method) && localDate(p.at, tz) >= since).map((p) => ({ booking: b, payment: p })),
  )
  const variances = payouts.filter((p) => p.status === 'Variance')

  return {
    identity: { captured: money(captured, currency), refunded: money(refunded, currency), paid: money(paid, currency), holds: captured - refunded === paid },
    overRefunded,
    payouts,
    missing,
    pending: { days: pending, cents: pending.reduce((n, d) => n + d.net, 0), charges: pending.reduce((n, d) => n + d.charges.length, 0) },
    offline,
    orphanHeld: money(orphanHeld, currency),
    variances,
    status: variances.length || missing.length || overRefunded.length || captured - refunded !== paid ? 'Needs attention' : 'Balanced',
    lastRun: [...s.reconciliationRuns].sort((a, b) => b.ranAt.localeCompare(a.ranAt))[0] ?? null,
  }
}
