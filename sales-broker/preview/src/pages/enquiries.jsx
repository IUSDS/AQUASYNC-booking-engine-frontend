import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { DetailList } from '../../../../src/ui/DetailList'
import { EmptyState } from '../../../../src/ui/EmptyState'
import { Field, Input, Select, Textarea } from '../../../../src/ui/Field'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel } from '../../../../src/ui/Panel'
import { Tabs } from '../../../../src/ui/Tabs'
import { cx } from '../../../../src/lib/cx'
import { addEnquiry, assignEnquiry, convertEnquiry, replyEnquiry } from '../lib/actions'
import { usePreview } from '../lib/context'
import { usd } from '../lib/money'
import { contactOf, staffOf, waiting, yachtOf } from '../lib/rules'
import { span, stamp } from '../lib/time'
import { A, Photo, Release, Tag } from '../parts'
import { BookAppointment } from './book'
import { Compare } from '../compare'

export function Enquiries() {
  const { db } = usePreview()
  const { id } = useParams()
  const navigate = useNavigate()
  const [view, setView] = useState('all')
  const [adding, setAdding] = useState(false)
  const groups = { all: db.enquiries, waiting: db.enquiries.filter((e) => !e.replied), mine: db.enquiries.filter((e) => e.owner === db.me) }
  const list = [...groups[view]].sort((a, b) => Number(Boolean(a.replied)) - Number(Boolean(b.replied)) || b.at.localeCompare(a.at))
  const open = db.enquiries.find((e) => e.id === id) ?? list[0]

  return (
    <>
      <PageHeader title={<>Enquiries<Compare id="enquiries" /></>} sub="Everyone who has asked to buy or sell, in one inbox. Each one has an owner from the moment it arrives." actions={<Button variant="primary" onClick={() => setAdding(true)}>Add an enquiry</Button>} />
      <Tabs className="mb-5" label="Which enquiries" value={view} onChange={setView} items={[{ key: 'all', label: 'All', count: groups.all.length }, { key: 'waiting', label: 'Waiting', count: groups.waiting.length }, { key: 'mine', label: 'Mine', count: groups.mine.length }]} />
      {open ? (
        <div className="grid grid-cols-[minmax(300px,380px)_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1">
          <Panel className={cx('max-[1000px]:mb-0', id && 'max-[1000px]:hidden')}>
            <ul className="divide-y divide-line-soft/60">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" aria-current={open.id === e.id || undefined} onClick={() => navigate(`/enquiries/${e.id}`)} className={cx('block w-full px-5 py-4 text-left', open.id === e.id ? 'bg-accent-wash/70' : 'hover:bg-row-hover')}>
                    <span className="flex items-baseline justify-between gap-3"><span className="font-medium">{e.name}</span><span className={cx('text-xs', e.replied ? 'text-muted' : waiting(db, e) > 60 ? 'font-medium text-status-critical-fg' : 'font-medium text-accent-strong')}>{e.replied ? `Replied in ${span(waiting(db, e))}` : `Waiting ${span(waiting(db, e))}`}</span></span>
                    <span className="mt-1 line-clamp-2 block text-[13px] leading-relaxed text-muted">{e.message}</span>
                    <span className="mt-1.5 block text-xs text-ink-soft">{e.kind === 'sell' ? 'Selling' : `Buying${e.listing ? `, ${yachtOf(db, e.listing).name}` : ''}`}. {staffOf(db, e.owner).name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <div className={cx('min-w-0', !id && 'max-[1000px]:hidden')}><nav className="mb-3 text-[13px] min-[1001px]:hidden"><A to="/enquiries">All enquiries</A></nav><One key={open.id} e={open} /></div>
        </div>
      ) : <Panel><EmptyState icon="chat" title="Nobody is waiting">New enquiries from your website, forms and phone calls appear here.</EmptyState></Panel>}
      <Add open={adding} onClose={() => setAdding(false)} />
    </>
  )
}

function One({ e }) {
  const { db, act } = usePreview()
  const [showing, setShowing] = useState(false)
  const l = e.listing ? db.listings.find((x) => x.id === e.listing) : null
  const known = contactOf(db, e.contact)
  const buyer = db.buyers.find((b) => b.contact === e.contact)
  const first = e.name.split(' ')[0]
  const me = staffOf(db, e.owner)
  const [text, setText] = useState(
    e.kind === 'sell'
      ? `Hi ${first},\n\nThank you for telling us about your yacht. I’d like to see it before I give you a figure. Would Thursday or Friday suit you?\n\n${me.name}\nMarlowe Reef Yacht Sales`
      : `Hi ${first},\n\nThank you for asking about ${l?.name ?? 'our yachts'}.${l ? ` ${l.status === 'live' ? 'Yes, it’s for sale' : 'It’s under contract at the moment'}, asking ${usd(l.price)}, and it’s in ${l.place}.` : ''} When would you like to come and see it?\n\n${me.name}\nMarlowe Reef Yacht Sales`,
  )
  return (
    <Panel className="p-[25px] max-[600px]:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-display text-2xl font-[500] tracking-[-0.7px]">{e.name}</h2><p className="mt-1 text-[13px] text-muted">{stamp(e.at)}, from {e.source.toLowerCase()}</p></div>
        <Tag>{e.replied ? 'Replied' : 'Waiting'}</Tag>
      </div>
      <blockquote className="my-5 max-w-2xl text-[16px] leading-relaxed">{e.message}</blockquote>
      {l && (
        <Link to={`/listings/${l.id}`} className="lift mb-5 flex items-center gap-4 rounded-2xl border border-line bg-white/80 p-3">
          <Photo name={l.photos[0]} alt="" className="h-16 w-24 rounded-xl" />
          <span className="min-w-0 flex-1"><span className="block font-medium">{l.name}</span><span className="text-[13px] text-muted">{l.length} ft {l.type.toLowerCase()}, {l.place}</span></span>
          <span className="text-right"><span className="mb-1 block font-medium tabular-nums">{usd(l.price)}</span><Tag>{l.status === 'contract' ? 'Under contract' : l.status === 'live' ? 'Live' : 'Sold'}</Tag></span>
        </Link>
      )}
      {known && (
        <Notice className="mb-5" title={`${known.name} is already in Contacts`} action={<A to={`/contacts/${known.id}`} className="text-[13px]">Open contact</A>}>
          {known.roles.includes('Charter guest') ? 'A past charter guest. ' : ''}Same email address. Nothing is merged unless you say so.
        </Notice>
      )}
      <DetailList className="mb-6" items={[{ label: 'Email', value: e.email }, { label: 'Phone', value: e.phone || 'Not given' }, { label: 'Why this owner', value: e.why }]} />
      <div className="mb-6 max-w-sm"><Field label="Owner"><Select value={e.owner} onChange={(x) => act(assignEnquiry(e.id, x.target.value))}>{db.staff.filter((s) => s.active && !s.invited).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field></div>
      {!e.replied && (
        <div className="mb-6">
          <Compare id="reply" className="mb-2.5 ml-0!" /><Field label={<>Your reply<Release n={2} /></>} hint="Drafted from the listing’s own facts. Check it before you send."><Textarea rows={8} value={text} onChange={(x) => setText(x.target.value)} /></Field>
          <Button className="mt-3" variant="primary" onClick={() => act(replyEnquiry(e.id))}>Record as replied</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2.5 border-t border-line pt-5">
        {e.kind === 'buy' && (buyer ? <Button as={Link} to={`/buyers/${buyer.id}`}>Open as a buyer</Button> : <Button onClick={() => act(convertEnquiry(e.id, 'buyer'))}>Add to buyers</Button>)}
        {e.kind === 'sell' && (e.converted ? <Button as={Link} to="/sellers">Open Sellers</Button> : <Button onClick={() => act(convertEnquiry(e.id, 'seller'))}>Add to sellers</Button>)}
        {buyer && l && l.status === 'live' && <Button onClick={() => setShowing(true)}>Book a showing</Button>}
      </div>
      <BookAppointment key={String(showing)} open={showing} onClose={() => setShowing(false)} listing={l?.id} buyer={buyer?.id} />
    </Panel>
  )
}

function Add({ open, onClose }) {
  const { db, act } = usePreview()
  const [f, setF] = useState({ kind: 'buy', name: '', email: '', phone: '', listing: '', message: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const known = f.email.includes('@') && db.contacts.find((c) => c.email.toLowerCase() === f.email.trim().toLowerCase())
  return (
    <Modal open={open} onClose={onClose} title="Add an enquiry" description="For a call, a walk-in or a business card." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!f.name || !f.email} onClick={() => { act(addEnquiry(f)); onClose() }}>Add enquiry</Button></>}>
      <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
        <Field label="They want to"><Select value={f.kind} onChange={set('kind')}><option value="buy">Buy</option><option value="sell">Sell</option></Select></Field>
        <Field label="Yacht"><Select value={f.listing} onChange={set('listing')} disabled={f.kind === 'sell'}><option value="">No yacht in mind</option>{db.listings.filter((l) => l.status === 'live').map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
        <Field label="Name" required><Input value={f.name} onChange={set('name')} /></Field>
        <Field label="Email" required><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field className="col-span-full" label="What they said"><Textarea value={f.message} onChange={set('message')} /></Field>
      </div>
      {known && <Notice className="mt-4" title={`${known.name} is already in Contacts`}>This enquiry will be linked to them.</Notice>}
    </Modal>
  )
}
