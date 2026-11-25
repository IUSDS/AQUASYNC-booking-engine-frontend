import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { ChoiceCards, Field, Input, Textarea } from '../../../ui/Field'
import { Notice } from '../../../ui/Notice'
import { useToast } from '../../../hooks/useToast'
import { DOCUMENT_KINDS } from '../../../domain/documents'
import { createApiDocument } from '../../../api/documents'

/** Where each kind of document starts — enough to edit, with the fields the booking service fills in. */
const STARTERS = {
  agreement:
    'I, {{customer_name}}, agree to the terms of my charter aboard {{yacht_name}} on {{starts_at_local}} (booking {{reference}}) for a party of {{party_size}}.',
  waiver:
    'I, {{customer_name}}, understand that a trip aboard {{yacht_name}} on {{starts_at_local}} carries risks, and I take part of my own free will.',
  briefing:
    'Before {{tour_type_name}} aboard {{yacht_name}} on {{starts_at_local}}, the captain will brief every guest on life jackets, the safety equipment and what to do in an emergency.',
}

/** "Charter agreement" → "CHARTER_AGREEMENT". @param {string} name */
const codeFor = (name) =>
  name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64)

/**
 * Start a document on the booking service, connected: what kind it is, its
 * name and code, and the text it starts from. It's saved as a draft — nothing
 * is issued until it's published and a tour type asks for it.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState, onClose: () => void }} props
 */
export function NewDocumentDialog({ state, onClose }) {
  const toast = useToast()
  const navigate = useNavigate()
  const taken = new Set(state.documentTemplates.map((t) => t.kind))
  const first = /** @type {keyof typeof DOCUMENT_KINDS} */ (Object.keys(DOCUMENT_KINDS).find((k) => !taken.has(k)) ?? 'agreement')
  const [form, setForm] = useState({ kind: first, name: DOCUMENT_KINDS[first].label, code: '', body: STARTERS[first] })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof form>} */ patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }
  const code = form.code.trim() || codeFor(form.name)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await createApiDocument({ code, kind: form.kind, name: form.name, body: form.body, letterhead: '', signatureBlock: '' })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    toast(`${form.name.trim()} started as a draft`)
    navigate(`/documents/templates/${result.id}`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title="New document"
      description="It starts as a draft. Nothing is sent to a guest until it’s published and a tour type asks for it."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="new-document" disabled={busy}>
            {busy ? 'Creating…' : 'Create draft'}
          </Button>
        </>
      }
    >
      <form id="new-document" onSubmit={submit} className="grid gap-4">
        <ChoiceCards
          legend="What it is"
          name="document-kind"
          columns={3}
          value={form.kind}
          onChange={(v) => {
            const kind = /** @type {keyof typeof DOCUMENT_KINDS} */ (v)
            set({ kind, name: DOCUMENT_KINDS[kind].label, body: STARTERS[kind] })
          }}
          options={Object.entries(DOCUMENT_KINDS).map(([value, k]) => ({ value, label: k.label, description: k.who }))}
        />
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Name" required hint="What guests see at the top of it.">
            <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Code" hint="How the booking service keeps its versions together. It can’t change later.">
            <Input value={form.code} placeholder={codeFor(form.name)} autoCapitalize="characters" onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
          </Field>
        </div>
        <Field label="Text" required hint="Change it on the next page — this is where it starts.">
          <Textarea value={form.body} rows={5} onChange={(e) => set({ body: e.target.value })} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
