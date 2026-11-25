import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { StatusBadge } from '../../../../components/StatusBadge'
import { PriceBreakdown } from '../../../../components/PriceBreakdown'
import { PaymentScheduleTracker } from '../../../../components/PaymentScheduleTracker'
import { formatMoney } from '../../../../domain/money'
import { isCaptured, isLive, isQuote, scheduleLines } from '../../../../domain/bookings'
import { DECLINES } from '../../../../domain/payments'
import { formatDateTime } from '../../../../domain/time'
import { PAYMENT_METHODS } from '../../../../api/bookings'
import { canStore } from '../../../../api/source'

/**
 * Price & payments tab (PRD §11.3 Screen 20): the snapshotted breakdown, the
 * schedule with each instalment's state, every payment with its gateway
 * reference, and refunds. Finance's primary view of a booking — every number
 * traces to a line or a payment (PRD §5.4).
 *
 * @param {import('./types').TabProps} props
 */
export function PaymentsTab({ booking, view, state, perms, open }) {
  const today = state.workspace.today
  const tz = booking.timezone
  const lines = scheduleLines(booking, today)
  const canRecord = perms.recordPayment && isLive(booking) && view.outstanding.amount_cents > 0 && canStore('payments')

  return (
    <>
      <div className="grid grid-cols-2 items-start gap-5 max-[1250px]:grid-cols-1">
        <Panel className="mb-0">
          <PanelHead title="Price" sub={isQuote(booking) ? 'As quoted — not yet agreed.' : 'Snapshot of what the customer agreed. Price changes never alter it.'} />
          <PanelBody>
            <PriceBreakdown lines={booking.price.lines} total={booking.price.total} />
          </PanelBody>
        </Panel>

        <Panel className="mb-0">
          <PanelHead
            title="Payment schedule"
            sub={
              lines.length
                ? booking.api
                  ? 'The deposit the booking was made with, then the balance.'
                  : `Written at confirmation under ${booking.terms.deposit.name} v${booking.terms.deposit.version}.`
                : undefined
            }
          />
          <PanelBody>
            {lines.length ? (
              <PaymentScheduleTracker
                lines={lines}
                today={today}
                action={
                  canRecord
                    ? (line) => (
                        <Button size="small" variant={line.state === 'overdue' ? 'primary' : 'default'} onClick={() => open('payment')}>
                          Record payment
                        </Button>
                      )
                    : undefined
                }
                footnote={
                  isLive(booking) && !booking.api
                    ? 'Automatic charges are attempted as each instalment falls due. A failed charge raises a task — the booking is never cancelled for it.'
                    : undefined
                }
              />
            ) : (
              <p className="text-[13px] leading-relaxed text-muted">
                {isQuote(booking)
                  ? 'The schedule is written when the quote is accepted: a deposit at booking and the balance before departure.'
                  : 'Nothing is due on this booking.'}
              </p>
            )}
          </PanelBody>
        </Panel>
      </div>

      {booking.api?.money && !isQuote(booking) && (
        <Panel className="mt-5">
          <PanelHead title="Payments" sub="As the booking service’s ledger has them. Payments are taken and refunded there until they’re connected here." />
          <ul className="grid grid-cols-3 max-[700px]:grid-cols-1">
            {[
              ['Paid', formatMoney({ amount_cents: booking.api.money.paid, currency: booking.price.total.currency }, { cents: true })],
              ['Balance', formatMoney({ amount_cents: Math.max(0, booking.api.money.balance), currency: booking.price.total.currency }, { cents: true })],
              ['Deposit', booking.api.money.depositSatisfied ? 'Paid' : booking.api.money.deposit > 0 ? 'Not paid yet' : 'None asked'],
            ].map(([label, value]) => (
              <li key={label} className="border-line-soft/70 px-6 py-5 not-last:border-r max-[700px]:not-last:border-r-0 max-[700px]:not-last:border-b">
                <span className="block text-xs text-muted">{label}</span>
                <span className="mt-0.5 block text-sm font-medium tabular-nums">{value}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {!booking.api && (
        <Panel className="mt-5">
          <PanelHead title="Payments" sub="Every capture and every attempt, with its gateway or receipt reference. Failed attempts count for nothing." />
          {booking.payments.length ? (
            <Table label="Payments">
              <thead>
                <tr>
                  <Th>Received</Th>
                  <Th>Method</Th>
                  <Th>Reference</Th>
                  <Th>Applied to</Th>
                  <Th>State</Th>
                  <Th align="right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {booking.payments.map((p) => (
                  <tr key={p.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(p.at, tz, 'medium')}</Td>
                    <Td>
                      {PAYMENT_METHODS[/** @type {keyof typeof PAYMENT_METHODS} */ (p.method)] ?? p.method}
                      {p.transferredFrom && <CellSub>Transferred from {p.transferredFrom}</CellSub>}
                    </Td>
                    <Td className="font-mono text-xs text-ink-soft">{p.reference}</Td>
                    <Td className="text-ink-soft">
                      {booking.schedule.find((l) => l.id === p.lineId)?.label ?? '—'}
                      {p.auto && <CellSub>Automatic charge</CellSub>}
                    </Td>
                    <Td>
                      <StatusBadge status={isCaptured(p) ? 'Captured' : p.state === 'requires_action' ? 'Requires action' : 'Payment failed'} />
                      {!isCaptured(p) && p.error && <CellSub>{DECLINES[/** @type {keyof typeof DECLINES} */ (p.error)] ?? p.error}</CellSub>}
                    </Td>
                    <Td align="right" className={isCaptured(p) ? 'tabular-nums' : 'tabular-nums text-muted line-through'}>
                      {formatMoney(p.amount, { cents: true })}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState icon="money" title="No payments yet" action={canRecord ? <Button onClick={() => open('payment')}>Record payment</Button> : undefined}>
              {isQuote(booking) ? 'Payments start when the quote is accepted.' : 'Card, cash, bank transfer and invoice payments all appear here.'}
            </EmptyState>
          )}
        </Panel>
      )}

      {(booking.refunds.length > 0 || booking.credit) && (
        <Panel>
          <PanelHead title="Refunds & credits" sub={booking.cancellation ? `From the cancellation on ${formatDateTime(booking.cancellation.at, tz, 'medium')}.` : undefined} />
          {booking.refunds.length > 0 && (
            <Table label="Refunds">
              <thead>
                <tr>
                  <Th>Requested</Th>
                  <Th>Policy</Th>
                  <Th>Reference</Th>
                  <Th>State</Th>
                  <Th align="right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {booking.refunds.map((r) => (
                  <tr key={r.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(r.at, tz, 'medium')}</Td>
                    <Td>
                      {r.kind === 'chargeback' ? 'Chargeback — dispute lost' : `${r.percent}% of amount paid`}
                      <CellSub>{r.kind === 'chargeback' ? r.disputeRef : `${booking.terms.cancellation.name} v${booking.terms.cancellation.version}`}</CellSub>
                    </Td>
                    <Td className="font-mono text-xs text-ink-soft">{r.reference}</Td>
                    <Td>
                      <StatusBadge status={r.kind === 'chargeback' ? 'Chargeback' : r.state === 'completed' ? 'Refunded' : 'Refund requested'} />
                    </Td>
                    <Td align="right" className="tabular-nums">{formatMoney(r.amount, { cents: true })}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {booking.credit && (
            <div className="p-6">
              <Notice tone="success" title={`Credit note ${booking.credit.code} · ${formatMoney(booking.credit.amount, { cents: true })}`}>
                Issued instead of a refund, as the guest chose under the weather policy. It can be redeemed against a future booking.
              </Notice>
            </div>
          )}
        </Panel>
      )}
    </>
  )
}
