import { useState } from 'react'
import { Modal } from '../../../../../ui/Modal'
import { Button } from '../../../../../ui/Button'
import { Checkbox, Field, Input, Select } from '../../../../../ui/Field'
import { Notice } from '../../../../../ui/Notice'
import { CERTIFICATE_KINDS, certificateLabel } from '../../../../../domain/yachts'
import { addCertificate, updateCertificate } from '../../../../../api/yachts'
import { canStore, uploadLimit } from '../../../../../api/source'

/** Kinds the console names; anything else is the operator's own. */
const OTHER = '__other'

/**
 * Add, renew or correct one certificate (SDD §7.4).
 *
 * A renewal is a new certificate — the one on file stays as history and
 * stops counting — so it starts from the issuer and nothing else. A
 * correction is for a typo or a wrong date. Mandatory means an expired copy
 * blocks publishing; the three the PRD requires always are.
 *
 * @param {{
 *   yacht: import('./types').YachtRecord,
 *   state: import('./CertificatesTab').DialogState,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function CertificateDialog({ yacht, state: d, onClose, onDone }) {
  const cert = d.mode === 'add' ? null : d.cert
  const fixedKind = d.mode === 'add' ? (d.kind ?? null) : d.cert.kind
  const [kind, setKind] = useState(fixedKind ?? '')
  const [otherKind, setOtherKind] = useState('')
  const [reference, setReference] = useState(d.mode === 'edit' ? d.cert.reference : '')
  const [issuer, setIssuer] = useState(cert?.issuer ?? '')
  const [issuedOn, setIssuedOn] = useState(d.mode === 'edit' ? (d.cert.issuedOn ?? '') : '')
  const [expires, setExpires] = useState(d.mode === 'edit' ? (d.cert.expires ?? '') : '')
  const [file, setFile] = useState(/** @type {File | null} */ (null))
  const known = CERTIFICATE_KINDS[/** @type {keyof typeof CERTIFICATE_KINDS} */ (kind)]
  const [mandatory, setMandatory] = useState(cert?.mandatory ?? Boolean(known?.mandatory))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  const chosen = kind === OTHER ? otherKind : kind
  const label = chosen ? certificateLabel(chosen) : 'certificate'
  const required = Boolean(known?.mandatory)
  const title = d.mode === 'renew' ? `Renew ${label.toLowerCase()}` : d.mode === 'edit' ? `Correct ${label.toLowerCase()}` : fixedKind ? `Add ${label.toLowerCase()}` : 'Add a certificate'

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    const input = { kind: chosen, reference, issuer, mandatory: required || mandatory, issuedOn, expires }
    setBusy(true)
    const result = d.mode === 'edit' ? await updateCertificate(yacht.id, d.cert.id, input) : await addCertificate(yacht.id, input, file)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(d.mode === 'renew' ? `${label} renewed` : d.mode === 'edit' ? `${label} corrected` : `${label} added`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={
        d.mode === 'renew'
          ? 'Record the new certificate. The one on file stays underneath as history and stops counting.'
          : d.mode === 'edit'
            ? 'For a typo or a wrong date. A new policy or certificate is a renewal, not a correction.'
            : undefined
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="certificate" disabled={busy}>
            {busy ? 'Saving…' : d.mode === 'renew' ? 'Record renewal' : d.mode === 'edit' ? 'Save correction' : 'Add certificate'}
          </Button>
        </>
      }
    >
      <form id="certificate" onSubmit={submit} className="grid gap-4">
        {!fixedKind && (
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <Field label="What it is" required>
              <Select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value)
                  setMandatory(Boolean(CERTIFICATE_KINDS[/** @type {keyof typeof CERTIFICATE_KINDS} */ (e.target.value)]?.mandatory))
                }}
              >
                <option value="">Choose…</option>
                {Object.entries(CERTIFICATE_KINDS).map(([value, m]) => (
                  <option key={value} value={value}>
                    {m.label}
                  </option>
                ))}
                <option value={OTHER}>Something else…</option>
              </Select>
            </Field>
            {kind === OTHER && (
              <Field label="Called" required>
                <Input value={otherKind} onChange={(e) => setOtherKind(e.target.value)} placeholder="e.g. Flag state certificate" maxLength={64} />
              </Field>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {canStore('certificateNumbers') && (
            <>
              <Field label={chosen === 'insurance' ? 'Policy number' : 'Certificate number'}>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={128} autoComplete="off" spellCheck={false} />
              </Field>
              <Field label="Issued by">
                <Input value={issuer} onChange={(e) => setIssuer(e.target.value)} maxLength={255} />
              </Field>
            </>
          )}
          <Field label="Issued on">
            <Input type="date" value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} />
          </Field>
          <Field label="Expires on" hint="Leave blank if it doesn’t expire.">
            <Input type="date" value={expires} min={issuedOn || undefined} onChange={(e) => setExpires(e.target.value)} />
          </Field>
        </div>
        {required ? (
          <p className="text-xs text-muted">{label} is required to publish — an expired one blocks it.</p>
        ) : (
          <Checkbox label="Mandatory" description="An expired copy blocks publishing." checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />
        )}
        {d.mode !== 'edit' && (
          <Field label="Scan" hint={`PDF, JPEG or PNG, up to ${uploadLimit(25)} MB. Optional — it can be attached later.`}>
            <Input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="py-2" />
          </Field>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
