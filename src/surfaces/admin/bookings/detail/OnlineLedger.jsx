import { useEffect, useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { EmptyState } from '../../../../ui/EmptyState'
import { Notice } from '../../../../ui/Notice'
import { StatusBadge } from '../../../../components/StatusBadge'
import { formatMoney } from '../../../../domain/money'
import { formatDateTime } from '../../../../domain/time'
import { PAYMENT_REVIEWS } from '../../../../api/liveBookings'
import { methodLabel, readLedger } from '../../../../api/livePayments'
import { cx } from '../../../../lib/cx'

/**
 * A connected booking's money as the booking service's ledger has it: what's
 * paid and owed, each payment and refund — voided ones struck out, with why —
 * and every payment check. Read when the tab is opened; the dialogs read it
 * again after a change.
 *
 * @param {import('./types').TabProps} props
 */
export function OnlineLedger({ booking, perms, open }) {
  const tz = booking.timezone
  const currency = booking.price.total.currency
  const totals = booking.api.money
  const ledger = /** @type {import('../../../../api/livePayments').BookingLedger | null} */ (booking.api.ledger ?? null)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [attempt, setAttempt] = useState(0)
  const cancelled = Boolean(booking.cancellation)
  const canTake = perms.recordPayment && (cancelled || totals.balance > 0)
  const canRefund = perms.recordPayment && Boolean(ledger?.payments.some((p) => p.refundable.amount_cents > 0))

  useEffect(() => {
    let gone = false
    readLedger(booking.id).then((r) => {
      if (!gone) setError(r.ok ? null : r.error)
    })
    return () => {
      gone = true
    }
  }, [booking.id, attempt])

  const paymentOf = (/** @type {string} */ id) => ledger?.payments.find((p) => p.id === id)
  const struck = (/** @type {boolean} */ voided) => cx('tabular-nums whitespace-nowrap', voided && 'text-muted line-through')

  return (
    <>
      <Panel className="mt-5">
        <PanelHead
          title="Payments"
          sub="Money staff have taken for this booking. A wrong one is voided, never edited."
          action={
            <div className="flex flex-wrap gap-2">
              {canRefund && (
                <Button size="small" onClick={() => open('refund')}>
                  Record refund
                </Button>
              )}
              {canTake && (
                <Button size="small" variant={cancelled ? 'default' : 'primary'} onClick={() => open('payment')}>
                  Record payment
                </Button>
              )}
            </div>
          }
        />
        <ul className="grid grid-cols-3 border-b border-line-soft/70 max-[700px]:grid-cols-1">
          {[
            ['Paid', formatMoney({ amount_cents: totals.paid, currency }, { cents: true })],
            ['Balance', cancelled ? 'Nothing owed' : formatMoney({ amount_cents: Math.max(0, totals.balance), currency }, { cents: true })],
            ['Deposit', totals.depositSatisfied ? 'Paid' : totals.deposit > 0 ? 'Not paid yet' : 'None asked'],
          ].map(([label, value]) => (
            <li key={label} className="border-line-soft/70 px-6 py-5 not-last:border-r max-[700px]:not-last:border-r-0 max-[700px]:not-last:border-b">
              <span className="block text-xs text-muted">{label}</span>
              <span className="mt-0.5 block text-sm font-medium tabular-nums">{value}</span>
            </li>
          ))}
        </ul>
        {error && (
          <div className="p-6">
            <Notice tone="critical" title="The payments couldn’t be read" action={<Button size="small" onClick={() => setAttempt(attempt + 1)}>Try again</Button>}>
              {error}
            </Notice>
          </div>
        )}
        {!ledger ? (
          !error && <p className="px-6 py-5 text-[13px] text-muted">Reading the payments…</p>
        ) : ledger.payments.length ? (
          <Table label="Payments">
            <thead>
              <tr>
                <Th>Received</Th>
                <Th>Method · reference</Th>
                <Th>State</Th>
                <Th align="right">Amount</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {ledger.payments.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <span className="whitespace-nowrap">{formatDateTime(p.at, tz, 'medium')}</span>
                    {p.by && <CellSub>Recorded by {p.by}</CellSub>}
                  </Td>
                  <Td>
                    {methodLabel(p.method)}
                    {p.reference && <span className="mt-1 block font-mono text-xs text-ink-soft">{p.reference}</span>}
                    {p.note && <CellSub>{p.note}</CellSub>}
                  </Td>
                  <Td>
                    <StatusBadge status={p.voided ? 'Voided' : p.refunded.amount_cents === 0 ? 'Recorded' : p.refundable.amount_cents === 0 ? 'Refunded' : 'Partially refunded'} />
                    {p.voided && <CellSub>{[p.voidReason && `“${p.voidReason}”`, p.voidedBy].filter(Boolean).join(' · ')}</CellSub>}
                  </Td>
                  <Td align="right" className={struck(p.voided)}>
                    {formatMoney(p.amount, { cents: true })}
                  </Td>
                  <Td align="right">
                    {perms.recordPayment && !p.voided && (
                      <span className="inline-flex gap-1.5">
                        {p.refundable.amount_cents > 0 && (
                          <Button size="small" onClick={() => open('refund', { paymentId: p.id })}>
                            Refund
                          </Button>
                        )}
                        {/* The service won't void a payment some of which was refunded: void the refund first. */}
                        {p.refunded.amount_cents === 0 && (
                          <Button size="small" onClick={() => open('void', { kind: 'payment', row: p })}>
                            Void
                          </Button>
                        )}
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="money" title="No payments yet">
            Card, cash and bank transfer payments appear here once they’re recorded.
          </EmptyState>
        )}
      </Panel>

      {ledger && ledger.refunds.length > 0 && (
        <Panel>
          <PanelHead title="Refunds" sub="Money paid back, each out of one payment." />
          <Table label="Refunds">
            <thead>
              <tr>
                <Th>Paid back</Th>
                <Th>Why</Th>
                <Th>Method · reference</Th>
                <Th>State</Th>
                <Th align="right">Amount</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {ledger.refunds.map((r) => {
                const from = paymentOf(r.paymentId)
                return (
                  <tr key={r.id}>
                    <Td>
                      <span className="whitespace-nowrap">{formatDateTime(r.at, tz, 'medium')}</span>
                      {r.by && <CellSub>Recorded by {r.by}</CellSub>}
                    </Td>
                    <Td>
                      {r.reason}
                      {r.note && <CellSub>{r.note}</CellSub>}
                    </Td>
                    <Td>
                      {methodLabel(r.method)}
                      {r.reference && <span className="mt-1 block font-mono text-xs text-ink-soft">{r.reference}</span>}
                      {from && <CellSub>From the {formatMoney(from.amount, { cents: true })} payment</CellSub>}
                    </Td>
                    <Td>
                      <StatusBadge status={r.voided ? 'Voided' : 'Refunded'} />
                      {r.voided && <CellSub>{[r.voidReason && `“${r.voidReason}”`, r.voidedBy].filter(Boolean).join(' · ')}</CellSub>}
                    </Td>
                    <Td align="right" className={struck(r.voided)}>
                      {formatMoney(r.amount, { cents: true })}
                    </Td>
                    <Td align="right">
                      {perms.recordPayment && !r.voided && (
                        <Button size="small" onClick={() => open('void', { kind: 'refund', row: r })}>
                          Void
                        </Button>
                      )}
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        </Panel>
      )}

      <Panel>
        <PanelHead
          title="Payment checks"
          sub="What staff found when they checked. One is needed before a booking is confirmed."
          action={
            perms.recordPayment && !cancelled ? (
              <Button size="small" onClick={() => open('check')}>
                Record a check
              </Button>
            ) : undefined
          }
        />
        <PanelBody>
          {ledger?.checks.length ? (
            <ol className="grid gap-3 text-[13px]" aria-label="Payment checks">
              {ledger.checks.map((c, i) => (
                <li key={`${c.at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span>
                    <span className="font-medium">{PAYMENT_REVIEWS[/** @type {keyof typeof PAYMENT_REVIEWS} */ (c.status)] ?? c.status}</span>
                    {c.notes && <span className="text-ink-soft"> — {c.notes}</span>}
                  </span>
                  <span className="text-xs text-muted">
                    {c.by} · {formatDateTime(c.at, tz, 'medium')}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[13px] text-muted">{ledger ? 'Nobody has recorded a check yet.' : 'Reading the checks…'}</p>
          )}
        </PanelBody>
      </Panel>
    </>
  )
}
