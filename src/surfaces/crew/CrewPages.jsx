import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Notice } from '../../ui/Notice'
import { EmptyState } from '../../ui/EmptyState'
import { Field, Textarea } from '../../ui/Field'
import { StatusBadge } from '../../components/StatusBadge'
import { useToast } from '../../hooks/useToast'
import { crewAct } from '../../api/crewApp'
import { contactOf } from '../../domain/bookings'
import { DOCUMENT_STATE, BOOKING_STATUS } from '../../domain/status'
import { myCertificateAlerts, myWork, offerFate, opsAnswers, tripCard, weatherCall } from '../../domain/crewApp'
import { manifestFor } from '../../domain/daySheet'
import { formatCalendarDate, formatDateTime, formatDuration, formatTime, relativeDay, zoneLabel } from '../../domain/time'
import { GUEST_TYPES } from '../admin/bookings/detail/words'
import { useClock } from '../../hooks/useClock'
import { useCrew } from './useCrew'

/** @typedef {import('../../domain/crewApp').TripCard} TripCard */

/**
 * A trip as a card: when, which yacht, which role, and where it stands.
 *
 * @param {{ trip: TripCard, today: string, to: string, children?: import('react').ReactNode, pending?: string | null }} props
 */
function TripTile({ trip: t, today, to, children, pending = null }) {
  const b = t.booking
  return (
    <article className="rounded-[22px] border border-white/60 bg-white/85 p-4 shadow-[0_8px_24px_#17263810]">
      <Link to={to} className="block">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.6px] text-muted uppercase">
              {relativeDay(t.date, today)} · {formatTime(b.starts_at, b.timezone)} {zoneLabel(b.starts_at, b.timezone)}
            </p>
            <p className="mt-1 font-display text-[19px] leading-tight font-medium tracking-[-0.3px]">{t.yacht?.name ?? 'A yacht'}</p>
            <p className="text-[13px] text-ink-soft">
              {t.experience?.name} · {formatDuration(t.minutes)} · {t.guests} guests
            </p>
          </div>
          <span className="flex flex-col items-end gap-1">
            <span className="rounded-[20px] bg-accent-wash px-[11px] py-1.5 text-[11px] font-medium text-tab-selected-fg">{t.assignment.role}</span>
            {b.status !== 'confirmed' && <StatusBadge status={BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)]} />}
          </span>
        </div>
        <p className="mt-2 text-[13px] text-muted">{t.marina}</p>
      </Link>
      {pending && <p className="mt-3 rounded-[12px] bg-status-warning-bg px-3 py-2 text-[12.5px] font-medium text-status-warning-fg">{pending} — waiting to sync</p>}
      {children}
    </article>
  )
}

/**
 * Accept or decline, with a confirmation — and, without signal, queued.
 *
 * @param {{ trip: TripCard, compact?: boolean }} props
 */
function OfferActions({ trip: t, compact = false }) {
  const toast = useToast()
  const [asking, setAsking] = useState(/** @type {null | 'accept' | 'decline'} */ (null))
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const act = () => {
    const r = crewAct({ kind: /** @type {'accept' | 'decline'} */ (asking), bookingId: t.booking.id, assignmentId: t.assignment.id, reason })
    if (!r.ok) return setError(r.error)
    setAsking(null)
    toast('queued' in r && r.queued ? 'Saved — it’ll send when you’re back in signal' : asking === 'accept' ? `Accepted — you’re on ${t.yacht?.name}` : 'Declined — the office will find someone else')
  }
  return (
    <>
      <div className={compact ? 'mt-3 grid grid-cols-2 gap-2' : 'grid grid-cols-2 gap-2'}>
        <Button size="large" onClick={() => setAsking('decline')}>
          Decline
        </Button>
        <Button size="large" variant="primary" onClick={() => setAsking('accept')}>
          Accept
        </Button>
      </div>
      {asking && (
        <Modal
          open
          onClose={() => setAsking(null)}
          title={asking === 'accept' ? `Accept ${t.assignment.role.toLowerCase()} on ${t.yacht?.name}?` : 'Decline this trip?'}
          description={`${formatDateTime(t.booking.starts_at, t.booking.timezone)} · ${formatDuration(t.minutes)}`}
          footer={
            <>
              <Button onClick={() => setAsking(null)}>Back</Button>
              <Button variant={asking === 'accept' ? 'primary' : 'destructive'} onClick={act}>
                {asking === 'accept' ? 'Accept' : 'Decline'}
              </Button>
            </>
          }
        >
          {asking === 'decline' ? (
            <Field label="Why not?" hint="Optional — it helps the office plan.">
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
            </Field>
          ) : (
            <p className="text-sm text-ink-soft">The office sees it at once{t.marina ? `, and you’re expected at ${t.marina}` : ''}.</p>
          )}
          {error && <Notice tone="critical" className="mt-3">{error}</Notice>}
        </Modal>
      )}
    </>
  )
}

/** Today (Screen 2): today's trips, offers waiting, certificates to renew, and anything that didn't sync. */
export function CrewTodayPage() {
  const { state, person, queue } = useCrew()
  const now = useClock(60000)
  if (!person) return null
  const today = state.workspace.today
  const work = myWork(state, person.id)
  const alerts = myCertificateAlerts(person, today)
  const conflict = state.crewSyncLog.find((x) => x.outcome === 'conflict')
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: state.workspace.timezone, hour: 'numeric', hour12: false }).format(new Date(now)))
  const pendingFor = (/** @type {TripCard} */ t) => queue.find((q) => q.bookingId === t.booking.id && ('assignmentId' in q ? q.assignmentId === t.assignment.id : true))

  return (
    <div className="grid gap-5">
      <div>
        <p className="text-xs font-semibold tracking-[1.4px] text-muted uppercase">{formatCalendarDate(today, 'long')}</p>
        <h1 className="mt-1 font-display text-[28px] leading-tight font-medium tracking-[-0.8px]">
          Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, {person.name.split(' ')[0]}.
        </h1>
      </div>

      {conflict && (
        <Notice tone="warning" title="Something you did offline didn’t go through">
          {conflict.bookingId}: {conflict.message}
        </Notice>
      )}

      {alerts.map((a) => (
        <Notice key={a.certificate.id} tone={a.status.key === 'expired' ? 'critical' : 'warning'} title={`${a.kind.label} · ${a.status.label}`}>
          {a.status.key === 'expired' ? 'You can’t be put on trips that need it until it’s renewed.' : 'Renew it before then, and send the new one to the office.'}
        </Notice>
      ))}

      {work.offers.length > 0 && (
        <section className="grid gap-3" aria-label="Offers waiting">
          <h2 className="text-[15px] font-semibold">Offers waiting · {work.offers.length}</h2>
          {work.offers.map((t) => {
            const q = pendingFor(t)
            return (
              <TripTile key={t.assignment.id} trip={t} today={today} to={`/crew-app/offers/${t.booking.id}/${t.assignment.id}`} pending={q ? (q.kind === 'accept' ? 'Accepted' : 'Declined') : null}>
                {!q && <OfferActions trip={t} compact />}
              </TripTile>
            )
          })}
        </section>
      )}

      <section className="grid gap-3" aria-label="Today’s trips">
        <h2 className="text-[15px] font-semibold">Today</h2>
        {work.today.length ? (
          work.today.map((t) => {
            const q = pendingFor(t)
            return <TripTile key={t.assignment.id} trip={t} today={today} to={`/crew-app/trips/${t.booking.id}`} pending={q ? (q.kind === 'depart' ? 'Marked away' : q.kind === 'return' ? 'Marked back' : null) : null} />
          })
        ) : (
          <EmptyState icon="ship" title="Nothing on today">
            {work.upcoming[0] ? `Next: ${work.upcoming[0].yacht?.name}, ${relativeDay(work.upcoming[0].date, today)}.` : 'Your next trip shows here when you accept one.'}
          </EmptyState>
        )}
      </section>
    </div>
  )
}

/** Offers (Screen 3): waiting, and recently answered — withdrawn ones included, with why. */
export function CrewOffersPage() {
  const { state, person, queue } = useCrew()
  if (!person) return null
  const today = state.workspace.today
  const work = myWork(state, person.id)
  return (
    <div className="grid gap-5">
      <h1 className="font-display text-[26px] font-medium tracking-[-0.6px]">Offers</h1>
      <section className="grid gap-3" aria-label="Waiting for your answer">
        <h2 className="text-[15px] font-semibold">Waiting for your answer{work.offers.length ? ` · ${work.offers.length}` : ''}</h2>
        {work.offers.length ? (
          work.offers.map((t) => {
            const q = queue.find((x) => 'assignmentId' in x && x.assignmentId === t.assignment.id)
            return (
              <TripTile key={t.assignment.id} trip={t} today={today} to={`/crew-app/offers/${t.booking.id}/${t.assignment.id}`} pending={q ? (q.kind === 'accept' ? 'Accepted' : 'Declined') : null}>
                {!q && <OfferActions trip={t} compact />}
              </TripTile>
            )
          })
        ) : (
          <EmptyState icon="bell" title="No offers waiting">
            New offers arrive here, and by text.
          </EmptyState>
        )}
      </section>
      {work.answered.length > 0 && (
        <section className="grid gap-2" aria-label="Answered">
          <h2 className="text-[15px] font-semibold">Answered</h2>
          {work.answered.map((t) => {
            const fate = offerFate(state, t)
            return (
              <Link key={t.assignment.id} to={`/crew-app/offers/${t.booking.id}/${t.assignment.id}`} className="flex items-center justify-between gap-3 rounded-[16px] bg-white/70 px-4 py-3 text-[13px]">
                <span>
                  <span className="font-medium">{t.yacht?.name}</span> · {relativeDay(t.date, today)} · {t.assignment.role}
                  <span className="block text-xs text-muted">{fate.text}</span>
                </span>
                <StatusBadge status={fate.label} />
              </Link>
            )
          })}
        </section>
      )}
    </div>
  )
}

/** One offer (Screen 3): the trip, and accept or decline — or why it can't be answered any more. */
export function CrewOfferPage() {
  const { bookingId = '', assignmentId = '' } = useParams()
  const { state, person, queue } = useCrew()
  if (!person) return null
  const b = state.bookings.find((x) => x.id === bookingId)
  const a = b?.assignments.find((x) => x.id === assignmentId && x.crewId === person.id)
  if (!b || !a) return <EmptyState icon="bell" title="This offer isn’t yours any more">It may have gone to someone else. Check Offers.</EmptyState>
  const t = tripCard(state, b, a)
  const fate = offerFate(state, t)
  const q = queue.find((x) => 'assignmentId' in x && x.assignmentId === a.id)
  return (
    <div className="grid gap-4">
      <Link to="/crew-app/offers" className="text-xs font-semibold text-accent">
        ‹ Offers
      </Link>
      <div>
        <p className="text-xs font-semibold tracking-[1px] text-muted uppercase">{a.role} offer</p>
        <h1 className="mt-1 font-display text-[26px] leading-tight font-medium tracking-[-0.6px]">
          {t.yacht?.name} · {t.experience?.name}
        </h1>
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-[20px] bg-white/85 p-4 text-sm">
        <Fact label="When">{formatDateTime(b.starts_at, b.timezone)}</Fact>
        <Fact label="How long">{formatDuration(t.minutes)}</Fact>
        <Fact label="From">{t.marina}</Fact>
        <Fact label="Party">{t.guests} guests</Fact>
      </dl>
      {a.state === 'offered' ? (
        q ? (
          <Notice tone="warning">You {q.kind === 'accept' ? 'accepted' : 'declined'} this without signal. It sends when you’re back online — and if the trip changed meanwhile, you’ll be told.</Notice>
        ) : (
          <OfferActions trip={t} />
        )
      ) : (
        <Notice tone={fate.label === 'Withdrawn' ? 'warning' : 'success'} title={fate.label}>
          {fate.text}
        </Notice>
      )}
      {a.state === 'accepted' && (
        <Button as={Link} to={`/crew-app/trips/${b.id}`} size="large">
          Open the trip
        </Button>
      )}
    </div>
  )
}

/** @param {{ label: string, children: import('react').ReactNode }} props */
function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  )
}

/** Trip detail (Screen 4): everything for the trip, the weather call, and away / back for the captain. */
export function CrewTripPage() {
  const { bookingId = '' } = useParams()
  const { state, person, queue } = useCrew()
  const toast = useToast()
  const now = useClock(60000)
  const [returning, setReturning] = useState(false)
  const [damaged, setDamaged] = useState('no')
  const [report, setReport] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  if (!person) return null
  const b = state.bookings.find((x) => x.id === bookingId)
  const a = b?.assignments.find((x) => x.crewId === person.id && ['accepted', 'completed'].includes(x.state))
  if (!b || !a) return <EmptyState icon="ship" title="Not one of your trips">It may have been reassigned. Check Today.</EmptyState>
  const t = tripCard(state, b, a)
  const weather = weatherCall(b, now)
  const answers = opsAnswers(state, b)
  const dietary = b.guests.filter((g) => g.answers.dietary).map((g) => `${g.name ?? 'A guest'}: ${g.answers.dietary}`)
  const crew = b.assignments.filter((x) => ['accepted', 'completed'].includes(x.state)).map((x) => ({ role: x.role, name: state.crew.find((c) => c.id === x.crewId)?.name ?? '—' }))
  const captain = a.role === 'Captain'
  const pending = queue.find((q) => q.bookingId === b.id && (q.kind === 'depart' || q.kind === 'return'))
  const office = state.workspace.letterhead
  const waiting = b.status === 'confirmed'

  const depart = () => {
    const r = crewAct({ kind: 'depart', bookingId: b.id })
    if (!r.ok) return toast(r.error)
    toast('queued' in r && r.queued ? 'Saved — it’ll send when you’re back in signal' : 'Away — have a good trip')
  }
  const back = () => {
    if (damaged === 'yes' && report.trim().length < 5) return setError('Say what was damaged, so the dock knows what to look at.')
    const r = crewAct({ kind: 'return', bookingId: b.id, report: damaged === 'yes' ? report : '' })
    if (!r.ok) return setError(r.error)
    setReturning(false)
    toast('queued' in r && r.queued ? 'Saved — it’ll send when you’re back in signal' : damaged === 'yes' ? 'Back — the dock will check the damage' : 'Back — trip complete')
  }

  return (
    <div className="grid gap-4">
      <Link to="/crew-app" className="text-xs font-semibold text-accent">
        ‹ Today
      </Link>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[1px] text-muted uppercase">
            {a.role} · {b.id}
          </p>
          <h1 className="mt-1 font-display text-[26px] leading-tight font-medium tracking-[-0.6px]">{t.yacht?.name}</h1>
          <p className="text-[13px] text-ink-soft">{t.experience?.name}</p>
        </div>
        <StatusBadge status={BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)]} />
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-[20px] bg-white/85 p-4 text-sm">
        <Fact label="Departs">{formatDateTime(b.starts_at, b.timezone)}</Fact>
        <Fact label="Back">{formatTime(b.ends_at, b.timezone)} {zoneLabel(b.ends_at, b.timezone)}</Fact>
        <Fact label="From">{t.marina}</Fact>
        <Fact label="Party">
          {t.guests} guests{b.checkIn ? ` · ${b.checkIn.arrived.length} checked in` : ''}
        </Fact>
        <Fact label="Lead guest">{contactOf(b, state)?.name ?? '—'}</Fact>
        <Fact label="Crew">{crew.map((c) => `${c.role} ${c.name.split(' ')[0]}`).join(', ')}</Fact>
      </dl>
      <Notice tone={/** @type {any} */ (weather.tone === 'critical' ? 'critical' : weather.tone === 'success' ? 'success' : weather.tone === 'warning' ? 'warning' : 'info')} title={weather.label}>
        {weather.due ? `Decision window: ${formatDateTime(weather.due, b.timezone)}. The office makes the call; the platform never cancels on its own.` : 'The office makes any weather call.'}
      </Notice>
      {t.experience?.itinerary && (
        <section className="rounded-[20px] bg-white/85 p-4 text-sm">
          <h2 className="font-semibold">Itinerary</h2>
          <p className="mt-1 leading-relaxed text-ink-soft">{t.experience.itinerary}</p>
        </section>
      )}
      {(answers.length > 0 || dietary.length > 0 || b.notes) && (
        <section className="rounded-[20px] bg-white/85 p-4 text-sm">
          <h2 className="font-semibold">Requests</h2>
          <ul className="mt-2 grid gap-2 text-ink-soft">
            {answers.map((x) => (
              <li key={x.label}>
                <span className="block text-xs text-muted">{x.label}</span>
                {x.answer}
              </li>
            ))}
            {dietary.map((d) => (
              <li key={d}>{d}</li>
            ))}
            {b.notes && <li>“{b.notes}”</li>}
          </ul>
        </section>
      )}
      <Button as={Link} to={`/crew-app/trips/${b.id}/manifest`} size="large">
        Manifest
      </Button>
      {captain && !pending && (
        <>
          {waiting && <p className="text-center text-[13px] text-muted">The dock checks the party in first. You can mark the boat away once everyone is.</p>}
          {b.status === 'checked_in' && (
            <Button size="large" variant="primary" onClick={depart}>
              Mark away
            </Button>
          )}
          {b.status === 'in_progress' && (
            <Button size="large" variant="primary" onClick={() => setReturning(true)}>
              Mark back at the dock
            </Button>
          )}
        </>
      )}
      {pending && <Notice tone="warning">{pending.kind === 'depart' ? 'Marked away' : 'Marked back'} without signal — it sends when you’re back online.</Notice>}
      <div className="grid grid-cols-2 gap-2">
        <Button as="a" href={`tel:${office.phone.replace(/\s/g, '')}`} size="large">
          Call the office
        </Button>
        <Button as="a" href={`mailto:${office.email}?subject=${encodeURIComponent(`${b.id} — ${t.yacht?.name}`)}`} size="large">
          Email the office
        </Button>
      </div>

      {returning && (
        <Modal
          open
          onClose={() => setReturning(false)}
          title="Back at the dock?"
          description={`${t.yacht?.name} · ${b.id}`}
          footer={
            <>
              <Button onClick={() => setReturning(false)}>Not yet</Button>
              <Button variant="primary" onClick={back}>
                Mark back
              </Button>
            </>
          }
        >
          <fieldset className="grid gap-2 text-sm">
            <legend className="mb-1 font-medium">Anything damaged?</legend>
            <label className="flex items-center gap-2.5">
              <input type="radio" name="damage" checked={damaged === 'no'} onChange={() => setDamaged('no')} className="size-4 accent-accent" /> No, all fine
            </label>
            <label className="flex items-center gap-2.5">
              <input type="radio" name="damage" checked={damaged === 'yes'} onChange={() => setDamaged('yes')} className="size-4 accent-accent" /> Yes — the dock should look
            </label>
          </fieldset>
          {damaged === 'yes' && (
            <Field label="What was damaged?" className="mt-3" hint="The dock inspects and settles any damage hold." required>
              <Textarea value={report} onChange={(e) => setReport(e.target.value)} rows={2} />
            </Field>
          )}
          {error && <Notice tone="critical" className="mt-3">{error}</Notice>}
        </Modal>
      )}
    </div>
  )
}

/** Manifest (Screen 5): who's aboard, what matters at sea, and what's signed. */
export function CrewManifestPage() {
  const { bookingId = '' } = useParams()
  const navigate = useNavigate()
  const { state, person } = useCrew()
  if (!person) return null
  const m = manifestFor(state, bookingId)
  const mine = m?.parties.some((p) => p.booking.assignments.some((a) => a.crewId === person.id && ['accepted', 'completed'].includes(a.state))) || m?.departure.crew.some((c) => c.person?.id === person.id)
  if (!m || !mine) return <EmptyState icon="book" title="No manifest">It isn’t one of your trips.</EmptyState>
  return (
    <div className="grid gap-4">
      <button type="button" onClick={() => navigate(-1)} className="justify-self-start text-xs font-semibold text-accent">
        ‹ Trip
      </button>
      <div>
        <p className="text-xs font-semibold tracking-[1px] text-muted uppercase">Manifest · {m.present === null ? `${m.guests} booked` : `${m.present} aboard`}</p>
        <h1 className="mt-1 font-display text-[24px] font-medium tracking-[-0.5px]">
          {m.departure.yacht?.name} · {formatTime(m.departure.starts_at, m.departure.timezone)}
        </h1>
      </div>
      {m.parties.map((p) => (
        <section key={p.booking.id} className="rounded-[20px] bg-white/85 p-4">
          <h2 className="text-sm font-semibold">
            {p.customer?.name} <span className="font-normal text-muted">· {p.booking.id}</span>
          </h2>
          {p.booking.answers.emergency && <p className="mt-1 text-[13px] font-medium text-status-critical-fg">Emergency: {p.booking.answers.emergency}</p>}
          <ul className="mt-3 grid gap-2">
            {p.guests.map((g, i) => (
              <li key={g.id} className="flex items-start justify-between gap-3 border-t border-line pt-2 text-[13px] first:border-0 first:pt-0">
                <span>
                  <span className="font-medium">{g.name ?? `Guest ${i + 1}`}</span> <span className="text-muted">· {GUEST_TYPES[/** @type {keyof typeof GUEST_TYPES} */ (g.type)]}</span>
                  {Object.entries(g.answers).map(([k, v]) => (
                    <span key={k} className="block text-xs text-ink-soft">
                      {m.perGuest.find((q) => q.id === k)?.label ?? k}: {v}
                    </span>
                  ))}
                </span>
                <span className="flex flex-col items-end gap-1">
                  <StatusBadge status={DOCUMENT_STATE[/** @type {keyof typeof DOCUMENT_STATE} */ (g.waiver)]} />
                  {g.present !== null && <span className="text-[11px] text-muted">{g.present ? 'Aboard' : 'Not here'}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** My schedule (Screen 6): every trip ahead, by day. */
export function CrewSchedulePage() {
  const { state, person } = useCrew()
  if (!person) return null
  const today = state.workspace.today
  const work = myWork(state, person.id)
  const ahead = [...work.today, ...work.upcoming]
  /** @type {Map<string, TripCard[]>} */
  const days = new Map()
  for (const t of ahead) days.set(t.date, [...(days.get(t.date) ?? []), t])
  return (
    <div className="grid gap-5">
      <h1 className="font-display text-[26px] font-medium tracking-[-0.6px]">Schedule</h1>
      {days.size ? (
        [...days.entries()].map(([date, trips]) => (
          <section key={date} className="grid gap-2">
            <h2 className="text-[13px] font-semibold text-muted first-letter:uppercase">
              {relativeDay(date, today)} · {formatCalendarDate(date, 'weekday')}
            </h2>
            {trips.map((t) => (
              <TripTile key={t.assignment.id} trip={t} today={today} to={`/crew-app/trips/${t.booking.id}`} />
            ))}
          </section>
        ))
      ) : (
        <EmptyState icon="calendar" title="Nothing booked ahead">
          Trips you accept appear here.
        </EmptyState>
      )}
    </div>
  )
}
