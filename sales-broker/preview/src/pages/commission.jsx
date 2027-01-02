import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { ColumnChart, SegmentedBar } from '../../../../src/ui/Charts'
import { SERIES } from '../../../../src/ui/chartColors'
import { Field, Input, MoneyInput, Select, Textarea } from '../../../../src/ui/Field'
import { Notice } from '../../../../src/ui/Notice'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { StatStrip } from '../../../../src/ui/StatStrip'
import { CellSub, Table, Td, Th } from '../../../../src/ui/Table'
import { payCommission, setCommission } from '../lib/actions'
import { usePreview } from '../lib/context'
import { parseUsd, splitCommission, usd, usdShort } from '../lib/money'
import { staffOf, yachtOf } from '../lib/rules'
import { dayFull, monthName } from '../lib/time'
import { Switcher, Tag } from '../parts'
import { Compare } from '../compare'

const NAMES = { expected: 'Expected', earned: 'Earned', paid: 'Paid', cancelled: 'Cancelled' }

export function Commission() {
  const { db, act } = usePreview()
  const [whose, setWhose] = useState('firm')
  const rows = db.sales
    .filter((s) => s.stage !== 'fell')
    .map((s) => {
      const c = splitCommission(s.price, s.commission)
      const closing = s.closed ?? s.deadlines.find((d) => d.kind === 'closing')?.due ?? s.accepted
      return { s, c, closing, status: s.commission.status, mine: c.brokers.find((b) => b.id === db.me)?.amount ?? 0 }
    })
    .filter((r) => whose === 'firm' || r.mine > 0)
    .sort((a, b) => a.closing.localeCompare(b.closing))
  const amount = (r) => (whose === 'firm' ? r.c.pool : r.mine)
  const sum = (status) => rows.filter((r) => r.status === status).reduce((n, r) => n + amount(r), 0)
  const months = ['2026-12', '2027-01', '2027-02', '2027-03']
  return (
    <>
      <PageHeader title="Commission" sub="What’s expected, earned and paid. Every figure comes from a sale and its split." actions={<Switcher label="Whose commission" value={whose} onChange={setWhose} options={[['firm', 'The firm'], ['me', 'Mine']]} />} />
      <StatStrip items={[{ label: 'Expected', value: usd(sum('expected')), hint: 'If open sales close' }, { label: 'Earned, not paid out', value: usd(sum('earned')), hint: 'Closed sales' }, { label: 'Paid out', value: usd(sum('paid')), hint: 'Since December 1' }, { label: whose === 'firm' ? 'Kept by the house' : 'Open sales', value: whose === 'firm' ? usd(rows.reduce((n, r) => n + r.c.house, 0)) : rows.filter((r) => r.status === 'expected').length, hint: whose === 'firm' ? 'After brokers are paid' : 'With a share for you' }]} />
      <Panel><PanelHead title="By closing month" sub={whose === 'firm' ? 'The firm’s share, before brokers are paid' : 'Your share'} /><PanelBody><ColumnChart label="Commission by closing month" height={190} categories={months.map((m) => ({ key: m, label: monthName(`${m}-01`), short: monthName(`${m}-01`).slice(0, 3) }))} series={[{ key: 'c', label: 'Commission', color: SERIES.blue, values: months.map((m) => rows.filter((r) => r.closing.startsWith(m)).reduce((n, r) => n + amount(r), 0)) }]} format={usd} axis={usdShort} /></PanelBody></Panel>
      <Panel><PanelHead title="By sale" />
        <Table label="Commission by sale"><thead><tr><Th>Sale</Th><Th align="right">Price</Th><Th align="right">Total</Th><Th align="right">Other firm</Th><Th align="right">Our share</Th><Th align="right">House</Th><Th>Brokers</Th><Th>Status</Th></tr></thead><tbody>
          {rows.map(({ s, c, closing, status }) => <tr key={s.id} className="hover:bg-row-hover"><Td><Link to={`/sales/${s.id}/commission`} className="font-medium hover:underline">{yachtOf(db, s.listing).name}</Link><CellSub>{s.closed ? 'Closed' : 'Closing'} {dayFull(closing)}</CellSub></Td><Td align="right" className="tabular-nums">{usd(s.price)}</Td><Td align="right" className="tabular-nums">{usd(c.total)}</Td><Td align="right" className="tabular-nums">{c.other ? usd(c.other) : 'None'}</Td><Td align="right" className="font-medium tabular-nums">{usd(c.pool)}{c.referral > 0 && <CellSub>after {usd(c.referral)} referral</CellSub>}</Td><Td align="right" className="tabular-nums">{usd(c.house)}</Td><Td className="whitespace-nowrap">{c.brokers.map((b) => <span key={b.id} className="block text-[13px]">{staffOf(db, b.id).name} <span className="tabular-nums">{usd(b.amount)}</span></span>)}</Td><Td>{status === 'earned' ? <Button size="small" onClick={() => act(payCommission(s.id))}>Mark as paid</Button> : <Tag>{NAMES[status]}</Tag>}</Td></tr>)}
        </tbody></Table>
      </Panel>
    </>
  )
}

/** The split for one sale. It saves only when the shares add up. */
export function SplitEditor({ sale }) {
  const { db, act } = usePreview()
  const [c, setC] = useState(sale.commission)
  const [why, setWhy] = useState('')
  const r = splitCommission(sale.price, c)
  const fixed = ['earned', 'paid', 'cancelled'].includes(sale.commission.status)
  const num = (/** @type {any} */ e) => Math.max(0, Math.min(100, Number(e.target.value) || 0))
  const setBroker = (i, patch) => setC({ ...c, brokers: c.brokers.map((b, n) => (n === i ? { ...b, ...patch } : b)) })
  const good = r.shares === 100 && r.pool >= 0
  const spare = db.staff.find((s) => s.active && !s.invited && !c.brokers.some((b) => b.id === s.id))
  const colors = ['#346bea', '#eb6834', '#1f8a70', '#8a63d2']
  const parts = [
    ...(r.other ? [{ key: 'o', label: c.otherFirm.name, value: r.other, display: usd(r.other), color: '#8194b0' }] : []),
    ...(r.referral ? [{ key: 'r', label: `Referral, ${c.referral.name}`, value: r.referral, display: usd(r.referral), color: '#b08a3e' }] : []),
    { key: 'h', label: `Marlowe Reef, ${c.house}% of ${usd(r.pool)}`, value: r.house, display: usd(r.house), color: '#25364d' },
    ...r.brokers.map((b, i) => ({ key: b.id, label: staffOf(db, b.id).name, value: b.amount, display: usd(b.amount), color: colors[i] })),
  ]
  return (
    <div className="grid grid-cols-2 items-start gap-5 max-[1000px]:grid-cols-1">
      <Panel><PanelHead title={<>Who gets what<Compare id="split" /></>} sub={`${usd(sale.price)} at ${c.rate}% is ${usd(r.total)}`} action={<Tag>{NAMES[sale.commission.status]}</Tag>} /><PanelBody><SegmentedBar label="Commission split" parts={parts} /><p className="mt-4 flex justify-between border-t border-line pt-3 font-medium"><span>Adds up to</span><span className="tabular-nums">{usd(parts.reduce((n, p) => n + p.value, 0))}</span></p></PanelBody></Panel>
      <Panel><PanelHead title="Change the split" sub="In order: between firms, referral, then the house and its brokers" /><PanelBody>
        <fieldset disabled={fixed} className="grid gap-4">
          <div className="grid grid-cols-2 gap-4"><Field label="Commission, %"><Input type="number" step="0.5" value={c.rate} onChange={(e) => setC({ ...c, rate: num(e) })} /></Field><Field label="House keeps, %"><Input type="number" value={c.house} onChange={(e) => setC({ ...c, house: num(e) })} /></Field></div>
          <div className="grid grid-cols-2 gap-4"><Field label="Other firm’s share, %"><Input type="number" value={c.otherFirm?.share ?? 0} onChange={(e) => setC({ ...c, otherFirm: num(e) ? { name: c.otherFirm?.name ?? 'Other firm', share: num(e) } : null })} /></Field><Field label="Referral fee"><MoneyInput value={c.referral ? String(c.referral.amount / 100) : ''} onChange={(e) => setC({ ...c, referral: parseUsd(e.target.value) ? { name: c.referral?.name ?? 'Referrer', amount: parseUsd(e.target.value) } : null })} /></Field></div>
          {c.brokers.map((b, i) => <div key={b.id} className="grid grid-cols-2 gap-4"><Field label={`Broker ${i + 1}`}><Select value={b.id} onChange={(e) => setBroker(i, { id: e.target.value })}>{db.staff.filter((s) => s.id === b.id || !c.brokers.some((x) => x.id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field><Field label="Share of the brokers’ part, %"><Input type="number" value={b.share} onChange={(e) => setBroker(i, { share: num(e) })} /></Field></div>)}
          <div className="flex gap-3">{spare && c.brokers.length < 4 && <Button size="small" onClick={() => setC({ ...c, brokers: [...c.brokers, { id: spare.id, share: 0 }] })}>Add a broker</Button>}{c.brokers.length > 1 && <Button size="small" onClick={() => setC({ ...c, brokers: c.brokers.slice(0, -1) })}>Remove the last one</Button>}</div>
          {!good && <Notice tone="critical">{r.pool < 0 ? 'The referral fee is more than our share.' : `The brokers’ shares add up to ${r.shares}%. They need to make 100%.`}</Notice>}
          {fixed ? <Notice>This sale is finished, so its split is fixed.</Notice> : <><Field label="Why is it changing?" required hint="Kept on the sale’s timeline"><Textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} /></Field><Button variant="primary" className="w-fit" disabled={!good || !why.trim()} onClick={() => { act(setCommission(sale.id, c, why)); setWhy('') }}>Save the split</Button></>}
        </fieldset>
      </PanelBody></Panel>
    </div>
  )
}
