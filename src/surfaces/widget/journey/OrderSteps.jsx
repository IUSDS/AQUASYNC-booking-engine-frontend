import { useState } from 'react'
import { Icon } from '../../../ui/Icon'
import { cx } from '../../../lib/cx'
import { cash, when } from './format'
import { BOOKING_STATUS, ORDER_STATUS } from './order'
import { Action, Problem, StepHead } from './ui'

/**
 * The end of a widget once the cart checks out (the backend's checkout
 * Step 2): the agreements to accept, the request to book, and the order it
 * becomes — every trip booked on hold, nothing charged. The team confirms
 * each trip, the guest signs what they didn't accept here, and payment is
 * arranged by the operator until online payment exists.
 *
 * @typedef {import('./order').Order} Order
 * @typedef {import('./order').Agreement} Agreement
 */

/**
 * The agreements for the trips in the cart. Each can be accepted here, which
 * signs it with the booking; one left unticked is signed later from a link.
 *
 * @param {{ agreements: Agreement[], accepted: Set<string>, onToggle: (id: string) => void, disabled?: boolean }} props
 */
export function Agreements({ agreements, accepted, onToggle, disabled = false }) {
  if (!agreements.length) return null
  return (
    <section className="rounded-card border border-[#e3e9f2] bg-white p-4" aria-labelledby="terms-heading">
      <h2 id="terms-heading" className="font-semibold">
        Agreements
      </h2>
      <p className="mt-1 text-[13px] text-muted">Accept them now, or sign later from the link we send you. A trip is only confirmed once its agreements are signed.</p>
      <ul className="mt-3 grid gap-3">
        {agreements.map((a) => (
          <li key={a.id} className="rounded-2xl bg-[#f6f9fc] px-4 py-3">
            {a.body && (
              <details className="mb-2 text-[13px]">
                <summary className="cursor-pointer font-medium text-accent">Read the {a.title}</summary>
                <div className="mt-2 max-h-64 overflow-y-auto rounded-xl bg-white px-3.5 py-3 leading-relaxed whitespace-pre-line text-ink-soft">{a.body}</div>
              </details>
            )}
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={accepted.has(a.id)} onChange={() => onToggle(a.id)} disabled={disabled} className="mt-0.5 size-[18px] accent-accent" />
              <span>I have read and accept the {a.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The order: its reference, each trip with where it stands, what happens
 * next, and the money — with nothing called paid or confirmed that isn't.
 *
 * @param {{ order: Order, title?: string, onBack?: (() => void) | null, onAnother?: () => void, children?: import('react').ReactNode }} props
 */
export function OrderSummary({ order, title, onBack = null, onAnother, children }) {
  const status = ORDER_STATUS[/** @type {keyof typeof ORDER_STATUS} */ (order.status)] ?? ORDER_STATUS.received
  const c = order.currency
  const owed = order.deposit !== null ? Math.max(order.deposit - order.paid, 0) : null
  const waiting = order.bookings.some((b) => b.status === 'hold' || b.status === 'held')
  const note = order.status === 'cancelled' ? null : [order.paid > 0 ? `${cash(order.paid, c)} paid so far.` : 'Nothing has been charged.', waiting ? 'Your trips are held for you while the team confirms them.' : ''].filter(Boolean).join(' ')
  const steps = order.pending.length ? order.pending : [{ kind: /** @type {const} */ ('confirmation'), message: null, booking: null, available: null, amount: null, documents: [], signUrl: null }]

  return (
    <>
      <StepHead title={title ?? status.title} sub={order.reference ? `Reference ${order.reference} — keep it for any questions about this booking.` : undefined} onBack={onBack} />
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(260px,0.9fr)] items-start gap-6 max-[860px]:grid-cols-1">
        <div className="grid min-w-0 content-start gap-4">
          <ul className="grid gap-3" aria-label="Your trips">
            {order.bookings.map((b) => (
              <li key={b.reference} className="rounded-card border border-[#e3e9f2] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold">{b.title}</h3>
                    <p className="text-[13px] text-muted">{[b.subtitle, b.date && b.time ? when({ date: b.date, time: b.time }) : null, b.durationLabel, b.guests ? `${b.guests} guest${b.guests === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')}</p>
                  </div>
                  {b.total !== null && <span className="shrink-0 font-semibold tabular-nums">{cash(b.total, b.currency)}</span>}
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                  <span className="text-muted">Booking {b.reference}</span>
                  <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', b.status === 'confirmed' ? 'bg-status-active-bg text-status-active-fg' : b.status === 'cancelled' ? 'bg-status-critical-bg text-status-critical-fg' : 'bg-status-warning-bg text-status-warning-fg')}>
                    {BOOKING_STATUS[b.status] ?? b.status}
                  </span>
                </p>
              </li>
            ))}
          </ul>

          <section className="rounded-card border border-[#e3e9f2] bg-white p-4" aria-labelledby="next-heading">
            <h2 id="next-heading" className="font-semibold">
              What happens next
            </h2>
            <ul className="mt-2 grid gap-3 text-sm">
              {steps.map((p, i) => (
                <li key={`${p.kind}-${p.booking ?? i}`} className="flex gap-3">
                  <Icon name={p.kind === 'payment' ? 'money' : p.kind === 'documents' ? 'pencil' : 'clock'} size={16} className="mt-0.5 shrink-0 text-accent" />
                  <div className="min-w-0">{stepWords(p, c, owed)}</div>
                </li>
              ))}
            </ul>
          </section>
          {children}
        </div>

        <aside className="h-fit rounded-card border border-[#e3e9f2] bg-white p-5 shadow-[0_18px_50px_#2846701a]">
          <dl className="grid gap-2 text-sm">
            {order.total !== null && (
              <div className="flex items-baseline justify-between">
                <dt className="font-semibold">Total</dt>
                <dd className="font-display text-[22px] font-[600] tabular-nums">{cash(order.total, c)}</dd>
              </div>
            )}
            {order.deposit !== null && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Deposit due</dt>
                <dd className="tabular-nums">{cash(order.deposit, c)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Paid so far</dt>
              <dd className="tabular-nums">{cash(order.paid, c)}</dd>
            </div>
          </dl>
          {note && <p className="mt-4 rounded-2xl bg-[#f3f7fc] px-4 py-3 text-[13px] leading-relaxed text-ink-soft">{note}</p>}
          {onAnother && (
            <Action kind="quiet" className="mt-4 w-full" onClick={onAnother}>
              Book another trip
            </Action>
          )}
        </aside>
      </div>
    </>
  )
}

/**
 * One step still to come, in the guest's words.
 *
 * @param {import('./order').OrderStep} p
 * @param {string} currency
 * @param {number | null} owed
 */
function stepWords(p, currency, owed) {
  if (p.kind === 'payment') {
    const amount = p.amount ?? owed
    return (
      <>
        <p className="font-medium">Payment</p>
        <p className="text-ink-soft">{p.available === true ? (p.message ?? 'Pay from your order page.') : `Online payment isn’t available yet. The team will tell you how to pay${amount ? ` the ${cash(amount, currency)} deposit` : ''}.`}</p>
      </>
    )
  }
  if (p.kind === 'documents') {
    const docs = p.documents.length ? p.documents : [{ name: 'agreement', status: 'pending', signUrl: p.signUrl }]
    return (
      <>
        <p className="font-medium">Sign{p.booking ? ` for ${p.booking}` : ''}</p>
        <ul className="mt-0.5 grid gap-1">
          {docs.map((d, i) => (
            <li key={`${d.name}-${i}`} className="text-ink-soft">
              {d.signUrl ? (
                <a href={d.signUrl} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                  Sign the {d.name}
                </a>
              ) : (
                <>The {d.name}: we’ll email you a link to sign it.</>
              )}
            </li>
          ))}
        </ul>
      </>
    )
  }
  if (p.kind === 'confirmation') {
    return (
      <>
        <p className="font-medium">Confirmation</p>
        <p className="text-ink-soft">{p.message ?? 'The team checks the yacht and crew for each trip, then confirms it by email.'}</p>
      </>
    )
  }
  return <p className="text-ink-soft">{p.message ?? 'The team will be in touch.'}</p>
}

/**
 * Asking for a new order link: the reference and the email it was booked
 * with. The answer is the same whether or not they match, so it never says
 * whether an order exists.
 *
 * @param {{ api: import('../../../api/widgetPublic').WidgetApi, reference?: string }} props
 */
export function AccessLinkForm({ api, reference: start = '' }) {
  const [reference, setReference] = useState(start)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(/** @type {string | null} */ (null))
  const [error, setError] = useState(/** @type {any} */ (null))
  const control = 'w-full rounded-xl border border-field-line bg-white px-3.5 py-2.5 text-sm focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none'

  if (sent) {
    return (
      <p role="status" className="rounded-2xl bg-status-default-bg px-4 py-3 text-[13px] text-status-default-fg">
        {sent}
      </p>
    )
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const r = await api.accessLink({ reference: reference.trim(), email: email.trim() })
        setBusy(false)
        if (!r.ok) return setError(r)
        setSent(r.data?.message ?? 'If those details match a booking, we have emailed you a link.')
      }}
    >
      <div className="grid grid-cols-2 gap-3 max-[600px]:grid-cols-1">
        <label className="grid gap-1.5 text-[13px] font-medium text-ink-soft">
          Order reference
          <input className={control} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="ORD-…" required />
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium text-ink-soft">
          Email you booked with
          <input className={control} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
      </div>
      <Problem error={error} />
      <div>
        <Action type="submit" busy={busy}>
          Email me a link
        </Action>
      </div>
    </form>
  )
}
