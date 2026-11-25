import { useEffect, useState } from 'react'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Modal } from '../../../../ui/Modal'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Field, Input } from '../../../../ui/Field'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { DOCUMENT_STATE } from '../../../../domain/status'
import { SIGNED_VIA } from '../../../../domain/documents'
import { isClosed } from '../../../../domain/bookings'
import { formatDateTime } from '../../../../domain/time'
import { useToast } from '../../../../hooks/useToast'
import { declineDocument, documentText, signAtDock, signingLink, voidDocument } from '../../../../api/liveBookings'
import { listJoin } from '../../../../lib/text'

/**
 * Documents tab, connected (PRD §11.3 Screen 20): what the booking service
 * issued for this booking — one of each its tour type asks for, signed once
 * for the party — and the gate it puts on confirming. A guest signs from the
 * link the operator shares, or in front of staff; a signed copy is fixed and
 * can only be read.
 *
 * @param {import('./types').TabProps} props
 */
export function ApiDocumentsTab({ booking, perms }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {{ kind: 'sign' | 'decline' | 'void' | 'text', id: string } | null} */ (null))
  const [busy, setBusy] = useState(/** @type {string | null} */ (null))
  const tz = booking.timezone
  const docs = booking.documents
  const gate = booking.api?.documents ?? null
  const editable = perms.operate && !isClosed(booking)
  const signed = docs.filter((d) => d.status === 'signed').length
  const current = dialog ? docs.find((d) => d.id === dialog.id) : null
  const close = () => setDialog(null)
  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }

  /** @param {string} id */
  const copyLink = async (id) => {
    setBusy(id)
    const r = await signingLink(booking.id, id)
    setBusy(null)
    if (!r.ok) return toast(r.error)
    try {
      await navigator.clipboard.writeText(/** @type {string} */ (r.url))
      toast('Signing link copied — send it to the guest')
    } catch {
      toast(/** @type {string} */ (r.url))
    }
  }

  return (
    <>
      {booking.status === 'held' && gate?.confirmation && !gate.confirmation.allowed && (
        <Notice tone="warning" className="mb-5" title="Confirming waits for these">
          {gate.confirmation.outstanding?.length
            ? `${listJoin(gate.confirmation.outstanding.map((/** @type {any} */ d) => d.name ?? d.template_code))} ${gate.confirmation.outstanding.length === 1 ? 'has' : 'have'} to be signed before ${booking.id} can be confirmed.`
            : gate.confirmation.detail}
        </Notice>
      )}
      <Panel>
        <PanelHead
          title="Documents"
          sub={
            gate === null
              ? 'Reading the documents…'
              : docs.length
                ? `${signed} of ${docs.filter((d) => d.status !== 'voided').length} signed. A guest signs from a link you send, or here in front of you.`
                : 'Nothing to sign — the tour type asks for no documents.'
          }
        />
        {docs.length ? (
          <Table label="Documents">
            <thead>
              <tr>
                <Th>Document</Th>
                <Th>Status</Th>
                <Th>Signed</Th>
                {editable && (
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <span className="font-medium">{d.name}</span>
                    <CellSub>
                      {[d.version, d.api?.beforeConfirmation ? 'needed before confirming' : d.api?.required ? 'required' : 'optional'].filter(Boolean).join(' · ')}
                    </CellSub>
                    <button type="button" onClick={() => setDialog({ kind: 'text', id: d.id })} className="mt-1 text-xs font-semibold text-accent hover:underline">
                      {d.status === 'signed' ? 'View signed copy' : 'View the text'}
                    </button>
                  </Td>
                  <Td>
                    <StatusBadge status={DOCUMENT_STATE[/** @type {keyof typeof DOCUMENT_STATE} */ (d.status)] ?? d.status} />
                    {d.status === 'declined' && d.api?.declineReason && <CellSub>“{d.api.declineReason}”</CellSub>}
                  </Td>
                  <Td className="text-ink-soft">
                    {d.signedAt ? (
                      <>
                        {d.signedBy} · {formatDateTime(d.signedAt, tz, 'medium')}
                        <CellSub>{d.signedVia === 'dock' ? 'Signed in front of staff' : 'Signed from the link'}</CellSub>
                      </>
                    ) : d.status === 'declined' && d.api?.declinedAt ? (
                      `Declined ${formatDateTime(d.api.declinedAt, tz, 'medium')}`
                    ) : (
                      '—'
                    )}
                  </Td>
                  {editable && (
                    <Td align="right" className="whitespace-nowrap">
                      <span className="inline-flex flex-wrap justify-end gap-2">
                        {d.status === 'awaiting' && (
                          <>
                            <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'sign', id: d.id })}>
                              Sign here
                            </Button>
                            <Button size="small" disabled={busy === d.id} onClick={() => copyLink(d.id)}>
                              {busy === d.id ? 'Getting link…' : 'Copy signing link'}
                            </Button>
                            <Button size="small" onClick={() => setDialog({ kind: 'decline', id: d.id })}>
                              Declined
                            </Button>
                          </>
                        )}
                        {d.status !== 'voided' && (
                          <Button size="small" onClick={() => setDialog({ kind: 'void', id: d.id })}>
                            Void
                          </Button>
                        )}
                      </span>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          gate !== null && (
            <EmptyState icon="book" title="No documents on this booking">
              Link documents to the tour type in Documents, and new bookings are issued them.
            </EmptyState>
          )
        )}
      </Panel>

      {dialog?.kind === 'sign' && current && <SignDialog booking={booking} document={current} onClose={close} onDone={done} />}
      {dialog?.kind === 'decline' && current && (
        <ReasonDialog
          title={`${booking.contact?.name || 'The guest'} won’t sign?`}
          notice={current.api?.beforeConfirmation ? `${booking.id} can’t be confirmed while the ${current.name} is declined. Void it to issue it again.` : `The ${current.name} is recorded as declined.`}
          tone="warning"
          label="What did they say?"
          confirmLabel="Record as declined"
          onConfirm={(reason) => declineDocument(booking.id, current.id, { reason })}
          onClose={close}
          onDone={() => done(`${current.name} recorded as declined`)}
        />
      )}
      {dialog?.kind === 'void' && current && (
        <ReasonDialog
          title={`Void the ${current.name}?`}
          notice={
            booking.status === 'held'
              ? 'Its signing link stops working. Confirming the booking issues it again.'
              : 'Its signing link stops working. The booking service only issues a document again while a booking is on hold, so this booking won’t get a new one.'
          }
          tone="warning"
          label="Why?"
          confirmLabel="Void it"
          confirmVariant="destructive"
          onConfirm={(reason) => voidDocument(booking.id, current.id, { reason })}
          onClose={close}
          onDone={() => done(`${current.name} voided`)}
        />
      )}
      {dialog?.kind === 'text' && current && <TextDialog booking={booking} document={current} onClose={close} />}
    </>
  )
}

/**
 * The guest signs in front of staff. Their name is what the signature says.
 *
 * @param {{ booking: import('./types').TabProps['booking'], document: import('./types').TabProps['booking']['documents'][number], onClose: () => void, onDone: (message: string) => void }} props
 */
function SignDialog({ booking, document, onClose, onDone }) {
  const [name, setName] = useState(booking.contact?.name ?? '')
  const [email, setEmail] = useState(booking.contact?.email ?? '')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const r = await signAtDock(booking.id, document.id, { name, email })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onDone(`${document.name} signed by ${name.trim()}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Sign the ${document.name}`}
      description="For a guest signing in front of you. Let them read it first — your name is kept as the witness."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="sign-document" disabled={busy}>
            {busy ? 'Signing…' : 'Record signature'}
          </Button>
        </>
      }
    >
      <form id="sign-document" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Signed by" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Their email" hint="Optional — kept with the signature.">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * What the booking service kept of a signature, for when it's questioned:
 * who signed, when and how, from where and in what browser, the version of
 * the wording, and the fingerprint of exactly what was signed.
 *
 * @param {{ doc: any, timezone: string }} props
 */
function Evidence({ doc, timezone }) {
  const e = doc.api?.evidence ?? {}
  const rows = /** @type {[string, string][]} */ (
    [
      ['Signed by', doc.signedBy],
      ['When', doc.signedAt ? formatDateTime(doc.signedAt, timezone, 'medium') : ''],
      ['How', SIGNED_VIA[/** @type {keyof typeof SIGNED_VIA} */ (doc.signedVia)] ?? ''],
      ['From address', e.ip ?? ''],
      ['Browser', e.browser ?? ''],
      ['Wording version', e.templateVersion ? `v${String(e.templateVersion).replace(/^v/, '')}` : ''],
      ['Fingerprint', e.contentHash ?? ''],
    ].filter(([, v]) => Boolean(v))
  )
  return (
    <section className="mt-4" aria-labelledby="evidence-heading">
      <h3 id="evidence-heading" className="text-[13px] font-semibold text-ink-soft">
        Signature record
      </h3>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="break-all">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/**
 * A document as it was issued for this booking, its merge fields filled.
 *
 * @param {{ booking: import('./types').TabProps['booking'], document: import('./types').TabProps['booking']['documents'][number], onClose: () => void }} props
 */
function TextDialog({ booking, document, onClose }) {
  const [text, setText] = useState(/** @type {{ ok: true, body: string, verified: boolean | null, doc: any } | { ok: false, error: string } | null} */ (null))
  useEffect(() => {
    let live = true
    documentText(booking.id, document.id).then((r) => {
      if (live) setText(r.ok ? { ok: true, body: r.body ?? '', verified: r.document?.api.verified ?? null, doc: r.document ?? null } : r)
    })
    return () => {
      live = false
    }
  }, [booking.id, document.id])

  return (
    <Modal open size="wide" onClose={onClose} title={document.name} description={`${document.version} · as issued for ${booking.id}`} footer={<Button onClick={onClose}>Close</Button>}>
      {text === null ? (
        <p className="text-sm text-muted">Reading the document…</p>
      ) : text.ok ? (
        <>
          {text.verified === false && (
            <Notice tone="critical" className="mb-4">
              This copy doesn’t match what was signed — its wording changed after signing.
            </Notice>
          )}
          <div className="max-h-[60vh] overflow-auto rounded-[14px] bg-row-hover px-5 py-4 text-sm leading-relaxed whitespace-pre-line">{text.body || 'This document has no wording.'}</div>
          {text.doc?.status === 'signed' && <Evidence doc={text.doc} timezone={booking.timezone} />}
        </>
      ) : (
        <Notice tone="critical">{text.error}</Notice>
      )}
    </Modal>
  )
}
