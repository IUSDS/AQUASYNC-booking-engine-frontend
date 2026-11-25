import * as api from '../../../api/reports'
import { BASES, GROUPINGS, REPORT_ON, SELLER_KINDS, groupingLabel, windowFor, windowQuery } from '../../../domain/reports'
import { downloadCsv } from '../../../lib/csv'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { BarList, ColumnChart } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { Field, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { $, axis$, bucketShort, cancelledText, cents, count, csv$, field, fileName, listOf, num, rangeText, zoneNote } from './format'
import { ItemTable } from './ItemTable'
import { perItem, useItemColumns } from './items'
import { Pills, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { VIEWS, reportQuery } from './views'

const REPORTS = VIEWS.performance

/**
 * @typedef {import('./views').Filters} Filters
 * @typedef {{ filters: Filters, today: string, reset: () => void, update: (patch: Record<string, string>) => void, params: URLSearchParams }} TabProps
 */

/**
 * Performance: sales (money by the day it moved, `GET /sales`; per item,
 * `GET /sales-by-item`; per seller, `GET /sales-by-user`) and bookings (by
 * the booking's bucket, `GET /bookings`; per item, `GET /bookings-by-item`;
 * per seller — staff, online, not recorded — `GET /bookings-by-user`; per
 * customer, `GET /bookings-by-customer`). Which one is open is `report` in
 * the URL.
 *
 * @param {TabProps} props
 */
export function PerformanceTab(props) {
  const { params, update } = props
  const key = REPORTS.find((r) => r.key === params.get('report'))?.key ?? 'daily-sales'
  const pick = (/** @type {string} */ k) => update({ report: k === 'daily-sales' ? '' : k, on: '', group: '' })
  const pills = (
    <div className="mb-6 grid grid-cols-2 gap-6 max-[900px]:grid-cols-1">
      <div>
        <p className="mb-2.5 text-[11px] font-semibold tracking-[1.2px] text-head uppercase">Sales</p>
        <Pills label="Sales reports" items={REPORTS.filter((r) => r.group === 'sales')} value={key} onChange={pick} />
      </div>
      <div>
        <p className="mb-2.5 text-[11px] font-semibold tracking-[1.2px] text-head uppercase">Bookings</p>
        <Pills label="Booking reports" items={REPORTS.filter((r) => r.group === 'bookings')} value={key} onChange={pick} />
      </div>
    </div>
  )
  if (key === 'daily-sales' || key === 'monthly-sales') return <SalesReport {...props} group={key === 'daily-sales' ? 'day' : 'month'} pills={pills} />
  if (key === 'daily-bookings' || key === 'monthly-bookings') return <BookingsReport {...props} group={key === 'daily-bookings' ? 'day' : 'month'} pills={pills} />
  if (key === 'sales-item') return <ItemReport {...props} kind="sales" pills={pills} />
  if (key === 'bookings-item') return <ItemReport {...props} kind="bookings" pills={pills} />
  if (key === 'sales-user') return <SellerReport {...props} kind="sales" pills={pills} />
  if (key === 'bookings-user') return <SellerReport {...props} kind="bookings" pills={pills} />
  return <CustomerReport {...props} pills={pills} />
}

/** @param {{ title: string, sub: string, pills: import('react').ReactNode, onExport: () => void, children: import('react').ReactNode }} props */
function Breakdown({ title, sub, pills, onExport, children }) {
  return (
    <Section title={title} sub={sub} onExport={onExport} bodyClassName="p-0">
      <div className="px-[25px] pt-[22px] max-[600px]:px-4">{pills}</div>
      {children}
    </Section>
  )
}

/* ---------------------------------------------------------------------------
   Sales — by the day money moved
--------------------------------------------------------------------------- */

/** @param {TabProps & { group: 'day' | 'month', pills: import('react').ReactNode }} props */
function SalesReport({ filters, today, reset, group, pills }) {
  const query = { ...reportQuery('sales', filters, today), group_by: group }
  const report = useReport(api.sales, query)
  usePrimaryReport('sales', query)
  return (
    <ReportState report={report} label="Sales">
      {(data) => <Sales data={data} query={query} group={group} pills={pills} reset={reset} />}
    </ReportState>
  )
}

/** @param {{ data: any, query: Record<string, unknown>, group: 'day' | 'month', pills: import('react').ReactNode, reset: () => void }} props */
function Sales({ data, query, group, pills, reset }) {
  const exporter = useExport()
  const rows = data[data.group_by] ?? []
  const s = data.summary
  const cur = data.currency
  const head = [group === 'day' ? 'Day' : 'Month', 'Gross payment', 'Gross refund', 'Gross transaction', 'Processing fees', 'Net transaction', 'Tax paid', 'Payments', 'Refunds', 'Bookings', 'Cancelled', 'Pax']
  const line = (/** @type {any} */ r) => [r.gross_payment_cents, r.gross_refund_cents, r.gross_transaction_cents, r.processing_fees_cents, r.net_transaction_cents, r.total_tax_paid_cents]
  const counts = (/** @type {any} */ r) => [r.payment_count, r.refund_count, r.booking_count, r.cancelled_booking_count, r.pax_count]
  const exportIt = () => exporter(api.sales, query, fileName(`${group === 'day' ? 'daily' : 'monthly'}-sales`, data.from, data.to), () => [head, ['Totals', ...line(s).map(csv$), ...counts(s)], ...rows.map((/** @type {any} */ r) => [r.label, ...line(r).map(csv$), ...counts(r)])])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted on the day money moved{zoneNote(data)} · <strong className="font-semibold">{num(s.payment_count)} payments, {num(s.refund_count)} refunds</strong>
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Gross payments', value: $(s.gross_payment_cents, cur), hint: `${num(s.payment_count)} payments recorded` },
          { label: 'Refunds', value: $(Math.abs(s.gross_refund_cents), cur), hint: `${num(s.refund_count)} refunds paid out` },
          { label: 'Net transaction', value: $(s.net_transaction_cents, cur), hint: `After ${$(Math.abs(s.processing_fees_cents), cur)} processing fees` },
          { label: 'Bookings that transacted', value: num(s.booking_count), hint: `${num(s.cancelled_booking_count)} cancelled · ${num(s.pax_count)} guests` },
        ]}
      />
      <Breakdown title="Performance breakdown" sub={`${group === 'day' ? 'Daily' : 'Monthly'} sales — payments and refunds by the ${group} they were recorded`} pills={pills} onExport={exportIt}>
        <div className="px-[25px] pb-6 max-[600px]:px-4">
          <ColumnChart
            label={`${group === 'day' ? 'Daily' : 'Monthly'} payments and refunds`}
            categories={rows.map((/** @type {any} */ r) => ({ key: r.bucket, label: r.label ?? r.bucket, short: bucketShort(r.bucket) }))}
            series={[
              { key: 'in', label: 'Payments', color: SERIES.blue, values: rows.map((/** @type {any} */ r) => r.gross_payment_cents ?? 0) },
              { key: 'out', label: 'Refunds', color: SERIES.orange, values: rows.map((/** @type {any} */ r) => r.gross_refund_cents ?? 0) },
            ]}
            format={(v) => $(Math.abs(v), cur)}
            axis={axis$}
            empty="No payment or refund was recorded in these dates."
          />
        </div>
        <Table label="Sales">
          <thead>
            <tr>
              {head.map((h, i) => (
                <Th key={h} align={i ? 'right' : 'left'}>
                  {h}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-[#f4f7fc]">
              <Td className="font-semibold">Totals</Td>
              {line(s).map((v, i) => (
                <Td key={i} align="right" className="font-semibold tabular-nums">
                  {$(v, cur, true)}
                </Td>
              ))}
              {counts(s).map((v, i) => (
                <Td key={`c${i}`} align="right" className="font-semibold tabular-nums">
                  {num(v)}
                </Td>
              ))}
            </tr>
            {rows.map((/** @type {any} */ r) => (
              <tr key={r.bucket}>
                <Td className="whitespace-nowrap">{r.label ?? r.bucket}</Td>
                {line(r).map((v, i) => (
                  <Td key={i} align="right" className="tabular-nums">
                    {$(v, cur, true)}
                  </Td>
                ))}
                {counts(r).map((v, i) => (
                  <Td key={`c${i}`} align="right" className="tabular-nums">
                    {num(v)}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          Refunds and processing fees are negative, so gross payment + gross refund = gross transaction, and gross transaction + fees = net. Tax paid is each payment’s share of its booking’s tax. The totals row counts a booking once over the whole range, so its bookings can be fewer than the rows add up to — a deposit and a balance in different {group === 'day' ? 'days' : 'months'} put one booking in two rows.
        </p>
      </Breakdown>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Bookings — money on the booking's bucket
--------------------------------------------------------------------------- */

/** @param {TabProps & { group: 'day' | 'month', pills: import('react').ReactNode }} props */
function BookingsReport({ filters, today, reset, group, pills }) {
  const query = { ...reportQuery('bookings', filters, today), group_by: group, date_basis: filters.basis }
  const report = useReport(api.bookings, query)
  usePrimaryReport('bookings', query)
  return (
    <ReportState report={report} label="Bookings">
      {(data) => <Bookings data={data} query={query} group={group} pills={pills} reset={reset} />}
    </ReportState>
  )
}

/** @param {{ data: any, query: Record<string, unknown>, group: 'day' | 'month', pills: import('react').ReactNode, reset: () => void }} props */
function Bookings({ data, query, group, pills, reset }) {
  const exporter = useExport()
  const rows = data[data.group_by] ?? []
  const s = data.summary
  const cur = data.currency
  const basis = (BASES[/** @type {keyof typeof BASES} */ (data.report_on ?? query.date_basis)] ?? String(data.report_on ?? 'booking date')).toLowerCase()
  const head = [group === 'day' ? 'Day' : 'Month', 'Booking count', 'Pax count', 'Subtotal', 'Total tax', 'Booking total', 'Gross transaction', 'Processing fees', 'Net transaction']
  const figures = (/** @type {any} */ r) => [r.subtotal_cents, r.total_tax_cents, r.booking_total_cents, r.gross_transaction_cents, r.processing_fees_cents, r.net_transaction_cents]
  const exportIt = () => exporter(api.bookings, query, fileName(`${group === 'day' ? 'daily' : 'monthly'}-bookings`, data.from, data.to), () => [head, ['Totals', s.booking_count, s.pax_count, ...figures(s).map(csv$)], ...rows.map((/** @type {any} */ r) => [r.label, r.booking_count, r.pax_count, ...figures(r).map(csv$)])])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by {basis}
        {zoneNote(data)} · <strong className="font-semibold">{num(s.booking_count)} bookings</strong> · {cancelledText(data, 'cancelled left out')}
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Booking total', value: $(s.booking_total_cents, cur), hint: `${$(s.subtotal_cents, cur)} + ${$(s.total_tax_cents, cur)} tax` },
          { label: 'Collected on them', value: $(s.gross_transaction_cents, cur), hint: 'Payments less refunds, whenever they were paid' },
          { label: 'Net transaction', value: $(s.net_transaction_cents, cur), hint: `After ${$(Math.abs(s.processing_fees_cents), cur)} processing fees` },
          { label: 'Guests booked', value: num(s.pax_count), hint: `On ${num(s.booking_count)} bookings` },
        ]}
      />
      <Breakdown title="Performance breakdown" sub={`${group === 'day' ? 'Daily' : 'Monthly'} bookings — money belongs to the booking’s ${group}, not the payment’s`} pills={pills} onExport={exportIt}>
        <div className="px-[25px] pb-6 max-[600px]:px-4">
          <ColumnChart
            label={`Booking total by ${group}`}
            categories={rows.map((/** @type {any} */ r) => ({ key: r.bucket, label: `${r.label ?? r.bucket} · ${count(r.booking_count, 'booking')}`, short: bucketShort(r.bucket) }))}
            series={[{ key: 'total', label: 'Booking total', color: SERIES.blue, values: rows.map((/** @type {any} */ r) => r.booking_total_cents ?? 0) }]}
            format={(v) => $(v, cur)}
            axis={axis$}
            empty="No bookings in these dates."
          />
        </div>
        <Table label="Bookings">
          <thead>
            <tr>
              {head.map((h, i) => (
                <Th key={h} align={i ? 'right' : 'left'}>
                  {h}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[{ ...s, label: 'Totals', bucket: '' }, ...rows].map((/** @type {any} */ r) => (
              <tr key={r.bucket || 'totals'} className={r.bucket ? undefined : 'bg-[#f4f7fc]'}>
                <Td className={r.bucket ? 'whitespace-nowrap' : 'font-semibold'}>{r.label ?? r.bucket}</Td>
                <Td align="right" className={r.bucket ? 'tabular-nums' : 'font-semibold tabular-nums'}>
                  {num(r.booking_count)}
                </Td>
                <Td align="right" className={r.bucket ? 'tabular-nums' : 'font-semibold tabular-nums'}>
                  {num(r.pax_count)}
                </Td>
                {figures(r).map((v, i) => (
                  <Td key={i} align="right" className={r.bucket ? 'tabular-nums' : 'font-semibold tabular-nums'}>
                    {$(v, cur, true)}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          Subtotal + total tax = booking total. Gross transaction is what was collected on these bookings (payments less refunds); processing fees are negative, so gross + fees = net. A deposit and a balance paid in different months both count here, in the booking’s {group} — Sales shows them in the {group} each was paid.
        </p>
      </Breakdown>
    </>
  )
}

/* ---------------------------------------------------------------------------
   By item
--------------------------------------------------------------------------- */

/** @param {TabProps & { kind: 'bookings' | 'sales', pills: import('react').ReactNode }} props */
function ItemReport({ filters, today, reset, update, params, kind, pills }) {
  const on = params.get('on') && params.get('on') in REPORT_ON ? /** @type {string} */ (params.get('on')) : filters.basis === 'departure' ? 'availability' : 'created'
  const group = GROUPINGS.some((g) => g.options.some((o) => o.value === params.get('group'))) ? /** @type {string} */ (params.get('group')) : `${on === 'last_booked' ? 'created' : on}_month`
  const name = kind === 'sales' ? 'sales-by-item' : 'bookings-by-item'
  const query = { ...reportQuery(name, filters, today), report_on: on, group_by: group }
  const read = kind === 'sales' ? api.salesByItem : api.bookingsByItem
  const report = useReport(read, query)
  usePrimaryReport(name, query)
  const columns = useItemColumns(kind)
  const controls = (
    <div className="mb-5 flex flex-wrap gap-4">
      <Field label="Filter dates on" className="min-w-[200px] flex-1">
        <Select value={on} onChange={(e) => update({ on: e.target.value })}>
          {Object.entries(REPORT_ON).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Divide rows by" className="min-w-[200px] flex-1">
        <Select value={group} onChange={(e) => update({ group: e.target.value })}>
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
  )
  return (
    <ReportState report={report} label={kind === 'sales' ? 'Sales by item' : 'Bookings by item'}>
      {(data) => <Items data={data} read={read} query={query} kind={kind} labels={columns.labels} pills={pills} controls={controls} reset={reset} />}
    </ReportState>
  )
}

/** @param {{ data: any, read: import('../../../api/reports').Report, query: Record<string, unknown>, kind: 'bookings' | 'sales', labels: Record<string, string>, pills: import('react').ReactNode, controls: import('react').ReactNode, reset: () => void }} props */
function Items({ data, read, query, kind, labels, pills, controls, reset }) {
  const exporter = useExport()
  const s = data.summary
  const cur = data.currency
  const on = (REPORT_ON[/** @type {keyof typeof REPORT_ON} */ (data.report_on)] ?? data.report_on).toLowerCase()
  const billed = (/** @type {any} */ i) => (i.subtotal_cents ?? 0) + (i.total_tax_cents ?? 0)
  const chart = perItem(data.items, kind === 'sales' ? (i) => i.gross_cents ?? 0 : billed).slice(0, 10)
  const name = kind === 'sales' ? 'sales-by-item' : 'bookings-by-item'
  const exportIt = () =>
    exporter(read, query, fileName(name, data.from, data.to), () => [
      [groupingLabel(data.group_by), 'Item', ...(data.columns ?? Object.keys(s)).map((/** @type {string} */ c) => labels[c] ?? c)],
      ['Totals', '', ...(data.columns ?? Object.keys(s)).map((/** @type {string} */ c) => (c.endsWith('_cents') ? csv$(s[c]) : s[c]))],
      ...data.items.map((/** @type {any} */ i) => [i.label ?? '', i.item, ...(data.columns ?? Object.keys(s)).map((/** @type {string} */ c) => (c.endsWith('_cents') ? csv$(i[c]) : i[c]))]),
    ])
  usePrimaryExport(exportIt)
  const tiles =
    kind === 'sales'
      ? [
          { label: 'Gross collected', value: $(s.gross_cents, cur), hint: `${$(s.gross_payment_cents, cur)} paid in · ${$(Math.abs(s.refund_gross_cents ?? 0), cur)} refunded` },
          { label: 'Net payment', value: $(s.net_payment_cents, cur), hint: `After ${$(Math.abs(s.processing_fees_cents ?? 0), cur)} processing fees` },
          { label: 'Tax collected', value: $(s.total_tax_paid_cents, cur), hint: 'Tax carried in, less tax handed back' },
          { label: 'Payments and refunds', value: num(s.payment_and_refund_count), hint: `${num(s.payment_count)} payments · ${num(s.refund_count)} refunds` },
        ]
      : [
          { label: 'Billed', value: $(billed(s), cur), hint: `${$(s.subtotal_cents, cur)} + ${$(s.total_tax_cents, cur)} tax · cancelled left out` },
          { label: 'Total paid', value: $(s.total_paid_cents, cur), hint: `${$(s.tax_paid_cents, cur)} of it tax` },
          { label: 'Bookings', value: num(s.booking_count), hint: `${num(s.cancelled_count)} cancelled` },
          { label: 'Guests', value: num(s.pax_count), hint: 'On bookings that weren’t cancelled' },
        ]
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · bookings filtered on {on}, divided by {groupingLabel(data.group_by).toLowerCase()}
        {zoneNote(data)} · <strong className="font-semibold">{num(data.pagination?.total ?? data.items.length)} rows</strong>
      </ScopeLine>
      <Tiles items={tiles} />
      <Breakdown
        title="Performance breakdown"
        sub={kind === 'sales' ? 'Sales by item — what each yacht and tour collected and gave back, for bookings in the window (not money moved in it)' : 'Bookings by item — one row per yacht and tour in each bucket; cancelled bookings counted, never earning'}
        pills={pills}
        onExport={exportIt}
      >
        <div className="px-[25px] pb-6 max-[600px]:px-4">
          {controls}
          <BarList
            label={kind === 'sales' ? 'Gross collected by item' : 'Billed by item'}
            valueHead={kind === 'sales' ? 'Gross collected' : 'Billed'}
            empty="No bookings in these dates."
            rows={chart.map((c) => ({ key: c.key, text: c.name, label: c.yacht, sub: c.tour, value: Math.max(0, c.value), display: $(c.value, cur) }))}
          />
        </div>
        <ItemTable label={kind === 'sales' ? 'Sales by item' : 'Bookings by item'} data={data} labels={labels} bucketHead={groupingLabel(data.group_by)} />
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          {kind === 'sales'
            ? 'Cancelled bookings are included: their refunds are real money. Refunds and fees are negative, so payment + refund = gross, and gross + fees = net payment. Tax is each payment’s share of its booking’s tax.'
            : '# of Bookings includes cancelled ones so it reconciles with # Cancelled; every money column leaves them out. Total Tax is tax billed; Tax is the share of it collected.'}
        </p>
      </Breakdown>
    </>
  )
}

/* ---------------------------------------------------------------------------
   By user — who made the booking: staff, online, not recorded
--------------------------------------------------------------------------- */

/** @param {TabProps & { kind: 'bookings' | 'sales', pills: import('react').ReactNode }} props */
function SellerReport({ filters, today, reset, kind, pills }) {
  const name = kind === 'sales' ? 'sales-by-user' : 'bookings-by-user'
  const query = reportQuery(name, filters, today)
  const read = kind === 'sales' ? api.salesByUser : api.bookingsByUser
  const report = useReport(read, query)
  usePrimaryReport(name, query)
  return (
    <ReportState report={report} label={kind === 'sales' ? 'Sales by user' : 'Bookings by user'}>
      {(data) => <Sellers data={data} read={read} query={query} kind={kind} pills={pills} reset={reset} />}
    </ReportState>
  )
}

/** A seller row's figures, wherever the service puts them. @param {any} u */
const figuresOf = (u) => u?.summary ?? u ?? {}

/** What a seller row is: staff, online or not recorded. @param {any} u @returns {'staff' | 'online' | 'unattributed'} */
const kindOf = (u) => (u.kind === 'staff' || u.kind === 'online' || u.kind === 'unattributed' ? u.kind : field(u, ['user', 'user_id', 'actor_id']) ? 'staff' : 'unattributed')

/** The figures the by-user reports send, read defensively (cents, fees negative). */
const BOOKED = {
  total: (/** @type {any} */ f) => field(f, ['booking_total_cents', 'total_cents']) ?? 0,
  subtotal: (/** @type {any} */ f) => field(f, ['subtotal_cents']) ?? 0,
  tax: (/** @type {any} */ f) => field(f, ['total_tax_cents', 'tax_cents']) ?? 0,
  paid: (/** @type {any} */ f) => field(f, ['total_paid_cents', 'gross_transaction_cents', 'paid_cents']) ?? 0,
  fees: (/** @type {any} */ f) => field(f, ['processing_fees_cents']) ?? 0,
  net: (/** @type {any} */ f) => field(f, ['net_transaction_cents', 'total_paid_after_processing_cents', 'net_paid_cents']) ?? (BOOKED.paid(f) + BOOKED.fees(f)),
  bookings: (/** @type {any} */ f) => field(f, ['booking_count', 'bookings']) ?? 0,
  pax: (/** @type {any} */ f) => field(f, ['pax_count', 'guests']) ?? 0,
}
const SOLD = {
  payment: (/** @type {any} */ f) => field(f, ['gross_payment_cents']) ?? 0,
  refund: (/** @type {any} */ f) => field(f, ['gross_refund_cents']) ?? 0,
  gross: (/** @type {any} */ f) => field(f, ['gross_transaction_cents']) ?? SOLD.payment(f) + SOLD.refund(f),
  fees: (/** @type {any} */ f) => field(f, ['processing_fees_cents']) ?? 0,
  net: (/** @type {any} */ f) => field(f, ['net_transaction_cents']) ?? SOLD.gross(f) + SOLD.fees(f),
  tax: (/** @type {any} */ f) => field(f, ['total_tax_paid_cents', 'tax_paid_cents']) ?? 0,
}

/** @param {{ data: any, read: import('../../../api/reports').Report, query: Record<string, unknown>, kind: 'bookings' | 'sales', pills: import('react').ReactNode, reset: () => void }} props */
function Sellers({ data, read, query, kind, pills, reset }) {
  const state = useWorkspace()
  const exporter = useExport()
  const cur = data.currency
  const users = listOf(data, ['users', 'sellers', 'rows'])
  const s = data.summary ?? {}
  const staffName = (/** @type {any} */ u) => {
    const id = field(u, ['user_id', 'user', 'actor_id'])
    return state.staff.find((x) => x.id === id)?.name ?? field(u, ['user_name', 'name']) ?? (id ? String(id) : 'A staff member')
  }
  const nameOf = (/** @type {any} */ u) => (kindOf(u) === 'staff' ? staffName(u) : kindOf(u) === 'online' ? 'Online bookings' : 'No staff member recorded')
  const subOf = (/** @type {any} */ u) => (kindOf(u) === 'staff' ? `Staff${staffName(u) !== String(field(u, ['user_id', 'user']) ?? '') ? '' : ' · no name in the console'}` : kindOf(u) === 'online' ? 'Guests on the website or a booking widget' : 'Made in the booking service with no staff member named')
  const groups = /** @type {const} */ (['staff', 'online', 'unattributed']).map((k) => ({ kind: k, users: users.filter((u) => kindOf(u) === k) }))
  const sumOf = (/** @type {any[]} */ us, /** @type {(f: any) => number} */ get) => us.reduce((n, u) => n + Number(get(figuresOf(u)) ?? 0), 0)
  const value = kind === 'sales' ? SOLD.net : BOOKED.total
  const ranked = [...users].sort((a, b) => value(figuresOf(b)) - value(figuresOf(a))).slice(0, 10)
  const name = kind === 'sales' ? 'sales-by-user' : 'bookings-by-user'
  const bookedHead = ['Seller', 'Kind', 'Item', 'Bookings', 'Pax', 'Subtotal', 'Total tax', 'Booking total', 'Paid', 'Processing fees', 'Net']
  const soldHead = ['Seller', 'Kind', 'Gross payment', 'Gross refund', 'Gross transaction', 'Processing fees', 'Net transaction', 'Tax paid', 'Payments', 'Refunds', 'Bookings']
  const bookedLine = (/** @type {any} */ f) => [BOOKED.subtotal(f), BOOKED.tax(f), BOOKED.total(f), BOOKED.paid(f), BOOKED.fees(f), BOOKED.net(f)]
  const soldLine = (/** @type {any} */ f) => [SOLD.payment(f), SOLD.refund(f), SOLD.gross(f), SOLD.fees(f), SOLD.net(f), SOLD.tax(f)]
  const soldCounts = (/** @type {any} */ f) => [f.payment_count, f.refund_count, f.booking_count]
  const exportIt = () =>
    exporter(read, query, fileName(name, data.from, data.to), () =>
      kind === 'sales'
        ? [soldHead, ...users.map((u) => [nameOf(u), SELLER_KINDS[kindOf(u)], ...soldLine(figuresOf(u)).map(csv$), ...soldCounts(figuresOf(u)).map((x) => x ?? 0)])]
        : [bookedHead, ...users.flatMap((u) => [[nameOf(u), SELLER_KINDS[kindOf(u)], 'All items', BOOKED.bookings(figuresOf(u)), BOOKED.pax(figuresOf(u)), ...bookedLine(figuresOf(u)).map(csv$)], ...listOf(u, ['items']).map((i) => [nameOf(u), SELLER_KINDS[kindOf(u)], i.item ?? '', BOOKED.bookings(i), BOOKED.pax(i), ...bookedLine(i).map(csv$)])])],
    )
  usePrimaryExport(exportIt)
  const tile = (/** @type {'staff' | 'online' | 'unattributed'} */ k, /** @type {string} */ label) => {
    const us = groups.find((g) => g.kind === k)?.users ?? []
    return kind === 'sales'
      ? { label, value: $(sumOf(us, SOLD.net), cur), hint: `${num(sumOf(us, (f) => f.payment_count ?? 0))} payments · ${num(sumOf(us, (f) => f.refund_count ?? 0))} refunds` }
      : { label, value: $(sumOf(us, BOOKED.total), cur), hint: `${count(sumOf(us, BOOKED.bookings), 'booking')}${k === 'staff' ? ` · ${count(us.length, 'person', 'people')}` : ''}` }
  }
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · {kind === 'sales' ? 'counted on the day money moved, credited to whoever made the booking' : 'counted by booking date'}
        {zoneNote(data)} · <strong className="font-semibold">{count(field(s, ['users']) ?? users.length, 'seller')}</strong>
        {kind === 'bookings' ? ` · ${cancelledText(data, 'cancelled left out')}` : ''}
      </ScopeLine>
      <Tiles
        items={[
          kind === 'sales'
            ? { label: 'Net transaction', value: $(SOLD.net(s), cur), hint: `${$(SOLD.payment(s), cur)} in · ${$(Math.abs(SOLD.refund(s)), cur)} refunded` }
            : { label: 'Booking total', value: $(BOOKED.total(s), cur), hint: `${count(BOOKED.bookings(s), 'booking')} · ${$(BOOKED.paid(s), cur)} paid` },
          tile('staff', kind === 'sales' ? 'Taken on staff bookings' : 'Booked by staff'),
          tile('online', kind === 'sales' ? 'Taken on online bookings' : 'Booked online'),
          tile('unattributed', 'No staff member recorded'),
        ]}
      />
      <Breakdown title="Performance breakdown" sub={kind === 'sales' ? 'Sales by user — money moved, credited to whoever made the booking; online never counted under staff' : 'Bookings by user — what each staff member sold, with online bookings and unrecorded ones apart'} pills={pills} onExport={exportIt}>
        <div className="px-[25px] pb-6 max-[600px]:px-4">
          <BarList
            label={kind === 'sales' ? 'Net transaction by seller' : 'Booking total by seller'}
            valueHead={kind === 'sales' ? 'Net transaction' : 'Booking total'}
            empty={kind === 'sales' ? 'No payment or refund was recorded in these dates.' : 'No bookings in these dates.'}
            rows={ranked.map((u, i) => ({ key: `${kindOf(u)}-${field(u, ['user_id', 'user']) ?? i}`, text: nameOf(u), label: nameOf(u), sub: subOf(u), value: Math.max(0, value(figuresOf(u))), display: $(value(figuresOf(u)), cur) }))}
          />
        </div>
        {users.length > 0 && (
          <Table label={kind === 'sales' ? 'Sales by user' : 'Bookings by user'}>
            <thead>
              <tr>
                {(kind === 'sales' ? soldHead : bookedHead)
                  .filter((h) => h !== 'Kind')
                  .map((h, i) => (
                    <Th key={h} align={i > (kind === 'sales' ? 0 : 1) ? 'right' : 'left'}>
                      {h}
                    </Th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {groups
                .filter((g) => g.users.length)
                .map((g) => [
                  <tr key={`head-${g.kind}`}>
                    <Td colSpan={10} className="bg-[#edf2f7]/40 py-2.5 text-[11px] font-semibold tracking-[0.8px] text-head uppercase">
                      {SELLER_KINDS[g.kind]}
                    </Td>
                  </tr>,
                  ...g.users.flatMap((u, n) => {
                    const f = figuresOf(u)
                    const key = `${g.kind}-${field(u, ['user_id', 'user']) ?? n}`
                    if (kind === 'sales') {
                      return [
                        <tr key={key}>
                          <Td className="font-medium">
                            {nameOf(u)}
                            <CellSub>{subOf(u)}</CellSub>
                          </Td>
                          {soldLine(f).map((v, i) => (
                            <Td key={i} align="right" className="tabular-nums">
                              {$(v, cur, true)}
                            </Td>
                          ))}
                          {soldCounts(f).map((v, i) => (
                            <Td key={`c${i}`} align="right" className="tabular-nums">
                              {num(v)}
                            </Td>
                          ))}
                        </tr>,
                      ]
                    }
                    return [
                      <tr key={key} className="bg-[#f4f7fc]">
                        <Td className="font-semibold">
                          {nameOf(u)}
                          <CellSub>{subOf(u)}</CellSub>
                        </Td>
                        <Td className="text-muted">{listOf(u, ['items']).length || field(f, ['items']) ? count(listOf(u, ['items']).length || field(f, ['items']), 'item') : 'All items'}</Td>
                        <Td align="right" className="font-semibold tabular-nums">
                          {num(BOOKED.bookings(f))}
                        </Td>
                        <Td align="right" className="font-semibold tabular-nums">
                          {num(BOOKED.pax(f))}
                        </Td>
                        {bookedLine(f).map((v, i) => (
                          <Td key={i} align="right" className="font-semibold tabular-nums">
                            {$(v, cur, true)}
                          </Td>
                        ))}
                      </tr>,
                      ...listOf(u, ['items']).map((i, j) => (
                        <tr key={`${key}-${i.offering_id ?? j}`}>
                          <Td />
                          <Td className="min-w-[220px]">{i.item ?? 'An item'}</Td>
                          <Td align="right" className="tabular-nums">
                            {num(BOOKED.bookings(i))}
                          </Td>
                          <Td align="right" className="tabular-nums">
                            {num(BOOKED.pax(i))}
                          </Td>
                          {bookedLine(i).map((v, k) => (
                            <Td key={k} align="right" className="tabular-nums">
                              {$(v, cur, true)}
                            </Td>
                          ))}
                        </tr>
                      )),
                    ]
                  }),
                ])}
            </tbody>
          </Table>
        )}
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          A booking is a staff member’s when it was made in the console under their name, online when a guest booked it on the website or through a booking widget — never counted under staff — and “not recorded” when the booking service has no name for it. Staff are named from the console’s own team list; the booking service keeps only the id a booking was made under. {kind === 'sales' ? 'Refunds and processing fees are negative, so every row is a sum.' : 'Held bookings count; processing fees are negative, so paid + fees = net.'}
        </p>
      </Breakdown>
    </>
  )
}

/* ---------------------------------------------------------------------------
   By customer — the old by-user report, moved unchanged; whole units
--------------------------------------------------------------------------- */

/** @param {TabProps & { pills: import('react').ReactNode }} props */
function CustomerReport({ filters, today, reset, pills }) {
  const query = windowQuery(windowFor('period', filters, today), 'start_date')
  const report = useReport(api.bookingsByCustomer, query)
  usePrimaryReport('bookings-by-customer', query)
  return (
    <ReportState report={report} label="Bookings by customer">
      {(data) => <Customers data={data} pills={pills} reset={reset} />}
    </ReportState>
  )
}

const USER_FIGURES = /** @type {const} */ (['subtotal', 'total_tax', 'booking_total', 'gross_transaction', 'processing_fees', 'net_transaction'])

/** @param {{ data: any, pills: import('react').ReactNode, reset: () => void }} props */
function Customers({ data, pills, reset }) {
  const cur = data.currency
  const users = /** @type {any[]} */ (data.users ?? [])
  const total = (/** @type {string} */ k) => users.reduce((n, u) => n + cents(u.summary[k]), 0)
  const tally = (/** @type {string} */ k) => users.reduce((n, u) => n + Number(u.summary[k] ?? 0), 0)
  const ranked = [...users].sort((a, b) => cents(b.summary.booking_total) - cents(a.summary.booking_total)).slice(0, 10)
  const head = ['Customer', 'Email', 'Item', 'Bookings', 'Pax', 'Subtotal', 'Total tax', 'Booking total', 'Gross transaction', 'Processing fees', 'Net transaction']
  const exportIt = () =>
    downloadCsv(fileName('bookings-by-customer', data.start_date, data.end_date), [
      head,
      ...users.flatMap((u) => u.items.map((/** @type {any} */ i) => [u.user, u.customer_email ?? '', i.item, i.booking_count, i.pax_count, ...USER_FIGURES.map((k) => csv$(cents(i[k])))])),
    ])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.start_date, data.end_date)} · counted by booking date · <strong className="font-semibold">{num(users.length)} customers</strong> · cancelled left out
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Booking total', value: $(total('booking_total'), cur), hint: `${$(total('subtotal'), cur)} + ${$(total('total_tax'), cur)} tax` },
          { label: 'Collected', value: $(total('gross_transaction'), cur), hint: `Net ${$(total('net_transaction'), cur)} after fees` },
          { label: 'Customers', value: num(users.length), hint: `${num(tally('items'))} customer–item pairs` },
          { label: 'Bookings', value: num(tally('booking_count')), hint: `${num(tally('pax_count'))} guests` },
        ]}
      />
      <Breakdown title="Performance breakdown" sub="Bookings by customer — what each customer buys, one line per item" pills={pills} onExport={exportIt}>
        <div className="px-[25px] pb-6 max-[600px]:px-4">
          <BarList
            label="Booking total by customer"
            valueHead="Booking total"
            empty="No bookings in these dates."
            rows={ranked.map((u) => ({ key: u.customer_id, text: u.user, label: u.user, sub: `${count(u.summary.booking_count, 'booking')} · ${count(u.summary.items, 'item')}`, value: cents(u.summary.booking_total), display: $(cents(u.summary.booking_total), cur) }))}
          />
        </div>
        {users.length > 0 && (
          <Table label="Bookings by customer">
            <thead>
              <tr>
                <Th>Customer</Th>
                <Th>Item</Th>
                <Th align="right">Bookings</Th>
                <Th align="right">Pax</Th>
                {['Subtotal', 'Total tax', 'Booking total', 'Gross transaction', 'Processing fees', 'Net transaction'].map((h) => (
                  <Th key={h} align="right">
                    {h}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => [
                <tr key={u.customer_id} className="bg-[#f4f7fc]">
                  <Td className="font-semibold">
                    {u.user}
                    {u.customer_email && <CellSub>{u.customer_email}</CellSub>}
                  </Td>
                  <Td className="text-muted">
                    {num(u.summary.items)} item{u.summary.items === 1 ? '' : 's'}
                  </Td>
                  <Td align="right" className="font-semibold tabular-nums">
                    {num(u.summary.booking_count)}
                  </Td>
                  <Td align="right" className="font-semibold tabular-nums">
                    {num(u.summary.pax_count)}
                  </Td>
                  {USER_FIGURES.map((k) => (
                    <Td key={k} align="right" className="font-semibold tabular-nums">
                      {$(k === 'processing_fees' ? -cents(u.summary[k]) : cents(u.summary[k]), cur, true)}
                    </Td>
                  ))}
                </tr>,
                ...u.items.map((/** @type {any} */ i) => (
                  <tr key={`${u.customer_id}-${i.offering_id}`}>
                    <Td />
                    <Td className="min-w-[220px]">{i.item}</Td>
                    <Td align="right" className="tabular-nums">
                      {num(i.booking_count)}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(i.pax_count)}
                    </Td>
                    {USER_FIGURES.map((k) => (
                      <Td key={k} align="right" className="tabular-nums">
                        {$(k === 'processing_fees' ? -cents(i[k]) : cents(i[k]), cur, true)}
                      </Td>
                    ))}
                  </tr>
                )),
              ])}
            </tbody>
          </Table>
        )}
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          A customer who booked the same item three times appears once, with 3 bookings. Held bookings count; cancelled ones don’t. Processing fees are shown negative here to match the other reports — net = gross − fees.
        </p>
      </Breakdown>
    </>
  )
}
