import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { DetailList } from '../../../../src/ui/DetailList'
import { EmptyState } from '../../../../src/ui/EmptyState'
import { Field, MoneyInput, Select, Textarea } from '../../../../src/ui/Field'
import { Icon } from '../../../../src/ui/Icon'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { Table, Td, Th } from '../../../../src/ui/Table'
import { Tabs } from '../../../../src/ui/Tabs'
import { cx } from '../../../../src/lib/cx'
import { changePrice, patchListing, putLive, signAgreement, togglePublication } from '../lib/actions'
import { usePreview } from '../lib/context'
import { parseUsd, usd } from '../lib/money'
import { LISTING_STATUS, activeSaleFor, contactOf, daysLive, matches, readiness, staffOf } from '../lib/rules'
import { addDays, clock, dayFull, dayShort, dayWd, relDay } from '../lib/time'
import { A, Photo, Release, Tag, Toggle } from '../parts'
import { BookAppointment } from './book'
import { FileList } from './documents'
import { Exchange, OfferForm } from './offers'
import { Compare } from '../compare'

export function Listing() {
  const { db, act, labels } = usePreview()
  const { id, tab = 'overview' } = useParams()
  const [dialog, setDialog] = useState('')
  const l = db.listings.find((x) => x.id === id)
  if (!l) return <Navigate to="/listings" replace />
  const seller = contactOf(db, l.seller)
  const base = `/listings/${l.id}`
  const tabs = [['overview', 'Overview'], ['yacht', 'Yacht'], ['photos', 'Photos'], ['agreement', 'Agreement'], ['interest', 'Interest'], ['shown', 'Shown register'], l.charters && ['charters', 'Charters'], ['papers', 'Papers'], ['publishing', 'Publishing'], ['update', labels ? 'Seller update (Release 2)' : 'Seller update']].filter(Boolean)

  return (
    <>
      <nav className="mb-3 text-[13px]"><A to="/listings">All listings</A></nav>
      <section className="mb-5 grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] overflow-hidden rounded-card bg-white/85 max-[900px]:grid-cols-1">
        <div className="relative min-h-[300px] max-[900px]:min-h-[220px]"><Photo name={l.photos[0]} alt={`${l.name}, representative photo`} className="absolute inset-0 size-full" /></div>
        <div className="flex flex-col p-7 max-[600px]:p-5">
          <div className="flex flex-wrap items-center gap-2"><Tag>{LISTING_STATUS[l.status]}</Tag><Tag>{l.visibility === 'firm' ? 'Firm only' : 'Public'}</Tag><span className="ml-auto text-xs text-muted">{l.ref}</span></div>
          <h1 className="mt-4 font-display text-[clamp(30px,3vw,42px)] leading-tight font-[480] tracking-[-1.5px]">{l.name}</h1>
          <p className="mt-1 text-muted">{l.year || ''} {l.builder} {l.model}, {l.length} ft. {l.place}</p>
          <p className="mt-5 font-display text-[28px] tracking-[-0.9px] tabular-nums">{usd(l.price)}</p>
          <p className="text-[13px] text-muted">{l.status === 'preparing' ? 'Not launched yet' : `Asking price, ${daysLive(db, l)} days listed`}</p>
          <div className="mt-auto flex flex-wrap gap-2.5 pt-6">
            {l.status === 'live' && <Button variant="primary" onClick={() => setDialog('show')}>Book a showing</Button>}
            {['live', 'contract'].includes(l.status) && <Button onClick={() => setDialog('offer')}>Record an offer</Button>}
            {['live', 'preparing'].includes(l.status) && <Button onClick={() => setDialog('price')}>Change price</Button>}
            {activeSaleFor(db, l.id) && <Button as={Link} variant="primary" to={`/sales/${activeSaleFor(db, l.id).id}`}>Open the sale</Button>}
            {l.status === 'live' && l.visibility === 'public' && <Button as={Link} to={`/public/${l.id}`}>See the public page</Button>}
          </div>
        </div>
      </section>
      <Tabs className="mb-5" label="Parts of this listing" items={tabs.map(([key, label]) => ({ key, label, to: key === 'overview' ? base : `${base}/${key}`, end: true }))} />
      {tab === 'overview' && <Overview l={l} seller={seller} />}
      {tab === 'yacht' && <Yacht l={l} />}
      {tab === 'photos' && <Photos l={l} />}
      {tab === 'agreement' && <Agreement l={l} act={act} />}
      {tab === 'interest' && <Interest l={l} />}
      {tab === 'shown' && <Shown l={l} />}
      {tab === 'charters' && <Charters l={l} />}
      {tab === 'papers' && <FileList of="listing" id={l.id} />}
      {tab === 'publishing' && <Publishing l={l} act={act} />}
      {tab === 'update' && <Update l={l} seller={seller} />}
      <PriceDialog key={`p${dialog}`} open={dialog === 'price'} onClose={() => setDialog('')} l={l} />
      <BookAppointment key={`b${dialog}`} open={dialog === 'show'} onClose={() => setDialog('')} listing={l.id} />
      <OfferForm key={`o${dialog}`} open={dialog === 'offer'} onClose={() => setDialog('')} listing={l.id} />
    </>
  )
}

function Overview({ l, seller }) {
  const { db, act } = usePreview()
  const checks = readiness(l)
  const missing = checks.filter((c) => !c.done)
  const fixes = {
    agreement: ['Record as signed', () => act(signAgreement(l.id))],
    photos: ['Add sample photos', () => act(patchListing(l.id, { photos: [...new Set([...l.photos, 'cruiser', 'saloon', 'marina'])].slice(0, 3) }, 'Photos added'))],
    words: ['Use the draft', () => act(patchListing(l.id, { words: `A ${l.year || ''} ${l.builder} ${l.model} with ${l.hours || 'few'} engine hours, kept in ${l.place.split(',')[0] || 'Florida'}. ${l.cabins ? `Sleeps ${l.sleeps} in ${l.cabins} cabins and ` : ''}cruises at ${l.cruise || 20} knots.` }, 'Description added'))],
    specs: ['Use builder’s figures', () => act(patchListing(l.id, { year: l.year || 2018, cabins: l.cabins || 3, sleeps: l.sleeps || 6, engines: l.engines || '2 × 600 hp diesel', beam: l.beam || "15' 0\"", draft_ft: l.draft_ft || "4' 0\"", hull: 'Fiberglass', cruise: l.cruise || 20 }, 'Specifications filled in'))],
  }
  const interested = db.buyers.map((b) => ({ b, m: matches(db, b).find((m) => m.l.id === l.id) })).filter((x) => x.m && !x.b.sale).sort((a, b) => b.m.ok - a.m.ok)
  return (
    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1">
      <div>
        {l.status === 'preparing' && (
          <Panel>
            <PanelHead title={<>Ready to launch?<Compare id="launch" /></>} sub={missing.length ? `${checks.length - missing.length} of ${checks.length} done` : 'Everything is in place'} action={<Button variant="primary" disabled={missing.length > 0} onClick={() => act(putLive(l.id))}>Put live</Button>} />
            <ul className="divide-y divide-line-soft/60">
              {checks.map((c) => (
                <li key={c.key} className="flex min-h-[60px] items-center gap-3 px-[25px] py-3">
                  <span className={cx('grid size-6 place-items-center rounded-full', c.done ? 'bg-accent text-white' : 'border-[1.5px] border-hairline')}>{c.done && <Icon name="check" size={14} />}</span>
                  <span className={cx('flex-1', c.done && 'text-muted')}>{c.what}</span>
                  {!c.done && fixes[c.key] && <Button size="small" onClick={fixes[c.key][1]}>{fixes[c.key][0]}</Button>}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel><PanelHead title="Price history" /><PanelBody className="py-4">
          <ol className="divide-y divide-line">
            {[...l.prices].reverse().map((p) => <li key={p.at + p.to} className="flex gap-5 py-3"><span className="w-24 shrink-0 text-[13px] text-muted">{dayFull(p.at)}</span><span className="flex-1"><span className="font-medium tabular-nums">{usd(p.to)}</span>{p.from && <span className="text-[13px] text-muted">, from {usd(p.from)}</span>}<span className="mt-0.5 block text-[13px] text-muted">{p.why}</span></span></li>)}
          </ol>
        </PanelBody></Panel>
        {l.words && <Panel><PanelHead title="Description" /><PanelBody><p className="max-w-2xl text-[15px] leading-relaxed text-ink-soft">{l.words}</p></PanelBody></Panel>}
      </div>
      <div>
        <Panel><PanelHead title="Owner and broker" /><PanelBody><DetailList columns={2} items={[{ label: 'Owner', value: seller ? <A to={`/contacts/${seller.id}`}>{seller.name}</A> : 'Not set' }, { label: 'Listing broker', value: staffOf(db, l.broker).name }, { label: 'Agreement', value: l.agreement.signed ? `Until ${dayFull(l.agreement.to)}` : 'Not signed yet' }, { label: 'Commission', value: `${l.agreement.rate}%` }]} /></PanelBody></Panel>
        <Panel><PanelHead title={<>Buyers this could suit<Release n={2} /><Compare id="fit" /></>} sub="From their briefs. The reasons are shown, so you can judge." />
          <ul className="divide-y divide-line-soft/60">
            {interested.map(({ b, m }) => <li key={b.id}><Link to={`/buyers/${b.id}`} className="block px-[25px] py-4 hover:bg-row-hover"><span className="flex justify-between gap-3 font-medium">{contactOf(db, b.contact).name}<span className="text-[13px] font-normal text-muted">Fits {m.ok} of {m.why.length}</span></span><span className="mt-1 block text-[13px] text-muted">{m.why.filter((w) => !w.ok).map((w) => w.text).join('. ') || 'Meets everything in the brief'}</span></Link></li>)}
            {!interested.length && <li className="px-[25px] py-6 text-[13px] text-muted">No open buyer’s brief fits this yacht.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  )
}

const Yacht = ({ l }) => (
  <Panel><PanelHead title="Specifications" sub="The same yacht record the charter console uses, so nothing is typed twice." /><PanelBody><DetailList items={[['Builder', l.builder], ['Model', l.model], ['Year', l.year], ['Length', `${l.length} ft`], ['Beam', l.beam], ['Draft', l.draft_ft], ['Type', l.type], ['Hull', l.hull], ['Engines', l.engines], ['Engine hours', l.hours?.toLocaleString('en-US')], ['Cruising speed', l.cruise ? `${l.cruise} knots` : ''], ['Cabins', l.cabins], ['Sleeps', l.sleeps], ['Lies in', l.place]].map(([label, value]) => ({ label, value: value || 'Not filled in' }))} /></PanelBody></Panel>
)

function Photos({ l }) {
  const { act } = usePreview()
  if (!l.photos.length) return <Panel><EmptyState icon="image" title="No photos yet" action={<Button onClick={() => act(patchListing(l.id, { photos: ['cruiser', 'saloon', 'marina'] }, 'Photos added'))}>Add sample photos</Button>}>A listing needs three before it can go live.</EmptyState></Panel>
  return (
    <Panel><PanelHead title="Photos" sub="The first one is the cover, on the website and everywhere else." /><PanelBody>
      <ul className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-2 max-[500px]:grid-cols-1">{l.photos.map((p, i) => <li key={p}><Photo name={p} alt={`Photo ${i + 1}, representative`} className="aspect-[3/2] w-full rounded-2xl" /><div className="mt-2 flex min-h-8 items-center justify-between text-[13px]"><span className="text-muted">Photo {i + 1}</span>{i === 0 ? <span className="font-medium text-accent-strong">Cover</span> : <button type="button" className="min-h-8 font-medium text-accent-strong hover:underline" onClick={() => act(patchListing(l.id, { photos: [p, ...l.photos.filter((x) => x !== p)] }, 'Cover photo changed'))}>Make cover</button>}</div></li>)}</ul>
    </PanelBody></Panel>
  )
}

function Agreement({ l, act }) {
  const { db } = usePreview()
  const a = l.agreement
  const notice = addDays(a.to, -a.noticeDays)
  return (
    <Panel><PanelHead title={<>{a.type} agreement<Compare id="agreement" /></>} sub="We’re the only firm the owner lists with. Any firm may bring the buyer." action={a.signed ? <Tag>Signed</Tag> : <Button variant="primary" onClick={() => act(signAgreement(l.id))}>Record as signed</Button>} /><PanelBody>
      <DetailList items={[{ label: 'Starts', value: dayFull(a.from) }, { label: 'Ends', value: dayFull(a.to), hint: relDay(db.now, a.to) }, { label: 'Then', value: a.renews ? 'Renews for one year' : 'Ends' }, { label: 'Last day to give notice', value: a.renews ? dayFull(notice) : 'Not needed', hint: a.renews ? `${a.noticeDays} days before it ends, ${relDay(db.now, notice)}` : undefined }, { label: 'Commission', value: `${a.rate}% of the sale price`, hint: a.minimum ? `At least ${usd(a.minimum)}` : undefined }, { label: 'Protected after it ends', value: `${a.protectionMonths} months`, hint: 'For buyers on the shown register' }]} />
      <Notice className="mt-6">When the agreement ends, send the owner the shown register. Commission is still due if one of those buyers buys within {a.protectionMonths} months.</Notice>
    </PanelBody></Panel>
  )
}

function Interest({ l }) {
  const { db } = usePreview()
  const exchanges = [...new Set(db.offers.filter((o) => o.listing === l.id).map((o) => o.buyer))]
  const people = db.buyers.filter((b) => b.shortlist.includes(l.id) || exchanges.includes(b.id) || db.appointments.some((a) => a.listing === l.id && a.buyer === b.id))
  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1">
      <Panel><PanelHead title={<>Offers<Compare id="interest" /></>} sub="Each step stays exactly as it was sent" /><PanelBody className="grid gap-4">{exchanges.map((b) => <Exchange key={b} listing={l.id} buyer={b} />)}{!exchanges.length && <p className="py-4 text-[13px] text-muted">No offers yet.</p>}</PanelBody></Panel>
      <Panel><PanelHead title="Everyone interested" />
        <ul className="divide-y divide-line-soft/60">{people.map((b) => {
          const seen = db.appointments.filter((a) => a.listing === l.id && a.buyer === b.id && a.status === 'attended')
          const next = db.appointments.find((a) => a.listing === l.id && a.buyer === b.id && a.status === 'booked')
          return <li key={b.id}><Link to={`/buyers/${b.id}`} className="block px-[25px] py-4 hover:bg-row-hover"><span className="font-medium">{contactOf(db, b.contact).name}</span><span className="mt-0.5 block text-[13px] text-muted">{[exchanges.includes(b.id) && 'Made an offer', seen.length && `Seen it ${dayShort(seen[0].at)}`, next && `Showing ${dayWd(next.at)}`].filter(Boolean).join('. ') || 'On the shortlist'}</span></Link></li>
        })}{!people.length && <li className="px-[25px] py-6 text-[13px] text-muted">Nobody yet.</li>}</ul>
      </Panel>
    </div>
  )
}

function Shown({ l }) {
  const { db, act } = usePreview()
  const rows = db.introductions.filter((i) => i.listing === l.id)
  const copy = () => {
    const text = ['Buyer,Date,Shown by,How', ...rows.map((r) => [contactOf(db, r.buyer).name, r.at, staffOf(db, r.by).name, r.how].join(','))].join('\n')
    const said = (/** @type {string} */ s) => act(() => s)
    if (!navigator.clipboard) return said('Copying isn’t available here')
    navigator.clipboard.writeText(text).then(() => said('Register copied'), () => said('Copying isn’t available here'))
  }
  return (
    <Panel><PanelHead title={<>Shown register<Compare id="shown" /></>} sub="Proof of who we introduced. Written by the console when a showing is attended, and never edited." action={<Button disabled={!rows.length} onClick={copy}>Copy as a table</Button>} />
      {rows.length ? <Table label="Shown register"><thead><tr><Th>Buyer</Th><Th>Date</Th><Th>Shown by</Th><Th>How</Th></tr></thead><tbody>{rows.map((r) => <tr key={r.buyer}><Td><A to={`/buyers/${r.buyer}`}>{contactOf(db, r.buyer).name}</A></Td><Td className="whitespace-nowrap">{dayFull(r.at)}</Td><Td>{staffOf(db, r.by).name}</Td><Td>{r.how}</Td></tr>)}</tbody></Table> : <EmptyState icon="users" title="Nobody on the register yet">Record a showing as attended and the buyer appears here.</EmptyState>}
    </Panel>
  )
}

function Charters({ l }) {
  const { db } = usePreview()
  const rows = db.charters.filter((c) => c.listing === l.id && c.end > db.now)
  const sale = activeSaleFor(db, l.id)
  const closing = sale?.deadlines.find((d) => d.kind === 'closing')
  return (
    <Panel><PanelHead title={<>Charters on this yacht<Compare id="charter" /></>} sub="From the charter console. Showings are kept clear of them, with 90 minutes to turn around." />
      {closing && rows.some((c) => c.at > closing.due) && <div className="px-[25px] pt-5"><Notice tone="warning">Closing is {dayWd(closing.due)}. Trips after that need sorting with the buyer. <A to={`/sales/${sale.id}/charters`}>Open the sale</A></Notice></div>}
      <ul className="divide-y divide-line-soft/60">{rows.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-[25px] py-4"><span className="w-32 font-medium">{dayWd(c.at)}</span><span className="w-44 text-ink-soft">{clock(c.at)} to {clock(c.end)}</span><span className="text-muted">{c.what}</span></li>)}{!rows.length && <li className="px-[25px] py-6 text-[13px] text-muted">No trips ahead.</li>}</ul>
    </Panel>
  )
}

function Publishing({ l, act }) {
  if (l.visibility === 'firm') return <Panel><EmptyState icon="ship" title="Firm only" action={<Button onClick={() => act(patchListing(l.id, { visibility: 'public', publications: [{ site: 'Our website', on: false, updated: '', views: 0 }] }, 'Now public. Turn on the sites you want.'))}>Make public</Button>}>The owner asked for a quiet sale. This yacht isn’t on any website, and its photos open only inside the console.</EmptyState></Panel>
  if (!l.publications.length) return <Panel><EmptyState icon="external" title="Not published yet">Put the listing live first.</EmptyState></Panel>
  return (
    <Panel><PanelHead title={<>Where it’s advertised<Compare id="publishing" /></>} sub="In the first release you publish to outside networks by hand and tick it off here." />
      <ul className="divide-y divide-line-soft/60">{l.publications.map((p) => {
        const stale = p.on && p.updated < l.prices[l.prices.length - 1].at
        return <li key={p.site} className="flex items-center gap-4 px-[25px] py-4"><span className="flex-1"><span className="block font-medium">{p.site}</span><span className={cx('text-[13px]', stale ? 'text-status-warning-fg' : 'text-muted')}>{!p.on ? 'Not advertised here' : stale ? `Last updated ${dayFull(p.updated)}, before the price changed` : `Up to date, ${dayFull(p.updated)}`}</span></span>{p.on && p.views > 0 && <span className="text-[13px] text-muted tabular-nums">{p.views.toLocaleString('en-US')} views</span>}<Toggle on={p.on} label={`Advertised on ${p.site}`} onChange={() => act(togglePublication(l.id, p.site))} /></li>
      })}</ul>
    </Panel>
  )
}

function Update({ l, seller }) {
  return <Panel><EmptyState icon="book" title={<>A short report for {seller?.name ?? 'the owner'}<Compare id="update" /></>} action={<Button as={Link} variant="primary" to={`/update/${l.id}`}>See what the owner sees</Button>}>Views, enquiries, showings and what buyers said, without buyers’ names. Written from the records, and sent only when you say so.</EmptyState></Panel>
}

const REASONS = ['No offers at this price', 'A similar yacht sold for less', 'The owner wants a quicker sale', 'New equipment or repairs', 'Something else']

function PriceDialog({ open, onClose, l }) {
  const { act } = usePreview()
  const [to, setTo] = useState('')
  const [why, setWhy] = useState(REASONS[0])
  const [more, setMore] = useState('')
  const cents = parseUsd(to)
  return (
    <Modal open={open} onClose={onClose} title={`Change the price of ${l.name}`} description={`Now ${usd(l.price)}. The old price stays in the history.`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!cents || cents === l.price} onClick={() => { act(changePrice(l.id, cents, more ? `${why}. ${more}` : why)); onClose() }}>Change price</Button></>}>
      <div className="grid gap-4">
        <Field label="New asking price" required hint={cents && l.price ? `${cents < l.price ? 'Down' : 'Up'} ${usd(Math.abs(cents - l.price))}, ${Math.abs(((cents - l.price) / l.price) * 100).toFixed(1)}%` : undefined}><MoneyInput value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="Reason"><Select value={why} onChange={(e) => setWhy(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Details" hint="Who agreed, and how"><Textarea value={more} onChange={(e) => setMore(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}
