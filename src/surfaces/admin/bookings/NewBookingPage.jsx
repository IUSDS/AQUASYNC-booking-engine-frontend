import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { ChoiceCards, Field, Input, Select, Textarea } from '../../../ui/Field'
import { Notice } from '../../../ui/Notice'
import { EmptyState } from '../../../ui/EmptyState'
import { PriceBreakdown } from '../../../components/PriceBreakdown'
import { PolicySummary } from '../../../components/PolicySummary'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { addDays, formatCalendarDate } from '../../../domain/time'
import { formatMoney } from '../../../domain/money'
import { creditBalance, creditState } from '../../../domain/charges'
import { bookableYachts } from '../../../domain/bookings'
import { liveQuestions } from '../../../domain/experiences'
import { paymentSchedule, totalOf } from '../../../domain/pricing'
import { createManualBooking } from '../../../api/bookings'
import { createBookingOnline, previewPrice } from '../../../api/liveBookings'
import { LEDGER_METHODS } from '../../../api/livePayments'
import { CONNECTED, waitingOn } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { money } from '../../../domain/money'
import { TripFields } from './TripFields'
import { evaluateTrip, experiencesFor } from './trip'
import { CaptainField } from './CaptainField'
import { captainInput } from './captain'

const SETTLEMENTS = [
  { value: 'card_by_phone', label: 'Card by phone', description: 'First instalment taken now on the terminal.' },
  { value: 'cash', label: 'Cash', description: 'First instalment received now.' },
  { value: 'invoice', label: 'Invoice', description: 'Confirmed now; the deposit stays due until paid.' },
  { value: 'comp', label: 'Complimentary', description: 'No charge. A reason is required.' },
  { value: 'quote', label: 'Save as quote', description: 'Nothing is held. Send it to the customer to accept.' },
]

/**
 * Connected: the first instalment is recorded as already taken, or the booking
 * is confirmed with it due, or kept on hold until its agreement is signed.
 */
const ONLINE_SETTLEMENTS = [
  { value: 'taken', label: 'Deposit taken now', description: 'You’ve taken the first instalment on the terminal, in cash or by transfer. It’s recorded, then the booking is confirmed.' },
  { value: 'invoice', label: 'Confirm now', description: 'Confirmed if its documents and crew allow, with its payment recorded as pending: the deposit stays due until it’s paid.' },
  { value: 'hold', label: 'Hold the trip', description: 'The seats are taken now. Confirm it from the booking once the agreement is signed.' },
  { value: 'comp', label: 'Complimentary', description: 'No charge. A reason is required.' },
  { value: 'quote', label: 'Save as quote', description: 'Priced now; nothing is held. The customer has until the expiry date.' },
]

/**
 * Manual booking — phone or walk-in (PRD §11.3 Screen 21).
 *
 * The same trip builder as the quote composer, then the guest, the booking
 * questions and how it is settled. Invoice, cash and comp need no payment
 * gateway, so the business keeps trading when the gateway is down (PRD §23.5).
 * Self-service steps are skipped; the terms snapshot never is.
 *
 * The summary on the right is the price breakdown the customer will receive,
 * kept in view as the form scrolls.
 *
 * A tenant with no yacht that can take a booking yet — a new one, or a
 * console connected to an API that has no yachts for it — gets told that
 * instead of an empty form.
 *
 * Connected, the summary is the booking service's own price for the trip —
 * the one the booking is made at — and the booking or quote is made there.
 */
export function NewBookingPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['offerings', 'yachts', 'tourTypes', 'customers', 'departures', 'rateCards', 'charges', 'discounts', 'addOns', 'policies', 'crewRules', 'crew'])
  if (waiting) return <ModuleLoad {...waiting} />
  if (bookableYachts(state).length) return <NewBookingForm />
  return (
    <>
      <PageHeader className="mt-4" eyebrow="Daily operations" title="New booking" />
      <Panel>
        <EmptyState
          icon="ship"
          title="No yacht can take a booking yet"
          action={
            <Button as={Link} to="/fleet">
              Go to the fleet
            </Button>
          }
        >
          A booking needs a published yacht with an experience to sell on it.
        </EmptyState>
      </Panel>
    </>
  )
}

function NewBookingForm() {
  const state = useWorkspace()
  const navigate = useNavigate()
  const toast = useToast()
  const today = state.workspace.today

  const [params] = useSearchParams()
  const firstYacht = bookableYachts(state).find((y) => y.status === 'active') ?? bookableYachts(state)[0]
  // "Book" on a calendar departure arrives with the yacht, trip, date and time filled in.
  const [draft, setDraft] = useState(() => {
    const asked = bookableYachts(state).find((y) => y.id === params.get('yacht'))
    const yachtId = asked?.id ?? firstYacht.id
    const offered = experiencesFor(state, yachtId)
    const experience = offered.find((x) => x.id === params.get('experience')) ?? offered[0]
    const date = params.get('date') ?? ''
    const time = params.get('time') ?? ''
    return {
      yachtId,
      experienceId: experience?.id ?? '',
      variantId: experience?.variants.find((v) => v.id === params.get('variant'))?.id ?? experience?.variants[0]?.id ?? null,
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today ? date : addDays(today, 7),
      time: /^\d{2}:\d{2}$/.test(time) ? time : '10:00',
      // "Price it again" from a quote arrives with its party.
      party: { adults: Math.min(500, Math.max(1, Number(params.get('party')) || 2)), children: 0, infants: 0 },
      addons: {},
    }
  })
  const [channel, setChannel] = useState(/** @type {'phone'|'walk_in'} */ ('phone'))
  const [customerMode, setCustomerMode] = useState('existing')
  // From a customer's record: "New booking for Charlotte" arrives with them chosen.
  const [customerId, setCustomerId] = useState(() => {
    const id = params.get('customer') ?? ''
    return state.customers.some((c) => c.id === id && !c.erasedAt) ? id : ''
  })
  const [newCustomer, setNewCustomer] = useState({ name: '', email: '', phone: '' })
  const [answers, setAnswers] = useState(/** @type {Record<string, string>} */ ({}))
  const [notes, setNotes] = useState('')
  const [settlement, setSettlement] = useState(params.get('settlement') === 'quote' ? 'quote' : CONNECTED ? 'invoice' : 'card_by_phone')
  const [busy, setBusy] = useState(false)
  const [reference, setReference] = useState('')
  const [method, setMethod] = useState('card')
  const [compReason, setCompReason] = useState('')
  const [expiresOn, setExpiresOn] = useState(addDays(today, 7))
  const [discountCode, setDiscountCode] = useState('')
  const [creditCode, setCreditCode] = useState('')
  const [captain, setCaptain] = useState(/** @type {{ captainId: string | null, override: string }} */ ({ captainId: null, override: '' }))
  const [error, setError] = useState(/** @type {string | null} */ (null))

  // A credit pays for a booking, not a quote, and a comp needs none.
  const usesCredit = settlement !== 'quote' && settlement !== 'comp'
  const chosenCustomer = customerMode === 'existing' && customerId ? customerId : null
  // Connected, credit notes live in the booking service, which checks the code when it prices.
  const evaluation = useMemo(
    () => evaluateTrip(state, draft, { customerId: chosenCustomer, discountCode, creditCode: usesCredit && !CONNECTED ? creditCode : null }),
    [state, draft, chosenCustomer, discountCode, creditCode, usesCredit],
  )
  const server = useServerPrice(
    evaluation.yacht && evaluation.experience
      ? {
          yachtId: evaluation.yacht.id,
          experienceId: evaluation.experience.id,
          variantId: evaluation.variant?.id ?? null,
          date: draft.date,
          time: draft.time,
          guests: evaluation.guests,
          addons: evaluation.addons,
          discountCode,
          creditCode: usesCredit ? creditCode : '',
          customerId: chosenCustomer,
        }
      : null,
  )
  const why = evaluation.price?.why
  // The trip as crew checks see it, once it has a yacht, a time and a party.
  const captainTrip =
    evaluation.yacht && evaluation.experience && evaluation.startsAt && evaluation.endsAt && settlement !== 'quote'
      ? { id: '', yachtId: evaluation.yacht.id, experienceId: evaluation.experience.id, starts_at: evaluation.startsAt, ends_at: evaluation.endsAt, timezone: evaluation.yacht.timezone, guests: evaluation.guests }
      : null
  const customerCredits = chosenCustomer
    ? state.credits.filter((c) => c.customerId === chosenCustomer && creditState(c, today) !== 'Used' && creditState(c, today) !== 'Void' && creditState(c, today) !== 'Expired')
    : []
  const questions = liveQuestions(evaluation.experience).filter((q) => !q.perGuest)
  const terms = evaluation.terms

  const summary = useMemo(() => {
    if (CONNECTED) {
      if (!server?.ok) return null
      const lines = [...server.lines]
      if (settlement === 'comp') lines.push({ kind: 'credit', label: 'Complimentary', detail: 'Operator comp', amount: server.total })
      const total = settlement === 'comp' ? money(0, server.total.currency) : server.total
      const deposit = Math.min(server.deposit, total.amount_cents)
      const split =
        total.amount_cents <= 0
          ? []
          : deposit > 0 && deposit < total.amount_cents
            ? [
                { label: 'Deposit', due_date: today, amount: money(deposit, total.currency) },
                { label: 'Balance', due_date: server.balanceDueAt?.slice(0, 10) ?? draft.date, amount: money(total.amount_cents - deposit, total.currency) },
              ]
            : [{ label: 'Full payment', due_date: today, amount: total }]
      return { lines, total, split }
    }
    if (!evaluation.price) return null
    const lines = [...evaluation.price.lines]
    if (settlement === 'comp') {
      lines.push({ kind: 'credit', label: 'Complimentary', detail: 'Operator comp', amount: evaluation.price.total })
    }
    const total = totalOf(lines, evaluation.price.total.currency)
    const split = total.amount_cents > 0 && terms ? paymentSchedule({ total, deposit: terms.deposit, bookedOn: today, departureDate: draft.date }) : []
    return { lines, total, split }
  }, [evaluation.price, settlement, terms, today, draft.date, server])

  const customers = state.customers.filter((c) => !c.erasedAt).sort((a, b) => a.name.localeCompare(b.name))
  const blocked = !evaluation.availability.ok && settlement !== 'quote'

  const submit = async (/** @type {import('react').FormEvent} */ event) => {
    event.preventDefault()
    if (customerMode === 'existing' && !customerId) return setError('Choose the customer, or add a new one.')
    setBusy(true)
    const result = await (CONNECTED ? createBookingOnline : createManualBooking)({
      customer: customerMode === 'existing' ? { id: customerId } : newCustomer,
      channel,
      yachtId: draft.yachtId,
      experienceId: draft.experienceId,
      variantId: evaluation.variant?.id ?? null,
      date: draft.date,
      time: draft.time,
      party: draft.party,
      addons: evaluation.addons,
      answers,
      notes,
      settlement: /** @type {any} */ (settlement),
      reference,
      method,
      compReason,
      expiresOn,
      discountCode,
      creditCode: usesCredit ? creditCode : '',
      ...captainInput(state, captainTrip, captain),
    })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    toast(
      'warning' in result && result.warning
        ? result.warning
        : settlement === 'quote'
          ? `Quote ${result.id} created`
          : settlement === 'hold'
            ? `Booking ${result.id} is on hold`
            : `Booking ${result.id} confirmed`,
    )
    navigate(`/bookings/${result.id}`)
  }

  const section = (/** @type {string} */ title, /** @type {import('react').ReactNode} */ children) => (
    <Panel key={title} className="mb-0">
      <PanelHead title={title} />
      <PanelBody>{children}</PanelBody>
    </Panel>
  )

  return (
    <>
      <Link to="/bookings" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> All bookings
      </Link>
      <PageHeader
        className="mt-4"
        eyebrow="Daily operations"
        title="New booking"
        sub="For phone and walk-in guests. Works without the card gateway — invoice, cash and comp settle offline."
      />

      <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="grid gap-5">
          <TripFields state={state} draft={draft} onChange={setDraft} evaluation={evaluation} section={section} />

          {section(
            'Lead guest',
            <div className="grid gap-4">
              <ChoiceCards
                legend="Taken by"
                name="channel"
                columns={2}
                value={channel}
                onChange={(v) => setChannel(/** @type {any} */ (v))}
                options={[
                  { value: 'phone', label: 'Phone' },
                  { value: 'walk_in', label: 'Walk-in' },
                ]}
              />
              <ChoiceCards
                legend="Customer"
                name="customer"
                columns={2}
                value={customerMode}
                onChange={setCustomerMode}
                options={[
                  { value: 'existing', label: 'Existing customer' },
                  { value: 'new', label: 'New customer' },
                ]}
              />
              {customerMode === 'existing' ? (
                <Field label="Customer" required>
                  <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                    <option value="">Choose a customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.email}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <div className="grid grid-cols-3 gap-4 max-[920px]:grid-cols-1">
                  <Field label="Full name" required>
                    <Input value={newCustomer.name} autoComplete="off" onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} />
                  </Field>
                  <Field label="Email" required hint="Confirmation and documents go here.">
                    <Input type="email" value={newCustomer.email} autoComplete="off" onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} />
                  </Field>
                  <Field label="Phone">
                    <Input type="tel" value={newCustomer.phone} autoComplete="off" onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                  </Field>
                </div>
              )}
            </div>,
          )}

          {(questions.length > 0 || CONNECTED) &&
            section(
              questions.length ? 'Booking questions' : 'Notes',
              <div className="grid gap-4">
                {questions.map((q) => (
                  <Field key={q.id} label={q.label} required={q.required && settlement !== 'quote'}>
                    {q.type === 'choice' || q.type === 'yes_no' ? (
                      <Select value={answers[q.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}>
                        <option value="">Choose an answer</option>
                        {(q.type === 'yes_no' ? ['Yes', 'No'] : (q.options ?? [])).map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        type={q.type === 'number' ? 'number' : q.type === 'date' ? 'date' : 'text'}
                        inputMode={q.type === 'number' ? 'numeric' : undefined}
                        value={answers[q.id] ?? ''}
                        onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      />
                    )}
                  </Field>
                ))}
                <Field label="Notes & special requests">
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
                {!CONNECTED && <p className="text-xs text-muted">Per-guest details and waivers are collected from each guest through the confirmation email.</p>}
              </div>,
            )}

          {section(
            'Discounts & credit',
            <div className="grid gap-4">
              <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
                <Field
                  label="Discount code"
                  error={why?.discounts.codeProblem ?? null}
                  hint={
                    why?.discounts.applied.length
                      ? `Applied: ${why.discounts.applied.map((d) => d.code ?? `${d.name} (automatic)`).join(', ')}${why.discounts.skipped.length ? ` · ${why.discounts.skipped.map((d) => d.code ?? d.name).join(', ')} doesn’t combine` : ''}`
                      : 'Automatic discounts apply on their own.'
                  }
                >
                  <Input value={discountCode} autoCapitalize="characters" onChange={(e) => setDiscountCode(e.target.value.toUpperCase())} placeholder="Optional" />
                </Field>
                <Field
                  label="Gift certificate or credit note"
                  error={usesCredit && !CONNECTED ? (why?.creditProblem ?? null) : null}
                  hint={
                    !usesCredit
                      ? settlement === 'quote'
                        ? 'Applied when the quote becomes a booking.'
                        : 'Not used on a complimentary trip.'
                      : CONNECTED
                        ? 'The code on the certificate or credit note. The booking service checks it as it prices.'
                        : why?.credit
                        ? `${why.credit.credit.code} has ${formatMoney(why.credit.balance, { cents: true })} on it.`
                        : 'The code on the certificate or credit note.'
                  }
                >
                  <Input value={creditCode} autoCapitalize="characters" disabled={!usesCredit} onChange={(e) => setCreditCode(e.target.value.toUpperCase())} placeholder="Optional" />
                </Field>
              </div>
              {usesCredit && customerCredits.length > 0 && !creditCode && (
                <Notice
                  title={`${state.customers.find((c) => c.id === chosenCustomer)?.name} has credit`}
                  action={
                    <Button size="small" onClick={() => setCreditCode(customerCredits[0].code)}>
                      Use {customerCredits[0].code}
                    </Button>
                  }
                >
                  {customerCredits.map((c) => `${c.code} · ${formatMoney(creditBalance(c), { cents: true })}${c.expiresOn ? `, until ${formatCalendarDate(c.expiresOn, 'medium')}` : ''}`).join(' · ')}
                </Notice>
              )}
            </div>,
          )}

          {captainTrip &&
            section(
              'Crew',
              <CaptainField state={state} trip={captainTrip} value={captain} onChange={setCaptain} />,
            )}

          {section(
            'Settlement',
            <div className="grid gap-4">
              <ChoiceCards legend="How is this booking settled?" name="settlement" value={settlement} onChange={setSettlement} options={CONNECTED ? ONLINE_SETTLEMENTS : SETTLEMENTS} />
              {(settlement === 'card_by_phone' || settlement === 'cash') && (
                <Field label="Receipt or terminal reference">
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" />
                </Field>
              )}
              {settlement === 'taken' && (
                <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
                  <Field label="How was it paid?" required hint={summary?.split[0] ? `${formatMoney(summary.split[0].amount, { cents: true })} will be recorded as received.` : undefined}>
                    <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                      {Object.entries(LEDGER_METHODS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Receipt or transfer reference">
                    <Input value={reference} maxLength={128} onChange={(e) => setReference(e.target.value)} autoComplete="off" />
                  </Field>
                </div>
              )}
              {settlement === 'comp' && (
                <Field label="Why is this trip complimentary?" required>
                  <Textarea value={compReason} onChange={(e) => setCompReason(e.target.value)} />
                </Field>
              )}
              {settlement === 'quote' && (
                <Field label="Quote expires" required>
                  <Input type="date" min={today} value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
                </Field>
              )}
            </div>,
          )}
        </div>

        <aside className="sticky top-6 grid gap-4 max-[1100px]:static">
          <Panel className="mb-0">
            <PanelHead title="Summary" sub={evaluation.yacht && evaluation.experience ? `${evaluation.experience.name} on ${evaluation.yacht.name}` : undefined} />
            <PanelBody>
              {summary ? (
                <PriceBreakdown
                  lines={summary.lines}
                  total={summary.total}
                  split={settlement === 'quote' ? undefined : summary.split}
                  caption={settlement === 'quote' ? 'Sent as a quote. The payment schedule is written when it is accepted.' : undefined}
                />
              ) : CONNECTED && server && !server.ok ? (
                <Notice tone="critical">{server.error}</Notice>
              ) : (
                <p className="text-[13px] text-muted">{CONNECTED && evaluation.yacht ? 'Pricing with the booking service…' : 'Complete the trip to see the price.'}</p>
              )}
              {error && <Notice tone="critical" className="mt-4">{error}</Notice>}
              <Button variant="primary" type="submit" className="mt-5 w-full" disabled={blocked || !summary || busy}>
                {busy ? 'Saving…' : settlement === 'quote' ? 'Create quote' : settlement === 'hold' ? 'Hold the trip' : 'Confirm booking'}
              </Button>
              {blocked && <p className="mt-2 text-center text-xs text-muted">Choose an available time, or save as a quote.</p>}
            </PanelBody>
          </Panel>
          <Panel className="mb-0">
            <PanelHead title="Terms" sub="Snapshotted onto the booking at confirmation." />
            <PanelBody>
              {terms && <PolicySummary terms={terms} />}
            </PanelBody>
          </Panel>
        </aside>
      </form>
    </>
  )
}

/**
 * The booking service's price for the trip as the form stands, asked for a
 * moment after the last change. Null while it's being asked; the answer for
 * an earlier version of the form is never shown.
 *
 * @param {Parameters<typeof previewPrice>[0] | null} trip
 */
function useServerPrice(trip) {
  const key = trip ? JSON.stringify(trip) : ''
  const [answer, setAnswer] = useState(/** @type {{ key: string, result: Awaited<ReturnType<typeof previewPrice>> } | null} */ (null))
  useEffect(() => {
    if (!CONNECTED || !key) return
    const stop = new AbortController()
    const timer = setTimeout(() => {
      previewPrice(JSON.parse(key), stop.signal).then((result) => {
        if (!stop.signal.aborted) setAnswer({ key, result })
      })
    }, 350)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [key])
  return answer?.key === key ? answer.result : null
}
