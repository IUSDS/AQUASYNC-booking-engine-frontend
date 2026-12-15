import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { EmptyState } from '../../../ui/EmptyState'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { useClock } from '../../../hooks/useClock'
import { orphanView } from '../../../domain/payments'
import { formatMoney } from '../../../domain/money'
import { formatDateTime } from '../../../domain/time'
import { ResolveOrphanDialog } from './PaymentDialogs'
import { BookingLink } from '../../../components/BookingLink'

/**
 * Orphaned payments (Screen 23, SDD §6.10): money the gateway captured for a
 * booking that was never written. The most critical alert in the product —
 * each one says what it was for, whether that trip can still be booked, and
 * resolves to the booking or a full refund, always acknowledged by a person.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function OrphansView({ state }) {
  const toast = useToast()
  const now = useClock(30000)
  const [dialog, setDialog] = useState(/** @type {null | { id: string, action: 'complete' | 'refund' }} */ (null))
  const tz = state.workspace.timezone
  const views = state.orphanedPayments.map((o) => orphanView(state, o, now))
  const open = views.filter((v) => v.orphan.status === 'open')
  const closed = views.filter((v) => v.orphan.status !== 'open')
  const current = dialog ? views.find((v) => v.orphan.id === dialog.id) : null
  const trip = (/** @type {(typeof views)[number]} */ v) => `${v.experience?.name ?? 'the trip'} on ${v.yacht?.name ?? 'a yacht'}, ${formatDateTime(v.orphan.attempt.starts_at, tz)}`

  return (
    <>
      {open.length ? (
        <div className="grid gap-4">
          {open.map((v) => (
            <Panel key={v.orphan.id} className="mb-0 border-2 border-status-critical-fg/40">
              <div className="flex flex-wrap items-start gap-4 px-6 py-5 max-[600px]:px-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-status-critical-bg text-status-critical-fg">
                  <Icon name="warning" size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[22px] font-medium tracking-[-0.5px] tabular-nums">{formatMoney(v.orphan.amount, { cents: true })}</span>
                    <StatusBadge status="Orphaned payment" />
                  </p>
                  <p className="mt-1 text-[13px] text-muted">
                    Captured {formatDateTime(v.orphan.capturedAt, tz, 'medium')} · {v.minutes < 60 ? `${v.minutes} min ago` : `${Math.round(v.minutes / 60)} h ago`} · {v.orphan.reference}
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-4 text-sm max-[700px]:grid-cols-1">
                    <div>
                      <dt className="text-xs text-muted">Paid by</dt>
                      <dd className="mt-0.5">
                        {v.orphan.customerId ? (
                          <Link to={`/customers/${v.orphan.customerId}`} className="font-medium text-accent hover:underline">
                            {v.orphan.contact.name}
                          </Link>
                        ) : (
                          <span className="font-medium">{v.orphan.contact.name}</span>
                        )}
                        <span className="block text-xs text-muted">
                          {v.orphan.contact.email} · {v.orphan.contact.phone}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">For</dt>
                      <dd className="mt-0.5">
                        <span className="font-medium">{trip(v)}</span>
                        <span className="block text-xs text-muted">
                          {v.guests} guests · {v.orphan.channel} checkout
                        </span>
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-4 text-[13px] leading-relaxed text-ink-soft">{v.orphan.failure}</p>
                  <Notice tone={v.canComplete ? 'success' : 'warning'} className="mt-4">
                    {v.canComplete ? 'That departure can still be booked — the yacht is free and the seats are there.' : `It can’t be booked as it was: ${v.why}`}
                  </Notice>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4 max-[600px]:px-4">
                <Button variant="danger" onClick={() => setDialog({ id: v.orphan.id, action: 'refund' })}>
                  Refund in full
                </Button>
                <Button variant="primary" disabled={!v.canComplete} onClick={() => setDialog({ id: v.orphan.id, action: 'complete' })}>
                  Complete the booking
                </Button>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel>
          <EmptyState icon="check" title="No orphaned payments">
            Every payment the gateway captured has a booking. If one ever doesn’t, it appears here and as a banner on every page until it’s resolved.
          </EmptyState>
        </Panel>
      )}

      {closed.length > 0 && (
        <Panel className="mt-5">
          <PanelHead title="Resolved" sub="Kept for the record, with who resolved each and what they checked." />
          <Table label="Resolved orphaned payments">
            <thead>
              <tr>
                <Th>Captured</Th>
                <Th>Customer</Th>
                <Th>Outcome</Th>
                <Th>Resolved by</Th>
                <Th align="right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {closed.map((v) => (
                <tr key={v.orphan.id}>
                  <Td className="whitespace-nowrap">{formatDateTime(v.orphan.capturedAt, tz, 'medium')}</Td>
                  <Td>{v.orphan.contact.name}</Td>
                  <Td>
                    {v.orphan.status === 'completed' ? (
                      <BookingLink bookingId={v.orphan.bookingId} className="font-medium text-accent hover:underline">
                        Booked as {v.orphan.bookingId}
                      </BookingLink>
                    ) : (
                      'Refunded in full'
                    )}
                    <CellSub>“{v.orphan.resolution}”</CellSub>
                  </Td>
                  <Td>
                    {v.orphan.resolvedBy}
                    <CellSub>{v.orphan.resolvedAt ? formatDateTime(v.orphan.resolvedAt, tz, 'medium') : ''}</CellSub>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {formatMoney(v.orphan.amount, { cents: true })}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}

      {dialog && current && (
        <ResolveOrphanDialog
          orphan={current.orphan}
          action={dialog.action}
          tripLabel={trip(current)}
          onClose={() => setDialog(null)}
          onDone={(m) => {
            setDialog(null)
            toast(m)
          }}
        />
      )}
    </>
  )
}
