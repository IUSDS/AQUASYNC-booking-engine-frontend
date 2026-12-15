import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { EmptyState } from '../../../ui/EmptyState'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { retryCharge, runCollectionSweep, sendPaymentLink } from '../../../api/payments'
import { RETRY_DAYS, declineWords, dueSoon, overdueQueue, sweepPlan } from '../../../domain/payments'
import { formatMoney } from '../../../domain/money'
import { formatCalendarDate, formatDateTime, localDate, relativeDay } from '../../../domain/time'
import { BookingLink } from '../../../components/BookingLink'

/**
 * Instalments (Screen 23 "payment schedule sweep results; overdue queue",
 * PRD §13.10): what each morning's sweep charged and couldn't, every balance
 * past due with its attempts and next retry, and what's falling due next. A
 * missed payment is a task, never a cancellation.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function CollectionsView({ state }) {
  const toast = useToast()
  const today = state.workspace.today
  const tz = state.workspace.timezone
  const overdue = overdueQueue(state)
  const soon = dueSoon(state)
  const plan = sweepPlan(state)
  const runs = [...state.sweeps].sort((a, b) => b.ranAt.localeCompare(a.ranAt))
  const last = runs[0]
  const charges = plan.filter((p) => p.action === 'charge').length
  const reminders = plan.length - charges

  const sweep = () => {
    const r = runCollectionSweep()
    if (!r.ok) return toast(r.error)
    toast(r.charged || r.failed || r.reminded ? `Sweep done · ${r.charged} charged · ${r.failed} failed · ${r.reminded} reminded` : 'Sweep done · nothing was due')
  }

  return (
    <>
      <Panel>
        <PanelHead
          title="Collection sweep"
          sub={`Runs every morning at 7:00. Charges each instalment on its due date, retries a declined card after ${RETRY_DAYS.slice(1).join(', ')} days, and emails a reminder each time.`}
          action={
            <Button onClick={sweep}>
              <Icon name="repeat" size={15} />
              Run today’s sweep
            </Button>
          }
        />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-6 px-6 pb-6 max-[900px]:grid-cols-1 max-[600px]:px-4">
          <div className="rounded-[18px] bg-row-hover px-5 py-4">
            <p className="text-xs text-muted">Last run</p>
            <p className="mt-1 text-[15px] font-medium">{last ? formatDateTime(last.ranAt, tz, 'medium') : 'Never'}</p>
            <p className="mt-1 text-[13px] text-ink-soft">
              {last
                ? last.charged.length || last.failed.length || last.reminded.length
                  ? `${last.charged.length} charged · ${last.failed.length} failed · ${last.reminded.length} reminded`
                  : 'Nothing was due'
                : ''}
              {last && last.by !== 'System' ? ` · run by ${last.by}` : ''}
            </p>
            <p className="mt-3 text-xs text-muted">
              {plan.length ? `Running now would charge ${charges} and remind ${reminders}.` : 'Running now would do nothing — every line is paid, scheduled, or already tried today.'}
            </p>
          </div>
          <ol className="grid content-start gap-1.5 pt-1 text-[13px]" aria-label="Recent sweeps">
            {runs.slice(0, 6).map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 border-b border-dashed border-hairline pb-1.5 last:border-0">
                <span className="text-ink-soft">{formatCalendarDate(localDate(r.ranAt, tz), 'weekday')}</span>
                <span className="text-muted tabular-nums">
                  {r.charged.length ? `${r.charged.length} charged (${r.charged.join(', ')})` : ''}
                  {r.charged.length && r.failed.length ? ' · ' : ''}
                  {r.failed.length ? <span className="font-medium text-status-critical-fg">{r.failed.length} failed ({r.failed.join(', ')})</span> : ''}
                  {!r.charged.length && !r.failed.length ? (r.reminded.length ? `${r.reminded.length} reminded` : 'nothing due') : ''}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </Panel>

      <Panel>
        <PanelHead title="Overdue" sub="Balances past due on trips still going ahead, departing soonest first. The booking stays confirmed; check-in shows the balance." />
        {overdue.length ? (
          <Table label="Overdue instalments">
            <thead>
              <tr>
                <Th>Booking</Th>
                <Th>Instalment</Th>
                <Th>Attempts</Th>
                <Th>Next</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {overdue.map((x) => (
                <tr key={`${x.booking.id}-${x.line.id}`}>
                  <Td>
                    <BookingLink bookingId={x.booking.id} tab="payments" className="font-medium text-accent hover:underline">
                      {x.booking.id}
                    </BookingLink>
                    <CellSub>
                      {x.contact?.name} · departs {relativeDay(localDate(x.booking.starts_at, x.booking.timezone), today)}
                    </CellSub>
                  </Td>
                  <Td>
                    <span className="font-medium tabular-nums">{formatMoney(x.line.remaining, { cents: true })}</span> {x.line.label.toLowerCase()}
                    <CellSub>
                      Due {formatCalendarDate(x.line.due_date, 'medium')} · {x.daysOverdue ? `${x.daysOverdue} days overdue` : 'due today'}
                    </CellSub>
                  </Td>
                  <Td>
                    {x.attempts.length ? (
                      <>
                        <StatusBadge status={x.last?.state === 'requires_action' ? 'Requires action' : 'Payment failed'} />
                        <CellSub>
                          {x.attempts.length} automatic {x.attempts.length === 1 ? 'try' : 'tries'} · {declineWords(x.last?.error)}
                        </CellSub>
                      </>
                    ) : x.card ? (
                      'Not tried yet'
                    ) : (
                      <span className="text-muted">No card on file</span>
                    )}
                  </Td>
                  <Td className="text-[13px]">
                    {x.retry
                      ? `Retry ${relativeDay(x.retry, today)}`
                      : x.last?.state === 'requires_action'
                        ? 'Waiting on the customer’s bank'
                        : x.card
                          ? 'Retries used — staff to follow up'
                          : 'Reminders only'}
                  </Td>
                  <Td align="right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {x.card && x.last?.state !== 'requires_action' && (
                        <Button
                          size="small"
                          onClick={() => {
                            const r = retryCharge(x.booking.id, x.line.id)
                            toast(r.ok ? `${x.booking.id} · ${'outcome' in r ? r.outcome : 'charged'}` : r.error)
                          }}
                        >
                          Retry card
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant="primary"
                        onClick={() => {
                          const r = sendPaymentLink(x.booking.id, x.line.id)
                          toast(r.ok ? `Payment link emailed to ${x.contact?.email}` : r.error)
                        }}
                      >
                        Send payment link
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="check" title="Nothing overdue">
            Every instalment on a live booking is paid or not yet due.
          </EmptyState>
        )}
      </Panel>

      <Panel>
        <PanelHead title="Due in the next 14 days" sub="Charged automatically on the due date where there’s a card on file; otherwise the customer is emailed a payment link." />
        {soon.length ? (
          <Table label="Instalments due soon">
            <thead>
              <tr>
                <Th>Booking</Th>
                <Th>Instalment</Th>
                <Th>Due</Th>
                <Th>How</Th>
              </tr>
            </thead>
            <tbody>
              {soon.map((x) => (
                <tr key={`${x.booking.id}-${x.line.id}`}>
                  <Td>
                    <BookingLink bookingId={x.booking.id} tab="payments" className="font-medium text-accent hover:underline">
                      {x.booking.id}
                    </BookingLink>
                    <CellSub>{x.contact?.name}</CellSub>
                  </Td>
                  <Td className="tabular-nums">
                    {formatMoney(x.line.remaining, { cents: true })} {x.line.label.toLowerCase()}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {formatCalendarDate(x.line.due_date, 'medium')}
                    <CellSub>{relativeDay(x.line.due_date, today)}</CellSub>
                  </Td>
                  <Td>{x.card ? 'Card on file, automatically' : 'Payment link by email'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-6 pb-6 text-sm text-muted">Nothing falls due in the next two weeks.</p>
        )}
      </Panel>
    </>
  )
}
