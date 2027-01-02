import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel } from '../../../../src/ui/Panel'
import { CellSub, Table, Td, Th } from '../../../../src/ui/Table'
import { moveBuyer } from '../lib/actions'
import { usePreview } from '../lib/context'
import { usdShort } from '../lib/money'
import { BUYER_STAGES, contactOf, staffOf, stageName, yachtOf } from '../lib/rules'
import { dateOf, relDay } from '../lib/time'
import { Board } from '../board'
import { Switcher, Tag } from '../parts'
import { OfferForm } from './offers'
import { Compare } from '../compare'

export function Buyers() {
  const { db, act } = usePreview()
  const [view, setView] = useState('board')
  const [whose, setWhose] = useState('all')
  const [offer, setOffer] = useState('')
  const list = db.buyers.filter((b) => whose === 'all' || b.broker === db.me)
  const saleOf = (b) => db.sales.find((s) => s.id === b.sale)
  const move = (id, to) => {
    const has = db.offers.some((o) => o.buyer === id && o.status !== 'declined')
    if (to === 'offer' && !has) setOffer(id)
    else act(moveBuyer(id, to))
  }
  const wants = (b) => `${b.brief.min} to ${b.brief.max} ft ${b.brief.type.toLowerCase()}, up to ${usdShort(b.brief.budget)}`

  return (
    <>
      <PageHeader title={<>Buyers<Compare id="buyers" /></>} sub="Who is buying, and what happens next with each. After an offer is accepted, the card shows the sale’s own stage." actions={<><Switcher label="Whose buyers" value={whose} onChange={setWhose} options={[['all', 'Everyone’s'], ['mine', 'Mine']]} /><Switcher label="View" value={view} onChange={setView} options={[['board', 'Board'], ['list', 'List']]} /></>} />
      {view === 'board' ? (
        <Board stages={BUYER_STAGES} items={list} onMove={move} locked={(b) => Boolean(b.sale)} name={(b) => contactOf(db, b.contact).name}
          card={(b) => {
            const sale = saleOf(b)
            return (
              <>
                <Link to={`/buyers/${b.id}`} className="font-medium hover:underline">{contactOf(db, b.contact).name}</Link>
                <p className="mt-1 text-[13px] leading-snug text-muted">{wants(b)}</p>
                {sale ? <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px]"><Tag>{stageName(sale.stage)}</Tag> <Link className="text-accent-strong hover:underline" to={`/sales/${sale.id}`}>{yachtOf(db, sale.listing).name}</Link></p> : (
                  <p className="mt-3 text-[13px] leading-snug">{b.next ? <>{b.next.what}<span className={b.next.due < dateOf(db.now) ? 'text-status-critical-fg' : 'text-muted'}>, {relDay(db.now, b.next.due)}</span></> : <span className="font-medium text-status-warning-fg">No next step</span>}</p>
                )}
                <p className="mt-2 text-xs text-muted">{staffOf(db, b.broker).name}</p>
              </>
            )
          }}
        />
      ) : (
        <Panel><Table label="Buyers"><thead><tr><Th>Buyer</Th><Th>Looking for</Th><Th>Stage</Th><Th>Next step</Th><Th>Broker</Th></tr></thead><tbody>{list.map((b) => <tr key={b.id} className="hover:bg-row-hover"><Td><Link to={`/buyers/${b.id}`} className="font-medium hover:underline">{contactOf(db, b.contact).name}</Link><CellSub>{contactOf(db, b.contact).city}</CellSub></Td><Td>{wants(b)}</Td><Td>{saleOf(b) ? <Tag>{stageName(saleOf(b).stage)}</Tag> : BUYER_STAGES.find(([k]) => k === b.stage)?.[1]}</Td><Td>{b.next?.what ?? 'None'}</Td><Td>{staffOf(db, b.broker).name}</Td></tr>)}</tbody></Table></Panel>
      )}
      <OfferForm key={offer} open={Boolean(offer)} onClose={() => setOffer('')} buyer={offer} />
    </>
  )
}
