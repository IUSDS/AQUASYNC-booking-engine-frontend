import { Link } from 'react-router-dom'
import * as api from '../../../api/reports'
import { CANCEL_REASONS, OPERATING_HOURS, conversionReport, occupancyReport, resolveRange, windowFor, windowQuery } from '../../../domain/reports'
import { QUOTE_STATE } from '../../../domain/status'
import { waitingOn } from '../../../api/source'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { downloadCsv } from '../../../lib/csv'
import { BarList, Meter } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { Notice } from '../../../ui/Notice'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { $, csv$, dateOf, fileName, num, rangeText, statusWord, zoneNote } from './format'
import { ColumnPicker, Pager, Pills, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { CANCEL_MONEY, VIEWS, pagingOf, reportQuery, viewOf } from './views'
import { BookingDetailsView, CrewView, ResourceView } from './OperationsReports'

/**
 * Operations. Its first view is the chase lists — documents still to sign
 * (`GET /unsigned-documents`, by the day each was issued), cancellations and
 * what their terms keep and owe back (`GET /cancelled-bookings`, by the day
 * of cancelling), crew on trips (`GET /crew-payments`, by booking date) —
 * and, worked out here as the service has no endpoint for them, occupancy
 * and quote conversion. The others, picked with `report` in the URL: booking
 * details, crew and resource usage (OperationsReports.jsx).
 *
 * @param {import('./PerformanceTab').TabProps} props
 */
export function OperationsTab(props) {
  const view = viewOf('operations', props.params.get('report'))
  const pills = (
    <div className="mb-5">
      <Pills label="Operations reports" items={VIEWS.operations} value={view.key} onChange={(k) => props.update({ report: k })} />
    </div>
  )
  if (view.key === 'booking-details') return <BookingDetailsView {...props} pills={pills} />
  if (view.key === 'crew') return <CrewView {...props} pills={pills} />
  if (view.key === 'resources') return <ResourceView {...props} pills={pills} />
  return <ChaseLists {...props} pills={pills} />
}

/** @param {import('./PerformanceTab').TabProps & { pills: import('react').ReactNode }} props */
function ChaseLists({ filters, today, reset, update, params, pills }) {
  const state = useWorkspace()
  const tz = state.workspace.timezone
  // Unsigned documents weren't rebuilt: they keep their own presets and UTC days.
  const docsQuery = windowQuery(windowFor('simple', filters, today), 'start_date')
  const asked = (params.get('ccols') ?? '').split(',').filter(Boolean)
  const cancelColumns = useReport(api.cancelledColumns, {})
  const offered = /** @type {{ value: string, label: string }[]} */ (/** @type {any} */ (cancelColumns.data)?.columns ?? [])
  const pickable = offered.filter((x) => !CANCEL_MONEY.includes(x.value))
  // Columns ticked off never take the money columns with them.
  const money = offered.map((x) => x.value).filter((v) => CANCEL_MONEY.includes(v))
  const cpaging = pagingOf(params, 'c')
  const cancelBase = { ...reportQuery('cancelled-bookings', filters, today, 'currency'), ...(asked.length ? { columns: [...asked, ...money.filter((m) => !asked.includes(m))] } : {}) }
  const docs = useReport(api.unsignedDocuments, docsQuery)
  const cancelled = useReport(api.cancelled, { ...cancelBase, ...cpaging.query })
  const crew = useReport(api.crewPayments, reportQuery('crew-payments', filters, today, 'currency'))
  usePrimaryReport('cancelled-bookings', cancelBase)

  const d = /** @type {any} */ (docs.data)
  const c = /** @type {any} */ (cancelled.data)
  const k = /** @type {any} */ (crew.data)
  const refunded = c ? (c.summary?.refunded_cents ?? c.bookings.reduce((n, /** @type {any} */ b) => n + (b.refunded_cents ?? 0), 0)) : 0
  const noAmounts = k ? k.amount_column_present === false : false
  const paidKnown = k ? !noAmounts && k.payments.some((/** @type {any} */ p) => p.amount_paid_cents !== null && p.amount_paid_cents !== undefined) : false
  const crewPaid = k ? (k.total_paid_cents ?? k.payments.reduce((n, /** @type {any} */ p) => n + (p.amount_paid_cents ?? 0), 0)) : 0
  const w = windowFor('report', filters, today, 'all')
  const shown = 'period' in w ? resolveRange(/** @type {any} */ (w.period), today) : w

  const exportDocs = d
    ? () =>
        downloadCsv(fileName('unsigned-documents', d.start_date, d.end_date), [
          ['Document', 'Booking', 'Booking status', 'Customer', 'Email', 'Yacht', 'Tour', 'Trip', 'Issued', 'Link expires', 'Required', 'Before confirmation'],
          ...d.documents.map((/** @type {any} */ x) => [x.name, x.reference, x.booking_status, x.customer_name, x.customer_email ?? '', x.yacht, x.tour_type, x.starts_at?.slice(0, 10) ?? '', x.issued_at?.slice(0, 10) ?? '', x.token_expires_at?.slice(0, 10) ?? '', x.is_required ? 'Yes' : 'No', x.required_before_confirmation ? 'Yes' : 'No']),
        ])
    : null
  usePrimaryExport(exportDocs)

  return (
    <>
      {pills}
      <ScopeLine onReset={reset}>
        {rangeText(shown?.from, shown?.to)} · each list counts on its own date: documents by when they were issued, cancellations by when they happened, crew by booking date{zoneNote(c)}
      </ScopeLine>

      <Tiles
        items={[
          { label: 'Unsigned documents', value: d ? num(d.count) : '—', hint: d ? `${num(d.documents.filter((/** @type {any} */ x) => x.required_before_confirmation).length)} needed before a booking can be confirmed` : 'Loading…' },
          { label: 'Cancelled bookings', value: c ? num(c.summary?.count ?? c.count ?? c.pagination?.total ?? c.bookings.length) : '—', hint: c ? `${$(refunded, c.currency)} refunded on them` : 'Loading…' },
          { label: 'Crew assignments', value: k ? num(k.count ?? k.pagination?.total ?? k.payments.length) : '—', hint: k ? `${num(k.payments.filter((/** @type {any} */ p) => p.assignment_status === 'accepted').length)} accepted · ${num(k.payments.filter((/** @type {any} */ p) => p.assignment_status === 'released').length)} released` : 'Loading…' },
          {
            label: 'Crew pay recorded',
            value: k ? (paidKnown ? $(crewPaid) : 'Not recorded') : '—',
            hint: !k || noAmounts ? 'The booking service has nowhere to record crew pay yet' : paidKnown ? 'Recorded on the assignments' : 'No pay is recorded on these assignments',
          },
        ]}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <Section
          title="Departure readiness"
          sub="Who still has to sign, and who is crewing — soonest trip first"
          onExport={exportDocs ?? undefined}
          exportLabel="Documents CSV"
          bodyClassName="p-0"
        >
          <details className="group border-b border-line-soft/60" open>
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-[25px] py-4 text-[14px] font-medium select-none max-[600px]:px-4">
              Unsigned documents
              <strong className="font-semibold text-tab-selected-fg">{d ? `${num(d.count)} document${d.count === 1 ? '' : 's'}` : '…'}</strong>
            </summary>
            <ReportState report={docs} label="Unsigned documents">
              {(data) => <Documents data={data} tz={tz} />}
            </ReportState>
          </details>
          <details className="group">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-[25px] py-4 text-[14px] font-medium select-none max-[600px]:px-4">
              Crew on trips
              <strong className="font-semibold text-tab-selected-fg">{k ? `${num(k.count ?? k.payments.length)} assignment${(k.count ?? k.payments.length) === 1 ? '' : 's'}` : '…'}</strong>
            </summary>
            <ReportState report={crew} label="Crew assignments">
              {(data) => <CrewPayments data={data} tz={tz} />}
            </ReportState>
          </details>
        </Section>

        <ReportState report={cancelled} label="Cancellations">
          {(data) => (
            <Cancellations
              data={data}
              tz={tz}
              query={cancelBase}
              columns={pickable}
              selected={asked.length ? asked : pickable.map((x) => x.value)}
              onColumns={(next) => update({ ccols: next.length === pickable.length ? '' : next.join(',') })}
              pager={<Pager label="Cancelled bookings" pagination={data.pagination} shown={data.bookings.length} paging={cpaging} onChange={update} />}
            />
          )}
        </ReportState>

        <Occupancy from={(shown ?? resolveRange('last_30_days', today))?.from ?? today} to={(shown ?? resolveRange('last_30_days', today))?.to ?? today} assumed={!shown} />
      </div>
    </>
  )
}

/** @param {{ data: any, tz: string }} props */
function Documents({ data, tz }) {
  if (!data.documents.length) return <p className="px-[25px] pb-6 text-[13px] text-muted max-[600px]:px-4">Every document issued in these dates is signed.</p>
  return (
    <Table label="Unsigned documents">
      <thead>
        <tr>
          <Th>Booking</Th>
          <Th>Document</Th>
          <Th>Trip</Th>
          <Th>Link expires</Th>
          <Th>Blocks confirming</Th>
        </tr>
      </thead>
      <tbody>
        {data.documents.map((/** @type {any} */ x) => (
          <tr key={x.document_id}>
            <Td>
              <Link to={`/bookings/${encodeURIComponent(x.reference)}`} className="font-medium text-accent hover:underline">
                {x.reference}
              </Link>
              <CellSub>
                {x.customer_name}
                {x.customer_email ? ` · ${x.customer_email}` : ''}
              </CellSub>
            </Td>
            <Td>
              {x.name}
              <CellSub>
                v{x.template_version} · {x.is_required ? 'required' : 'optional'} · issued {dateOf(x.issued_at, tz)}
              </CellSub>
            </Td>
            <Td>
              {dateOf(x.starts_at, tz)}
              <CellSub>
                {x.yacht} · {x.tour_type}
              </CellSub>
            </Td>
            <Td>{dateOf(x.token_expires_at, tz)}</Td>
            <Td>{x.required_before_confirmation ? <StatusBadge status="Needed before confirming" /> : <span className="text-[13px] text-muted">No · {statusWord(x.booking_status).toLowerCase()}</span>}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

/**
 * Crew on trips. The booking service's schema has nowhere to keep crew pay
 * unless an operator added the columns; it says which (`amount_column_present`)
 * and sends null amounts when there are none, so nothing here reads as $0.
 *
 * @param {{ data: any, tz: string }} props
 */
function CrewPayments({ data, tz }) {
  const noAmounts = data.amount_column_present === false
  if (!data.payments.length) return <p className="px-[25px] pb-6 text-[13px] text-muted max-[600px]:px-4">No crew on bookings taken in these dates.</p>
  return (
    <>
      <Table label="Crew assignments">
        <thead>
          <tr>
            <Th>Crew member</Th>
            <Th>Booking</Th>
            <Th>Trip</Th>
            <Th>Assignment</Th>
            <Th align="right">Paid</Th>
          </tr>
        </thead>
        <tbody>
          {data.payments.map((/** @type {any} */ p) => (
            <tr key={p.assignment_id}>
              <Td>
                <span className="font-medium">{p.crew_member_name ?? 'Unknown crew member'}</span>
                <CellSub>{statusWord(p.role)}</CellSub>
              </Td>
              <Td>
                <Link to={`/bookings/${encodeURIComponent(p.reference)}`} className="font-medium text-accent hover:underline">
                  {p.reference}
                </Link>
                <CellSub>{statusWord(p.booking_status)}</CellSub>
              </Td>
              <Td>
                {dateOf(p.starts_at, data.timezone ?? tz)}
                <CellSub>
                  {p.yacht} · {p.tour_type}
                </CellSub>
              </Td>
              <Td>
                <StatusBadge status={statusWord(p.assignment_status)} />
              </Td>
              <Td align="right" className="tabular-nums">
                {noAmounts || p.amount_paid_cents === null || p.amount_paid_cents === undefined ? <span className="text-muted">Not recorded</span> : $(p.amount_paid_cents, p.currency, true)}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="px-[25px] py-4 text-xs text-muted max-[600px]:px-4">
        Every assignment is listed — released and declined ones too — so a replaced captain still shows.{' '}
        {noAmounts ? 'The booking service has no place to record crew pay yet, so “Paid” stays empty rather than guessed.' : 'An assignment with no amount on it shows “Not recorded”, never $0.'}
      </p>
    </>
  )
}

/** The money a cancellation table always shows, in order. */
const MONEY_HEADS = [
  ['booking_total_cents', 'Booking total'],
  ['paid_cents', 'Paid'],
  ['cancellation_fee_cents', 'Cancellation fee'],
  ['refund_due_cents', 'Refund due'],
  ['refunded_cents', 'Refunded'],
  ['refund_owed_cents', 'Refund still owed'],
  ['retained_cents', 'Kept'],
]

/** The service may name "refund still owed" another way. @param {any} b */
const owedOf = (b) => b.refund_owed_cents ?? b.refund_outstanding_cents ?? b.refund_remaining_cents ?? (b.refund_due_cents === null || b.refund_due_cents === undefined ? null : Math.max(0, b.refund_due_cents - (b.refunded_cents ?? 0)))

/** @param {any} b @param {string} k */
const moneyOf = (b, k) => (k === 'refund_owed_cents' ? owedOf(b) : k === 'retained_cents' ? (b.retained_cents ?? (b.paid_cents ?? 0) - (b.refunded_cents ?? 0)) : b[k])

/**
 * Cancellations: paid, what the booking's terms keep (the cancellation fee)
 * and owe back (refund due), what was refunded, what is still owed and what
 * was kept. The fee and refund due come from the terms the booking was taken
 * under; with no terms on record they're blank — missing, not zero.
 *
 * @param {{ data: any, tz: string, query: Record<string, unknown>, columns: { value: string, label: string }[], selected: string[], onColumns: (next: string[]) => void, pager: import('react').ReactNode }} props
 */
function Cancellations({ data, tz, query, columns, selected, onColumns, pager }) {
  const exporter = useExport()
  const labels = Object.fromEntries(columns.map((x) => [x.value, x.label]))
  const zone = data.timezone ?? tz
  const shownCols = /** @type {string[]} */ (data.columns ?? []).filter((x) => !CANCEL_MONEY.includes(x))
  const s = data.summary ?? {}
  const missing = Number(s.terms_missing_count ?? data.bookings.filter((/** @type {any} */ b) => b.refund_due_cents === null).length)
  /** @type {Map<string, number>} */
  const reasons = new Map()
  for (const b of data.bookings) reasons.set(b.cancellation_reason ?? 'unspecified', (reasons.get(b.cancellation_reason ?? 'unspecified') ?? 0) + 1)
  const reasonName = (/** @type {string} */ r) => CANCEL_REASONS[/** @type {keyof typeof CANCEL_REASONS} */ (r)] ?? (r === 'unspecified' ? 'Not given' : statusWord(r))
  /** @param {any} b @param {string} col */
  const value = (b, col) => {
    const v = b[col]
    if (v === undefined || v === null || v === '') return '—'
    if (col.endsWith('_cents')) return $(v, b.currency, true)
    if (col.endsWith('_at')) return dateOf(v, zone)
    if (col === 'cancellation_reason') return reasonName(v)
    if (col === 'currency') return String(v).toUpperCase()
    return String(v)
  }
  const cell = (/** @type {any} */ b, /** @type {string} */ k) => {
    const v = moneyOf(b, k)
    if (v === null && (k === 'cancellation_fee_cents' || k === 'refund_due_cents' || k === 'refund_owed_cents')) return <span className="text-muted">No terms</span>
    return v === undefined || v === null ? '—' : $(v, b.currency ?? data.currency, true)
  }
  const total = (/** @type {string} */ k) => (k === 'refund_owed_cents' ? (s.refund_owed_cents ?? s.refund_outstanding_cents) : k === 'retained_cents' ? (s.retained_cents ?? (s.paid_cents ?? 0) - (s.refunded_cents ?? 0)) : s[k])
  const exportIt = () =>
    exporter(api.cancelled, query, fileName('cancelled-bookings', data.from ?? data.start_date, data.to ?? data.end_date), () => [
      ['Booking', 'Customer', 'Email', 'Yacht', 'Tour', ...shownCols.map((x) => labels[x] ?? x), ...MONEY_HEADS.map(([, h]) => h)],
      ...data.bookings.map((/** @type {any} */ b) => [b.reference, b.customer_name, b.customer_email ?? '', b.yacht, b.tour_type, ...shownCols.map((x) => (x.endsWith('_cents') ? csv$(b[x]) : (b[x] ?? ''))), ...MONEY_HEADS.map(([k]) => (moneyOf(b, k) === null ? 'No terms' : csv$(moneyOf(b, k))))]),
    ])
  return (
    <Section title="Cancellations & refunds" sub="Counted on the day each booking was cancelled, newest first — what was paid, what the terms keep and owe back, and what is still owed" onExport={exportIt} bodyClassName="p-0">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-6 px-[25px] py-[22px] max-[1000px]:grid-cols-1 max-[600px]:px-4">
        <div>
          <p className="mb-3 text-[13px] font-medium text-ink-soft">Why bookings were cancelled</p>
          <BarList
            label="Cancellations by reason"
            valueHead="Bookings"
            color={SERIES.orange}
            empty="Nothing was cancelled in these dates."
            rows={[...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => ({ key: r, text: reasonName(r), label: reasonName(r), value: n, display: num(n) }))}
          />
        </div>
        <div className="grid content-start gap-4">
          <dl aria-label="Cancellation money" className="grid grid-cols-4 gap-3 max-[600px]:grid-cols-2">
            {[
              ['Paid', total('paid_cents')],
              ['Refunded', total('refunded_cents')],
              ['Still owed', total('refund_owed_cents')],
              ['Kept', total('retained_cents')],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-2xl bg-[#f4f7fc] px-3.5 py-3">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums">{v === undefined || v === null ? '—' : $(Number(v), data.currency)}</dd>
              </div>
            ))}
          </dl>
          {columns.length > 0 && <ColumnPicker label="Columns" columns={columns} selected={selected} onChange={onColumns} />}
        </div>
      </div>
      {missing > 0 && (
        <div className="px-[25px] pb-4 max-[600px]:px-4">
          <Notice tone="warning">
            {missing === 1 ? 'One cancellation has' : `${num(missing)} cancellations have`} no terms on record, so {missing === 1 ? 'its' : 'their'} cancellation fee and refund due are blank — missing, not zero. Check those by hand.
          </Notice>
        </div>
      )}
      {data.bookings.length > 0 && (
        <Table label="Cancelled bookings">
          <thead>
            <tr>
              <Th>Booking</Th>
              <Th>Yacht and tour</Th>
              {shownCols.map((x) => (
                <Th key={x} align={x.endsWith('_cents') || x === 'party_size' ? 'right' : 'left'}>
                  {labels[x] ?? x}
                </Th>
              ))}
              {MONEY_HEADS.map(([k, h]) => (
                <Th key={k} align="right">
                  {h}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.bookings.map((/** @type {any} */ b) => (
              <tr key={b.booking_id}>
                <Td>
                  <Link to={`/bookings/${encodeURIComponent(b.reference)}`} className="font-medium whitespace-nowrap text-accent hover:underline">
                    {b.reference}
                  </Link>
                  <CellSub>{b.customer_name}</CellSub>
                </Td>
                <Td>
                  {b.yacht}
                  <CellSub>{b.tour_type}</CellSub>
                </Td>
                {shownCols.map((x) => (
                  <Td key={x} align={x.endsWith('_cents') || x === 'party_size' ? 'right' : 'left'} className={x === 'cancellation_note' ? 'max-w-xs text-[13px] text-ink-soft' : 'whitespace-nowrap tabular-nums'}>
                    {value(b, x)}
                  </Td>
                ))}
                {MONEY_HEADS.map(([k]) => (
                  <Td key={k} align="right" className={k === 'refund_owed_cents' ? 'font-semibold whitespace-nowrap tabular-nums' : 'whitespace-nowrap tabular-nums'}>
                    {cell(b, k)}
                  </Td>
                ))}
              </tr>
            ))}
            <tr className="bg-[#f4f7fc]">
              <Td colSpan={2 + shownCols.length} className="font-semibold">
                Totals · {num(s.count ?? data.count ?? data.bookings.length)} cancelled
              </Td>
              {MONEY_HEADS.map(([k]) => (
                <Td key={k} align="right" className="font-semibold whitespace-nowrap tabular-nums">
                  {total(k) === undefined || total(k) === null ? '—' : $(Number(total(k)), data.currency, true)}
                </Td>
              ))}
            </tr>
          </tbody>
        </Table>
      )}
      {pager}
      <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
        The cancellation fee and refund due come from the terms the booking was taken under, as they stood when it was cancelled. Weather and operator cancellations aren’t charged. Refund still owed is the refund due less what was refunded; kept is paid less refunded. Totals leave out bookings with no terms.
      </p>
    </Section>
  )
}

/**
 * The two reports the service has no endpoint for, worked out from the
 * console's own records: they need the yachts, bookings, maintenance and
 * quotes loaded.
 *
 * @param {{ from: string, to: string, assumed: boolean }} props
 */
function Occupancy({ from, to, assumed }) {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['yachts', 'bookings', 'maintenance', 'quotes'])
  if (waiting) return <ModuleLoad {...waiting} />
  const rows = occupancyReport(state, { from, to })
  const conv = conversionReport(state, { from, to })
  const words = { accepted: 'Quote accepted', expired: 'Quote expired', superseded: 'Superseded', open: 'Quote sent' }
  return (
    <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-5 max-[1100px]:grid-cols-1">
      <Section
        title="Occupancy & downtime"
        sub={`${rangeText(from, to)}${assumed ? ' (all dates has no end, so the last 30 days)' : ''} · hours sailed against a ${OPERATING_HOURS}-hour sellable day, less days down`}
        onExport={() =>
          downloadCsv(fileName('occupancy', from, to), [
            ['Yacht', 'Trips', 'Hours sailed', 'Hours sellable', 'Utilisation %', 'Seat load %', 'Days down', 'Why down'],
            ...rows.map((r) => [r.yacht.name, r.trips, r.hours, r.available, r.utilisation, r.load, r.downDays, r.down.map((x) => `${x.why} (${x.days} d)`).join('; ')]),
          ])
        }
        bodyClassName="p-0"
      >
        {rows.length ? (
          <Table label="Occupancy by vessel">
            <thead>
              <tr>
                <Th>Yacht</Th>
                <Th align="right">Trips</Th>
                <Th>Utilisation</Th>
                <Th align="right">Seat load</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.yacht.id}>
                  <Td>
                    <Link to={`/fleet/${r.yacht.id}`} className="font-medium hover:text-accent hover:underline">
                      {r.yacht.name}
                    </Link>
                    <CellSub>{r.downDays ? `${r.downDays} day${r.downDays === 1 ? '' : 's'} down · ${r.down.map((x) => x.why).join(', ')}` : 'No downtime'}</CellSub>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {r.trips}
                  </Td>
                  <Td className="min-w-[180px]">
                    <span className="flex items-center gap-2 tabular-nums">
                      <Meter value={r.hours} max={r.available} label={`${r.yacht.name} utilisation`} className="flex-1" />
                      <span className="w-10 shrink-0 text-right text-[13px]">{r.utilisation}%</span>
                    </span>
                    <CellSub>
                      {r.hours} of {r.available} hours
                    </CellSub>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {r.trips ? `${r.load}%` : '—'}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-[25px] py-8 text-center text-[13px] text-muted">No published yachts yet.</p>
        )}
      </Section>

      <Section
        title="Quote conversion"
        sub="Quotes sent in these dates · accepted ÷ (accepted + expired)"
        onExport={() =>
          downloadCsv(fileName('quotes', from, to), [
            ['Quote', 'Sent or made', 'Expires', 'Outcome', 'Value'],
            ...conv.quotes.map(({ booking: b, state: s }) => [b.id, (b.quote?.sentAt ?? b.bookedAt).slice(0, 10), b.quote?.expiresOn ?? '', s, csv$(b.price.total.amount_cents)]),
          ])
        }
      >
        <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
          {[
            ['Conversion', conv.rate === null ? '—' : `${conv.rate}%`],
            ['Quotes', num(conv.sent)],
            ['Became bookings', num(conv.accepted)],
            ['Expired', num(conv.expired)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-1 font-display text-[26px] leading-none">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-muted">
          {$(conv.won)} won of {$(conv.value)} quoted · {num(conv.open)} still open{conv.superseded ? ` · ${num(conv.superseded)} revised` : ''}. A revised quote is counted apart, so a re-quote doesn’t count against the rate.
        </p>
        {conv.quotes.length > 0 && (
          <ul className="mt-4 divide-y divide-line text-[13px]">
            {conv.quotes.slice(0, 6).map(({ booking: b, state: s }) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link to={`/bookings/${encodeURIComponent(b.id)}`} className="font-medium text-accent hover:underline">
                  {b.id}
                </Link>
                <StatusBadge status={s === 'open' ? QUOTE_STATE[/** @type {keyof typeof QUOTE_STATE} */ (b.quote?.state ?? 'sent')] ?? words.open : words[s]} />
                <span className="tabular-nums">{$(b.price.total.amount_cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}
