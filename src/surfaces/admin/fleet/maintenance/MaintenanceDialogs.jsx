import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { allYachts } from '../../../../domain/bookings'
import { windowLabel } from '../../../../domain/yachts'
import { formatCalendarDate } from '../../../../domain/time'
import { cancelMaintenance, deleteMaintenance, deleteServiceEntry, liftBlackout } from '../../../../api/fleet'
import { canStore } from '../../../../api/source'
import { MaintenanceDialog } from './MaintenanceDialog'
import { ServiceDialog } from './ServiceDialog'
import { BlackoutDialog } from './BlackoutDialog'

/**
 * A dialog for taking a hull out of use, or putting it back.
 *
 * `yachtId`, `yachtIds` and `from` start a new window or blackout on the yacht
 * and day it was asked for — the calendar's "Block for maintenance" on Sea
 * Breeze, Saturday.
 *
 * @typedef {{
 *   kind: 'maintenance'|'editWindow'|'signoff'|'log'|'cancelWindow'|'deleteWindow'|'deleteLog'|'blackout'|'editBlackout'|'lift',
 *   record?: any,
 *   yachtId?: string,
 *   yachtIds?: string[],
 *   from?: string,
 * } | null} FleetDialog
 */

/**
 * Hosts whichever maintenance, blackout or service-log dialog is open — on
 * Fleet · Maintenance & blackouts, and on the calendar, where a hull is
 * blocked from the day it's looked at. Both run the same dialogs, so blocking
 * from either says the same thing and flags the same bookings.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   dialog: FleetDialog,
 *   yachtId?: string,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function MaintenanceDialogs({ state, dialog, yachtId, onClose, onDone }) {
  if (!dialog) return null
  const yachtName = (/** @type {string} */ id) => allYachts(state).find((y) => y.id === id)?.name

  switch (dialog.kind) {
    case 'maintenance':
    case 'editWindow':
      return <MaintenanceDialog state={state} record={dialog.record} yachtId={dialog.yachtId ?? yachtId} from={dialog.from} onClose={onClose} onDone={onDone} />
    case 'signoff':
    case 'log':
      return <ServiceDialog state={state} record={dialog.record} yachtId={dialog.yachtId ?? yachtId} onClose={onClose} onDone={onDone} />
    case 'blackout':
    case 'editBlackout':
      return <BlackoutDialog state={state} record={dialog.record} yachtIds={dialog.yachtIds} from={dialog.from} onClose={onClose} onDone={onDone} />
    case 'cancelWindow':
      return (
        <ReasonDialog
          title="Cancel this window?"
          description={`${yachtName(dialog.record.yachtId)} · ${windowLabel(dialog.record)}`}
          notice={
            canStore('maintenanceDetails')
              ? 'The dates open for booking again. The window stays in the history with your reason. Bookings it flagged keep their task until staff close it — each one will say the cause has gone.'
              : 'The dates open for booking again. The booking service doesn’t keep a cancelled window.'
          }
          label="Why is the work off?"
          askReason={canStore('maintenanceDetails')}
          confirmLabel="Cancel window"
          onConfirm={(reason) => cancelMaintenance(dialog.record.id, { reason })}
          onClose={onClose}
          onDone={() => onDone('Maintenance window cancelled')}
        />
      )
    case 'deleteWindow':
      return (
        <ReasonDialog
          title="Delete this window?"
          description={`${yachtName(dialog.record.yachtId)} · ${windowLabel(dialog.record)}`}
          notice="For a window scheduled by mistake: it hasn’t started, so it can go for good and the dates open for booking again. To keep it in the yacht’s history, cancel it instead."
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete window"
          confirmVariant="destructive"
          onConfirm={() => deleteMaintenance(dialog.record.id)}
          onClose={onClose}
          onDone={() => onDone('Maintenance window deleted')}
        />
      )
    case 'deleteLog':
      return (
        <ReasonDialog
          title="Delete this service entry?"
          description={`${yachtName(dialog.record.yachtId)} · ${formatCalendarDate(dialog.record.date, 'medium')} · ${dialog.record.work}`}
          notice={`For an entry made in error — the wrong yacht, or logged twice. It can’t be undone.${dialog.record.windowId ? (canStore('maintenanceDetails') ? ' The maintenance window it signed off stays completed.' : ' The maintenance window it signed off waits for a sign-off again.') : ''}`}
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete entry"
          confirmVariant="destructive"
          onConfirm={() => deleteServiceEntry(dialog.record.id)}
          onClose={onClose}
          onDone={() => onDone('Service entry deleted')}
        />
      )
    case 'lift':
      return (
        <ReasonDialog
          title={`Lift ${dialog.record.name}?`}
          description={windowLabel(dialog.record)}
          notice={canStore('blackoutDetails') ? 'The dates open for booking again. The blackout stays on record with your reason.' : 'The dates open for booking again. The booking service doesn’t keep a lifted blackout.'}
          label="Why is it lifted?"
          askReason={canStore('blackoutDetails')}
          confirmLabel="Lift blackout"
          onConfirm={(reason) => liftBlackout(dialog.record.id, { reason })}
          onClose={onClose}
          onDone={() => onDone('Blackout lifted')}
        />
      )
    default:
      return null
  }
}
