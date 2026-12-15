import { useEffect, useRef, useState } from 'react'
import { Notice } from '../../../../../ui/Notice'
import { Button } from '../../../../../ui/Button'
import { Icon } from '../../../../../ui/Icon'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { useToast } from '../../../../../hooks/useToast'
import { CERTIFICATE_WARNING_DAYS, certificateKinds, certificateLabel, certificateState } from '../../../../../domain/yachts'
import { formatCalendarDate } from '../../../../../domain/time'
import { attachCertificateFile, certificateFileUrl, deleteCertificate, loadCertificateFiles, removeCertificateFile } from '../../../../../api/yachts'
import { canStore } from '../../../../../api/source'
import { ReasonDialog } from '../../../../../ui/ReasonDialog'
import { cx } from '../../../../../lib/cx'
import { CertificateDialog } from './CertificateDialog'

/**
 * @typedef {import('./types').YachtRecord['certificates'][number]} Certificate
 * @typedef {{ mode: 'add', kind?: string } | { mode: 'renew' | 'edit', cert: Certificate }} DialogState
 */

/** "1.2 MB", "380 KB". @param {number} bytes */
const size = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** @param {Certificate['expires']} expires @param {ReturnType<typeof certificateState>} st */
function inWords(expires, st) {
  if (st.state === 'missing') return 'Not on file'
  if (!expires) return 'Doesn’t expire'
  if (st.state === 'expired') return `Expired ${formatCalendarDate(expires, 'medium')}`
  if (st.state === 'expiring') return `Expires in ${st.days} day${st.days === 1 ? '' : 's'}`
  return `Valid to ${formatCalendarDate(expires, 'medium')}`
}

/**
 * Documents & certificates (Screen 4, SDD §7.4). Registration, insurance and
 * survey are always listed — a missing one is a visible card, not an absence
 * — then anything else on file. Each card shows the certificate that counts,
 * in words ("Expires in 19 days") beside the badge, 60 days out, and its scan.
 *
 * Certificates are records, saved as they're made: a typo is corrected, a
 * new policy is a renewal — the one it replaces stays underneath as history
 * and stops counting. One recorded by mistake — on the wrong yacht, or twice —
 * can be deleted, its scan with it; a scan alone can be removed too.
 *
 * @param {{ state: import('./types').State, yacht: import('./types').Yacht, record: import('./types').YachtRecord, canEdit: boolean }} props
 */
export function CertificatesTab({ state, yacht, record, canEdit }) {
  const toast = useToast()
  const today = state.workspace.today
  const [dialog, setDialog] = useState(/** @type {DialogState | null} */ (null))
  const [busy, setBusy] = useState(/** @type {string | null} */ (null))
  const [fileTarget, setFileTarget] = useState(/** @type {Certificate | null} */ (null))
  const [deleting, setDeleting] = useState(/** @type {Certificate | null} */ (null))
  const fileInput = useRef(/** @type {HTMLInputElement | null} */ (null))

  // The list doesn't say which certificates have a scan; ask when the tab opens.
  useEffect(() => {
    loadCertificateFiles(record.id)
  }, [record.id])

  const numbered = canStore('certificateNumbers')
  const kinds = certificateKinds(record)
  const problems = kinds.filter(({ required, current }) => {
    const { state: st } = certificateState(current, today)
    return (required && st === 'missing') || (st === 'expired' && (required || current?.mandatory))
  })

  /** @param {Certificate} cert */
  const pickFile = (cert) => {
    setFileTarget(cert)
    fileInput.current?.click()
  }

  /** @param {import('react').ChangeEvent<HTMLInputElement>} event */
  const attach = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !fileTarget) return
    setBusy(fileTarget.id)
    const result = await attachCertificateFile(record.id, fileTarget.id, file)
    setBusy(null)
    toast(result.ok ? `Scan ${fileTarget.file ? 'replaced' : 'attached'}` : result.error)
  }

  /** @param {Certificate} cert @param {string} label */
  const removeFile = async (cert, label) => {
    setBusy(cert.id)
    const result = await removeCertificateFile(record.id, cert.id)
    setBusy(null)
    toast(result.ok ? `${label} scan removed — the certificate stays on file` : result.error)
  }

  /** Opened before the fetch, so the browser treats it as the click's window. @param {Certificate} cert */
  const view = async (cert) => {
    const tab = window.open('', '_blank')
    const result = await certificateFileUrl(cert)
    if (!result.ok) {
      tab?.close()
      return toast(result.error)
    }
    if (tab) tab.location.href = result.url
    else window.location.assign(result.url)
    if (result.revoke) setTimeout(() => URL.revokeObjectURL(result.url), 60000)
  }

  return (
    <>
      {problems.length > 0 && (
        <Notice tone={yacht.status === 'draft' ? 'warning' : 'critical'} title={`${problems.map((k) => k.label).join(', ')} not valid`}>
          {yacht.status === 'draft'
            ? 'Publishing is blocked until registration, insurance and survey are all on file and in date — and no certificate marked mandatory has expired.'
            : `${yacht.name} is still bookable — nothing changes on its own — but it shouldn’t sail until this is fixed.`}
        </Notice>
      )}

      <ul className="grid gap-3">
        {kinds.map(({ kind, label, required, current, history }) => {
          const st = certificateState(current, today)
          const bad = st.state === 'expired' || (st.state === 'missing' && required)
          return (
            <li
              key={kind}
              className={cx(
                'rounded-2xl border bg-white/70 px-4 py-4',
                bad ? 'border-status-critical-fg/30' : st.state === 'expiring' ? 'border-status-warning-fg/30' : 'border-field-line',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">
                  {label}
                  {required ? (
                    <span className="ml-2 text-[11px] font-medium text-muted">Required to publish</span>
                  ) : current?.mandatory ? (
                    <span className="ml-2 text-[11px] font-medium text-muted">Blocks publishing if it expires</span>
                  ) : null}
                </h3>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs text-muted">{inWords(current?.expires ?? null, st)}</span>
                  <StatusBadge status={st.label} />
                </div>
              </div>

              {current ? (
                <>
                  <dl className="mt-3 grid grid-cols-4 gap-3 text-[13px] max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
                    {numbered && (
                      <>
                        <Detail label={kind === 'insurance' ? 'Policy number' : 'Number'} value={current.reference} />
                        <Detail label="Issued by" value={current.issuer} />
                      </>
                    )}
                    <Detail label="Issued" value={current.issuedOn ? formatCalendarDate(current.issuedOn, 'medium') : ''} />
                    <Detail label="Expires" value={current.expires ? formatCalendarDate(current.expires, 'medium') : 'Doesn’t expire'} />
                  </dl>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-soft/70 pt-3 text-[13px]">
                    {current.file === undefined ? (
                      <span className="text-muted">Checking for a scan…</span>
                    ) : current.file ? (
                      <>
                        <Icon name="book" size={15} className="text-muted" />
                        <span className="min-w-0 truncate">
                          {current.file.name} <span className="text-muted">· {size(current.file.size)}</span>
                        </span>
                        <Button size="small" onClick={() => view(current)} aria-label={`View the ${label.toLowerCase()} scan`}>
                          View
                        </Button>
                        {canEdit && (
                          <>
                            <Button size="small" onClick={() => pickFile(current)} disabled={busy === current.id} aria-label={`Replace the ${label.toLowerCase()} scan`}>
                              Replace
                            </Button>
                            <Button size="small" variant="danger" onClick={() => removeFile(current, label)} disabled={busy === current.id} aria-label={`Remove the ${label.toLowerCase()} scan`}>
                              Remove scan
                            </Button>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="text-muted">No scan on file.</span>
                        {canEdit && (
                          <Button size="small" onClick={() => pickFile(current)} disabled={busy === current.id} aria-label={`Attach a scan of the ${label.toLowerCase()}`}>
                            <Icon name="upload" size={14} />
                            Attach a scan
                          </Button>
                        )}
                      </>
                    )}
                    {busy === current.id && <span className="text-xs text-muted">Saving…</span>}
                    {canEdit && (
                      <span className="ml-auto flex gap-1.5">
                        <Button size="small" onClick={() => setDialog({ mode: 'edit', cert: current })} aria-label={`Correct the ${label.toLowerCase()}`}>
                          Correct
                        </Button>
                        <Button size="small" onClick={() => setDialog({ mode: 'renew', cert: current })} aria-label={`Renew the ${label.toLowerCase()}`}>
                          Renew
                        </Button>
                        <Button size="small" variant="danger" onClick={() => setDeleting(current)} aria-label={`Delete the ${label.toLowerCase()}`}>
                          Delete
                        </Button>
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] text-muted">Nothing on file yet.</p>
                  {canEdit && (
                    <Button size="small" variant="primary" onClick={() => setDialog({ mode: 'add', kind })}>
                      <Icon name="plus" size={14} />
                      Add {label.toLowerCase()}
                    </Button>
                  )}
                </div>
              )}

              {history.length > 0 && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-medium text-ink-soft">Earlier · {history.length}</summary>
                  <ul className="mt-2 grid gap-1.5 text-xs text-muted">
                    {history.map((c) => (
                      <li key={c.id}>
                        {numbered && `${c.reference || 'No number'}${c.issuer ? ` · ${c.issuer}` : ''} · `}
                        {!numbered && c.issuedOn && `issued ${formatCalendarDate(c.issuedOn, 'medium')} · `}
                        {c.expires ? `to ${formatCalendarDate(c.expires, 'medium')}` : 'no expiry'} · replaced
                        {canEdit && (
                          <button type="button" className="ml-2 font-medium text-status-critical-fg hover:underline" onClick={() => setDeleting(c)}>
                            Delete
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          )
        })}
      </ul>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setDialog({ mode: 'add' })}>
            <Icon name="plus" size={15} />
            Add another certificate
          </Button>
          <p className="text-xs text-muted">Warnings start {CERTIFICATE_WARNING_DAYS} days before expiry.</p>
        </div>
      )}

      <input ref={fileInput} type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={attach} tabIndex={-1} aria-hidden="true" />

      {deleting && (
        <ReasonDialog
          title={`Delete this ${certificateLabel(deleting.kind).toLowerCase()}?`}
          description={[numbered && (deleting.reference || 'No number'), deleting.issuer, deleting.expires ? `to ${formatCalendarDate(deleting.expires, 'medium')}` : ''].filter(Boolean).join(' · ')}
          notice={`For a certificate recorded by mistake — on the wrong yacht, or twice. It goes for good${deleting.file ? ', with its scan' : ''}. An expired one isn’t a mistake: renew it instead, and it stays as history.`}
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete certificate"
          confirmVariant="destructive"
          onConfirm={() => deleteCertificate(record.id, deleting.id)}
          onClose={() => setDeleting(null)}
          onDone={() => {
            toast(`${certificateLabel(deleting.kind)} deleted`)
            setDeleting(null)
          }}
        />
      )}

      {dialog && (
        <CertificateDialog
          yacht={record}
          state={dialog}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null)
            toast(message)
          }}
        />
      )}
    </>
  )
}

/** @param {{ label: string, value: string }} props */
function Detail({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 truncate font-medium text-ink">{value || '—'}</dd>
    </div>
  )
}
