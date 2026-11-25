import { commit, getState } from './store'
import { actorName, entry, fail } from './audit'

/**
 * Checkout holds (SDD §3.8) — seats set aside for fifteen minutes while a
 * customer pays.
 *
 * A module of its own because the console shell runs the expiry sweep on
 * every screen, and the shell must not pull the calendar's code into the
 * landing bundle.
 *
 * @typedef {import('./audit').Result} Result
 */

/**
 * Release every hold whose time is up (SDD §3.8 — "expiry releases capacity
 * automatically"). The server runs this sweep; here the console shell calls
 * it on a timer, so a hold lapses on screen when it would for real.
 *
 * @param {string} now
 */
export function sweepHolds(now) {
  const due = getState().holds.filter((h) => h.status === 'active' && h.expiresAt <= now)
  if (!due.length) return
  const ids = new Set(due.map((h) => h.id))
  commit((s) => ({ ...s, holds: s.holds.map((h) => (ids.has(h.id) ? { ...h, status: 'expired' } : h)) }))
}

/**
 * Let a hold go before it runs out — a checkout that has plainly been
 * abandoned, or a customer on the phone who has decided against it.
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Result}
 */
export function releaseHold(id, { reason }) {
  const s = getState()
  const hold = s.holds.find((h) => h.id === id)
  if (!hold || hold.status !== 'active') return fail('This hold has already ended.')
  if (!reason.trim()) return fail('Say why the hold is released — the customer may still be paying.')
  commit((st) => ({
    ...st,
    holds: st.holds.map((h) => (h.id === id ? { ...h, status: 'released', releasedBy: actorName(st), reason: reason.trim() } : h)),
    slots: st.slots.map((sl) =>
      sl.id === hold.slotId
        ? { ...sl, audit: [...sl.audit, entry(st, `Hold released · ${hold.seats} seat${hold.seats === 1 ? '' : 's'} back on sale`, reason.trim())] }
        : sl,
    ),
  }))
  return { ok: true }
}
