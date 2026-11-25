import { Navigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Tabs } from '../../../ui/Tabs'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { disputeRows, ledgerEntries, openOrphans, overdueQueue, reconciliation } from '../../../domain/payments'
import { formatMoney, money } from '../../../domain/money'
import { addDays, formatCalendarDate, formatDateTime, localDate } from '../../../domain/time'
import { LedgerView } from './LedgerView'
import { CollectionsView } from './CollectionsView'
import { RefundsView } from './RefundsView'
import { DisputesView } from './DisputesView'
import { OrphansView } from './OrphansView'
import { ReconciliationView } from './ReconciliationView'

const VIEWS = [
  { path: '', label: 'Ledger', Component: LedgerView },
  { path: 'instalments', label: 'Instalments', Component: CollectionsView },
  { path: 'refunds', label: 'Refunds', Component: RefundsView },
  { path: 'disputes', label: 'Disputes', Component: DisputesView },
  { path: 'orphaned', label: 'Orphaned payments', Component: OrphansView },
  { path: 'reconciliation', label: 'Reconciliation', Component: ReconciliationView },
]

/**
 * Payments & reconciliation (PRD §11.3 Screen 23, finance): every payment,
 * instalment, refund and dispute, the payments captured without a booking —
 * the most critical alert in the product — and the nightly proof that it all
 * adds up. The header says where the money stands before any tab is opened.
 */
export function PaymentsPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/payments" replace />

  const today = state.workspace.today
  const tz = state.workspace.timezone
  const since = addDays(today, -30)
  const recent = ledgerEntries(state).filter((r) => localDate(r.at, tz) >= since)
  const captured = recent.filter((r) => r.kind === 'payment').reduce((n, r) => n + r.cents, 0)
  const refunded = -recent.filter((r) => r.kind === 'refund' || r.kind === 'chargeback').reduce((n, r) => n + r.cents, 0)
  const overdue = overdueQueue(state)
  const owed = overdue.reduce((n, x) => n + x.line.remaining.amount_cents, 0)
  const disputes = disputeRows(state).filter((d) => d.open)
  const orphans = openOrphans(state)
  const rec = reconciliation(state)
  const View = current.Component

  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Payments & reconciliation"
        sub="Every payment, instalment, refund and dispute — and the nightly check that captured minus refunded is what bookings have paid, and what reached the bank."
      />

      <StatStrip
        items={[
          { label: 'Captured · 30 days', value: formatMoney(money(captured)), hint: `${formatMoney(money(refunded))} refunded · ${formatMoney(money(captured - refunded))} net` },
          {
            label: 'Overdue balances',
            value: formatMoney(money(owed)),
            hint: overdue.length ? `${overdue.length} instalment${overdue.length === 1 ? '' : 's'} · never auto-cancelled` : 'Nothing overdue',
            tone: overdue.length ? 'alert' : 'default',
          },
          {
            label: 'Open disputes',
            value: disputes.length,
            hint: disputes[0] ? `Answer by ${formatCalendarDate(disputes[0].dispute.respondBy, 'medium')}` : 'None open',
            tone: disputes.some((d) => d.daysLeft <= 7) ? 'alert' : 'default',
          },
          {
            label: 'Reconciliation',
            value: orphans.length ? 'Orphaned payment' : rec.status,
            hint: rec.lastRun ? `Last run ${formatDateTime(rec.lastRun.ranAt, tz, 'medium')}` : 'Not run yet',
            tone: rec.status === 'Balanced' && !orphans.length ? 'default' : 'alert',
          },
        ]}
      />

      <Tabs
        label="Payments sections"
        className="mb-6"
        items={VIEWS.map((v) => ({
          key: v.path || 'ledger',
          label: v.label,
          to: `/payments${v.path ? `/${v.path}` : ''}`,
          end: true,
          count:
            v.path === 'instalments'
              ? overdue.length || undefined
              : v.path === 'disputes'
                ? disputes.length || undefined
                : v.path === 'orphaned'
                  ? orphans.length || undefined
                  : v.path === 'reconciliation'
                    ? rec.variances.length || undefined
                    : undefined,
        }))}
      />

      <View state={state} />
    </>
  )
}
