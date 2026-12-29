import { clockNow, commit, getState, newId } from './store'
import { actorName, entry, fail } from './audit'
import { flagBookings } from './fleet'
import { isLive } from '../domain/bookings'
import { checkSlotDraft, previewGeneration, slotView, templateProblem } from '../domain/calendar'
import { SLOT_SOURCES, TEMPLATE_STATUS, activeHolds, daysLabel, isOnSlot, recurrenceLabel, slotKey, startLabel } from '../domain/slots'
import { formatMoney, money } from '../domain/money'
import { addDays, apiInstant, formatCalendarDate, formatDuration, formatTime, localDate } from '../domain/time'
import { tripMinutes } from '../domain/experiences'
import { lookup } from '../domain/bookings'
import { get, patch, post } from './http'
import { deleteRow } from './deleting'
import { CONNECTED, canStore } from './source'

/**
 * Calendar actions — departures, holds and schedule templates.
 *
 * Same contract as `api/fleet.js`: validate, apply, answer `{ ok }` or
 * `{ ok: false, error }` with a sentence to show, and audit every change.
 *
 * The rules this module keeps (PRD §4 Principle 5, §13.4, SDD §6.3):
 *  - a slot is closed to stop selling it, or cancelled, which turns every
 *    booking on it into a re-accommodation task; it is deleted only when it
 *    was made by mistake and nothing — a booking, a hold — ever touched it;
 *  - a template never changes or closes a slot that carries a booking or a
 *    hold, and nothing it would do is written until the preview is applied;
 *  - every generation pass is logged, so "why is there no slot on the 14th?"
 *    has an answer.
 *
 * Connected (api/source.js), departures are the Booking Engine's
 * availabilities and schedules its schedule templates. The API keeps a
 * departure's seats, its bookings and why it's blocked; it can't move a
 * departure or keep a name or note on one. A schedule can be edited — what
 * it builds from then on changes, departures already built stay as they
 * are — paused, resumed or archived, and the API builds its departures
 * itself, nightly and when asked. A departure or a schedule nothing has used
 * yet can be deleted.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['slots'][number]} Slot
 * @typedef {State['scheduleTemplates'][number]} Template
 * @typedef {import('./audit').Result} Result
 * @typedef {import('../domain/calendar').TemplateDraft} TemplateDraft
 * @typedef {Result & { id?: string, warning?: string }} SaveResult
 */

/* ---------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------- */

/** @param {string} id */
const findSlot = (id) => getState().slots.find((sl) => sl.id === id)

/**
 * @param {string} id
 * @param {(slot: Slot, s: State) => Slot} update
 */
function updateSlotRecord(id, update) {
  commit((s) => ({ ...s, slots: s.slots.map((sl) => (sl.id === id ? { ...update(sl, s), updatedAt: clockNow() } : sl)) }))
}

/** "Sat, Sep 12 · 5:45 PM" — how a departure is named in audit lines and messages. @param {Slot} sl */
const when = (sl) => `${formatCalendarDate(localDate(sl.starts_at, sl.timezone), 'weekday')} · ${formatTime(sl.starts_at, sl.timezone)}`

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

/** How far back and ahead the calendar is read when connected. */
const PAST_DAYS = 60
const AHEAD_DAYS = 400
const PAGE = 500

/** An instant as the console keeps them: `toISOString()`, so they compare as strings. @param {string | null | undefined} ts */
const utc = (ts) => (ts ? new Date(/** @type {string} */ (apiInstant(ts))).toISOString() : '')

/** @param {unknown} d A date, or a naive datetime from a raw row. */
const dateOnly = (d) => (typeof d === 'string' ? d.slice(0, 10) : null)

/**
 * A departure as the store keeps it. The API's seats, bookings and blocks
 * ride along in `api`, since bookings and holds aren't read here yet.
 *
 * @param {any} r
 * @param {Slot & { api?: any }} [before] The record it replaces — a save answers without bookings.
 * @returns {Slot}
 */
function slotFromApi(r, before) {
  const raw = r.slot_status ?? r.status
  return /** @type {Slot} */ ({
    id: r.id,
    offeringId: r.offering_id,
    yachtId: r.yacht_id,
    experienceId: r.tour_type_id,
    variantId: r.variant_id ?? null,
    starts_at: utc(r.starts_at),
    ends_at: utc(r.ends_at),
    timezone: r.timezone,
    capacity: r.capacity_total ?? null,
    priceOverride: r.price_override ? money(r.price_override.amount_cents) : null,
    status: raw === 'closed' || raw === 'cancelled' ? raw : 'open',
    source: r.schedule_template_id ? 'template' : 'one_time',
    templateId: r.schedule_template_id ?? null,
    label: null,
    note: '',
    closedReason: null,
    cancelledReason: null,
    createdAt: '',
    createdBy: '',
    updatedAt: clockNow(),
    audit: [],
    api: {
      full: raw === 'full',
      confirmed: r.capacity_confirmed ?? 0,
      held: r.capacity_held ?? 0,
      blockedBy: r.blocked_by ?? before?.api?.blockedBy ?? [],
      bookings: Array.isArray(r.bookings)
        ? r.bookings.map((/** @type {any} */ b) => ({ id: b.booking_id, reference: b.reference ?? b.booking_id, status: b.status, guests: b.party_size, customer: b.customer_name ?? '' }))
        : (before?.api?.bookings ?? []),
    },
  })
}

/** @param {Slot} record */
function keepSlot(record) {
  commit((s) => ({ ...s, slots: s.slots.some((x) => x.id === record.id) ? s.slots.map((x) => (x.id === record.id ? record : x)) : [...s.slots, record] }))
}

/** @param {'departures' | 'schedules'} module @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(module, status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, [module]: { status, error } } }))
}

/**
 * Every departure from two months back to a year and more ahead, a page at a
 * time. Cancelled departures aren't on the API's calendar.
 *
 * @returns {Promise<{ ok: true, slots: Slot[] } | { ok: false, error: string }>}
 */
async function readDepartures() {
  const today = getState().workspace.today
  /** @type {any[]} */
  const rows = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await get('/v2/calendar', { query: { start_date: addDays(today, -PAST_DAYS), end_date: addDays(today, AHEAD_DAYS), limit: PAGE, offset } })
    if (!page.ok) return page
    if (!Array.isArray(page.data?.slots)) {
      return { ok: false, error: 'The booking service sent its calendar in a shape this console doesn’t read — it may need updating to its latest version.' }
    }
    rows.push(...page.data.slots)
    if (!page.data.pagination?.has_more) break
  }
  return { ok: true, slots: rows.map((r) => slotFromApi(r)) }
}

/** Read every departure, connected — once per page load and on "Try again". */
export async function loadDepartures() {
  if (!CONNECTED || getState().sync.departures?.status === 'loading') return
  setSync('departures', 'loading')
  const read = await readDepartures()
  if (!read.ok) return setSync('departures', 'error', read.error)
  commit((s) => ({ ...s, slots: read.slots, sync: { ...s.sync, departures: { status: 'ready', error: null } } }))
}

/**
 * Read the departures again after the API built some, or after a window or
 * blackout changed what blocks them — without the calendar flashing to
 * "loading".
 */
export async function refreshDepartures() {
  if (!CONNECTED || getState().sync.departures?.status !== 'ready') return
  const read = await readDepartures()
  if (read.ok) commit((s) => ({ ...s, slots: read.slots }))
}

/**
 * A start time as the API sends it — "10:00:00", or "0:00:00" for midnight
 * when it comes out of a timedelta — as "HH:MM". Midnight is a time, not a
 * missing one.
 *
 * @param {unknown} t
 */
const clockIn = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ''))
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null
}

/** ISO weekdays (Monday 1 … Sunday 7) ↔ the console's (`Date#getUTCDay`, Sunday 0). */
const dayIn = (/** @type {number} */ d) => (d === 7 ? 0 : d)
const dayOut = (/** @type {number} */ d) => (d === 0 ? 7 : d)

/**
 * A schedule template as the store keeps it. A sunset start is "this long
 * before sunset" in the console and "the trip's length plus a buffer before
 * sunset" in the API — the same thing counted differently.
 *
 * @param {any} t
 * @returns {Template}
 */
function templateFromApi(t) {
  const sun = t.anchor_mode === 'sunset' || t.anchor_mode === 'sunrise'
  return /** @type {Template} */ ({
    id: t.id,
    offeringId: t.offering_id,
    name: t.name,
    days: t.byweekday ? String(t.byweekday).split(',').map(Number).map(dayIn) : [1, 2, 3, 4, 5, 6, 0],
    anchor: t.anchor_mode === 'sunrise' ? 'sunrise' : sun ? 'sunset' : 'fixed',
    time: t.local_start_time === null || t.local_start_time === undefined ? null : clockIn(t.local_start_time),
    offsetMinutes: t.anchor_mode === 'sunset' ? (t.duration_minutes ?? 0) + (t.anchor_buffer_minutes ?? 0) : t.anchor_mode === 'sunrise' ? (t.anchor_buffer_minutes ?? 0) : null,
    variantId: t.variant_id ?? null,
    capacity: t.capacity_total ?? null,
    validFrom: dateOnly(t.starts_on) ?? '',
    validTo: dateOnly(t.ends_on),
    horizonDays: t.horizon_days ?? 120,
    status: t.status === 'paused' || t.status === 'archived' ? t.status : 'active',
    createdAt: '',
    createdBy: '',
    audit: [],
    updatedAt: clockNow(),
    api: { interval: t.interval ?? 1, frequency: t.frequency ?? 'weekly', builtThrough: dateOnly(t.last_generated_through) },
  })
}

/** A generation run as the log shows it; previews aren't runs that built anything, so they're left out. @param {any} r */
const runFromApi = (r) => ({
  id: r.id,
  templateId: r.template_id,
  at: utc(r.ran_at),
  actor: 'Booking service',
  trigger: /** @type {'manual'} */ ('manual'),
  created: r.created_count ?? 0,
  updated: 0,
  closed: 0,
  kept: r.skipped_count ?? 0,
  skipped: (r.conflicted_count ?? 0) + (r.blocked_count ?? 0),
  notes: r.error ? [String(r.error)] : [],
  through: dateOnly(r.window_ends_on) ?? '',
})

/** @param {string} id */
async function readRuns(id) {
  const runs = await get(`/v2/admin/schedule-templates/${id}/runs`, { query: { limit: 20 } })
  if (!runs.ok) return runs
  return { ok: /** @type {const} */ (true), runs: (Array.isArray(runs.data) ? runs.data : []).filter((r) => !r.dry_run).map(runFromApi) }
}

/** Read every schedule and its recent runs, connected. */
export async function loadSchedules() {
  if (!CONNECTED || getState().sync.schedules?.status === 'loading') return
  setSync('schedules', 'loading')
  const list = await get('/v2/admin/schedule-templates')
  if (!list.ok) return setSync('schedules', 'error', list.error)
  if (!Array.isArray(list.data)) return setSync('schedules', 'error', 'The booking service sent its schedules in a shape this console doesn’t read.')
  const runs = await Promise.all(list.data.map((/** @type {any} */ t) => readRuns(t.id)))
  const failed = runs.find((r) => !r.ok)
  if (failed && !failed.ok) return setSync('schedules', 'error', failed.error)
  commit((s) => ({
    ...s,
    scheduleTemplates: list.data.map(templateFromApi),
    generationRuns: runs.flatMap((r) => (r.ok ? r.runs : [])),
    sync: { ...s.sync, schedules: { status: 'ready', error: null } },
  }))
}

/**
 * Have the API build a schedule's departures now, then read them back — the
 * nightly run does the same. Says what it made of each date.
 *
 * @param {string} id
 * @returns {Promise<SaveResult & { built?: { created: number, skipped: number, conflicted: number, blocked: number } }>}
 */
export async function buildSchedule(id) {
  const built = await post(`/v2/admin/schedule-templates/${id}/generate`, undefined)
  if (!built.ok) return built
  const [runs] = await Promise.all([readRuns(id), refreshDepartures()])
  if (runs.ok) commit((s) => ({ ...s, generationRuns: [...runs.runs, ...s.generationRuns.filter((r) => r.templateId !== id)] }))
  const d = built.data ?? {}
  return { ok: true, id, built: { created: d.created ?? 0, skipped: d.skipped ?? 0, conflicted: d.conflicted ?? 0, blocked: d.blocked ?? 0 } }
}

/**
 * What building a schedule now would do, date by date, without doing it.
 *
 * @param {string} id
 * @returns {Promise<{ ok: true, from: string, to: string, items: { date: string, startsAt: string | null, outcome: 'created' | 'skipped' | 'conflicted' | 'blocked', reason: string }[] } | { ok: false, error: string }>}
 */
export async function previewSchedule(id) {
  const r = await post(`/v2/admin/schedule-templates/${id}/preview`, undefined)
  if (!r.ok) return r
  return {
    ok: true,
    from: r.data?.window_starts_on ?? '',
    to: r.data?.window_ends_on ?? '',
    items: (r.data?.items ?? []).map((/** @type {any} */ i) => ({ date: i.local_date, startsAt: apiInstant(i.starts_at) ?? null, outcome: i.outcome, reason: i.reason ?? '' })),
  }
}

/* ---------------------------------------------------------------------------
   Slots (PRD Screen 12) — holds live in api/holds.js
--------------------------------------------------------------------------- */

/**
 * @typedef {import('../domain/calendar').SlotDraft & { price_cents: number | null, label: string, note: string }} SlotInput
 */

/**
 * Add a one-time departure, or a charter window drawn around an enquiry — the
 * normal path for weddings and corporate charters, including dates beyond the
 * schedule's horizon (PRD Screen 10, SDD §6.3).
 *
 * Connected, the API makes it; it keeps no name or note on a departure, so
 * charter windows stay on the sample workspace.
 *
 * @param {SlotInput} input
 * @returns {Promise<SaveResult>}
 */
export async function createSlot(input) {
  const s = getState()
  const check = checkSlotDraft(s, input)
  if (!check.ok) return fail(check.error)
  if (input.kind === 'charter_window' && !canStore('charterWindows')) return fail('The booking service keeps no name on a departure, so a charter window can’t be saved there yet. Add a one-time departure.')
  if (input.kind === 'charter_window' && !input.label.trim()) return fail('Name the charter — “Garcia wedding”, “Acme offsite”.')
  const { offering } = check

  if (CONNECTED) {
    const variantId = input.variantId ?? offering.experience.variants[0]?.id ?? null
    const created = await post('/v2/admin/availabilities', {
      offering_id: offering.id,
      starts_at: check.starts_at,
      ends_at: check.ends_at,
      ...(input.capacity !== null ? { capacity_total: input.capacity } : {}),
      ...(variantId ? { variant_id: variantId } : {}),
      ...(input.price_cents !== null ? { price_override_cents: input.price_cents } : {}),
    })
    if (!created.ok) return created
    keepSlot(slotFromApi(created.data))
    return { ok: true, id: created.data.id }
  }
  const id = newId('slot')
  const at = clockNow()
  /** @type {Slot} */
  const record = {
    id,
    offeringId: offering.id,
    yachtId: offering.yachtId,
    experienceId: offering.experienceId,
    variantId: input.kind === 'one_time' ? (input.variantId ?? offering.experience.variants[0]?.id ?? null) : null,
    starts_at: check.starts_at,
    ends_at: check.ends_at,
    timezone: offering.yacht.timezone,
    capacity: input.capacity,
    priceOverride: input.price_cents === null ? null : money(input.price_cents),
    status: 'open',
    source: input.kind,
    templateId: null,
    label: input.kind === 'charter_window' ? input.label.trim() : null,
    note: input.note.trim(),
    closedReason: null,
    cancelledReason: null,
    createdAt: at,
    createdBy: actorName(s),
    updatedAt: at,
    audit: [entry(s, `Created · ${SLOT_SOURCES[input.kind]}`, input.note.trim() || undefined)],
  }
  commit((st) => ({ ...st, slots: [...st.slots, record] }))
  return { ok: true, id }
}

/**
 * Change a departure's capacity, price or note — and, while nothing is sold or
 * held on it, its time. Refused if someone else changed it after the editor
 * opened (PRD §23.3 — "someone else changed this").
 *
 * Connected, only the capacity and price can change: the API can't move a
 * departure, and keeps a capacity or price once one is set.
 *
 * @param {string} id
 * @param {SlotInput} input
 * @param {string} openedAt The slot's `updatedAt` when the editor opened.
 * @returns {Promise<SaveResult>}
 */
export async function updateSlot(id, input, openedAt) {
  const s = getState()
  const slot = findSlot(id)
  if (!slot) return fail('This departure no longer exists.')
  if (slot.updatedAt !== openedAt) {
    return fail('Someone else changed this departure while you had it open. Close it and open it again to see what changed.')
  }
  if (slot.status === 'cancelled') return fail('A cancelled departure can’t be changed.')
  const v = slotView(s, slot)
  const check = checkSlotDraft(s, input, slot)
  if (!check.ok) return fail(check.error)
  const timeChanged = check.starts_at !== slot.starts_at || check.ends_at !== slot.ends_at
  if (timeChanged && (v.bookings.some((b) => isLive(b.booking)) || v.holds.length)) {
    return fail('Guests are booked or holding seats on it, so its time is fixed. Rebook them onto another departure instead.')
  }
  if (timeChanged && slot.source === 'template') {
    return fail('This departure comes from a schedule. Change the schedule, or close this one and add a one-time departure.')
  }

  const price = input.price_cents === null ? null : money(input.price_cents)

  if (CONNECTED) {
    if (timeChanged) return fail('The booking service can’t move a departure once it’s made. Cancel this one and add another at the new time.')
    if (slot.capacity !== null && input.capacity === null) return fail('Its capacity can’t go back to the offering’s once it’s set — change the number instead.')
    if (slot.priceOverride && !price) return fail('Its own price can’t be taken off once it’s set — change the amount instead.')
    const api = /** @type {any} */ (slot).api
    /** @type {Record<string, unknown>} */
    const body = {}
    if (input.capacity !== null && input.capacity !== slot.capacity) body.capacity_total = input.capacity
    if (price && price.amount_cents !== slot.priceOverride?.amount_cents) body.price_override_cents = price.amount_cents
    // A sold-out departure stays "full" on the API until it's put back on sale.
    if (api?.full && typeof body.capacity_total === 'number' && body.capacity_total > api.confirmed + api.held) body.status = 'open'
    if (!Object.keys(body).length) return { ok: true }
    const saved = await patch(`/v2/admin/availabilities/${id}`, body)
    if (!saved.ok) return saved
    keepSlot(slotFromApi(saved.data, slot))
    return { ok: true }
  }

  const changes = [
    timeChanged && `moved to ${formatCalendarDate(input.date, 'weekday')} · ${formatTime(check.starts_at, slot.timezone)}`,
    (slot.capacity ?? null) !== input.capacity && `capacity ${slot.capacity ?? 'from the offering'} → ${input.capacity ?? 'from the offering'}`,
    (slot.priceOverride?.amount_cents ?? null) !== (price?.amount_cents ?? null) &&
      (price ? `price ${formatMoney(price)} for this departure` : 'back to the rate card'),
    slot.source === 'charter_window' && input.label.trim() !== slot.label && `renamed ${input.label.trim()}`,
    input.note.trim() !== slot.note && 'note updated',
  ].filter(Boolean)
  if (!changes.length) return { ok: true }
  if (slot.source === 'charter_window' && !input.label.trim()) return fail('A charter window needs a name.')

  updateSlotRecord(id, (sl, st) => ({
    ...sl,
    starts_at: check.starts_at,
    ends_at: check.ends_at,
    variantId: sl.source === 'one_time' ? (input.variantId ?? sl.variantId) : sl.variantId,
    capacity: input.capacity,
    priceOverride: price,
    label: sl.source === 'charter_window' ? input.label.trim() : sl.label,
    note: input.note.trim(),
    audit: [...sl.audit, entry(st, `Changed · ${changes.join(', ')}`)],
  }))
  return { ok: true }
}

/**
 * Close, reopen or cancel a departure on the API. No reason is kept there.
 *
 * @param {Slot} slot
 * @param {'open' | 'closed' | 'cancelled'} status
 * @returns {Promise<SaveResult>}
 */
async function setApiStatus(slot, status) {
  const saved = await patch(`/v2/admin/availabilities/${slot.id}`, { status })
  if (!saved.ok) return saved
  keepSlot(slotFromApi(saved.data, slot))
  return { ok: true }
}

/**
 * Stop selling a departure without touching anyone on it (SDD §6.3 — "staff
 * may close a slot without deleting it").
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function closeSlot(id, { reason }) {
  const slot = findSlot(id)
  if (!slot) return fail('This departure no longer exists.')
  if (slot.status !== 'open') return fail('Only an open departure can be closed.')
  if (CONNECTED) return setApiStatus(slot, 'closed')
  if (!reason.trim()) return fail('Say why it’s closed — staff see it on the calendar.')
  updateSlotRecord(id, (sl, st) => ({
    ...sl,
    status: 'closed',
    closedReason: reason.trim(),
    audit: [...sl.audit, entry(st, 'Closed · Open → Closed', reason.trim())],
  }))
  return { ok: true }
}

/**
 * Put a closed departure back on sale.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function reopenSlot(id) {
  const s = getState()
  const slot = findSlot(id)
  if (!slot) return fail('This departure no longer exists.')
  if (slot.status !== 'closed') return fail('Only a closed departure can be reopened.')
  if (slot.starts_at <= s.workspace.now) return fail('This departure has already left.')
  if (CONNECTED) return setApiStatus(slot, 'open')
  updateSlotRecord(id, (sl, st) => ({
    ...sl,
    status: 'open',
    closedReason: null,
    audit: [...sl.audit, entry(st, 'Reopened · Closed → Open')],
  }))
  return { ok: true }
}

/**
 * Cancel a departure (SDD §3.7 — "cancelling a slot raises re-accommodation
 * tasks for every affected booking rather than silently dropping them"). Each
 * booking on it gets a task; holds in progress are released. Nobody is
 * cancelled or refunded here — that stays a person's decision, per booking.
 *
 * Connected, the API marks it cancelled and leaves the bookings on it as they
 * are; staff rebook or refund each.
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function cancelSlot(id, { reason }) {
  const s = getState()
  const slot = findSlot(id)
  if (!slot) return fail('This departure no longer exists.')
  if (slot.status === 'cancelled') return fail('This departure is already cancelled.')
  if (slot.starts_at <= s.workspace.now) return fail('This departure has already left.')
  if (CONNECTED) return setApiStatus(slot, 'cancelled')
  if (!reason.trim()) return fail('Say why — the reason goes on every booking it affects.')

  const affected = s.bookings.filter((b) => isLive(b) && isOnSlot(slot, b)).map((b) => b.id)
  const holds = activeHolds(s, id).map((h) => h.id)
  const name = `${slotView(s, slot).title} ${when(slot)}`
  commit((st) => ({
    ...st,
    bookings: affected.length
      ? flagBookings(st, affected, `The ${name} departure was cancelled: ${reason.trim()}`, { type: 'slot', id }, 'Re-accommodation task raised · departure cancelled')
      : st.bookings,
    holds: st.holds.map((h) => (holds.includes(h.id) ? { ...h, status: 'released', releasedBy: actorName(st), reason: 'Departure cancelled' } : h)),
    slots: st.slots.map((sl) =>
      sl.id === id
        ? {
            ...sl,
            status: 'cancelled',
            cancelledReason: reason.trim(),
            updatedAt: clockNow(),
            audit: [
              ...sl.audit,
              entry(
                st,
                `Cancelled${affected.length ? ` · ${affected.length} booking${affected.length === 1 ? '' : 's'} flagged for re-accommodation` : ''}${holds.length ? ` · ${holds.length} hold${holds.length === 1 ? '' : 's'} released` : ''}`,
                reason.trim(),
              ),
            ],
          }
        : sl,
    ),
  }))
  return { ok: true }
}

/**
 * Delete a departure made by mistake — a wrong date typed in, a schedule
 * built for the wrong offering. Refused the moment a booking or a hold has
 * touched it, cancelled ones included: what was sold on it keeps its record,
 * so it's closed instead. A departure a schedule made may be built again on
 * the schedule's next run.
 *
 * Connected, the API keeps the same rule and answers with its counts
 * (`SLOT_HAS_COMMITMENTS`).
 *
 * @param {string} id
 * @returns {Promise<SaveResult & { conflict?: boolean }>}
 */
export async function deleteSlot(id) {
  const s = getState()
  const slot = findSlot(id)
  if (!slot) return fail('This departure no longer exists.')
  if (CONNECTED) {
    const gone = await deleteRow(`/v2/admin/availabilities/${id}`)
    if (!gone.ok) return gone
    commit((st) => ({ ...st, slots: st.slots.filter((sl) => sl.id !== id) }))
    return { ok: true }
  }
  const bookings = s.bookings.filter((b) => isOnSlot(slot, b)).length
  const holds = s.holds.filter((h) => h.slotId === id).length
  if (bookings || holds) {
    const counts = [bookings && `${bookings} booking${bookings === 1 ? '' : 's'}`, holds && `${holds} hold${holds === 1 ? '' : 's'}`].filter(Boolean).join(', ')
    return { ok: false, conflict: true, error: `This departure is still in use: ${counts}. Close it instead; what is booked on it keeps its record.` }
  }
  commit((st) => ({ ...st, slots: st.slots.filter((sl) => sl.id !== id) }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Schedule templates (PRD Screen 13)
--------------------------------------------------------------------------- */

/** A slug that isn't taken yet. @param {State} s @param {string} offeringId */
function templateId(s, offeringId) {
  const base = `tpl-${offeringId}`
  let id = base
  for (let n = 2; s.scheduleTemplates.some((t) => t.id === id); n++) id = `${base}-${n}`
  return id
}

/**
 * What changed between two versions of a template, for its audit line.
 *
 * @param {Template} before
 * @param {TemplateDraft} after
 */
function templateChanges(before, after) {
  return [
    before.name !== after.name.trim() && `renamed ${after.name.trim()}`,
    before.days.slice().sort().join() !== after.days.slice().sort().join() && `days ${daysLabel(before.days)} → ${daysLabel(after.days)}`,
    startLabel(before) !== startLabel(after) && `start ${startLabel(before)} → ${startLabel(after)}`,
    (before.variantId ?? null) !== (after.variantId ?? null) && 'variant',
    (before.capacity ?? null) !== after.capacity && `capacity ${before.capacity ?? 'from the offering'} → ${after.capacity ?? 'from the offering'}`,
    before.validFrom !== after.validFrom && `starts ${formatCalendarDate(after.validFrom, 'medium')}`,
    (before.validTo ?? null) !== (after.validTo || null) && (after.validTo ? `ends ${formatCalendarDate(after.validTo, 'medium')}` : 'no end date'),
    before.horizonDays !== after.horizonDays && `builds ${after.horizonDays} days ahead`,
  ].filter(Boolean)
}

/**
 * Write a template's plan: the template itself, the departures it creates,
 * changes and closes, and the run in the generation log. The plan is worked
 * out again here against the latest state, so a booking taken since the
 * preview was drawn is still protected.
 *
 * @param {State} s
 * @param {string} id
 * @param {TemplateDraft} draft
 * @param {'created'|'manual'|'resumed'} trigger
 * @param {(st: State) => Template} nextTemplate
 */
function applyPlan(s, id, draft, trigger, nextTemplate) {
  const plan = previewGeneration(s, draft, s.scheduleTemplates.some((t) => t.id === id) ? id : null)
  const offering = plan.offering
  if (!offering) return fail('Choose the offering this schedule sells.')
  const at = clockNow()
  const actor = actorName(s)

  /** @type {Slot[]} */
  const created = plan.create.map((row) => ({
    id: slotKey(id, row.date),
    offeringId: offering.id,
    yachtId: offering.yachtId,
    experienceId: offering.experienceId,
    variantId: draft.variantId,
    starts_at: /** @type {string} */ (row.starts_at),
    ends_at: /** @type {string} */ (row.ends_at),
    timezone: offering.yacht.timezone,
    capacity: draft.capacity,
    priceOverride: null,
    status: 'open',
    source: 'template',
    templateId: id,
    label: null,
    note: '',
    closedReason: null,
    cancelledReason: null,
    createdAt: at,
    createdBy: actor,
    updatedAt: at,
    audit: [],
  }))
  const updates = new Map(plan.update.map((row) => [row.slot?.id, row]))
  const closes = new Map(plan.close.map((row) => [row.slot?.id, row]))

  commit((st) => ({
    ...st,
    scheduleTemplates: st.scheduleTemplates.some((t) => t.id === id)
      ? st.scheduleTemplates.map((t) => (t.id === id ? { ...nextTemplate(st), updatedAt: at } : t))
      : [...st.scheduleTemplates, { ...nextTemplate(st), updatedAt: at }],
    slots: [
      ...st.slots.map((sl) => {
        const u = updates.get(sl.id)
        if (u) {
          return {
            ...sl,
            starts_at: /** @type {string} */ (u.starts_at),
            ends_at: /** @type {string} */ (u.ends_at),
            variantId: draft.variantId,
            capacity: u.capacity ?? null,
            updatedAt: at,
            audit: [...sl.audit, entry(st, `Changed by the ${draft.name.trim()} schedule · ${(u.changes ?? []).join(', ')}`)],
          }
        }
        const c = closes.get(sl.id)
        if (c) {
          return {
            ...sl,
            status: 'closed',
            closedReason: `No longer in the ${draft.name.trim()} schedule.`,
            updatedAt: at,
            audit: [...sl.audit, entry(st, 'Closed by its schedule · Open → Closed', c.reason)],
          }
        }
        return sl
      }),
      ...created,
    ],
    generationRuns: [
      {
        id: newId('run'),
        templateId: id,
        at,
        actor,
        trigger,
        created: plan.create.length,
        updated: plan.update.length,
        closed: plan.close.length,
        kept: plan.keep.length,
        skipped: plan.skip.length + (plan.suppressed?.count ?? 0),
        notes: [
          ...(plan.suppressed ? [`${plan.suppressed.reason} ${plan.suppressed.count} new departure${plan.suppressed.count === 1 ? '' : 's'} not generated.`] : []),
          ...plan.skip.slice(0, 5).map((r) => `${formatCalendarDate(r.date, 'medium')}: ${r.reason}`),
        ],
        through: plan.to,
      },
      ...st.generationRuns,
    ],
  }))
  return { ok: /** @type {const} */ (true), id, plan, updatedAt: at }
}

/**
 * Create a template, or save changes to one, and apply its plan (PRD §13.4 —
 * "staff confirms; generation runs; the log records what happened"). An edit
 * is refused if someone else saved the schedule after the editor opened it
 * (PRD §23.3).
 *
 * A new schedule that leaves more than once a day (`moreTimes`) is one
 * schedule per start, made together — all or none — named after its time,
 * as the booking service names them. One saved paused builds nothing, and
 * logs no run, until it's resumed.
 *
 * Connected, a new schedule is made on the API and asked to build its
 * departures straight away. A saved one is edited there: what it builds
 * from then on changes, and the departures it already built stay as they
 * are — the screen says so before saving.
 *
 * @param {string | null} id The template being edited, or null for a new one.
 * @param {TemplateDraft} draft
 * @param {string | null} [openedAt] The template's `updatedAt` when the editor opened.
 * @returns {Promise<SaveResult & { plan?: ReturnType<typeof previewGeneration>, updatedAt?: string, edited?: boolean, schedules?: number, added?: number, built?: { created: number, skipped: number, conflicted: number, blocked: number } }>}
 */
export async function saveTemplate(id, draft, openedAt = null) {
  const s = getState()
  const before = id ? s.scheduleTemplates.find((t) => t.id === id) : null
  if (id && !before) return fail('This schedule no longer exists.')
  if (before && openedAt && before.updatedAt !== openedAt) {
    return fail('Someone else changed this schedule while you had it open. Load the latest before applying.')
  }
  if (before && draft.moreTimes?.length) return fail('A saved schedule leaves once a day. Start a new schedule for another departure time.')
  if (CONNECTED) return before ? editApiTemplate(s, before, draft) : createApiTemplate(s, draft)
  const problem = templateProblem(s, draft)
  if (problem) return fail(problem)
  const { moreTimes = [], ...one } = draft
  const clean = { ...one, name: draft.name.trim(), validTo: draft.validTo || null }
  if (!before && moreTimes.length) return createSampleTemplates(clean, moreTimes)
  if (!before && clean.status === 'paused') return { ok: true, id: keepPaused(s, clean) }
  const newTemplateId = before ? before.id : templateId(s, draft.offeringId)

  return applyPlan(s, newTemplateId, clean, before ? 'manual' : 'created', (st) =>
    before
      ? {
          ...before,
          ...clean,
          audit: [...before.audit, entry(st, `Changed · ${templateChanges(before, clean).join(', ') || 'run again'}`)],
        }
      : {
          id: newTemplateId,
          ...clean,
          createdAt: clockNow(),
          createdBy: actorName(st),
          audit: [entry(st, `Created · ${recurrenceLabel(clean)}`)],
        },
  )
}

/**
 * A new schedule saved paused: the template only — no plan is applied and no
 * run is logged, so it can still be deleted if it was a mistake.
 *
 * @param {State} s
 * @param {Omit<TemplateDraft, 'moreTimes'>} d
 */
function keepPaused(s, d) {
  const id = templateId(s, d.offeringId)
  const at = clockNow()
  commit((st) => ({
    ...st,
    scheduleTemplates: [...st.scheduleTemplates, { id, ...d, createdAt: at, createdBy: actorName(st), updatedAt: at, audit: [entry(st, `Created paused · ${recurrenceLabel(d)}`)] }],
  }))
  return id
}

/**
 * Several starts a day on the sample workspace: one schedule per time, each
 * named after it, each applied in turn so the next sees the departures the
 * one before made. The times were checked together first (spacing included),
 * so either all are made or none.
 *
 * @param {Omit<TemplateDraft, 'moreTimes'>} clean
 * @param {string[]} moreTimes
 */
function createSampleTemplates(clean, moreTimes) {
  const times = [/** @type {string} */ (clean.time), ...moreTimes].sort()
  let first = ''
  let added = 0
  for (const time of times) {
    const st = getState()
    const d = { ...clean, time, name: `${clean.name} ${time}` }
    if (d.status === 'paused') {
      const made = keepPaused(st, d)
      first ||= made
      continue
    }
    const id = templateId(st, d.offeringId)
    const r = applyPlan(st, id, d, 'created', (x) => ({ id, ...d, createdAt: clockNow(), createdBy: actorName(x), audit: [entry(x, `Created · ${recurrenceLabel(d)}`)] }))
    if (!r.ok) return r
    added += r.plan.create.length
    first ||= id
  }
  return { ok: /** @type {const} */ (true), id: first, schedules: times.length, added }
}

/**
 * Delete a schedule that never ran — saved paused, or made by mistake before
 * its first build. Refused once it has built a departure or logged a run, so
 * the generation log keeps its answers; pause or archive it instead. Its
 * departures, if it had any, would stay anyway.
 *
 * Connected, the API counts its preview runs too (`SCHEDULE_CONFLICT`).
 *
 * @param {string} id
 * @returns {Promise<SaveResult & { conflict?: boolean }>}
 */
export async function deleteTemplate(id) {
  const s = getState()
  const t = s.scheduleTemplates.find((x) => x.id === id)
  if (!t) return fail('This schedule no longer exists.')
  const drop = () =>
    commit((st) => ({ ...st, scheduleTemplates: st.scheduleTemplates.filter((x) => x.id !== id), generationRuns: st.generationRuns.filter((r) => r.templateId !== id) }))
  if (CONNECTED) {
    const gone = await deleteRow(`/v2/admin/schedule-templates/${id}`)
    if (!gone.ok) return gone
    drop()
    return { ok: true }
  }
  const departures = s.slots.filter((sl) => sl.templateId === id).length
  const runs = s.generationRuns.filter((r) => r.templateId === id).length
  if (departures || runs) {
    const counts = [departures && `${departures} departure${departures === 1 ? '' : 's'}`, runs && `${runs} generation run${runs === 1 ? '' : 's'}`].filter(Boolean).join(', ')
    return { ok: false, conflict: true, error: `This schedule is still in use: ${counts}. Pause or archive it instead; neither removes a departure.` }
  }
  drop()
  return { ok: true }
}

/**
 * Pause a template — the nightly run stops adding departures; every one
 * already made stays as it is — or resume it, which builds out to the horizon
 * straight away.
 *
 * Connected, archiving takes it out of use for good; resuming asks the API to
 * build its departures now. No reason is kept there.
 *
 * @param {string} id
 * @param {{ status: 'active' | 'paused' | 'archived', reason: string }} input
 */
export async function setTemplateStatus(id, { status, reason }) {
  const s = getState()
  const t = s.scheduleTemplates.find((x) => x.id === id)
  if (!t) return fail('This schedule no longer exists.')
  if (t.status === status) return { ok: /** @type {const} */ (true) }
  if (CONNECTED) {
    const saved = await patch(`/v2/admin/schedule-templates/${id}`, { status })
    if (!saved.ok) return saved
    commit((st) => ({ ...st, scheduleTemplates: st.scheduleTemplates.map((x) => (x.id === id ? templateFromApi(saved.data) : x)) }))
    if (status !== 'active') return { ok: /** @type {const} */ (true) }
    const built = await buildSchedule(id)
    return built.ok ? built : { ok: /** @type {const} */ (true), warning: `it’s active, but its departures weren’t built just now: ${built.error} The nightly run will try again.` }
  }
  if (status === 'archived') return fail('Pause a schedule to stop it.')
  if (status === 'paused') {
    if (!reason.trim()) return fail('Say why it’s paused.')
    const at = clockNow()
    commit((st) => ({
      ...st,
      scheduleTemplates: st.scheduleTemplates.map((x) =>
        x.id === id
          ? { ...x, status, updatedAt: at, audit: [...x.audit, entry(st, `Paused · ${TEMPLATE_STATUS.active} → ${TEMPLATE_STATUS.paused}`, reason.trim())] }
          : x,
      ),
    }))
    return { ok: /** @type {const} */ (true), updatedAt: at }
  }
  const draft = { ...t, status }
  const problem = templateProblem(s, draft)
  if (problem) return fail(problem)
  return applyPlan(s, id, draft, 'resumed', (st) => ({
    ...t,
    status,
    audit: [...t.audit, entry(st, `Resumed · ${TEMPLATE_STATUS.paused} → ${TEMPLATE_STATUS.active}`)],
  }))
}

/**
 * A new schedule on the API, then its first build. The API starts a sunset
 * departure the trip's length plus a buffer before sunset, so it's back by
 * sunset; the console's "this long before sunset" is turned into that.
 *
 * @param {State} s
 * @param {TemplateDraft} draft
 * @returns {Promise<SaveResult & { built?: { created: number, skipped: number, conflicted: number, blocked: number } }>}
 */
async function createApiTemplate(s, draft) {
  const problem = templateProblem(s, draft, { serviceRule: true })
  if (problem) return fail(problem)
  const offering = lookup(s).resolvedOfferings.get(draft.offeringId)
  if (!offering) return fail('Choose the offering this schedule sells.')
  const minutes = tripMinutes(offering.experience, draft.variantId)
  const sunset = draft.anchor === 'sunset'
  const buffer = sunset ? sunsetBuffer(minutes, draft.offsetMinutes) : 0
  if (typeof buffer === 'string') return fail(buffer)
  // Several starts a day go as one request: the API makes one schedule per time, all or none, and checks their spacing.
  const times = !sunset && draft.moreTimes?.length ? [draft.time, ...draft.moreTimes] : null

  const created = await post('/v2/admin/schedule-templates', {
    offering_id: offering.id,
    name: draft.name.trim(),
    frequency: 'weekly',
    interval: 1,
    byweekday: [...new Set(draft.days.map(dayOut))].sort((a, b) => a - b),
    anchor_mode: sunset ? 'sunset' : 'fixed_local_time',
    ...(sunset ? { anchor_buffer_minutes: buffer } : times ? { local_start_times: times } : { local_start_time: draft.time }),
    duration_minutes: minutes,
    ...(draft.variantId ? { variant_id: draft.variantId } : {}),
    capacity_total: draft.capacity ?? offering.capacity.value,
    horizon_days: draft.horizonDays,
    starts_on: draft.validFrom,
    ...(draft.validTo ? { ends_on: draft.validTo } : {}),
    status: draft.status === 'paused' ? 'paused' : 'active',
  })
  if (!created.ok) return created
  // One time answers with the schedule; several with `{ count, templates }`.
  const records = (Array.isArray(created.data?.templates) ? created.data.templates : [created.data]).map(templateFromApi)
  commit((st) => ({ ...st, scheduleTemplates: [...st.scheduleTemplates, ...records] }))
  const id = records[0].id
  const many = records.length > 1 ? { schedules: records.length } : {}
  if (records[0].status !== 'active') return { ok: true, id, ...many }
  const total = { created: 0, skipped: 0, conflicted: 0, blocked: 0 }
  /** @type {string[]} */
  const failed = []
  for (const r of records) {
    const built = await buildSchedule(r.id)
    if (!built.ok) {
      failed.push(built.error)
      continue
    }
    for (const k of /** @type {const} */ (['created', 'skipped', 'conflicted', 'blocked'])) total[k] += built.built?.[k] ?? 0
  }
  if (failed.length === records.length) return { ok: true, id, ...many, warning: `it’s saved, but its departures weren’t built just now: ${failed[0]} The nightly run will try again.` }
  return { ok: true, id, ...many, built: total, ...(failed.length ? { warning: `${failed.length} of them didn’t build just now: ${failed[0]} The nightly run will try again.` } : {}) }
}

/**
 * The API starts a sunset departure the trip's length plus a buffer before
 * sunset, so it's back by sunset; the console's "this long before sunset"
 * is that buffer plus the trip. A sentence if it can't be one.
 *
 * @param {number} minutes The trip's length.
 * @param {number | null} offsetMinutes
 * @returns {number | string}
 */
function sunsetBuffer(minutes, offsetMinutes) {
  const buffer = (offsetMinutes ?? 0) - minutes
  if (buffer < 0) return `The trip runs ${formatDuration(minutes)}, so it leaves at least that long before sunset — the booking service has it back by sunset.`
  if (buffer > 240) return `Leave no more than ${formatDuration(minutes + 240)} before sunset — the trip plus four hours.`
  return buffer
}

/**
 * Save changes to a schedule on the API. Its days, start, seats, dates and
 * how far ahead it builds can change; its offering, variant and whether it
 * leaves at a set time or before sunset can't — a new schedule is started
 * from it for those. A last date once set can be moved but not cleared.
 * Departures it already built stay as they are; the next build uses the new
 * rule.
 *
 * @param {State} s
 * @param {Template} before
 * @param {TemplateDraft} draft
 * @returns {Promise<SaveResult & { edited?: boolean, updatedAt?: string }>}
 */
async function editApiTemplate(s, before, draft) {
  const problem = templateProblem(s, draft, { serviceRule: true })
  if (problem) return fail(problem)
  const offering = lookup(s).resolvedOfferings.get(before.offeringId)
  if (!offering) return fail('This schedule’s offering isn’t in the console any more.')
  if (draft.anchor !== before.anchor) return fail('A schedule keeps how its start is set — at a set time or before sunset. Start a new one from it to switch.')
  if ((draft.variantId ?? null) !== (before.variantId ?? null)) return fail('A schedule keeps the variant it was made with. Start a new one from it for another.')
  if (before.validTo && !draft.validTo) return fail('The last date can’t be cleared once it’s set — move it instead.')
  /** @type {Record<string, unknown>} */
  const body = {}
  if (draft.name.trim() !== before.name) body.name = draft.name.trim()
  if ([...draft.days].sort().join() !== [...before.days].sort().join()) body.byweekday = [...new Set(draft.days.map(dayOut))].sort((a, b) => a - b)
  if (draft.anchor === 'fixed' && draft.time !== before.time) body.local_start_time = draft.time
  if (draft.anchor === 'sunset' && draft.offsetMinutes !== before.offsetMinutes) {
    const buffer = sunsetBuffer(tripMinutes(offering.experience, before.variantId), draft.offsetMinutes)
    if (typeof buffer === 'string') return fail(buffer)
    body.anchor_buffer_minutes = buffer
  }
  const seats = draft.capacity ?? offering.capacity.value
  if (seats !== (before.capacity ?? offering.capacity.value)) body.capacity_total = seats
  if (draft.horizonDays !== before.horizonDays) body.horizon_days = draft.horizonDays
  if (draft.validFrom !== before.validFrom) body.starts_on = draft.validFrom
  if ((draft.validTo || null) !== (before.validTo ?? null)) body.ends_on = draft.validTo
  if (!Object.keys(body).length) return { ok: true, id: before.id, updatedAt: before.updatedAt }
  const saved = await patch(`/v2/admin/schedule-templates/${before.id}`, body)
  if (!saved.ok) return saved
  const record = templateFromApi(saved.data)
  commit((st) => ({ ...st, scheduleTemplates: st.scheduleTemplates.map((x) => (x.id === record.id ? record : x)) }))
  return { ok: true, id: record.id, edited: true, updatedAt: record.updatedAt }
}
