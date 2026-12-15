import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../../../ui/Button'
import { Avatar } from '../../../../ui/Avatar'
import { StatusBadge } from '../../../../components/StatusBadge'
import { ASSIGNMENT_STATE, BOOKING_STATUS } from '../../../../domain/status'
import { formatTime } from '../../../../domain/time'
import { cx } from '../../../../lib/cx'
import { BookingLink } from '../../../../components/BookingLink'

/**
 * One trip on the assignment board: when, which hull, how many, and a row per
 * role it needs. An empty role is a drop target; while a person is held it
 * says, in green or red, whether they can take it.
 *
 * @param {{
 *   trip: ReturnType<typeof import('../../../../domain/crewViews').boardTrips>[number],
 *   state: import('../../../../api/store').WorkspaceState,
 *   canAssign: boolean,
 *   held: import('../../../../api/store').WorkspaceState['crew'][number] | null,
 *   fitFor: (bookingId: string, role: string) => { ok: boolean, reason: string | null } | null,
 *   onDropPerson: (role: string, crewId: string) => void,
 *   onChoose: (role: string, replaces: string | null) => void,
 *   onSend: (assignmentId: string) => void,
 *   onWithdraw: (assignmentId: string, state: string) => void,
 *   onAnswer: (assignmentId: string) => void,
 * }} props
 */
export function TripCard({ trip, state, canAssign, held, fitFor, onDropPerson, onChoose, onSend, onWithdraw, onAnswer }) {
  const b = trip.booking
  const urgent = trip.open > 0 && trip.urgency === 'critical'
  const warn = trip.open > 0 && trip.urgency === 'warning'
  return (
    <article
      className={cx(
        'rounded-panel border bg-white/80 p-5 max-[600px]:p-4',
        urgent ? 'border-status-critical-fg/40' : warn ? 'border-status-warning-fg/40' : trip.conflicts ? 'border-status-critical-fg/30' : 'border-white/70',
      )}
      aria-label={`${b.id}, ${trip.yacht?.name}, ${formatTime(b.starts_at, b.timezone)}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-[17px] font-medium tracking-[-0.3px]">
            {formatTime(b.starts_at, b.timezone)}–{formatTime(b.ends_at, b.timezone)} · {trip.yacht?.name}
          </p>
          <p className="mt-0.5 text-[13px] text-muted">
            {trip.experience?.name} · {b.guests.length} guests ·{' '}
            <BookingLink bookingId={b.id} tab="crew" className="font-medium text-accent hover:underline">
              {b.id}
            </BookingLink>
            {trip.customer ? ` · ${trip.customer.name}` : ''}
          </p>
        </div>
        <span className="flex flex-wrap gap-1.5">
          {trip.open > 0 && (
            <StatusBadge
              status={trip.slots.some((x) => !x.assignment && x.role === 'Captain') ? 'Captain needed' : 'Unassigned'}
            />
          )}
          {trip.open === 0 && trip.waiting === 0 && trip.proposed === 0 && !trip.conflicts && <StatusBadge status="Accepted" />}
          {trip.waiting > 0 && <StatusBadge status="Offered" />}
          <StatusBadge status={BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)]} />
        </span>
      </header>

      {urgent && (
        <p className="mt-2 text-xs font-semibold text-status-critical-fg">
          {trip.days <= 0 ? 'Sails today' : trip.days === 1 ? 'Sails tomorrow' : `Sails in ${trip.days} days`} — {trip.open} role{trip.open === 1 ? '' : 's'} still empty
        </p>
      )}
      {b.crewOverride && <p className="mt-2 text-xs text-status-warning-fg">Confirmed without a captain: “{b.crewOverride.reason}”</p>}

      <ul className="mt-4 grid gap-2">
        {trip.slots.map((slot) => (
          <Slot
            key={slot.key}
            slot={slot}
            state={state}
            canAssign={canAssign}
            fit={!slot.assignment ? fitFor(b.id, slot.role) : null}
            held={held}
            onDropPerson={(crewId) => onDropPerson(slot.role, crewId)}
            onChoose={() => onChoose(slot.role, slot.assignment?.id ?? null)}
            onSend={() => slot.assignment && onSend(slot.assignment.id)}
            onWithdraw={() => slot.assignment && onWithdraw(slot.assignment.id, slot.assignment.state)}
            onAnswer={() => slot.assignment && onAnswer(slot.assignment.id)}
          />
        ))}
      </ul>
    </article>
  )
}

/**
 * @param {{
 *   slot: ReturnType<typeof import('../../../../domain/crewViews').boardTrips>[number]['slots'][number],
 *   state: import('../../../../api/store').WorkspaceState,
 *   canAssign: boolean,
 *   fit: { ok: boolean, reason: string | null } | null,
 *   held: import('../../../../api/store').WorkspaceState['crew'][number] | null,
 *   onDropPerson: (crewId: string) => void,
 *   onChoose: () => void,
 *   onSend: () => void,
 *   onWithdraw: () => void,
 *   onAnswer: () => void,
 * }} props
 */
function Slot({ slot, canAssign, fit, held, onDropPerson, onChoose, onSend, onWithdraw, onAnswer }) {
  const [over, setOver] = useState(false)
  const a = slot.assignment
  const state = a?.state

  if (!a) {
    const ready = Boolean(held && fit)
    return (
      <li
        onDragOver={(e) => {
          if (!canAssign) return
          e.preventDefault()
          e.dataTransfer.dropEffect = fit?.ok === false ? 'none' : 'copy'
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const crewId = e.dataTransfer.getData('text/plain')
          if (crewId) onDropPerson(crewId)
        }}
        className={cx(
          'flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed px-3.5 py-2.5 transition-colors',
          ready && fit?.ok ? 'border-[#2f7a55]/60 bg-[#e8f5ee]' : ready && !fit?.ok ? 'border-status-critical-fg/40 bg-status-critical-bg/40' : over ? 'border-accent bg-accent-wash/60' : 'border-hairline bg-[#f7f9fc]',
        )}
      >
        <span className="w-[92px] shrink-0 text-[13px] font-medium text-ink-soft">{slot.role}</span>
        <span className="min-w-0 flex-1 basis-[180px] text-[13px]">
          {ready ? (
            fit?.ok ? (
              <span className="text-[#2f7a55]">{held?.name} can take this</span>
            ) : (
              <span className="text-status-critical-fg">
                {held?.name}: {fit?.reason}
              </span>
            )
          ) : (
            <span className="text-muted">
              Nobody yet{slot.requiredBecause ? ` · ${slot.requiredBecause.toLowerCase()}` : ''}
            </span>
          )}
        </span>
        {canAssign &&
          (ready && fit?.ok ? (
            <Button size="small" variant="primary" onClick={() => held && onDropPerson(held.id)}>
              Propose {held?.name.split(' ')[0]}
            </Button>
          ) : (
            !held && (
              <Button size="small" onClick={onChoose}>
                Choose
              </Button>
            )
          ))}
      </li>
    )
  }

  return (
    <li
      className={cx(
        'flex flex-wrap items-center gap-3 rounded-xl px-3.5 py-2.5',
        state === 'proposed' ? 'border-2 border-dashed border-accent/40 bg-accent-wash/30' : 'border border-line-soft bg-white',
        slot.conflict && 'border-status-critical-fg/40 bg-status-critical-bg/30',
      )}
    >
      <span className="w-[92px] shrink-0 text-[13px] font-medium text-ink-soft">{slot.role}</span>
      <span className="flex min-w-0 flex-1 basis-[200px] items-center gap-2.5">
        <Avatar name={slot.person?.name} size="small" />
        <span className="min-w-0">
          <Link to={`/crew/people/${slot.person?.id}`} className="text-[13px] font-medium hover:text-accent hover:underline">
            {slot.person?.name ?? 'Someone no longer on the roster'}
          </Link>
          {slot.conflict ? (
            <span className="block text-xs font-medium text-status-critical-fg">Conflict: {slot.conflict}</span>
          ) : (
            slot.warning && <span className="block text-xs text-status-warning-fg">{slot.warning}</span>
          )}
        </span>
      </span>
      <StatusBadge status={ASSIGNMENT_STATE[/** @type {keyof typeof ASSIGNMENT_STATE} */ (state)]} />
      {canAssign && !held && (
        <span className="flex flex-wrap gap-1.5">
          {state === 'proposed' && (
            <Button size="small" variant="primary" onClick={onSend}>
              Send offer
            </Button>
          )}
          {state === 'offered' && (
            <Button size="small" onClick={onAnswer}>
              Record answer
            </Button>
          )}
          <Button size="small" onClick={onChoose}>
            Replace
          </Button>
          <Button size="small" onClick={onWithdraw}>
            {state === 'proposed' ? 'Withdraw' : 'Release'}
          </Button>
        </span>
      )}
    </li>
  )
}
