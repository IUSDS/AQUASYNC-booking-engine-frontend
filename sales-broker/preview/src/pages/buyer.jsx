import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { DetailList } from '../../../../src/ui/DetailList'
import { Field, Input, MoneyInput, Select } from '../../../../src/ui/Field'
import { Modal } from '../../../../src/ui/Modal'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { cx } from '../../../../src/lib/cx'
import { saveBrief, setNext, toggleShortlist } from '../lib/actions'
import { usePreview } from '../lib/context'
import { parseUsd, usd } from '../lib/money'
import { BUYER_STAGES, STAGES, contactOf, matches, staffOf, yachtOf } from '../lib/rules'
import { addDays, dateOf, dayWd, relDay, stamp } from '../lib/time'
import { A, Photo, Release, Tag, Track } from '../parts'
import { BookAppointment } from './book'
import { Notes } from './contacts'
import { Exchange, OfferForm } from './offers'
import { Compare } from '../compare'

export function Buyer() {
  const { db, act } = usePreview()
  const { id } = useParams()
  const [dialog, setDialog] = useState('')
  const b = db.buyers.find((x) => x.id === id)
  if (!b) return <Navigate to="/buyers" replace />
  const c = contactOf(db, b.contact)
  const sale = db.sales.find((s) => s.id === b.sale)
  const found = matches(db, b)
  const ex = [...new Set(db.offers.filter((o) => o.buyer === b.id).map((o) => o.listing))]
  const visits = db.appointments.filter((a) => a.buyer === b.id && a.status !== 'cancelled')
  return (
    <>
      <nav className="mb-3 text-[13px]"><A to="/buyers">All buyers</A></nav>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="font-display text-[clamp(30px,3vw,40px)] leading-tight font-[450] tracking-[-1.4px]">{c.name}</h1><p className="mt-1 text-muted">{c.city || 'City not given'}. {c.phone || c.email}. With {staffOf(db, b.broker).name}</p></div>
        <div className="flex flex-wrap gap-2.5"><Button onClick={() => setDialog('offer')}>Record an offer</Button><Button variant="primary" onClick={() => setDialog('show')}>Book a showing</Button></div>
      </header>
      <Panel><PanelBody><Track stages={sale ? STAGES : BUYER_STAGES} at={sale ? sale.stage : b.stage} />{sale && <p className="mt-4 text-[13px] text-muted">In a sale: <A to={`/sales/${sale.id}`}>{yachtOf(db, sale.listing).name}, {usd(sale.price)}</A></p>}</PanelBody></Panel>
      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1">
        <div>
          <Panel>
            <PanelHead title={<>Yachts that could suit<Release n={2} /><Compare id="matches" /></>} sub="What fits and what doesn’t, in words. There’s no score to explain." action={b.shortlist.length > 0 && <Button as={Link} to={`/shortlist/${b.id}`}>See the shortlist page</Button>} />
            <ul className="divide-y divide-line-soft/60">
              {found.map(({ l, why, ok }) => {
                const on = b.shortlist.includes(l.id)
                return (
                  <li key={l.id} className="flex gap-4 px-[25px] py-4 max-[600px]:flex-col max-[600px]:px-4">
                    <Photo name={l.photos[0]} alt="" className="h-20 w-28 shrink-0 rounded-xl max-[600px]:h-36 max-[600px]:w-full" />
                    <div className="min-w-0 flex-1"><p className="flex flex-wrap justify-between gap-x-3"><A to={`/listings/${l.id}`} className="text-ink!">{l.name}</A><span className="tabular-nums">{usd(l.price)}</span></p><p className="mt-1 text-[13px] text-muted">Fits {ok} of {why.length}{l.visibility === 'firm' && '. Firm only, so ask the owner first'}</p><ul className="mt-2 flex flex-wrap gap-1.5">{why.map((w) => <li key={w.text} className={cx('rounded-md px-2 py-1 text-xs', w.ok ? 'bg-[#edf2f8] text-ink-soft' : 'bg-status-warning-bg text-status-warning-fg')}>{w.text}</li>)}</ul></div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5"><Button size="small" aria-pressed={on} onClick={() => act(toggleShortlist(b.id, l.id))}>{on ? 'On shortlist' : 'Add to shortlist'}</Button>{b.likes.includes(l.id) && <span className="text-xs text-accent-strong">Buyer likes it</span>}</div>
                  </li>
                )
              })}
              {!found.length && <li className="px-[25px] py-6 text-[13px] text-muted">None of our live listings fit this brief.</li>}
            </ul>
            {b.shortlist.length > 0 && <p className="border-t border-line-soft/60 px-[25px] py-3.5 text-[13px] text-muted">{b.opened ? `Shortlist last opened ${stamp(b.opened)}. Liking a yacht isn’t an offer.` : 'The buyer hasn’t opened the shortlist yet.'}</p>}
          </Panel>
          {ex.length > 0 && <Panel><PanelHead title="Offers" /><PanelBody className="grid gap-4">{ex.map((l) => <Exchange key={l} listing={l} buyer={b.id} showYacht />)}</PanelBody></Panel>}
        </div>
        <div>
          <NextStep key={b.next?.what ?? 'none'} b={b} />
          <Panel><PanelHead title="Brief" action={<Button size="small" onClick={() => setDialog('brief')}>Edit</Button>} /><PanelBody><DetailList columns={2} items={[['Budget', usd(b.brief.budget)], ['Length', `${b.brief.min} to ${b.brief.max} ft`], ['Type', b.brief.type], ['Built after', b.brief.from], ['Cabins', `${b.brief.cabins} or more`], ['Where', b.brief.place], ['Use', b.brief.use], ['Paying with', b.brief.money], ['When', b.brief.when], ['Yacht to sell', b.brief.trade || 'None']].map(([label, value]) => ({ label, value }))} /></PanelBody></Panel>
          <Panel><PanelHead title="Showings and trials" /><ul className="divide-y divide-line-soft/60">{visits.map((a) => <li key={a.id} className="flex items-center gap-3 px-[25px] py-3.5"><span className="flex-1"><span className="block font-medium">{yachtOf(db, a.listing).name}</span><span className="text-[13px] text-muted">{a.kind}, {dayWd(a.at)}{a.note && `. ${a.note}`}</span></span><Tag>{a.status === 'booked' ? (a.at < db.now ? 'Needs an outcome' : 'Booked') : a.status === 'attended' ? 'Attended' : 'No-show'}</Tag></li>)}{!visits.length && <li className="px-[25px] py-6 text-[13px] text-muted">None yet.</li>}</ul></Panel>
          <Notes on={b.contact} />
        </div>
      </div>
      <BookAppointment key={`s${dialog}`} open={dialog === 'show'} onClose={() => setDialog('')} buyer={b.id} listing={b.shortlist.find((x) => db.listings.some((l) => l.id === x && l.status === 'live')) ?? 'solenne'} />
      <OfferForm key={`o${dialog}`} open={dialog === 'offer'} onClose={() => setDialog('')} buyer={b.id} />
      <Brief key={`b${dialog}`} open={dialog === 'brief'} onClose={() => setDialog('')} b={b} />
    </>
  )
}

function NextStep({ b }) {
  const { db, act } = usePreview()
  const [what, setWhat] = useState('')
  const [due, setDue] = useState(addDays(dateOf(db.now), 1))
  return (
    <Panel><PanelHead title="Next step" /><PanelBody>
      {b.next ? <div className="flex items-center justify-between gap-4"><p><span className="font-medium">{b.next.what}</span><span className="block text-[13px] text-muted">{relDay(db.now, b.next.due)}</span></p><Button size="small" onClick={() => act(setNext('buyers', b.id, null))}>Done</Button></div> : (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); act(setNext('buyers', b.id, { what, due })) }}><Field label="What happens next?"><Input value={what} onChange={(e) => setWhat(e.target.value)} placeholder="Call about Saturday" /></Field><div className="flex items-end gap-3"><Field label="By" className="flex-1"><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field><Button type="submit" variant="primary" disabled={!what || !due}>Save</Button></div></form>
      )}
    </PanelBody></Panel>
  )
}

function Brief({ open, onClose, b }) {
  const { act } = usePreview()
  const [f, setF] = useState({ ...b.brief, budget: String(b.brief.budget / 100) })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const num = (label, k) => <Field label={label}><Input type="number" value={f[k]} onChange={set(k)} /></Field>
  const txt = (label, k) => <Field label={label}><Input value={f[k]} onChange={set(k)} /></Field>
  return (
    <Modal open={open} onClose={onClose} title="Edit the brief" description="Matches update as soon as you save." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => { act(saveBrief(b.id, { ...f, budget: parseUsd(f.budget), min: Number(f.min), max: Number(f.max), from: Number(f.from), cabins: Number(f.cabins) })); onClose() }}>Save brief</Button></>}>
      <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
        <Field label="Budget"><MoneyInput value={f.budget} onChange={set('budget')} /></Field>
        <Field label="Type"><Select value={f.type} onChange={set('type')}><option>Motor yacht</option><option>Sailing yacht</option><option>Catamaran</option></Select></Field>
        {num('Shortest, ft', 'min')}{num('Longest, ft', 'max')}{num('Built after', 'from')}{num('Cabins, at least', 'cabins')}{txt('Where', 'place')}{txt('Use', 'use')}{txt('Paying with', 'money')}{txt('When', 'when')}{txt('Yacht to sell', 'trade')}
      </div>
    </Modal>
  )
}
