import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { Field, Input, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { BookingLink } from '../../../components/BookingLink'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { StatusBadge } from '../../../components/StatusBadge'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { waitingOn } from '../../../api/source'
import { LEDGER_METHODS, LEDGER_PAGE, methodLabel, readOutstanding, readPayments } from '../../../api/livePayments'
import { formatMoney } from '../../../domain/money'
import { addDays, formatCalendarDate, formatDateTime, localDate, relativeDay } from '../../../domain/time'
import { downloadCsv } from '../../../lib/csv'
import { liveParams } from '../../../lib/url'
import { cx } from '../../../lib/cx'
import { useReport } from '../reports/useReport'
import { LedgerTable } from './LedgerTable'

const VIEWS = [
  { path: '', label: 'Payments' },
  { path: 'owed', label: 'Balances owed' },
]

/**
 * Payments when the console is connected: the booking service's ledger of
 * what staff took, and the bookings that still owe. It has no card gateway, so
 * there are no failed charges, disputes or nightly reconciliation to show.
 * Payouts are in Reports.
 */
export function OnlinePaymentsPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  if (!VIEWS.some((v) => v.path === view)) return <Navigate to="/payments" replace />
  // The ledger names bookings by id; their references come from the bookings.
  const waiting = waitingOn(state, ['bookings'])

  return (
    <>
      <PageHeader eyebrow="Finance" title="Payments" sub="Money staff have taken for bookings, and what’s still owed. Record a payment or a refund from the booking itself." />
      <Tabs
        label="Payments sections"
        className="mb-6"
        items={VIEWS.map((v) => ({ key: v.path || 'payments', label: v.label, to: `/payments${v.path ? `/${v.path}` : ''}`, end: true }))}
      />
      {waiting ? <ModuleLoad {...waiting} /> : view === 'owed' ? <OwedView state={state} /> : <PaymentsView state={state} />}
    </>
  )
}

/** The filters in the URL, and a way to change them that starts again at the first page. */
function useFilters() {
  const [params, setParams] = useSearchParams()
  /** @param {Record<string, string>} patch */
  const update = (patch) => {
    const next = liveParams()
    if (!('page' in patch)) next.delete('page')
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  return { params, update, page }
}

/**
 * @typedef {{ state: import('../../../api/store').WorkspaceState }} ViewProps
 */

/** @param {ViewProps} props */
function PaymentsView({ state }) {
  const { params, update, page } = useFilters()
  const today = state.workspace.today
  const f = { method: params.get('method') ?? '', status: params.get('status') ?? '', from: params.get('from') ?? '', to: params.get('to') ?? '' }
  const { data, loading, stale, error, retry } = useReport(readPayments, { ...f, offset: (page - 1) * LEDGER_PAGE })
  const rows = /** @type {import('../../../api/livePayments').LedgerPayment[]} */ (/** @type {any} */ (data)?.rows ?? [])
  const more = Boolean(/** @type {any} */ (data)?.more)
  const live = rows.filter((p) => !p.voided)
  const whole = page === 1 && !more
  const filtered = Boolean(f.method || f.status || f.from || f.to)

  const exportRows = () => {
    const bookings = new Map(state.bookings.map((b) => [b.api?.id, b]))
    downloadCsv(`payments-${today}.csv`, [
      ['Received', 'Booking', 'Customer', 'Method', 'Reference', 'State', 'Currency', 'Amount', 'Refunded', 'Note'],
      ...rows.map((p) => {
        const b = bookings.get(p.bookingUuid)
        return [
          formatDateTime(p.at, b?.timezone ?? state.workspace.timezone, 'medium'),
          b?.id ?? p.bookingUuid,
          b?.contact?.name ?? '',
          methodLabel(p.method),
          p.reference,
          p.voided ? 'Voided' : 'Recorded',
          p.amount.currency.toUpperCase(),
          (p.amount.amount_cents / 100).toFixed(2),
          (p.refunded.amount_cents / 100).toFixed(2),
          p.note,
        ]
      }),
    ])
  }

  return (
    <Panel>
      <div className="flex flex-col gap-4 px-6 pt-6 pb-5 max-[600px]:px-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Method" className="min-w-[170px] flex-1">
            <Select value={f.method} onChange={(e) => update({ method: e.target.value })}>
              <option value="">Any method</option>
              {Object.entries(LEDGER_METHODS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="State" className="min-w-[150px] flex-1">
            <Select value={f.status} onChange={(e) => update({ status: e.target.value })}>
              <option value="">Any state</option>
              <option value="recorded">Recorded</option>
              <option value="voided">Voided</option>
            </Select>
          </Field>
          <Field label="From" className="min-w-[150px] flex-1">
            <Input type="date" value={f.from} max={f.to || undefined} onChange={(e) => update({ from: e.target.value })} />
          </Field>
          <Field label="To" className="min-w-[150px] flex-1">
            <Input type="date" value={f.to} min={f.from || undefined} onChange={(e) => update({ to: e.target.value })} />
          </Field>
          <Button onClick={() => update({ from: addDays(today, -30), to: today })}>Last 30 days</Button>
          <Button onClick={exportRows} disabled={!rows.length || loading}>
            <Icon name="download" size={16} />
            Export CSV
          </Button>
        </div>
        {live.length > 0 && <Totals rows={live} label={whole ? '' : 'On this page: '} />}
      </div>
      {error ? (
        <Failed error={error} retry={retry} />
      ) : !data ? (
        <Reading />
      ) : rows.length ? (
        <LedgerTable rows={rows} state={state} stale={stale} />
      ) : (
        <EmptyState icon="money" title={filtered || page > 1 ? 'No payments match' : 'No payments yet'}>
          {filtered || page > 1 ? 'Change the filters to see more.' : 'Record the first from a booking’s Price & payments tab.'}
        </EmptyState>
      )}
      <Pager page={page} more={more} onPage={(n) => update({ page: n > 1 ? String(n) : '' })} />
    </Panel>
  )
}

/**
 * What the rows add up to, by currency.
 *
 * @param {{ rows: import('../../../api/livePayments').LedgerPayment[], label: string }} props
 */
function Totals({ rows, label }) {
  const currencies = [...new Set(rows.map((p) => p.amount.currency))]
  return (
    <div className="grid gap-1 rounded-[16px] bg-row-hover px-4 py-3 text-sm">
      {currencies.map((currency) => {
        const mine = rows.filter((p) => p.amount.currency === currency)
        const received = mine.reduce((n, p) => n + p.amount.amount_cents, 0)
        const refunded = mine.reduce((n, p) => n + p.refunded.amount_cents, 0)
        const say = (/** @type {number} */ cents) => formatMoney({ amount_cents: cents, currency }, { cents: true })
        return (
          <p key={currency} className="tabular-nums">
            {label}
            <strong className="font-semibold">{say(received)}</strong> received · {say(refunded)} refunded · <strong className="font-semibold">{say(received - refunded)}</strong> kept
          </p>
        )
      })}
    </div>
  )
}

/** Bookings that still owe, as the booking service works it out. @param {ViewProps} props */
function OwedView({ state }) {
  const { params, update, page } = useFilters()
  const overdueOnly = params.get('show') === 'overdue'
  const { data, stale, error, retry } = useReport(readOutstanding, { overdueOnly, offset: (page - 1) * LEDGER_PAGE })
  const rows = /** @type {any[]} */ (/** @type {any} */ (data)?.rows ?? [])
  const more = Boolean(/** @type {any} */ (data)?.more)
  const today = state.workspace.today
  const bookings = new Map(state.bookings.map((b) => [b.api?.id, b]))

  return (
    <Panel>
      <PanelHead
        title="Balances owed"
        sub="Bookings that haven’t been paid in full. Nothing is cancelled for an unpaid balance."
        action={
          <Tabs
            label="Which balances"
            value={overdueOnly ? 'overdue' : ''}
            onChange={(k) => update({ show: k })}
            items={[
              { key: '', label: 'All' },
              { key: 'overdue', label: 'Overdue' },
            ]}
          />
        }
      />
      {error ? (
        <Failed error={error} retry={retry} />
      ) : !data ? (
        <Reading />
      ) : rows.length ? (
        <Table label="Balances owed" className={cx(stale && 'opacity-60')}>
          <thead>
            <tr>
              <Th>Booking</Th>
              <Th>Guest</Th>
              <Th>Departs</Th>
              <Th>State</Th>
              <Th align="right">Paid</Th>
              <Th align="right">Owed</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const b = bookings.get(r.uuid)
              const tz = b?.timezone ?? state.workspace.timezone
              const day = r.startsAt ? localDate(r.startsAt, tz) : ''
              return (
                <tr key={r.uuid}>
                  <Td>
                    {b ? (
                      <BookingLink bookingId={b.id} tab="payments" className="font-medium text-accent hover:underline">
                        {b.id}
                      </BookingLink>
                    ) : (
                      r.reference
                    )}
                  </Td>
                  <Td>
                    {r.customer}
                    {r.contact && <CellSub>{r.contact}</CellSub>}
                  </Td>
                  <Td>
                    {day && formatCalendarDate(day, 'medium')}
                    {day && <CellSub>{relativeDay(day, today)}</CellSub>}
                  </Td>
                  <Td>
                    <StatusBadge status={r.overdue ? 'Overdue' : r.depositPaid ? 'Deposit paid' : 'Due'} />
                  </Td>
                  <Td align="right" className="tabular-nums whitespace-nowrap">
                    {formatMoney(r.paid, { cents: true })}
                    <CellSub>of {formatMoney(r.total, { cents: true })}</CellSub>
                  </Td>
                  <Td align="right" className="font-medium tabular-nums whitespace-nowrap">
                    {formatMoney(r.balance, { cents: true })}
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="check" title={overdueOnly ? 'Nothing is overdue' : 'Nothing is owed'}>
          Every booking is paid up to where it should be.
        </EmptyState>
      )}
      <Pager page={page} more={more} onPage={(n) => update({ page: n > 1 ? String(n) : '' })} />
    </Panel>
  )
}

/** @param {{ error: string, retry: () => void }} props */
function Failed({ error, retry }) {
  return (
    <EmptyState icon="warning" title="The payments couldn’t be read" action={<Button onClick={retry}>Try again</Button>}>
      {error}
    </EmptyState>
  )
}

function Reading() {
  return (
    <p className="px-6 py-8 text-[13px] text-muted" aria-busy="true">
      Reading the payments…
    </p>
  )
}

/** @param {{ page: number, more: boolean, onPage: (page: number) => void }} props */
function Pager({ page, more, onPage }) {
  if (page === 1 && !more) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line-soft/70 px-6 py-4 text-[13px]">
      <Button size="small" disabled={page === 1} onClick={() => onPage(page - 1)}>
        Newer
      </Button>
      <span className="text-muted">Page {page}</span>
      <Button size="small" disabled={!more} onClick={() => onPage(page + 1)}>
        More
      </Button>
    </div>
  )
}
