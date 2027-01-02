import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { ChoiceCards, Field, Input, MoneyInput, Select, Textarea } from '../../../../src/ui/Field'
import { Icon } from '../../../../src/ui/Icon'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { Tabs } from '../../../../src/ui/Tabs'
import { cx } from '../../../../src/lib/cx'
import { addDeposit, addInspection, closeSale, fallThrough, finishDeadline, moveDeadline, toggleCheck } from '../lib/actions'
import { usePreview } from '../lib/context'
import { FORMS } from '../lib/data'
import { parseUsd, usd } from '../lib/money'
import { STAGES, buyerName, silence, staffOf, yachtOf } from '../lib/rules'
import { addDays, clock, dateOf, dayFull, dayLong, dayShort, dayWd, daysBetween, relDay, stamp } from '../lib/time'
import { A, Photo, Track } from '../parts'
import { SplitEditor } from './commission'
import { FileList } from './documents'
import { Compare } from '../compare'

export function Sale() {
  const { db } = usePreview()
  const { id, tab = 'overview' } = useParams()
  const [dialog, setDialog] = useState(null)
  const s = db.sales.find((x) => x.id === id)
  if (!s) return <Navigate to="/sales" replace />
  const y = yachtOf(db, s.listing)
  const over = ['closed', 'fell'].includes(s.stage)
  const next = s.deadlines.filter((d) => !d.done).sort((a, b) => a.due.localeCompare(b.due))[0]
  const base = `/sales/${s.id}`
  const ourListing = !s.outside
  const trips = ourListing ? db.charters.filter((c) => c.listing === s.listing && c.end > db.now) : []
  const tabs = [['overview', 'Overview'], ['inspection', 'Inspection'], y.charters && ['charters', 'Charters'], ['people', 'People and papers'], ['commission', 'Commission'], ['timeline', 'Timeline']].filter(Boolean)
  return (
    <>
      <nav className="mb-3 text-[13px]"><A to="/sales">All sales</A></nav>
      <header className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-4">
        <Photo name={y.photos[0]} alt="" className="h-[84px] w-[126px] rounded-2xl" />
        <div className="min-w-0 flex-1 max-[700px]:basis-full"><h1 className="font-display text-[clamp(28px,3vw,38px)] leading-tight font-[450] tracking-[-1.4px]">{y.name} to {buyerName(db, s)}</h1><p className="mt-1 text-muted">{usd(s.price)}, agreed {dayFull(s.accepted)}. {FORMS[s.form].name}</p></div>
        {!over && <Button variant="danger" onClick={() => setDialog({ kind: 'fell' })}>Sale fell through</Button>}
        {s.stage === 'closing' && <Button variant="primary" onClick={() => setDialog({ kind: 'close' })}>Close the sale</Button>}
      </header>
      <Panel><PanelBody>{s.stage === 'fell' ? <Notice tone="critical" title={`Fell through on ${dayFull(s.closed)}`}>{s.reason}</Notice> : <Track stages={STAGES} at={s.stage} />}</PanelBody></Panel>
      {!over && next && <Next s={s} d={next} open={setDialog} />}
      {s.stage === 'closed' && <Notice tone="success" className="mb-5" title={`Closed on ${dayFull(s.closed)}`}>The listing is marked sold, and the commission is {s.commission.status}.</Notice>}
      <Tabs className="mb-5" label="Parts of this sale" items={tabs.map(([key, label]) => ({ key, label, to: key === 'overview' ? base : `${base}/${key}`, end: true, count: key === 'charters' && trips.length ? trips.length : undefined }))} />
      {tab === 'overview' && <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1"><Deadlines s={s} open={setDialog} /><div><Deposit s={s} open={setDialog} /><Checklist s={s} /></div></div>}
      {tab === 'inspection' && <Inspection s={s} open={setDialog} />}
      {tab === 'charters' && <Charters s={s} trips={trips} />}
      {tab === 'people' && <People s={s} />}
      {tab === 'commission' && <SplitEditor key={s.id} sale={s} />}
      {tab === 'timeline' && <Panel><PanelHead title="Everything that happened" sub="Written by the console as people work. It can’t be edited." /><ol className="divide-y divide-line-soft/60">{s.log.map(([at, who, text]) => <li key={at + text} className="flex gap-5 px-[25px] py-3.5 max-[600px]:flex-col max-[600px]:gap-1"><span className="w-40 shrink-0 text-[13px] text-muted">{stamp(at)}</span><span>{text}<span className="block text-[13px] text-muted">{staffOf(db, who).name}</span></span></li>)}</ol></Panel>}
      <Dialogs key={JSON.stringify(dialog)} dialog={dialog} close={() => setDialog(null)} s={s} />
    </>
  )
}

/** The one date that matters now, what silence would mean, and the ways to answer it. */
function Next({ s, d, open }) {
  const { db } = usePreview()
  const late = d.due < db.now
  const days = daysBetween(db.now, d.due)
  return (
    <section aria-label="Next contract date" className={cx('mb-5 grid grid-cols-[150px_minmax(0,1fr)] overflow-hidden rounded-panel text-white max-[700px]:grid-cols-1', late ? 'bg-[#7c2f2a]' : 'course')}>
      <div className={cx('flex flex-col items-center justify-center p-5 text-center max-[700px]:flex-row max-[700px]:gap-3 max-[700px]:pb-0', !late && 'max-[700px]:justify-start')}>
        <span className="font-display text-[56px] leading-none font-[450] tracking-[-3px] tabular-nums max-[700px]:text-[36px]">{Math.abs(days)}</span>
        <span className="mt-1.5 text-[13px] text-white/75">{late ? (Math.abs(days) === 1 ? 'day past' : 'days past') : days === 1 ? 'day left' : 'days left'}</span>
      </div>
      <div className="border-l border-white/15 p-6 max-[700px]:border-l-0">
        <h2 className="font-display text-[21px] font-[500] tracking-[-0.5px]">{late ? 'Date passed, needs an answer' : `${d.name} ${dayLong(d.due)}, ${clock(d.due)} (Miami)`}<Compare id="silence" dark /></h2>
        <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-white/85">{late && `${d.name} ${dayLong(d.due)}, ${clock(d.due)}. `}{silence(d, s)}{late && ' The console hasn’t changed the sale. Tell it what happened.'}</p>
        <p className="mt-1 text-[13px] text-white/70">Owner: {staffOf(db, d.owner).name}{d.history.length > 0 && `. Moved once, from ${dayShort(d.history[0].from)}`}</p>
        <div className="mt-5 flex flex-wrap gap-2.5 [&_button]:border-transparent">
          {d.kind === 'decision' && <><Button onClick={() => open({ kind: 'accept', d })} className="bg-white!">Record acceptance</Button><Button onClick={() => open({ kind: 'fell' })} className="bg-white/15! text-white! hover:bg-white/25!">Record rejection</Button></>}
          {d.kind === 'deposit' && <Button onClick={() => open({ kind: 'deposit' })} className="bg-white!">Record the deposit</Button>}
          {d.kind === 'survey' && <Button onClick={() => open({ kind: 'done', d })} className="bg-white!">Record as done</Button>}
          {d.kind === 'closing' && <Button onClick={() => open({ kind: 'close' })} className="bg-white!">Close the sale</Button>}
          <Button onClick={() => open({ kind: 'move', d })} className="bg-white/15! text-white! hover:bg-white/25!">Agree a new date</Button>
        </div>
      </div>
    </section>
  )
}

function Deadlines({ s, open }) {
  const { db } = usePreview()
  if (!s.deadlines.length) return <Panel><PanelHead title="Contract dates" /><PanelBody><p className="text-[13px] text-muted">Nothing left to do on this sale.</p></PanelBody></Panel>
  return (
    <Panel><PanelHead title="Contract dates" sub={`${FORMS[s.form].name}: ${FORMS[s.form].text}`} />
      <ol className="divide-y divide-line-soft/60">
        {s.deadlines.map((d) => (
          <li key={d.id} className="flex gap-4 px-[25px] py-4">
            <span className={cx('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', d.done ? 'bg-accent text-white' : d.due < db.now ? 'bg-status-critical-fg text-white' : 'border-[1.5px] border-hairline')}>{d.done ? <Icon name="check" size={14} /> : d.due < db.now && '!'}</span>
            <div className="min-w-0 flex-1"><p className="font-medium">{d.name}</p><p className="text-[13px] text-muted">{dayWd(d.due)}, {clock(d.due)}{d.done ? `. ${d.result} ${dayShort(d.done)}` : `, ${relDay(db.now, d.due)}`}</p>{d.history.map((h) => <p key={h.at} className="mt-2 rounded-xl bg-[#f1f5fb] px-3 py-2 text-[13px] leading-relaxed text-ink-soft">Was {dayWd(h.from)}. {h.why}. Agreed by: {h.agreed.toLowerCase()}.</p>)}</div>
            {!d.done && <Button size="small" className="self-start" onClick={() => open({ kind: 'move', d })}>New date</Button>}
          </li>
        ))}
      </ol>
    </Panel>
  )
}

function Deposit({ s, open }) {
  const { db } = usePreview()
  const sum = (/** @type {string[]} */ kinds) => s.deposit.entries.filter((e) => kinds.includes(e.what)).reduce((n, e) => n + e.amount, 0)
  const held = sum(['Received']) - sum(['Released', 'Returned to buyer'])
  return (
    <Panel><PanelHead title={<>Deposit<Compare id="deposit" /></>} sub={`A record only. The money is with: ${s.deposit.holder}`} action={!['fell', 'closed'].includes(s.stage) && <Button size="small" onClick={() => open({ kind: 'deposit' })}>Add an entry</Button>} /><PanelBody className="pt-5">
      <p className="flex items-baseline justify-between gap-3"><span className="font-display text-[26px] tracking-[-0.8px] tabular-nums">{usd(held)}</span><span className="text-[13px] text-muted">held, of {usd(s.deposit.due)} due</span></p>
      <ul className="mt-3 divide-y divide-line">{s.deposit.entries.map((e) => <li key={e.id} className="flex justify-between gap-4 py-2.5"><span><span className="font-medium">{e.what}</span> <span className="text-[13px] text-muted">{dayWd(e.at)}, {staffOf(db, e.by).name}</span>{e.note && <span className="block text-[13px] text-muted">{e.note}</span>}</span><span className="tabular-nums">{usd(e.amount)}</span></li>)}</ul>
      {!s.deposit.entries.length && <p className="text-[13px] text-muted">Nothing received yet.</p>}
    </PanelBody></Panel>
  )
}

function Checklist({ s }) {
  const { act } = usePreview()
  if (!s.checklist.length) return null
  const left = s.checklist.filter((k) => !k.done).length
  return (
    <Panel><PanelHead title="To close" sub={left ? `${left} left` : 'All done'} /><ul className="divide-y divide-line-soft/60">{s.checklist.map((k) => <li key={k.id}><label className="flex min-h-[50px] cursor-pointer items-center gap-3 px-[25px] py-2.5 hover:bg-row-hover"><input type="checkbox" className="size-[18px] accent-accent" checked={k.done} disabled={['closed', 'fell'].includes(s.stage)} onChange={() => act(toggleCheck(s.id, k.id))} /><span className={cx(k.done && 'text-muted')}>{k.what}</span></label></li>)}</ul></Panel>
  )
}

function Inspection({ s, open }) {
  const { db } = usePreview()
  return (
    <Panel><PanelHead title="Sea trial and survey" sub={`Surveyor: ${s.inspection.surveyor}${s.inspection.yard ? `. Yard: ${s.inspection.yard}` : ''}`} action={!['closed', 'fell'].includes(s.stage) && <Button onClick={() => open({ kind: 'inspect' })}>Book a trial or survey</Button>} />
      <ul className="divide-y divide-line-soft/60">{s.inspection.items.map((i) => <li key={i.what + i.at} className="px-[25px] py-4"><p className="flex flex-wrap justify-between gap-3 font-medium">{i.what}<span className="text-[13px] font-normal text-muted">{dayWd(i.at)}, {clock(i.at)}</span></p><p className="mt-1 max-w-2xl text-ink-soft">{i.result || (i.at > db.now ? 'Booked' : 'Waiting for the result')}</p></li>)}{!s.inspection.items.length && <li className="px-[25px] py-6 text-[13px] text-muted">Nothing booked yet.</li>}</ul>
      <div className="px-[25px] pb-[25px]"><Notice>The survey report belongs to whoever paid for it, usually the buyer. It starts out private to the buyer’s side.</Notice></div>
    </Panel>
  )
}

function Charters({ s, trips }) {
  const closing = s.deadlines.find((d) => d.kind === 'closing')
  const [plan, setPlan] = useState({})
  const after = trips.filter((c) => !closing || c.at > closing.due)
  return (
    <Panel><PanelHead title={<>Charters still booked<Compare id="after" /></>} sub={closing ? `Closing is ${dayLong(closing.due)}` : undefined} />
      {after.length > 0 && <div className="px-[25px] pt-5"><Notice tone="warning" title={`${after.length} ${after.length === 1 ? 'trip is' : 'trips are'} booked after the yacht changes hands`}>Decide each one with the buyer before closing. Moving or refunding a trip happens in the charter console.</Notice></div>}
      <ul className="divide-y divide-line-soft/60">{trips.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-4 px-[25px] py-4"><span className="min-w-48 flex-1"><span className="block font-medium">{dayWd(c.at)}, {clock(c.at)} to {clock(c.end)}</span><span className="text-[13px] text-muted">{c.what}</span></span>{after.includes(c) ? <Select aria-label={`Plan for ${dayWd(c.at)}`} className="w-64!" value={plan[c.id] ?? ''} onChange={(e) => setPlan({ ...plan, [c.id]: e.target.value })}><option value="">Not decided</option><option>Buyer will honor it</option><option>Move to another yacht</option><option>Cancel and refund</option></Select> : <span className="text-[13px] text-muted">Before closing, no change</span>}</li>)}{!trips.length && <li className="px-[25px] py-6 text-[13px] text-muted">No trips ahead.</li>}</ul>
    </Panel>
  )
}

const People = ({ s }) => (
  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-5 max-[1100px]:grid-cols-1">
    <Panel><PanelHead title="Everyone on this sale" /><ul className="divide-y divide-line-soft/60">{s.people.map(([role, name, where]) => <li key={role} className="px-[25px] py-3.5"><span className="block font-medium">{name}</span><span className="text-[13px] text-muted">{role}{where && `, ${where}`}</span></li>)}</ul></Panel>
    <FileList of="sale" id={s.id} />
  </div>
)

function Dialogs({ dialog, close, s }) {
  const { db, act } = usePreview()
  const kind = dialog?.kind
  const d = dialog?.d
  const y = yachtOf(db, s.listing)
  const me = staffOf(db, db.me)
  const [f, setF] = useState({ how: 'Accepted in writing', to: d ? addDays(dateOf(d.due > db.now ? d.due : db.now), 7) : '', why: '', agreed: 'Both sides, by email', reason: 'The buyer rejected the yacht after the survey', what: s.deposit.entries.some((e) => e.what === 'Received') ? 'Banked' : 'Received', amount: String(s.deposit.due / 100), note: '', kind: 'Survey', at: '2027-01-18T10:00', who: 'Bayline Marine Survey' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = (/** @type {any} */ change) => { act(change); close() }
  const foot = (label, onClick, disabled = false, variant = 'primary') => <><Button onClick={close}>Cancel</Button><Button variant={variant} disabled={disabled} onClick={onClick}>{label}</Button></>
  const locked = ['Banked', 'Released', 'Returned to buyer'].includes(f.what) && !me.licensed
  const open = s.checklist.filter((k) => !k.done)
  return (
    <>
      <Modal open={kind === 'accept'} onClose={close} title="Record the buyer’s acceptance" description={`This moves ${y.name} to closing.`} footer={foot('Record acceptance', () => save(finishDeadline(s.id, d.id, f.how)))}>
        <ChoiceCards legend="How did the buyer accept?" name="how" columns={1} value={f.how} onChange={(how) => setF({ ...f, how })} options={[{ value: 'Accepted in writing', label: 'Accepted in writing', description: 'As the yacht is' }, { value: 'Accepted with conditions', label: 'Accepted with conditions', description: 'Such as a repair or a lower price. Attach the signed change.' }]} />
      </Modal>
      <Modal open={kind === 'done'} onClose={close} title="Survey and sea trial done" description="The sale moves to the buyer’s decision." footer={foot('Record as done', () => save(finishDeadline(s.id, d.id, 'Both done')))}><p className="text-muted">Add the surveyor’s report under People and papers. It will be private to the buyer’s side.</p></Modal>
      <Modal open={kind === 'move'} onClose={close} title="Agree a new date" description={d && `${d.name}, now ${dayLong(d.due)}. The old date stays on record.`} footer={foot('Save the new date', () => save(moveDeadline(s.id, d.id, `${f.to}T${d.due.slice(11)}`, f.why, f.agreed)), !f.to || !f.why || `${f.to}T23:59` < db.now)}>
        <div className="grid gap-4"><Field label="New date" required><Input type="date" value={f.to} onChange={set('to')} /></Field><Field label="Why" required><Textarea rows={2} value={f.why} onChange={set('why')} /></Field><Field label="Who agreed, and how"><Input value={f.agreed} onChange={set('agreed')} /></Field></div>
      </Modal>
      <Modal open={kind === 'fell'} onClose={close} title="Record that the sale fell through" description={s.outside ? undefined : `${y.name} goes back to live. Backup offers can then be accepted.`} footer={foot('Sale fell through', () => save(fallThrough(s.id, f.reason)), false, 'destructive')}>
        <Field label="Reason"><Select value={f.reason} onChange={set('reason')}><option>The buyer rejected the yacht after the survey</option><option>The buyer’s loan was refused</option><option>The seller withdrew</option><option>No answer by the date</option></Select></Field>
        {s.deposit.entries.length > 0 && <Notice className="mt-4">The deposit isn’t touched. Record its return as a new entry once the money has moved.</Notice>}
      </Modal>
      <Modal open={kind === 'close'} onClose={close} title={`Close the sale of ${y.name}`} description="The listing becomes sold and the commission becomes earned." footer={foot('Close the sale', () => save(closeSale(s.id)), open.length > 0 || s.stage !== 'closing')}>
        {s.stage !== 'closing' ? <Notice tone="warning">Record the buyer’s acceptance first.</Notice> : open.length ? <Notice tone="warning" title={`${open.length} ${open.length === 1 ? 'thing is' : 'things are'} still open`}>{open.map((k) => <p key={k.id}>{k.what}</p>)}</Notice> : <Notice tone="success">Every item on the checklist is done.</Notice>}
      </Modal>
      <Modal open={kind === 'deposit'} onClose={close} title="Add a deposit entry" description="This records what happened. It doesn’t move money. A mistake is fixed with a new entry." footer={foot('Add entry', () => save(addDeposit(s.id, f.what, parseUsd(f.amount), f.note)), !parseUsd(f.amount) || locked)}>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1"><Field label="What happened"><Select value={f.what} onChange={set('what')}><option>Received</option><option>Banked</option><option>Released</option><option>Returned to buyer</option></Select></Field><Field label="Amount"><MoneyInput value={f.amount} onChange={set('amount')} /></Field><Field className="col-span-full" label="Reference"><Input value={f.note} onChange={set('note')} placeholder="Wire reference" /></Field></div>
        {locked && <Notice tone="warning" className="mt-4">Only a licensed broker can record this. Ask {db.staff.filter((x) => x.licensed && x.active).map((x) => x.name).join(' or ')}.</Notice>}
      </Modal>
      <Modal open={kind === 'inspect'} onClose={close} title="Book a trial or survey" footer={foot('Book', () => save(addInspection(s.id, { what: f.kind, at: f.at, result: '' }, f.who)), !f.at)}>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1"><Field label="Kind"><Select value={f.kind} onChange={set('kind')}><option>Survey</option><option>Sea trial</option><option>Haul-out</option></Select></Field><Field label="When"><Input type="datetime-local" value={f.at} onChange={set('at')} /></Field><Field className="col-span-full" label="Surveyor"><Input value={f.who} onChange={set('who')} /></Field></div>
      </Modal>
    </>
  )
}

