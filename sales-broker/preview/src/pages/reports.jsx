import { useState } from 'react'
import { BarList, ColumnChart } from '../../../../src/ui/Charts'
import { SERIES } from '../../../../src/ui/chartColors'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../src/ui/Panel'
import { StatStrip } from '../../../../src/ui/StatStrip'
import { Release, Switcher } from '../parts'
import { Compare } from '../compare'

/** A year of made-up history: longer than the sample records go back. */
const YEAR = {
  sources: [['Our website', 148, '38 minutes'], ['Listing network A', 121, '2 hours'], ['Listing network B', 64, '3 hours'], ['Referrals', 37, '1 hour'], ['Valuation form', 29, '52 minutes'], ['Phone and walk-in', 22, 'At once']],
  steps: [['Enquiries', 421], ['Qualified buyers', 164], ['Showings attended', 96], ['Offers', 38], ['Accepted', 19], ['Closed', 14]],
  days: [['Under 40 ft', 74], ['40 to 59 ft', 118], ['60 to 79 ft', 143], ['80 to 99 ft', 171], ['100 ft and over', 226]],
  lost: [['Bought elsewhere', 31], ['Price', 24], ['Stopped replying', 22], ['Timing', 13], ['Financing refused', 7]],
  months: [['Feb', 1, 7], ['Mar', 2, 6], ['Apr', 1, 4], ['May', 2, 5], ['Jun', 1, 3], ['Jul', 0, 4], ['Aug', 1, 6], ['Sep', 1, 3], ['Oct', 2, 5], ['Nov', 2, 4], ['Dec', 1, 2], ['Jan', 0, 1]],
}

export function Reports() {
  const [by, setBy] = useState('count')
  const max = YEAR.steps[0][1]
  return (
    <>
      <PageHeader title={<>Reports<Release n={2} /><Compare id="reports" /></>} sub="The last twelve months. Showings turn into offers four times in ten, and the biggest yachts take nearly twice as long to sell as 40 to 59 footers." />
      <StatStrip items={[{ label: 'Usual first reply', value: '1h 12m', hint: 'Half are answered faster' }, { label: 'Sales closed', value: 14, hint: '$18.6M in total price' }, { label: 'Usual days to sell', value: 132, hint: 'From live to closed' }, { label: 'Agreements signed', value: 50, hint: 'Of 71 owners valued' }]} />
      <div className="grid grid-cols-2 items-start gap-5 max-[1100px]:grid-cols-1">
        <Panel><PanelHead title="From enquiry to closing" /><PanelBody>
          <ol className="grid gap-3.5">{YEAR.steps.map(([name, n], i) => <li key={name}><p className="flex justify-between text-[13px]"><span className="font-medium">{name}</span><span className="tabular-nums">{n}{i > 0 && <span className="text-muted">, {Math.round((Number(n) / Number(YEAR.steps[i - 1][1])) * 100)}% of the step before</span>}</span></p><span className="mt-1.5 block h-3 rounded-full bg-ring-track"><span className="block h-full rounded-full" style={{ width: `${(Number(n) / Number(max)) * 100}%`, background: SERIES.blue }} /></span></li>)}</ol>
        </PanelBody></Panel>
        <Panel><PanelHead title="Where enquiries come from" action={<Switcher label="Order by" value={by} onChange={setBy} options={[['count', 'Most'], ['speed', 'With reply time']]} />} /><PanelBody><BarList label="Enquiries by source" valueHead="Enquiries" rows={YEAR.sources.map(([k, v, t]) => ({ key: k, label: k, text: k, value: v, display: String(v), sub: by === 'speed' ? `Usual first reply: ${t.toLowerCase()}` : undefined }))} /></PanelBody></Panel>
        <Panel><PanelHead title="Listings won and sales closed" /><PanelBody><ColumnChart label="Listings won and sales closed by month" categories={YEAR.months.map(([m]) => ({ key: m, label: m }))} series={[{ key: 'l', label: 'Listings won', color: SERIES.blue, values: YEAR.months.map((m) => m[2]) }, { key: 's', label: 'Sales closed', color: SERIES.orange, values: YEAR.months.map((m) => m[1]) }]} format={(v) => String(v)} /></PanelBody></Panel>
        <Panel><PanelHead title="Days to sell, by length" /><PanelBody><BarList label="Days to sell by length" valueHead="Days" rows={YEAR.days.map(([k, v]) => ({ key: k, label: k, text: k, value: v, display: `${v} days` }))} /></PanelBody></Panel>
        <Panel className="col-span-full"><PanelHead title="Why buyers were lost" sub="97 in the year. Each needs a reason before it can be marked lost." /><PanelBody><BarList label="Reasons buyers were lost" valueHead="Buyers" rows={YEAR.lost.map(([k, v]) => ({ key: k, label: k, text: k, value: v, display: String(v) }))} /></PanelBody></Panel>
      </div>
    </>
  )
}
