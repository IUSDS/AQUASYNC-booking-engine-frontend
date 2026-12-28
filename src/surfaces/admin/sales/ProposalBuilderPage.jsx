import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Modal } from '../../../ui/Modal'
import { Notice } from '../../../ui/Notice'
import { EmptyState } from '../../../ui/EmptyState'
import { TextLink } from '../../../ui/TextLink'
import { DeleteDialog } from '../../../ui/DeleteDialog'
import { Field, Input, Textarea } from '../../../ui/Field'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { ProposalDocument } from '../../../components/ProposalDocument'
import { StatusBadge } from '../../../components/StatusBadge'
import { YachtPhoto } from '../../../components/YachtPhoto'
import { useToast } from '../../../hooks/useToast'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { deleteProposal, readEnquiry, saveProposal, sendProposal } from '../../../api/sales'
import { CONNECTED, waitingOn } from '../../../api/source'
import { lookup } from '../../../domain/bookings'
import { formatMoney, money, parseAmount, toAmountInput } from '../../../domain/money'
import { addDays } from '../../../domain/time'
import { briefLine, isOpen, partyPrice, proposalBadge, proposalProblem } from '../../../domain/sales'
import { cx } from '../../../lib/cx'
import { LinkDialog } from './LinkDialog'
import { YachtEditor, YachtPicker } from './ProposalYacht'

/**
 * @typedef {import('../../../domain/sales').Enquiry} Enquiry
 * @typedef {import('../../../domain/sales').Proposal} Proposal
 * @typedef {{
 *   key: string, offering_id: string | null, yacht_id: string | null, yacht_name: string, trip_name: string, trip_date: string, trip_time: string, duration: string,
 *   max_guests: string, price: string, includes: string, client_note: string, private_note: string,
 * }} DraftOption Fields as typed.
 * @typedef {{
 *   title: string, intro: string, terms: string, valid_until: string, contact_name: string, contact_email: string, contact_phone: string,
 *   itinerary: { key: string, time: string, title: string, detail: string }[], options: DraftOption[],
 * }} Draft
 */

let keys = 0
const newKey = () => `k${++keys}`

/**
 * Write a proposal: a list of its parts beside an editor for one of them at a
 * time, and a preview of exactly what the client will read. A sent proposal
 * can't be changed — it opens to read, and a new version starts from it.
 */
export function ProposalBuilderPage() {
  const { enquiryId = '', proposalId = '' } = useParams()
  const [params] = useSearchParams()
  const state = useWorkspace()
  const [problem, setProblem] = useState(/** @type {string | null} */ (null))
  // Kept here, not in the builder: once sent, the draft it was editing is gone.
  const [token, setToken] = useState(/** @type {string | null} */ (null))
  const navigate = useNavigate()
  const e = state.enquiries.find((x) => x.id === enquiryId)
  const detailed = Boolean(e?.proposals)

  // Opened by its address, the deal hasn't been read in full yet.
  useEffect(() => {
    if (!detailed) void readEnquiry(enquiryId).then((r) => setProblem(r.ok ? null : r.error))
  }, [detailed, enquiryId])

  const waiting = waitingOn(state, ['sales', 'offerings', 'yachts', 'tourTypes', 'departures'])
  if (waiting) return <ModuleLoad {...waiting} />
  if (e && !detailed && !problem) return <ModuleLoad state="loading" label="Proposal" />
  const p = proposalId === 'new' ? null : e?.proposals?.find((x) => x.id === proposalId)
  if (!e || problem || p === undefined) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="funnel" title="No such proposal" action={<TextLink to={e ? `/sales/${e.id}` : '/sales'}>Back</TextLink>}>
          {problem ?? 'It may have been deleted.'}
        </EmptyState>
      </Panel>
    )
  }
  if (token) return <LinkDialog e={e} token={token} title="Ready to send" onClose={() => navigate(`/sales/${e.id}`, { replace: true })} />
  if (p && p.status !== 'draft') return <SentProposal e={e} p={p} />
  const from = e.proposals?.find((x) => x.id === params.get('from')) ?? null
  return <Builder key={e.id} e={e} p={p} from={from} offering={params.get('offering')} onSent={setToken} />
}

const amount = (/** @type {number | null} */ cents) => (cents === null ? '' : toAmountInput(money(cents)))

/** @param {Proposal['options'][number]} o @returns {DraftOption} */
const editable = (o) => ({
  key: newKey(),
  offering_id: o.offering_id,
  yacht_id: o.yacht_id,
  yacht_name: o.yacht_name,
  trip_name: o.trip_name ?? '',
  trip_date: o.trip_date ?? '',
  trip_time: o.trip_time ?? '',
  duration: o.duration_minutes ? String(o.duration_minutes / 60) : '',
  max_guests: o.max_guests ? String(o.max_guests) : '',
  price: amount(o.price_cents),
  includes: o.includes.join('\n'),
  client_note: o.client_note ?? '',
  private_note: o.private_note ?? '',
})

/**
 * A new line on the shortlist, filled from the fleet and the client's brief.
 *
 * @param {import('../../../api/store').WorkspaceState} state
 * @param {Enquiry} e
 * @param {string | null} offeringId null: a yacht from outside the fleet.
 * @returns {DraftOption}
 */
function optionFor(state, e, offeringId) {
  const o = offeringId ? lookup(state).resolvedOfferings.get(offeringId) : null
  return {
    key: newKey(),
    offering_id: o?.id ?? null,
    yacht_id: o?.yachtId ?? null,
    yacht_name: o?.yacht.name ?? '',
    trip_name: o?.experience.name ?? '',
    trip_date: e.date_from ?? '',
    trip_time: '',
    duration: o ? String(o.experience.durationMinutes / 60) : '',
    max_guests: o ? String(o.capacity.value) : '',
    price: amount((o && partyPrice(o, e.guests))?.amount_cents ?? null),
    includes: '',
    client_note: '',
    private_note: '',
  }
}

/** The draft as the booking service takes it, or the first thing wrong with it. @param {Draft} d @returns {{ ok: true, body: Record<string, any> } | { ok: false, error: string, part: string }} */
function readDraft(d) {
  const text = (/** @type {string} */ v) => v.trim() || null
  if (!d.title.trim()) return { ok: false, error: 'Give the proposal a title.', part: 'letter' }
  if (d.contact_email.trim() && !/^\S+@\S+\.\S+$/.test(d.contact_email.trim())) return { ok: false, error: 'Check the contact email address.', part: 'letter' }
  const options = []
  for (const o of d.options) {
    const wrong = (/** @type {string} */ error) => ({ ok: /** @type {const} */ (false), error, part: o.key })
    if (!o.yacht_name.trim()) return wrong('Name the yacht.')
    const price = parseAmount(o.price)
    if (price === null) return wrong(`Set a price for ${o.yacht_name}.`)
    const hours = o.duration.trim() ? Number(o.duration) : null
    if (hours !== null && !(hours > 0 && hours <= 24 * 60)) return wrong('Enter the length in hours, like 4 or 2.5.')
    const guests = o.max_guests.trim() ? Number(o.max_guests) : null
    if (guests !== null && !(Number.isInteger(guests) && guests > 0)) return wrong('Enter the guest limit as a whole number.')
    const includes = o.includes.split('\n').map((x) => x.trim()).filter(Boolean)
    if (includes.length > 20 || includes.some((x) => x.length > 80)) return wrong('Keep “Included” to 20 short lines.')
    options.push({
      ...(o.offering_id ? { offering_id: o.offering_id } : { yacht_name: o.yacht_name.trim() }),
      trip_name: text(o.trip_name), trip_date: text(o.trip_date), trip_time: text(o.trip_time), duration_minutes: hours === null ? null : Math.round(hours * 60),
      max_guests: guests, price_cents: price, includes, client_note: text(o.client_note), private_note: text(o.private_note),
    })
  }
  const plan = d.itinerary.filter((x) => x.time.trim() || x.title.trim() || x.detail.trim())
  if (plan.some((x) => !x.title.trim())) return { ok: false, error: 'Say what happens at each time.', part: 'plan' }
  return {
    ok: true,
    body: {
      title: d.title.trim(), intro: text(d.intro), terms: text(d.terms), valid_until: text(d.valid_until), contact_name: text(d.contact_name), contact_email: text(d.contact_email), contact_phone: text(d.contact_phone),
      itinerary: plan.map((x) => ({ time: text(x.time), title: x.title.trim(), detail: text(x.detail) })),
      options,
    },
  }
}

/** @param {{ e: Enquiry, p: Proposal | null, from: Proposal | null, offering: string | null, onSent: (token: string) => void }} props */
function Builder({ e, p, from, offering, onSent }) {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const { today } = state.workspace
  const [draft, setDraft] = useState(/** @returns {Draft} */ () => {
    const base = p ?? from
    // Connected, sign-in is still the sample's, so its name and address mustn't reach a client.
    const me = CONNECTED ? null : state.staff.find((u) => u.id === state.session.userId)
    if (base) {
      return {
        title: base.title, intro: base.intro ?? '', terms: base.terms ?? '', contact_name: base.contact_name ?? '', contact_email: base.contact_email ?? '', contact_phone: base.contact_phone ?? '',
        // A new version of an old proposal needs a day that hasn't gone.
        valid_until: base.valid_until && (p || base.valid_until >= today) ? base.valid_until : addDays(today, 7),
        itinerary: base.itinerary.map((x) => ({ key: newKey(), time: x.time ?? '', title: x.title, detail: x.detail ?? '' })),
        options: base.options.map(editable),
      }
    }
    return {
      title: e.occasion ? `${e.occasion} on the water` : 'Your yacht charter', intro: `Hi ${e.full_name.split(' ')[0]},\n\nHere are the yachts I’d suggest.`, terms: '', valid_until: addDays(today, 7),
      contact_name: me?.name ?? '', contact_email: me?.email ?? '', contact_phone: '', itinerary: [],
      options: offering && lookup(state).resolvedOfferings.has(offering) ? [optionFor(state, e, offering)] : [],
    }
  })
  const [part, setPart] = useState(() => (offering && draft.options[0] ? draft.options[0].key : draft.options.length || p ? 'letter' : 'add'))
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [dialog, setDialog] = useState(/** @type {null | 'preview' | 'send' | 'delete'} */ (null))

  /** @param {Partial<Draft>} patch */
  const change = (patch) => {
    setDraft((d) => ({ ...d, ...patch }))
    setDirty(true)
    setError(null)
  }
  const go = (/** @type {string} */ next) => {
    setPart(next)
    setError(null)
  }

  /** Save, and say which draft it is now. @returns {Promise<string | null>} */
  const save = async () => {
    const read = readDraft(draft)
    if (!read.ok) {
      setPart(read.part)
      setError(read.error)
      setDialog(null)
      return null
    }
    if (p && !dirty) return p.id
    setBusy(true)
    const r = await saveProposal(e.id, p?.id ?? null, read.body)
    setBusy(false)
    if (!r.ok) {
      setError(r.error)
      setDialog(null)
      return null
    }
    setDirty(false)
    return r.data.id
  }
  const saveOnly = async () => {
    const id = await save()
    if (!id) return
    toast('Draft saved')
    if (!p) navigate(`/sales/${e.id}/proposals/${id}`, { replace: true })
  }
  const askToSend = () => {
    const read = readDraft(draft)
    const problem = read.ok ? proposalProblem({ title: draft.title, valid_until: draft.valid_until || null, options: read.body.options.map((/** @type {any} */ o) => ({ ...o, yacht_name: 'ok' })) }, today) : read.error
    if (problem) {
      go(!read.ok ? read.part : draft.options.length ? 'letter' : 'add')
      return setError(problem)
    }
    setDialog('send')
  }
  const send = async () => {
    const id = await save()
    if (!id) return
    setBusy(true)
    const r = await sendProposal(e.id, id)
    setBusy(false)
    setDialog(null)
    if (!r.ok) {
      setError(r.error)
      if (!p) navigate(`/sales/${e.id}/proposals/${id}`, { replace: true })
      return
    }
    onSent(r.data.token)
  }

  const chosen = draft.options.find((o) => o.key === part)
  const setOption = (/** @type {Partial<DraftOption>} */ patch) => change({ options: draft.options.map((o) => (o.key === part ? { ...o, ...patch } : o)) })
  const shift = (/** @type {number} */ by) => {
    const at = draft.options.findIndex((o) => o.key === part)
    const options = [...draft.options]
    const [moved] = options.splice(at, 1)
    options.splice(at + by, 0, moved)
    change({ options })
  }

  return (
    <>
      <Link to={`/sales/${e.id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> {e.full_name}
      </Link>
      <PageHeader
        className="mt-4 mb-5"
        eyebrow={p ? `Proposal · version ${p.version} · draft` : 'New proposal'}
        title={`Proposal for ${e.full_name}`}
        sub={briefLine(e)}
        actions={
          <>
            {p && (
              <Button variant="danger" onClick={() => setDialog('delete')}>
                Delete draft
              </Button>
            )}
            <Button onClick={() => setDialog('preview')}>Preview</Button>
            <Button onClick={saveOnly} disabled={busy || (Boolean(p) && !dirty)}>
              {busy ? 'Saving…' : p && !dirty ? 'Saved' : 'Save draft'}
            </Button>
            <Button variant="primary" onClick={askToSend} disabled={busy || !isOpen(e)}>
              Finish and get link
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-[260px_minmax(0,1fr)] items-start gap-5 max-[920px]:grid-cols-1 max-[920px]:gap-0">
        <Panel as="div">
          <nav aria-label="Parts of the proposal" className="grid gap-1 p-2.5 max-[920px]:flex max-[920px]:overflow-x-auto">
            <Part active={part === 'letter'} onClick={() => go('letter')} title="Letter" sub={draft.title || 'No title yet'} />
            {draft.options.map((o) => (
              <Part
                key={o.key}
                active={part === o.key}
                onClick={() => go(o.key)}
                title={o.yacht_name || 'Yacht'}
                sub={parseAmount(o.price) === null ? 'No price yet' : formatMoney(money(/** @type {number} */ (parseAmount(o.price)), e.currency))}
                alert={parseAmount(o.price) === null}
              />
            ))}
            {draft.options.length < 12 && <Part active={part === 'add'} onClick={() => go('add')} title="Add a yacht" icon />}
            <Part active={part === 'plan'} onClick={() => go('plan')} title="Plan for the day" sub={draft.itinerary.length ? `${draft.itinerary.length} step${draft.itinerary.length === 1 ? '' : 's'}` : 'Optional'} />
            <Part active={part === 'terms'} onClick={() => go('terms')} title="Terms" sub={draft.terms ? 'Written' : 'Optional'} />
          </nav>
        </Panel>

        <div className="min-w-0">
          {error && (
            <Notice tone="critical" className="mb-4">
              {error}
            </Notice>
          )}
          {part === 'letter' && (
            <Panel>
              <PanelHead title="Letter" sub="The first thing they read." />
              <PanelBody className="grid gap-4">
                <Field label="Title" required>
                  <Input value={draft.title} maxLength={160} onChange={(x) => change({ title: x.target.value })} />
                </Field>
                <Field label="Message">
                  <Textarea rows={7} value={draft.intro} maxLength={4000} onChange={(x) => change({ intro: x.target.value })} />
                </Field>
                <Field label="Last day to choose" hint="After this day they have to ask you for new prices." className="max-w-[240px]">
                  <Input type="date" min={today} value={draft.valid_until} onChange={(x) => change({ valid_until: x.target.value })} />
                </Field>
                <div className="grid grid-cols-3 gap-4 max-[760px]:grid-cols-1">
                  <Field label="From">
                    <Input value={draft.contact_name} maxLength={160} onChange={(x) => change({ contact_name: x.target.value })} />
                  </Field>
                  <Field label="Reply email">
                    <Input type="email" value={draft.contact_email} maxLength={254} onChange={(x) => change({ contact_email: x.target.value })} />
                  </Field>
                  <Field label="Phone">
                    <Input type="tel" value={draft.contact_phone} maxLength={32} onChange={(x) => change({ contact_phone: x.target.value })} />
                  </Field>
                </div>
              </PanelBody>
            </Panel>
          )}
          {part === 'add' && (
            <YachtPicker
              e={e}
              taken={draft.options.map((o) => o.offering_id)}
              onPick={(id) => {
                const option = optionFor(state, e, id)
                change({ options: [...draft.options, option] })
                setPart(option.key)
              }}
            />
          )}
          {chosen && (
            <YachtEditor
              key={chosen.key}
              e={e}
              option={chosen}
              onChange={setOption}
              first={draft.options[0].key === chosen.key}
              last={draft.options.at(-1)?.key === chosen.key}
              onMove={shift}
              onRemove={() => {
                change({ options: draft.options.filter((o) => o.key !== chosen.key) })
                setPart(draft.options.length > 1 ? 'letter' : 'add')
              }}
            />
          )}
          {part === 'plan' && <Plan steps={draft.itinerary} onChange={(itinerary) => change({ itinerary })} />}
          {part === 'terms' && (
            <Panel>
              <PanelHead title="Terms" sub="Deposit, what happens in bad weather, what costs extra." />
              <PanelBody>
                <Field label="Terms">
                  <Textarea rows={9} value={draft.terms} maxLength={4000} onChange={(x) => change({ terms: x.target.value })} placeholder="A 30% deposit holds the date. The balance is due 14 days before you sail." />
                </Field>
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>

      {dialog === 'preview' && (
        <Modal open size="full" title="Preview" description="What the client will see. Your private notes aren’t on it." onClose={() => setDialog(null)}>
          <Preview view={draftView(e, draft)} yachts={Object.fromEntries(draft.options.map((o) => [o.key, o.yacht_id]))} />
        </Modal>
      )}
      {dialog === 'send' && (
        <Modal
          open
          title="Finish this proposal?"
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button onClick={() => setDialog(null)}>Keep editing</Button>
              <Button variant="primary" onClick={send} disabled={busy}>
                {busy ? 'One moment…' : 'Finish and get link'}
              </Button>
            </>
          }
        >
          <div className="grid gap-3 text-sm leading-relaxed text-ink-soft">
            <p>
              You’ll get a private link to send {e.full_name.split(' ')[0]} by email or text. This version can’t be changed afterwards, but you can make a new one from it.
            </p>
            {e.proposals?.some((x) => x.status === 'sent') && <p>The proposal you sent before will stop opening.</p>}
          </div>
        </Modal>
      )}
      {dialog === 'delete' && p && (
        <DeleteDialog
          title="Delete this draft?"
          onClose={() => setDialog(null)}
          onConfirm={() => deleteProposal(e.id, p.id)}
          onDone={() => {
            toast('Draft deleted')
            navigate(`/sales/${e.id}`, { replace: true })
          }}
        >
          The client hasn’t seen it. It can’t be brought back.
        </DeleteDialog>
      )}
    </>
  )
}

/** @param {{ active: boolean, onClick: () => void, title: string, sub?: string, alert?: boolean, icon?: boolean }} props */
function Part({ active, onClick, title, sub, alert = false, icon = false }) {
  return (
    <button type="button" aria-current={active ? 'step' : undefined} onClick={onClick} className={cx('flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition-colors max-[920px]:max-w-[170px] max-[920px]:shrink-0', active ? 'bg-tab-selected text-tab-selected-fg' : 'hover:bg-white')}>
      {icon && <Icon name="plus" size={15} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{title}</span>
        {sub && <span className={cx('block truncate text-xs', alert ? 'text-status-critical-fg' : 'text-muted')}>{sub}</span>}
      </span>
    </button>
  )
}

/** @param {{ steps: Draft['itinerary'], onChange: (steps: Draft['itinerary']) => void }} props */
function Plan({ steps, onChange }) {
  const set = (/** @type {string} */ key, /** @type {Partial<Draft['itinerary'][number]>} */ patch) => onChange(steps.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  return (
    <Panel>
      <PanelHead title="Plan for the day" sub="Where they board, stops, when they’re back." />
      <PanelBody className="grid gap-5">
        {steps.map((x, i) => (
          <fieldset key={x.key} className="grid grid-cols-[130px_minmax(0,1fr)_auto] items-end gap-3 max-[600px]:grid-cols-[minmax(0,1fr)_auto]">
            <legend className="sr-only">Step {i + 1}</legend>
            <Field label="Time" className="max-[600px]:col-span-2">
              <Input value={x.time} maxLength={40} onChange={(v) => set(x.key, { time: v.target.value })} placeholder="3:00 PM" />
            </Field>
            <Field label="What happens">
              <Input value={x.title} maxLength={160} onChange={(v) => set(x.key, { title: v.target.value })} placeholder="Swim stop at Lido Key" />
            </Field>
            <button type="button" aria-label={`Remove step ${i + 1}`} onClick={() => onChange(steps.filter((y) => y.key !== x.key))} className="grid size-11 place-items-center rounded-full text-muted hover:bg-accent-wash">
              <Icon name="trash" size={16} />
            </button>
            <Field label="Details" className="col-start-2 max-[600px]:col-span-2 max-[600px]:col-start-1">
              <Input value={x.detail} maxLength={1000} onChange={(v) => set(x.key, { detail: v.target.value })} />
            </Field>
          </fieldset>
        ))}
        {steps.length < 40 && (
          <div>
            <Button onClick={() => onChange([...steps, { key: newKey(), time: '', title: '', detail: '' }])}>
              <Icon name="plus" size={15} />
              Add a step
            </Button>
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}

/** The draft as the client would read it, half-filled fields and all. @param {Enquiry} e @param {Draft} d */
function draftView(e, d) {
  return {
    title: d.title || 'Untitled', intro: d.intro || null, terms: d.terms || null, status: 'sent', expired: false, currency: e.currency, valid_until: d.valid_until || null, client_name: e.full_name, guests: e.guests,
    itinerary: d.itinerary.filter((x) => x.title.trim()).map((x) => ({ time: x.time || null, title: x.title, detail: x.detail || null })),
    contact: { name: d.contact_name || null, email: d.contact_email || null, phone: d.contact_phone || null },
    approved_option_id: null,
    options: d.options.map((o) => ({
      id: o.key, yacht_name: o.yacht_name, trip_name: o.trip_name || null, trip_date: o.trip_date || null, trip_time: o.trip_time || null, duration_minutes: Number(o.duration) > 0 ? Math.round(Number(o.duration) * 60) : null,
      max_guests: Number(o.max_guests) || null, price_cents: parseAmount(o.price), includes: o.includes.split('\n').map((x) => x.trim()).filter(Boolean), note: o.client_note || null, has_photo: Boolean(o.yacht_id),
    })),
  }
}

/** @param {{ view: import('../../../components/ProposalDocument').ClientProposal, yachts: Record<string, string | null> }} props `yachts`: each option's own yacht, for its photo. */
function Preview({ view, yachts }) {
  const state = useWorkspace()
  const hero = (/** @type {string} */ id) => lookup(state).yachts.get(yachts[id] ?? '')?.hero ?? null
  return (
    <ProposalDocument
      proposal={{ ...view, options: view.options.map((o) => ({ ...o, has_photo: Boolean(hero(o.id)) })) }}
      photo={(o) => <YachtPhoto photo={hero(o.id)} alt={o.yacht_name} sizes="450px" className="absolute inset-0" />}
    />
  )
}

/** A proposal that has gone out, as the client sees it. @param {{ e: Enquiry, p: Proposal }} props */
function SentProposal({ e, p }) {
  const notes = p.options.filter((o) => o.private_note)
  return (
    <>
      <Link to={`/sales/${e.id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> {e.full_name}
      </Link>
      <div className="mt-4 mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge status={proposalBadge(p)} />
        <span className="text-sm text-muted">Version {p.version}, as the client sees it</span>
        {isOpen(e) && (
          <Button as={Link} size="small" className="ml-auto" to={`/sales/${e.id}/proposals/new?from=${p.id}`}>
            New version
          </Button>
        )}
      </div>
      {notes.length > 0 && (
        <Notice title="Your private notes" className="mb-6">
          {notes.map((o) => (
            <p key={o.id}>
              {o.yacht_name}: {o.private_note}
            </p>
          ))}
        </Notice>
      )}
      <Preview
        view={{
          title: p.title, intro: p.intro, terms: p.terms, status: p.status, expired: p.expired, currency: p.currency, valid_until: p.valid_until, itinerary: p.itinerary, client_name: e.full_name, guests: e.guests,
          contact: { name: p.contact_name, email: p.contact_email, phone: p.contact_phone }, approved_option_id: p.approved_option_id,
          options: p.options.map((o) => ({ ...o, note: o.client_note, has_photo: true })),
        }}
        yachts={Object.fromEntries(p.options.map((o) => [o.id, o.yacht_id]))}
      />
    </>
  )
}
