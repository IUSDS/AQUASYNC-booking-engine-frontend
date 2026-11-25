import * as api from '../../../api/reports'
import { GROUPINGS, REPORT_ON, groupingLabel } from '../../../domain/reports'
import { BarList } from '../../../ui/Charts'
import { Field, Select } from '../../../ui/Field'
import { $, csv$, fileName, num, rangeText, zoneNote } from './format'
import { ItemTable } from './ItemTable'
import { perItem, useItemColumns } from './items'
import { ColumnPicker, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { reportQuery } from './views'

/**
 * Custom report: either by-item report with the reader's own columns, date
 * filter and grouping. The tick list is the service's own (`/columns`), so a
 * column it gains appears here without a release; `columns` chooses what is
 * returned, never how it is worked out.
 *
 * In the URL: `kind` (bookings | sales), `on`, `group`, `cols`.
 *
 * @param {import('./PerformanceTab').TabProps} props
 */
export function CustomTab({ filters, today, reset, update, params }) {
  const kind = params.get('kind') === 'sales' ? 'sales' : 'bookings'
  const on = params.get('on') && params.get('on') in REPORT_ON ? /** @type {string} */ (params.get('on')) : 'created'
  const group = GROUPINGS.some((g) => g.options.some((o) => o.value === params.get('group'))) ? /** @type {string} */ (params.get('group')) : 'created_month'
  const columns = useItemColumns(kind)
  const asked = (params.get('cols') ?? '').split(',').filter(Boolean)
  const selected = columns.list.map((c) => c.value).filter((v) => !asked.length || asked.includes(v))
  const name = kind === 'sales' ? 'sales-by-item' : 'bookings-by-item'
  const base = { ...reportQuery(name, filters, today), report_on: on, group_by: group, columns: selected.length ? selected : undefined }
  const query = columns.list.length ? base : null
  const read = kind === 'sales' ? api.salesByItem : api.bookingsByItem
  const report = useReport(read, query)
  usePrimaryReport(name, base)

  return (
    <>
      <Section title="Build your report" sub="One row per yacht and tour in each group — choose the report, the date it filters on, how rows divide, and the columns" className="mb-5">
        <div className="mb-5 flex flex-wrap gap-4">
          <Field label="Report" className="min-w-[180px] flex-1">
            <Select value={kind} onChange={(e) => update({ kind: e.target.value === 'sales' ? 'sales' : '', cols: '' })}>
              <option value="bookings">Bookings by item</option>
              <option value="sales">Sales by item</option>
            </Select>
          </Field>
          <Field label="Filter dates on" className="min-w-[180px] flex-1">
            <Select value={on} onChange={(e) => update({ on: e.target.value === 'created' ? '' : e.target.value })}>
              {Object.entries(REPORT_ON).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Divide rows by" className="min-w-[200px] flex-1">
            <Select value={group} onChange={(e) => update({ group: e.target.value === 'created_month' ? '' : e.target.value })}>
              {GROUPINGS.map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
        </div>
        {columns.list.length > 0 ? (
          <ColumnPicker label="Choose columns" columns={columns.list} selected={selected} onChange={(next) => update({ cols: next.length === columns.list.length ? '' : next.join(',') })} />
        ) : (
          <ReportState report={columns.report} label="The column list">
            {() => null}
          </ReportState>
        )}
      </Section>

      {query && (
        <ReportState report={report} label="Your report">
          {(data) => <Custom data={data} read={read} query={base} kind={kind} labels={columns.labels} reset={reset} />}
        </ReportState>
      )}
    </>
  )
}

/** @param {{ data: any, read: import('../../../api/reports').Report, query: Record<string, unknown>, kind: 'bookings' | 'sales', labels: Record<string, string>, reset: () => void }} props */
function Custom({ data, read, query, kind, labels, reset }) {
  const exporter = useExport()
  const cols = /** @type {string[]} */ (data.columns ?? Object.keys(data.summary ?? {}))
  const s = data.summary
  const show = (/** @type {string} */ c, /** @type {number} */ v) => (c.endsWith('_cents') ? $(v, data.currency) : num(v))
  const lead = cols.find((c) => c.endsWith('_cents')) ?? cols[0]
  const chart = perItem(data.items, (i) => i[lead] ?? 0).slice(0, 10)
  const on = (REPORT_ON[/** @type {keyof typeof REPORT_ON} */ (data.report_on)] ?? data.report_on).toLowerCase()
  const exportIt = () =>
    exporter(read, query, fileName(`custom-${kind}-by-item`, data.from, data.to), () => [
      [groupingLabel(data.group_by), 'Item', ...cols.map((c) => labels[c] ?? c)],
      ['Totals', '', ...cols.map((c) => (c.endsWith('_cents') ? csv$(s[c]) : s[c]))],
      ...data.items.map((/** @type {any} */ i) => [i.label ?? '', i.item, ...cols.map((c) => (c.endsWith('_cents') ? csv$(i[c]) : i[c]))]),
    ])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · filtered on {on}, divided by {groupingLabel(data.group_by).toLowerCase()}
        {zoneNote(data)} · <strong className="font-semibold">{num(data.pagination?.total ?? data.items.length)} rows</strong>
      </ScopeLine>
      <Tiles items={cols.slice(0, 4).map((c) => ({ label: labels[c] ?? c, value: show(c, s[c]), hint: 'Total over these dates' }))} />
      <Section title={kind === 'sales' ? 'Sales by item' : 'Bookings by item'} sub={`${num(cols.length)} column${cols.length === 1 ? '' : 's'} · totals on top`} onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] py-[22px] max-[600px]:px-4">
          <p className="mb-3 text-[13px] font-medium text-ink-soft">{labels[lead] ?? lead} by item, over these dates</p>
          <BarList
            label={`${labels[lead] ?? lead} by item`}
            valueHead={labels[lead] ?? lead}
            empty="No bookings in these dates."
            rows={chart.map((c) => ({ key: c.key, text: c.name, label: c.yacht, sub: c.tour, value: Math.max(0, c.value), display: show(lead, c.value) }))}
          />
        </div>
        <ItemTable label={kind === 'sales' ? 'Sales by item' : 'Bookings by item'} data={data} labels={labels} bucketHead={groupingLabel(data.group_by)} />
      </Section>
    </>
  )
}
