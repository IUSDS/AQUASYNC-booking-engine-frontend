import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { EmptyState } from '../../ui/EmptyState'
import { Icon } from '../../ui/Icon'
import { Checkbox, Field, Input } from '../../ui/Field'
import { DocumentSheet } from '../../components/DocumentSheet'
import { useToast } from '../../hooks/useToast'
import { signMyDocument } from '../../api/portal'
import { contactOf } from '../../domain/bookings'
import { contextFor, renderSections, signedCopy } from '../../domain/documents'
import { formatDateTime } from '../../domain/time'
import { SignaturePad } from './SignaturePad'
import { signedCopyFile } from './download'
import { usePortal } from './usePortal'

/**
 * Document signing (Screen 4): the document on the company's letterhead, a
 * signature box, and a time stamp. Once signed it can't be changed — it shows
 * who signed and when, with a copy to download.
 */
export function PortalSignPage() {
  const { bookingId = '', docKey = '' } = useParams()
  const { state, customer } = usePortal()
  const toast = useToast()
  const b = customer ? state.bookings.find((x) => x.id === bookingId && x.customerId === customer.id) : null
  const copy = b ? signedCopy(state, b.id, docKey) : null
  const guest = b && docKey !== 'agreement' ? b.guests.find((g) => g.id === docKey) : null
  const [name, setName] = useState(docKey === 'agreement' ? (b ? (contactOf(b, state)?.name ?? '') : '') : (guest?.name ?? ''))
  const [agreed, setAgreed] = useState(false)
  const [signature, setSignature] = useState(/** @type {string | null} */ (null))
  const [error, setError] = useState(/** @type {string | null} */ (null))

  if (!customer) return null
  if (!b || !copy?.version) {
    return (
      <div className="rounded-[24px] bg-white">
        <EmptyState icon="book" title="There’s no document here" action={<Button as={Link} to="/my-trips/documents">Documents</Button>}>
          It may belong to a different trip.
        </EmptyState>
      </div>
    )
  }
  const v = copy.version
  const title = copy.kind === 'agreement' ? 'Charter agreement' : `Guest waiver · ${guest?.name ?? 'a guest'}`
  const record = copy.kind === 'agreement' ? b.documents.find((d) => d.name === 'Charter agreement') : guest
  const image = /** @type {{ signature?: string | null } | undefined} */ (record)?.signature ?? null
  // Until it's signed, the text shows the name being typed, as it will be signed.
  const sections = copy.signed ? copy.sections : renderSections(v.sections, contextFor(state, b, name.trim() || copy.signer))
  const open = ['pending_payment', 'confirmed', 'checked_in'].includes(b.status)

  /** @param {import('react').FormEvent} e */
  const sign = (e) => {
    e.preventDefault()
    const r = signMyDocument(b.id, docKey, { name, agreed, signature })
    if (!r.ok) return setError(r.error)
    setError(null)
    toast('Signed — a copy is in your email')
  }
  const download = () => {
    const file = signedCopyFile({
      letterhead: state.workspace.letterhead,
      title: v.title,
      version: v.version,
      sections: copy.sections,
      signer: copy.signer,
      signedAt: copy.signedAt ? formatDateTime(copy.signedAt, b.timezone, 'long') : '',
      signature: image,
      reference: b.id,
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = `${b.id}-${copy.kind === 'agreement' ? 'charter-agreement' : `waiver-${(copy.signer || 'guest').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}.html`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="grid gap-6">
      <Link to={`/my-trips/trips/${b.id}`} className="text-xs font-semibold text-accent hover:underline">
        ‹ {b.id}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[1.4px] text-muted uppercase">{copy.signed ? 'Signed' : 'To sign'}</p>
          <h1 className="mt-1 font-display text-[28px] font-medium tracking-[-0.6px]">{title}</h1>
        </div>
        {copy.signed && (
          <Button onClick={download}>
            <Icon name="download" size={16} />
            Download a copy
          </Button>
        )}
      </div>

      {copy.signed ? (
        <Notice tone="success" title={`Signed on ${copy.signedAt ? formatDateTime(copy.signedAt, b.timezone, 'medium') : ''} by ${copy.signer}`}>
          A signed document can’t be changed. If something’s wrong, contact us.
        </Notice>
      ) : (
        copy.kind === 'waiver' && <Notice>Each guest signs their own waiver. If this is {guest?.name ?? 'another guest'}’s, hand them the phone.</Notice>
      )}

      <DocumentSheet letterhead={state.workspace.letterhead} title={v.title} version={v.version} sections={sections}>
        {copy.signed ? (
          <section className="mt-8 rounded-[14px] border border-ink/70 px-5 py-4 text-[13px]">
            <p className="text-xs text-muted">Signed by</p>
            <p className="font-display text-[18px] italic">{copy.signer}</p>
            {image && <img src={image} alt={`Signature of ${copy.signer}`} className="mt-2 h-[70px] w-auto" />}
            <p className="mt-2 text-xs text-muted">{copy.signedAt ? formatDateTime(copy.signedAt, b.timezone, 'long') : ''} · {copy.via === 'portal' ? 'In My Trips' : copy.via === 'tablet' ? 'On the dock tablet' : 'From the confirmation email'}</p>
          </section>
        ) : null}
      </DocumentSheet>

      {!copy.signed &&
        (open ? (
          <form onSubmit={sign} noValidate className="grid gap-4 rounded-[22px] bg-white p-6 max-[600px]:p-5" aria-label="Sign">
            <h2 className="text-[15px] font-semibold">Sign</h2>
            <Field label="Your full name">
              <Input value={name} autoComplete="name" onChange={(e) => (setName(e.target.value), setError(null))} />
            </Field>
            <SignaturePad name={name} onChange={(img) => (setSignature(img), setError(null))} />
            <Checkbox label={`I’ve read the ${v.title.toLowerCase()} and agree to it`} checked={agreed} onChange={(e) => (setAgreed(e.target.checked), setError(null))} />
            <p className="text-xs text-muted">Your signature is stamped with today’s date and time, {formatDateTime(state.workspace.now, b.timezone, 'medium')}, and can’t be changed afterwards.</p>
            {error && <Notice tone="critical">{error}</Notice>}
            <Button type="submit" variant="primary" size="large" className="justify-self-start">
              Sign
            </Button>
          </form>
        ) : (
          <Notice tone="warning">This trip can’t be signed for any more.</Notice>
        ))}
    </div>
  )
}
