import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Notice } from '../../ui/Notice'
import { Field, Input, Textarea } from '../../ui/Field'
import { YachtPhoto } from '../../components/YachtPhoto'
import { ProposalDocument } from '../../components/ProposalDocument'
import { proposalApi } from '../../api/proposalPublic'
import { formatMoney, money } from '../../domain/money'
import { Loading } from '../widget/journey/ui'

/** @typedef {import('../../components/ProposalDocument').ClientProposal} ClientProposal */
/** @typedef {import('../../components/ProposalDocument').ClientOption} ClientOption */

/**
 * The client's proposal, `/proposal#prp_…`. The token is the only key to it.
 * It stays in the address, after the #, where no server or referrer sees it:
 * the client can bookmark the page or pass it on to whoever they're sailing
 * with. Approving picks a yacht and tells the team; it books and charges
 * nothing, and the page says so.
 */
export function ProposalPage() {
  const token = decodeURIComponent(useLocation().hash.slice(1))
  return (
    <div className="min-h-svh bg-[#eaf0f7] px-6 py-8 max-[600px]:px-4 max-[600px]:py-5">
      <main>{token ? <Opened key={token} token={token} /> : <Closed title="This link isn’t complete" text="Open the whole link from the message you were sent." />}</main>
    </div>
  )
}

/** @param {{ token: string }} props */
function Opened({ token }) {
  const api = useMemo(() => proposalApi(token), [token])
  const [state, setState] = useState(/** @type {{ proposal: ClientProposal } | { error: import('../../api/http').HttpFailure } | null} */ (null))
  const [asking, setAsking] = useState(/** @type {null | 'decline' | ClientOption} */ (null))

  const read = useCallback(() => api.read().then((r) => setState(r.ok ? { proposal: r.data } : { error: r })), [api])
  useEffect(() => {
    void read()
  }, [read])

  if (!state) return <Loading label="Opening your proposal…" />
  if ('error' in state) {
    const { code, error } = state.error
    if (code === 'NOT_FOUND') return <Closed title="This link doesn’t open a proposal" text="Check that you opened the whole link, or ask the person who sent it for a new one." />
    if (code === 'PROPOSAL_REPLACED') return <Closed title="There’s a newer version" text="Open the latest link you were sent. It replaces this one." />
    if (code === 'PROPOSAL_WITHDRAWN') return <Closed title="This proposal is no longer available" text="Ask the person who sent it for an up-to-date one." />
    return <Closed title="Your proposal didn’t open" text={error} retry={read} />
  }

  const p = state.proposal
  const open = p.status === 'sent' && !p.expired
  const chosen = p.options.find((o) => o.id === p.approved_option_id)
  const answered = (/** @type {ClientProposal} */ proposal) => {
    setState({ proposal })
    setAsking(null)
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      <ProposalDocument
        proposal={p}
        photo={(o) => <Photo api={api} option={o} />}
        action={(o) =>
          open ? (
            <Button variant="primary" size="large" onClick={() => setAsking(o)}>
              Choose {o.yacht_name}
            </Button>
          ) : null
        }
      >
        {chosen && (
          <Notice tone="success" className="mt-5 max-w-[62ch]" title={`You chose ${chosen.yacht_name}`}>
            {p.contact.name ?? 'The team'} will be in touch to confirm the booking and arrange the contract and deposit. Nothing is booked or charged until then.
          </Notice>
        )}
        {p.status === 'declined' && (
          <Notice className="mt-5 max-w-[62ch]" title="You said none of these suit">
            {p.contact.name ?? 'The team'} will suggest others.
          </Notice>
        )}
        {p.expired && p.status === 'sent' && (
          <Notice tone="warning" className="mt-5 max-w-[62ch]" title="The last day to choose has passed">
            Ask {p.contact.name ?? 'the team'} for up-to-date prices.
          </Notice>
        )}
      </ProposalDocument>
      {open && (
        <p className="mx-auto mt-4 max-w-[980px] text-sm">
          <button type="button" onClick={() => setAsking('decline')} className="py-2 font-medium text-accent hover:underline">
            None of these suit
          </button>
        </p>
      )}
      {asking && <Answer key={asking === 'decline' ? 'decline' : asking.id} api={api} proposal={p} option={asking === 'decline' ? null : asking} onClose={() => setAsking(null)} onDone={answered} onStale={read} />}
    </>
  )
}

/**
 * Approve a yacht, or turn them all down.
 *
 * @param {{ api: ReturnType<typeof proposalApi>, proposal: ClientProposal, option: ClientOption | null, onClose: () => void, onDone: (p: ClientProposal) => void, onStale: () => void }} props
 */
function Answer({ api, proposal, option, onClose, onDone, onStale }) {
  const [name, setName] = useState(proposal.client_name)
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const who = proposal.contact.name ?? 'The team'

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    if (option && name.trim().length < 2) return setError('Enter your name.')
    setBusy(true)
    const r = option ? await api.approve({ option_id: option.id, name: name.trim(), note: note.trim() || null }) : await api.decline({ note: note.trim() || null })
    setBusy(false)
    if (r.ok) return onDone(r.data)
    // Answered in another tab, replaced or withdrawn meanwhile: show how it stands now.
    if (r.status === 409 || r.status === 410) {
      onClose()
      return onStale()
    }
    setError(r.error)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={option ? `Choose ${option.yacht_name}` : 'None of these suit'}
      description={option && option.price_cents !== null ? `${option.trip_name ? `${option.trip_name}, ` : ''}${formatMoney(money(option.price_cents, proposal.currency), { cents: option.price_cents % 100 !== 0 })}` : undefined}
      footer={
        <>
          <Button onClick={onClose}>Go back</Button>
          <Button variant="primary" type="submit" form="proposal-answer" disabled={busy}>
            {busy ? 'Sending…' : option ? 'Send my choice' : 'Send'}
          </Button>
        </>
      }
    >
      <form id="proposal-answer" onSubmit={submit} noValidate className="grid gap-4">
        <p className="text-sm leading-relaxed text-ink-soft">
          {option ? `${who} will confirm the booking with you, then arrange the contract and deposit. This doesn’t book or charge anything yet.` : `${who} will look for others. Say what you’d change and the next ones will be closer.`}
        </p>
        {option && (
          <Field label="Your name" required>
            <Input value={name} maxLength={160} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </Field>
        )}
        <Field label={option ? 'Anything we should know?' : 'What would suit you better?'}>
          <Textarea value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/** A yacht's photo, which the booking service gives only with the proposal's token. @param {{ api: ReturnType<typeof proposalApi>, option: ClientOption }} props */
function Photo({ api, option }) {
  const [url, setUrl] = useState(/** @type {string | null} */ (null))
  const remote = 'photoUrl' in api ? api : null
  useEffect(() => {
    if (!remote) return
    let held = /** @type {string | null} */ (null)
    let showing = true
    void remote.photoUrl(option.id).then((next) => {
      held = next
      if (showing) setUrl(next)
      else if (next) URL.revokeObjectURL(next)
    })
    return () => {
      showing = false
      if (held) URL.revokeObjectURL(held)
    }
  }, [remote, option.id])
  const photo = 'photo' in api ? api.photo(option.id) : url ? { file: null, url, alt: option.yacht_name } : null
  return <YachtPhoto photo={photo} alt={option.yacht_name} sizes="(max-width: 760px) 100vw, 450px" className="absolute inset-0" />
}

/** @param {{ title: string, text: string, retry?: () => void }} props */
function Closed({ title, text, retry }) {
  return (
    <section className="mx-auto mt-[12vh] max-w-md rounded-card bg-white p-8 text-center max-[600px]:p-6">
      <h1 className="font-display text-[24px] leading-tight font-[550] tracking-[-0.6px]">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">{text}</p>
      {retry && (
        <Button variant="primary" className="mt-5" onClick={retry}>
          Try again
        </Button>
      )}
    </section>
  )
}
