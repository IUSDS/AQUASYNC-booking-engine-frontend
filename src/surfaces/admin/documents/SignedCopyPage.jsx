import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Panel } from '../../../ui/Panel'
import { EmptyState } from '../../../ui/EmptyState'
import { TextLink } from '../../../ui/TextLink'
import { DocumentSheet } from '../../../components/DocumentSheet'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { DOCUMENT_KINDS, SIGNED_VIA, fingerprint, signedCopy } from '../../../domain/documents'
import { formatDateTime } from '../../../domain/time'

/**
 * A signed copy (PRD Screen 31 "signed instances are immutable"): the
 * document exactly as it was signed — the version it was signed on, its text
 * with the booking's details, who signed, when and how, and the version's
 * fingerprint. Read-only, printable.
 */
export function SignedCopyPage() {
  const { bookingId = '', docKey = '' } = useParams()
  const state = useWorkspace()
  const copy = signedCopy(state, bookingId, docKey)

  if (!copy || !copy.version) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="book" title="No such document" action={<TextLink to="/documents/signed">Back to signed copies</TextLink>}>
          The booking or the guest may have changed.
        </EmptyState>
      </Panel>
    )
  }
  const tz = state.workspace.timezone
  const v = copy.version

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={`/bookings/${copy.booking.id}/documents`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
          <span aria-hidden="true">‹</span> {copy.booking.id} documents
        </Link>
        <Button onClick={() => window.print()} disabled={!copy.signed}>
          <Icon name="download" size={16} />
          Print copy
        </Button>
      </div>
      {!copy.signed && (
        <Notice tone="warning" className="mb-5 print:hidden">
          Not signed yet. This is the {DOCUMENT_KINDS[copy.kind].label.toLowerCase()} {copy.signer} will sign — {v.version}.
        </Notice>
      )}
      <div className="mx-auto max-w-[860px]">
        <DocumentSheet letterhead={state.workspace.letterhead} title={v.title} version={v.version} sections={copy.sections}>
          <section className="mt-8 rounded-[14px] border border-ink/70 px-5 py-4 text-[13px] print:rounded-none">
            <h2 className="font-semibold">{copy.signed ? 'Signed' : 'Awaiting signature'}</h2>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 max-[600px]:grid-cols-1">
              <div>
                <dt className="text-xs text-muted print:text-black">Signed by</dt>
                <dd className="font-display text-[18px] italic">{copy.signed ? copy.signer : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted print:text-black">When</dt>
                <dd>{copy.signed && copy.signedAt ? formatDateTime(copy.signedAt, tz, 'medium') : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted print:text-black">How</dt>
                <dd>{copy.signed ? (SIGNED_VIA[/** @type {keyof typeof SIGNED_VIA} */ (copy.via)] ?? copy.via) : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted print:text-black">Booking · version · fingerprint</dt>
                <dd>
                  {copy.booking.id} · {v.version} · <span className="font-mono">{fingerprint(v.sections)}</span>
                </dd>
              </div>
            </dl>
          </section>
        </DocumentSheet>
      </div>
    </>
  )
}
