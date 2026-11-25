import { Link } from 'react-router-dom'
import { Icon } from '../../ui/Icon'
import { YachtPhoto } from '../../components/YachtPhoto'
import { PaymentScheduleTracker } from '../../components/PaymentScheduleTracker'
import { bookingView, scheduleLines } from '../../domain/bookings'
import { formatDateTime } from '../../domain/time'
import { downloadCalendarEvent } from '../../lib/ics'
import { partyWords } from './checkout'

/**
 * Booked (PRD §8.2 Screen 8): the reference, the trip with its time zone and
 * where to board, what's been paid and what's next, the documents to sign,
 * the calendar file, and the way into My Trips — so it's plain what happens
 * next.
 *
 * @param {{
 *   state: import('../../api/store').WorkspaceState,
 *   bookingId: string,
 *   token: string,
 *   embed: boolean,
 *   onAnother: () => void,
 * }} props
 */
export function Confirmation({ state, bookingId, token, embed, onAnother }) {
  const b = state.bookings.find((x) => x.id === bookingId)
  if (!b) return null
  const v = bookingView(b, state)
  const yacht = v.yacht
  const waivers = b.waiversRequired ? b.guests.length : 0
  const toSign = b.documents.length + waivers
  const papers = [b.documents.length && 'the charter agreement', waivers && `a waiver for each of your ${waivers} guests`].filter(Boolean).join(' and ')
  // The sample keeps its records in this page, so My Trips opens here rather than in a new tab.
  const manage = `/my-trips/link/${token}`

  return (
    <section aria-labelledby="booked" className="mx-auto max-w-[880px] overflow-hidden rounded-[30px] bg-white shadow-[0_30px_80px_#2846702b]">
      <div className="relative isolate px-8 pt-10 pb-8 text-white max-[600px]:px-5 max-[600px]:pt-8">
        <span className="absolute inset-0 -z-20">
          <YachtPhoto photo={yacht?.hero ?? null} sizes="(max-width: 900px) 100vw, 880px" alt="" eager large />
        </span>
        <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-[#0c2340f2] via-[#0c2340b0] to-[#0c234066]" />
        <span className="grid size-12 place-items-center rounded-full bg-white text-accent">
          <Icon name="check" size={24} />
        </span>
        <h1 id="booked" className="mt-5 font-display text-[40px] leading-tight font-medium tracking-[-1.5px] max-[600px]:text-[30px]">
          You’re booked.
        </h1>
        <p className="mt-2 text-[15px] text-white/85">
          Reference <strong className="font-semibold text-white">{b.id}</strong> · we’ve emailed the confirmation to {b.contact.email}.
        </p>
      </div>

      <div className="grid gap-7 p-8 max-[600px]:p-5">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm max-[600px]:grid-cols-1">
          <div>
            <dt className="text-xs text-muted">Trip</dt>
            <dd className="mt-0.5 font-medium">
              {v.experience?.name} on {yacht?.name}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Departs</dt>
            <dd className="mt-0.5 font-medium">{formatDateTime(b.starts_at, b.timezone, 'long')}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Where to board</dt>
            <dd className="mt-0.5 font-medium">{v.departurePoint || 'We’ll confirm by email'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Party</dt>
            <dd className="mt-0.5 font-medium">{partyWords(b.party)}</dd>
          </div>
        </dl>

        <section aria-labelledby="paid">
          <h2 id="paid" className="mb-3 text-sm font-semibold">
            Payments
          </h2>
          <PaymentScheduleTracker lines={scheduleLines(b, state.workspace.today)} today={state.workspace.today} />
        </section>

        <section aria-labelledby="next" className="rounded-2xl bg-notice p-5">
          <h2 id="next" className="text-sm font-semibold text-ink">
            What happens next
          </h2>
          <ol className="mt-3 grid gap-2.5 text-[13px] leading-relaxed text-notice-fg">
            {toSign > 0 && (
              <li className="flex gap-2.5">
                <Icon name="book" size={16} className="mt-0.5 shrink-0 text-accent" />
                Sign {papers} in My Trips before the day{embed ? '' : ' — the link is in your email too'}.
              </li>
            )}
            <li className="flex gap-2.5">
              <Icon name="money" size={16} className="mt-0.5 shrink-0 text-accent" />
              Pay any balance in My Trips by its date — we’ll remind you.
            </li>
            <li className="flex gap-2.5">
              <Icon name="ship" size={16} className="mt-0.5 shrink-0 text-accent" />
              Arrive 15 minutes early. Your captain will message on the day.
            </li>
          </ol>
        </section>

        <div className="flex flex-wrap gap-2.5">
          <Link to={manage} className="inline-flex items-center gap-2 rounded-btn bg-accent px-6 py-3 text-sm font-medium text-white hover:bg-accent-strong">
            {toSign > 0 ? 'Sign documents & manage your trip' : 'Manage your trip'}
            <Icon name="arrow" size={16} />
          </Link>
          <button
            type="button"
            onClick={() =>
              downloadCalendarEvent(`${b.id}.ics`, {
                uid: `${b.id}@${state.workspace.domains.subdomain}.aquasync.app`,
                title: `${v.experience?.name ?? 'Charter'} · ${yacht?.name ?? ''}`,
                starts: b.starts_at,
                ends: b.ends_at,
                location: v.departurePoint,
                description: `Booking ${b.id} with ${state.workspace.company}. Arrive 15 minutes early.`,
              })
            }
            className="inline-flex items-center gap-2 rounded-btn border border-[#d8e1ee] bg-white px-5 py-3 text-sm font-medium hover:bg-accent-wash"
          >
            <Icon name="calendar" size={16} />
            Add to calendar
          </button>
          <button type="button" onClick={onAnother} className="px-3 py-3 text-sm font-medium text-accent hover:underline">
            Book another trip
          </button>
        </div>
      </div>
    </section>
  )
}
