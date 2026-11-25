/**
 * Fleet scoping (PRD §11.1), apart from the rest of the settings because
 * every screen reads it through `useWorkspace` — so it ships with the shell,
 * and the settings catalogs don't have to.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 */

/**
 * The state as a scoped staff member sees it (PRD §11.1 "optional fleet
 * scoping"): only their fleets' yachts and everything that hangs off them —
 * offerings, departures, schedules, bookings, maintenance. Customers, crew
 * and the company's settings stay whole. One place, so no screen can forget.
 *
 * @param {State} s
 * @returns {State}
 */
export function scopedState(s) {
  const me = s.staff.find((u) => u.id === s.session.userId)
  if (!me || !me.fleetIds || me.fleetIds.includes('*')) return s
  let hit = scopes.get(s)
  if (hit) return hit
  const fleets = new Set(me.fleetIds)
  const yachts = s.yachts.filter((y) => fleets.has(y.fleetId))
  const ids = new Set(yachts.map((y) => y.id))
  const offerings = s.offerings.filter((o) => ids.has(o.yachtId))
  const offeringIds = new Set(offerings.map((o) => o.id))
  const slots = s.slots.filter((x) => ids.has(x.yachtId))
  const slotIds = new Set(slots.map((x) => x.id))
  const bookings = s.bookings.filter((b) => ids.has(b.yachtId))
  const bookingIds = new Set(bookings.map((b) => b.id))
  hit = {
    ...s,
    fleets: s.fleets.filter((f) => fleets.has(f.id)),
    yachts,
    offerings,
    slots,
    scheduleTemplates: s.scheduleTemplates.filter((t) => offeringIds.has(t.offeringId)),
    holds: s.holds.filter((h) => slotIds.has(h.slotId)),
    bookings,
    maintenance: s.maintenance.filter((m) => ids.has(m.yachtId)),
    blackouts: s.blackouts.filter((x) => x.yachtIds.some((id) => ids.has(id))),
    disputes: s.disputes.filter((d) => bookingIds.has(d.bookingId)),
    orphanedPayments: s.orphanedPayments.filter((o) => ids.has(o.attempt.yachtId)),
  }
  scopes.set(s, hit)
  return hit
}

/** @type {WeakMap<State, State>} */
const scopes = new WeakMap()

/** @param {{ fleetIds?: string[] }} u @param {{ id: string, name: string }[]} fleets */
export const scopeLabel = (u, fleets) => (!u.fleetIds || u.fleetIds.includes('*') ? 'Every fleet' : u.fleetIds.map((id) => fleets.find((f) => f.id === id)?.name ?? id).join(', '))
