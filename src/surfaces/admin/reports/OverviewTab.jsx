import { Link } from 'react-router-dom'
import { overview } from '../../../api/reports'
import { BASES, windowFor, windowQuery } from '../../../domain/reports'
import { lookup } from '../../../domain/bookings'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { downloadCsv } from '../../../lib/csv'
import { BarList, ColumnChart, SegmentedBar } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { YachtThumb } from '../../../components/YachtThumb'
import { $, axis$, bucketLong, bucketShort, count, csv$, fileName, num, rangeText } from './format'
import { ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useReport } from './useReport'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * The overview: the business in one call (`GET /overview`) — booked revenue
 * and guests in the window, money in and out of the ledger, what is owed now,
 * this year against last, and the best-selling items.
 *
 * @param {{ filters: { range: string, from: string, to: string, basis: 'created' | 'departure' }, today: string, reset: () => void }} props
 */
export function OverviewTab({ filters, today, reset }) {
  const query = { ...windowQuery(windowFor('period', filters, today)), date_basis: filters.basis, top_limit: 5 }
  const report = useReport(overview, query)
  usePrimaryReport('overview', query)
  return (
    <ReportState report={report} label="The overview">
      {(data) => <Overview data={data} reset={reset} />}
    </ReportState>
  )
}

/** @param {{ data: any, reset: () => void }} props */
function Overview({ data, reset }) {
  const state = useWorkspace()
  const l = lookup(state)
  const cur = data.currency
  const b = data.bookings
  const yoy = data.year_over_year
  const basis = BASES[/** @type {keyof typeof BASES} */ (data.date_basis)] ?? data.date_basis
  const buckets = data.transactions?.buckets ?? []
  const byMonth = data.transactions?.granularity === 'month'

  const exportYoy = () =>
    downloadCsv(fileName('year-over-year', `${yoy.last_year.year}-01-01`, `${yoy.this_year.year}-12-31`), [
      ['Month', `${yoy.this_year.year} bookings`, `${yoy.this_year.year} guests`, `${yoy.this_year.year} booked`, `${yoy.last_year.year} bookings`, `${yoy.last_year.year} guests`, `${yoy.last_year.year} booked`],
      ...yoy.this_year.months.map((/** @type {any} */ m, /** @type {number} */ i) => {
        const p = yoy.last_year.months[i] ?? { bookings: 0, guests: 0, booked_cents: 0 }
        return [MONTHS[i], m.bookings, m.guests, csv$(m.booked_cents), p.bookings, p.guests, csv$(p.booked_cents)]
      }),
    ])
  usePrimaryExport(exportYoy)

  /** The service names an item by the operator's headline, or by its id when there is none — the console can do better. */
  const itemName = (/** @type {any} */ t) => {
    if (t.label && t.label !== t.offering_id) return t.label
    const y = l.yachts.get(t.yacht_id)?.name
    const tt = l.experiences.get(t.tour_type_id)?.name
    // Never a bare id on screen: name what's known, else say what it is.
    return y && tt ? `${y} | ${tt}` : y || tt || 'An item with no name yet'
  }

  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by {basis.toLowerCase()} · <strong className="font-semibold">{count(b.total, 'booking')}</strong>
      </ScopeLine>

      <Tiles
        items={[
          { label: 'Booked revenue', value: $(b.booked_cents, cur), hint: `${count(b.active, 'active booking')}${b.cancelled ? ` · ${num(b.cancelled)} cancelled left out` : ''}` },
          { label: 'Payments received', value: $(data.payments.net_cents, cur), hint: `${$(data.payments.recorded_cents, cur)} in · ${$(data.payments.refunded_cents, cur)} refunded, on the day it moved` },
          { label: 'Outstanding', value: $(data.outstanding.owed_cents, cur), hint: `${num(data.outstanding.bookings)} live bookings owe · company-wide, as of now` },
          { label: 'Guests booked', value: num(b.guests), hint: 'Party sizes on active bookings — reservations, not check-ins' },
        ]}
      />

      <div className="mb-5 grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-5 max-[1100px]:grid-cols-1">
        <Section
          title="Booked revenue by month"
          sub={`${yoy.this_year.year} against ${yoy.last_year.year}, by ${basis.toLowerCase()} — whole years, whatever dates are chosen`}
          onExport={exportYoy}
        >
          <ColumnChart
            label={`Booked revenue by month, ${yoy.this_year.year} against ${yoy.last_year.year}`}
            categories={MONTHS.map((m) => ({ key: m, label: `${m} ${yoy.this_year.year}`, short: m }))}
            series={[
              { key: 'this', label: String(yoy.this_year.year), color: SERIES.blue, values: yoy.this_year.months.map((/** @type {any} */ m) => m.booked_cents) },
              { key: 'last', label: String(yoy.last_year.year), color: SERIES.muted, values: yoy.last_year.months.map((/** @type {any} */ m) => m.booked_cents) },
            ]}
            format={(v) => $(v, cur)}
            axis={axis$}
            empty="Nothing booked this year or last."
          />
          <p className="mt-1 text-xs text-muted">
            {yoy.this_year.year}: {$(yoy.this_year.booked_cents, cur)} over {num(yoy.this_year.bookings)} bookings · {yoy.last_year.year}: {$(yoy.last_year.booked_cents, cur)} over {num(yoy.last_year.bookings)}
          </p>
        </Section>

        <Section
          title="Money in and out"
          sub={`Payments and refunds by the ${byMonth ? 'month' : 'day'} they were recorded`}
          onExport={() =>
            downloadCsv(fileName('payments-and-refunds', data.from, data.to), [
              [byMonth ? 'Month' : 'Day', 'Payments', 'Payment count', 'Refunds', 'Refund count'],
              ...buckets.map((/** @type {any} */ x) => [x.bucket, csv$(x.payments_cents), x.payments_count, csv$(x.refunds_cents), x.refunds_count]),
            ])
          }
        >
          <ColumnChart
            label="Payments received and refunds paid out"
            height={190}
            categories={buckets.map((/** @type {any} */ x) => ({ key: x.bucket, label: bucketLong(x.bucket), short: bucketShort(x.bucket) }))}
            series={[
              { key: 'in', label: 'Payments', color: SERIES.blue, values: buckets.map((/** @type {any} */ x) => x.payments_cents) },
              { key: 'out', label: 'Refunds', color: SERIES.orange, values: buckets.map((/** @type {any} */ x) => -x.refunds_cents) },
            ]}
            format={(v) => $(Math.abs(v), cur)}
            axis={axis$}
            empty="No payment or refund was recorded in these dates."
          />
        </Section>
      </div>

      <div className="grid grid-cols-2 gap-5 max-[1100px]:grid-cols-1">
        <Section
          title="Top items"
          sub="Best sellers by booked revenue · an item is one yacht with one tour"
          action={
            <PillLink to="/reports/performance?report=bookings-item">View performance</PillLink>
          }
        >
          <BarList
            label="Top items by booked revenue"
            valueHead="Booked revenue"
            empty="Nothing booked in these dates."
            rows={data.top_items.map((/** @type {any} */ t) => ({
              key: t.offering_id,
              text: itemName(t),
              label: itemName(t),
              lead: <YachtThumb yacht={l.yachts.get(t.yacht_id)} className="size-11 shrink-0 max-[600px]:hidden" />,
              sub: `${count(t.bookings, 'booking')} · ${count(t.guests, 'guest')}`,
              value: t.revenue_cents,
              display: $(t.revenue_cents, cur),
            }))}
          />
        </Section>

        <Section title="Booking outcomes" sub={`Bookings taken in these dates, by ${basis.toLowerCase()}`}>
          <SegmentedBar
            label="Booking outcomes"
            parts={[
              { key: 'active', label: 'Active', value: b.active, display: num(b.active), color: SERIES.blue },
              { key: 'cancelled', label: 'Cancelled', value: b.cancelled, display: num(b.cancelled), color: SERIES.orange },
            ]}
          />
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Cancelled bookings are counted here so the total matches the booking list, and left out of revenue and guests. Outstanding money is in{' '}
            <Link to="/reports/accounting" className="text-accent hover:underline">
              Accounting
            </Link>
            .
          </p>
        </Section>
      </div>
    </>
  )
}

/** A link styled as the console's pill button. @param {{ to: string, children: import('react').ReactNode }} props */
function PillLink({ to, children }) {
  return (
    <Link to={to} className="inline-flex items-center justify-center rounded-btn border border-[#d8e1ee] bg-white/75 px-[11px] py-[7px] text-xs font-medium whitespace-nowrap text-ink transition-colors hover:bg-accent-wash">
      {children}
    </Link>
  )
}
