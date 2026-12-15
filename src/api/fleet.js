import { clockNow, commit, getState, newId } from './store'
import { actorName, entry, fail } from './audit'
import { money } from '../domain/money'
import { lookup } from '../domain/bookings'
import { bookingsInRange } from '../domain/fleet'
import { MAINTENANCE_KINDS, windowLabel } from '../domain/yachts'
import { addDays, addMinutes, apiInstant, formatCalendarDate, localDate, zonedInstant } from '../domain/time'
import { del, get, patch, post } from './http'
import { CONNECTED, canStore, whenLoaded } from './source'
import { deleteRefusal, isGone } from './refusals'

/**
 * Fleet actions — maintenance windows, blackouts and the service log. Yacht
 * profiles and their lifecycle are in api/yachts.js.
 *
 * Same contract as `api/bookings.js`: validate, apply, answer `{ ok }` or
 * `{ ok: false, error }` with a sentence to show, and audit every change.
 *
 * The rule this module exists to keep (PRD §4 Principle 5, §13.5): taking a
 * hull out of service — by status or by a window — never cancels, moves or
 * deletes a booking. It raises a re-accommodation task on each affected trip
 * and leaves the decision to a person.
 *
 * Connected (api/source.js), windows, blackouts and the service log are the
 * Booking Engine's. It blocks the departures they cover and leaves every
 * booking as it is. Since December 2026 a maintenance window there is a
 * blackout of kind `maintenance`: it always blocks, has no status, vendor or
 * kind of work, and is gone once it's called off. A service-log entry that
 * names one is what signs it off. A blackout keeps one reason, and a lifted
 * one is forgotten.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 * @typedef {Result & { id?: string, warning?: string }} SaveResult
 */

/* ---------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------- */

/**
 * Raise a re-accommodation task on each booking. A booking already flagged
 * keeps its first reason — one task per trip, not one per cause.
 *
 * @param {State} s
 * @param {string[]} ids
 * @param {string} reason
 * @param {{ type: 'maintenance'|'blackout'|'yacht_status'|'slot', id: string }} source
 * @param {string} auditAction
 */
export function flagBookings(s, ids, reason, source, auditAction) {
  const at = clockNow()
  return s.bookings.map((b) =>
    ids.includes(b.id) && !b.flag
      ? {
          ...b,
          flag: { kind: 'reaccommodation', reason, raisedAt: at, source },
          audit: [...b.audit, { ...entry(s, auditAction), actor: 'System' }],
        }
      : b,
  )
}

const isWholeNumber = (/** @type {unknown} */ n) => Number.isInteger(n) && /** @type {number} */ (n) >= 0
const isDate = (/** @type {string} */ d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '')

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

/** @param {string | null | undefined} ts */
const utc = (ts) => (ts ? new Date(/** @type {string} */ (apiInstant(ts))).toISOString() : '')
/** @param {unknown} d */
const dateOnly = (d) => (typeof d === 'string' ? d.slice(0, 10) : null)

/** A yacht's time zone — whole days on the console are its local days. @param {State} s @param {string | null} yachtId */
const zoneOf = (s, yachtId) => (yachtId ? lookup(s).yachts.get(yachtId)?.timezone : null) ?? s.workspace.timezone

/** The first instant of `from` and the first after `to`, in that zone. @param {string} from @param {string} to @param {string} tz */
const span = (from, to, tz) => ({ starts_at: zonedInstant(from, '00:00', tz), ends_at: zonedInstant(addDays(to, 1), '00:00', tz) })

/** The local days an API window covers. @param {any} r @param {string} tz */
const days = (r, tz) => ({ from: localDate(utc(r.starts_at), tz), to: localDate(addMinutes(utc(r.ends_at), -1), tz) })

/**
 * A maintenance blackout as a window. The API keeps no status on one: a
 * service-log entry that names it signed it off, on the day the work was done.
 *
 * @param {State} s @param {any} w @param {{ windowId: string | null, date: string }[]} log
 */
function windowFromApi(s, w, log) {
  const signedOff = log.find((l) => l.windowId === w.id)
  return {
    id: w.id,
    yachtId: w.yacht_id,
    kind: /** @type {keyof typeof MAINTENANCE_KINDS} */ ('scheduled'),
    ...days(w, zoneOf(s, w.yacht_id)),
    completedOn: signedOff?.date,
    reason: w.reason ?? '',
    vendor: '',
    blocksBookings: true,
    status: signedOff ? 'completed' : 'scheduled',
    createdAt: '',
    createdBy: '',
  }
}

/** A fleet-wide blackout is every yacht's. @param {State} s @param {any} b */
function blackoutFromApi(s, b) {
  return {
    id: b.id,
    name: b.reason || (b.kind === 'owner_use' ? 'Owner use' : 'Blackout'),
    reason: b.reason ?? '',
    ...days(b, zoneOf(s, b.yacht_id)),
    yachtIds: b.yacht_id ? [b.yacht_id] : s.yachts.map((y) => y.id),
    fleetWide: !b.yacht_id,
    status: 'active',
    createdAt: '',
    createdBy: '',
  }
}

/** @param {any} l @param {string} yachtId */
const logFromApi = (l, yachtId) => ({
  id: l.id,
  yachtId: l.yacht_id ?? yachtId,
  date: dateOnly(l.performed_on) ?? '',
  windowId: l.maintenance_window_id ?? null,
  work: l.work_performed ?? '',
  vendor: l.vendor ?? '',
  cost: l.cost_cents === null || l.cost_cents === undefined ? null : money(Number(l.cost_cents)),
  engineHours: l.engine_hours === null || l.engine_hours === undefined ? null : Number(l.engine_hours),
  nextServiceDue: dateOnly(l.next_service_due_on),
  recordedBy: '',
})

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, maintenance: { status, error } } }))
}

/** The departures a window or blackout covers are read again, so the calendar shows them blocked or free. */
const refreshCalendar = () => import('./calendar').then((m) => m.refreshDepartures())

/** What the API said a block does to the departures it covers, when it touches any. @param {any} data */
const blockMessage = (data) => (Array.isArray(data?.affected_slots) && data.affected_slots.length && data.message ? String(data.message) : undefined)

/**
 * Read every maintenance window, blackout and service-log entry, connected,
 * from a year back to two ahead. Their days are each yacht's local days, so
 * this waits for the yachts.
 */
export async function loadMaintenance() {
  if (!CONNECTED || getState().sync.maintenance?.status === 'loading') return
  setSync('loading')
  const failed = await whenLoaded(['yachts', 'fleetSetup'])
  if (failed) return setSync('error', `${failed} didn’t load, and maintenance is read against them.`)
  const today = getState().workspace.today
  const window = { from: `${addDays(today, -400)}T00:00:00Z`, to: `${addDays(today, 800)}T00:00:00Z` }
  const yachts = getState().yachts.map((y) => y.id)
  const [closures, ...logs] = await Promise.all([
    get('/v2/admin/blackouts', { query: window }),
    ...yachts.map((id) => get(`/v2/admin/yachts/${id}/maintenance-logs`)),
  ])
  const bad = [closures, ...logs].find((r) => !r.ok)
  if (bad && !bad.ok) return setSync('error', bad.error)
  if (!closures.ok || !Array.isArray(closures.data)) {
    return setSync('error', 'The booking service sent maintenance in a shape this console doesn’t read.')
  }
  /** @type {any[]} */
  const rows = closures.data
  const serviceLog = logs.flatMap((r, i) => (r.ok && Array.isArray(r.data?.maintenance_logs) ? r.data.maintenance_logs.map((/** @type {any} */ l) => logFromApi(l, yachts[i])) : []))
  commit((s) => ({
    ...s,
    maintenance: rows.filter((r) => r.kind === 'maintenance').map((w) => windowFromApi(s, w, serviceLog)),
    blackouts: rows.filter((r) => r.kind !== 'maintenance').map((b) => blackoutFromApi(s, b)),
    serviceLog,
    sync: { ...s.sync, maintenance: { status: 'ready', error: null } },
  }))
}

/** The fields of a log entry as the API takes them. @param {{ date: string, work: string, vendor: string, cost_cents: number | null, engineHours: number | null, nextServiceDue: string }} e @param {string | null} windowId */
const logToApi = (e, windowId) => ({
  performed_on: e.date,
  work_performed: e.work.trim(),
  ...(windowId ? { maintenance_window_id: windowId } : {}),
  ...(e.vendor.trim() ? { vendor: e.vendor.trim() } : {}),
  ...(e.cost_cents !== null ? { cost_cents: e.cost_cents } : {}),
  ...(e.engineHours !== null ? { engine_hours: e.engineHours } : {}),
  ...(e.nextServiceDue ? { next_service_due_on: e.nextServiceDue } : {}),
})

/* ---------------------------------------------------------------------------
   Maintenance windows
--------------------------------------------------------------------------- */

/**
 * @typedef {{
 *   yachtId: string, kind: keyof typeof MAINTENANCE_KINDS, from: string, to: string,
 *   reason: string, vendor: string, blocksBookings: boolean,
 * }} WindowInput
 */

/** @param {WindowInput} w @param {string} today */
function validateWindow(w, today) {
  if (!w.yachtId) return 'Choose a yacht.'
  if (!MAINTENANCE_KINDS[w.kind]) return 'Choose what kind of work this is.'
  if (!isDate(w.from) || !isDate(w.to)) return 'Enter the first and last day.'
  if (w.to < w.from) return 'The last day can’t be before the first.'
  if (w.to < today) return 'That window is already over. Record past work in the service log instead.'
  if (!w.reason.trim()) return 'Describe the work — it is shown to staff on every affected booking.'
  return null
}

/**
 * Schedule a window (PRD §13.5). Blocking windows flag every live booking
 * they overlap; nothing is cancelled.
 *
 * @param {WindowInput} input
 * @returns {Promise<SaveResult>}
 */
export async function scheduleMaintenance(input) {
  const s = getState()
  const error = validateWindow(input, s.workspace.today)
  if (error) return fail(error)
  const y = lookup(s).yachts.get(input.yachtId)
  if (!y) return fail('Choose a yacht.')

  if (CONNECTED) {
    const created = await post('/v2/admin/blackouts', {
      yacht_id: y.id,
      ...span(input.from, input.to, y.timezone),
      kind: 'maintenance',
      reason: input.reason.trim(),
    })
    if (!created.ok) return created
    const record = { id: created.data.id, ...input, kind: /** @type {const} */ ('scheduled'), reason: input.reason.trim(), vendor: '', blocksBookings: true, status: 'scheduled', createdAt: '', createdBy: '' }
    commit((st) => ({ ...st, maintenance: [...st.maintenance, record] }))
    await refreshCalendar()
    return { ok: true, id: record.id, warning: blockMessage(created.data) }
  }

  const id = newId('mw')
  const record = {
    id,
    ...input,
    reason: input.reason.trim(),
    vendor: input.vendor.trim(),
    status: 'scheduled',
    createdAt: clockNow(),
    createdBy: actorName(s),
  }
  const affected = input.blocksBookings ? bookingsInRange(s, { yachtIds: [y.id], ...input }).map((v) => v.id) : []
  commit((st) => ({
    ...st,
    maintenance: [...st.maintenance, record],
    bookings: affected.length
      ? flagBookings(
          st,
          affected,
          `${y.name} is blocked for ${MAINTENANCE_KINDS[input.kind].toLowerCase()} (${record.reason}) ${windowLabel(record)}.`,
          { type: 'maintenance', id },
          'Re-accommodation task raised · maintenance window overlaps this trip',
        )
      : st.bookings,
    yachts: st.yachts.map((x) =>
      x.id === y.id ? { ...x, audit: [...x.audit, entry(st, `Maintenance scheduled · ${MAINTENANCE_KINDS[input.kind]} ${windowLabel(record)}`, record.reason)] } : x,
    ),
  }))
  return { ok: true, id }
}

/**
 * Change a scheduled window's dates or details. Bookings the new dates reach
 * are flagged; bookings they no longer reach keep their flag, and their detail
 * page offers to close it now the cause has gone.
 *
 * Connected, its days and its reason can change; it always blocks bookings.
 *
 * @param {string} id
 * @param {WindowInput} input
 * @returns {Promise<SaveResult>}
 */
export async function updateMaintenance(id, input) {
  const s = getState()
  const w = s.maintenance.find((m) => m.id === id)
  if (!w) return fail('This window no longer exists.')
  if (w.status !== 'scheduled') return fail('Only a scheduled window can be changed.')
  const error = validateWindow({ ...input, yachtId: w.yachtId }, s.workspace.today)
  if (error) return fail(error)
  const y = lookup(s).yachts.get(w.yachtId)
  const next = { ...w, ...input, yachtId: w.yachtId, reason: input.reason.trim(), vendor: input.vendor.trim() }

  if (CONNECTED) {
    const times = span(input.from, input.to, zoneOf(s, w.yachtId))
    /** @type {Record<string, unknown>} */
    const body = {}
    if (input.from !== w.from) body.starts_at = times.starts_at
    if (input.to !== w.to) body.ends_at = times.ends_at
    if (next.reason !== w.reason) body.reason = next.reason
    if (!Object.keys(body).length) return { ok: true }
    const saved = await patch(`/v2/admin/blackouts/${id}`, body)
    if (!saved.ok) return saved
    commit((st) => ({ ...st, maintenance: st.maintenance.map((m) => (m.id === id ? { ...next, kind: w.kind, vendor: '', blocksBookings: true } : m)) }))
    await refreshCalendar()
    return { ok: true, warning: blockMessage(saved.data) }
  }
  const affected = next.blocksBookings ? bookingsInRange(s, { yachtIds: [w.yachtId], from: next.from, to: next.to }).map((v) => v.id) : []

  commit((st) => ({
    ...st,
    maintenance: st.maintenance.map((m) => (m.id === id ? next : m)),
    bookings: affected.length
      ? flagBookings(
          st,
          affected,
          `${y?.name} is blocked for ${MAINTENANCE_KINDS[next.kind].toLowerCase()} (${next.reason}) ${windowLabel(next)}.`,
          { type: 'maintenance', id },
          'Re-accommodation task raised · maintenance window overlaps this trip',
        )
      : st.bookings,
    yachts: st.yachts.map((x) =>
      x.id === w.yachtId ? { ...x, audit: [...x.audit, entry(st, `Maintenance changed · now ${windowLabel(next)}`)] } : x,
    ),
  }))
  return { ok: true }
}

/**
 * Sign a window off and log the work (Screen 5 "Maintenance logs").
 * Optionally returns a hull that is in maintenance to service.
 *
 * @param {string} id
 * @param {{
 *   completedOn: string, work: string, vendor: string, cost_cents: number | null,
 *   engineHours: number | null, nextServiceDue: string, returnToService: boolean,
 * }} input
 * Connected, the log entry that names the window is what signs it off. Work
 * that finished early then frees the days left: the window is cut short to
 * the sign-off day — to this moment, when that's today — so the yacht can be
 * sold again.
 *
 * @returns {Promise<SaveResult>}
 */
export async function completeMaintenance(id, input) {
  const s = getState()
  const w = s.maintenance.find((m) => m.id === id)
  if (!w) return fail('This window no longer exists.')
  if (w.status !== 'scheduled') return fail('This window is already closed.')
  if (!isDate(input.completedOn)) return fail('Enter the day the work finished.')
  if (input.completedOn > s.workspace.today) return fail('The work can’t finish in the future. Sign it off on the day.')
  if (!input.work.trim()) return fail('Describe the work that was done.')
  if (input.nextServiceDue && !isDate(input.nextServiceDue)) return fail('Enter the next service date, or leave it blank.')
  if (input.nextServiceDue && input.nextServiceDue < input.completedOn) return fail('The next service can’t be due before this work was done.')
  if (input.engineHours !== null && !isWholeNumber(input.engineHours)) return fail('Engine hours are a whole number.')

  if (CONNECTED) {
    const logged = await post(`/v2/admin/yachts/${w.yachtId}/maintenance-logs`, logToApi({ ...input, date: input.completedOn }, id))
    if (!logged.ok) return logged
    commit((st) => ({
      ...st,
      serviceLog: [...st.serviceLog, logFromApi(logged.data, w.yachtId)],
      maintenance: st.maintenance.map((m) => (m.id === id ? { ...m, status: 'completed', completedOn: input.completedOn } : m)),
    }))
    const freed = await releaseEarly(s, w, input.completedOn)
    await refreshCalendar()
    return freed.ok ? { ok: true } : { ok: true, warning: `The work is logged, but the days left are still blocked: ${freed.error}` }
  }

  const y = lookup(s).yachts.get(w.yachtId)
  const returning = input.returnToService && y?.status === 'maintenance'
  const log = {
    id: newId('log'),
    yachtId: w.yachtId,
    date: input.completedOn,
    windowId: id,
    work: input.work.trim(),
    vendor: input.vendor.trim(),
    cost: input.cost_cents === null ? null : money(input.cost_cents),
    engineHours: input.engineHours,
    nextServiceDue: input.nextServiceDue || null,
    recordedBy: actorName(s),
  }

  commit((st) => ({
    ...st,
    maintenance: st.maintenance.map((m) => (m.id === id ? { ...m, status: 'completed', completedOn: input.completedOn } : m)),
    serviceLog: [...st.serviceLog, log],
    yachts: st.yachts.map((x) =>
      x.id === w.yachtId
        ? {
            ...x,
            status: returning ? 'active' : x.status,
            audit: [
              ...x.audit,
              entry(st, `Maintenance complete · ${windowLabel(w)}`, log.work),
              ...(returning ? [entry(st, 'Status changed · Maintenance → Active', 'Maintenance signed off.')] : []),
            ],
          }
        : x,
    ),
  }))
  return { ok: true }
}

/**
 * Signed off before its last day, connected: free the days left. Nothing to do
 * when the window had run its course. The end moves to the close of the
 * sign-off day, or to now when that's today. Work signed off before the window
 * even began takes the whole block away — there is no day of it left to keep.
 *
 * @param {State} s
 * @param {State['maintenance'][number]} w
 * @param {string} completedOn
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
async function releaseEarly(s, w, completedOn) {
  const tz = zoneOf(s, w.yachtId)
  const planned = span(w.from, w.to, tz)
  const closing = completedOn >= s.workspace.today ? clockNow() : span(completedOn, completedOn, tz).ends_at
  if (Date.parse(closing) >= Date.parse(planned.ends_at)) return { ok: true }
  if (Date.parse(closing) <= Date.parse(planned.starts_at)) {
    const gone = await del(`/v2/admin/blackouts/${w.id}`)
    if (!isGone(gone)) return /** @type {any} */ (gone)
    commit((st) => ({ ...st, maintenance: st.maintenance.filter((m) => m.id !== w.id) }))
    return { ok: true }
  }
  const saved = await patch(`/v2/admin/blackouts/${w.id}`, { ends_at: closing })
  if (!saved.ok) return saved
  const to = localDate(addMinutes(closing, -1), tz)
  commit((st) => ({ ...st, maintenance: st.maintenance.map((m) => (m.id === w.id ? { ...m, to } : m)) }))
  return { ok: true }
}

/**
 * Call a window off. It stays on record with the reason — except connected,
 * where the booking service deletes it.
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function cancelMaintenance(id, { reason }) {
  const s = getState()
  const w = s.maintenance.find((m) => m.id === id)
  if (!w) return fail('This window no longer exists.')
  if (w.status !== 'scheduled') return fail('This window is already closed.')
  if (CONNECTED) {
    const gone = await del(`/v2/admin/blackouts/${id}`)
    if (!isGone(gone)) return /** @type {any} */ (gone)
    commit((st) => ({ ...st, maintenance: st.maintenance.filter((m) => m.id !== id) }))
    await refreshCalendar()
    return { ok: true }
  }
  if (!reason.trim()) return fail('Say why the work is off.')
  commit((st) => ({
    ...st,
    maintenance: st.maintenance.map((m) => (m.id === id ? { ...m, status: 'cancelled', cancelledReason: reason.trim() } : m)),
    yachts: st.yachts.map((x) =>
      x.id === w.yachtId ? { ...x, audit: [...x.audit, entry(st, `Maintenance cancelled · ${windowLabel(w)}`, reason.trim())] } : x,
    ),
  }))
  return { ok: true }
}

/**
 * Whether a window can be deleted rather than cancelled: one that hasn't
 * started — still planned, its first day ahead — and that no service-log entry
 * names. Started, finished or cancelled, a window is the yacht's maintenance
 * history. Never offered connected: cancelling deletes it there, so the two
 * would be the same button twice.
 *
 * @param {State} s
 * @param {State['maintenance'][number]} w
 */
export function canDeleteWindow(s, w) {
  if (!canStore('maintenanceDetails') || w.status !== 'scheduled') return false
  if (s.serviceLog.some((l) => l.windowId === w.id)) return false
  return w.from > s.workspace.today
}

/**
 * Delete a window scheduled by mistake. It frees the yacht's days just as
 * cancelling does, but leaves nothing in the history — so only one that never
 * started (`canDeleteWindow`). Bookings it flagged keep their task, like a
 * cancelled window's.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function deleteMaintenance(id) {
  const s = getState()
  const w = s.maintenance.find((m) => m.id === id)
  if (!w) return fail('This window no longer exists.')
  if (!canDeleteWindow(s, w)) return fail('Only a window that hasn’t started can be deleted. Cancel it instead — it stays in the yacht’s history.')
  commit((st) => ({
    ...st,
    maintenance: st.maintenance.filter((m) => m.id !== id),
    yachts: st.yachts.map((x) => (x.id === w.yachtId ? { ...x, audit: [...x.audit, entry(st, `Maintenance window deleted · ${windowLabel(w)}`, w.reason)] } : x)),
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Blackouts
--------------------------------------------------------------------------- */

/**
 * @typedef {{ name: string, from: string, to: string, reason: string, yachtIds: string[] }} BlackoutInput
 */

/** @param {BlackoutInput} b @param {string} today */
function validateBlackout(b, today) {
  if (!b.name.trim()) return 'Name the closure — “Thanksgiving Day”, “Harbour closed”.'
  if (!isDate(b.from) || !isDate(b.to)) return 'Enter the first and last day.'
  if (b.to < b.from) return 'The last day can’t be before the first.'
  if (b.to < today) return 'That date has passed.'
  if (!b.yachtIds.length) return 'Choose at least one yacht.'
  return null
}

/**
 * Connected, the API keeps one blackout per yacht, or one for every yacht —
 * the new ones too — and a single reason, which is its name here.
 *
 * @param {BlackoutInput & { fleetWide?: boolean }} input
 * @returns {Promise<SaveResult>}
 */
export async function createBlackout(input) {
  const s = getState()
  const error = validateBlackout(input, s.workspace.today)
  if (error) return fail(error)

  if (CONNECTED) {
    const reason = input.name.trim()
    const targets = input.fleetWide ? [null] : input.yachtIds
    /** @type {any[]} */
    const made = []
    let warning
    for (const yachtId of targets) {
      const times = span(input.from, input.to, zoneOf(s, yachtId))
      const created = await post('/v2/admin/blackouts', { yacht_id: yachtId, ...times, reason })
      if (!created.ok) {
        if (made.length) commit((st) => ({ ...st, blackouts: [...st.blackouts, ...made] }))
        if (made.length) await refreshCalendar()
        return { ok: false, error: made.length ? `${created.error} It was saved for ${made.length} of the yachts — the list shows which.` : created.error }
      }
      warning = blockMessage(created.data) ?? warning
      made.push(blackoutFromApi(s, { id: created.data.id, yacht_id: yachtId, reason, ...times }))
    }
    commit((st) => ({ ...st, blackouts: [...st.blackouts, ...made] }))
    await refreshCalendar()
    return { ok: true, id: made[0].id, warning }
  }
  const id = newId('bo')
  const record = {
    id,
    ...input,
    name: input.name.trim(),
    reason: input.reason.trim(),
    status: 'active',
    createdAt: clockNow(),
    createdBy: actorName(s),
  }
  const affected = bookingsInRange(s, input).map((v) => v.id)
  commit((st) => ({
    ...st,
    blackouts: [...st.blackouts, record],
    bookings: affected.length
      ? flagBookings(st, affected, `${record.name} — no sailing ${windowLabel(record)}.`, { type: 'blackout', id }, 'Re-accommodation task raised · blackout covers this trip')
      : st.bookings,
  }))
  return { ok: true, id }
}

/**
 * Change a blackout's days or name.
 *
 * Connected (`PATCH /admin/blackouts/{id}`, since November 2026) its days and
 * its one reason change; the yacht it covers — or every yacht — stays as
 * made. The API answers with what the new days close, not the blackout, so
 * the record is put together here.
 *
 * @param {string} id
 * @param {BlackoutInput} input
 * @returns {Promise<SaveResult>}
 */
export async function updateBlackout(id, input) {
  const s = getState()
  const b = s.blackouts.find((x) => x.id === id)
  if (!b) return fail('This blackout no longer exists.')
  if (b.status !== 'active') return fail('A lifted blackout can’t be changed.')
  const error = validateBlackout(input, s.workspace.today)
  if (error) return fail(error)

  if (CONNECTED) {
    const kept = /** @type {any} */ (b)
    if (!kept.fleetWide && [...input.yachtIds].sort().join() !== [...b.yachtIds].sort().join()) {
      return fail('The booking service keeps a blackout’s yacht as made. Lift this one and add another for different yachts.')
    }
    const name = input.name.trim()
    const times = span(input.from, input.to, zoneOf(s, kept.fleetWide ? null : b.yachtIds[0]))
    /** @type {Record<string, string>} */
    const body = {}
    if (input.from !== b.from) body.starts_at = times.starts_at
    if (input.to !== b.to) body.ends_at = times.ends_at
    if (name !== b.name) body.reason = name
    if (!Object.keys(body).length) return { ok: true }
    const saved = await patch(`/v2/admin/blackouts/${id}`, body)
    if (!saved.ok) return saved
    commit((st) => ({ ...st, blackouts: st.blackouts.map((x) => (x.id === id ? { ...x, name, reason: name, from: input.from, to: input.to } : x)) }))
    await refreshCalendar()
    return { ok: true, warning: blockMessage(saved.data) }
  }

  const next = { ...b, ...input, name: input.name.trim(), reason: input.reason.trim() }
  const affected = bookingsInRange(s, input).map((v) => v.id)
  commit((st) => ({
    ...st,
    blackouts: st.blackouts.map((x) => (x.id === id ? next : x)),
    bookings: affected.length
      ? flagBookings(st, affected, `${next.name} — no sailing ${windowLabel(next)}.`, { type: 'blackout', id }, 'Re-accommodation task raised · blackout covers this trip')
      : st.bookings,
  }))
  return { ok: true }
}

/**
 * Lift a blackout. It stays on record with the reason.
 *
 * Connected, the API deletes it — a lifted blackout isn't kept there.
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function liftBlackout(id, { reason }) {
  const s = getState()
  const b = s.blackouts.find((x) => x.id === id)
  if (!b) return fail('This blackout no longer exists.')
  if (b.status !== 'active') return fail('This blackout is already lifted.')
  if (CONNECTED) {
    const gone = await del(`/v2/admin/blackouts/${id}`)
    if (!gone.ok) return gone
    commit((st) => ({ ...st, blackouts: st.blackouts.filter((x) => x.id !== id) }))
    await refreshCalendar()
    return { ok: true }
  }
  if (!reason.trim()) return fail('Say why the closure is lifted.')
  commit((st) => ({
    ...st,
    blackouts: st.blackouts.map((x) =>
      x.id === id ? { ...x, status: 'lifted', liftedReason: reason.trim(), liftedBy: actorName(st) } : x,
    ),
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Service log
--------------------------------------------------------------------------- */

/**
 * Record work done outside a scheduled window — a quick fix at the dock.
 *
 * @param {{
 *   yachtId: string, date: string, work: string, vendor: string, cost_cents: number | null,
 *   engineHours: number | null, nextServiceDue: string,
 * }} input
 * @returns {Promise<SaveResult>}
 */
export async function addServiceEntry(input) {
  const s = getState()
  if (!s.yachts.some((y) => y.id === input.yachtId)) return fail('Choose a yacht.')
  if (!isDate(input.date)) return fail('Enter the date of the work.')
  if (input.date > s.workspace.today) return fail('Log work once it’s done. Schedule future work as a maintenance window.')
  if (!input.work.trim()) return fail('Describe the work that was done.')
  if (input.nextServiceDue && !isDate(input.nextServiceDue)) return fail('Enter the next service date, or leave it blank.')
  if (input.nextServiceDue && input.nextServiceDue <= input.date) return fail('The next service is due after this one.')
  if (input.engineHours !== null && !isWholeNumber(input.engineHours)) return fail('Engine hours are a whole number.')
  if (input.vendor.trim().length > 255) return fail('Keep the vendor under 255 characters.')

  if (CONNECTED) {
    const logged = await post(`/v2/admin/yachts/${input.yachtId}/maintenance-logs`, logToApi(input, null))
    if (!logged.ok) return logged
    commit((st) => ({ ...st, serviceLog: [...st.serviceLog, logFromApi(logged.data, input.yachtId)] }))
    return { ok: true }
  }

  const log = {
    id: newId('log'),
    yachtId: input.yachtId,
    date: input.date,
    windowId: null,
    work: input.work.trim(),
    vendor: input.vendor.trim(),
    cost: input.cost_cents === null ? null : money(input.cost_cents),
    engineHours: input.engineHours,
    nextServiceDue: input.nextServiceDue || null,
    recordedBy: actorName(s),
  }
  commit((st) => ({
    ...st,
    serviceLog: [...st.serviceLog, log],
    yachts: st.yachts.map((x) =>
      x.id === input.yachtId
        ? { ...x, audit: [...x.audit, entry(st, `Service logged · ${formatCalendarDate(input.date, 'medium')}`, log.work)] }
        : x,
    ),
  }))
  return { ok: true }
}

/**
 * Delete a service-log entry made in error — logged against the wrong yacht,
 * or twice. Nothing refers to an entry. If it signed a window off, the window
 * stays completed.
 *
 * Connected: `DELETE /admin/yachts/{yacht_id}/maintenance-logs/{log_id}`
 * (since November 2026). There the entry is all that says a window was signed
 * off, so without it the window waits for a sign-off again.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function deleteServiceEntry(id) {
  const s = getState()
  const e = s.serviceLog.find((l) => l.id === id)
  if (!e) return fail('This entry no longer exists.')
  if (CONNECTED) {
    const gone = await del(`/v2/admin/yachts/${e.yachtId}/maintenance-logs/${id}`)
    if (!isGone(gone)) return deleteRefusal(/** @type {any} */ (gone), 'This entry', '')
    commit((st) => {
      const serviceLog = st.serviceLog.filter((l) => l.id !== id)
      const reopened = e.windowId && !serviceLog.some((l) => l.windowId === e.windowId) ? e.windowId : null
      return {
        ...st,
        serviceLog,
        maintenance: reopened ? st.maintenance.map((m) => (m.id === reopened ? { ...m, status: 'scheduled', completedOn: undefined } : m)) : st.maintenance,
      }
    })
    return { ok: true }
  }
  commit((st) => ({
    ...st,
    serviceLog: st.serviceLog.filter((l) => l.id !== id),
    yachts: st.yachts.map((x) => (x.id === e.yachtId ? { ...x, audit: [...x.audit, entry(st, `Service entry deleted · ${formatCalendarDate(e.date, 'medium')}`, e.work)] } : x)),
  }))
  return { ok: true }
}
