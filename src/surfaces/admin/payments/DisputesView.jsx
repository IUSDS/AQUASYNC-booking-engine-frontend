import { useState } from 'react'
import { Panel } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { EmptyState } from '../../../ui/EmptyState'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { DISPUTE_FEE_CENTS, DISPUTE_REASONS, DISPUTE_STATES, disputeRows, evidenceFor } from '../../../domain/payments'
import { formatMoney, money } from '../../../domain/money'
import { formatCalendarDate, formatDateTime } from '../../../domain/time'
import { DisputeOutcomeDialog, DisputeResponseDialog } from './PaymentDialogs'
import { BookingLink } from '../../../components/BookingLink'

/**
 * Disputes (Screen 23): chargebacks with their deadlines, the evidence each
 * booking can offer — the signed agreement, the waivers, the check-in, the
 * departure and return times — and the outcome.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function DisputesView({ state }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {null | { kind: 'respond' | 'outcome', id: string }} */ (null))
  const rows = disputeRows(state)
  const tz = state.workspace.timezone
  const current = dialog ? rows.find((r) => r.dispute.id === dialog.id) : null
  const done = (/** @type {string} */ m) => {
    setDialog(null)
    toast(m)
  }

  if (!rows.length) {
    return (
      <Panel>
        <EmptyState icon="check" title="No disputes">
          When a cardholder disputes a payment, it appears here with the deadline to answer.
        </EmptyState>
      </Panel>
    )
  }

  return (
    <>
      <div className="grid gap-4">
        {rows.map(({ dispute: d, booking: b, contact, daysLeft, open }) => (
          <Panel key={d.id} className="mb-0 p-6 max-[600px]:p-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[22px] font-medium tracking-[-0.5px] tabular-nums">{formatMoney(d.amount, { cents: true })}</span>
                  <StatusBadge status={DISPUTE_STATES[/** @type {keyof typeof DISPUTE_STATES} */ (d.status)]} />
                </p>
                <p className="mt-1 text-[13px] text-muted">
                  {d.reference} ·{' '}
                  <BookingLink bookingId={d.bookingId} tab="payments" className="font-medium text-accent hover:underline">
                    {d.bookingId}
                  </BookingLink>{' '}
                  · {contact?.name} · {DISPUTE_REASONS[/** @type {keyof typeof DISPUTE_REASONS} */ (d.reason)] ?? d.reason} · opened {formatCalendarDate(d.openedOn, 'medium')}
                </p>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed">“{d.claim}”</p>
              </div>
              <div className="text-right max-[600px]:text-left">
                {open ? (
                  <p className={daysLeft <= 7 ? 'text-sm font-semibold text-status-critical-fg' : 'text-sm font-medium'}>
                    {d.status === 'needs_response' ? `Answer by ${formatCalendarDate(d.respondBy, 'medium')}` : 'With the bank'}
                    <span className="block text-xs font-normal text-muted">
                      {d.status === 'needs_response' ? (daysLeft >= 0 ? `${daysLeft} days left` : 'Deadline passed') : `Sent ${formatDateTime(/** @type {string} */ (d.submittedAt), tz, 'medium')}`}
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-muted">Closed {d.outcomeOn ? formatCalendarDate(d.outcomeOn, 'medium') : ''}</p>
                )}
                <div className="mt-3 flex flex-wrap justify-end gap-2 max-[600px]:justify-start">
                  {d.status === 'needs_response' && (
                    <>
                      <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'outcome', id: d.id })}>
                        Accept
                      </Button>
                      <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'respond', id: d.id })}>
                        Answer with evidence
                      </Button>
                    </>
                  )}
                  {d.status === 'under_review' && (
                    <Button size="small" onClick={() => setDialog({ kind: 'outcome', id: d.id })}>
                      Record the bank’s decision
                    </Button>
                  )}
                </div>
              </div>
            </div>
            {b && (
              <ul className="mt-5 grid grid-cols-2 gap-2 border-t border-line pt-4 text-[13px] max-[800px]:grid-cols-1" aria-label="Evidence on record">
                {evidenceFor(state, b).map((e) => (
                  <li key={e.key} className="flex gap-2">
                    <span aria-hidden="true" className={e.available ? 'text-status-default-fg' : 'text-muted'}>
                      {e.available ? '✓' : '–'}
                    </span>
                    <span>
                      <span className={e.available ? 'font-medium' : 'text-muted'}>{e.label}</span>
                      <span className="block text-xs text-muted">
                        {e.detail}
                        {d.evidence.includes(e.key) ? ' · sent' : ''}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {d.statement && <p className="mt-4 rounded-[14px] bg-row-hover px-4 py-3 text-[13px] leading-relaxed">“{d.statement}”</p>}
            <p className="mt-4 text-xs text-muted">The bank held back the {formatMoney(d.amount, { cents: true })} and a {formatMoney(money(DISPUTE_FEE_CENTS), { cents: true })} fee from the payout after it opened. Winning returns the amount.</p>
          </Panel>
        ))}
      </div>

      {dialog?.kind === 'respond' && current?.booking && <DisputeResponseDialog dispute={current.dispute} booking={current.booking} state={state} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'outcome' && current && <DisputeOutcomeDialog dispute={current.dispute} onClose={() => setDialog(null)} onDone={done} />}
    </>
  )
}
