import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../../../../src/ui/EmptyState'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel } from '../../../../src/ui/Panel'
import { CellSub, Table, Td, Th } from '../../../../src/ui/Table'
import { Tabs } from '../../../../src/ui/Tabs'
import { cx } from '../../../../src/lib/cx'
import { usePreview } from '../lib/context'
import { usd } from '../lib/money'
import { STAGES, activeSales, buyerName, openDeadlines, staffOf, stageName, yachtOf } from '../lib/rules'
import { clock, dayFull, dayWd, relDay } from '../lib/time'
import { Photo, Tag, Track } from '../parts'
import { Exchange } from './offers'

export function Sales() {
  const { db } = usePreview()
  const [view, setView] = useState('active')
  const active = activeSales(db)
  const done = db.sales.filter((s) => ['closed', 'fell'].includes(s.stage))
  const dates = openDeadlines(db)
  const pairs = [...new Map(db.offers.map((o) => [`${o.listing}|${o.buyer}`, o])).values()].filter((o) => ['open', 'backup'].includes(o.status))
  return (
    <>
      <PageHeader title="Sales" sub="One accepted offer becomes one sale. Dates come from the contract, and only a person can move a sale on." />
      <Tabs className="mb-5" label="Which sales" value={view} onChange={setView} items={[{ key: 'active', label: 'Under contract', count: active.length }, { key: 'offers', label: 'Open offers', count: pairs.length }, { key: 'done', label: 'Closed and fell through', count: done.length }]} />
      {view === 'active' && (
        <div className="grid gap-4">
          {active.map((s) => {
            const y = yachtOf(db, s.listing)
            const next = dates.find((d) => d.sale.id === s.id)
            return (
              <Link key={s.id} to={`/sales/${s.id}`} className="lift grid grid-cols-[210px_minmax(0,1fr)_260px] items-center gap-6 rounded-card bg-white/85 p-4 pr-6 max-[1000px]:grid-cols-[120px_minmax(0,1fr)] max-[600px]:grid-cols-1 max-[600px]:pr-4">
                <Photo name={y.photos[0]} alt="" className="h-36 w-full rounded-2xl max-[1000px]:h-24" />
                <span className="min-w-0"><span className="flex flex-wrap items-baseline gap-x-3"><span className="font-display text-xl font-[550] tracking-[-0.5px]">{y.name}</span><span className="tabular-nums">{usd(s.price)}</span></span><span className="mt-1 mb-4 block text-[13px] text-muted">To {buyerName(db, s)}{s.outside && `, listed by ${y.firm}`}. With {staffOf(db, s.broker).name}</span><Track stages={STAGES} at={s.stage} quiet /></span>
                {next && <span className="block max-[1000px]:col-span-full"><span className={cx('block font-medium', next.late && 'text-status-critical-fg')}>{next.late ? 'Date passed, needs an answer' : next.name}</span><span className="mt-0.5 block text-[13px] text-muted">{dayWd(next.due)}, {clock(next.due)}, {relDay(db.now, next.due)}</span></span>}
              </Link>
            )
          })}
          {!active.length && <Panel><EmptyState icon="ship" title="Nothing under contract">Accept an offer to open a sale.</EmptyState></Panel>}
        </div>
      )}
      {view === 'offers' && <div className="grid grid-cols-2 items-start gap-4 max-[1000px]:grid-cols-1">{pairs.map((o) => <Exchange key={o.id} listing={o.listing} buyer={o.buyer} showYacht />)}</div>}
      {view === 'done' && <Panel><Table label="Finished sales"><thead><tr><Th>Yacht</Th><Th>Buyer</Th><Th align="right">Price</Th><Th>Result</Th><Th>Date</Th></tr></thead><tbody>{done.map((s) => <tr key={s.id} className="hover:bg-row-hover"><Td><Link to={`/sales/${s.id}`} className="font-medium hover:underline">{yachtOf(db, s.listing).name}</Link></Td><Td>{buyerName(db, s)}</Td><Td align="right" className="tabular-nums">{usd(s.price)}</Td><Td><Tag>{stageName(s.stage)}</Tag>{s.reason && <CellSub>{s.reason}</CellSub>}</Td><Td className="whitespace-nowrap">{dayFull(s.closed)}</Td></tr>)}</tbody></Table></Panel>}
    </>
  )
}
