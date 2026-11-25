import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getState, subscribe } from '../../api/store'
import { completeCheckout, emailQuote, placeHold, releaseCheckoutHold } from '../../api/checkout'
import { Icon } from '../../ui/Icon'
import { WidgetLayout } from './WidgetLayout'
import { Planner } from './Planner'
import { DateStep, DetailsStep, OptionsStep, PaymentStep, ReviewStep } from './Steps'
import { TripSummary } from './TripSummary'
import { YachtDetails } from './YachtDetails'
import { Confirmation } from './Confirmation'
import { HoldBanner, Stepper } from './parts'
import { evaluateCheckout, firstOpenDate, onlineCatalog, partySize } from './checkout'

/**
 * @typedef {import('./checkout').CheckoutDraft} Draft
 * @typedef {import('../../api/store').WorkspaceState} State
 */

/** Where the flow is: the picker, the five checkout steps, then booked. */
const PLAN = 0
const DATE = 1
const REVIEW = 3
const DETAILS = 4
const PAY = 5
const BOOKED = 6

/**
 * A fresh trip — from the link's deep-link parameters if it has them
 * (PRD §8.2 Screen 1: product-first or a single offering), else the first
 * experience on sale and its first yacht.
 *
 * @param {ReturnType<typeof onlineCatalog>} catalog
 * @param {URLSearchParams} params
 * @param {string} today
 * @returns {Draft}
 */
function startDraft(catalog, params, today) {
  const yachtId = params.get('yacht')
  const entry =
    catalog.find((c) => c.experience.id === params.get('experience')) ?? catalog.find((c) => c.yachts.some((y) => y.yacht.id === yachtId)) ?? catalog[0]
  const yacht = entry?.yachts.find((y) => y.yacht.id === yachtId) ?? entry?.yachts[0]
  return {
    experienceId: entry?.experience.id ?? '',
    yachtId: yacht?.yacht.id ?? '',
    month: today.slice(0, 7),
    date: '',
    slotId: '',
    party: { adults: 2, children: 0, infants: 0 },
    addons: {},
    answers: {},
    notes: '',
    promo: '',
  }
}

/**
 * The booking widget (PRD §8): choose a trip, a departure and extras, see the
 * whole price, reserve, give details, pay — and land on what happens next.
 * Every check is the console's own, in the guest's words; the booking it
 * makes is an ordinary booking in the console and in My Trips.
 */
export function WidgetPage() {
  const state = useSyncExternalStore(subscribe, getState)
  const [params] = useSearchParams()
  const embed = params.get('embed') === '1'
  const catalog = useMemo(() => onlineCatalog(state), [state])
  const today = state.workspace.today

  const [draft, setDraft] = useState(() => startDraft(catalog, params, today))
  const [step, setStep] = useState(PLAN)
  // `agreed` is the total on screen when the guest reserved: payment is held to it, so a price that moves after is shown, not taken.
  const [hold, setHold] = useState(/** @type {{ id: string, expiresAt: string, agreed: import('../../domain/money').Money } | null} */ (null))
  const [contact, setContact] = useState({ name: '', email: '', phone: '' })
  const [consents, setConsents] = useState({ terms: false, marketing: false })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const [booked, setBooked] = useState(/** @type {{ id: string, token: string } | null} */ (null))
  const [exploring, setExploring] = useState(false)

  const v = useMemo(() => evaluateCheckout(state, draft, { holdId: hold?.id }), [state, draft, hold])
  const amenityNames = useMemo(() => new Map(state.amenityVocabulary.map((a) => [a.id, a.name])), [state.amenityVocabulary])
  const held = hold ? state.holds.find((h) => h.id === hold.id) : null
  // The sweep has given the departure back: start again from the calendar, choices kept.
  const lapsed = Boolean(hold && held?.status !== 'active')

  // A new step starts at its top — and, embedded, the host page brings the frame into view.
  useEffect(() => {
    window.scrollTo({ top: 0 })
    if (embed && window.parent !== window) window.parent.postMessage({ type: 'aquasync:widget-step' }, '*')
  }, [step, embed])

  if (!catalog.length || !v.experience) {
    return (
      <WidgetLayout embed={embed}>
        <div className="mx-auto max-w-[560px] rounded-card bg-white/90 p-8 text-center">
          <h1 className="font-display text-2xl font-medium">No trips are open for online booking right now</h1>
          <p className="mt-3 text-sm text-muted">
            Call {state.workspace.letterhead.phone} or email {state.workspace.letterhead.email} — we’ll find you a day on the water.
          </p>
        </div>
      </WidgetLayout>
    )
  }

  const change = (/** @type {Partial<Draft>} */ patch) => {
    setDraft((d) => ({ ...d, ...patch }))
    setError(null)
  }

  /** Go to a step. Back to the departure or the extras lets the hold go — the trip is changing. */
  const goTo = (/** @type {number} */ n, /** @type {string | null} */ message = null) => {
    if (n <= 2 && hold) {
      releaseCheckoutHold(hold.id)
      setHold(null)
    }
    setError(message)
    setStep(n)
  }

  const trip = () => ({ slotId: draft.slotId, party: draft.party, addons: v.addons, answers: draft.answers, notes: draft.notes, promo: draft.promo })

  const chooseDeparture = () => {
    if (!v.offering) return
    const first = firstOpenDate(state, { offeringId: v.offering.id, from: today, guests: partySize(draft.party) })
    if (!first) return setError(`No ${v.experience?.name.toLowerCase()} departures on ${v.yacht?.name} are open online for a party this size. Try another yacht, or call us.`)
    const keep = draft.date && draft.date >= today ? draft.date : first
    setDraft((d) => ({ ...d, date: keep, month: keep.slice(0, 7) }))
    goTo(DATE)
  }

  const reserve = () => {
    if (!v.price) return
    // Back on this step with the hold still running: the guest has seen the price again and agrees to it.
    if (hold && !lapsed) {
      setHold({ ...hold, agreed: v.price.total })
      return goTo(DETAILS)
    }
    setBusy(true)
    const r = placeHold(trip())
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setHold({ id: /** @type {string} */ (r.id), expiresAt: /** @type {string} */ (r.expiresAt), agreed: v.price.total })
    goTo(DETAILS)
  }

  const pay = (/** @type {{ number: string, expiry: string, cvc: string }} */ card) => {
    if (!hold || !v.price) return
    setBusy(true)
    const r = completeCheckout({ holdId: hold.id, trip: trip(), contact, consents, card, expectedTotal: hold.agreed })
    setBusy(false)
    if (r.ok) {
      setBooked({ id: /** @type {string} */ (r.id), token: /** @type {string} */ (r.token) })
      setHold(null)
      return setStep(BOOKED)
    }
    if (r.code === 'HOLD_EXPIRED') {
      setHold(null)
      return goTo(DATE, r.error)
    }
    if (r.code === 'PRICE_CHANGED') return goTo(REVIEW, r.error)
    setError(r.error)
  }

  const another = () => {
    setDraft(startDraft(catalog, new URLSearchParams(), today))
    setContact({ name: '', email: '', phone: '' })
    setConsents({ terms: false, marketing: false })
    setBooked(null)
    goTo(PLAN)
  }

  const details = v.yacht && <YachtDetails yacht={v.yacht} amenityNames={amenityNames} open={exploring} onClose={() => setExploring(false)} />

  if (step === BOOKED && booked) {
    return (
      <WidgetLayout embed={embed}>
        <Confirmation state={state} bookingId={booked.id} token={booked.token} embed={embed} onAnother={another} />
      </WidgetLayout>
    )
  }

  if (step === PLAN) {
    return (
      <WidgetLayout embed={embed}>
        <Planner catalog={catalog} draft={draft} onChange={change} onExplore={() => setExploring(true)} onContinue={chooseDeparture} error={error} />
        {details}
      </WidgetLayout>
    )
  }

  const steps = {
    1: <DateStep state={state} draft={draft} view={v} holdId={hold?.id ?? null} onChange={change} onBack={() => goTo(PLAN)} onNext={() => goTo(2)} />,
    2: <OptionsStep view={v} draft={draft} onChange={change} onBack={() => goTo(DATE)} onNext={() => goTo(REVIEW)} />,
    3: (
      <ReviewStep
        view={v}
        draft={draft}
        onChange={change}
        onBack={() => goTo(2)}
        onReserve={reserve}
        reserving={busy}
        error={error}
        onEmailQuote={(to) => emailQuote({ trip: trip(), contact: { ...to, phone: '' } })}
      />
    ),
    4: (
      <DetailsStep
        view={v}
        contact={contact}
        onContact={setContact}
        consents={consents}
        onConsents={setConsents}
        company={state.workspace.company}
        onBack={() => goTo(REVIEW)}
        onNext={() => goTo(PAY)}
        disabled={lapsed}
      />
    ),
    5: <PaymentStep view={v} contact={contact} party={draft.party} onBack={() => goTo(DETAILS)} onPay={pay} paying={busy} error={error} disabled={lapsed} />,
  }

  return (
    <WidgetLayout embed={embed}>
      <div className="mx-auto max-w-[1180px]">
        <Stepper current={step} onGo={(n) => goTo(n)} />
        {step === DATE && error && (
          <p role="alert" className="mb-5 flex gap-2 rounded-[20px] bg-status-warning-bg px-5 py-3.5 text-sm text-status-warning-fg">
            <Icon name="clock" size={17} className="mt-px shrink-0" />
            {error}
          </p>
        )}
        {hold && step >= DETAILS && <HoldBanner expiresAt={hold.expiresAt} expired={lapsed} />}
        <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5 max-[1000px]:grid-cols-1">
          {lapsed && step >= DETAILS ? (
            <section className="rounded-card bg-white/90 p-7 max-[600px]:p-5">
              <h2 className="font-display text-[23px] font-[550] tracking-[-0.5px]">Your reservation window ended</h2>
              <p className="mt-2 text-sm text-muted">We held the departure for {state.workspace.scheduling?.holdMinutes ?? 15} minutes and then gave it back. Nothing was charged. Check it’s still free — everything you chose is kept.</p>
              <button type="button" onClick={() => goTo(DATE)} className="mt-5 inline-flex items-center gap-2 rounded-btn bg-accent px-6 py-3 text-sm font-medium text-white hover:bg-accent-strong">
                Check availability again
                <Icon name="arrow" size={16} />
              </button>
            </section>
          ) : (
            steps[/** @type {1|2|3|4|5} */ (step)]
          )}
          <TripSummary view={v} party={draft.party} onExplore={() => setExploring(true)} lines={step !== REVIEW} />
        </div>
      </div>
      {details}
    </WidgetLayout>
  )
}
