import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../../../../src/ui/Avatar'
import { Button } from '../../../../src/ui/Button'
import { DetailList } from '../../../../src/ui/DetailList'
import { Checkbox, Field, Input, Textarea } from '../../../../src/ui/Field'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { cx } from '../../../../src/lib/cx'
import { addNote } from '../lib/actions'
import { usePreview } from '../lib/context'
import { usd } from '../lib/money'
import { LISTING_STATUS, contactOf, staffOf, stageName, yachtOf } from '../lib/rules'
import { dayFull, stamp } from '../lib/time'
import { A, Switcher } from '../parts'
import { Compare } from '../compare'

export function Contacts() {
  const { db } = usePreview()
  const { id } = useParams()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('all')
  const list = db.contacts.filter((c) => (role === 'all' || c.roles.includes(role)) && `${c.name} ${c.city} ${c.email}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name))
  const c = contactOf(db, id ?? null) ?? list[0]
  return (
    <>
      <PageHeader title="Contacts" sub="One record per person or company. The same person can buy, sell and charter." />
      <div className="mb-5 flex flex-wrap gap-3"><Input aria-label="Search contacts" placeholder="Name, city or email" className="w-64!" value={q} onChange={(e) => setQ(e.target.value)} /><Switcher label="Role" value={role} onChange={setRole} options={[['all', 'All'], ['Buyer', 'Buyers'], ['Seller', 'Sellers'], ['Charter guest', 'Charter guests']]} /></div>
      <div className="grid grid-cols-[340px_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1">
        <Panel className={cx('max-[1000px]:mb-0', id && 'max-[1000px]:hidden')}><ul className="thin-scroll max-h-[720px] divide-y divide-line-soft/60 overflow-y-auto max-[1000px]:max-h-none">{list.map((x) => <li key={x.id}><button type="button" aria-current={x.id === c?.id || undefined} onClick={() => navigate(`/contacts/${x.id}`)} className={cx('flex w-full items-center gap-3 px-5 py-3 text-left', x.id === c?.id ? 'bg-accent-wash/70' : 'hover:bg-row-hover')}><Avatar name={x.name} size="small" /><span className="min-w-0"><span className="block font-medium">{x.name}</span><span className="text-[13px] text-muted">{x.roles.join(' and ')}</span></span></button></li>)}{!list.length && <li className="p-5 text-[13px] text-muted">Nobody matches.</li>}</ul></Panel>
        {c && <div className={cx('min-w-0', !id && 'max-[1000px]:hidden')}><nav className="mb-3 text-[13px] min-[1001px]:hidden"><A to="/contacts">All contacts</A></nav><One c={c} /></div>}
      </div>
    </>
  )
}

function One({ c }) {
  const { db } = usePreview()
  const buyer = db.buyers.find((b) => b.contact === c.id)
  const history = [
    ...db.enquiries.filter((e) => e.contact === c.id).map((e) => ({ at: e.at, to: `/enquiries/${e.id}`, text: `Enquired${e.listing ? ` about ${yachtOf(db, e.listing).name}` : ''}, from ${e.source.toLowerCase()}` })),
    ...db.appointments.filter((a) => a.buyer === c.id && a.status !== 'cancelled').map((a) => ({ at: a.at, to: '/calendar', text: `${a.kind} on ${yachtOf(db, a.listing).name}, ${a.status === 'attended' ? 'attended' : a.status === 'no-show' ? 'didn’t come' : 'booked'}` })),
    ...db.offers.filter((o) => o.buyer === c.id && o.by === 'buyer').map((o) => ({ at: o.at, to: `/listings/${o.listing}/interest`, text: `Offered ${usd(o.amount)} for ${yachtOf(db, o.listing).name}` })),
    ...db.sales.filter((s) => s.buyer === c.id).map((s) => ({ at: s.accepted, to: `/sales/${s.id}`, text: `Agreed to buy ${yachtOf(db, s.listing).name}. Now: ${stageName(s.stage).toLowerCase()}` })),
    ...db.listings.filter((l) => l.seller === c.id && l.listed).map((l) => ({ at: l.listed, to: `/listings/${l.id}`, text: `Listed ${l.name} with us. Now: ${LISTING_STATUS[l.status].toLowerCase()}` })),
    ...(c.id === 'kapoor' ? [{ at: '2025-12-27T10:00', text: 'Chartered Solenne for a day, 8 guests' }] : c.id === 'ferreira' ? [{ at: '2026-03-28T13:00', text: 'Chartered Windrose for a sunset sail, 6 guests' }] : []),
  ].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <>
      <Panel><PanelHead title={c.name} sub={`${c.company ? 'Company. ' : ''}${c.roles.join(' and ')}, since ${dayFull(c.since)}`} action={buyer && <Button as={Link} to={`/buyers/${buyer.id}`}>Open as a buyer</Button>} /><PanelBody><DetailList items={[{ label: 'Email', value: c.email }, { label: 'Phone', value: c.phone || 'Not given' }, { label: 'City', value: c.city || 'Not given' }, { label: 'Broker', value: staffOf(db, c.broker).name }, { label: 'Best way to reach', value: c.prefers || 'Not asked' }, { label: 'Related people', value: c.related.length ? c.related.map((r) => `${r.name} (${r.as.toLowerCase()})`).join(', ') : 'None' }]} /></PanelBody></Panel>
      <div className="grid grid-cols-2 items-start gap-5 max-[1250px]:grid-cols-1">
        <Panel><PanelHead title="History" /><ol className="divide-y divide-line-soft/60">{history.map((h) => <li key={h.at + h.text} className="px-[25px] py-3.5">{h.to ? <Link to={h.to} className="hover:underline">{h.text}</Link> : <span>{h.text}</span>}<span className="mt-0.5 block text-[13px] text-muted">{dayFull(h.at)}</span></li>)}{!history.length && <li className="px-[25px] py-6 text-[13px] text-muted">Nothing yet.</li>}</ol></Panel>
        <Notes on={c.id} />
      </div>
    </>
  )
}

/** Notes on one person. A private one shows only to whoever wrote it. */
export function Notes({ on }) {
  const { db, act } = usePreview()
  const [text, setText] = useState('')
  const [mine, setMine] = useState(false)
  const list = db.notes.filter((n) => n.on === on && (n.open || n.by === db.me))
  return (
    <Panel><PanelHead title={<>Notes<Compare id="notes" /></>} /><PanelBody>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); act(addNote(on, text, !mine)); setText('') }}>
        <Field label="New note"><Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <div className="flex flex-wrap items-center gap-3"><Checkbox className="flex-1" label="Only I can read this" checked={mine} onChange={(e) => setMine(e.target.checked)} /><Button type="submit" disabled={!text.trim()}>Save note</Button></div>
      </form>
      <ul className="mt-4 grid gap-3">{list.map((n) => <li key={n.id} className="rounded-2xl bg-[#f1f5fb] px-4 py-3"><p className="leading-relaxed">{n.text}</p><p className="mt-1 text-xs text-muted">{staffOf(db, n.by).name}, {stamp(n.at)}{!n.open && '. Only you can read this'}</p></li>)}</ul>
    </PanelBody></Panel>
  )
}
