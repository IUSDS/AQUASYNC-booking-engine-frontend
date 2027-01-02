import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { EmptyState } from '../../../../src/ui/EmptyState'
import { Field, Input, MoneyInput, Select } from '../../../../src/ui/Field'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel } from '../../../../src/ui/Panel'
import { CellSub, SortTh, Table, Td, Th } from '../../../../src/ui/Table'
import { Tabs } from '../../../../src/ui/Tabs'
import { addListing } from '../lib/actions'
import { usePreview } from '../lib/context'
import { parseUsd, usd } from '../lib/money'
import { LISTING_STATUS, daysLive, readiness, staffOf } from '../lib/rules'
import { dayFull } from '../lib/time'
import { Photo, Switcher, Tag } from '../parts'
import { Compare } from '../compare'

export function Listings() {
  const { db } = usePreview()
  const navigate = useNavigate()
  const [status, setStatus] = useState('current')
  const [view, setView] = useState('cards')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState({ key: 'price', dir: 'desc' })
  const [dialog, setDialog] = useState('')
  const groups = { current: ['preparing', 'live', 'contract'], live: ['live'], contract: ['contract'], preparing: ['preparing'], past: ['sold', 'withdrawn', 'expired'] }
  const count = (k) => db.listings.filter((l) => groups[k].includes(l.status)).length
  const facts = (l) => ({ ...l, days: daysLive(db, l), enquiries: db.enquiries.filter((e) => e.listing === l.id).length, showings: db.appointments.filter((a) => a.listing === l.id && a.kind === 'Showing' && a.status !== 'cancelled').length })
  const list = db.listings
    .filter((l) => groups[status].includes(l.status) && `${l.name} ${l.builder} ${l.model} ${l.place} ${l.type}`.toLowerCase().includes(q.toLowerCase()))
    .map(facts)
    .sort((a, b) => (a[sort.key] > b[sort.key] ? 1 : -1) * (sort.dir === 'asc' ? 1 : -1))
  const onSort = (key) => setSort({ key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' })
  const head = (label, key, align) => <SortTh label={label} sortKey={key} sort={sort} onSort={onSort} align={align} />

  return (
    <>
      <PageHeader title={<>Listings<Compare id="listings" /></>} sub="Every yacht we’re selling, from the first photo to the sale." actions={<><Compare id="import" /><Button onClick={() => setDialog('import')}>Import from a file</Button><Button variant="primary" onClick={() => setDialog('add')}>Add a listing</Button></>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs label="Status" value={status} onChange={setStatus} items={[['current', 'Current'], ['live', 'Live'], ['contract', 'Under contract'], ['preparing', 'Preparing'], ['past', 'Sold']].map(([key, label]) => ({ key, label, count: count(key) }))} />
        <div className="ml-auto flex flex-wrap items-center gap-3 max-[900px]:ml-0">
          <Input aria-label="Search listings" placeholder="Name, builder or place" className="w-56!" value={q} onChange={(e) => setQ(e.target.value)} />
          <Switcher label="View" value={view} onChange={setView} options={[['cards', 'Cards'], ['table', 'Table']]} />
        </div>
      </div>
      {!list.length && <Panel><EmptyState icon="ship" title="No listings match">Try another status, or clear the search.</EmptyState></Panel>}
      {view === 'cards' ? (
        <div className="grid grid-cols-3 gap-4 max-[1250px]:grid-cols-2 max-[700px]:grid-cols-1">
          {list.map((l) => (
            <Link key={l.id} to={`/listings/${l.id}`} className="lift group overflow-hidden rounded-card bg-white/85">
              <div className="relative aspect-[16/10] overflow-hidden"><Photo name={l.photos[0]} alt={`${l.name}, representative photo`} className="size-full" /><span className="absolute top-3 left-3 flex gap-1.5"><Tag>{LISTING_STATUS[l.status]}</Tag>{l.visibility === 'firm' && <Tag>Firm only</Tag>}</span></div>
              <div className="p-5">
                <div className="flex items-baseline justify-between gap-3"><h2 className="font-display text-xl font-[550] tracking-[-0.5px] group-hover:underline">{l.name}</h2><span className="font-medium tabular-nums">{usd(l.price)}</span></div>
                <p className="mt-1 text-[13px] text-muted">{l.year} {l.builder} {l.model}, {l.length} ft. {l.place}</p>
                <p className="mt-4 border-t border-line pt-3.5 text-[13px] text-ink-soft">{l.status === 'preparing' ? `${readiness(l).filter((r) => r.done).length} of ${readiness(l).length} ready to launch` : `${l.days} days listed, ${l.showings} ${l.showings === 1 ? 'showing' : 'showings'}`}<span className="float-right text-muted">{staffOf(db, l.broker).name}</span></p>
              </div>
            </Link>
          ))}
        </div>
      ) : list.length > 0 && (
        <Panel>
          <Table label="Listings">
            <thead><tr>{head('Yacht', 'name')}{head('Asking price', 'price', 'right')}<Th>Status</Th><Th>Broker</Th>{head('Days', 'days', 'right')}{head('Enquiries', 'enquiries', 'right')}{head('Showings', 'showings', 'right')}<Th>Agreement ends</Th></tr></thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id} onClick={() => navigate(`/listings/${l.id}`)} className="cursor-pointer hover:bg-row-hover">
                  <Td><span className="flex items-center gap-3"><Photo name={l.photos[0]} alt="" className="h-11 w-16 rounded-lg" /><span><Link to={`/listings/${l.id}`} className="font-medium hover:underline">{l.name}</Link><CellSub>{l.year} {l.builder} {l.model}</CellSub></span></span></Td>
                  <Td align="right" className="tabular-nums">{usd(l.price)}</Td><Td><Tag>{LISTING_STATUS[l.status]}</Tag></Td><Td className="whitespace-nowrap">{staffOf(db, l.broker).name}</Td>
                  <Td align="right" className="tabular-nums">{l.days}</Td><Td align="right" className="tabular-nums">{l.enquiries}</Td><Td align="right" className="tabular-nums">{l.showings}</Td><Td className="whitespace-nowrap">{dayFull(l.agreement.to)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}
      <Add open={dialog === 'add'} onClose={() => setDialog('')} />
      <Import open={dialog === 'import'} onClose={() => setDialog('')} />
    </>
  )
}

function Add({ open, onClose }) {
  const { act } = usePreview()
  const [f, setF] = useState({ name: '', builder: '', model: '', year: '', length: '', type: 'Motor yacht', place: '', price: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <Modal open={open} onClose={onClose} title="Add a listing" description="It starts under Preparing. Nobody outside the firm can see it yet." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!f.name || !f.builder || !f.length} onClick={() => { act(addListing({ ...f, year: Number(f.year), length: Number(f.length), price: parseUsd(f.price) })); onClose() }}>Add listing</Button></>}>
      <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
        <Field label="Name" required><Input value={f.name} onChange={set('name')} /></Field>
        <Field label="Type"><Select value={f.type} onChange={set('type')}><option>Motor yacht</option><option>Sailing yacht</option><option>Catamaran</option></Select></Field>
        <Field label="Builder" required><Input value={f.builder} onChange={set('builder')} /></Field>
        <Field label="Model"><Input value={f.model} onChange={set('model')} /></Field>
        <Field label="Year"><Input type="number" value={f.year} onChange={set('year')} /></Field>
        <Field label="Length in feet" required><Input type="number" value={f.length} onChange={set('length')} /></Field>
        <Field label="Where it is"><Input value={f.place} onChange={set('place')} /></Field>
        <Field label="Asking price"><MoneyInput value={f.price} onChange={set('price')} /></Field>
      </div>
    </Modal>
  )
}

const FILE = [['Marisol 40 Catamaran', '2016', '$415,000', ''], ['Halden 50 Flybridge', '2018', '$899,000', ''], ['Thorne 42 Cruiser', '2009', '$178,500', ''], ['Corrente 66 Pilothouse', '', '$1,480,000', 'No year'], ['Halden 38 Sports Cruiser', '2021', '39900', 'Price looks too low. Is it $399,000?']]

function Import({ open, onClose }) {
  const { act } = usePreview()
  const good = FILE.filter((r) => !r[3])
  const add = () => {
    act((db) => {
      good.forEach(([n, y, p]) => {
        const [builder, len, ...m] = n.split(' ')
        addListing({ name: n, builder, model: `${len} ${m.join(' ')}`, year: Number(y), length: Number(len), type: n.includes('Cat') ? 'Catamaran' : n.includes('Thorne') ? 'Sailing yacht' : 'Motor yacht', place: 'Miami, Florida', price: parseUsd(p) })(db)
      })
      return `${good.length} listings added to Preparing`
    })
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} size="wide" title="Import from a file" description="A sample spreadsheet with five yachts. Problems show before anything is saved." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={add}>Add the {good.length} that are ready</Button></>}>
      <Notice tone="warning" className="mb-4">Two rows need a look. Fix them in the file and import again, or add them by hand.</Notice>
      <Table label="Rows in the file"><thead><tr><Th>Yacht</Th><Th>Year</Th><Th align="right">Price</Th><Th>Check</Th></tr></thead><tbody>{FILE.map((r) => <tr key={r[0]}><Td>{r[0]}</Td><Td>{r[1] || 'Missing'}</Td><Td align="right" className="tabular-nums">{r[2]}</Td><Td className={r[3] ? 'text-status-warning-fg' : 'text-muted'}>{r[3] || 'Ready'}</Td></tr>)}</tbody></Table>
    </Modal>
  )
}
