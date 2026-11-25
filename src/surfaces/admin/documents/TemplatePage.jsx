import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Modal } from '../../../ui/Modal'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { TextLink } from '../../../ui/TextLink'
import { ChoiceCards, Field, Input, Textarea } from '../../../ui/Field'
import { StatusBadge } from '../../../components/StatusBadge'
import { DocumentSheet } from '../../../components/DocumentSheet'
import { AuditTimeline } from '../../../components/AuditTimeline'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { discardDraft, publishDraft, saveDraft } from '../../../api/documents'
import {
  DOCUMENT_KINDS,
  PLACEHOLDERS,
  contextFor,
  draftProblems,
  draftVersion,
  fingerprint,
  nextVersion,
  publishImpact,
  publishedVersion,
  renderSections,
  sampleBooking,
} from '../../../domain/documents'
import { formatDateTime } from '../../../domain/time'
import { liveParams } from '../../../lib/url'
import { documentPermissions } from './permissions'
import { ApiTemplateEditor } from './ApiTemplateEditor'
import { CONNECTED, loadState } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'

const STATUS_WORDS = { published: 'Published', draft: 'Draft', superseded: 'Superseded' }

/**
 * One document template (PRD Screen 31): its versions — published, drafts and
 * the ones it replaced — the draft editor with the placeholders the platform
 * fills in, a live preview on the letterhead against a real booking, and
 * publishing, which says first what it will touch.
 */
export function TemplatePage() {
  const { templateId = '' } = useParams()
  const state = useWorkspace()
  const t = state.documentTemplates.find((x) => x.id === templateId)
  const load = loadState(state, 'documents')
  if (load !== 'ready') return <ModuleLoad state={load} error={state.sync.documents?.error} label="Documents" />
  if (!t) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="book" title="No such document" action={<TextLink to="/documents">Back to documents</TextLink>}>
          The link may be from another workspace.
        </EmptyState>
      </Panel>
    )
  }
  // Connected, the document is the booking service's — one text, edited in its own shape.
  if (CONNECTED) return <ApiTemplateEditor key={`${t.id}-${t.updatedAt ?? ''}`} template={t} state={state} />
  return <TemplateEditor key={`${t.id}-${t.updatedAt ?? ''}`} template={t} state={state} />
}

/**
 * @param {{ template: import('../../../api/store').WorkspaceState['documentTemplates'][number], state: import('../../../api/store').WorkspaceState }} props
 */
function TemplateEditor({ template: t, state }) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const perms = documentPermissions(state.session.role)
  const kind = /** @type {keyof typeof DOCUMENT_KINDS} */ (t.kind)
  const published = publishedVersion(t)
  const draft = draftVersion(t)
  const viewing = t.versions.find((v) => v.version === params.get('v')) ?? draft ?? published ?? t.versions[0]
  const editing = perms.write && viewing?.status === 'draft'

  const [openedAt] = useState(t.updatedAt ?? null)
  const [form, setForm] = useState(() => ({
    title: (draft ?? published)?.title ?? t.name,
    sections: (draft ?? published)?.sections ?? [{ heading: '', body: '' }],
    changeNote: draft?.changeNote ?? '',
  }))
  const [focus, setFocus] = useState(0)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [publishing, setPublishing] = useState(false)
  const [showRaw, setShowRaw] = useState(false)

  const sample = sampleBooking(state, kind)
  const ctx = contextFor(state, sample)
  const shownSections = editing ? form.sections : (viewing?.sections ?? [])
  const shownTitle = editing ? form.title : (viewing?.title ?? t.name)
  const problems = editing ? draftProblems(form.sections, form.title) : []
  const dirty = editing && JSON.stringify({ title: form.title, sections: form.sections, changeNote: form.changeNote }) !== JSON.stringify({ title: draft?.title, sections: draft?.sections, changeNote: draft?.changeNote })

  const pick = (/** @type {string} */ v) => {
    const next = liveParams()
    next.set('v', v)
    setParams(next, { replace: true })
  }
  /** @param {number} i @param {Partial<{ heading: string, body: string }>} patch */
  const setSection = (i, patch) => {
    setForm({ ...form, sections: form.sections.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
    setError(null)
  }
  const move = (/** @type {number} */ i, /** @type {number} */ d) => {
    const next = [...form.sections]
    const [x] = next.splice(i, 1)
    next.splice(i + d, 0, x)
    setForm({ ...form, sections: next })
  }
  const save = () => {
    const r = saveDraft(t.id, form, openedAt)
    if (!r.ok) return setError(r.error)
    toast('Draft saved')
  }
  const start = () => {
    const r = saveDraft(t.id, { title: published?.title ?? t.name, sections: published?.sections ?? [{ heading: 'Section', body: 'Write this section.' }], changeNote: '' })
    if (!r.ok) return toast(r.error)
    // Open the new draft, whichever version was on screen.
    const next = liveParams()
    next.delete('v')
    setParams(next, { replace: true })
    toast('Draft started from the published version')
  }

  return (
    <>
      <Link to="/documents" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Documents
      </Link>
      <PageHeader
        className="mt-4"
        eyebrow={`Document · ${DOCUMENT_KINDS[kind].who}`}
        title={t.name}
        sub={published ? `${published.version} in force since ${formatDateTime(/** @type {string} */ (published.publishedAt), state.workspace.timezone, 'medium')} — ${published.changeNote}` : 'Nothing published yet.'}
        actions={
          perms.write && (
            <>
              {!draft && (
                <Button onClick={start}>
                  <Icon name="plus" size={16} />
                  Start a new version
                </Button>
              )}
              {draft && (
                <Button variant="primary" onClick={() => setPublishing(true)} disabled={dirty}>
                  Publish the draft
                </Button>
              )}
            </>
          )
        }
      />

      <Tabs
        label="Versions"
        className="mb-5"
        value={viewing?.version}
        onChange={pick}
        items={[...t.versions].reverse().map((v) => ({ key: v.version, label: v.status === 'draft' ? 'Draft' : `${v.version} · ${STATUS_WORDS[/** @type {keyof typeof STATUS_WORDS} */ (v.status)]}` }))}
      />

      {viewing?.status === 'superseded' && <Notice className="mb-5">You’re looking at {viewing.version}, which {published?.version ?? 'a later version'} replaced. Bookings and signed copies that use it still show this text.</Notice>}
      {dirty && <Notice tone="warning" className="mb-5">Unsaved changes. Save the draft before publishing.</Notice>}

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 max-[1100px]:grid-cols-1">
        {editing ? (
          <Panel className="mb-0">
            <PanelHead title="Draft" sub="Placeholders in {{double braces}} are filled in from each booking." />
            <PanelBody className="grid gap-4">
              <Field label="Title" required>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </Field>
              <div className="flex flex-wrap gap-1.5" aria-label="Placeholders">
                {Object.entries(PLACEHOLDERS).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    title={label}
                    onClick={() => setSection(focus, { body: `${form.sections[focus]?.body ?? ''}{{${k}}}` })}
                    className="rounded-full border border-field-line bg-white/80 px-2.5 py-1 font-mono text-[11px] text-ink-soft hover:bg-accent-wash"
                  >
                    {`{{${k}}}`}
                  </button>
                ))}
              </div>
              <ol className="grid gap-3">
                {form.sections.map((x, i) => (
                  <li key={i} className="grid gap-2 rounded-[16px] border border-line bg-white/60 p-3.5" onFocus={() => setFocus(i)}>
                    <div className="flex items-end gap-2">
                      <Field label={`Section ${i + 1}`} className="flex-1">
                        <Input value={x.heading} onChange={(e) => setSection(i, { heading: e.target.value })} placeholder="Heading" />
                      </Field>
                      <Button size="small" aria-label={`Move section ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                        ↑
                      </Button>
                      <Button size="small" aria-label={`Move section ${i + 1} down`} disabled={i === form.sections.length - 1} onClick={() => move(i, 1)}>
                        ↓
                      </Button>
                      <Button size="small" variant="danger" aria-label={`Remove section ${i + 1}`} disabled={form.sections.length === 1} onClick={() => setForm({ ...form, sections: form.sections.filter((_, j) => j !== i) })}>
                        Remove
                      </Button>
                    </div>
                    <label>
                      <span className="sr-only">Section {i + 1} text</span>
                      <Textarea value={x.body} onChange={(e) => setSection(i, { body: e.target.value })} rows={4} />
                    </label>
                  </li>
                ))}
              </ol>
              <div>
                <Button size="small" onClick={() => setForm({ ...form, sections: [...form.sections, { heading: '', body: '' }] })}>
                  <Icon name="plus" size={14} />
                  Add section
                </Button>
              </div>
              <Field label="What changed" hint="Shown beside the version, to staff and guests.">
                <Input value={form.changeNote} onChange={(e) => setForm({ ...form, changeNote: e.target.value })} placeholder="e.g. Adds water toys, now that e-foils are offered" />
              </Field>
              {problems.length > 0 && (
                <Notice tone="warning" title="Before this can be published">
                  <ul className="mt-1 grid list-disc gap-0.5 pl-4">
                    {problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </Notice>
              )}
              {error && <Notice tone="critical">{error}</Notice>}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={save} disabled={!dirty}>
                  Save draft
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    const r = discardDraft(t.id)
                    toast(r.ok ? 'Draft discarded' : r.error)
                  }}
                >
                  Discard draft
                </Button>
              </div>
            </PanelBody>
          </Panel>
        ) : (
          <Panel className="mb-0">
            <PanelHead title={viewing ? `${viewing.status === 'draft' ? 'Draft' : viewing.version} · ${STATUS_WORDS[/** @type {keyof typeof STATUS_WORDS} */ (viewing.status)]}` : 'No versions'} sub={viewing?.changeNote} />
            <PanelBody className="grid gap-3 text-[13px]">
              {viewing && (
                <>
                  <p>
                    <StatusBadge status={STATUS_WORDS[/** @type {keyof typeof STATUS_WORDS} */ (viewing.status)]} />
                  </p>
                  <p className="text-ink-soft">
                    Written by {viewing.createdBy} · {formatDateTime(viewing.createdAt, state.workspace.timezone, 'medium')}
                    {viewing.publishedAt && ` · published ${formatDateTime(viewing.publishedAt, state.workspace.timezone, 'medium')}`}
                  </p>
                  <p className="text-ink-soft">
                    Fingerprint <span className="font-mono">{fingerprint(viewing.sections)}</span> — every copy signed on this version carries it.
                  </p>
                  {viewing.status !== 'draft' && <p className="text-muted">A published version can’t be edited. {perms.write ? (draft ? 'Open the draft to make changes.' : 'Start a new version to make changes.') : 'Only the owner changes documents.'}</p>}
                  {viewing.status === 'draft' && !perms.write && <p className="text-muted">Only the owner can edit or publish this draft.</p>}
                </>
              )}
            </PanelBody>
          </Panel>
        )}

        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-muted">{showRaw ? 'With placeholders' : `As ${sample.id} would read it`}</p>
            <Button size="small" onClick={() => setShowRaw(!showRaw)}>
              {showRaw ? 'Fill in from a booking' : 'Show placeholders'}
            </Button>
          </div>
          <DocumentSheet letterhead={state.workspace.letterhead} title={shownTitle} version={viewing?.status === 'draft' ? 'Draft' : (viewing?.version ?? '')} sections={showRaw ? shownSections : renderSections(shownSections, ctx)} />
        </div>
      </div>

      <Panel className="mt-5">
        <PanelHead title="History" />
        <PanelBody>
          <AuditTimeline events={t.audit} timeZone={state.workspace.timezone} />
        </PanelBody>
      </Panel>

      {publishing && draft && (
        <PublishDialog
          template={t}
          state={state}
          changeNote={draft.changeNote}
          onClose={() => setPublishing(false)}
          onDone={(m) => {
            setPublishing(false)
            toast(m)
          }}
        />
      )}
    </>
  )
}

/**
 * Publish the draft, saying first what it will touch.
 *
 * @param {{ template: import('../../../api/store').WorkspaceState['documentTemplates'][number], state: import('../../../api/store').WorkspaceState, changeNote: string, onClose: () => void, onDone: (m: string) => void }} props
 */
function PublishDialog({ template: t, state, changeNote, onClose, onDone }) {
  const kind = /** @type {keyof typeof DOCUMENT_KINDS} */ (t.kind)
  const current = publishedVersion(t)?.version ?? 'v0.9'
  const [major, setMajor] = useState('minor')
  const [note, setNote] = useState(changeNote)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const impact = publishImpact(state, kind)
  const version = nextVersion(current, major === 'major')

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = publishDraft(t.id, { major: major === 'major', changeNote: note })
    if (!r.ok) return setError(r.error)
    onDone(`${t.name} ${'version' in r ? r.version : version} published${'moved' in r && r.moved ? ` · ${r.moved} upcoming booking${r.moved === 1 ? '' : 's'} moved to it` : ''}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Publish ${t.name.toLowerCase()} ${version}?`}
      description={`Replaces ${current}, which stays on record.`}
      footer={
        <>
          <Button onClick={onClose}>Not yet</Button>
          <Button variant="primary" type="submit" form="publish-dialog">
            Publish {version}
          </Button>
        </>
      }
    >
      <form id="publish-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <ChoiceCards
          legend="How big a change is it?"
          name="publish-size"
          value={major}
          onChange={setMajor}
          columns={2}
          options={[
            { value: 'minor', label: `Minor · ${nextVersion(current, false)}`, description: 'Wording, clarity, a small addition.' },
            { value: 'major', label: `Substantial · ${nextVersion(current, true)}`, description: 'New obligations, a new clause guests should notice.' },
          ]}
        />
        <Notice>
          {impact.moves.length
            ? `${impact.moves.length} upcoming booking${impact.moves.length === 1 ? '' : 's'} still waiting to sign move${impact.moves.length === 1 ? 's' : ''} to ${version} — the new text is what they’ll sign.`
            : 'No upcoming booking is waiting to sign this document.'}{' '}
          {impact.keeps.length ? `${impact.keeps.length} already signed keep${impact.keeps.length === 1 ? 's' : ''} ${current}.` : ''} New bookings get {version}.
        </Notice>
        <Field label="What changed" required>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
