import { Link, useSearchParams } from 'react-router-dom'
import { Panel } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { Field, Input, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { PAYMENT_METHODS } from '../../../api/bookings'
import { ledgerEntries, ledgerTotals } from '../../../domain/payments'
import { formatMoney, money } from '../../../domain/money'
import { formatDateTime, localDate } from '../../../domain/time'
import { downloadCsv } from '../../../lib/csv'
import { liveParams } from '../../../lib/url'
import { cx } from '../../../lib/cx'
import { BookingLink } from '../../../components/BookingLink'

const KINDS = [
  { key: '', label: 'Everything' },
  { key: 'payment', label: 'Payments' },
  { key: 'attempt', label: 'Failed attempts' },
  { key: 'refund', label: 'Refunds & chargebacks' },
]

/** @param {string} m */
const methodLabel = (m) => (m === 'refund' ? 'Refund' : PAYMENT_METHODS[/** @type {keyof typeof PAYMENT_METHODS} */ (m)] ?? m)

/**
 * The payments ledger (Screen 23): every movement of customer money, newest
 * first, with its gateway or receipt reference — captures, failed and pending
 * attempts, refunds, chargebacks, and payments captured without a booking.
 * Filters live in the URL; the export is what's shown.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function LedgerView({ state }) {
  const [params, setParams] = useSearchParams()
  const tz = state.workspace.timezone
  const f = { kind: params.get('kind') ?? '', method: params.get('method') ?? '', q: params.get('q') ?? '', from: params.get('from') ?? '', to: params.get('to') ?? '' }
  /** @param {Record<string, string>} patch */
  const update = (patch) => {
    const next = liveParams()
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  const q = f.q.trim().toLowerCase()
  const rows = ledgerEntries(state).filter((r) => {
    if (f.kind === 'refund' ? r.kind !== 'refund' && r.kind !== 'chargeback' : f.kind && r.kind !== f.kind) return false
    if (f.method && r.method !== f.method) return false
    const day = localDate(r.at, tz)
    if (f.from && day < f.from) return false
    if (f.to && day > f.to) return false
    return !q || `${r.bookingId ?? ''} ${r.who} ${r.reference}`.toLowerCase().includes(q)
  })
  const totals = ledgerTotals(rows)
  const methods = [...new Set(ledgerEntries(state).map((r) => r.method))]

  const exportRows = () =>
    downloadCsv(`aquasync-ledger-${state.workspace.today}.csv`, [
      ['When', 'Booking', 'Customer', 'Movement', 'Detail', 'Method', 'Reference', 'Status', 'Amount'],
      ...rows.map((r) => [formatDateTime(r.at, tz, 'medium'), r.bookingId ?? '', r.who, r.kind, r.detail, methodLabel(r.method), r.reference, r.status, (r.cents / 100).toFixed(2)]),
    ])

  return (
    <Panel>
      <div className="flex flex-col gap-4 px-6 pt-6 pb-5 max-[600px]:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs label="Movement" value={f.kind} onChange={(k) => update({ kind: k })} items={KINDS.map((k) => ({ key: k.key, label: k.label }))} />
          <Button onClick={exportRows} disabled={!rows.length}>
            <Icon name="download" size={16} />
            Export CSV
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Search" className="min-w-[240px] flex-[2] max-[600px]:min-w-full">
            <Input type="search" value={f.q} onChange={(e) => update({ q: e.target.value })} placeholder="Booking, customer or reference" />
          </Field>
          <Field label="Method" className="min-w-[170px] flex-1">
            <Select value={f.method} onChange={(e) => update({ method: e.target.value })}>
              <option value="">Any method</option>
              {methods.map((m) => (
                <option key={m} value={m}>
                  {methodLabel(m)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="From" className="min-w-[150px] flex-1">
            <Input type="date" value={f.from} onChange={(e) => update({ from: e.target.value })} />
          </Field>
          <Field label="To" className="min-w-[150px] flex-1">
            <Input type="date" value={f.to} onChange={(e) => update({ to: e.target.value })} />
          </Field>
        </div>
        <dl className="grid grid-cols-4 gap-4 rounded-[16px] bg-row-hover px-4 py-3 text-sm max-[700px]:grid-cols-2">
          {[
            ['Captured', formatMoney(totals.captured, { cents: true })],
            ['Refunded', formatMoney(totals.refunded, { cents: true })],
            ['Net', formatMoney(totals.net, { cents: true })],
            ['Failed attempts', String(totals.failed)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {rows.length ? (
        <Table label="Ledger">
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Booking</Th>
              <Th>Movement</Th>
              <Th>Method · reference</Th>
              <Th>Status</Th>
              <Th align="right">Amount</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap">{formatDateTime(r.at, tz, 'medium')}</Td>
                <Td>
                  {r.bookingId ? (
                    <BookingLink bookingId={r.bookingId} tab="payments" className="font-medium text-accent hover:underline">
                      {r.bookingId}
                    </BookingLink>
                  ) : (
                    <Link to="/payments/orphaned" className="font-medium text-status-critical-fg hover:underline">
                      No booking
                    </Link>
                  )}
                  <CellSub>{r.who}</CellSub>
                </Td>
                <Td>
                  <span className="capitalize">{r.kind === 'attempt' ? 'Attempt' : r.kind}</span>
                  <CellSub>{r.detail}</CellSub>
                </Td>
                <Td>
                  {methodLabel(r.method)}
                  <span className="mt-1 block font-mono text-xs text-ink-soft">{r.reference}</span>
                </Td>
                <Td>
                  <StatusBadge status={r.status} />
                </Td>
                <Td align="right" className={cx('whitespace-nowrap tabular-nums', r.cents < 0 && 'text-status-critical-fg', r.kind === 'attempt' && 'text-muted line-through')}>
                  {r.kind === 'attempt' ? formatMoney(money(r.attemptedCents), { cents: true }) : `${r.cents < 0 ? '−' : ''}${formatMoney(money(Math.abs(r.cents)), { cents: true })}`}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="money" title="Nothing matches">
          Try another filter or a wider date range.
        </EmptyState>
      )}
    </Panel>
  )
}
