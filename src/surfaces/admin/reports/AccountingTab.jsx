import { useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../../../api/reports'
import { lookup } from '../../../domain/bookings'
import { CANCEL_REASONS, PAYMENT_STAGES, windowFor, windowQuery } from '../../../domain/reports'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { downloadCsv } from '../../../lib/csv'
import { Meter, SegmentedBar } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { Button } from '../../../ui/Button'
import { Field, Select } from '../../../ui/Field'
import { Modal } from '../../../ui/Modal'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { $, count, csv$, dateOf, dateTimeOf, fileName, num, rangeText, statusWord, zoneText } from './format'
import { ColumnPicker, Pager, Pills, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { VIEWS, pagingOf, reportQuery, viewOf } from './views'
import { PayoutsView } from './PayoutsView'

/** One booking's payment picture, read by id or reference. @param {string} id @param {{ signal?: AbortSignal }} o */
const readDetail = (id, o) => api.reconciliationDetail(id, o)

/**
 * Accounting: does what was booked match what was received?
 * `GET /payment-reconciliation` puts booked beside paid for every booking
 * taken in the window — every status — and opens one booking's whole payment
 * picture (`/payment-reconciliation/{id}`); `GET /underpaid-bookings` is the
 * collections chase list, by how far each booking has got with paying. Both
 * read "paid" from the one ledger rule the overview's outstanding figure
 * uses. Payouts (`report=payouts`, PayoutsView.jsx) set the money that
 * arrived from a payment provider beside the ledger.
 *
 * @param {import('./PerformanceTab').TabProps} props
 */
export function AccountingTab(props) {
  const view = viewOf('accounting', props.params.get('report'))
  const pills = (
    <div className="mb-5">
      <Pills label="Accounting reports" items={VIEWS.accounting} value={view.key} onChange={(k) => props.update({ report: k })} />
    </div>
  )
  if (view.key === 'payouts') return <PayoutsView {...props} pills={pills} />
  return <Reconciliation {...props} pills={pills} />
}

/** @param {import('./PerformanceTab').TabProps & { pills: import('react').ReactNode }} props */
function Reconciliation({ filters, today, reset, update, params, pills }) {
  const state = useWorkspace()
  const tz = state.workspace.timezone
  // Reconciliation wasn't rebuilt: its own presets, `start_date`/`end_date`, UTC days.
  const recon = useReport(api.reconciliation, windowQuery(windowFor('accounting', filters, today), 'start_date'))
  const asked = (params.get('ucols') ?? '').split(',').filter(Boolean)
  const stage = params.get('stage') && params.get('stage') in PAYMENT_STAGES ? /** @type {string} */ (params.get('stage')) : ''
  const upaging = pagingOf(params, 'u')
  const owingBase = { ...reportQuery('underpaid-bookings', filters, today, 'currency'), ...(asked.length ? { columns: asked } : {}), ...(stage ? { payment_stage: stage } : {}) }
  const owing = useReport(api.underpaid, { ...owingBase, ...upaging.query })
  const owingColumns = useReport(api.underpaidColumns, {})
  usePrimaryReport('underpaid-bookings', owingBase)
  const [open, setOpen] = useState(/** @type {string | null} */ (null))

  const r = /** @type {any} */ (recon.data)
  const u = /** @type {any} */ (owing.data)
  const fully = r ? r.bookings.filter((/** @type {any} */ b) => b.booked_cents > 0 && b.paid_cents >= b.booked_cents).length : 0
  const share = r && r.summary.total_booked_cents > 0 ? Math.round((r.summary.total_paid_cents / r.summary.total_booked_cents) * 100) : null

  const exportRecon = r
    ? () =>
        downloadCsv(fileName('payment-reconciliation', r.start_date, r.end_date), [
          ['Booking', 'Customer', 'Email', 'Yacht', 'Trip', 'Booked on', 'Status', 'Currency', 'Booked', 'Paid', 'Difference'],
          ...r.bookings.map((/** @type {any} */ b) => [b.reference, b.customer_name, b.customer_email ?? '', b.yacht, b.starts_at?.slice(0, 10) ?? '', b.created_at?.slice(0, 10) ?? '', b.status, b.currency, csv$(b.booked_cents), csv$(b.paid_cents), csv$(b.booked_cents - b.paid_cents)]),
        ])
    : null
  usePrimaryExport(exportRecon)

  return (
    <>
      {pills}
      <ScopeLine onReset={reset}>
        {r ? rangeText(r.start_date, r.end_date) : '…'} · counted by booking date · <strong className="font-semibold">{r ? `${num(r.summary.count)} bookings` : '…'}</strong>
      </ScopeLine>

      <Tiles
        items={[
          { label: 'Booked', value: r ? $(r.summary.total_booked_cents) : '—', hint: r ? `${num(r.summary.count)} bookings, every status` : 'Loading…' },
          { label: 'Paid', value: r ? $(r.summary.total_paid_cents) : '—', hint: share === null ? 'Payments less refunds, from the ledger' : `${share}% of booked · payments less refunds` },
          { label: 'Outstanding', value: u ? $(u.summary.total_outstanding_cents, u.currency) : '—', hint: u ? `${count(u.summary.count, 'booking')} still owe${u.summary.count === 1 ? 's' : ''}` : 'Loading…' },
          { label: 'Paid in full', value: r ? num(fully) : '—', hint: r ? `of ${num(r.bookings.filter((/** @type {any} */ b) => b.booked_cents > 0).length)} priced bookings` : 'Loading…' },
        ]}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <ReportState report={recon} label="Payment reconciliation">
          {(data) => (
            <Section title="Payment reconciliation" sub="Booked beside paid for every booking taken in these dates — cancelled and on hold included. Not a ledger by transaction date." onExport={exportRecon ?? undefined} bodyClassName="p-0">
              {data.bookings.length ? (
                <Table label="Payment reconciliation">
                  <thead>
                    <tr>
                      <Th>Booking</Th>
                      <Th>Trip</Th>
                      <Th>Yacht</Th>
                      <Th>Status</Th>
                      <Th align="right">Booked</Th>
                      <Th align="right">Paid</Th>
                      <Th>
                        <span className="sr-only">Open</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bookings.map((/** @type {any} */ b) => (
                      <tr key={b.booking_id}>
                        <Td>
                          <span className="font-medium whitespace-nowrap">{b.reference}</span>
                          <CellSub>{b.customer_name}</CellSub>
                        </Td>
                        <Td className="whitespace-nowrap">
                          {dateOf(b.starts_at, tz)}
                          <CellSub>booked {dateOf(b.created_at, tz)}</CellSub>
                        </Td>
                        <Td>{b.yacht}</Td>
                        <Td>
                          <StatusBadge status={statusWord(b.status)} />
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {$(b.booked_cents, b.currency, true)}
                        </Td>
                        <Td align="right" className="min-w-[140px] tabular-nums">
                          {$(b.paid_cents, b.currency, true)}
                          {b.booked_cents > 0 && <Meter value={b.paid_cents} max={b.booked_cents} label={`${b.reference} paid against booked`} className="mt-1.5 ml-auto w-24" />}
                        </Td>
                        <Td align="right">
                          <Button size="small" onClick={() => setOpen(b.booking_id)}>
                            View booking
                          </Button>
                        </Td>
                      </tr>
                    ))}
                    <tr className="bg-[#f4f7fc]">
                      <Td colSpan={4} className="font-semibold">
                        Totals · {num(data.summary.count)} bookings
                      </Td>
                      <Td align="right" className="font-semibold tabular-nums">
                        {$(data.summary.total_booked_cents, null, true)}
                      </Td>
                      <Td align="right" className="font-semibold tabular-nums">
                        {$(data.summary.total_paid_cents, null, true)}
                      </Td>
                      <Td />
                    </tr>
                  </tbody>
                </Table>
              ) : (
                <p className="px-[25px] py-10 text-center text-[13px] text-muted">No bookings were taken in these dates.</p>
              )}
            </Section>
          )}
        </ReportState>

        <ReportState report={owing} label="Underpaid bookings">
          {(data) => (
            <Underpaid
              data={data}
              query={owingBase}
              tz={tz}
              stage={stage}
              onStage={(next) => update({ stage: next })}
              columns={/** @type {any} */ (owingColumns.data)?.columns ?? []}
              selected={asked.length ? asked : (/** @type {any} */ (owingColumns.data)?.columns ?? []).map((/** @type {{ value: string }} */ x) => x.value)}
              onColumns={(next) => update({ ucols: next.length === (/** @type {any} */ (owingColumns.data)?.columns?.length ?? 0) ? '' : next.join(',') })}
              onOpen={setOpen}
              pager={<Pager label="Underpaid bookings" pagination={data.pagination} shown={data.bookings.length} paging={upaging} onChange={update} />}
            />
          )}
        </ReportState>
      </div>

      {open && <BookingDialog id={open} tz={tz} onClose={() => setOpen(null)} />}
    </>
  )
}

/** Each stage's colour in the bar. */
const STAGE_COLORS = { pending_deposit: SERIES.orange, partial_payment: SERIES.blue, unpaid: SERIES.muted }

/**
 * @param {{
 *   data: any, query: Record<string, unknown>, tz: string, stage: string, onStage: (next: string) => void,
 *   columns: { value: string, label: string }[], selected: string[], onColumns: (next: string[]) => void,
 *   onOpen: (id: string) => void, pager: import('react').ReactNode,
 * }} props
 */
function Underpaid({ data, query, tz, stage, onStage, columns, selected, onColumns, onOpen, pager }) {
  const exporter = useExport()
  const s = data.summary
  const zone = data.timezone ?? tz
  const labels = Object.fromEntries(columns.map((x) => [x.value, x.label]))
  const stages = s.by_stage ?? {}
  const done = s.completed ?? (s.completed_count !== undefined ? { count: s.completed_count, outstanding_cents: s.completed_outstanding_cents } : null)
  /** @param {any} b @param {string} col */
  const value = (b, col) => {
    const v = b[col]
    if (v === undefined || v === null || v === '') return '—'
    if (col.endsWith('_cents')) return $(v, b.currency, true)
    if (col.endsWith('_at')) return dateOf(v, zone)
    if (col === 'status') return statusWord(v)
    if (col === 'currency') return String(v).toUpperCase()
    return num(v)
  }
  const exportIt = () =>
    exporter(api.underpaid, query, fileName('underpaid-bookings', data.from ?? data.start_date, data.to ?? data.end_date), () => [
      ['Booking', 'Customer', 'Email', 'Yacht', 'Tour', 'Payment stage', 'Booking total', 'Paid', 'Outstanding', 'Deposit outstanding', ...data.columns.map((/** @type {string} */ c) => labels[c] ?? c)],
      ...data.bookings.map((/** @type {any} */ b) => [b.reference, b.customer_name, b.customer_email ?? '', b.yacht, b.tour_type, PAYMENT_STAGES[/** @type {keyof typeof PAYMENT_STAGES} */ (b.payment_stage)] ?? b.payment_stage ?? '', csv$(b.booking_total_cents), csv$(b.paid_cents), csv$(b.outstanding_cents), csv$(b.deposit_outstanding_cents), ...data.columns.map((/** @type {string} */ c) => (c.endsWith('_cents') ? csv$(b[c]) : (b[c] ?? '')))]),
    ])
  return (
    <Section title="Underpaid bookings" sub="Bookings whose total is more than the ledger shows paid — live ones, and trips completed with a balance — taken in these dates, soonest trip first" onExport={exportIt} bodyClassName="p-0">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-6 px-[25px] py-[22px] max-[1000px]:grid-cols-1 max-[600px]:px-4">
        <div className="grid content-start gap-5">
          <SegmentedBar
            label={`What ${num(s.count)} underpaid bookings owe`}
            parts={[
              { key: 'paid', label: 'Paid', value: s.total_paid_cents, display: $(s.total_paid_cents, data.currency), color: SERIES.blue },
              { key: 'owed', label: 'Outstanding', value: s.total_outstanding_cents, display: $(s.total_outstanding_cents, data.currency), color: SERIES.orange },
            ]}
          />
          {Object.keys(stages).length > 0 && (
            <SegmentedBar
              label="Outstanding by payment stage"
              parts={Object.entries(PAYMENT_STAGES).map(([k, v]) => ({ key: k, label: `${v} (${num(stages[k]?.count)})`, value: Number(stages[k]?.outstanding_cents ?? 0), display: $(stages[k]?.outstanding_cents, data.currency), color: STAGE_COLORS[/** @type {keyof typeof STAGE_COLORS} */ (k)] }))}
            />
          )}
          <p className="text-xs leading-relaxed text-muted">
            {s.total_deposit_outstanding_cents !== undefined && <>Deposits still to come in: {$(s.total_deposit_outstanding_cents, data.currency, true)}. </>}
            {done && Number(done.count) > 0 ? `${count(done.count, 'trip')} already sailed with ${$(done.outstanding_cents, data.currency, true)} still owed.` : 'No completed trip has a balance.'}
          </p>
        </div>
        <div className="grid content-start gap-4">
          <Field label="Payment stage" className="max-w-xs">
            <Select value={stage} onChange={(e) => onStage(e.target.value)}>
              <option value="">Every stage</option>
              {Object.entries(PAYMENT_STAGES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          {columns.length > 0 && <ColumnPicker label="Detail columns" columns={columns} selected={selected} onChange={onColumns} />}
        </div>
      </div>
      {data.bookings.length ? (
        <Table label="Underpaid bookings">
          <thead>
            <tr>
              <Th>Booking</Th>
              <Th>Yacht and tour</Th>
              <Th>Stage</Th>
              <Th align="right">Booking total</Th>
              <Th align="right">Paid</Th>
              <Th align="right">Outstanding</Th>
              <Th align="right">Deposit outstanding</Th>
              {data.columns.map((/** @type {string} */ c) => (
                <Th key={c} align={c.endsWith('_cents') || c === 'party_size' ? 'right' : 'left'}>
                  {labels[c] ?? c}
                </Th>
              ))}
              <Th>
                <span className="sr-only">Open</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {data.bookings.map((/** @type {any} */ b) => (
              <tr key={b.booking_id}>
                <Td>
                  <span className="font-medium whitespace-nowrap">{b.reference}</span>
                  <CellSub>{b.customer_name}</CellSub>
                </Td>
                <Td>
                  {b.yacht}
                  <CellSub>{b.tour_type}</CellSub>
                </Td>
                <Td className="whitespace-nowrap">
                  {b.payment_stage ? <StatusBadge status={PAYMENT_STAGES[/** @type {keyof typeof PAYMENT_STAGES} */ (b.payment_stage)] ?? statusWord(b.payment_stage)} /> : '—'}
                  {(b.booking_status ?? b.status) === 'completed' && <CellSub>Trip completed</CellSub>}
                </Td>
                <Td align="right" className="tabular-nums">
                  {$(b.booking_total_cents, b.currency, true)}
                </Td>
                <Td align="right" className="tabular-nums">
                  {$(b.paid_cents, b.currency, true)}
                </Td>
                <Td align="right" className="font-semibold tabular-nums">
                  {$(b.outstanding_cents, b.currency, true)}
                </Td>
                <Td align="right" className="tabular-nums">
                  {b.deposit_outstanding_cents === undefined || b.deposit_outstanding_cents === null ? '—' : $(b.deposit_outstanding_cents, b.currency, true)}
                </Td>
                {data.columns.map((/** @type {string} */ c) => (
                  <Td key={c} align={c.endsWith('_cents') || c === 'party_size' ? 'right' : 'left'} className="whitespace-nowrap tabular-nums">
                    {value(b, c)}
                  </Td>
                ))}
                <Td align="right">
                  <Button size="small" onClick={() => onOpen(b.booking_id)}>
                    View booking
                  </Button>
                </Td>
              </tr>
            ))}
            <tr className="bg-[#f4f7fc]">
              <Td colSpan={3} className="font-semibold">
                Totals · {num(s.count)} bookings
              </Td>
              <Td align="right" className="font-semibold tabular-nums">
                {$(s.total_booking_cents, data.currency, true)}
              </Td>
              <Td align="right" className="font-semibold tabular-nums">
                {$(s.total_paid_cents, data.currency, true)}
              </Td>
              <Td align="right" className="font-semibold tabular-nums">
                {$(s.total_outstanding_cents, data.currency, true)}
              </Td>
              <Td align="right" className="font-semibold tabular-nums">
                {s.total_deposit_outstanding_cents === undefined ? '' : $(s.total_deposit_outstanding_cents, data.currency, true)}
              </Td>
              <Td colSpan={data.columns.length + 1} />
            </tr>
          </tbody>
        </Table>
      ) : (
        <p className="px-[25px] pb-8 text-center text-[13px] text-muted">Nothing is owed on bookings taken in these dates{stage ? ' at this stage' : ''}.</p>
      )}
      {pager}
      <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
        Deposit not paid: a deposit was asked for and the ledger doesn’t cover it yet. Part paid: the deposit is in, the balance isn’t. Nothing paid: no deposit was asked for first and nothing has come in. Cancelled bookings owe nothing, so they’re never here.{data.timezone ? ` Dates are in ${zoneText(data.timezone)}.` : ''}
      </p>
    </Section>
  )
}

/** @param {{ id: string, tz: string, onClose: () => void }} props */
function BookingDialog({ id, tz, onClose }) {
  const report = useReport(readDetail, id)
  const b = /** @type {any} */ (report.data)?.booking
  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={b ? `Booking ${b.reference}` : 'Booking'}
      description={b ? `${b.customer_name ?? ''}${b.customer_email ? ` · ${b.customer_email}` : ''}` : undefined}
      footer={
        <>
          {b && (
            <Link to={`/bookings/${encodeURIComponent(b.reference)}`} className="inline-flex items-center justify-center rounded-btn border border-[#d8e1ee] bg-white/75 px-[18px] py-[11px] text-[13px] font-medium text-ink hover:bg-accent-wash">
              Open the booking
            </Link>
          )}
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <ReportState report={report} label="The booking’s payments">
        {(data) => <BookingDetail data={data} tz={tz} />}
      </ReportState>
    </Modal>
  )
}

/**
 * What the dialog shows once the booking's payment picture is in — its own
 * component, so nothing reads the booking before it has arrived.
 *
 * @param {{ data: any, tz: string }} props
 */
function BookingDetail({ data: d, tz }) {
  const state = useWorkspace()
  const l = lookup(state)
  const b = d.booking
  const m = d.money
  const zone = b.timezone || tz
  return (
    <div className="grid gap-6 text-[13px]">
      <p className="text-ink-soft">
        {b.yacht ?? l.yachts.get(b.yacht_id)?.name ?? 'Yacht'} · {b.tour_type ?? l.experiences.get(b.tour_type_id)?.name ?? 'Tour'} · {dateTimeOf(b.starts_at_local ?? b.starts_at, zone)} · {num(b.party_size)} guests · <StatusBadge status={statusWord(b.status)} />
      </p>
      {b.cancelled_at && (
        <p className="rounded-xl bg-status-critical-bg px-4 py-3 text-status-critical-fg">
          Cancelled {dateOf(b.cancelled_at, zone)} — {CANCEL_REASONS[/** @type {keyof typeof CANCEL_REASONS} */ (b.cancellation_reason)] ?? statusWord(b.cancellation_reason)}
          {b.cancellation_note ? `: ${b.cancellation_note}` : ''}
        </p>
      )}
      <dl className="grid grid-cols-4 gap-4 max-[600px]:grid-cols-2">
        {[
          ['Total', $(m.total_cents, m.currency, true)],
          ['Deposit due', $(m.deposit_due_cents, m.currency, true)],
          ['Paid', $(m.paid_cents, m.currency, true)],
          ['Balance', $(m.balance_cents, m.currency, true)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-[#f4f7fc] px-4 py-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-1 text-[17px] font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-3 flex flex-wrap items-center gap-2 text-ink-soft">
        <StatusBadge status={statusWord(m.payment_state)} />
        {m.deposit_satisfied ? 'Deposit covered.' : 'Deposit not yet covered.'}
      </p>

      {b.payment_check && (
        <div className="rounded-2xl border border-line px-4 py-3">
          <p className="font-medium">
            Staff payment check: {statusWord(b.payment_check.payment_status)}
            <span className="font-normal text-muted">
              {' '}
              · {b.payment_check.reviewed_by ?? 'staff'} · {dateTimeOf(b.payment_check.reviewed_at, zone)}
            </span>
          </p>
          {b.payment_check.notes && <p className="mt-1 text-ink-soft">{b.payment_check.notes}</p>}
          <p className="mt-1.5 text-xs text-muted">A person’s review, kept apart from the ledger — when it says “received” and the ledger shows nothing, that gap is what this report is for.</p>
        </div>
      )}

      <Lines title="Price lines" empty="No price lines on this booking." head={['Line', 'Amount']} rows={(b.price_lines ?? []).map((/** @type {any} */ x) => [x.label ?? statusWord(x.kind), $(x.amount_cents, m.currency, true)])} />
      <Lines title="Payments" empty="No payment recorded." head={['Received', 'Method', 'Amount', 'Fee']} rows={(d.payments ?? []).map((/** @type {any} */ p) => [dateTimeOf(p.received_at, zone), statusWord(p.method ?? '—'), $(p.amount_cents, m.currency, true), $(-(p.processing_fee_cents ?? 0), m.currency, true)])} />
      <Lines title="Refunds" empty="No refund recorded." head={['Refunded', 'Reason', 'Amount']} rows={(d.refunds ?? []).map((/** @type {any} */ x) => [dateTimeOf(x.refunded_at, zone), statusWord(x.reason ?? '—'), $(-(x.amount_cents ?? 0), m.currency, true)])} />
      <Lines
        title="Crew and resources"
        empty="Nobody assigned."
        head={['Who', 'Role', 'Status']}
        rows={(d.assignments ?? []).map((/** @type {any} */ a) => [a.assignee_name ?? l.crew.get(a.assignee_id)?.name ?? (a.assignee_type === 'crew' ? 'Crew member' : 'Resource'), statusWord(a.role), statusWord(a.status)])}
      />
    </div>
  )
}

/** @param {{ title: string, head: string[], rows: string[][], empty: string }} props */
function Lines({ title, head, rows, empty }) {
  return (
    <section>
      <h3 className="mb-2 font-display text-[15px] font-[550]">{title}</h3>
      {rows.length ? (
        <table className="w-full text-left">
          <thead className="text-[11px] tracking-[0.6px] text-head uppercase">
            <tr>
              {head.map((h, i) => (
                <th key={h} scope="col" className={i === head.length - 1 || h === 'Amount' ? 'py-1.5 text-right font-medium' : 'py-1.5 font-medium'}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((v, j) => (
                  <td key={j} className={j === r.length - 1 || head[j] === 'Amount' ? 'py-2 text-right tabular-nums' : 'py-2'}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-muted">{empty}</p>
      )}
    </section>
  )
}
