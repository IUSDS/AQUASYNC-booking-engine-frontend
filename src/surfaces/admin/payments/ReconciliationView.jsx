import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { runReconciliation } from '../../../api/payments'
import { CARD_FEE, PAYOUT_DAYS, reconciliation } from '../../../domain/payments'
import { formatMoney, money } from '../../../domain/money'
import { formatCalendarDate, formatDateTime } from '../../../domain/time'
import { cx } from '../../../lib/cx'
import { ExplainVarianceDialog } from './PaymentDialogs'

/** @param {number} cents */
const signed = (cents) => `${cents < 0 ? '−' : ''}${formatMoney(money(Math.abs(cents)), { cents: true })}`

/**
 * Reconciliation (Screen 23, SDD §3.13 rule 2, §7.8): the nightly proof that
 * captured − refunded is what bookings have paid, that each gateway payout is
 * what the ledger says it should be, and what's still on its way. A variance
 * stays on the record; staff explain it, nobody edits it away.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function ReconciliationView({ state }) {
  const toast = useToast()
  const [explain, setExplain] = useState(/** @type {string | null} */ (null))
  const r = reconciliation(state)
  const tz = state.workspace.timezone
  const current = explain ? r.payouts.find((p) => p.payout.id === explain) : null
  const next = r.pending.days[0]

  const checks = [
    {
      ok: r.identity.holds,
      title: 'Captured − refunded = paid',
      detail: `${formatMoney(r.identity.captured, { cents: true })} − ${formatMoney(r.identity.refunded, { cents: true })} = ${formatMoney(r.identity.paid, { cents: true })}, the sum of every booking’s paid amount${r.orphanHeld.amount_cents ? ` and ${formatMoney(r.orphanHeld, { cents: true })} captured without one` : ''}.`,
    },
    { ok: !r.overRefunded.length, title: 'No refund exceeds what was captured', detail: r.overRefunded.length ? r.overRefunded.map((b) => b.id).join(', ') : 'Every booking checked.' },
    {
      ok: !r.variances.length,
      title: 'Every payout matches the ledger',
      detail: r.variances.length ? `${r.variances.length} unexplained: ${r.variances.map((v) => `${v.payout.id} ${signed(v.variance)}`).join(', ')}` : `${r.payouts.length} payouts checked${r.payouts.some((p) => p.status === 'Explained') ? ', variances explained' : ''}.`,
    },
    { ok: !r.missing.length, title: 'No payout missing', detail: r.missing.length ? r.missing.map((m) => formatCalendarDate(m.date, 'medium')).join(', ') : `Card money arrives ${PAYOUT_DAYS} days after capture.` },
    {
      ok: !r.orphanHeld.amount_cents,
      title: 'Nothing captured without a booking',
      detail: r.orphanHeld.amount_cents ? `${formatMoney(r.orphanHeld, { cents: true })} waiting in the orphaned-payment queue.` : 'No orphaned payments.',
      link: r.orphanHeld.amount_cents ? '/payments/orphaned' : null,
    },
  ]

  const run = () => {
    const x = runReconciliation()
    toast(x.ok ? `Reconciled · ${x.status}${x.variances ? ` · ${x.variances} variance${x.variances === 1 ? '' : 's'}` : ''}` : x.error)
  }

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-start gap-5 max-[1000px]:grid-cols-1">
        <Panel className="mb-0 p-6">
          <p className="text-xs text-muted">Status</p>
          <p className="mt-1.5 flex items-center gap-2">
            <StatusBadge status={r.status} className="text-xs" />
          </p>
          <p className="mt-3 text-[13px] text-ink-soft">
            {r.lastRun ? `Last run ${formatDateTime(r.lastRun.ranAt, tz, 'medium')}${r.lastRun.by === 'System' ? ' (nightly)' : ` by ${r.lastRun.by}`}` : 'Not run yet.'}
          </p>
          <p className="mt-1 text-xs text-muted">Runs every night at 2:00 against the gateway’s payout report.</p>
          <Button className="mt-4" onClick={run}>
            <Icon name="repeat" size={15} />
            Run now
          </Button>
          {next && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs text-muted">On its way</p>
              <p className="mt-1 text-[15px] font-medium tabular-nums">{signed(r.pending.cents)}</p>
              <p className="text-xs text-muted">
                {r.pending.charges} charge{r.pending.charges === 1 ? '' : 's'} · first arrives {formatCalendarDate(next.date, 'medium')}
              </p>
            </div>
          )}
          {r.offline.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs text-muted">Taken outside the gateway · 30 days</p>
              <p className="mt-1 text-[13px]">
                {r.offline.length} payment{r.offline.length === 1 ? '' : 's'} by cash, bank or invoice — check against the till and the bank statement.
              </p>
            </div>
          )}
        </Panel>

        <Panel className="mb-0">
          <PanelHead title="Checks" sub="What the nightly run proves." />
          <ul className="grid gap-3 px-6 pb-6 max-[600px]:px-4">
            {checks.map((c) => (
              <li key={c.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className={cx('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold', c.ok ? 'bg-status-default-bg text-status-default-fg' : 'bg-status-critical-bg text-status-critical-fg')}
                >
                  {c.ok ? '✓' : '!'}
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-medium">
                    {c.title}
                    <span className="sr-only">{c.ok ? ' — passes' : ' — needs attention'}</span>
                  </p>
                  <p className="text-[13px] text-muted">
                    {c.detail}
                    {c.link && (
                      <>
                        {' '}
                        <Link to={c.link} className="font-semibold text-status-critical-fg underline">
                          Resolve
                        </Link>
                      </>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel className="mt-5">
        <PanelHead
          title="Gateway payouts"
          sub={`Each payout against what the ledger expects: card charges, less refunds to cards and disputed amounts held back, less fees (${CARD_FEE.percent}% + ${formatMoney(money(CARD_FEE.fixed_cents), { cents: true })} a charge).`}
        />
        <Table label="Gateway payouts">
          <thead>
            <tr>
              <Th>Arrived</Th>
              <Th>What’s in it</Th>
              <Th align="right">Expected</Th>
              <Th align="right">Paid out</Th>
              <Th align="right">Difference</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {r.payouts.map((p) => (
              <tr key={p.payout.id}>
                <Td className="whitespace-nowrap">
                  {formatCalendarDate(p.payout.arrivedOn, 'medium')}
                  <CellSub>
                    <span className="font-mono">{p.payout.id}</span>
                  </CellSub>
                </Td>
                <Td className="text-[13px] text-ink-soft">
                  {p.expected
                    ? [
                        p.expected.charges.length && `${p.expected.charges.length} charge${p.expected.charges.length === 1 ? '' : 's'}`,
                        p.expected.refunds.length && `${p.expected.refunds.length} refund${p.expected.refunds.length === 1 ? '' : 's'}`,
                        p.expected.held.length && `${p.expected.held.length} dispute held back`,
                        p.expected.returned.length && `${p.expected.returned.length} dispute returned`,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : 'Nothing expected'}
                  {p.expected && <CellSub>Fees {formatMoney(money(p.expected.fees), { cents: true })}</CellSub>}
                </Td>
                <Td align="right" className="tabular-nums">
                  {signed(p.expected?.net ?? 0)}
                </Td>
                <Td align="right" className="tabular-nums">
                  {signed(p.payout.amount.amount_cents)}
                </Td>
                <Td align="right" className={cx('tabular-nums', p.variance !== 0 && 'font-semibold text-status-critical-fg')}>
                  {p.variance === 0 ? '—' : signed(p.variance)}
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={p.status} />
                    {p.status === 'Variance' && (
                      <Button size="small" onClick={() => setExplain(p.payout.id)}>
                        Explain
                      </Button>
                    )}
                  </div>
                  {p.note && <CellSub>“{p.note.note}” · {p.note.by}</CellSub>}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      {current && (
        <ExplainVarianceDialog
          payout={current.payout}
          variance={current.variance}
          onClose={() => setExplain(null)}
          onDone={(m) => {
            setExplain(null)
            toast(m)
          }}
        />
      )}
    </>
  )
}
