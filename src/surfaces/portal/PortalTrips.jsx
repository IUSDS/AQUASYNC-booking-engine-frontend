import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Notice } from '../../ui/Notice'
import { EmptyState } from '../../ui/EmptyState'
import { StatusBadge } from '../../components/StatusBadge'
import { YachtPhoto } from '../../components/YachtPhoto'
import { PriceBreakdown } from '../../components/PriceBreakdown'
import { PolicySummary } from '../../components/PolicySummary'
import { useToast } from '../../hooks/useToast'
import { acceptQuote } from '../../api/portal'
import { termsFor } from '../../domain/bookings'
import { formatMoney } from '../../domain/money'
import { paymentSchedule } from '../../domain/pricing'
import { platformHost } from '../../domain/settings'
import { BOOKING_STATUS, DOCUMENT_STATE } from '../../domain/status'
import { formatCalendarDate, formatDateTime, localDate } from '../../domain/time'
import { myDocuments, myTrips, nextSteps, quoteCountdown, tripFacts } from '../../domain/portal'
import { cx } from '../../lib/cx'
import { STEP_TONES, usePortal } from './usePortal'

/** @typedef {import('../../api/store').WorkspaceState} State */
/** @typedef {State['bookings'][number]} Booking */

/** @param {{ eyebrow: string, title: string, sub?: string }} props */
export function PortalHeading({ eyebrow, title, sub }) {
  return (
    <header>
      <p className="text-xs font-semibold tracking-[1.4px] text-muted uppercase">{eyebrow}</p>
      <h1 className="mt-2 font-display text-[34px] leading-[1.1] font-medium tracking-[-1px] max-[600px]:text-[28px]">{title}</h1>
      {sub && <p className="mt-2 max-w-[620px] text-[15px] leading-relaxed text-ink-soft">{sub}</p>}
    </header>
  )
}

/**
 * An upcoming trip: the boat, when, and what to do next.
 *
 * @param {{ booking: Booking, state: State }} props
 */
function TripCard({ booking: b, state }) {
  const f = tripFacts(state, b)
  const steps = nextSteps(state, b)
  return (
    <article className="grid grid-cols-[240px_minmax(0,1fr)] overflow-hidden rounded-[24px] bg-white shadow-[0_10px_30px_#1726380d] max-[720px]:grid-cols-1">
      <div className="relative min-h-[180px] overflow-hidden bg-[#dfe8f4] max-[720px]:aspect-[2/1] max-[720px]:min-h-0">
        <YachtPhoto photo={f.photo} sizes="(max-width: 720px) calc(100vw - 32px), 240px" alt="" className="absolute inset-0 size-full object-cover" />
      </div>
      <div className="p-6 max-[600px]:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)]} />
          <span className="text-xs text-muted">{b.id}</span>
        </div>
        <h2 className="mt-3 font-display text-[22px] leading-tight font-medium tracking-[-0.4px]">{f.experience?.name}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {f.yacht?.name} · {formatDateTime(b.starts_at, b.timezone)}
        </p>
        <p className="mt-0.5 text-[13px] text-muted">
          {f.party} · from {f.marina}
        </p>
        {steps.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Next steps">
            {steps.map((st) => (
              <li key={st.id} className={cx('rounded-full px-3 py-1.5 text-xs font-medium', STEP_TONES[st.tone])}>
                {st.text}
              </li>
            ))}
          </ul>
        )}
        <Button as={Link} to={`/my-trips/trips/${b.id}`} variant="primary" className="mt-5">
          Manage trip
        </Button>
      </div>
    </article>
  )
}

/** Trips (Screen 2): what's ahead with what to do next, saved quotes, and past trips. */
export function PortalTripsPage() {
  const { state, customer } = usePortal()
  if (!customer) return null
  const today = state.workspace.today
  const { upcoming, past, quotes } = myTrips(state, customer.id)
  const live = quotes.filter((q) => !quoteCountdown(q, today).expired)
  const names = new Map(state.experiences.map((x) => [x.id, x.name]))

  return (
    <div className="grid gap-8">
      <PortalHeading eyebrow="My Trips" title="Your time on the water." sub={`Hello ${customer.name.split(' ')[0]} — your trip details, payments and documents, in one place.`} />

      {live.length > 0 && (
        <Notice
          title={`${live.length} saved quote${live.length === 1 ? '' : 's'}`}
          action={
            <Button as={Link} to="/my-trips/quotes" size="small">
              Review
            </Button>
          }
        >
          {live.map((q) => `${names.get(q.experienceId)} · ${quoteCountdown(q, today).text.toLowerCase()}`).join(' · ')}
        </Notice>
      )}

      <section aria-label="Upcoming trips" className="grid gap-4">
        <h2 className="text-[17px] font-semibold">Upcoming</h2>
        {upcoming.length ? (
          upcoming.map((b) => <TripCard key={b.id} booking={b} state={state} />)
        ) : (
          <div className="rounded-[24px] bg-white">
            <EmptyState
              icon="ship"
              title="No trips yet — your next adventure starts here."
              action={
                <Button as="a" href={`https://${platformHost(state)}`} variant="primary">
                  Find a trip
                </Button>
              }
            >
              Book online and your trip appears here, with its documents and payments.
            </EmptyState>
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section aria-label="Past trips" className="grid gap-2">
          <h2 className="text-[17px] font-semibold">Past trips</h2>
          <ul className="overflow-hidden rounded-[20px] bg-white">
            {past.map((b) => {
              const f = tripFacts(state, b)
              return (
                <li key={b.id} className="border-t border-line first:border-t-0">
                  <Link to={`/my-trips/trips/${b.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-[#f7f9fc]">
                    <span>
                      <span className="block text-sm font-medium">{f.experience?.name}</span>
                      <span className="text-[13px] text-muted">
                        {f.yacht?.name} · {formatCalendarDate(f.date, 'medium')} · {b.id}
                      </span>
                    </span>
                    <StatusBadge status={BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)]} />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Saved quotes (Screen 2): each with its countdown and the way to book it. */
export function PortalQuotesPage() {
  const { state, customer } = usePortal()
  if (!customer) return null
  const today = state.workspace.today
  const { quotes } = myTrips(state, customer.id)
  const office = state.workspace.letterhead
  return (
    <div className="grid gap-6">
      <PortalHeading eyebrow="My Trips · Quotes" title="Saved quotes" sub="Prices we’ve held for you. Book before a quote expires; after that we check the price and the date again." />
      {quotes.length ? (
        <ul className="grid gap-3">
          {quotes.map((b) => {
            const f = tripFacts(state, b)
            const due = quoteCountdown(b, today)
            return (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] bg-white p-5">
                <div>
                  <p className="text-xs text-muted">{b.id}</p>
                  <h2 className="mt-1 text-[17px] font-semibold">
                    {f.experience?.name} · {f.yacht?.name}
                  </h2>
                  <p className="text-[13px] text-ink-soft">
                    {formatDateTime(b.starts_at, b.timezone)} · {f.party} · {formatMoney(b.price.total, { cents: true })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={cx('rounded-full px-3 py-1.5 text-xs font-medium', due.expired ? STEP_TONES.critical : STEP_TONES.warning)}>{due.text}</span>
                  {due.expired ? (
                    <Button as="a" href={`mailto:${office.email}?subject=${encodeURIComponent(`A fresh quote for ${b.id}`)}`}>
                      Ask for a fresh quote
                    </Button>
                  ) : (
                    <Button as={Link} to={`/my-trips/quotes/${b.id}`} variant="primary">
                      Review and book
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="rounded-[24px] bg-white">
          <EmptyState icon="book" title="No saved quotes">
            When we send you a quote, it waits here until you book it.
          </EmptyState>
        </div>
      )}
    </div>
  )
}

/** One quote: what's included, the terms, and booking it. */
export function PortalQuotePage() {
  const { bookingId = '' } = useParams()
  const { state, customer } = usePortal()
  const navigate = useNavigate()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  if (!customer) return null
  const b = state.bookings.find((x) => x.id === bookingId && x.customerId === customer.id && x.status === 'quote')
  if (!b?.quote) {
    return (
      <div className="rounded-[24px] bg-white">
        <EmptyState icon="book" title="This quote isn’t here any more" action={<Button as={Link} to="/my-trips/quotes">Saved quotes</Button>}>
          It may have been booked, replaced by a newer quote, or withdrawn.
        </EmptyState>
      </div>
    )
  }
  const today = state.workspace.today
  const f = tripFacts(state, b)
  const due = quoteCountdown(b, today)
  const terms = termsFor(state, b.yachtId, b.experienceId)
  const split = paymentSchedule({ total: b.price.total, deposit: terms.deposit, bookedOn: today, departureDate: localDate(b.starts_at, b.timezone) })
  const book = () => {
    const r = acceptQuote(b.id)
    if (!r.ok) return setError(r.error)
    setConfirming(false)
    toast('Booked — your trip is confirmed')
    navigate(`/my-trips/trips/${b.id}`)
  }

  return (
    <div className="grid gap-6">
      <Link to="/my-trips/quotes" className="text-xs font-semibold text-accent hover:underline">
        ‹ Saved quotes
      </Link>
      <PortalHeading eyebrow={`Quote · ${b.id}`} title={f.experience?.name ?? 'Your trip'} sub={`${f.yacht?.name} · ${formatDateTime(b.starts_at, b.timezone)} · ${f.party} · from ${f.marina}`} />
      <div className="grid grid-cols-[minmax(0,1fr)_360px] items-start gap-5 max-[900px]:grid-cols-1">
        <section className="rounded-[22px] bg-white p-6" aria-label="Terms">
          <h2 className="text-[15px] font-semibold">If plans change</h2>
          <div className="mt-3">
            <PolicySummary terms={terms} />
          </div>
        </section>
        <aside className="grid gap-4 rounded-[22px] bg-white p-6" aria-label="Price">
          <h2 className="text-[15px] font-semibold">Price</h2>
          <PriceBreakdown lines={b.price.lines} total={b.price.total} split={split.map((x) => ({ label: x.label, due_date: x.due_date, amount: x.amount }))} />
          <p className={cx('rounded-full px-3 py-1.5 text-center text-xs font-medium', due.expired ? STEP_TONES.critical : STEP_TONES.warning)}>{due.text}</p>
          <Button variant="primary" size="large" onClick={() => setConfirming(true)} disabled={due.expired}>
            Book and pay {formatMoney(split[0].amount, { cents: true })}
          </Button>
        </aside>
      </div>

      {confirming && (
        <Modal
          open
          onClose={() => setConfirming(false)}
          title="Book this trip?"
          description={`${f.experience?.name} · ${formatDateTime(b.starts_at, b.timezone)}`}
          footer={
            <>
              <Button onClick={() => setConfirming(false)}>Not yet</Button>
              <Button variant="primary" onClick={book}>
                Pay {formatMoney(split[0].amount, { cents: true })} and book
              </Button>
            </>
          }
        >
          <div className="grid gap-3 text-sm text-ink-soft">
            <p>
              {formatMoney(split[0].amount, { cents: true })} is charged now{split.length > 1 ? `, and ${split.slice(1).map((x) => `${formatMoney(x.amount, { cents: true })} by ${formatCalendarDate(x.due_date, 'medium')}`).join(', ')}` : ''}.
            </p>
            <p>We check the date is still free before anything is charged. Sample workspace — no real card is charged.</p>
            {error && <Notice tone="critical">{error}</Notice>}
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Documents across the trips ahead, each with where it stands. */
export function PortalDocumentsPage() {
  const { state, customer } = usePortal()
  if (!customer) return null
  const { upcoming, past } = myTrips(state, customer.id)
  const trips = [...upcoming, ...past.filter((b) => b.status === 'completed')].map((b) => ({ b, f: tripFacts(state, b), docs: myDocuments(state, b) })).filter((x) => x.docs.length)
  return (
    <div className="grid gap-6">
      <PortalHeading eyebrow="My Trips · Documents" title="Documents" sub="The charter agreement and each guest’s waiver. Signed copies stay here, exactly as signed." />
      {trips.length ? (
        trips.map(({ b, f, docs }) => (
          <section key={b.id} aria-label={`${b.id} documents`} className="rounded-[22px] bg-white">
            <h2 className="border-b border-line px-6 py-4 text-[15px] font-semibold max-[600px]:px-5">
              {f.experience?.name} <span className="font-normal text-muted">· {formatCalendarDate(f.date, 'medium')} · {b.id}</span>
            </h2>
            <ul>
              {docs.map((d) => (
                <li key={d.key} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-3.5 first:border-t-0 max-[600px]:px-5">
                  <span className="text-sm">
                    <span className="font-medium">{d.title}</span> <span className="text-muted">· {d.who}</span>
                    {d.signed && d.signedAt && <span className="block text-xs text-muted">Signed {formatCalendarDate(d.signedAt.slice(0, 10), 'medium')}</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <StatusBadge status={d.signed ? DOCUMENT_STATE.signed : DOCUMENT_STATE.awaiting} />
                    <Button as={Link} to={`/my-trips/trips/${b.id}/sign/${d.key}`} size="small" variant={d.signed ? 'default' : 'primary'}>
                      {d.signed ? 'View' : 'Review and sign'}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <div className="rounded-[24px] bg-white">
          <EmptyState icon="book" title="Nothing to sign">
            Documents for your trips appear here.
          </EmptyState>
        </div>
      )}
    </div>
  )
}
