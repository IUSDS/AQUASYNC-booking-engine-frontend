import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Modal } from '../../../ui/Modal'
import { Field, Input, Textarea } from '../../../ui/Field'
import { useToast } from '../../../hooks/useToast'
import { DOCUMENT_KINDS, MERGE_FIELDS, apiDraftProblems, draftVersion, mergeFieldsIn, publishedVersion, renderApiDocument, sampleMergeValues } from '../../../domain/documents'
import { formatCalendarDate } from '../../../domain/time'
import { lookup } from '../../../domain/bookings'
import { discardApiDraft, publishApiDraft, saveApiDraft } from '../../../api/documents'
import { liveParams } from '../../../lib/url'
import { cx } from '../../../lib/cx'
import { documentPermissions } from './permissions'

const STATUS_WORDS = { published: 'Published', draft: 'Draft', superseded: 'Superseded' }

/**
 * One document on the booking service, connected (the user's choice: edit it
 * in the API's own shape). What's written here — letterhead, text and
 * signature block, with the fields the booking service fills in — is exactly
 * what a guest signs. A published version isn't edited: a new version starts
 * from it as a draft, and publishing that moves every tour type onto it.
 *
 * @param {{ template: import('../../../api/store').WorkspaceState['documentTemplates'][number], state: import('../../../api/store').WorkspaceState }} props
 */
export function ApiTemplateEditor({ template: t, state }) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const perms = documentPermissions(state.session.role)
  const kind = /** @type {keyof typeof DOCUMENT_KINDS} */ (t.kind)
  const published = /** @type {any} */ (publishedVersion(t))
  const draft = /** @type {any} */ (draftVersion(t))
  const versions = /** @type {any[]} */ ([...t.versions].reverse())
  const viewing = versions.find((v) => v.version === params.get('v')) ?? draft ?? published ?? versions[0]
  const editing = perms.write && viewing?.status === 'draft'
  const source = draft ?? published

  const [form, setForm] = useState(() => ({
    name: source?.title ?? t.name,
    letterhead: source?.letterhead ?? '',
    body: source?.body ?? '',
    signatureBlock: source?.signatureBlock ?? '',
  }))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const set = (/** @type {Partial<typeof form>} */ patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }

  const shown = editing ? form : { name: viewing?.title ?? t.name, letterhead: viewing?.letterhead ?? '', body: viewing?.body ?? '', signatureBlock: viewing?.signatureBlock ?? '' }
  const problems = editing ? apiDraftProblems(form) : []
  const dirty = editing && JSON.stringify(form) !== JSON.stringify({ name: draft.title, letterhead: draft.letterhead, body: draft.body, signatureBlock: draft.signatureBlock })
  const used = mergeFieldsIn(`${shown.letterhead}\n${shown.body}\n${shown.signatureBlock}`)
  const asking = state.documentLinks.filter((l) => l.code === t.id && l.status === 'active')
  const tourTypes = [...new Set(asking.map((l) => lookup(state).experiences.get(l.tourTypeId)?.name ?? l.tourTypeId))]

  const pick = (/** @type {string} */ v) => {
    const next = liveParams()
    next.set('v', v)
    setParams(next, { replace: true })
  }
  const run = async (/** @type {() => Promise<import('../../../api/audit').Result>} */ act, /** @type {string} */ done) => {
    setBusy(true)
    const r = await act()
    setBusy(false)
    if (!r.ok) return setError(r.error)
    const next = liveParams()
    next.delete('v')
    setParams(next, { replace: true })
    toast(done)
  }

  return (
    <>
      <Link to="/documents" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Documents
      </Link>
      <PageHeader
        className="mt-4"
        eyebrow={`Document · ${DOCUMENT_KINDS[kind].label} · ${/** @type {any} */ (t).code}`}
        title={t.name}
        sub={
          published
            ? `${published.version} in force since ${formatCalendarDate((published.publishedAt ?? '').slice(0, 10), 'medium')} · asked for by ${tourTypes.length ? tourTypes.join(', ') : 'no tour type yet'}`
            : 'Nothing published yet — publish it before a tour type can ask for it.'
        }
        actions={
          perms.write && (
            <>
              {!draft && published && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => saveApiDraft(t.id, { name: published.title, letterhead: published.letterhead, body: published.body, signatureBlock: published.signatureBlock }),
                      `Draft started from ${published.version}`,
                    )
                  }
                >
                  Start a new version
                </Button>
              )}
              {draft && (
                <Button variant="primary" onClick={() => setPublishing(true)} disabled={dirty || busy || problems.length > 0} title={dirty ? 'Save the draft first' : undefined}>
                  Publish {draft.version}
                </Button>
              )}
            </>
          )
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Versions">
        {versions.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={v.id === viewing?.id}
            onClick={() => pick(v.version)}
            className={cx(
              'flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] transition-colors',
              v.id === viewing?.id ? 'border-accent bg-accent-wash/60 text-ink' : 'border-field-line bg-white text-muted hover:text-ink',
            )}
          >
            <span className="font-semibold">{v.version}</span>
            {STATUS_WORDS[/** @type {keyof typeof STATUS_WORDS} */ (v.status)]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 max-[1100px]:grid-cols-1">
        <Panel className="mb-0">
          <PanelHead
            title={editing ? `Draft ${draft.version}` : `${viewing?.version ?? ''} · ${STATUS_WORDS[/** @type {keyof typeof STATUS_WORDS} */ (viewing?.status ?? 'draft')]}`}
            sub={editing ? 'What a guest signs: the letterhead, the text, then the signature block.' : 'A published version isn’t edited — start a new version from it.'}
          />
          <PanelBody className="grid gap-4 max-[600px]:px-4">
            {editing ? (
              <>
                <Field label="Name" required>
                  <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
                </Field>
                <Field label="Letterhead" hint="Optional — your company’s name and address, at the top.">
                  <Textarea value={form.letterhead} rows={2} onChange={(e) => set({ letterhead: e.target.value })} />
                </Field>
                <Field label="Text" required>
                  <Textarea value={form.body} rows={14} onChange={(e) => set({ body: e.target.value })} />
                </Field>
                <Field label="Signature block" hint="Optional — what the guest agrees to by signing.">
                  <Textarea value={form.signatureBlock} rows={2} onChange={(e) => set({ signatureBlock: e.target.value })} />
                </Field>
                {problems.length > 0 && (
                  <Notice tone="warning">
                    <ul className="grid gap-0.5">
                      {problems.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </Notice>
                )}
                {error && <Notice tone="critical">{error}</Notice>}
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" disabled={!dirty || busy || problems.length > 0} onClick={() => run(() => saveApiDraft(t.id, form), 'Draft saved')}>
                    Save draft
                  </Button>
                  <Button variant="danger" disabled={busy} onClick={() => run(() => discardApiDraft(t.id), `Draft ${draft.version} discarded`)}>
                    Discard draft
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-[13px] whitespace-pre-wrap text-ink-soft">{[shown.letterhead, shown.body, shown.signatureBlock].filter((x) => x.trim()).join('\n\n')}</p>
                {viewing?.inUse && <p className="text-xs text-muted">Issued to guests — its wording is fixed on the booking service.</p>}
                {error && <Notice tone="critical">{error}</Notice>}
              </>
            )}
          </PanelBody>
        </Panel>

        <div className="grid gap-5">
          <Panel className="mb-0">
            <PanelHead title="What the guest sees" sub="Filled in with an example booking." />
            <PanelBody className="max-[600px]:px-4">
              <div className="rounded-2xl bg-white px-6 py-5 text-[13px] leading-relaxed whitespace-pre-wrap text-ink shadow-[inset_0_0_0_1px_#e1e7ef]">
                {renderApiDocument(shown, sampleMergeValues(state)) || <span className="text-muted">Nothing written yet.</span>}
              </div>
            </PanelBody>
          </Panel>
          <Panel className="mb-0">
            <PanelHead title="Fields the booking service fills in" sub="Type them as {{customer_name}}. A field a booking has no value for stops that document being sent for it." />
            <PanelBody className="max-[600px]:px-4">
              <ul className="grid gap-1.5 text-[13px]">
                {Object.entries(MERGE_FIELDS)
                  .filter(([k]) => !k.includes('.'))
                  .map(([k, label]) => (
                    <li key={k} className="flex flex-wrap justify-between gap-x-4">
                      <code className={cx('rounded px-1.5 py-0.5 text-xs', used.includes(k) ? 'bg-accent-wash text-accent' : 'bg-[#f1f4f8] text-ink-soft')}>{`{{${k}}}`}</code>
                      <span className="text-muted">{label}</span>
                    </li>
                  ))}
              </ul>
            </PanelBody>
          </Panel>
        </div>
      </div>

      {publishing && draft && (
        <Modal
          open
          onClose={() => setPublishing(false)}
          title={`Publish ${draft.version} of ${t.name}?`}
          description={DOCUMENT_KINDS[kind].who}
          footer={
            <>
              <Button onClick={() => setPublishing(false)}>Not yet</Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  const r = await publishApiDraft(t.id)
                  setBusy(false)
                  if (!r.ok) return setError(r.error)
                  setPublishing(false)
                  toast(`${t.name} ${draft.version} published${r.moved ? ` · ${r.moved} tour type${r.moved === 1 ? '' : 's'} moved to it` : ''}${r.warning ? ` · ${r.warning}` : ''}`)
                }}
              >
                Publish {draft.version}
              </Button>
            </>
          }
        >
          <div className="grid gap-3 text-[13px] leading-relaxed text-ink-soft">
            <p>
              {tourTypes.length
                ? `${tourTypes.join(', ')} ${tourTypes.length === 1 ? 'asks' : 'ask'} for this document, and will send ${draft.version} on new bookings.`
                : 'No tour type asks for it yet — tick it under By tour type once it’s published.'}{' '}
              Guests who already have {published ? published.version : 'an earlier version'} keep the text they were sent.
            </p>
            {published && <p>{published.version} is archived once every tour type has moved.</p>}
            {error && <Notice tone="critical">{error}</Notice>}
          </div>
        </Modal>
      )}
    </>
  )
}
