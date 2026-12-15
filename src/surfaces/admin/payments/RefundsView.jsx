import { useState } from 'react'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Modal } from '../../../ui/Modal'
import { Notice } from '../../../ui/Notice'
import { ChoiceCards, Field, Input } from '../../../ui/Field'
import { useToast } from '../../../hooks/useToast'
import { recordManualRefund } from '../../../api/payments'
import { EmptyState } from '../../../ui/EmptyState'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { refundRows } from '../../../domain/payments'
import { formatMoney, money } from '../../../domain/money'
import { formatDateTime } from '../../../domain/time'
import { BookingLink } from '../../../components/BookingLink'

/**
 * Refunds (Screen 23 "refunds with policy links"): each with the policy tier
 * it applied, against what was paid, and who started it — so a refund can be
 * explained months later from the record alone (SDD §7.8).
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function RefundsView({ state }) {
  const toast = useToast()
  const [paying, setPaying] = useState(/** @type {string | null} */ (null))
  const tz = state.workspace.timezone
  const rows = refundRows(state)
  const current = paying ? rows.find((r) => r.refund.id === paying) : null
  const total = rows.filter((r) => r.refund.state === 'completed').reduce((n, r) => n + r.refund.amount.amount_cents, 0)

  return (
    <Panel>
      <PanelHead title="Refunds" sub={`${rows.length} refund${rows.length === 1 ? '' : 's'} · ${formatMoney(money(total), { cents: true })} returned. Each is worked out from the terms the booking was sold on, never from today’s policy.`} />
      {rows.length ? (
        <Table label="Refunds">
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Booking</Th>
              <Th>Started by</Th>
              <Th>Policy applied</Th>
              <Th>Reference</Th>
              <Th>State</Th>
              <Th align="right">Amount</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.refund.id}>
                <Td className="whitespace-nowrap">{formatDateTime(r.refund.at, tz, 'medium')}</Td>
                <Td>
                  <BookingLink bookingId={r.booking.id} tab="payments" className="font-medium text-accent hover:underline">
                    {r.booking.id}
                  </BookingLink>
                  <CellSub>{r.contact?.name}</CellSub>
                </Td>
                <Td>
                  {r.initiator}
                  {r.booking.cancellation?.reason && <CellSub>“{r.booking.cancellation.reason}”</CellSub>}
                </Td>
                <Td>
                  {r.tier !== null ? `${r.tier}% tier` : 'Goodwill'}
                  <CellSub>
                    <BookingLink bookingId={r.booking.id} tab="payments" className="hover:text-accent hover:underline">
                      {r.policy}
                    </BookingLink>{' '}
                    · of {formatMoney(r.paid, { cents: true })} paid
                  </CellSub>
                </Td>
                <Td className="font-mono text-xs text-ink-soft">{r.refund.reference}</Td>
                <Td>
                  <StatusBadge status={r.refund.state === 'completed' ? 'Refunded' : 'Refund requested'} />
                  {r.refund.state === 'requested' && (
                    <CellSub>
                      {r.byHand ? (
                        <button type="button" className="font-semibold text-accent hover:underline" onClick={() => setPaying(r.refund.id)}>
                          Record it paid back
                        </button>
                      ) : (
                        'With the gateway'
                      )}
                    </CellSub>
                  )}
                </Td>
                <Td align="right" className="tabular-nums">
                  {formatMoney(r.refund.amount, { cents: true })}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="money" title="No refunds">
          Refunds appear here when a booking is cancelled.
        </EmptyState>
      )}
      {current && (
        <ManualRefundDialog
          row={current}
          onClose={() => setPaying(null)}
          onDone={(m) => {
            setPaying(null)
            toast(m)
          }}
        />
      )}
    </Panel>
  )
}

/**
 * Record a refund paid back by hand.
 *
 * @param {{ row: ReturnType<typeof refundRows>[number], onClose: () => void, onDone: (m: string) => void }} props
 */
function ManualRefundDialog({ row, onClose, onDone }) {
  const [method, setMethod] = useState('bank_transfer')
  const [reference, setReference] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = recordManualRefund(row.booking.id, row.refund.id, { method: /** @type {'cash' | 'bank_transfer'} */ (method), reference })
    if (!r.ok) return setError(r.error)
    onDone(`${formatMoney(row.refund.amount, { cents: true })} recorded as paid back`)
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Record the refund paid back"
      description={`${row.booking.id} · ${formatMoney(row.refund.amount, { cents: true })} · paid by ${row.contact?.name ?? 'the customer'} outside the gateway`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="manual-refund">
            Record it
          </Button>
        </>
      }
    >
      <form id="manual-refund" onSubmit={submit} noValidate className="grid gap-4">
        <ChoiceCards
          legend="How did it go back?"
          name="refund-method"
          value={method}
          onChange={setMethod}
          columns={2}
          options={[
            { value: 'bank_transfer', label: 'Bank transfer', description: 'Enter the transfer reference.' },
            { value: 'cash', label: 'Cash', description: 'Handed back in person.' },
          ]}
        />
        <Field label={method === 'bank_transfer' ? 'Transfer reference' : 'Receipt number'} required={method === 'bank_transfer'}>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
