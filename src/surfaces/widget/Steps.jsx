import { useState } from 'react'
import { Field, Input, Select, Textarea } from '../../ui/Field'
import { Icon } from '../../ui/Icon'
import { PriceBreakdown } from '../../components/PriceBreakdown'
import { PolicySummary } from '../../components/PolicySummary'
import { addonPriceLabel } from '../../domain/addons'
import { formatMoney } from '../../domain/money'
import { addDays, formatCalendarDate, formatDateTime, zoneLabel } from '../../domain/time'
import { cx } from '../../lib/cx'
import { DECLINED_CARD } from '../../api/checkout'
import { Counter, MonthCalendar, PartyPicker, StepPanel } from './parts'
import { departuresOn, missingAnswer, monthAvailability, partySize, partyWords } from './checkout'

/**
 * @typedef {import('./checkout').CheckoutDraft} Draft
 * @typedef {import('./checkout').CheckoutView} View
 * @typedef {import('../../api/store').WorkspaceState} State
 */

/** Selected / not, for the cards a guest picks from. @param {boolean} on */
const pickable = (on) =>
  cx('rounded-2xl border px-4 py-3.5 text-left transition-colors disabled:cursor-not-allowed', on ? 'border-accent bg-accent-wash/70' : 'border-line bg-white hover:border-accent/50 disabled:hover:border-line')

/**
 * Date & party (PRD §8.2 Screen 3): a month with the days that have a
 * departure this party could take, then that day's departures — the real
 * computed time (a sunset cruise moves with the sunset), seats left or the
 * whole yacht, the price, and for one that can't be booked, why.
 *
 * @param {{ state: State, draft: Draft, view: View, holdId: string | null, onChange: (p: Partial<Draft>) => void, onBack: () => void, onNext: () => void }} props
 */
export function DateStep({ state, draft, view: v, holdId, onChange, onBack, onNext }) {
  const offering = v.offering
  if (!offering || !v.yacht || !v.experience) return null
  const guests = partySize(draft.party)
  const today = state.workspace.today
  const days = monthAvailability(state, { offeringId: offering.id, month: draft.month, guests, holdId: holdId ?? undefined })
  const departures = draft.date ? departuresOn(state, { offeringId: offering.id, date: draft.date, guests, holdId: holdId ?? undefined }) : []
  const lastMonth = addDays(today, v.experience.bookingWindowDays).slice(0, 7)
  const zone = zoneLabel(`${draft.date || today}T12:00:00Z`, v.yacht.timezone)
  const chosen = departures.find((d) => d.id === draft.slotId) ?? null
  const basis = v.experience.basis === 'per_charter' ? 'per charter' : 'per person'

  return (
    <StepPanel
      title="Choose your departure"
      sub={`Times are in ${zone} — ${v.yacht.timezone.replace('_', ' ')}, where the boat leaves from.`}
      onBack={onBack}
      next={{ label: 'Continue', onClick: onNext, disabled: !chosen?.ok }}
      error={chosen && !chosen.ok ? chosen.reason : null}
    >
      <MonthCalendar
        month={draft.month}
        today={today}
        days={days}
        selected={draft.date}
        lastMonth={lastMonth}
        onMonth={(month) => onChange({ month })}
        onSelect={(date) => onChange({ date, slotId: '' })}
      />

      {draft.date && (
        <section aria-labelledby="times" className="mt-6">
          <h3 id="times" className="text-sm font-semibold">
            {formatCalendarDate(draft.date, 'long')}
          </h3>
          {departures.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No departures that day. Pick a day with a dot.</p>
          ) : (
            <div role="radiogroup" aria-label="Departures" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2.5">
              {departures.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={d.id === draft.slotId}
                  disabled={!d.ok}
                  onClick={() => onChange({ slotId: d.id })}
                  className={pickable(d.id === draft.slotId)}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <strong className={cx('font-display text-lg font-medium', !d.ok && 'text-muted')}>{d.timeLabel}</strong>
                    <span className="text-xs text-muted">until {d.endTimeLabel}</span>
                  </span>
                  <span className={cx('mt-1 block text-xs', d.ok ? 'text-ink-soft' : 'text-status-warning-fg')}>
                    {d.ok ? (d.shared ? `${d.seatsLeft} seats left` : 'Private · the whole yacht') : d.reason}
                  </span>
                  {d.ok && d.price && (
                    <span className="mt-1 block text-xs text-muted">
                      from {formatMoney(d.price)} {basis}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="party" className="mt-7 rounded-2xl bg-[#f4f7fb] p-5">
        <h3 id="party" className="mb-3.5 text-sm font-semibold">
          Your party · {partyWords(draft.party)}
        </h3>
        <PartyPicker party={draft.party} max={offering.capacity.value} onChange={(party) => onChange({ party })} />
        <p className="mt-3 text-xs text-muted">
          {v.yacht.name} takes up to {offering.capacity.value} guests on this trip — a limit set by its insurance, so it can’t be stretched.
        </p>
      </section>
    </StepPanel>
  )
}

/**
 * Add-ons and booking questions (PRD §8.2 Screen 4): each extra with its
 * price and what limits it — notice, stock, a longer trip — and the crew's
 * questions, required ones marked. Guided, not a long form.
 *
 * @param {{ view: View, draft: Draft, onChange: (p: Partial<Draft>) => void, onBack: () => void, onNext: () => void }} props
 */
export function OptionsStep({ view: v, draft, onChange, onBack, onNext }) {
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const setQty = (/** @type {string} */ id, /** @type {number} */ n) => onChange({ addons: { ...draft.addons, [id]: n } })
  const setAnswer = (/** @type {string} */ id, /** @type {string} */ value) => onChange({ answers: { ...draft.answers, [id]: value } })

  const next = () => {
    const missing = missingAnswer(v, draft.answers)
    if (missing) return setError(`Answer “${missing.label}” — your crew needs it.`)
    if (!v.availability.ok) return setError(v.availability.message)
    setError(null)
    onNext()
  }

  return (
    <StepPanel title="Make it your day" sub="Optional extras, with clear prices — and a few questions from your crew." onBack={onBack} next={{ label: 'Continue to your price', onClick: next }} error={error ?? (v.availability.ok ? null : v.availability.message)}>
      {v.addonOptions.length > 0 && (
        <ul className="grid gap-2.5">
          {v.addonOptions.map((o) => {
            const off = o.locked || o.soldOut
            return (
              <li key={o.addon.id} className={cx('rounded-2xl border p-4', o.quantity > 0 ? 'border-accent/60 bg-accent-wash/40' : 'border-line bg-white', off && 'opacity-70')}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {o.addon.name} <span className="font-normal text-muted">· {addonPriceLabel(o.addon, o.addon.price)}</span>
                    </p>
                    {o.addon.description && <p className="mt-1 text-xs leading-relaxed text-muted">{o.addon.description}</p>}
                    <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                      {o.required && <span className="rounded-full bg-status-default-bg px-2 py-0.5 text-status-default-fg">Included with this trip</span>}
                      {o.lockedReason && <span className="rounded-full bg-status-warning-bg px-2 py-0.5 text-status-warning-fg">{o.lockedReason}</span>}
                      {o.soldOut && <span className="rounded-full bg-status-warning-bg px-2 py-0.5 text-status-warning-fg">Sold out for this trip</span>}
                      {!o.soldOut && o.left && <span className="rounded-full bg-status-neutral-bg px-2 py-0.5 text-status-neutral-fg">{o.left}</span>}
                      {o.extends && <span className="rounded-full bg-status-active-bg px-2 py-0.5 text-status-active-fg">{o.extends} — your return time moves</span>}
                    </p>
                  </div>
                  {o.most > 1 ? (
                    <div className="shrink-0">
                      <Counter compact label={o.addon.name} value={o.quantity} min={o.required ? 1 : 0} max={o.most} disabled={off} onChange={(n) => setQty(o.addon.id, n)} />
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={off || o.required}
                      aria-pressed={o.quantity > 0}
                      onClick={() => setQty(o.addon.id, o.quantity > 0 ? 0 : 1)}
                      className={cx('shrink-0 rounded-btn px-4 py-2 text-[13px] font-medium transition-colors disabled:cursor-not-allowed', o.quantity > 0 ? 'bg-accent text-white' : 'border border-[#d8e1ee] bg-white hover:bg-accent-wash')}
                    >
                      {o.quantity > 0 ? 'Added' : 'Add'}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {v.questions.length > 0 && (
        <section aria-labelledby="questions" className="mt-7">
          <h3 id="questions" className="text-sm font-semibold">
            A few details for your crew
          </h3>
          <p className="mt-1 text-xs text-muted">Questions marked * need an answer.</p>
          <div className="mt-3 grid gap-4">
            {v.questions.map((q) =>
              // Two buttons aren't one control a label can point at: a yes/no is a group with a legend.
              q.type === 'yes_no' ? (
                <fieldset key={q.id}>
                  <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">
                    {q.label}
                    {q.required && <span className="ml-1 text-status-critical-fg">*</span>}
                  </legend>
                  <span className="flex gap-2">
                    {['Yes', 'No'].map((opt) => (
                      <button key={opt} type="button" aria-pressed={draft.answers[q.id] === opt} onClick={() => setAnswer(q.id, opt)} className={cx('rounded-btn px-5 py-2 text-[13px] font-medium', draft.answers[q.id] === opt ? 'bg-accent text-white' : 'border border-[#d8e1ee] bg-white hover:bg-accent-wash')}>
                        {opt}
                      </button>
                    ))}
                  </span>
                </fieldset>
              ) : (
                <Field key={q.id} label={q.label} required={q.required}>
                  {q.type === 'choice' ? (
                    <Select value={draft.answers[q.id] ?? ''} onChange={(e) => setAnswer(q.id, e.target.value)}>
                      <option value="">Choose…</option>
                      {(q.options ?? []).map((opt) => (
                        <option key={opt}>{opt}</option>
                      ))}
                    </Select>
                  ) : (
                    <Input type={q.type === 'number' ? 'number' : q.type === 'date' ? 'date' : 'text'} value={draft.answers[q.id] ?? ''} onChange={(e) => setAnswer(q.id, e.target.value)} />
                  )}
                </Field>
              ),
            )}
          </div>
        </section>
      )}

      <Field label="Anything else we should know?" hint="Dietary needs, accessibility, a special occasion." className="mt-6">
        <Textarea value={draft.notes} onChange={(e) => onChange({ notes: e.target.value })} rows={2} maxLength={1000} />
      </Field>
    </StepPanel>
  )
}

/**
 * Price review (PRD §8.2 Screen 5): every line in the fixed order, what's
 * due today and later, the cancellation terms in plain words with the
 * weather exception, a promo code, and the trip as an emailed quote.
 * Reserving starts the hold.
 *
 * @param {{
 *   view: View,
 *   draft: Draft,
 *   onChange: (p: Partial<Draft>) => void,
 *   onBack: () => void,
 *   onReserve: () => void,
 *   reserving: boolean,
 *   error: string | null,
 *   onEmailQuote: (contact: { name: string, email: string }) => import('../../api/audit').Result & { expiresOn?: string },
 * }} props
 */
export function ReviewStep({ view: v, draft, onChange, onBack, onReserve, reserving, error, onEmailQuote }) {
  const [code, setCode] = useState(draft.promo)
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [quoteTo, setQuoteTo] = useState({ name: '', email: '' })
  const [quote, setQuote] = useState(/** @type {{ sent?: string, error?: string } | null} */ (null))
  if (!v.price) return null

  const split = v.schedule.map((l, i) => ({ label: i === 0 ? (v.schedule.length > 1 ? 'Deposit today' : 'Due today') : l.label, due_date: l.due_date, amount: l.amount }))
  const send = () => {
    const r = onEmailQuote(quoteTo)
    setQuote(r.ok ? { sent: `Sent to ${quoteTo.email.trim()} — good until ${formatCalendarDate(r.expiresOn ?? '', 'medium')}. It doesn’t hold the departure.` } : { error: r.error })
  }

  return (
    <StepPanel
      title="Your price, clearly explained"
      sub="Everything you’ll pay, before anything is reserved."
      onBack={onBack}
      next={{ label: 'Reserve & continue', onClick: onReserve, busy: reserving, disabled: Boolean(v.promoProblem) || !v.availability.ok }}
      error={error ?? (v.availability.ok ? null : v.availability.message)}
    >
      <PriceBreakdown lines={v.price.lines} total={v.price.total} split={split} caption="Taxes and fees are worked out for this departure. Nothing is charged until you pay." />

      <div className="mt-5 flex items-start gap-2">
        <Field label="Promo code" error={v.promoProblem ?? undefined} className="flex-1">
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. WEEKDAY10" autoComplete="off" />
        </Field>
        <button type="button" onClick={() => onChange({ promo: code })} className="mt-[26px] h-[44px] shrink-0 rounded-btn border border-[#d8e1ee] bg-white px-4 text-[13px] font-medium hover:bg-accent-wash">
          Apply
        </button>
        {draft.promo && (
          <button
            type="button"
            onClick={() => {
              setCode('')
              onChange({ promo: '' })
            }}
            className="mt-[26px] h-[44px] shrink-0 px-2 text-[13px] text-muted hover:text-ink"
          >
            Remove
          </button>
        )}
      </div>

      {v.terms && (
        <section aria-labelledby="terms" className="mt-6 rounded-2xl bg-[#f4f7fb] p-5">
          <h3 id="terms" className="mb-3 text-sm font-semibold">
            If plans change
          </h3>
          <PolicySummary terms={v.terms} />
        </section>
      )}

      <section aria-label="Email me this quote" className="mt-5">
        {!quoteOpen ? (
          <button type="button" onClick={() => setQuoteOpen(true)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
            <Icon name="book" size={15} />
            Not ready? Email me this quote
          </button>
        ) : quote?.sent ? (
          <p role="status" className="rounded-2xl bg-status-default-bg px-4 py-3 text-[13px] text-status-default-fg">
            {quote.sent}
          </p>
        ) : (
          <div className="rounded-2xl border border-line p-4">
            <p className="text-sm font-medium">Email me this quote</p>
            <p className="mt-0.5 text-xs text-muted">We’ll save these exact prices for seven days. Book from the email whenever you’re ready.</p>
            <div className="mt-3 grid grid-cols-2 gap-3 max-[600px]:grid-cols-1">
              <Field label="Your name">
                <Input value={quoteTo.name} onChange={(e) => setQuoteTo({ ...quoteTo, name: e.target.value })} autoComplete="name" />
              </Field>
              <Field label="Email" required error={quote?.error}>
                <Input type="email" value={quoteTo.email} onChange={(e) => setQuoteTo({ ...quoteTo, email: e.target.value })} autoComplete="email" />
              </Field>
            </div>
            <button type="button" onClick={send} className="mt-3 rounded-btn border border-[#d8e1ee] bg-white px-[18px] py-[11px] text-[13px] font-medium hover:bg-accent-wash">
              Send the quote
            </button>
          </div>
        )}
      </section>
    </StepPanel>
  )
}

/**
 * Guest details (PRD §8.2 Screen 6), while the hold counts down: who's
 * booking, the terms to agree to, and the documents that will follow.
 *
 * @param {{
 *   view: View,
 *   contact: { name: string, email: string, phone: string },
 *   onContact: (c: { name: string, email: string, phone: string }) => void,
 *   consents: { terms: boolean, marketing: boolean },
 *   onConsents: (c: { terms: boolean, marketing: boolean }) => void,
 *   company: string,
 *   onBack: () => void,
 *   onNext: () => void,
 *   disabled: boolean,
 * }} props
 */
export function DetailsStep({ view: v, contact, onContact, consents, onConsents, company, onBack, onNext, disabled }) {
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const docs = [v.experience?.documents.agreement && 'the charter agreement', v.experience?.documents.waiver && 'a waiver for each guest'].filter(Boolean)
  const next = () => {
    if (!contact.name.trim()) return setError('Enter the lead guest’s name.')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact.email.trim())) return setError('Enter an email address — your confirmation goes there.')
    if (!consents.terms) return setError('Agree to the booking terms and cancellation policy to continue.')
    setError(null)
    onNext()
  }
  const check = 'mt-0.5 size-[18px] shrink-0 accent-[var(--color-accent)]'

  return (
    <StepPanel title="Who’s coming aboard?" sub="The lead guest’s details. We’ll send the confirmation and your documents here." onBack={onBack} next={{ label: 'Continue to payment', onClick: next, disabled }} error={error}>
      <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
        <Field label="Full name" required className="col-span-full">
          <Input value={contact.name} onChange={(e) => onContact({ ...contact, name: e.target.value })} autoComplete="name" />
        </Field>
        <Field label="Email" required>
          <Input type="email" value={contact.email} onChange={(e) => onContact({ ...contact, email: e.target.value })} autoComplete="email" />
        </Field>
        <Field label="Mobile phone" hint="For trip-day updates from the captain.">
          <Input type="tel" value={contact.phone} onChange={(e) => onContact({ ...contact, phone: e.target.value })} autoComplete="tel" />
        </Field>
      </div>

      <div className="mt-6 grid gap-3 text-sm">
        <label className="flex gap-3">
          <input type="checkbox" className={check} checked={consents.terms} onChange={(e) => onConsents({ ...consents, terms: e.target.checked })} />
          <span>
            I agree to {company}’s booking terms and the cancellation policy on the previous step. <span className="text-status-critical-fg">*</span>
          </span>
        </label>
        <label className="flex gap-3">
          <input type="checkbox" className={check} checked={consents.marketing} onChange={(e) => onConsents({ ...consents, marketing: e.target.checked })} />
          <span className="text-ink-soft">Send me offers and news by email. Booking emails come either way.</span>
        </label>
      </div>

      {docs.length > 0 && (
        <p className="mt-6 flex gap-2.5 rounded-2xl bg-notice px-4 py-3 text-[13px] leading-relaxed text-notice-fg">
          <Icon name="book" size={17} className="mt-px shrink-0" />
          After you book, we’ll prepare {docs.join(' and ')} to sign in My Trips before the day.
        </p>
      )}
    </StepPanel>
  )
}

/**
 * Payment (PRD §8.2 Screen 7): the amount due today first, the card, and
 * nothing else to distract. A decline keeps the hold — try another card.
 *
 * The sample workspace takes no real payment: any well-formed card is
 * accepted, and one test number is always declined so the decline can be seen.
 *
 * @param {{
 *   view: View,
 *   contact: { name: string },
 *   party: import('./checkout').Party,
 *   onBack: () => void,
 *   onPay: (card: { number: string, expiry: string, cvc: string }) => void,
 *   paying: boolean,
 *   error: string | null,
 *   disabled: boolean,
 * }} props
 */
export function PaymentStep({ view: v, contact, party, onBack, onPay, paying, error, disabled }) {
  const [card, setCard] = useState({ name: contact.name, number: '', expiry: '', cvc: '' })
  if (!v.dueNow || !v.yacht || !v.startsAt) return null
  const amount = formatMoney(v.dueNow.amount, { cents: true })
  const later = v.schedule.slice(1)

  return (
    <StepPanel
      title={v.schedule.length > 1 ? 'Pay your deposit' : 'Pay for your trip'}
      onBack={onBack}
      next={{ label: `Pay ${amount} and book`, onClick: () => onPay(card), busy: paying, disabled }}
      error={error}
    >
      <div className="rounded-2xl bg-deep px-5 py-4 text-white">
        <p className="text-sm text-white/75">{v.schedule.length > 1 ? 'Deposit due today' : 'Due today'}</p>
        <p className="mt-1 font-display text-[34px] leading-tight font-medium tracking-[-1px] tabular-nums">{amount}</p>
        {later.length > 0 && (
          <p className="mt-1 text-[13px] text-white/75">
            Then {later.map((l) => `${formatMoney(l.amount, { cents: true })} by ${formatCalendarDate(l.due_date, 'medium')}`).join(', then ')} — of {formatMoney(v.price?.total ?? v.dueNow.amount, { cents: true })} in all.
          </p>
        )}
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-4 text-sm max-[600px]:grid-cols-1">
        <div>
          <dt className="text-xs text-muted">Lead guest</dt>
          <dd className="mt-0.5 font-medium">{contact.name}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Party</dt>
          <dd className="mt-0.5 font-medium">{partyWords(party)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Departs</dt>
          <dd className="mt-0.5 font-medium">{formatDateTime(v.startsAt, v.yacht.timezone)}</dd>
        </div>
      </dl>

      <fieldset className="mt-6 grid grid-cols-[1fr_120px_110px] gap-3 max-[600px]:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">Card</legend>
        <Field label="Name on card" className="col-span-full">
          <Input value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} autoComplete="cc-name" />
        </Field>
        <Field label="Card number" className="max-[600px]:col-span-full">
          <Input value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} inputMode="numeric" autoComplete="cc-number" placeholder="1234 1234 1234 1234" />
        </Field>
        <Field label="Expiry">
          <Input value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value })} autoComplete="cc-exp" placeholder="MM/YY" />
        </Field>
        <Field label="Security code">
          <Input value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value })} inputMode="numeric" autoComplete="cc-csc" placeholder="123" />
        </Field>
      </fieldset>

      <p className="mt-4 flex gap-2 text-xs leading-relaxed text-muted">
        <Icon name="check" size={15} className="mt-px shrink-0 text-accent" />
        Sample workspace: no card is charged. Use 4242 4242 4242 4242 with any future date — or {DECLINED_CARD} to see a decline.
      </p>
    </StepPanel>
  )
}
