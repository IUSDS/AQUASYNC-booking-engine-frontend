import { clockNow, getState, newId, updateBooking } from './store'
import { actorName, entry, fail } from './audit'
import { checkInPicture } from '../domain/daySheet'
import { contextFor, currentVersions } from '../domain/documents'
import { contactOf, lookup, outstanding } from '../domain/bookings'
import { formatMoney, money } from '../domain/money'
import { listJoin } from '../lib/text'
import { PAYMENT_METHODS } from './bookings'

/**
 * Dock actions (PRD §11.3 Screens 27–28, §13.7) — what the dockmaster does
 * on the day, usually on a shared tablet: get the paperwork signed, take the
 * balance, authorize a damage hold, check the party in, see the boat off and
 * back.
 *
 * A booking moves confirmed → checked in → in progress → completed (SDD
 * §6.4). Check-in is refused unless every blocker is cleared, and the refusal
 * names them — "Check-in is blocked: 1 waiver unsigned, balance $800
 * outstanding."
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 */

/** @param {string} id */
const find = (id) => getState().bookings.find((b) => b.id === id)

/**
 * A guest signs their waiver — or the lead guest the charter agreement — on
 * the dock tablet. An unnamed guest gives their name as they sign.
 *
 * @param {string} bookingId
 * @param {{ document: 'agreement' | 'waiver', guestId?: string, name: string, agreed: boolean }} input
 * @returns {Result}
 */
export function signOnTablet(bookingId, { document, guestId, name, agreed }) {
  const s = getState()
  const b = find(bookingId)
  if (!b) return fail('This booking no longer exists.')
  if (!agreed) return fail('They need to tick that they’ve read it before signing.')
  const signer = name.trim()
  if (signer.length < 2) return fail('Type the name of the person signing.')
  const at = clockNow()
  if (document === 'agreement') {
    const agreement = b.documents.find((d) => d.name === 'Charter agreement')
    if (!agreement) return fail('This trip has no charter agreement to sign.')
    if (agreement.status === 'signed') return fail('The charter agreement is already signed.')
    updateBooking(bookingId, (x) => ({
      ...x,
      // The details as they stood when signed, so the copy never changes with the booking.
      documents: x.documents.map((d) => (d.id === agreement.id ? { ...d, status: 'signed', signedAt: at, signedBy: signer, signedVia: 'tablet', context: contextFor(s, b, signer) } : d)),
      audit: [...x.audit, entry(s, `Charter agreement ${agreement.version} signed on the dock tablet by ${signer}`)],
    }))
    return { ok: true }
  }
  const guest = b.guests.find((g) => g.id === guestId)
  if (!guest) return fail('Choose the guest signing.')
  if (guest.waiver === 'signed') return fail(`${guest.name ?? 'This guest'} has already signed.`)
  updateBooking(bookingId, (x) => ({
    ...x,
    guests: x.guests.map((g) => (g.id === guestId ? { ...g, name: g.name ?? signer, waiver: 'signed', signedAt: at, signedVia: 'tablet', waiverVersion: x.documentVersions?.waiver ?? currentVersions(s).waiver, context: contextFor(s, b, signer) } : g)),
    audit: [...x.audit, entry(s, `Waiver ${x.documentVersions?.waiver ?? currentVersions(s).waiver ?? ''} signed on the dock tablet by ${signer}`.replace('  ', ' '))],
  }))
  return { ok: true }
}

/**
 * Take what's still owed at the dock — card on the terminal, or cash — so the
 * party can sail. Always the full outstanding amount.
 *
 * @param {string} bookingId
 * @param {{ method: 'card_present' | 'cash', reference: string }} input
 * @returns {Result}
 */
export function collectAtDock(bookingId, { method, reference }) {
  const s = getState()
  const b = find(bookingId)
  if (!b) return fail('This booking no longer exists.')
  const owed = outstanding(b)
  if (owed.amount_cents <= 0) return fail('Nothing is owed on this booking.')
  if (method === 'card_present' && !reference.trim()) return fail('Enter the terminal’s approval code, so finance can match it.')
  const line = b.schedule.find((l) => l.id === 'balance') ?? b.schedule.at(-1)
  updateBooking(bookingId, (x) => ({
    ...x,
    payments: [...x.payments, { id: newId(`${bookingId}-p`), at: clockNow(), amount: owed, method, reference: reference.trim() || '—', lineId: line?.id ?? null }],
    audit: [...x.audit, entry(s, `Payment taken at the dock · ${PAYMENT_METHODS[method]} · ${formatMoney(owed, { cents: true })}`)],
  }))
  return { ok: true }
}

/**
 * Authorize the damage hold the tour type asks for (SDD §5.8): an
 * authorisation on the guest's card, nothing captured, released after the
 * trip unless something is damaged.
 *
 * @param {string} bookingId
 * @param {{ reference: string }} input
 * @returns {Result}
 */
export function authorizeHold(bookingId, { reference }) {
  const s = getState()
  const b = find(bookingId)
  if (!b) return fail('This booking no longer exists.')
  const amount = lookup(s).experiences.get(b.experienceId)?.damageHold
  if (!amount) return fail('This trip doesn’t take a damage hold.')
  if (b.damageHold) return fail('The hold is already authorized.')
  if (!reference.trim()) return fail('Enter the terminal’s authorization code.')
  updateBooking(bookingId, (x) => ({
    ...x,
    damageHold: { amount, state: 'authorized', reference: reference.trim(), at: clockNow(), by: actorName(s) },
    audit: [...x.audit, entry(s, `Damage hold of ${formatMoney(amount)} authorized · ${reference.trim()}`)],
  }))
  return { ok: true }
}

/**
 * Check the party in. Refused — with every reason — unless the trip is
 * today, the paperwork is signed, the balance is settled, the crew is
 * confirmed and eligible, any damage hold is authorized and someone is here.
 * Guests who haven't turned up are recorded, not removed.
 *
 * @param {string} bookingId
 * @param {{ arrived: string[], seconds?: number | null }} input
 * @returns {Result}
 */
export function checkIn(bookingId, { arrived, seconds = null }) {
  const s = getState()
  const b = find(bookingId)
  if (!b) return fail('This booking no longer exists.')
  const known = new Set(b.guests.map((g) => g.id))
  const here = arrived.filter((id) => known.has(id))
  const picture = checkInPicture(s, b, { arrived: here })
  if (!picture.canCheckIn) return fail(picture.summary)
  const missing = b.guests.filter((g) => !here.includes(g.id))
  updateBooking(bookingId, (x) => ({
    ...x,
    status: 'checked_in',
    checkIn: { at: clockNow(), by: actorName(s), arrived: here, seconds: seconds && seconds > 0 ? Math.round(seconds) : null },
    audit: [
      ...x.audit,
      entry(s, `Checked in · ${here.length} of ${x.guests.length} guests${missing.length ? ` (${missing.map((g) => g.name ?? 'an unnamed guest').join(', ')} not here)` : ''}`),
    ],
  }))
  return { ok: true }
}

/**
 * Undo a check-in made by mistake, before the boat leaves.
 *
 * @param {string} bookingId
 * @param {{ reason: string }} input
 * @returns {Result}
 */
export function undoCheckIn(bookingId, { reason }) {
  const s = getState()
  const b = find(bookingId)
  if (!b) return fail('This booking no longer exists.')
  if (b.status !== 'checked_in') return fail('Only a party that’s checked in and still at the dock can be undone.')
  if (!reason.trim()) return fail('Say why the check-in is undone.')
  updateBooking(bookingId, (x) => ({ ...x, status: 'confirmed', checkIn: null, audit: [...x.audit, entry(s, 'Check-in undone', reason.trim())] }))
  return { ok: true }
}

/**
 * The boat has left (PRD §13.7 "captain marks departure"). The crew app does
 * this on the water; the dock can too. Every party still expected must be
 * checked in first — or marked a no-show — so nobody is left on the dock by
 * accident.
 *
 * @param {string[]} bookingIds Every party on the departure that is sailing.
 * @param {{ actor?: string | null }} [by] Who marked it, when it wasn't the signed-in staff member — the captain, from the crew app.
 * @returns {Result}
 */
export function markDeparted(bookingIds, { actor = null } = {}) {
  const s = getState()
  const parties = bookingIds.map(find).filter((b) => b !== undefined)
  if (!parties.length) return fail('This departure no longer exists.')
  const waiting = parties.filter((b) => b.status === 'confirmed')
  if (waiting.length) {
    return fail(`${listJoin(waiting.map((b) => `${lookup(s).customers.get(b.customerId)?.name ?? b.id} (${b.id})`))} ${waiting.length === 1 ? 'isn’t' : 'aren’t'} checked in. Check them in or mark them a no-show before the boat leaves.`)
  }
  if (parties.some((b) => b.status !== 'checked_in')) return fail('This boat has already left.')
  const at = clockNow()
  for (const b of parties) {
    updateBooking(b.id, (x) => ({ ...x, status: 'in_progress', departedAt: at, audit: [...x.audit, by(entry(s, actor ? 'Departed · marked in the crew app' : 'Departed'), actor)] }))
  }
  return { ok: true }
}

/**
 * The boat is back. Each party's trip completes, the crew's assignments
 * complete, the lead guest is asked for a review (PRD §13.7 "completion
 * triggers review request"), and a damage hold is released — or part of it
 * captured, with what was damaged. Every party is checked before any is
 * changed, so a mistake in one leaves the whole boat as it was.
 *
 * A captain back from the water can report damage instead of settling it:
 * the hold then stays authorised for the dock to inspect and settle.
 *
 * @param {{ bookingId: string, damage?: { amount_cents: number, reason: string } | null, report?: string | null }[]} returns
 * @param {{ actor?: string | null }} [who] Who marked it, when it wasn't the signed-in staff member.
 * @returns {Result}
 */
export function markReturned(returns, { actor = null } = {}) {
  const s = getState()
  if (!returns.length) return fail('This departure no longer exists.')
  for (const { bookingId, damage } of returns) {
    const b = find(bookingId)
    if (!b) return fail('This booking no longer exists.')
    if (b.status !== 'in_progress') return fail(`${b.id} hasn’t departed, so it can’t be marked returned.`)
    if (damage) {
      const hold = b.damageHold
      if (!hold || hold.state !== 'authorized') return fail(`${b.id} has no damage hold to charge.`)
      if (!(damage.amount_cents > 0) || damage.amount_cents > hold.amount.amount_cents) {
        return fail(`Charge ${b.id} between $0.01 and ${formatMoney(hold.amount, { cents: true })} — the amount authorized.`)
      }
      if (!damage.reason.trim()) return fail(`Say what was damaged on ${b.id} — it goes to the guest with the charge.`)
    }
  }
  const at = clockNow()
  for (const { bookingId, damage = null, report = null } of returns) {
    const b = /** @type {NonNullable<ReturnType<typeof find>>} */ (find(bookingId))
    const hold = b.damageHold
    const email = contactOf(b, s)?.email
    // Damage reported but not settled: the hold waits for the dock.
    const kept = Boolean(report?.trim() && hold?.state === 'authorized' && !damage)
    updateBooking(bookingId, (x) => ({
      ...x,
      status: 'completed',
      returnedAt: at,
      assignments: x.assignments.map((a) => (a.state === 'accepted' ? { ...a, state: 'completed', at } : a)),
      damageHold: hold
        ? damage
          ? { ...hold, state: 'captured', captured: money(damage.amount_cents, hold.amount.currency), reason: damage.reason.trim(), settledAt: at }
          : kept
            ? { ...hold, report: { note: /** @type {string} */ (report).trim(), by: actor ?? actorName(s), at } }
            : { ...hold, state: 'released', settledAt: at }
        : null,
      audit: [
        ...x.audit,
        by(entry(s, actor ? 'Returned · trip completed · marked in the crew app' : 'Returned · trip completed'), actor),
        ...(hold
          ? [
              damage
                ? entry(s, `Damage hold: ${formatMoney(money(damage.amount_cents), { cents: true })} of ${formatMoney(hold.amount)} charged`, damage.reason.trim())
                : kept
                  ? by(entry(s, `Damage reported — the ${formatMoney(hold.amount)} hold stays for the dock to settle`, /** @type {string} */ (report).trim()), actor)
                  : entry(s, `Damage hold of ${formatMoney(hold.amount)} released`),
            ]
          : []),
        ...(email ? [{ ...entry(s, `Review request emailed to ${email}`), actor: 'System' }] : []),
      ],
    }))
  }
  return { ok: true }
}

/**
 * Settle a damage hold the captain left for the dock: release it, or charge
 * part or all of it for what was damaged.
 *
 * @param {string} bookingId
 * @param {{ damage: { amount_cents: number, reason: string } | null }} input
 * @returns {Result}
 */
export function settleHold(bookingId, { damage }) {
  const s = getState()
  const b = find(bookingId)
  if (!b) return fail('This booking no longer exists.')
  const hold = b.damageHold
  if (!hold || hold.state !== 'authorized') return fail('There’s no hold waiting to be settled.')
  if (b.status !== 'completed') return fail('Settle the hold once the boat is back.')
  if (damage) {
    if (!(damage.amount_cents > 0) || damage.amount_cents > hold.amount.amount_cents) return fail(`Charge between $0.01 and ${formatMoney(hold.amount, { cents: true })} — the amount authorized.`)
    if (!damage.reason.trim()) return fail('Say what was damaged — it goes to the guest with the charge.')
  }
  const at = clockNow()
  updateBooking(bookingId, (x) => ({
    ...x,
    damageHold: damage
      ? { ...hold, state: 'captured', captured: money(damage.amount_cents, hold.amount.currency), reason: damage.reason.trim(), settledAt: at }
      : { ...hold, state: 'released', settledAt: at },
    audit: [
      ...x.audit,
      damage
        ? entry(s, `Damage hold: ${formatMoney(money(damage.amount_cents), { cents: true })} of ${formatMoney(hold.amount)} charged`, damage.reason.trim())
        : entry(s, `Damage hold of ${formatMoney(hold.amount)} released after inspection`),
    ],
  }))
  return { ok: true }
}

/**
 * An audit entry in someone else's name.
 *
 * @param {ReturnType<typeof entry>} e
 * @param {string | null} actor
 */
function by(e, actor) {
  return actor ? { ...e, actor } : e
}
