import { useState } from 'react'
import { Icon } from '../../../ui/Icon'
import { formatCalendarDate } from '../../../domain/time'
import { PROBLEM_ACTIONS } from '../../../domain/widgets'
import { cx } from '../../../lib/cx'
import { cash, guestWords, when } from './format'
import { Action, Loading, Photo, Problem, StepHead } from './ui'
import { readAgreements } from './order'
import { Agreements } from './OrderSteps'

/**
 * The end of a widget (Phase 3): the cart — every trip chosen, priced by its
 * quote and added up — then who's booking and their answers, then the
 * checkout, checked again against today's availability and prices, with the
 * agreements to accept. A cart holds nothing: the yacht is only kept when the
 * guest asks to book (OrderSteps.jsx), and nothing is paid online yet.
 */

/**
 * The cart's totals.
 *
 * @param {{ totals: any }} props
 */
function Totals({ totals }) {
  const c = totals.currency
  const b = totals.breakdown
  const p = totals.payment
  return (
    <dl className="grid gap-2 text-sm">
      <Row label={`Trips (${totals.item_count})`} value={cash(b.subtotal_cents, c)} />
      {b.discounts_cents > 0 && <Row label="Discounts" value={`−${cash(b.discounts_cents, c)}`} />}
      {b.gratuity_cents > 0 && <Row label="Gratuity" value={cash(b.gratuity_cents, c)} />}
      {b.taxes_cents > 0 && <Row label="Taxes" value={cash(b.taxes_cents, c)} />}
      <div className="flex items-baseline justify-between border-t border-line pt-2.5">
        <dt className="font-semibold">Total</dt>
        <dd className="font-display text-[22px] font-[600] tabular-nums">{cash(b.total_cents, c)}</dd>
      </div>
      <div className="mt-1 grid gap-1.5 rounded-2xl bg-[#f3f7fc] px-4 py-3 text-[13px]">
        <Row label="Due when you book" value={cash(p.deposit_due_now_cents, c)} strong />
        {p.balance_cents > 0 && <Row label={`Balance${p.balance_due_on ? `, from ${formatCalendarDate(p.balance_due_on, 'medium')}` : ''}`} value={cash(p.balance_cents, c)} />}
      </div>
    </dl>
  )
}

/** @param {{ label: string, value: string, strong?: boolean }} props */
function Row({ label, value, strong = false }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className={strong ? '' : 'text-muted'}>{label}</dt>
      <dd className={cx('tabular-nums', strong && 'font-semibold')}>{value}</dd>
    </div>
  )
}

/**
 * One trip in the cart: the yacht, when, who, the extras and the pickup,
 * its price — and what can be done about it.
 *
 * @param {{ item: any, actions?: import('react').ReactNode, problems?: any[] }} props
 */
function CartItem({ item, actions, problems = [] }) {
  return (
    <li className={cx('flex gap-4 rounded-card border bg-white p-4 max-[600px]:flex-col', problems.length ? 'border-[#ecc6c3]' : 'border-[#e3e9f2]')}>
      <div className="h-24 w-36 shrink-0 overflow-hidden rounded-2xl bg-[#dfe8f4] max-[600px]:h-36 max-[600px]:w-full">
        <Photo image={item.offering.image} className="size-full" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold">{item.offering.title}</h3>
            <p className="text-[13px] text-muted">{[item.offering.subtitle, when(item.departure), item.departure.duration_label].filter(Boolean).join(' · ')}</p>
          </div>
          <p className="shrink-0 text-right">
            <span className="block font-semibold tabular-nums">{cash(item.pricing.breakdown.total_cents, item.pricing.currency)}</span>
            <span className="text-xs text-muted">{cash(item.pricing.payment.deposit_due_now_cents, item.pricing.currency)} due now</span>
          </p>
        </div>
        <p className="mt-1.5 text-[13px] text-ink-soft">
          {guestWords(item.guests)}
          {item.add_ons?.length > 0 && ` · ${item.add_ons.map((/** @type {any} */ a) => `${a.quantity > 1 ? `${a.quantity} × ` : ''}${a.name ?? 'Extra'}`).join(', ')}`}
          {item.pickup && ` · pickup at ${item.pickup.name}`}
        </p>
        {item.cancellation_policy?.summary && <p className="mt-1 text-xs text-muted">{item.cancellation_policy.summary}</p>}
        {problems.map((/** @type {any} */ p) => (
          <p key={p.code} className="mt-2 flex items-start gap-1.5 text-[13px] text-status-critical-fg">
            <Icon name="warning" size={14} className="mt-0.5" />
            {p.message}
            {p.code === 'PRICE_CHANGED' && p.current_total_cents !== undefined && ` It’s now ${cash(p.current_total_cents, item.pricing.currency)}.`}
          </p>
        ))}
        {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </li>
  )
}

/**
 * The cart: each trip with Change and Remove, the totals, another trip, or
 * on to the guest's details.
 *
 * @param {{ cart: any | null, busy: string | null, error: { error: string } | null, onChange: (item: any) => void, onRemove: (item: any) => void, onMore: () => void, onContinue: () => void, onBack: (() => void) | null }} props
 */
export function CartStep({ cart, busy, error, onChange, onRemove, onMore, onContinue, onBack }) {
  const items = cart?.items ?? []
  return (
    <>
      <StepHead title="Your cart" sub={cart ? `Kept until ${new Date(cart.expires_at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })} — nothing is held until you book.` : undefined} onBack={onBack} />
      <Problem error={error} className="mb-4" />
      {items.length ? (
        <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(260px,0.9fr)] items-start gap-6 max-[860px]:grid-cols-1">
          <ul className="grid min-w-0 content-start gap-3">
            {items.map((/** @type {any} */ item) => (
              <CartItem
                key={item.item_id}
                item={item}
                actions={
                  <>
                    <Action kind="quiet" className="px-3.5 py-2 text-[13px]" onClick={() => onChange(item)} disabled={Boolean(busy)}>
                      Change
                    </Action>
                    <Action kind="quiet" className="px-3.5 py-2 text-[13px]" busy={busy === item.item_id} onClick={() => onRemove(item)} disabled={Boolean(busy)}>
                      Remove
                    </Action>
                  </>
                }
              />
            ))}
          </ul>
          <aside className="h-fit rounded-card border border-[#e3e9f2] bg-white p-5 shadow-[0_18px_50px_#2846701a]">
            <Totals totals={cart.totals} />
            <Action className="mt-5 w-full" onClick={onContinue} arrow disabled={Boolean(busy)}>
              Continue
            </Action>
            {items.length < (cart.max_items ?? 10) && (
              <Action kind="quiet" className="mt-2.5 w-full" onClick={onMore}>
                Add another trip
              </Action>
            )}
          </aside>
        </div>
      ) : (
        <div className="rounded-card bg-white/90 px-6 py-14 text-center">
          <p className="text-sm text-muted">Your cart is empty.</p>
          <Action className="mt-4" onClick={onMore}>
            Find a trip
          </Action>
        </div>
      )}
    </>
  )
}

/**
 * Who's booking — name, email, phone, the marketing opt-in (never ticked for
 * them) — and the operator's own questions.
 *
 * @param {{ cart: any, busy: boolean, error: any | null, onSave: (details: import('../../../api/widgetPublic').CustomerDetails) => void, onBack: (() => void) | null }} props
 */
export function CustomerStep({ cart, busy, error, onSave, onBack }) {
  const had = cart?.customer
  const [name, setName] = useState(had?.full_name ?? '')
  const [email, setEmail] = useState(had?.email ?? '')
  const [phone, setPhone] = useState(had?.phone ?? '')
  const [consent, setConsent] = useState(Boolean(had?.marketing_consent))
  const [answers, setAnswers] = useState(/** @type {Record<string, any>} */ (had?.answers ?? {}))
  const questions = cart?.questions ?? []
  const wrong = /** @type {string | undefined} */ (error?.problem?.field ?? (error?.fields ? Object.keys(error.fields)[0] : undefined))
  const control = 'w-full rounded-xl border border-field-line bg-white px-3.5 py-2.5 text-sm focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none aria-invalid:border-status-critical-fg'

  /** @param {string} label @param {string} name The API's name for it. @param {import('react').ReactNode} input @param {string} [hint] */
  const field = (label, name, input, hint) => (
    <label className="grid gap-1.5 text-[13px] font-medium text-ink-soft">
      {label}
      {input}
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
      {wrong === name && <span className="text-xs font-medium text-status-critical-fg">{error?.fields?.[name] ?? error?.error}</span>}
    </label>
  )

  return (
    <>
      <StepHead title="Who’s booking?" sub="The team uses these to confirm your trip and reach you about the day." onBack={onBack} />
      <form
        className="grid max-w-2xl gap-4 rounded-card bg-white/90 p-6 shadow-[0_18px_50px_#2846701a] max-[600px]:p-4"
        onSubmit={(e) => {
          e.preventDefault()
          onSave({ full_name: name.trim(), email: email.trim(), phone: phone.trim(), marketing_consent: consent, answers: Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== '' && v !== undefined)) })
        }}
      >
        {field('Full name', 'full_name', <input className={control} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} aria-invalid={wrong === 'full_name' || undefined} />)}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {field('Email', 'email', <input className={control} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required aria-invalid={wrong === 'email' || undefined} />)}
          {field('Phone', 'phone', <input className={control} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required aria-invalid={wrong === 'phone' || undefined} />, 'In case we need you on the day.')}
        </div>

        {questions.map((/** @type {any} */ q) => {
          const key = `answers.${q.id}`
          const value = answers[q.id] ?? (q.type === 'checkbox' ? false : '')
          const set = (/** @type {any} */ v) => setAnswers((a) => ({ ...a, [q.id]: v }))
          const label = `${q.label}${q.required ? '' : ' (optional)'}`
          if (q.type === 'checkbox') {
            return (
              <label key={q.id} className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} className="mt-0.5 size-[18px] accent-accent" required={q.required} />
                <span>
                  {label}
                  {q.help_text && <span className="block text-xs text-muted">{q.help_text}</span>}
                  {wrong === key && <span className="block text-xs text-status-critical-fg">{error?.error}</span>}
                </span>
              </label>
            )
          }
          const input =
            q.type === 'select' ? (
              <select className={control} value={value} onChange={(e) => set(e.target.value)} required={q.required} aria-invalid={wrong === key || undefined}>
                <option value="">Choose…</option>
                {q.options.map((/** @type {string} */ o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : q.type === 'textarea' ? (
              <textarea className={control} rows={3} value={value} maxLength={2000} onChange={(e) => set(e.target.value)} required={q.required} aria-invalid={wrong === key || undefined} />
            ) : (
              <input
                className={control}
                type={{ number: 'number', email: 'email', phone: 'tel', date: 'date' }[/** @type {string} */ (q.type)] ?? 'text'}
                value={value}
                maxLength={300}
                onChange={(e) => set(q.type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
                required={q.required}
                aria-invalid={wrong === key || undefined}
              />
            )
          return <div key={q.id}>{field(label, key, input, q.help_text ?? undefined)}</div>
        })}

        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-[18px] accent-accent" />
          <span>
            Send me offers and news
            <span className="block text-xs text-muted">Optional — you can unsubscribe at any time.</span>
          </span>
        </label>

        {error && !wrong && <Problem error={error} />}
        <div className="flex justify-end border-t border-line pt-4">
          <Action type="submit" busy={busy} arrow>
            Review and check out
          </Action>
        </div>
      </form>
    </>
  )
}

/**
 * The checkout, checked now: every trip run through today's availability and
 * prices again, the cart's own rules, and the guest's details. Each problem
 * says what to do; when there are none, the guest accepts the agreements they
 * want to and asks to book — every trip is then booked on hold, nothing paid.
 *
 * @param {{
 *   checkout: { loading: boolean, data: any, error: any, reload: () => void },
 *   busy: string | null,
 *   message: string | null,
 *   error: { error: string } | null,
 *   accepted: Set<string>,
 *   onToggle: (id: string) => void,
 *   onOrder: ((agreements: string[]) => void) | null,
 *   onProblem: (problem: any, item: any | null) => void,
 *   onEditDetails: () => void,
 *   onMore: () => void,
 *   onBack: (() => void) | null,
 * }} props
 */
export function CheckoutStep({ checkout, busy, message, error, accepted, onToggle, onOrder, onProblem, onEditDetails, onMore, onBack }) {
  if (checkout.error) return <Problem error={checkout.error} onRetry={checkout.reload} />
  if (!checkout.data) return <Loading label="Checking availability and prices…" />
  const c = checkout.data
  const v = c.validation
  const general = v.problems.filter((/** @type {any} */ p) => p.scope !== 'item')
  const terms = readAgreements(c)

  return (
    <>
      <StepHead title={v.ready ? 'Ready to book' : 'Almost there'} sub={`Checked ${new Date(v.checked_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} against today’s availability and prices.`} onBack={onBack} />
      {message && (
        <p role="status" className="mb-4 rounded-2xl bg-status-default-bg px-4 py-3 text-[13px] text-status-default-fg">
          {message}
        </p>
      )}
      <Problem error={error} className="mb-4" />
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(260px,0.9fr)] items-start gap-6 max-[860px]:grid-cols-1">
        <div className="grid min-w-0 content-start gap-4">
          <ul className="grid gap-3">
            {c.items.map((/** @type {any} */ item) => (
              <CartItem
                key={item.item_id}
                item={item}
                problems={item.validity?.problems ?? []}
                actions={(item.validity?.problems ?? []).map((/** @type {any} */ p) => (
                  <Action key={p.code} kind={p.action === 'remove' ? 'quiet' : 'primary'} className="px-3.5 py-2 text-[13px]" busy={busy === item.item_id} disabled={Boolean(busy)} onClick={() => onProblem(p, item)}>
                    {PROBLEM_ACTIONS[/** @type {keyof typeof PROBLEM_ACTIONS} */ (p.action)] ?? 'Change it'}
                  </Action>
                ))}
              />
            ))}
          </ul>
          {general.map((/** @type {any} */ p) => (
            <div key={p.code} role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-status-warning-bg px-4 py-3 text-[13px] text-status-warning-fg">
              <span>{p.message}</span>
              {p.scope === 'customer' && (
                <Action kind="quiet" className="px-3.5 py-2 text-[13px]" onClick={onEditDetails}>
                  Add your details
                </Action>
              )}
              {p.code === 'CART_EMPTY' && (
                <Action kind="quiet" className="px-3.5 py-2 text-[13px]" onClick={onMore}>
                  Find a trip
                </Action>
              )}
            </div>
          ))}
          {c.customer && (
            <section className="rounded-card border border-[#e3e9f2] bg-white p-4 text-sm" aria-labelledby="who-heading">
              <div className="flex items-center justify-between gap-3">
                <h2 id="who-heading" className="font-semibold">
                  Booking for
                </h2>
                <button type="button" onClick={onEditDetails} className="text-[13px] font-medium text-accent hover:underline">
                  Edit
                </button>
              </div>
              <p className="mt-1 text-ink-soft">
                {c.customer.full_name} · {c.customer.email} · {c.customer.phone}
              </p>
            </section>
          )}
          {v.ready && <Agreements agreements={terms} accepted={accepted} onToggle={onToggle} disabled={busy === 'order'} />}
        </div>

        <aside className="h-fit rounded-card border border-[#e3e9f2] bg-white p-5 shadow-[0_18px_50px_#2846701a]">
          {c.items.length > 0 && <Totals totals={c.totals} />}
          {v.ready ? (
            <>
              <div className="mt-5 rounded-2xl bg-status-default-bg px-4 py-3.5 text-[13px] text-status-default-fg">
                <p className="flex items-center gap-2 font-semibold">
                  <Icon name="check" size={16} />
                  Everything checks out
                </p>
                <p className="mt-1 leading-relaxed">
                  Your {c.items.length === 1 ? 'trip is' : 'trips are'} held for you when you ask to book. Nothing is charged now: the team confirms each trip and tells you how to pay the {cash(c.totals.payment.deposit_due_now_cents, c.totals.currency)} deposit.
                </p>
              </div>
              {onOrder ? (
                <Action className="mt-4 w-full" busy={busy === 'order'} disabled={Boolean(busy)} onClick={() => onOrder(terms.filter((a) => accepted.has(a.id)).map((a) => a.id))} arrow>
                  Request to book
                </Action>
              ) : (
                <p className="mt-4 text-[13px] text-muted">This is a preview: a guest asks to book here. Nothing is booked from the preview.</p>
              )}
            </>
          ) : (
            <p className="mt-5 text-[13px] text-muted">Sort out the {v.problems.length === 1 ? 'item' : `${v.problems.length} items`} above and check again.</p>
          )}
          <Action kind="quiet" className="mt-2.5 w-full" onClick={checkout.reload} disabled={Boolean(busy)}>
            Check again
          </Action>
        </aside>
      </div>
    </>
  )
}
