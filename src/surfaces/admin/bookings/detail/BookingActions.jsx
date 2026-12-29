import { useNavigate } from 'react-router-dom'
import { Panel } from '../../../../ui/Panel'
import { Icon } from '../../../../ui/Icon'
import { formatMoney } from '../../../../domain/money'
import { daysBeforeDeparture, isClosed, isLive, isQuote } from '../../../../domain/bookings'
import { relativeDay } from '../../../../domain/time'
import { useToast } from '../../../../hooks/useToast'
import { resendDocuments, sendQuote } from '../../../../api/bookings'
import { CONNECTED, canStore } from '../../../../api/source'
import { requoteLink } from '../trip'
import { cx } from '../../../../lib/cx'
import { dockPermissions } from '../../daysheet/permissions'

/**
 * The actions panel: the booking's money at a glance, then everything that can
 * be done to it from its current state — and nothing that can't (PRD §11.3
 * Screen 20 "Actions"). Consequential actions open a dialog that previews the
 * outcome; none of them act on a single click.
 *
 * For a quote, the same panel hosts the quote composer's actions (v2.1).
 *
 * @param {import('./types').TabProps} props
 */
export function BookingActions({ booking, view, state, perms, open }) {
  const toast = useToast()
  const navigate = useNavigate()
  const today = state.workspace.today
  const days = daysBeforeDeparture(booking, today)
  // The dock's screens exist only while Dock mode is on (Settings · Plan & modules).
  // Connected, the dock's screens wait for the booking service (integration/PENDING.md).
  const dock = CONNECTED || state.workspace.modules?.dock === false ? { checkIn: false, manifest: false } : dockPermissions(state.session.role)

  /** @type {{ key: string, label: string, icon: import('../../../../ui/Icon').IconName, onClick: () => void, tone?: 'danger'|'primary' }[]} */
  const actions = []

  if (isQuote(booking) && perms.quote && CONNECTED) {
    // The booking service prices a quote once; a new price is a new quote.
    const q = booking.quote
    const expired = q?.state === 'expired' || (q?.state === 'open' && q.expiresOn < today)
    if (q?.state === 'open' && !expired) {
      actions.push({ key: 'convert', label: 'Book this quote', icon: 'check', tone: 'primary', onClick: () => open('convert') })
    }
    if (q?.state !== 'accepted') {
      actions.push({ key: 'requote', label: expired ? 'Price it again' : 'New quote from this', icon: 'book', tone: expired ? 'primary' : undefined, onClick: () => navigate(requoteLink(booking)) })
    }
  }

  if (isQuote(booking) && perms.quote && !CONNECTED) {
    const q = booking.quote
    const expired = q && (q.state === 'expired' || q.expiresOn < today)
    if (q?.state === 'draft' || q?.state === 'sent') {
      actions.push({ key: 'compose', label: q.state === 'sent' ? 'Revise quote' : 'Edit quote', icon: 'book', onClick: () => open('quote') })
    }
    if (expired) actions.push({ key: 'requote', label: 'Re-quote', icon: 'book', onClick: () => open('quote'), tone: 'primary' })
    if (!expired && (q?.state === 'draft' || q?.state === 'sent')) {
      actions.push({
        key: 'send',
        label: q.state === 'sent' ? 'Resend quote' : 'Send quote',
        icon: 'arrow',
        tone: q.state === 'draft' ? 'primary' : undefined,
        onClick: () => {
          const result = sendQuote(booking.id)
          toast(result.ok ? `Quote ${q.state === 'sent' ? 're-sent' : 'sent'} to ${view.customer?.email}` : result.error)
        },
      })
      actions.push({
        key: 'link',
        label: 'Copy customer link',
        icon: 'download',
        onClick: async () => {
          const url = `${location.origin}/quote/${booking.id}`
          try {
            await navigator.clipboard.writeText(url)
            toast('Signed quote link copied')
          } catch {
            toast(url)
          }
        },
      })
      actions.push({ key: 'convert', label: 'Convert to booking', icon: 'check', onClick: () => open('convert'), tone: q.state === 'sent' ? 'primary' : undefined })
    }
  }

  // On the day, the dock's screens are one step away.
  if (days === 0 && (booking.status === 'confirmed' || booking.status === 'checked_in') && dock.checkIn) {
    actions.push({
      key: 'checkin',
      label: booking.status === 'confirmed' ? 'Check in at the dock' : 'Check-in details',
      icon: 'check',
      onClick: () => navigate(`/day-sheet/check-in/${booking.id}`),
    })
  }
  if (days <= 0 && ['confirmed', 'checked_in', 'in_progress', 'completed'].includes(booking.status) && dock.manifest) {
    actions.push({ key: 'manifest', label: 'Passenger manifest', icon: 'book', onClick: () => navigate(`/day-sheet/manifest/${booking.id}`) })
  }

  if (CONNECTED && booking.api?.kind === 'booking' && perms.operate) {
    if (booking.status === 'held') actions.push({ key: 'confirm', label: 'Confirm booking', icon: 'check', tone: 'primary', onClick: () => open('confirm') })
    if (booking.status === 'confirmed' && days <= 0) actions.push({ key: 'depart', label: 'Mark departed', icon: 'ship', onClick: () => open('depart') })
    if ((booking.status === 'confirmed' || booking.status === 'in_progress') && days <= 0) {
      actions.push({ key: 'complete', label: 'Mark completed', icon: 'check', onClick: () => open('complete') })
    }
    if (isLive(booking)) {
      actions.push({ key: 'details', label: 'Guest details & notes', icon: 'person', onClick: () => open('details') })
      actions.push({ key: 'prices', label: 'Change the price', icon: 'money', onClick: () => open('prices') })
    }
  }

  if (booking.api?.kind === 'booking' && booking.cancellation && booking.api.money.paid > 0 && perms.recordPayment) {
    actions.push({ key: 'refund', label: 'Record a refund', icon: 'money', onClick: () => open('refund') })
  }

  if (isLive(booking)) {
    if (perms.recordPayment && view.outstanding.amount_cents > 0 && canStore('payments')) {
      actions.push({ key: 'payment', label: 'Record payment', icon: 'money', onClick: () => open('payment'), tone: 'primary' })
    }
    if (perms.operate) {
      if (!view.documentsComplete && !CONNECTED) {
        actions.push({
          key: 'documents',
          label: 'Resend documents',
          icon: 'book',
          onClick: () => {
            resendDocuments(booking.id)
            toast(`Documents re-sent to ${view.customer?.email}`)
          },
        })
      }
      if (canStore('reschedule')) {
        actions.push({ key: 'party', label: 'Change party size', icon: 'users', onClick: () => open('party') })
        actions.push({ key: 'rebook', label: 'Rebook or reschedule', icon: 'calendar', onClick: () => open('rebook') })
      }
      if (days <= 0 && (booking.status === 'confirmed' || booking.status === 'checked_in') && canStore('noShow')) actions.push({ key: 'noshow', label: 'Mark no-show', icon: 'close', onClick: () => open('noshow'), tone: 'danger' })
      actions.push({ key: 'cancel', label: 'Cancel booking', icon: 'warning', onClick: () => open('cancel'), tone: 'danger' })
    }
  }

  return (
    <aside className="grid gap-5 max-[1100px]:order-first max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1" aria-label="Booking summary and actions">
      <Panel className="mb-0 p-5">
        <dl className="grid gap-3 text-sm">
          <Row label="Total" value={formatMoney(view.total, { cents: true })} strong />
          {!isQuote(booking) && <Row label="Paid" value={formatMoney(view.paid, { cents: true })} />}
          {isLive(booking) && (
            <Row
              label="Outstanding"
              value={formatMoney(view.outstanding, { cents: true })}
              alert={view.paymentLabel === 'Balance overdue'}
            />
          )}
          <div className="border-t border-dashed border-hairline pt-3">
            <Row label="Departure" value={relativeDay(view.date, today)} />
          </div>
          {booking.quote && isQuote(booking) && (
            <Row label="Quote expires" value={relativeDay(booking.quote.expiresOn, today)} alert={booking.quote.expiresOn < today} />
          )}
        </dl>
      </Panel>

      <Panel className="mb-0 p-3">
        {actions.length ? (
          <ul className="grid gap-1">
            {actions.map((a) => (
              <li key={a.key}>
                <button
                  type="button"
                  onClick={a.onClick}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left text-[13px] font-medium transition-colors',
                    a.tone === 'primary' && 'bg-accent text-white hover:bg-accent-strong',
                    a.tone === 'danger' && 'text-status-critical-fg hover:bg-status-critical-bg',
                    !a.tone && 'text-ink-soft hover:bg-accent-wash',
                  )}
                >
                  <Icon name={a.icon} size={17} />
                  {a.label}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-2.5 text-[13px] leading-relaxed text-muted">
            {isClosed(booking)
              ? 'This booking is closed. Its history, payments and documents are kept as they were.'
              : 'Your role can view this booking but not change it.'}
          </p>
        )}
      </Panel>
    </aside>
  )
}

/** @param {{ label: string, value: string, strong?: boolean, alert?: boolean }} props */
function Row({ label, value, strong, alert }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd
        className={cx(
          'tabular-nums first-letter:uppercase',
          strong && 'font-display text-[19px] font-medium tracking-[-0.3px]',
          alert && 'font-semibold text-status-critical-fg',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
