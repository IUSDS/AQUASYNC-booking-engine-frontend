import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { BookingLink } from '../../../components/BookingLink'
import { methodLabel } from '../../../api/livePayments'
import { formatMoney } from '../../../domain/money'
import { formatDateTime } from '../../../domain/time'
import { cx } from '../../../lib/cx'

/**
 * Payments from the booking service's ledger, across bookings. A row carries
 * its booking's id rather than its reference, so the reference and the guest
 * come from the bookings the console has loaded.
 *
 * @param {{
 *   rows: import('../../../api/livePayments').LedgerPayment[],
 *   state: import('../../../api/store').WorkspaceState,
 *   customer?: boolean,
 *   stale?: boolean,
 * }} props
 */
export function LedgerTable({ rows, state, customer = true, stale = false }) {
  const bookings = new Map(state.bookings.map((b) => [b.api?.id, b]))
  const tz = state.workspace.timezone

  return (
    <Table label="Payments" className={cx(stale && 'opacity-60')}>
      <thead>
        <tr>
          <Th>Received</Th>
          <Th>Booking</Th>
          <Th>Method · reference</Th>
          <Th>State</Th>
          <Th align="right">Amount</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => {
          const b = bookings.get(p.bookingUuid)
          return (
            <tr key={p.id}>
              <Td>
                <span className="whitespace-nowrap">{formatDateTime(p.at, b?.timezone ?? tz, 'medium')}</span>
                {p.by && <CellSub>Recorded by {p.by}</CellSub>}
              </Td>
              <Td>
                {b ? (
                  <BookingLink bookingId={b.id} tab="payments" className="font-medium text-accent hover:underline">
                    {b.id}
                  </BookingLink>
                ) : (
                  <span className="text-muted">Not in this list</span>
                )}
                {customer && b?.contact?.name && <CellSub>{b.contact.name}</CellSub>}
              </Td>
              <Td>
                {methodLabel(p.method)}
                {p.reference && <span className="mt-1 block font-mono text-xs text-ink-soft">{p.reference}</span>}
              </Td>
              <Td>
                <StatusBadge status={p.voided ? 'Voided' : p.refunded.amount_cents === 0 ? 'Recorded' : p.refundable.amount_cents === 0 ? 'Refunded' : 'Partially refunded'} />
                {p.voided && p.voidReason && <CellSub>“{p.voidReason}”</CellSub>}
              </Td>
              <Td align="right">
                <span className={cx('tabular-nums whitespace-nowrap', p.voided && 'text-muted line-through')}>{formatMoney(p.amount, { cents: true })}</span>
                {!p.voided && p.refunded.amount_cents > 0 && <CellSub>{formatMoney(p.refunded, { cents: true })} refunded</CellSub>}
              </Td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
