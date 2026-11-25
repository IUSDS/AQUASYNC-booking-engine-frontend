import { allBookingViews, allYachts, isLive, lookup } from './bookings'
import {
  blockOn,
  certificateState,
  certificateWarnings,
  currentCertificate,
  crewSummary,
  isOpenWindow,
  occupiedWindow,
  publishReadiness,
  statusPhrase,
  windowLabel,
  yachtBuffers,
} from './yachts'
import { daysBetween, formatTime, localDate } from './time'
import { certificateWarning, priorityOn, roleProblem } from './crew'
import { tripBuffers } from './experiences'
import { choosable, resolveFleet } from './fleetSetup'
import { canStore } from '../api/source'

/**
 * Fleet selectors — the questions that need both yachts and bookings: what
 * does taking this hull out of service touch, which trips does a maintenance
 * window land on, has the reason for a re-accommodation flag gone away.
 *
 * Nothing here changes anything. The actions in `api/fleet.js` call these to
 * preview a consequence, show it, and only then apply it (PRD §4 Principle 5).
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {import('./yachts').Yacht} Yacht
 * @typedef {import('./bookings').BookingView} BookingView
 */

/* ---------------------------------------------------------------------------
   Bookings on a hull
--------------------------------------------------------------------------- */

/**
 * Live bookings on this yacht that haven't sailed yet, soonest first.
 *
 * @param {State} s
 * @param {string} yachtId
 */
export function upcomingOn(s, yachtId) {
  const now = s.workspace.now
  return allBookingViews(s)
    .filter((v) => v.booking.yachtId === yachtId && isLive(v.booking) && v.booking.ends_at > now)
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
}

/**
 * Live bookings on any of these yachts that depart inside the date range —
 * the list Screen 5 shows before a window is saved.
 *
 * @param {State} s
 * @param {{ yachtIds: string[], from: string, to: string }} range
 */
export function bookingsInRange(s, { yachtIds, from, to }) {
  if (!from || !to || from > to) return []
  return allBookingViews(s)
    .filter((v) => yachtIds.includes(v.booking.yachtId) && isLive(v.booking) && v.date >= from && v.date <= to)
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
}

/* ---------------------------------------------------------------------------
   Status changes
--------------------------------------------------------------------------- */

/**
 * Statuses an operator can move a yacht to from where it is. A published yacht
 * never goes back to draft — its bookings and history say it has sailed. A
 * retired yacht can only be restored as a draft, and must pass publishing again.
 *
 * @param {string} current
 * @returns {(keyof typeof YACHT_STATUS)[]}
 */
export function nextStatuses(current) {
  if (current === 'draft') return ['active', 'retired']
  if (current === 'retired') return ['draft']
  // Connected, the API keeps draft, active and retired; time out of service is a maintenance window there.
  const out = canStore('outOfService') ? ['maintenance', 'offline', 'seasonal_layup'] : []
  return /** @type {(keyof typeof YACHT_STATUS)[]} */ (['active', ...out, 'retired'].filter((x) => x !== current))
}

/**
 * What moving this yacht to `next` would do — said before it is done (Screen 4
 * "Status & lifecycle": "taking this yacht offline will make 6 future slots
 * unbookable — 2 have confirmed bookings").
 *
 * @param {State} s
 * @param {Yacht} yacht
 * @param {string} next
 */
export function statusImpact(s, yacht, next) {
  const offerings = s.offerings.filter((o) => o.yachtId === yacht.id && o.status === 'active')
  const upcoming = upcomingOn(s, yacht.id)
  const leavingService = next !== 'active'
  const readiness = publishReadiness(yacht, s.workspace.today)

  return {
    offerings,
    upcoming,
    /** Bookings that will get a re-accommodation task. Already-flagged ones keep their first reason. */
    toFlag: leavingService ? upcoming.filter((v) => !v.booking.flag) : [],
    alreadyFlagged: leavingService ? upcoming.filter((v) => v.booking.flag) : [],
    /** Publishing a draft, or returning a hull to service, is held to the publish checklist. */
    blocked: next === 'active' && !readiness.ready ? readiness : null,
    leavingService,
  }
}

/* ---------------------------------------------------------------------------
   Re-accommodation flags
--------------------------------------------------------------------------- */

/**
 * Whether the reason a booking was flagged still holds. A flag is never
 * cleared on its own — when the cause has gone (the window was cancelled, the
 * yacht came back), the booking says so and staff clear it with one click.
 *
 * @param {State} s
 * @param {State['bookings'][number]} b
 * @returns {{ cleared: boolean, message: string } | null}
 */
export function flagCause(s, b) {
  const source = b.flag?.source
  if (!source) return null
  const yacht = lookup(s).yachts.get(b.yachtId)
  if (!yacht) return null
  if (source.type === 'offering') {
    const offering = lookup(s).resolvedOfferings.get(source.id)
    if (offering && offering.status !== 'active') {
      return { cleared: false, message: `${offering.name} is ${offering.status}.` }
    }
  }
  // A cancelled departure stays cancelled, so this flag only closes by
  // rebooking or cancelling the trip.
  if (source.type === 'slot') {
    const slot = s.slots.find((x) => x.id === source.id)
    if (slot?.status === 'cancelled') {
      return { cleared: false, message: `The ${formatTime(slot.starts_at, slot.timezone)} departure it was sold on was cancelled.` }
    }
  }
  const date = localDate(b.starts_at, b.timezone)
  const block = blockOn(s, b.yachtId, date)

  if (yacht.status !== 'active') {
    return { cleared: false, message: `${yacht.name} is ${statusPhrase(yacht.status)}.` }
  }
  if (block) {
    return {
      cleared: false,
      message:
        block.type === 'maintenance'
          ? `${yacht.name} is blocked for maintenance ${windowLabel(block.record)}.`
          : `${block.record.name} blacks out ${windowLabel(block.record)}.`,
    }
  }
  if (source.type === 'maintenance') {
    const w = s.maintenance.find((m) => m.id === source.id)
    const how = w?.status === 'cancelled' ? 'was cancelled' : w?.status === 'completed' ? 'is complete' : 'no longer covers this date'
    return { cleared: true, message: `The maintenance window ${how}, and ${yacht.name} is back in service.` }
  }
  if (source.type === 'blackout') {
    return { cleared: true, message: 'The blackout was lifted or no longer covers this date.' }
  }
  if (source.type === 'offering') {
    return { cleared: true, message: 'The offering is on sale again.' }
  }
  if (source.type === 'slot') {
    return { cleared: true, message: 'The departure is running again.' }
  }
  return { cleared: true, message: `${yacht.name} is back in service.` }
}

/* ---------------------------------------------------------------------------
   Turnaround
--------------------------------------------------------------------------- */

/**
 * Pairs of upcoming bookings that would be too close together under new
 * buffers. Existing bookings keep their times either way — this is what the
 * turnaround tab warns about before saving.
 *
 * @param {State} s
 * @param {Yacht} yacht
 * @param {Yacht['turnaround']} draft
 */
export function turnaroundConflicts(s, yacht, draft) {
  const trial = { ...yacht, buffers: yachtBuffers({ ...yacht, turnaround: draft }, s.workspace.defaults) }
  const buffersOf = (/** @type {BookingView} */ v) => tripBuffers(trial, v.experience)
  const trips = upcomingOn(s, yacht.id)
  /** @type {{ first: BookingView, second: BookingView, gapMinutes: number, neededMinutes: number }[]} */
  const conflicts = []
  for (let i = 1; i < trips.length; i++) {
    const a = trips[i - 1]
    const b = trips[i]
    const sameSharedDeparture = a.booking.experienceId === b.booking.experienceId && a.booking.starts_at === b.booking.starts_at
    if (sameSharedDeparture) continue
    if (occupiedWindow(a.booking, buffersOf(a)).to > occupiedWindow(b.booking, buffersOf(b)).from) {
      const gap = Math.round((new Date(b.booking.starts_at).getTime() - new Date(a.booking.ends_at).getTime()) / 60000)
      const after = buffersOf(a)
      conflicts.push({
        first: a,
        second: b,
        gapMinutes: gap,
        neededMinutes: after.breakdown.minutes + after.turnaround.minutes + buffersOf(b).setup.minutes,
      })
    }
  }
  return conflicts
}

/**
 * The plain-language calendar effect of a yacht's buffers, worked through on a
 * real trip length (Screen 4 "Turnaround").
 *
 * @param {{ setup: number, breakdown: number, turnaround: number }} m
 * @param {number} tripMinutes
 */
export function bufferExample(m, tripMinutes) {
  const at = (/** @type {number} */ minutes) => {
    const d = new Date(Date.UTC(2026, 0, 1, 10, 0) + minutes * 60000)
    return formatTime(d.toISOString(), 'UTC')
  }
  return {
    boards: at(0),
    holdFrom: at(-m.setup),
    returns: at(tripMinutes),
    holdTo: at(tripMinutes + m.breakdown + m.turnaround),
    nextDeparture: at(tripMinutes + m.breakdown + m.turnaround + m.setup),
    gapMinutes: m.breakdown + m.turnaround + m.setup,
  }
}

/* ---------------------------------------------------------------------------
   Crew
--------------------------------------------------------------------------- */

/**
 * Who is checked out on this yacht, regular crew first, with anyone who
 * can't sail today or whose certificate is lapsing.
 *
 * @param {State} s
 * @param {string} yachtId
 */
export function qualifiedCrew(s, yachtId) {
  const today = s.workspace.today
  return s.crew
    .filter((c) => c.status === 'active' && priorityOn(c, yachtId) !== null)
    .sort((a, b) => (priorityOn(a, yachtId) ?? 9) - (priorityOn(b, yachtId) ?? 9) || a.name.localeCompare(b.name))
    .map((c) => {
      const problem = c.roles.map((role) => roleProblem(c, role, { date: today, guests: 1 })).find(Boolean) ?? null
      return {
        person: c,
        priority: priorityOn(c, yachtId),
        note: problem ?? certificateWarning(c, today),
        usable: !problem,
      }
    })
}

/* ---------------------------------------------------------------------------
   Service
--------------------------------------------------------------------------- */

/**
 * The latest service entry for a hull and the next due date it set.
 *
 * @param {State} s
 * @param {string} yachtId
 */
export function lastService(s, yachtId) {
  const entries = s.serviceLog.filter((e) => e.yachtId === yachtId).sort((a, b) => b.date.localeCompare(a.date))
  const last = entries[0] ?? null
  return {
    last,
    nextDue: last?.nextServiceDue ?? null,
    dueInDays: last?.nextServiceDue ? daysBetween(s.workspace.today, last.nextServiceDue) : null,
  }
}

/* ---------------------------------------------------------------------------
   The fleet list
--------------------------------------------------------------------------- */

/**
 * Everything a fleet card shows, derived once.
 *
 * @param {State} s
 * @param {Yacht} yacht
 */
export function yachtCard(s, yacht) {
  const today = s.workspace.today
  const upcoming = upcomingOn(s, yacht.id)
  const windows = s.maintenance
    .filter((m) => m.yachtId === yacht.id && isOpenWindow(m, today))
    .sort((a, b) => a.from.localeCompare(b.from))
  const currentBlock = blockOn(s, yacht.id, today)
  return {
    yacht,
    offerings: s.offerings.filter((o) => o.yachtId === yacht.id && o.status === 'active').length,
    crew: crewSummary(yacht),
    warnings: certificateWarnings(yacht, today),
    upcoming: upcoming.length,
    flagged: upcoming.filter((v) => v.booking.flag).length,
    nextDeparture: upcoming[0] ?? null,
    nextWindow: windows[0] ?? null,
    blockedToday: currentBlock,
    readiness: yacht.status === 'draft' ? publishReadiness(yacht, today) : null,
  }
}

/**
 * Fleets with their yachts, in the tenant's order. Retired yachts are listed
 * separately so they stop crowding the working fleet but keep their history.
 * An archived fleet has no yachts left in it, so it isn't listed.
 *
 * @param {State} s
 */
export function fleetGroups(s) {
  const yachts = allYachts(s)
  const cards = yachts.map((y) => yachtCard(s, y))
  const fleets = choosable(s.fleets)
  const listed = new Set(fleets.map((f) => f.id))
  // A yacht the API holds with no fleet — or one the console doesn't know — is listed apart rather than lost.
  const loose = cards.filter((c) => !listed.has(c.yacht.fleetId) && c.yacht.status !== 'retired')
  return {
    groups: [
      ...fleets.map((fleet) => ({
        fleet: resolveFleet(fleet, s),
        cards: cards.filter((c) => c.yacht.fleetId === fleet.id && c.yacht.status !== 'retired'),
      })),
      ...(loose.length ? [{ fleet: { id: 'none', name: 'Not in a fleet', regionName: '', marinaName: '' }, cards: loose }] : []),
    ],
    retired: cards.filter((c) => c.yacht.status === 'retired'),
    cards,
  }
}

/** @param {State} s */
export function fleetSummary(s) {
  const yachts = allYachts(s)
  const today = s.workspace.today
  const working = yachts.filter((y) => y.status !== 'retired')
  const flagged = allBookingViews(s).filter((v) => v.flagged && isLive(v.booking))
  const certIssues = working.filter((y) => y.status !== 'draft' && certificateWarnings(y, today).length)
  return {
    total: working.length,
    active: working.filter((y) => y.status === 'active').length,
    outOfService: working.filter((y) => ['maintenance', 'offline', 'seasonal_layup'].includes(y.status)).length,
    drafts: working.filter((y) => y.status === 'draft').length,
    flagged: flagged.length,
    certIssues: certIssues.length,
  }
}

/* ---------------------------------------------------------------------------
   Maintenance screen
--------------------------------------------------------------------------- */

/**
 * A maintenance window with the bookings it touches. "Affected" means live
 * bookings on that hull during the window — flagged or not, so the row can
 * say how many still wait for a decision.
 *
 * @param {State} s
 * @param {State['maintenance'][number]} w
 */
export function windowView(s, w) {
  const affected = bookingsInRange(s, { yachtIds: [w.yachtId], from: w.from, to: w.to })
  return {
    window: w,
    yacht: lookup(s).yachts.get(w.yachtId),
    affected,
    awaiting: affected.filter((v) => v.booking.flag).length,
  }
}

/**
 * @param {State} s
 * @param {State['blackouts'][number]} b
 */
export function blackoutView(s, b) {
  const affected = bookingsInRange(s, { yachtIds: b.yachtIds, from: b.from, to: b.to })
  const yachts = b.yachtIds.map((id) => lookup(s).yachts.get(id)).filter(Boolean)
  return { blackout: b, yachts, affected, awaiting: affected.filter((v) => v.booking.flag).length }
}

/**
 * Service due soon across the fleet.
 *
 * @param {State} s
 * @param {number} [withinDays]
 */
export function serviceDue(s, withinDays = 30) {
  return allYachts(s)
    .filter((y) => y.status !== 'retired')
    .map((y) => ({ yacht: y, ...lastService(s, y.id) }))
    .filter((x) => x.dueInDays !== null && x.dueInDays <= withinDays)
}

/** The certificate that counts for one kind, with its state. @param {Yacht} y @param {string} kind @param {string} today */
export function certificateFor(y, kind, today) {
  const cert = currentCertificate(y, kind)
  return { cert, ...certificateState(cert, today) }
}

