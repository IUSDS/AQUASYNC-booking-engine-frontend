import { clockNow, commit, getState, newId, updateBooking } from './store'
import { actorName, entry, fail } from './audit'
import { crewCandidates, crewCommitments, crewEligibility, crewSlots, isLive, lookup, tripFor } from '../domain/bookings'
import { API_KIND_CODES, CERTIFICATE_KINDS, EMPLOYMENT, NEVER, UNAVAILABILITY_KINDS, kindExpires, kindOf } from '../domain/crew'
import { CREW_ROLES } from '../domain/yachts'
import { addDays, addMinutes, apiInstant, formatCalendarDate, localDate, zonedInstant } from '../domain/time'
import { del, get, patch, post, put, request } from './http'
import { deleteRow } from './deleting'
import { fileProblem, form } from './gallery'
import { CONNECTED } from './source'
import { slug, uniqueId } from '../lib/ids'
import { listJoin } from '../lib/text'

/**
 * Crew actions (PRD §11.3 Screens 24–25, §13.6). Resources are in
 * api/resources.js.
 *
 * Shaped like the endpoints that will replace them: validate, apply, answer
 * `{ ok }` or `{ ok: false, error }` with a sentence fit to show. Nothing
 * here unassigns anyone or cancels anything as a side effect: recording time
 * off over a trip, or a certificate lapsing, leaves the assignment in place
 * and the board shows the conflict for a person to resolve.
 *
 * An assignment moves proposed → offered → accepted or declined, then
 * completed or released (PRD §7.3). "Proposed" is a draft on the board,
 * never seen by the crew member until the offer is sent.
 *
 * Connected (api/source.js), the roster is the Booking Engine's crew: people,
 * their certificates, the yachts they're checked out on and their time away.
 * It keeps no history and no reasons; a certificate's kind is its name there,
 * a yacht rank is lowest-first like the console's, and time away is a window
 * of whole local days sent in UTC. Assignments stay with bookings.
 *
 * A certificate can carry its file — a scan of the licence, a CV — PDF, JPEG
 * or PNG. Connected, the roster doesn't say which have one, so the crew
 * member's page asks (`loadCrewCertificateFiles`); the file itself needs the
 * tenant header, so it's fetched and shown from an object URL. Someone who
 * was never put on a trip can be deleted; anyone else is taken off the
 * roster instead.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['crew'][number]} CrewMember
 * @typedef {State['bookings'][number]} Booking
 * @typedef {Booking['assignments'][number]} Assignment
 * @typedef {import('./audit').Result} Result
 * @typedef {Result & { id?: string, updatedAt?: string, warning?: string }} SaveResult
 */

const STALE = 'Someone else changed this after you opened it. Load the latest before saving.'
const isDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
/** @param {string} t */
const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1)

/**
 * @param {string} id
 * @param {(c: CrewMember, s: State) => CrewMember} update
 */
function updateCrew(id, update) {
  commit((s) => ({ ...s, crew: s.crew.map((c) => (c.id === id ? update(c, s) : c)) }))
}

/** Upcoming trips a person is on or proposed for, soonest first. @param {State} s @param {string} crewId */
function upcomingFor(s, crewId) {
  return crewCommitments(s, crewId)
    .filter(({ booking }) => booking.ends_at > s.workspace.now)
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
}

/** "AQ-1059 (Sat, Oct 10) and AQ-1051 (today)". @param {State} s @param {{ booking: Booking }[]} list */
const tripsList = (s, list) =>
  listJoin(list.slice(0, 3).map(({ booking: b }) => `${b.id} (${formatCalendarDate(localDate(b.starts_at, b.timezone), 'weekday')})`)) + (list.length > 3 ? ` and ${list.length - 3} more` : '')

/* ---------------------------------------------------------------------------
   The API's shapes (connected)
--------------------------------------------------------------------------- */

const CREW = '/v2/admin/crew'

/** "captain" ↔ "Captain". @param {string} role */
const roleIn = (role) => role.charAt(0).toUpperCase() + role.slice(1)
/** @param {string} role */
const roleOut = (role) => role.toLowerCase()

/** Words that name the console's certificate kinds, however they're written on the API. */
const KIND_WORDS = /** @type {const} */ ([
  ['uscg_oupv', /oupv|six[- ]?pack/i],
  ['uscg_master', /master/i],
  ['stcw', /stcw/i],
  ['first_aid', /first[- ]?aid|cpr/i],
  ['food_handler', /food/i],
])

/**
 * A certificate's kind on the API is a code from its list (`mmc`, `cv`, …) or
 * any text. One the console knows reads back as its own, anything else as
 * written.
 *
 * @param {string} text
 */
const kindIn = (text) =>
  Object.entries(API_KIND_CODES).find(([, code]) => code === text)?.[0] ??
  Object.entries(CERTIFICATE_KINDS).find(([key, k]) => key === text || k.label.toLowerCase() === String(text).toLowerCase())?.[0] ??
  KIND_WORDS.find(([, words]) => words.test(String(text)))?.[0] ??
  text
/** The API's code where it has one, so its defaults (a CV never grounds anyone) apply; else the console's name for it. @param {string} kind */
const kindOut = (kind) => API_KIND_CODES[kind] ?? (CERTIFICATE_KINDS[kind] ? kindOf(kind).label : kind)

/** What a certificate's file can be, as the API takes it. */
const CERT_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const CERT_FILE_MAX_MB = 25

/** @param {any} block */
const fileFromApi = (block) => (block?.has_file ? { name: block.filename ?? 'Document', type: block.content_type ?? '', size: block.byte_size ?? 0 } : null)

/** What kind of time away an API reason reads as. @param {string | null} reason */
function awayKind(reason) {
  const text = String(reason ?? '').trim().toLowerCase()
  const known = Object.entries(UNAVAILABILITY_KINDS).find(([key, label]) => key === text || label.toLowerCase() === text)
  if (known) return { kind: known[0], other: '' }
  if (/sick|ill/.test(text)) return { kind: 'sickness', other: '' }
  if (/train|course/.test(text)) return { kind: 'training', other: reason ?? '' }
  return { kind: 'time_off', other: reason ?? '' }
}

/** @param {string | null | undefined} ts */
const utc = (ts) => (ts ? new Date(/** @type {string} */ (apiInstant(ts))).toISOString() : '')

/** The API ranks 0 up, lowest first; the console 1 (the regular) to 5. @param {unknown} p */
const rankIn = (p) => Math.min(5, Math.max(1, Number(p) || 1))

/** @param {any} c */
const certificateFromApi = (c) => ({
  id: c.id,
  kind: kindIn(c.kind),
  number: c.reference ?? '',
  issuer: c.issuing_body ?? '',
  issuedOn: c.issued_at ?? '',
  expiresOn: c.expires_at ?? NEVER,
})

/** A crew member as the store keeps them, from the API's full record. @param {any} m @returns {CrewMember} */
const personFromApi = (m) =>
  /** @type {CrewMember} */ ({
    id: m.id,
    name: m.full_name,
    email: m.email ?? '',
    phone: m.phone ?? '',
    roles: (m.roles_held ?? []).map(roleIn),
    employment: m.employment_type ?? 'staff',
    maxDailyHours: m.max_daily_minutes ? Math.round(m.max_daily_minutes / 60) : 12,
    notes: m.notes ?? '',
    status: m.status === 'inactive' ? 'inactive' : 'active',
    joined: String(m.created_at ?? '').slice(0, 10),
    photo: null,
    certificates: (m.certifications ?? []).map(certificateFromApi),
    qualifications: (m.qualifications ?? []).map((/** @type {any} */ q) => ({ yachtId: q.yacht_id, priority: rankIn(q.priority), notes: q.notes ?? null })),
    updatedAt: clockNow(),
    audit: [],
  })

/** Whole local days on the console; the API's window runs from the first midnight to the one after the last day. @param {any} u @param {string} crewId @param {string} tz */
function awayFromApi(u, crewId, tz) {
  const { kind, other } = awayKind(u.reason)
  return {
    id: u.id,
    crewId,
    from: localDate(utc(u.starts_at), tz),
    to: localDate(addMinutes(utc(u.ends_at), -1), tz),
    kind,
    note: [other, u.notes ?? ''].filter(Boolean).join(' — '),
    createdBy: '',
    createdAt: utc(u.created_at),
  }
}

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, crew: { status, error } } }))
}

/**
 * Read the roster, connected — each person in full: certificates, the yachts
 * they're checked out on, and their time away.
 */
export async function loadCrew() {
  if (!CONNECTED || getState().sync.crew?.status === 'loading') return
  setSync('loading')
  const list = await get(CREW)
  if (!list.ok) return setSync('error', list.error)
  const rows = list.data?.crew
  if (!Array.isArray(rows)) return setSync('error', 'The booking service sent its crew in a shape this console doesn’t read.')
  const full = await Promise.all(rows.map((/** @type {any} */ r) => get(`${CREW}/${r.id}`)))
  const failed = full.find((r) => !r.ok)
  if (failed && !failed.ok) return setSync('error', failed.error)
  commit((s) => ({
    ...s,
    crew: full.map((r) => personFromApi(/** @type {any} */ (r).data)),
    crewUnavailability: full.flatMap((r) => (/** @type {any} */ (r).data.unavailability ?? []).map((/** @type {any} */ u) => awayFromApi(u, /** @type {any} */ (r).data.id, s.workspace.timezone))),
    sync: { ...s.sync, crew: { status: 'ready', error: null } },
  }))
  loadCertificateKinds()
}

/**
 * The papers the booking service lists for a captain — the certificate
 * picker offers any it has that the console doesn't know yet. Without it the
 * console's own list stands, so a failure here is only logged.
 */
async function loadCertificateKinds() {
  const r = await get('/v2/admin/crew-certification-kinds')
  const kinds = r.ok && Array.isArray(r.data?.kinds) ? r.data.kinds : null
  if (!kinds) return
  commit((s) => ({
    ...s,
    crewCertificateKinds: kinds.map((/** @type {any} */ k) => ({ kind: String(k.kind), label: String(k.label ?? k.kind), expires: k.expires !== false, mandatory: Boolean(k.mandatory) })),
  }))
}

/** Read one person back after a change and keep them, with their time away. @param {string} id */
async function reloadPerson(id) {
  const read = await get(`${CREW}/${id}`)
  if (!read.ok) return read
  const fresh = personFromApi(read.data)
  // The roster doesn't say which certificates have a file; keep what was already known.
  const known = new Map((getState().crew.find((c) => c.id === id)?.certificates ?? []).map((c) => [c.id, /** @type {any} */ (c).file]))
  const person = { ...fresh, certificates: fresh.certificates.map((c) => (known.get(c.id) === undefined ? c : { ...c, file: known.get(c.id) })) }
  commit((s) => ({
    ...s,
    crew: s.crew.some((c) => c.id === id) ? s.crew.map((c) => (c.id === id ? person : c)) : [...s.crew, person],
    crewUnavailability: [
      ...s.crewUnavailability.filter((u) => u.crewId !== id),
      ...(read.data.unavailability ?? []).map((/** @type {any} */ u) => awayFromApi(u, id, s.workspace.timezone)),
    ],
  }))
  return { ok: /** @type {const} */ (true), person }
}

/* ---------------------------------------------------------------------------
   People (Screen 24)
--------------------------------------------------------------------------- */

/**
 * Add or edit a crew member's details.
 *
 * @param {string | null} id
 * @param {{ name: string, email: string, phone: string, roles: string[], employment: string, maxDailyHours: number, notes: string }} input
 * @param {string | null} [openedAt]
 * @returns {Promise<SaveResult>}
 */
export async function saveCrewMember(id, input, openedAt = null) {
  const s = getState()
  const current = id ? s.crew.find((c) => c.id === id) : null
  if (id && !current) return fail('This crew member no longer exists.')
  if (current && openedAt && current.updatedAt !== openedAt) return fail(STALE)
  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  if (!name) return fail('Enter their name.')
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Enter an email the crew app can sign in with.')
  if (s.crew.some((c) => c.id !== id && c.email.toLowerCase() === email)) return fail(`${email} already belongs to someone on the roster.`)
  if (!input.roles.length) return fail('Choose at least one role they work.')
  if (input.roles.some((r) => !CREW_ROLES.includes(r))) return fail('Choose roles from the list.')
  if (!EMPLOYMENT[/** @type {keyof typeof EMPLOYMENT} */ (input.employment)]) return fail('Choose how they’re employed.')
  if (!Number.isInteger(input.maxDailyHours) || input.maxDailyHours < 4 || input.maxDailyHours > 16) return fail('The daily limit is between 4 and 16 hours.')
  if (current) {
    const dropped = current.roles.filter((r) => !input.roles.includes(r))
    const stranded = upcomingFor(s, current.id).filter(({ assignment }) => dropped.includes(assignment.role))
    if (stranded.length) return fail(`${current.name} is down as ${stranded[0].assignment.role.toLowerCase()} on ${tripsList(s, stranded)}. Replace them there before removing the role.`)
  }
  const at = clockNow()
  const record = { name, email, phone: input.phone.trim(), roles: CREW_ROLES.filter((r) => input.roles.includes(r)), employment: input.employment, maxDailyHours: input.maxDailyHours, notes: input.notes.trim() }

  if (CONNECTED) {
    const body = {
      full_name: record.name,
      email: record.email,
      phone: record.phone,
      roles_held: record.roles.map(roleOut),
      employment_type: record.employment,
      max_daily_minutes: record.maxDailyHours * 60,
      notes: record.notes,
    }
    /** @type {Record<string, unknown>} */
    const was = current
      ? { full_name: current.name, email: current.email, phone: current.phone, roles_held: current.roles.map(roleOut), employment_type: current.employment, max_daily_minutes: current.maxDailyHours * 60, notes: current.notes }
      : {}
    const changes = current ? Object.fromEntries(Object.entries(body).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k]))) : body
    if (current && !Object.keys(changes).length) return { ok: true, id: current.id, updatedAt: current.updatedAt }
    const saved = current ? await patch(`${CREW}/${current.id}`, changes) : await post(CREW, { ...body, status: 'active' })
    if (!saved.ok) return saved
    const read = await reloadPerson(saved.data.id)
    return { ok: true, id: saved.data.id, updatedAt: read.ok ? read.person.updatedAt : undefined }
  }

  if (!current) {
    const newId_ = uniqueId(slug(name), s.crew.map((c) => c.id))
    commit((st) => ({
      ...st,
      crew: [...st.crew, { id: newId_, ...record, status: 'active', joined: st.workspace.today, certificates: [], qualifications: [], updatedAt: at, audit: [entry(st, 'Added to the crew roster')] }],
    }))
    return { ok: true, id: newId_ }
  }
  updateCrew(current.id, (c, st) => ({ ...c, ...record, updatedAt: at, audit: [...c.audit, entry(st, 'Details updated')] }))
  return { ok: true, id: current.id, updatedAt: at }
}

/**
 * Take someone off the roster, or bring them back. Refused while they still
 * hold trips — replace them there first, so no trip loses its crew quietly.
 *
 * Connected, the API keeps no reason, and leaves their yachts as they are.
 *
 * @param {string} id
 * @param {{ status: 'active'|'inactive', reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function setCrewStatus(id, { status, reason }) {
  const s = getState()
  const person = s.crew.find((c) => c.id === id)
  if (!person) return fail('This crew member no longer exists.')
  if (person.status === status) return { ok: true }
  if (CONNECTED) {
    const saved = await patch(`${CREW}/${id}`, { status })
    if (!saved.ok) return saved
    await reloadPerson(id)
    return { ok: true, warning: saved.data?.warning ? 'they stay checked out on their yachts, so they still show there — remove those if they’re gone for good.' : undefined }
  }
  if (status === 'inactive') {
    if (!reason.trim()) return fail('Say why they’re leaving the roster.')
    const upcoming = upcomingFor(s, id)
    if (upcoming.length) return fail(`${person.name} is still on ${tripsList(s, upcoming)}. Replace them there first.`)
  }
  updateCrew(id, (c, st) => ({ ...c, status, updatedAt: clockNow(), audit: [...c.audit, entry(st, status === 'inactive' ? 'Taken off the roster' : 'Back on the roster', reason.trim() || undefined)] }))
  return { ok: true }
}

/**
 * Delete someone entered by mistake — twice, or never meant to be on the
 * roster. Refused once they've been put on any trip, released and declined
 * offers included: that's history the trips and crew pay read. Take them off
 * the roster instead. Their certificates, yachts and time away go with them.
 *
 * Connected, the API keeps the same rule (`CREW_CONFLICT`).
 *
 * @param {string} id
 * @returns {Promise<SaveResult & { conflict?: boolean }>}
 */
export async function deleteCrewMember(id) {
  const s = getState()
  const person = s.crew.find((c) => c.id === id)
  if (!person) return fail('This crew member no longer exists.')
  const drop = () => commit((st) => ({ ...st, crew: st.crew.filter((c) => c.id !== id), crewUnavailability: st.crewUnavailability.filter((u) => u.crewId !== id) }))
  if (CONNECTED) {
    const gone = await deleteRow(`${CREW}/${id}`)
    if (!gone.ok) return gone
    drop()
    return { ok: true }
  }
  const trips = s.bookings.filter((b) => b.assignments.some((a) => a.crewId === id)).length
  if (trips) {
    return { ok: false, conflict: true, error: `${person.name} has been on ${trips} trip${trips === 1 ? '' : 's'}, and that stays on the record. Take them off the roster instead.` }
  }
  drop()
  return { ok: true }
}

/**
 * Add a certificate, or renew one (a new expiry on the same record), with
 * its file if there is one. A licence or certificate needs its number and
 * dates; a captain's papers (an MMC, a CV) need only an expiry if they lapse,
 * and a CV or résumé never does. Any other kind can be typed in, its expiry
 * left blank if it never lapses.
 *
 * Connected, a new one with a file goes up in one request; a renewal with a
 * new file saves the details, then the file.
 *
 * @param {string} crewId
 * @param {string | null} certId
 * @param {{ kind: string, number: string, issuer: string, issuedOn: string, expiresOn: string }} input `expiresOn` blank for one that never lapses.
 * @param {File | null} [file]
 * @returns {Promise<SaveResult>}
 */
export async function saveCertificate(crewId, certId, input, file = null) {
  const s = getState()
  const person = s.crew.find((c) => c.id === crewId)
  if (!person) return fail('This crew member no longer exists.')
  const current = certId ? person.certificates.find((c) => c.id === certId) : null
  if (certId && !current) return fail('This certificate is no longer on file.')
  const kind = current ? current.kind : input.kind.trim()
  if (!kind) return fail('Choose the certificate, or type what it is.')
  if (kind.length > 64) return fail('Keep what it is under 64 characters.')
  const known = CERTIFICATE_KINDS[kind]
  // A licence or certificate a role needs is checked in full; papers and other kinds need less.
  const strict = Boolean(known) && !known.papers
  const lapses = kindExpires(kind)
  const expiresOn = lapses ? input.expiresOn : ''
  if (strict && !input.number.trim()) return fail('Enter the certificate or licence number.')
  if (strict && (!isDate(input.issuedOn) || !isDate(input.expiresOn))) return fail('Enter the issue and expiry dates.')
  if (known && lapses && !isDate(expiresOn)) return fail(`Enter the date the ${known.label} expires.`)
  if (input.issuedOn && !isDate(input.issuedOn)) return fail('Enter the issue date as a date.')
  if (expiresOn && !isDate(expiresOn)) return fail('Enter the expiry as a date, or leave it blank if it never lapses.')
  if (expiresOn && input.issuedOn && expiresOn <= input.issuedOn) return fail('It expires before it was issued.')
  if (current && current.expiresOn !== NEVER && lapses && !expiresOn) return fail('Its expiry can’t be taken off once it’s set — enter the new one.')
  if (!current && lapses && person.certificates.some((c) => c.kind === kind)) {
    return fail(`${person.name} already has a ${kindOf(kind).label} on file — renew that one instead.`)
  }
  const fileIssue = file ? fileProblem(file, CERT_FILE_TYPES, CERT_FILE_MAX_MB, 'PDF, JPEG or PNG') : null
  if (fileIssue) return fail(fileIssue)
  const label = kindOf(kind).label
  const record = { kind, number: input.number.trim(), issuer: input.issuer.trim(), issuedOn: input.issuedOn, expiresOn: expiresOn || NEVER }
  if (input.number.trim().length > 128 || input.issuer.trim().length > 255) return fail('Keep the number under 128 characters and the issuer under 255.')

  if (CONNECTED) {
    const body = Object.fromEntries(
      Object.entries({ kind: kindOut(record.kind), reference: record.number, issuing_body: record.issuer, issued_at: record.issuedOn || null, expires_at: expiresOn || null }).filter(([, v]) => v !== null),
    )
    // The console's role certificates ground the person when they lapse; for the API's own kinds its list decides.
    const mandatory = strict ? { is_mandatory: true } : {}
    if (!current && file) {
      const made = await post(`${CREW}/${crewId}/certifications/upload`, form({ file, ...body, ...mandatory }))
      if (!made.ok) return made
      await reloadPerson(crewId)
      keepCertificateFile(crewId, made.data?.id, made.data?.file ? fileFromApi(made.data.file) : { name: file.name, type: file.type, size: file.size })
      return { ok: true }
    }
    /** @type {Record<string, unknown>} */
    const was = current ? { kind: kindOut(current.kind), reference: current.number, issuing_body: current.issuer, issued_at: current.issuedOn || undefined, expires_at: current.expiresOn === NEVER ? undefined : current.expiresOn } : {}
    const changes = current ? Object.fromEntries(Object.entries(body).filter(([k, v]) => v !== was[k])) : { ...body, ...mandatory }
    if (!current || Object.keys(changes).length) {
      const saved = current ? await patch(`${CREW}/${crewId}/certifications/${current.id}`, changes) : await post(`${CREW}/${crewId}/certifications`, changes)
      if (!saved.ok) return saved
      await reloadPerson(crewId)
    }
    if (current && file) {
      const attached = await attachCrewCertificateFile(crewId, current.id, file)
      if (!attached.ok) return { ok: false, error: `The details were saved, but not the file: ${attached.error}` }
    }
    return { ok: true }
  }
  const sampleFile = file ? { name: file.name, type: file.type, size: file.size, url: URL.createObjectURL(file) } : null
  if (current && sampleFile && /** @type {any} */ (current).file?.url) URL.revokeObjectURL(/** @type {any} */ (current).file.url)
  updateCrew(crewId, (c, st) => ({
    ...c,
    certificates: current
      ? c.certificates.map((x) => (x.id === certId ? { ...x, ...record, ...(sampleFile ? { file: sampleFile } : {}) } : x))
      : [...c.certificates, { id: newId(kind.replace(/[^a-z0-9]+/gi, '_').toLowerCase()), ...record, file: sampleFile }],
    audit: [
      ...c.audit,
      entry(
        st,
        current
          ? expiresOn && current.expiresOn !== expiresOn
            ? `${label} renewed · now expires ${formatCalendarDate(expiresOn, 'medium')}`
            : `${label} details corrected${sampleFile ? ' · new file' : ''}`
          : `${label} added${expiresOn ? ` · expires ${formatCalendarDate(expiresOn, 'medium')}` : ''}${sampleFile ? ' · file attached' : ''}`,
      ),
    ],
  }))
  return { ok: true }
}

/**
 * Remove a certificate added in error. Trips that needed it stay assigned and
 * show the conflict.
 *
 * @param {string} crewId
 * @param {string} certId
 * @param {{ reason: string }} input
 * @returns {Promise<SaveResult>}
 */
export async function removeCertificate(crewId, certId, { reason }) {
  const s = getState()
  const person = s.crew.find((c) => c.id === crewId)
  const cert = person?.certificates.find((c) => c.id === certId)
  if (!person || !cert) return fail('This certificate is no longer on file.')
  if (CONNECTED) {
    const gone = await del(`${CREW}/${crewId}/certifications/${certId}`)
    if (!gone.ok) return gone
    await reloadPerson(crewId)
    return { ok: true }
  }
  if (!reason.trim()) return fail('Say why it’s removed.')
  updateCrew(crewId, (c, st) => ({
    ...c,
    certificates: c.certificates.filter((x) => x.id !== certId),
    audit: [...c.audit, entry(st, `${kindOf(cert.kind).label} removed`, reason.trim())],
  }))
  return { ok: true }
}

/**
 * Where someone is checked out, and their rank on each yacht — 1 is the
 * regular crew the board offers first.
 *
 * @param {string} crewId
 * Connected, each yacht is checked out (or its rank changed) and removed on
 * the API one by one, and the person is read back whatever happened.
 *
 * @param {string} crewId
 * @param {{ yachtId: string, priority: number }[]} qualifications
 * @returns {Promise<SaveResult & { discard?: boolean }>}
 */
export async function saveQualifications(crewId, qualifications) {
  const s = getState()
  const person = s.crew.find((c) => c.id === crewId)
  if (!person) return fail('This crew member no longer exists.')
  const yachts = lookup(s).yachts
  if (qualifications.some((q) => !yachts.has(q.yachtId))) return fail('Choose yachts from the fleet.')
  if (qualifications.some((q) => !Number.isInteger(q.priority) || q.priority < 1 || q.priority > 5)) return fail('Rank each yacht from 1 (regular) to 5.')
  if (new Set(qualifications.map((q) => q.yachtId)).size !== qualifications.length) return fail('Each yacht appears once.')
  const kept = new Set(qualifications.map((q) => q.yachtId))
  const stranded = upcomingFor(s, crewId).filter(({ booking }) => !kept.has(booking.yachtId))
  if (stranded.length) {
    return fail(`${person.name} is on ${tripsList(s, stranded)} on ${yachts.get(stranded[0].booking.yachtId)?.name}. Replace them there before removing that yacht.`)
  }
  const before = new Map(person.qualifications.map((q) => [q.yachtId, q.priority]))
  const changes = [
    ...qualifications.filter((q) => !before.has(q.yachtId)).map((q) => `checked out on ${yachts.get(q.yachtId)?.name}`),
    ...person.qualifications.filter((q) => !kept.has(q.yachtId)).map((q) => `no longer on ${yachts.get(q.yachtId)?.name}`),
    ...qualifications.filter((q) => before.has(q.yachtId) && before.get(q.yachtId) !== q.priority).map((q) => `${yachts.get(q.yachtId)?.name} rank ${before.get(q.yachtId)} → ${q.priority}`),
  ]
  if (!changes.length) return { ok: true }

  if (CONNECTED) {
    let wrote = false
    /** @param {string | null} error */
    const finish = async (error) => {
      if (wrote) await reloadPerson(crewId)
      return error ? { ok: /** @type {const} */ (false), error: wrote ? `${error} The yachts before it were saved.` : error, discard: wrote } : { ok: /** @type {const} */ (true) }
    }
    for (const q of person.qualifications.filter((x) => !kept.has(x.yachtId))) {
      const gone = await del(`${CREW}/${crewId}/yachts/${q.yachtId}`)
      if (!gone.ok) return finish(`${yachts.get(q.yachtId)?.name}: ${gone.error}`)
      wrote = true
    }
    for (const q of qualifications.filter((x) => before.get(x.yachtId) !== x.priority)) {
      // The API replaces the whole link, so its note goes with it.
      const notes = /** @type {any} */ (person.qualifications.find((x) => x.yachtId === q.yachtId))?.notes ?? null
      const saved = await put(`${CREW}/${crewId}/yachts/${q.yachtId}`, { priority: q.priority, ...(notes ? { notes } : {}) })
      if (!saved.ok) return finish(`${yachts.get(q.yachtId)?.name}: ${saved.error}`)
      wrote = true
    }
    return finish(null)
  }

  updateCrew(crewId, (c, st) => ({
    ...c,
    qualifications: [...qualifications].sort((a, b) => a.priority - b.priority),
    audit: [...c.audit, entry(st, `Qualifications · ${changes.join(', ')}`)],
  }))
  return { ok: true }
}

/**
 * Record time off. When it covers trips the person is on, it is refused
 * unless `acknowledge` is set — and then those trips show a conflict on the
 * board rather than losing their crew.
 *
 * @param {string} crewId
 * @param {{ from: string, to: string, kind: string, note: string }} input
 * @param {{ acknowledge?: boolean }} [options]
 * @returns {Promise<SaveResult & { conflicts?: string[] }>}
 */
export async function addUnavailability(crewId, input, { acknowledge = false } = {}) {
  const s = getState()
  const person = s.crew.find((c) => c.id === crewId)
  if (!person) return fail('This crew member no longer exists.')
  const checked = awayProblem(s, person, input, null, acknowledge)
  if (checked.problem) return checked.problem
  const clashes = checked.clashes
  if (CONNECTED) {
    // Whole local days, sent in UTC: the API keeps the clock time and drops any offset.
    const tz = s.workspace.timezone
    const made = await post(`${CREW}/${crewId}/unavailability`, {
      starts_at: zonedInstant(input.from, '00:00', tz),
      ends_at: zonedInstant(addDays(input.to, 1), '00:00', tz),
      reason: UNAVAILABILITY_KINDS[/** @type {keyof typeof UNAVAILABILITY_KINDS} */ (input.kind)],
      ...(input.note.trim() ? { notes: input.note.trim() } : {}),
    })
    if (!made.ok) return made
    commit((st) => ({ ...st, crewUnavailability: [...st.crewUnavailability, awayFromApi(made.data, crewId, tz)] }))
    return { ok: true, id: made.data.id }
  }
  const record = { id: newId('away'), crewId, from: input.from, to: input.to, kind: input.kind, note: input.note.trim(), createdBy: actorName(s), createdAt: clockNow() }
  commit((st) => ({ ...st, crewUnavailability: [...st.crewUnavailability, record] }))
  updateCrew(crewId, (c, st) => ({
    ...c,
    audit: [...c.audit, entry(st, `${UNAVAILABILITY_KINDS[/** @type {keyof typeof UNAVAILABILITY_KINDS} */ (input.kind)]} recorded · ${formatCalendarDate(input.from, 'medium')}${input.to !== input.from ? ` – ${formatCalendarDate(input.to, 'medium')}` : ''}${clashes.length ? ` · over ${clashes.map((c) => c.booking.id).join(', ')}` : ''}`)],
  }))
  return { ok: true, id: record.id }
}

/**
 * What's wrong with a stretch of time away, and the trips it covers. Days
 * already away are refused; trips covered are refused unless acknowledged.
 *
 * @param {State} s
 * @param {CrewMember} person
 * @param {{ from: string, to: string, kind: string }} input
 * @param {string | null} except The entry being changed.
 * @param {boolean} acknowledge
 * @returns {{ problem: (Result & { conflicts?: string[] }) | null, clashes: { booking: Booking }[] }}
 */
function awayProblem(s, person, input, except, acknowledge) {
  /** @param {string} error */
  const no = (error) => ({ problem: /** @type {Result} */ ({ ok: false, error }), clashes: [] })
  if (!isDate(input.from) || !isDate(input.to)) return no('Choose the first and last day.')
  if (input.to < input.from) return no('The last day is before the first.')
  if (!UNAVAILABILITY_KINDS[/** @type {keyof typeof UNAVAILABILITY_KINDS} */ (input.kind)]) return no('Choose what kind of absence it is.')
  if (s.crewUnavailability.some((u) => u.id !== except && u.crewId === person.id && u.from <= input.to && input.from <= u.to)) {
    return no(`${person.name} is already away for part of those days. Edit that entry instead.`)
  }
  const clashes = upcomingFor(s, person.id).filter(({ booking: b }) => {
    const d = localDate(b.starts_at, b.timezone)
    return d >= input.from && d <= input.to
  })
  if (clashes.length && !acknowledge) {
    return {
      problem: { ok: false, error: `${person.name} is on ${tripsList(s, clashes)} in those days. Replace them there, or record the time off anyway and resolve it on the board.`, conflicts: clashes.map((c) => c.booking.id) },
      clashes,
    }
  }
  return { problem: null, clashes }
}

/**
 * Change a stretch of time away — its days, why, or the note. Checked like a
 * new one: days already away are refused, and trips it now covers need
 * `acknowledge`.
 *
 * Connected, the days go as whole local days in UTC, as when it was recorded.
 *
 * @param {string} id
 * @param {{ from: string, to: string, kind: string, note: string }} input
 * @param {{ acknowledge?: boolean }} [options]
 * @returns {Promise<SaveResult & { conflicts?: string[] }>}
 */
export async function updateUnavailability(id, input, { acknowledge = false } = {}) {
  const s = getState()
  const away = s.crewUnavailability.find((u) => u.id === id)
  if (!away) return fail('This entry no longer exists.')
  const person = s.crew.find((c) => c.id === away.crewId)
  if (!person) return fail('This crew member no longer exists.')
  const checked = awayProblem(s, person, input, id, acknowledge)
  if (checked.problem) return checked.problem
  const note = input.note.trim()
  if (away.from === input.from && away.to === input.to && away.kind === input.kind && away.note === note) return { ok: true, id }
  if (CONNECTED) {
    const tz = s.workspace.timezone
    const saved = await patch(`${CREW}/${away.crewId}/unavailability/${id}`, {
      starts_at: zonedInstant(input.from, '00:00', tz),
      ends_at: zonedInstant(addDays(input.to, 1), '00:00', tz),
      reason: UNAVAILABILITY_KINDS[/** @type {keyof typeof UNAVAILABILITY_KINDS} */ (input.kind)],
      notes: note,
    })
    if (!saved.ok) return saved
    const record = awayFromApi(saved.data, away.crewId, tz)
    commit((st) => ({ ...st, crewUnavailability: st.crewUnavailability.map((u) => (u.id === id ? record : u)) }))
    return { ok: true, id }
  }
  commit((st) => ({ ...st, crewUnavailability: st.crewUnavailability.map((u) => (u.id === id ? { ...u, from: input.from, to: input.to, kind: input.kind, note } : u)) }))
  updateCrew(away.crewId, (c, st) => ({
    ...c,
    audit: [...c.audit, entry(st, `Time away changed · ${formatCalendarDate(input.from, 'medium')}${input.to !== input.from ? ` – ${formatCalendarDate(input.to, 'medium')}` : ''}${checked.clashes.length ? ` · over ${checked.clashes.map((x) => x.booking.id).join(', ')}` : ''}`)],
  }))
  return { ok: true, id }
}

/** @param {string} id @returns {Promise<SaveResult>} */
export async function removeUnavailability(id) {
  const s = getState()
  const away = s.crewUnavailability.find((u) => u.id === id)
  if (!away) return fail('This entry no longer exists.')
  if (CONNECTED) {
    const gone = await del(`${CREW}/${away.crewId}/unavailability/${id}`)
    if (!gone.ok) return gone
    commit((st) => ({ ...st, crewUnavailability: st.crewUnavailability.filter((u) => u.id !== id) }))
    return { ok: true }
  }
  commit((st) => ({ ...st, crewUnavailability: st.crewUnavailability.filter((u) => u.id !== id) }))
  updateCrew(away.crewId, (c, st) => ({ ...c, audit: [...c.audit, entry(st, `Time away removed · ${formatCalendarDate(away.from, 'medium')}`)] }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Certificate files
--------------------------------------------------------------------------- */

/** @param {string} crewId @param {string} certId @param {any} file */
function keepCertificateFile(crewId, certId, file) {
  if (!certId) return
  updateCrew(crewId, (c) => ({ ...c, certificates: c.certificates.map((x) => (x.id === certId ? { ...x, file } : x)) }))
}

/**
 * Attach a scan to a certificate, or replace a bad one. PDF, JPEG or PNG, up
 * to 25 MB.
 *
 * @param {string} crewId
 * @param {string} certId
 * @param {File} file
 * @returns {Promise<SaveResult>}
 */
export async function attachCrewCertificateFile(crewId, certId, file) {
  const person = getState().crew.find((c) => c.id === crewId)
  const cert = /** @type {any} */ (person?.certificates.find((c) => c.id === certId))
  if (!person || !cert) return fail('This certificate is no longer on file.')
  const problem = fileProblem(file, CERT_FILE_TYPES, CERT_FILE_MAX_MB, 'PDF, JPEG or PNG')
  if (problem) return fail(problem)
  if (CONNECTED) {
    const saved = await put(`/v2/admin/crew-certifications/${certId}/file`, form({ file }))
    if (!saved.ok) return saved
    keepCertificateFile(crewId, certId, fileFromApi(saved.data))
    return { ok: true, id: certId }
  }
  if (cert.file?.url) URL.revokeObjectURL(cert.file.url)
  updateCrew(crewId, (c, st) => ({
    ...c,
    certificates: c.certificates.map((x) => (x.id === certId ? { ...x, file: { name: file.name, type: file.type, size: file.size, url: URL.createObjectURL(file) } } : x)),
    audit: [...c.audit, entry(st, `${kindOf(cert.kind).label} · file ${cert.file ? 'replaced' : 'attached'}`)],
  }))
  return { ok: true, id: certId }
}

/**
 * Remove a certificate's file and keep the certificate — its dates still
 * decide what the person can crew.
 *
 * @param {string} crewId
 * @param {string} certId
 * @returns {Promise<SaveResult>}
 */
export async function removeCrewCertificateFile(crewId, certId) {
  const person = getState().crew.find((c) => c.id === crewId)
  const cert = /** @type {any} */ (person?.certificates.find((c) => c.id === certId))
  if (!cert?.file) return fail('This certificate has no file to remove.')
  if (CONNECTED) {
    const gone = await deleteRow(`/v2/admin/crew-certifications/${certId}/file`)
    if (!gone.ok) return gone
  } else if (cert.file.url) {
    URL.revokeObjectURL(cert.file.url)
  }
  updateCrew(crewId, (c, st) => ({
    ...c,
    certificates: c.certificates.map((x) => (x.id === certId ? { ...x, file: null } : x)),
    audit: CONNECTED ? c.audit : [...c.audit, entry(st, `${kindOf(cert.kind).label} · file removed`)],
  }))
  return { ok: true, id: certId }
}

/**
 * Connected, ask which of someone's certificates have a file — the roster
 * doesn't say. Called when their page opens; asks once per certificate.
 *
 * @param {string} crewId
 */
export async function loadCrewCertificateFiles(crewId) {
  if (!CONNECTED) return
  const unknown = getState().crew.find((c) => c.id === crewId)?.certificates.filter((c) => /** @type {any} */ (c).file === undefined) ?? []
  if (!unknown.length) return
  const answers = await Promise.all(unknown.map((c) => get(`/v2/admin/crew-certifications/${c.id}/file-info`)))
  /** @type {Map<string, any>} */
  const files = new Map()
  answers.forEach((r, i) => {
    // An older booking service without the file columns answers an error: no file, then.
    files.set(unknown[i].id, r.ok ? fileFromApi(r.data) : null)
  })
  updateCrew(crewId, (c) => ({ ...c, certificates: c.certificates.map((x) => (files.has(x.id) ? { ...x, file: files.get(x.id) } : x)) }))
}

/**
 * A URL the browser can show a certificate's file at. Connected, the file
 * needs the tenant header, so it's fetched and handed back as an object URL
 * — the caller revokes it when done.
 *
 * @param {{ id: string, file?: { url?: string } | null }} cert
 * @returns {Promise<{ ok: true, url: string, revoke: boolean } | { ok: false, error: string }>}
 */
export async function crewCertificateFileUrl(cert) {
  if (!CONNECTED) return cert.file?.url ? { ok: true, url: cert.file.url, revoke: false } : fail('This certificate has no file.')
  const r = await request('GET', `/v2/admin/crew-certifications/${cert.id}/file`, { as: 'blob' })
  if (!r.ok) return r
  return { ok: true, url: URL.createObjectURL(r.data), revoke: true }
}

/* ---------------------------------------------------------------------------
   Assignments (Screen 25)
--------------------------------------------------------------------------- */

/** @param {string} id */
const findBooking = (id) => getState().bookings.find((b) => b.id === id)

/**
 * How many of a role this trip still needs filled (proposed, offered or
 * accepted all count as filling it).
 *
 * @param {State} s
 * @param {Booking} b
 * @param {string} role
 */
function openSlots(s, b, role) {
  return crewSlots(b, s).filter((slot) => slot.role === role && !slot.assignment).length
}

/**
 * Put someone forward for a role on the board — a draft, not yet sent.
 *
 * @param {string} bookingId
 * @param {{ role: string, crewId: string }} input
 * @returns {Result}
 */
export function proposeCrew(bookingId, { role, crewId }) {
  const s = getState()
  const b = findBooking(bookingId)
  const person = lookup(s).crew.get(crewId)
  if (!b || !person) return fail('This trip or crew member no longer exists.')
  if (!isLive(b)) return fail(`${b.id} isn’t going ahead, so it needs no crew.`)
  if (!openSlots(s, b, role)) return fail(`${b.id} already has its ${role.toLowerCase()}${role === 'Captain' ? '' : 's'}. Replace someone instead.`)
  const check = crewEligibility(s, person, tripFor(b, role))
  if (!check.ok) return fail(`${person.name} can’t be ${role.toLowerCase()} on ${b.id} — ${lower(check.problems[0])}.`)
  updateBooking(bookingId, (x) => ({
    ...x,
    assignments: [...x.assignments, { id: newId(`${bookingId}-crew`), role, crewId, state: 'proposed', at: clockNow(), by: actorName(s) }],
    audit: [...x.audit, entry(s, `${role} proposed · ${person.name}`)],
  }))
  return { ok: true }
}

/**
 * Offer a role straight away — from the booking, or replacing someone.
 * Replacing releases the person it replaces and records why.
 *
 * @param {string} bookingId
 * @param {{ role: string, crewId: string, reason: string, replaces?: string | null }} input
 * @returns {Result}
 */
export function assignCrew(bookingId, { role, crewId, reason, replaces = null }) {
  const s = getState()
  const b = findBooking(bookingId)
  const person = lookup(s).crew.get(crewId)
  if (!b || !person) return fail('This booking or crew member no longer exists.')
  const check = crewEligibility(s, person, tripFor(b, role))
  if (!check.ok) return fail(`${person.name} can’t be assigned — ${lower(check.problems[0])}.`)
  const current = replaces
    ? b.assignments.find((a) => a.id === replaces)
    : openSlots(s, b, role)
      ? null
      : b.assignments.find((a) => a.role === role && ['proposed', 'offered', 'accepted'].includes(a.state))
  if (current && current.state !== 'proposed' && !reason.trim()) return fail('Say why the current assignment is being replaced.')
  const replaced = current ? lookup(s).crew.get(current.crewId) : null
  updateBooking(bookingId, (x) => ({
    ...x,
    assignments: [
      ...x.assignments.map((a) => (current && a.id === current.id ? { ...a, state: 'released', at: clockNow() } : a)),
      { id: newId(`${bookingId}-crew`), role, crewId, state: 'offered', at: clockNow(), by: actorName(s) },
    ],
    audit: [
      ...x.audit,
      entry(s, replaced ? `${role} replaced · ${replaced.name} released, offer sent to ${person.name}` : `${role} offer sent to ${person.name}`, reason.trim() || undefined),
    ],
  }))
  return { ok: true }
}

/**
 * Send the offers drafted on the board. Each is checked again first — the
 * week may have changed since it was proposed — and any that no longer fit
 * stay proposed, with the reason.
 *
 * @param {{ bookingId: string, assignmentId: string }[]} refs
 * @returns {{ ok: true, sent: number, skipped: { bookingId: string, name: string, reason: string }[] }}
 */
export function sendOffers(refs) {
  const s = getState()
  let sent = 0
  /** @type {{ bookingId: string, name: string, reason: string }[]} */
  const skipped = []
  for (const { bookingId, assignmentId } of refs) {
    const st = getState()
    const b = st.bookings.find((x) => x.id === bookingId)
    const a = b?.assignments.find((x) => x.id === assignmentId)
    if (!b || !a || a.state !== 'proposed') continue
    const person = lookup(st).crew.get(a.crewId)
    const check = person ? crewEligibility(st, person, tripFor(b, a.role)) : null
    if (!person || !check?.ok) {
      skipped.push({ bookingId, name: person?.name ?? 'Someone', reason: check?.problems[0] ?? 'No longer on the roster' })
      continue
    }
    updateBooking(bookingId, (x) => ({
      ...x,
      assignments: x.assignments.map((y) => (y.id === assignmentId ? { ...y, state: 'offered', at: clockNow() } : y)),
      audit: [...x.audit, entry(s, `${a.role} offer sent to ${person.name}`)],
    }))
    sent++
  }
  return { ok: true, sent, skipped }
}

/**
 * Record a crew member's answer given outside the crew app — by phone, in
 * person. A decline puts the trip back on the board.
 *
 * @param {string} bookingId
 * @param {string} assignmentId
 * @param {{ response: 'accepted'|'declined', reason: string }} input
 * @returns {Result}
 */
export function recordResponse(bookingId, assignmentId, { response, reason }) {
  const s = getState()
  const b = findBooking(bookingId)
  const a = b?.assignments.find((x) => x.id === assignmentId)
  if (!b || !a) return fail('This assignment no longer exists.')
  if (a.state !== 'offered') return fail('Only an offer waiting for an answer can be accepted or declined.')
  if (!reason.trim()) return fail(response === 'accepted' ? 'Say how the acceptance was confirmed.' : 'Say why they declined — it helps the next offer land.')
  const person = lookup(s).crew.get(a.crewId)
  updateBooking(bookingId, (x) => ({
    ...x,
    assignments: x.assignments.map((y) => (y.id === assignmentId ? { ...y, state: response, at: clockNow() } : y)),
    audit: [...x.audit, entry(s, `${person?.name ?? 'Crew'} ${response === 'accepted' ? 'accepted' : 'declined'} the ${a.role.toLowerCase()} offer · recorded by staff`, reason.trim())],
  }))
  return { ok: true }
}

/**
 * Take someone off a trip. A proposal is simply dropped; an offer or an
 * accepted assignment is released with a reason, and the crew member is told.
 *
 * @param {string} bookingId
 * @param {string} assignmentId
 * @param {{ reason: string }} input
 * @returns {Result}
 */
export function withdrawAssignment(bookingId, assignmentId, { reason }) {
  const s = getState()
  const b = findBooking(bookingId)
  const a = b?.assignments.find((x) => x.id === assignmentId)
  if (!b || !a) return fail('This assignment no longer exists.')
  if (!['proposed', 'offered', 'accepted'].includes(a.state)) return fail('This assignment is already closed.')
  if (a.state !== 'proposed' && !reason.trim()) return fail('Say why — it goes to the crew member with the release.')
  const person = lookup(s).crew.get(a.crewId)
  updateBooking(bookingId, (x) => ({
    ...x,
    assignments: a.state === 'proposed' ? x.assignments.filter((y) => y.id !== assignmentId) : x.assignments.map((y) => (y.id === assignmentId ? { ...y, state: 'released', at: clockNow() } : y)),
    audit: [...x.audit, entry(s, a.state === 'proposed' ? `${a.role} proposal withdrawn · ${person?.name}` : `${person?.name} released from ${a.role.toLowerCase()}`, reason.trim() || undefined)],
  }))
  return { ok: true }
}

/**
 * Propose the best eligible person — the yacht's regular crew first — for
 * every empty role on these trips, soonest trip first. Nothing is sent: the
 * proposals wait on the board for a person to check and send.
 *
 * @param {string[]} bookingIds
 * @returns {{ ok: true, proposed: number, unfilled: { bookingId: string, role: string, reason: string }[] }}
 */
export function suggestCrew(bookingIds) {
  const s0 = getState()
  const order = s0.bookings.filter((b) => bookingIds.includes(b.id) && isLive(b)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  let proposed = 0
  /** @type {{ bookingId: string, role: string, reason: string }[]} */
  const unfilled = []
  for (const { id } of order) {
    const st = getState()
    const b = st.bookings.find((x) => x.id === id)
    if (!b) continue
    for (const slot of crewSlots(b, st).filter((x) => !x.assignment)) {
      const now = getState()
      const fresh = now.bookings.find((x) => x.id === id)
      if (!fresh) break
      const best = crewCandidates(now, tripFor(fresh, slot.role)).find((c) => c.ok)
      if (!best) {
        unfilled.push({ bookingId: id, role: slot.role, reason: `No ${slot.role.toLowerCase()} is free and qualified` })
        continue
      }
      const r = proposeCrew(id, { role: slot.role, crewId: best.person.id })
      if (r.ok) proposed++
      else unfilled.push({ bookingId: id, role: slot.role, reason: r.error })
    }
  }
  return { ok: true, proposed, unfilled }
}
