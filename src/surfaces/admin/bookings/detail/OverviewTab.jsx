import { Link } from 'react-router-dom'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { DetailList } from '../../../../ui/DetailList'
import { Icon } from '../../../../ui/Icon'
import { StatusBadge } from '../../../../components/StatusBadge'
import { PriceBreakdown } from '../../../../components/PriceBreakdown'
import { PolicySummary } from '../../../../components/PolicySummary'
import { isLive, isQuote, termsFor } from '../../../../domain/bookings'
import { paymentSchedule } from '../../../../domain/pricing'
import { money } from '../../../../domain/money'
import { formatCalendarDate, formatDate, formatDateTime, formatDuration, formatTime, relativeDay, zoneLabel } from '../../../../domain/time'
import { describeParty } from './words'
import { cx } from '../../../../lib/cx'
import { useTabLink } from './record'

const CHECK_TABS = { crew: 'crew', documents: 'documents', balance: 'payments' }

/**
 * Overview tab: the trip, what still stands between it and the dock, and — for
 * a quote — the offer as the customer sees it.
 *
 * @param {import('./types').TabProps} props
 */
export function OverviewTab({ booking, view, state }) {
  const tz = booking.timezone
  const tabLink = useTabLink(booking.id)
  const today = state.workspace.today
  const minutes = Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000)
  // A booking a widget made names the widget, and keeps the guest's answers to its questions.
  const widget = booking.api?.widgetId ? state.widgets.find((w) => w.id === booking.api.widgetId) : null
  const channel = booking.api?.widgetId ? `Booking widget${widget ? ` · ${widget.name}` : ''}` : view.channelLabel
  const answers = /** @type {{ question: string, answer: string }[]} */ (booking.api?.answers ?? [])

  return (
    <>
      {isLive(booking) && (
        <Panel>
          <PanelHead
            title="Before departure"
            sub={view.ready ? 'Everything is in place for check-in.' : 'What still stands between this trip and check-in.'}
            action={view.ready ? <StatusBadge status="Ready for check-in" /> : undefined}
          />
          <ul className="grid grid-cols-3 max-[920px]:grid-cols-1">
            {view.checks.map((check) => (
              <li key={check.id} className="border-line-soft/70 not-last:border-r max-[920px]:not-last:border-r-0 max-[920px]:not-last:border-b">
                <Link
                  {...tabLink(CHECK_TABS[/** @type {keyof typeof CHECK_TABS} */ (check.id)])}
                  className="flex h-full items-start gap-3 px-6 py-5 transition-colors hover:bg-row-hover"
                >
                  <span
                    className={cx(
                      'grid size-8 shrink-0 place-items-center rounded-full',
                      check.ok ? 'bg-status-default-bg text-status-default-fg' : 'bg-status-warning-bg text-status-warning-fg',
                    )}
                  >
                    <Icon name={check.ok ? 'check' : 'warning'} size={16} />
                  </span>
                  <span>
                    <span className="block text-xs text-muted">{{ crew: 'Crew', documents: 'Documents', balance: 'Balance' }[check.id]}</span>
                    <span className="mt-0.5 block text-sm font-medium">{check.label}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {booking.quote && isQuote(booking) && <QuotePanel booking={booking} view={view} state={state} />}

      <Panel>
        <PanelHead title="Trip" />
        <PanelBody>
          <DetailList
            items={[
              {
                label: 'Experience',
                value: view.experience?.name,
                hint: [view.variantLabel, formatDuration(minutes), view.experience?.mode === 'shared' ? 'Shared, per seat' : 'Private, whole vessel']
                  .filter(Boolean)
                  .join(' · '),
              },
              { label: 'Yacht', value: view.yacht?.name, hint: `${view.yacht?.model} · up to ${view.yacht?.capacity} guests` },
              booking.api?.timeKnown === false
                ? { label: 'Departs', value: formatCalendarDate(view.date, 'weekday'), hint: 'Time to agree — it’s set when the quote is booked' }
                : { label: 'Departs', value: formatDateTime(booking.starts_at, tz), hint: relativeDay(view.date, today) },
              ...(booking.api?.timeKnown === false
                ? []
                : [{ label: 'Returns', value: `${formatTime(booking.ends_at, tz)} ${zoneLabel(booking.ends_at, tz)}`, hint: formatDate(booking.ends_at, tz, 'weekday') }]),
              { label: 'Departure point', value: view.departurePoint },
              // Connected, a booking counts its party and keeps its own copy of the lead guest's details.
              { label: 'Party', value: booking.api ? `${booking.guests.length} guest${booking.guests.length === 1 ? '' : 's'}` : describeParty(booking.party) },
              { label: 'Lead guest', value: (booking.api ? booking.contact?.name : view.customer?.name) || '—', hint: (booking.api ? booking.contact?.email : view.customer?.email) ?? undefined },
              { label: 'Phone', value: (booking.api ? booking.contact?.phone : view.customer?.phone) ?? '—' },
              { label: 'Booked', value: formatDateTime(booking.bookedAt, tz, 'medium'), hint: channel },
            ]}
          />
          {booking.addons.length > 0 && (
            <div className="mt-6 border-t border-dashed border-hairline pt-5">
              <p className="text-xs text-muted">Add-ons</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {booking.addons.map((a) => {
                  const addon = state.addons.find((x) => x.id === a.addonId)
                  return (
                    <li key={a.addonId} className="rounded-full bg-accent-wash px-3 py-1 text-xs text-tab-selected-fg">
                      {addon?.name}
                      {a.quantity > 1 && ` × ${a.quantity}`}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </PanelBody>
      </Panel>

      {booking.notes && (
        <Panel>
          <PanelHead title="Notes & special requests" />
          <PanelBody className="text-sm leading-relaxed text-ink-soft">{booking.notes}</PanelBody>
        </Panel>
      )}

      {answers.length > 0 && (
        <Panel>
          <PanelHead title="Guest’s answers" sub={`What they told ${widget ? `the ${widget.name} widget` : 'the booking widget'}, as it asked then.`} />
          <PanelBody>
            <dl className="grid gap-4">
              {answers.map((a, i) => (
                <div key={`${a.question}-${i}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4 border-b border-dashed border-hairline/70 pb-4 last:border-0 last:pb-0 max-[600px]:grid-cols-1 max-[600px]:gap-1">
                  <dt className="text-[13px] text-muted">{a.question}</dt>
                  <dd className="text-sm">{a.answer}</dd>
                </div>
              ))}
            </dl>
          </PanelBody>
        </Panel>
      )}

      <Panel>
        <PanelHead
          title="Terms"
          sub={
            isQuote(booking)
              ? booking.api
                ? 'The terms the booking service priced this quote under.'
                : 'The terms this quote will be booked under, as the library stands today.'
              : 'Snapshotted at confirmation — refunds always use these terms.'
          }
        />
        <PanelBody>
          <PolicySummary terms={isQuote(booking) && !booking.api ? termsFor(state, booking.yachtId, booking.experienceId) : booking.terms} snapshot={!isQuote(booking) || Boolean(booking.api)} />
        </PanelBody>
      </Panel>
    </>
  )
}

/**
 * The quote as it stands: its state, version, expiry and the price the
 * customer will see, split into what they pay now and later.
 *
 * @param {Pick<import('./types').TabProps, 'booking' | 'view' | 'state'>} props
 */
function QuotePanel({ booking, view, state }) {
  const q = booking.quote
  const today = state.workspace.today
  if (booking.api) return <ApiQuotePanel booking={booking} state={state} />
  const split = paymentSchedule({
    total: booking.price.total,
    deposit: termsFor(state, booking.yachtId, booking.experienceId).deposit,
    bookedOn: today,
    departureDate: view.date,
  })

  return (
    <Panel>
      <PanelHead
        title={`Quote · version ${q.version}`}
        sub={
          q.sentAt
            ? `Sent ${formatDateTime(q.sentAt, booking.timezone, 'medium')} · expires ${formatCalendarDate(q.expiresOn, 'medium')} (${relativeDay(q.expiresOn, today)})`
            : `Not sent yet · will expire ${formatCalendarDate(q.expiresOn, 'medium')}`
        }
      />
      <PanelBody>
        <PriceBreakdown
          lines={booking.price.lines}
          total={booking.price.total}
          split={split.map((s) => ({ label: s.label, due_date: s.due_date, amount: s.amount }))}
          caption={
            q.supersedes
              ? `Supersedes ${q.supersedes}. Availability and price are rechecked when the customer accepts.`
              : 'Availability and price are rechecked when the customer accepts. The schedule is written at acceptance.'
          }
        />
      </PanelBody>
    </Panel>
  )
}

/**
 * A quote the booking service priced: the price as it'll be booked, what's
 * due with the booking and by when the rest, and how long it stands.
 *
 * @param {Pick<import('./types').TabProps, 'booking' | 'state'>} props
 */
function ApiQuotePanel({ booking, state }) {
  const q = booking.quote
  const today = state.workspace.today
  const currency = booking.price.total.currency
  const deposit = booking.api?.deposit ?? 0
  const total = booking.price.total.amount_cents
  const split =
    deposit > 0 && deposit < total
      ? [
          { label: 'Deposit', due_date: today, amount: money(deposit, currency) },
          { label: 'Balance', due_date: booking.api?.balanceDueOn ?? today, amount: money(total - deposit, currency) },
        ]
      : [{ label: 'Full payment', due_date: today, amount: booking.price.total }]
  const expires = q.state === 'accepted' ? '' : `${q.state === 'expired' || q.expiresOn < today ? 'Expired' : 'Valid until'} ${formatDateTime(booking.api?.expiresAt ?? q.expiresOn, booking.timezone, 'medium')}`
  return (
    <Panel>
      <PanelHead title="Quote" sub={[`Priced ${formatDateTime(booking.bookedAt, booking.timezone, 'medium')}`, expires].filter(Boolean).join(' · ')} />
      <PanelBody>
        <PriceBreakdown
          lines={booking.price.lines}
          total={booking.price.total}
          split={split}
          caption={`${booking.api?.explain?.rate_card_name ? `Priced on ${booking.api.explain.rate_card_name}. ` : ''}Nothing is held. The booking service checks the price still stands when it’s booked.`}
        />
      </PanelBody>
    </Panel>
  )
}
