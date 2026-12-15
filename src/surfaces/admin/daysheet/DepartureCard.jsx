import { Link } from 'react-router-dom'
import { Panel } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { StatusBadge } from '../../../components/StatusBadge'
import { ASSIGNMENT_STATE } from '../../../domain/status'
import { departureStep, formatSeconds } from '../../../domain/daySheet'
import { formatMoney } from '../../../domain/money'
import { formatTime, localDate, zoneLabel } from '../../../domain/time'
import { describeParty } from '../bookings/detail/words'
import { cx } from '../../../lib/cx'
import { BookingLink } from '../../../components/BookingLink'

/**
 * One departure on the day sheet: when, which hull, which tour, who crews it —
 * and each party sailing on it (one for a private charter, several for a
 * shared trip) with what they still owe, what's unsigned and where they are in
 * check-in.
 *
 * @param {{
 *   departure: import('../../../domain/daySheet').Departure,
 *   state: import('../../../api/store').WorkspaceState,
 *   perms: import('./permissions').DockPermissions,
 *   onDepart: () => void,
 *   onReturn: () => void,
 *   onNoShow: (bookingId: string) => void,
 * }} props
 */
export function DepartureCard({ departure: d, state, perms, onDepart, onReturn, onNoShow }) {
  const today = state.workspace.today
  const zone = zoneLabel(d.starts_at, d.timezone)
  const step = departureStep(d, today)
  const left = d.sailing.find((b) => b.departedAt)?.departedAt
  const back = d.returned ? d.sailing.find((b) => b.returnedAt)?.returnedAt : null
  const lead = d.parties.find((p) => p.booking.status !== 'no_show') ?? d.parties[0]

  return (
    <Panel className="dock-surface mb-0">
      <div className="grid grid-cols-[132px_minmax(0,1fr)_auto] items-start gap-6 px-6 py-5 max-[900px]:grid-cols-[110px_minmax(0,1fr)] max-[600px]:grid-cols-1 max-[600px]:gap-3 max-[600px]:px-4">
        <div>
          <p className="font-display text-[30px] leading-none font-medium tracking-[-1px] tabular-nums max-[600px]:text-[26px]">{formatTime(d.starts_at, d.timezone)}</p>
          <p className="mt-1.5 text-xs font-semibold tracking-[1px] text-muted">{zone}</p>
          <p className="mt-0.5 text-xs text-muted">until {formatTime(d.ends_at, d.timezone)}</p>
        </div>

        <div className="min-w-0">
          <h2 className="font-display text-[19px] leading-snug font-medium tracking-[-0.3px]">
            {d.yacht?.name ?? 'A removed yacht'} <span className="text-muted">·</span> {d.experience?.name ?? 'A removed tour'}
          </h2>
          <p className="mt-1 text-[13px] text-muted">
            {d.yacht?.marina ?? 'Marina not set'} · {d.booked} guest{d.booked === 1 ? '' : 's'} booked
            {d.shared && ` · shared trip, ${d.parties.length} ${d.parties.length === 1 ? 'party' : 'parties'}`}
            {d.aboard > 0 && ` · ${d.aboard} checked in`}
          </p>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13px]" aria-label="Crew">
            {d.crew.length ? (
              d.crew.map((slot) => (
                <li key={slot.key} className="flex items-center gap-2">
                  <Icon name="person" size={15} className="text-muted" />
                  <span className="text-muted">{slot.role}</span>
                  {slot.person && <span className="font-medium">{slot.person.name}</span>}
                  {(!slot.assignment || !['accepted', 'completed'].includes(slot.assignment.state)) && (
                    <StatusBadge status={slot.assignment ? ASSIGNMENT_STATE[/** @type {keyof typeof ASSIGNMENT_STATE} */ (slot.assignment.state)] : 'Unassigned'} />
                  )}
                </li>
              ))
            ) : (
              <li className="text-muted">No crew needed</li>
            )}
          </ul>
        </div>

        <div className="flex flex-col items-end gap-2 max-[900px]:col-span-2 max-[900px]:flex-row max-[900px]:flex-wrap max-[900px]:items-center max-[900px]:justify-start max-[600px]:col-span-1">
          <div className="flex flex-wrap justify-end gap-2">
            {perms.manifest && lead && (
              <Button as={Link} to={`/day-sheet/manifest/${lead.booking.id}`} size="large">
                <Icon name="book" size={16} />
                Manifest
              </Button>
            )}
            {perms.sail && step.step === 'depart' && (
              <Button variant="primary" onClick={onDepart} size="large">
                <Icon name="ship" size={16} />
                Mark departed
              </Button>
            )}
            {perms.sail && step.step === 'return' && (
              <Button variant="primary" onClick={onReturn} size="large">
                <Icon name="check" size={16} />
                Mark returned
              </Button>
            )}
          </div>
          <p className="text-xs text-muted">
            {back
              ? `Left ${formatTime(/** @type {string} */ (left), d.timezone)} · back ${formatTime(back, d.timezone)}`
              : left
                ? `Left the dock ${formatTime(left, d.timezone)}`
                : step.reason}
          </p>
        </div>
      </div>

      <ul aria-label="Parties" className="border-t border-line">
        {d.parties.map((p) => (
          <PartyRow key={p.booking.id} party={p} today={today} perms={perms} onNoShow={() => onNoShow(p.booking.id)} />
        ))}
      </ul>
    </Panel>
  )
}

/**
 * @param {{
 *   party: import('../../../domain/daySheet').Departure['parties'][number],
 *   today: string,
 *   perms: import('./permissions').DockPermissions,
 *   onNoShow: () => void,
 * }} props
 */
function PartyRow({ party, today, perms, onNoShow }) {
  const { booking: b, customer, state, picture } = party
  const date = localDate(b.starts_at, b.timezone)
  const waiting = b.status === 'confirmed'
  const here = b.status === 'checked_in'
  const outstanding = picture.blockers.filter((x) => x.id !== 'date' && x.id !== 'party')
  const hold = b.damageHold

  return (
    <li className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_auto] items-center gap-5 border-t border-line px-6 py-4 first:border-t-0 max-[900px]:grid-cols-[minmax(0,1fr)_auto] max-[600px]:grid-cols-1 max-[600px]:gap-3 max-[600px]:px-4">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-semibold">{customer?.name ?? 'Guest'}</span>
          <StatusBadge status={state.label} />
        </p>
        <p className="mt-1 text-[13px] text-muted">
          {perms.openBooking ? (
            <BookingLink bookingId={b.id} className="font-medium text-accent hover:underline">
              {b.id}
            </BookingLink>
          ) : (
            <span className="font-medium text-ink-soft">{b.id}</span>
          )}{' '}
          · {describeParty(b.party)}
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-4 text-[13px] max-[900px]:order-last max-[900px]:col-span-2 max-[600px]:col-span-1 max-[600px]:grid-cols-2">
        <Fact label="Balance">
          {picture.owed.amount_cents > 0 && b.status === 'confirmed' ? (
            <span className="font-semibold text-status-critical-fg">{formatMoney(picture.owed, { cents: true })} due</span>
          ) : (
            'Settled'
          )}
        </Fact>
        <Fact label="Documents">
          {picture.docs.complete ? (
            'All signed'
          ) : (
            <span className="font-semibold text-status-warning-fg">
              {!picture.docs.agreementSigned ? 'Agreement unsigned' : `${picture.unsigned.length} of ${b.guests.length} waivers unsigned`}
            </span>
          )}
        </Fact>
        <Fact label="Damage hold">
          {!picture.holdAmount ? (
            <span className="text-muted">Not needed</span>
          ) : hold?.state === 'captured' && hold.captured ? (
            <span className="font-semibold text-status-critical-fg">{formatMoney(hold.captured, { cents: true })} charged</span>
          ) : hold?.state === 'released' ? (
            `${formatMoney(picture.holdAmount)} released`
          ) : hold && b.status === 'completed' ? (
            <span className="font-semibold text-status-warning-fg">{hold.report ? 'Damage reported' : 'Unsettled'} · {formatMoney(hold.amount)} held</span>
          ) : hold ? (
            `${formatMoney(picture.holdAmount)} authorized`
          ) : (
            <span className="font-semibold text-status-warning-fg">{formatMoney(picture.holdAmount)} to authorize</span>
          )}
        </Fact>
      </dl>

      <div className="flex flex-col items-end gap-1.5 max-[900px]:col-start-2 max-[900px]:row-start-1 max-[600px]:col-start-1 max-[600px]:row-start-auto max-[600px]:items-stretch">
        <div className="flex flex-wrap justify-end gap-2 max-[600px]:justify-stretch">
          {perms.checkIn && waiting && date === today && (
            <Button as={Link} to={`/day-sheet/check-in/${b.id}`} variant="primary" size="large" className="max-[600px]:flex-1">
              <Icon name="check" size={16} />
              Check in
            </Button>
          )}
          {perms.checkIn && here && (
            <Button as={Link} to={`/day-sheet/check-in/${b.id}`} size="large" className="max-[600px]:flex-1">
              Check-in details
            </Button>
          )}
          {perms.noShow && (waiting || here) && date <= today && (
            <Button variant="danger" onClick={onNoShow} size="large" className="max-[600px]:flex-1">
              No-show
            </Button>
          )}
        </div>
        <p className={cx('max-w-[300px] text-right text-xs max-[600px]:max-w-none max-[600px]:text-left', waiting && outstanding.length ? 'font-medium text-status-warning-fg' : 'text-muted')}>
          {b.checkIn
            ? `Checked in ${formatTime(b.checkIn.at, b.timezone)} · ${b.checkIn.arrived.length} of ${b.guests.length} here${b.checkIn.seconds ? ` · took ${formatSeconds(b.checkIn.seconds)}` : ''}`
            : waiting && date > today
              ? 'Check-in opens on the day'
              : waiting && outstanding.length
                ? `Still to do: ${outstanding.map((x) => x.text.charAt(0).toLowerCase() + x.text.slice(1)).join('; ')}`
                : b.status === 'no_show'
                  ? 'Didn’t arrive'
                  : ''}
        </p>
      </div>
    </li>
  )
}

/** @param {{ label: string, children: import('react').ReactNode }} props */
function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold tracking-[0.6px] text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-ink-soft">{children}</dd>
    </div>
  )
}
