import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { lookup } from '../../../../domain/bookings'
import { withdrawAssignment } from '../../../../api/crew'
import { CONNECTED } from '../../../../api/source'
import { AssignDialog, ResponseDialog } from '../../crew/dialogs/AssignDialog'

/**
 * Crew dialogs as Booking Detail opens them (PRD §11.3 Screen 20): offering a
 * role or replacing someone, recording an answer, and releasing someone. They
 * are the assignment board's dialogs, opened on one booking — so a booking
 * and the board can never disagree about who may crew a trip.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function AssignCrewDialog({ booking, state, onClose, onDone, payload }) {
  const replaces = payload?.replaces ? (booking.assignments.find((a) => a.id === payload.replaces) ?? null) : null
  return <AssignDialog state={state} booking={booking} role={payload?.role ?? 'Captain'} replaces={replaces} mode="offer" onClose={onClose} onDone={onDone} />
}

/** @param {import('./types').OpenDialogProps} props */
export function RecordAcceptanceDialog({ booking, state, onClose, onDone, payload }) {
  const assignment = booking.assignments.find((a) => a.id === payload?.assignmentId)
  if (!assignment) return null
  return <ResponseDialog state={state} booking={booking} assignment={assignment} onClose={onClose} onDone={onDone} />
}

/** @param {import('./types').OpenDialogProps} props */
export function WithdrawCrewDialog({ booking, state, onClose, onDone, payload }) {
  const assignment = booking.assignments.find((a) => a.id === payload?.assignmentId)
  if (!assignment) return null
  const name = lookup(state).crew.get(assignment.crewId)?.name ?? 'Crew'
  return (
    <ReasonDialog
      title={`Release ${name}?`}
      notice={`${name} is told they’re no longer ${assignment.role.toLowerCase()} on ${booking.id}, and the role goes back on the assignment board.`}
      tone="warning"
      label="Why?"
      confirmLabel={`Release ${name}`}
      confirmVariant="destructive"
      onConfirm={(reason) =>
        CONNECTED && booking.api
          ? import('../../../../api/liveBookings').then((m) => m.withdrawAssignmentOnline(booking.id, assignment.id, { reason }))
          : withdrawAssignment(booking.id, assignment.id, { reason })
      }
      onClose={onClose}
      onDone={() => onDone(`${name} released from ${booking.id}`)}
    />
  )
}
