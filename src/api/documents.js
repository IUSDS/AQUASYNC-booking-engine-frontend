import { clockNow, commit, getState } from './store'
import { actorName, entry, fail } from './audit'
import { del, get, patch, post } from './http'
import { CONNECTED, whenLoaded } from './source'
import { API_KINDS, DOCUMENT_KINDS, apiDraftProblems, draftProblems, draftVersion, nextVersion, publishImpact, publishedVersion } from '../domain/documents'
import { lookup } from '../domain/bookings'
import { apiInstant } from '../domain/time'
import { listJoin } from '../lib/text'

/**
 * Document template actions (PRD §11.3 Screen 31). The owner writes and
 * publishes; a published version is never edited — changing a document means
 * a new draft, then a new version. Bookings keep the version they were sold
 * with, and anything signed keeps the version it was signed on.
 *
 * Connected (api/source.js), the documents are the Booking Engine's
 * templates: one body of text with a letterhead and a signature block, and
 * whole-number versions that share a code. Tour types link to the version
 * they issue, so publishing a new one moves them onto it.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {State['documentTemplates'][number]} Template
 * @typedef {import('../domain/documents').Section} Section
 * @typedef {import('./audit').Result} Result
 */

const STALE = 'Someone else changed this document after you opened it. Reload it to see their change before saving yours.'

/** @param {State} s */
const ownerOnly = (s) => (s.session.role === 'Owner admin' ? null : fail('Only the owner can change legal documents.'))

/**
 * @param {string} id
 * @param {(t: Template, s: State) => Template} update
 */
function updateTemplate(id, update) {
  commit((s) => ({ ...s, documentTemplates: s.documentTemplates.map((t) => (t.id === id ? update(t, s) : t)) }))
}

/** @param {Section[]} sections */
const clean = (sections) => sections.map((x) => ({ heading: x.heading.trim(), body: x.body.trim() }))

/**
 * Save the draft of a template — starting one from the published version if
 * there isn't one yet. A draft can be unfinished; publishing checks it.
 *
 * @param {string} templateId
 * @param {{ title: string, sections: Section[], changeNote: string }} input
 * @param {string | null} [openedAt]
 * @returns {Result & { updatedAt?: string }}
 */
export function saveDraft(templateId, { title, sections, changeNote }, openedAt = null) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const t = s.documentTemplates.find((x) => x.id === templateId)
  if (!t) return fail('This document no longer exists.')
  if (openedAt && t.updatedAt && t.updatedAt !== openedAt) return fail(STALE)
  if (!title.trim()) return fail('Give the document a title.')
  if (!sections.length) return fail('Keep at least one section.')
  const at = clockNow()
  const draft = draftVersion(t)
  const published = publishedVersion(t)
  updateTemplate(templateId, (x, st) => ({
    ...x,
    updatedAt: at,
    versions: draft
      ? x.versions.map((v) => (v.status === 'draft' ? { ...v, title: title.trim(), sections: clean(sections), changeNote: changeNote.trim() } : v))
      : [
          ...x.versions,
          {
            version: nextVersion(published?.version ?? 'v0.9', false),
            status: 'draft',
            title: title.trim(),
            sections: clean(sections),
            changeNote: changeNote.trim(),
            createdAt: at,
            createdBy: actorName(st),
            publishedAt: null,
            publishedBy: null,
          },
        ],
    audit: draft ? x.audit : [...x.audit, entry(st, `Draft started from ${published?.version ?? 'nothing'}`)],
  }))
  return { ok: true, updatedAt: at }
}

/**
 * Throw a draft away. The published version is untouched.
 *
 * @param {string} templateId
 * @returns {Result}
 */
export function discardDraft(templateId) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const t = s.documentTemplates.find((x) => x.id === templateId)
  if (!t || !draftVersion(t)) return fail('There’s no draft to discard.')
  updateTemplate(templateId, (x, st) => ({ ...x, updatedAt: clockNow(), versions: x.versions.filter((v) => v.status !== 'draft'), audit: [...x.audit, entry(st, 'Draft discarded')] }))
  return { ok: true }
}

/**
 * Publish the draft as the new version. The old version is superseded — kept,
 * never deleted. Upcoming trips where the document is still unsigned move to
 * the new text; signed copies keep theirs.
 *
 * @param {string} templateId
 * @param {{ major: boolean, changeNote: string }} input
 * @returns {Result & { version?: string, moved?: number }}
 */
export function publishDraft(templateId, { major, changeNote }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const t = s.documentTemplates.find((x) => x.id === templateId)
  if (!t) return fail('This document no longer exists.')
  const draft = draftVersion(t)
  if (!draft) return fail('There’s no draft to publish.')
  const problems = draftProblems(draft.sections, draft.title)
  if (problems.length) return fail(problems[0])
  const note = changeNote.trim() || draft.changeNote
  if (note.length < 5) return fail('Say what changed — guests and staff see it beside the version.')
  const published = publishedVersion(t)
  const version = nextVersion(published?.version ?? 'v0.9', major)
  const kind = /** @type {import('../domain/documents').DocumentKind} */ (t.kind)
  const { moves } = publishImpact(s, kind)
  const at = clockNow()
  const actor = actorName(s)
  const label = DOCUMENT_KINDS[kind].label

  commit((st) => ({
    ...st,
    documentTemplates: st.documentTemplates.map((x) =>
      x.id === templateId
        ? {
            ...x,
            updatedAt: at,
            versions: x.versions.map((v) =>
              v.status === 'draft' ? { ...v, version, status: 'published', changeNote: note, publishedAt: at, publishedBy: actor } : v.status === 'published' ? { ...v, status: 'superseded' } : v,
            ),
            audit: [...x.audit, entry(st, `${version} published · ${note}`)],
          }
        : x,
    ),
    bookings: st.bookings.map((b) =>
      moves.includes(b)
        ? {
            ...b,
            documentVersions: { ...b.documentVersions, [kind]: version },
            documents: kind === 'agreement' ? b.documents.map((d) => (d.status === 'signed' ? d : { ...d, version })) : b.documents,
            audit: [...b.audit, entry(st, `${label} moved to ${version} — still unsigned, so the new text is what will be signed`)],
          }
        : b,
    ),
  }))
  return { ok: true, version, moved: moves.length }
}

/**
 * Turn a document on or off for a tour type. New bookings follow; a booking
 * already made keeps the documents it was sold with.
 *
 * @param {string} experienceId
 * @param {string} templateId The document — on the sample workspace its kind.
 * @param {boolean} required
 * @returns {Promise<Result>}
 */
export async function setRequirement(experienceId, templateId, required) {
  const s = getState()
  if (s.session.role !== 'Owner admin' && s.session.role !== 'Ops') return fail('Only ops or the owner can change what a tour type requires.')
  const x = s.experiences.find((e) => e.id === experienceId)
  if (!x) return fail('This tour type no longer exists.')
  const t = s.documentTemplates.find((d) => d.id === templateId)
  if (!t) return fail('Choose a document.')
  if (CONNECTED) return setApiRequirement(s, experienceId, t, required)
  const k = /** @type {import('../domain/documents').DocumentKind} */ (t.kind)
  if (!DOCUMENT_KINDS[k]) return fail('Choose a document.')
  if (Boolean(x.documents[k]) === required) return fail('Nothing has changed.')
  commit((st) => ({
    ...st,
    experiences: st.experiences.map((e) =>
      e.id === experienceId
        ? { ...e, documents: { ...e.documents, [k]: required }, audit: [...e.audit, entry(st, `${DOCUMENT_KINDS[k].label} ${required ? 'now required' : 'no longer required'} · new bookings only`)] }
        : e,
    ),
  }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   The booking service's documents (connected)
--------------------------------------------------------------------------- */

const TEMPLATES = '/v2/admin/document-templates'

/** @param {string | null | undefined} ts */
const utc = (ts) => (ts ? new Date(/** @type {string} */ (apiInstant(ts))).toISOString() : null)

/** The console's kind for the API's, and back. @param {string} kind */
const kindIn = (kind) => /** @type {import('../domain/documents').DocumentKind} */ (API_KINDS[/** @type {keyof typeof API_KINDS} */ (kind)] ?? 'agreement')
/** @param {string} kind */
const kindOut = (kind) => Object.entries(API_KINDS).find(([, k]) => k === kind)?.[0] ?? 'charter_agreement'

/**
 * The API keeps each version of a document as its own row, sharing a code.
 * The console reads a code as one document whose versions are those rows:
 * the newest published one is in force, the newest draft is the draft, and
 * the rest are history.
 *
 * @param {any[]} rows
 * @returns {Template[]}
 */
function templatesFromApi(rows) {
  /** @type {Map<string, any[]>} */
  const byCode = new Map()
  for (const r of rows) byCode.set(r.code, [...(byCode.get(r.code) ?? []), r])
  const at = clockNow()
  return [...byCode.entries()].map(([code, group]) => {
    const sorted = [...group].sort((a, b) => a.version - b.version)
    const published = sorted.filter((r) => r.status === 'published').at(-1)
    const draft = sorted.filter((r) => r.status === 'draft').at(-1)
    const newest = sorted.at(-1)
    return /** @type {Template} */ (
      /** @type {unknown} */ ({
        id: code,
        code,
        kind: kindIn(newest.kind),
        apiKind: newest.kind,
        name: (published ?? newest).name,
        versions: sorted.map((r) => ({
          id: r.id,
          number: r.version,
          version: `v${r.version}`,
          status: r.id === draft?.id ? 'draft' : r.id === published?.id ? 'published' : 'superseded',
          title: r.name,
          sections: [{ heading: r.name, body: r.body ?? '' }],
          body: r.body ?? '',
          letterhead: r.letterhead ?? '',
          signatureBlock: r.signature_block ?? '',
          inUse: Boolean(r.in_use),
          changeNote: '',
          createdAt: utc(r.created_at) ?? '',
          createdBy: '',
          publishedAt: utc(r.published_at),
          publishedBy: null,
        })),
        audit: [],
        updatedAt: at,
      })
    )
  })
}

/** @param {any} l @param {string} tourTypeId */
const linkFromApi = (l, tourTypeId) => ({
  id: l.id,
  tourTypeId: l.tour_type_id ?? tourTypeId,
  templateId: l.document_template_id,
  code: l.code ?? '',
  isRequired: l.is_required !== false,
  beforeConfirmation: Boolean(l.required_before_confirmation),
  status: /** @type {'active' | 'archived'} */ (l.status === 'archived' ? 'archived' : 'active'),
})

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, documents: { status, error } } }))
}

/** Read the templates again — after a save, or a publish that touched several rows. */
async function reloadTemplates() {
  const list = await get(TEMPLATES)
  if (list.ok && Array.isArray(list.data)) commit((s) => ({ ...s, documentTemplates: templatesFromApi(list.data) }))
}

/**
 * Read every document template, and which tour types ask for which, when
 * connected. The requirements are read per tour type, so this waits for them.
 */
export async function loadDocuments() {
  if (!CONNECTED || getState().sync.documents?.status === 'loading') return
  setSync('loading')
  const failed = await whenLoaded(['tourTypes'])
  if (failed) return setSync('error', `${failed} didn’t load, and documents are read against them.`)
  const ids = getState().experiences.map((x) => x.id)
  const [list, ...links] = await Promise.all([get(TEMPLATES), ...ids.map((id) => get(`/v2/admin/catalog/tour-types/${id}/documents`, { query: { active_only: false } }))])
  const bad = [list, ...links].find((r) => !r.ok)
  if (bad && !bad.ok) return setSync('error', bad.error)
  if (!list.ok || !Array.isArray(list.data)) return setSync('error', 'The booking service sent its documents in a shape this console doesn’t read.')
  commit((s) => ({
    ...s,
    documentTemplates: templatesFromApi(list.data),
    documentLinks: links.flatMap((r, i) => (r.ok && Array.isArray(r.data) ? r.data.map((/** @type {any} */ l) => linkFromApi(l, ids[i])) : [])),
    sync: { ...s.sync, documents: { status: 'ready', error: null } },
  }))
}

/**
 * @typedef {{ name: string, body: string, letterhead: string, signatureBlock: string }} ApiDraft
 * @typedef {Result & { id?: string, warning?: string }} SaveResult
 */

/** @param {ApiDraft} d */
const draftToApi = (d) => ({ name: d.name.trim(), body: d.body.trim(), letterhead: d.letterhead.trim(), signature_block: d.signatureBlock.trim() })

/**
 * Save the draft of a document on the booking service — its draft row if it
 * has one, else a new version started from what's written.
 *
 * @param {string} code
 * @param {ApiDraft} input
 * @returns {Promise<SaveResult>}
 */
export async function saveApiDraft(code, input) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const t = /** @type {any} */ (s.documentTemplates.find((x) => x.id === code))
  if (!t) return fail('This document no longer exists.')
  const problems = apiDraftProblems(input)
  if (problems.length) return fail(problems[0])
  const draft = draftVersion(t)
  const saved = draft
    ? await patch(`${TEMPLATES}/${/** @type {any} */ (draft).id}`, draftToApi(input))
    : await post(TEMPLATES, { code, kind: t.apiKind, status: 'draft', ...draftToApi(input) })
  if (!saved.ok) return saved
  await reloadTemplates()
  return { ok: true, id: code }
}

/**
 * A new document on the booking service, as a draft. Its code is how the API
 * groups its versions; it can't change once made.
 *
 * @param {{ code: string, kind: string } & ApiDraft} input
 * @returns {Promise<SaveResult>}
 */
export async function createApiDocument(input) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const code = input.code.trim().toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(code)) return fail('A code is up to 64 letters, numbers, dashes or underscores — “CHARTER_AGREEMENT”.')
  if (s.documentTemplates.some((t) => t.id === code)) return fail(`There’s already a document with the code ${code}.`)
  if (!Object.values(API_KINDS).includes(/** @type {any} */ (input.kind))) return fail('Choose what kind of document it is.')
  const problems = apiDraftProblems(input)
  if (problems.length) return fail(problems[0])
  const created = await post(TEMPLATES, { code, kind: kindOut(input.kind), status: 'draft', ...draftToApi(input) })
  if (!created.ok) return created
  await reloadTemplates()
  return { ok: true, id: code }
}

/**
 * Publish the draft. Every tour type that asks for this document moves to the
 * new version — the API issues the version a tour type is linked to — and the
 * version it replaces is archived. Documents already issued keep their text.
 *
 * @param {string} code
 * @returns {Promise<SaveResult & { moved?: number }>}
 */
export async function publishApiDraft(code) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const t = s.documentTemplates.find((x) => x.id === code)
  if (!t) return fail('This document no longer exists.')
  const draft = /** @type {any} */ (draftVersion(t))
  if (!draft) return fail('There’s no draft to publish.')
  const problems = apiDraftProblems({ name: draft.title, body: draft.body, letterhead: draft.letterhead, signatureBlock: draft.signatureBlock })
  if (problems.length) return fail(problems[0])
  const old = /** @type {any} */ (publishedVersion(t))

  const published = await patch(`${TEMPLATES}/${draft.id}`, { status: 'published' })
  if (!published.ok) return published
  const links = s.documentLinks.filter((l) => l.code === code && l.status === 'active' && l.templateId !== draft.id)
  /** @type {string[]} */
  const left = []
  for (const l of links) {
    const made = await post(`/v2/admin/catalog/tour-types/${l.tourTypeId}/documents`, { document_template_id: draft.id, is_required: l.isRequired, required_before_confirmation: l.beforeConfirmation })
    if (!made.ok) {
      left.push(lookup(s).experiences.get(l.tourTypeId)?.name ?? l.tourTypeId)
      continue
    }
    const gone = await del(`/v2/admin/catalog/tour-types/${l.tourTypeId}/documents/${l.templateId}`)
    commit((st) => ({
      ...st,
      documentLinks: [
        ...st.documentLinks.map((x) => (x.id === l.id && gone.ok ? { ...x, status: /** @type {const} */ ('archived') } : x)),
        { ...linkFromApi(made.data, l.tourTypeId), code },
      ],
    }))
  }
  if (old && !left.length) await patch(`${TEMPLATES}/${old.id}`, { status: 'archived' })
  await reloadTemplates()
  return {
    ok: true,
    id: code,
    moved: links.length - left.length,
    warning: left.length ? `${listJoin(left)} still ask${left.length === 1 ? 's' : ''} for ${old?.version ?? 'the old version'} — tick it again under By tour type.` : undefined,
  }
}

/**
 * Throw a draft away — the API deletes a draft nobody has used.
 *
 * @param {string} code
 * @returns {Promise<SaveResult>}
 */
export async function discardApiDraft(code) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const t = s.documentTemplates.find((x) => x.id === code)
  const draft = t ? /** @type {any} */ (draftVersion(t)) : null
  if (!draft) return fail('There’s no draft to discard.')
  const gone = await del(`${TEMPLATES}/${draft.id}`)
  if (!gone.ok) return gone
  await reloadTemplates()
  return { ok: true }
}

/**
 * Ask a tour type for a document, or stop asking — connected. It links the
 * version in force; new bookings follow, and documents already issued stay.
 *
 * @param {State} s
 * @param {string} experienceId
 * @param {Template} t
 * @param {boolean} required
 * @returns {Promise<Result>}
 */
async function setApiRequirement(s, experienceId, t, required) {
  const code = /** @type {any} */ (t).code
  const active = s.documentLinks.filter((l) => l.tourTypeId === experienceId && l.code === code && l.status === 'active')
  if (required) {
    if (active.length) return fail('Nothing has changed.')
    const live = /** @type {any} */ (publishedVersion(t))
    if (!live) return fail(`${t.name} isn’t published yet — publish it before a tour type can ask for it.`)
    const made = await post(`/v2/admin/catalog/tour-types/${experienceId}/documents`, { document_template_id: live.id, is_required: true, required_before_confirmation: false })
    if (!made.ok) return made
    commit((st) => ({ ...st, documentLinks: [...st.documentLinks.filter((l) => l.id !== made.data.id), { ...linkFromApi(made.data, experienceId), code }] }))
    return { ok: true }
  }
  if (!active.length) return fail('Nothing has changed.')
  for (const l of active) {
    const gone = await del(`/v2/admin/catalog/tour-types/${experienceId}/documents/${l.templateId}`)
    if (!gone.ok) return gone
    commit((st) => ({ ...st, documentLinks: st.documentLinks.map((x) => (x.id === l.id ? { ...x, status: /** @type {const} */ ('archived') } : x)) }))
  }
  return { ok: true }
}
