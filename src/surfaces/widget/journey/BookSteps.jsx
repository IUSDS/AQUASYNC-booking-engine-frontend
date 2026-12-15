import { useEffect, useState } from 'react'
import { Icon } from '../../../ui/Icon'
import { addDays, formatCalendarDate, formatClock } from '../../../domain/time'
import { cx } from '../../../lib/cx'
import { Counter, MonthCalendar } from '../parts'
import { useRemote } from './widgetApi'
import { cash, when } from './format'
import { Action, Loading, Problem, StepHead } from './ui'

/**
 * The middle of a widget (Phase 2): the guests and a day, a departure that
 * day, then the extras — priced live, from the operator's own rates, every
 * time a choice changes. Nothing is held; the price is a quote that lasts a
 * week.
 *
 * @typedef {import('../../../api/widgetPublic').WidgetApi} WidgetApi
 * @typedef {{ adults: number, children: number }} Party
 */

const DAY_KINDS = /** @type {Record<string, 'open' | 'full' | 'closed'>} */ ({ available: 'open', sold_out: 'full', unavailable: 'closed' })

/** The last day of a month. @param {string} month YYYY-MM */
const monthEnd = (month) => addDays(`${addDays(`${month}-28`, 4).slice(0, 7)}-01`, -1)

/**
 * Who's coming, by age — children only where the widget takes them. One adult
 * is enough; `max` is the most the yacht takes.
 *
 * @param {{ party: Party, onChange: (p: Party) => void, max: number, allowChildren: boolean, childAgeLimit: number | null, note?: string | null }} props
 */
export function GuestPicker({ party, onChange, max, allowChildren, childAgeLimit, note = null }) {
  const total = party.adults + party.children
  const room = Math.max(0, max - total)
  return (
    <div className="grid gap-3.5">
      <Counter label="Adults" hint={allowChildren && childAgeLimit !== null ? `Over ${childAgeLimit}` : undefined} value={party.adults} min={1} max={party.adults + room} onChange={(n) => onChange({ ...party, adults: n })} />
      {allowChildren && (
        <Counter label="Children" hint={childAgeLimit !== null ? `${childAgeLimit} and under` : undefined} value={party.children} max={party.children + room} onChange={(n) => onChange({ ...party, children: n })} />
      )}
      {note && (
        <p role="status" className="text-xs text-status-warning-fg">
          {note}
        </p>
      )}
    </div>
  )
}

/**
 * The calendar: the days this trip runs for a party this size, then that
 * day's departures — each open, or why not, in the guest's words.
 *
 * @param {{
 *   api: WidgetApi,
 *   offeringId: string,
 *   party: Party,
 *   setParty: (p: Party) => void,
 *   allowChildren: boolean,
 *   childAgeLimit: number | null,
 *   onBack: (() => void) | null,
 *   onPick: (departure: any) => void,
 * }} props
 */
export function DateStep({ api, offeringId, party, setParty, allowChildren, childAgeLimit, onBack, onPick }) {
  const size = party.adults + party.children
  const [note, setNote] = useState(/** @type {string | null} */ (null))
  // The party comes along from the last yacht looked at. One too big for this yacht would be refused
  // before its calendar shows, with no way to change it, so it's brought down to what fits — and says so.
  const offering = useRemote(`offering:${offeringId}`, () => api.offering(offeringId), (r) => {
    const max = r.ok ? r.data.capacity.max_party_size : size
    if (size <= max) return
    const children = Math.min(party.children, max - 1)
    setParty({ adults: max - children, children })
    setNote(`This yacht takes up to ${max} guest${max === 1 ? '' : 's'}, so your party of ${size} is now ${max}.`)
  })
  // The next 30 days first: their first day is "today" where the boat is, and the first open day shows where to start.
  const ahead = useRemote(`ahead:${offeringId}:${size}`, () => api.calendar(offeringId, { partySize: size }))
  const today = ahead.data?.from ?? null
  const [month, setMonth] = useState(/** @type {string | null} */ (null))
  const shownMonth = month ?? (ahead.data?.bookable_dates?.[0] ?? today ?? '').slice(0, 7)
  const calendar = useRemote(shownMonth && today ? `cal:${offeringId}:${shownMonth}:${size}` : null, () =>
    api.calendar(offeringId, { startDate: shownMonth === today?.slice(0, 7) ? today ?? undefined : `${shownMonth}-01`, endDate: monthEnd(shownMonth), partySize: size }),
  )
  const [date, setDate] = useState('')
  const departures = useRemote(date ? `deps:${offeringId}:${date}:${size}` : null, () => api.departures(offeringId, { date, partySize: size }))
  const [chosen, setChosen] = useState('')

  if (offering.loading || ahead.loading) return <Loading />
  if (offering.error || ahead.error) return <Problem error={offering.error ?? ahead.error} onRetry={offering.error ? offering.reload : ahead.reload} />
  const o = offering.data
  /** @type {Map<string, 'open' | 'full' | 'closed'>} */
  const days = new Map((calendar.data?.days ?? []).map((/** @type {any} */ d) => [d.date, DAY_KINDS[d.status] ?? 'closed']))
  const list = departures.data?.departures ?? []
  const pick = list.find((/** @type {any} */ d) => d.departure_id === chosen && d.bookable) ?? null

  return (
    <>
      <StepHead title="Choose your day" sub={`${o.title} · ${o.subtitle}`} onBack={onBack} />
      <div className="grid grid-cols-[minmax(240px,0.75fr)_minmax(0,1.6fr)] gap-6 max-[860px]:grid-cols-1">
        <section className="h-fit rounded-card bg-white/90 p-5 shadow-[0_18px_50px_#2846701a]" aria-labelledby="guests-heading">
          <h2 id="guests-heading" className="mb-4 text-[15px] font-semibold">
            Who’s coming?
          </h2>
          <GuestPicker
            party={party}
            onChange={(p) => {
              setParty(p)
              setNote(null)
              setChosen('')
            }}
            max={o.capacity.max_party_size}
            allowChildren={allowChildren}
            childAgeLimit={childAgeLimit}
            note={note}
          />
          <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
            {o.duration_label} · up to {o.capacity.max_party_size} guests · {o.charter_mode === 'shared' ? 'shared with other guests' : 'the yacht is yours'}
          </p>
        </section>

        <section className="min-w-0 rounded-card bg-white/90 p-5 shadow-[0_18px_50px_#2846701a]" aria-label="Dates">
          {today && shownMonth ? (
            <MonthCalendar
              month={shownMonth}
              today={today}
              days={days}
              selected={date}
              onSelect={(d) => {
                setDate(d)
                setChosen('')
              }}
              onMonth={(m) => setMonth(m)}
              lastMonth={addDays(today, 365).slice(0, 7)}
            />
          ) : (
            <Loading />
          )}
          {calendar.error && <Problem error={calendar.error} onRetry={calendar.reload} className="mt-4" />}
          {calendar.data && !calendar.data.bookable_dates.length && <p className="mt-3 text-[13px] text-muted">Nothing is open this month for a party of {size} — try the next one.</p>}

          {date && (
            <div className="mt-6 border-t border-line pt-5">
              <h3 className="mb-3 text-[15px] font-semibold">{formatCalendarDate(date, 'long')}</h3>
              {departures.loading ? (
                <Loading label="Finding departures…" />
              ) : departures.error ? (
                <Problem error={departures.error} onRetry={departures.reload} />
              ) : list.length ? (
                <div role="radiogroup" aria-label="Departures" className="grid gap-2.5">
                  {list.map((/** @type {any} */ d) => (
                    <button
                      key={d.departure_id}
                      type="button"
                      role="radio"
                      aria-checked={chosen === d.departure_id}
                      disabled={!d.bookable}
                      onClick={() => setChosen(d.departure_id)}
                      className={cx(
                        'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed',
                        chosen === d.departure_id ? 'border-accent bg-accent-wash ring-2 ring-accent/15' : 'border-[#dfe7f1] bg-white hover:border-accent/50',
                        !d.bookable && 'opacity-60',
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">
                          {formatClock(d.time)} – {formatClock(d.ends_at_local.slice(11, 16))}
                          {d.variant && <span className="font-normal text-muted"> · {d.variant.label}</span>}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {d.bookable ? (d.charter_mode === 'shared' ? `${d.spots_left} place${d.spots_left === 1 ? '' : 's'} left · ${d.duration_label}` : `Private · ${d.duration_label}`) : d.unavailable_reason?.message}
                        </span>
                      </span>
                      {d.bookable && <Icon name={chosen === d.departure_id ? 'check' : 'chevronRight'} size={16} className="shrink-0 text-accent" />}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-muted">No departures that day.</p>
              )}
            </div>
          )}

          <div className="mt-6 flex justify-end border-t border-line pt-5">
            <Action disabled={!pick} onClick={() => pick && onPick(pick)} arrow>
              Continue
            </Action>
          </div>
        </section>
      </div>
    </>
  )
}

/**
 * The extras, the pickup and a promo code — and the live price beside them,
 * asked again a moment after any change. The step ends by putting the priced
 * booking in the cart (or in place of the one being changed).
 *
 * @param {{
 *   api: WidgetApi,
 *   offeringId: string,
 *   departure: any,
 *   party: Party,
 *   setParty: (p: Party) => void,
 *   allowChildren: boolean,
 *   start: { addOns?: Record<string, number>, pickupId?: string, code?: string } | null,
 *   changing: boolean,
 *   busy: boolean,
 *   failure: { error: string } | null,
 *   onBack: (() => void) | null,
 *   onDone: (quote: any) => void,
 * }} props
 */
export function OptionsStep({ api, offeringId, departure, party, setParty, allowChildren, start, changing, busy, failure, onBack, onDone }) {
  const size = party.adults + party.children
  const [addOns, setAddOns] = useState(/** @type {Record<string, number>} */ (start?.addOns ?? {}))
  const [pickupId, setPickupId] = useState(start?.pickupId ?? '')
  const [codeInput, setCodeInput] = useState(start?.code ?? '')
  const [code, setCode] = useState(start?.code ?? '')
  const load = async () => {
    const r = await api.bookingOptions(offeringId, { departureId: departure.departure_id, partySize: size })
    // A booking being changed can be for more than the yacht takes now. Asked without the party, the step
    // still shows, and the price says what to change.
    return !r.ok && r.problem?.field === 'adults' ? api.bookingOptions(offeringId, { departureId: departure.departure_id }) : r
  }
  const options = useRemote(`options:${offeringId}:${departure.departure_id}:${size}`, load, (r) => {
    if (!r.ok) return
    // An extra the operator puts on by default starts chosen — once; the guest's own choices stay.
    const defaults = [...(r.data.add_ons ?? []), ...(r.data.packages ?? [])].filter((/** @type {any} */ a) => a.is_default && a.available !== false)
    setAddOns((current) => ({ ...Object.fromEntries(defaults.filter((/** @type {any} */ a) => !(a.add_on_id in current)).map((/** @type {any} */ a) => [a.add_on_id, a.quantity.default])), ...current }))
  })

  // What comes with the trip is the API's to add, one for each guest where it's per guest. A booking being
  // changed lists it with the extras, at the old party's number, so it's left out of what's sent back.
  const included = new Set((options.data?.included ?? []).map((/** @type {any} */ a) => a.add_on_id))
  const body = {
    departure_id: departure.departure_id,
    adults: party.adults,
    children: party.children,
    add_ons: Object.entries(addOns)
      .filter(([id, q]) => q > 0 && !included.has(id))
      .map(([add_on_id, quantity]) => ({ add_on_id, quantity })),
    ...(pickupId ? { pickup_location_id: pickupId } : {}),
    ...(code ? { discount_code: code } : {}),
  }
  const ask = options.data ? JSON.stringify(body) : null
  const [priced, setPriced] = useState(/** @type {{ ask: string, result: import('../../../api/http').HttpResult } | null} */ (null))
  useEffect(() => {
    if (!ask) return
    let live = true
    // A moment's pause, so stepping a counter up three times asks once.
    const timer = setTimeout(() => {
      api.quote(JSON.parse(ask)).then((result) => {
        if (live) setPriced({ ask, result })
      })
    }, 350)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [api, ask])

  if (options.loading && !options.data) return <Loading />
  if (options.error) return <Problem error={options.error} onRetry={options.reload} />
  const o = options.data
  const current = priced && priced.ask === ask ? priced.result : null
  const quote = current?.ok ? current.data : null
  const quoteError = current && !current.ok ? current : null
  const codeProblem = quoteError?.problem?.field === 'discount_code'
  const extras = [...(o.packages ?? []), ...(o.add_ons ?? [])]

  return (
    <>
      <StepHead title={changing ? 'Change this booking' : 'Make it yours'} sub={when(departure)} onBack={onBack} />
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(280px,1fr)] gap-6 max-[860px]:grid-cols-1">
        <div className="grid min-w-0 gap-5">
          <section className="rounded-card bg-white/90 p-5 shadow-[0_18px_50px_#2846701a]" aria-labelledby="party-heading">
            <h2 id="party-heading" className="mb-4 text-[15px] font-semibold">
              Guests
            </h2>
            <GuestPicker party={party} onChange={setParty} max={o.guests.max_party_size} allowChildren={allowChildren && o.guests.allow_children} childAgeLimit={o.guests.child_age_limit} />
            {o.departure && !o.departure.bookable && <p className="mt-3 text-[13px] text-status-critical-fg">{o.departure.unavailable_reason?.message}</p>}
          </section>

          {(o.pickup.locations.length > 0 || o.pickup.meeting_point) && (
            <section className="rounded-card bg-white/90 p-5 shadow-[0_18px_50px_#2846701a]" aria-labelledby="pickup-heading">
              <h2 id="pickup-heading" className="mb-3 text-[15px] font-semibold">
                Where we meet you
              </h2>
              <div role="radiogroup" aria-labelledby="pickup-heading" className="grid gap-2">
                <Choice checked={!pickupId} onClick={() => setPickupId('')} title={o.pickup.meeting_point?.name ?? 'The marina'} sub="Meet the boat — included" />
                {o.pickup.locations.map((/** @type {any} */ p) => (
                  <Choice
                    key={p.id}
                    checked={pickupId === p.id}
                    onClick={() => setPickupId(p.id)}
                    title={p.name}
                    sub={[p.address, p.travel_time_minutes ? `${p.travel_time_minutes} min by boat` : null].filter(Boolean).join(' · ')}
                    price={p.surcharge_cents ? `+${cash(p.surcharge_cents, 'usd')}` : 'Free'}
                  />
                ))}
              </div>
            </section>
          )}

          {(extras.length > 0 || o.included.length > 0) && (
            <section className="rounded-card bg-white/90 p-5 shadow-[0_18px_50px_#2846701a]" aria-labelledby="extras-heading">
              <h2 id="extras-heading" className="mb-3 text-[15px] font-semibold">
                Extras
              </h2>
              {o.included.length > 0 && (
                <p className="mb-3 rounded-2xl bg-[#f3f7fc] px-4 py-2.5 text-[13px] text-ink-soft">
                  Included with this trip: {o.included.map((/** @type {any} */ a) => a.name).join(', ')}
                </p>
              )}
              <ul className="grid gap-3">
                {extras.map((/** @type {any} */ a) => (
                  <li key={a.add_on_id} className={cx('rounded-2xl border border-[#e3e9f2] px-4 py-3', a.available === false && 'opacity-60')}>
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{a.name}</span>
                        <span className="block text-xs text-muted">
                          {cash(a.price_cents, a.currency)}
                          {a.per_guest ? ' per guest' : a.price_basis === 'per_hour' ? ' per hour' : ''}
                          {a.description ? ` · ${a.description}` : ''}
                          {a.available === false ? ' · not available on this departure' : ''}
                        </span>
                      </span>
                      <Counter
                        compact
                        label={a.name}
                        value={addOns[a.add_on_id] ?? 0}
                        min={0}
                        max={a.quantity.max ?? 99}
                        disabled={a.available === false}
                        onChange={(n) => setAddOns((x) => ({ ...x, [a.add_on_id]: n === 0 ? 0 : Math.max(n, a.quantity.min) }))}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {o.discount?.accepts_code && (
            <section className="rounded-card bg-white/90 p-5 shadow-[0_18px_50px_#2846701a]" aria-labelledby="code-heading">
              <h2 id="code-heading" className="mb-3 text-[15px] font-semibold">
                Promo code
              </h2>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  setCode(codeInput.trim())
                }}
              >
                <input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  aria-label="Promo code"
                  aria-invalid={codeProblem || undefined}
                  className="min-w-0 flex-1 rounded-xl border border-field-line bg-white px-3.5 py-2.5 text-sm uppercase focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none"
                  placeholder="SUMMER10"
                />
                <Action kind="quiet" type="submit" disabled={codeInput.trim() === code}>
                  Apply
                </Action>
                {code && (
                  <button
                    type="button"
                    className="text-[13px] text-muted underline underline-offset-2"
                    onClick={() => {
                      setCode('')
                      setCodeInput('')
                    }}
                  >
                    Remove
                  </button>
                )}
              </form>
              {codeProblem && <p className="mt-2 text-xs text-status-critical-fg">{quoteError?.error}</p>}
            </section>
          )}
        </div>

        <aside className="h-fit rounded-card border border-[#e3e9f2] bg-white p-5 shadow-[0_18px_50px_#2846701a] min-[861px]:sticky min-[861px]:top-4" aria-live="polite" aria-busy={!current}>
          <h2 className="text-[15px] font-semibold">Your price</h2>
          {!current ? (
            <Loading label="Pricing…" />
          ) : quote ? (
            <PriceSummary quote={quote} />
          ) : (
            !codeProblem && <Problem error={quoteError} className="mt-4" />
          )}
          <Problem error={failure} className="mt-4" />
          <Action className="mt-5 w-full" disabled={!quote} busy={busy} onClick={() => quote && onDone(quote)} arrow>
            {changing ? 'Update this booking' : 'Add to cart'}
          </Action>
          <p className="mt-3 text-center text-[11px] text-muted">Nothing is booked or charged yet.</p>
        </aside>
      </div>
    </>
  )
}

/**
 * A quote's price: the lines, the total, what's due now and when the rest is,
 * and the terms it's sold on.
 *
 * @param {{ quote: any }} props
 */
export function PriceSummary({ quote }) {
  const c = quote.currency
  const b = quote.breakdown
  const p = quote.payment
  return (
    <div className="mt-3 text-sm">
      <ul className="grid gap-1.5">
        {quote.lines.map((/** @type {any} */ l, /** @type {number} */ i) => (
          <li key={`${l.kind}-${i}`} className="flex justify-between gap-3">
            <span className="min-w-0 text-muted">
              {l.label}
              {l.quantity > 1 ? ` × ${l.quantity}` : ''}
            </span>
            <span className="shrink-0 tabular-nums">{cash(l.amount_cents, c)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
        <span className="font-semibold">Total</span>
        <span className="font-display text-[22px] font-[600] tabular-nums">{cash(b.total_cents, c)}</span>
      </div>
      {b.discounts_cents > 0 && <p className="text-right text-xs text-status-default-fg">You save {cash(b.discounts_cents, c)}</p>}
      <dl className="mt-3 grid gap-1.5 rounded-2xl bg-[#f3f7fc] px-4 py-3 text-[13px]">
        <div className="flex justify-between">
          <dt>Due when you book</dt>
          <dd className="font-semibold tabular-nums">{cash(p.deposit_due_now_cents, c)}</dd>
        </div>
        {p.balance_cents > 0 && (
          <div className="flex justify-between text-muted">
            <dt>Balance{p.balance_due_on ? `, due ${formatCalendarDate(p.balance_due_on, 'medium')}` : ''}</dt>
            <dd className="tabular-nums">{cash(p.balance_cents, c)}</dd>
          </div>
        )}
      </dl>
      {(quote.terms?.cancellation || quote.terms?.deposit) && (
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer font-medium text-ink-soft">Cancellation and payment terms</summary>
          {[quote.terms.deposit, quote.terms.cancellation, quote.terms.weather].filter(Boolean).map((t) => (
            <p key={t} className="mt-1.5 leading-relaxed">
              {t}
            </p>
          ))}
        </details>
      )}
    </div>
  )
}

/**
 * One choice among a few — a pickup point.
 *
 * @param {{ checked: boolean, onClick: () => void, title: string, sub?: string, price?: string }} props
 */
function Choice({ checked, onClick, title, sub, price }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onClick}
      className={cx('flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors', checked ? 'border-accent bg-accent-wash ring-2 ring-accent/15' : 'border-[#dfe7f1] bg-white hover:border-accent/50')}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
      {price && <span className="shrink-0 text-[13px] text-muted">{price}</span>}
    </button>
  )
}
