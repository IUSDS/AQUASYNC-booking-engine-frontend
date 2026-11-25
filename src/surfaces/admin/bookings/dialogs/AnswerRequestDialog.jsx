import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { answerRequest } from '../../../../api/bookings'
import { formatCalendarDate, formatDateTime } from '../../../../domain/time'
import { openRequest } from '../../../../domain/requests'

/**
 * Reply to a guest's request to move their trip, when the answer isn't a
 * rebooking — what they'd like is taken, or there's a question first.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function AnswerRequestDialog({ booking, view, onClose, onDone }) {
  const r = openRequest(booking)
  if (!r) return null
  return (
    <ReasonDialog
      title="Reply to the reschedule request"
      description={`${view.customer?.name} · asked ${formatDateTime(r.at, booking.timezone, 'medium')}`}
      notice={
        <>
          Would suit: {r.dates.map((d) => formatCalendarDate(d, 'weekday')).join(', ')}.{r.note ? ` “${r.note}”` : ''} The trip stays as booked — to move it, rebook instead.
        </>
      }
      label="Your reply"
      confirmLabel="Send reply"
      onConfirm={(answer) => answerRequest(booking.id, r.id, { answer })}
      onClose={onClose}
      onDone={() => onDone(`Reply emailed to ${view.customer?.name ?? 'the guest'}`)}
    />
  )
}
