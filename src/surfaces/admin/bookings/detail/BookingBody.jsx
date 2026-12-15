import { useState } from 'react'
import { YachtPreview } from '../../../../components/YachtPreview'
import { Tabs } from '../../../../ui/Tabs'
import { useToast } from '../../../../hooks/useToast'
import { bookingPath } from '../../../../hooks/useBookingQuickView'
import { permissionsFor } from './tabs'
import { TabSwitch } from './record'
import { BookingAlerts } from './BookingAlerts'
import { BookingActions } from './BookingActions'
import { OverviewTab } from './OverviewTab'
import { GuestsTab } from './GuestsTab'
import { PaymentsTab } from './PaymentsTab'
import { DocumentsTab } from './DocumentsTab'
import { CrewTab } from './CrewTab'
import { TimelineTab } from './TimelineTab'
import { ApiDocumentsTab } from './ApiDocumentsTab'
import { BookingDialogs } from '../dialogs/BookingDialogs'

const TAB_COMPONENTS = {
  overview: OverviewTab,
  guests: GuestsTab,
  payments: PaymentsTab,
  documents: DocumentsTab,
  crew: CrewTab,
  timeline: TimelineTab,
}

/**
 * Everything about a booking under its header: whatever blocks the trip, its
 * tabs, the open tab beside the actions panel, and the dialogs those open.
 *
 * The booking's page and its quick view (the booking opened over another
 * page) both show this, so a booking can be worked the same wherever it's
 * opened. They differ in two things only: how a tab is chosen — the page's
 * tabs are its address, the quick view switches in place (`onTab`) — and
 * where a booking that moves to a new record goes next (`onMoved`).
 *
 * @typedef {{ kind: string, payload?: any } | null} DialogState
 *
 * @param {{
 *   booking: import('../../../../api/store').WorkspaceState['bookings'][number],
 *   view: import('../../../../domain/bookings').BookingView,
 *   state: import('../../../../api/store').WorkspaceState,
 *   tabs: { key: string, path: string, label: string }[],
 *   current: { key: string, path: string, label: string },
 *   onTab?: (path: string) => void,
 *   onMoved: (nextId: string) => void,
 *   preview?: boolean,
 * }} props
 */
export function BookingBody({ booking, view, state, tabs, current, onTab, onMoved, preview = true }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {DialogState} */ (null))
  const perms = permissionsFor(state.session.role)
  const open = (/** @type {string} */ kind, /** @type {any} */ payload) => setDialog({ kind, payload })
  const Tab = current.key === 'documents' && booking.api?.kind === 'booking' ? ApiDocumentsTab : TAB_COMPONENTS[/** @type {keyof typeof TAB_COMPONENTS} */ (current.key)]
  const props = { booking, view, state, perms, open }

  return (
    <TabSwitch.Provider value={onTab ?? null}>
      <BookingAlerts {...props} />

      {preview && view.yacht && <YachtPreview yacht={view.yacht} className="mb-6" />}

      <Tabs
        label="Booking sections"
        className="mb-6"
        {...(onTab
          ? {
              items: tabs.map((t) => ({ key: t.key, label: t.label })),
              value: current.key,
              onChange: (key) => onTab(tabs.find((t) => t.key === key)?.path ?? ''),
            }
          : { items: tabs.map((t) => ({ key: t.key, label: t.label, to: bookingPath(booking.id, t.path), end: true })) })}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          <Tab {...props} />
        </div>
        <BookingActions {...props} />
      </div>

      <BookingDialogs
        dialog={dialog}
        booking={booking}
        view={view}
        state={state}
        onClose={() => setDialog(null)}
        onOpen={open}
        onDone={(message, nextId) => {
          setDialog(null)
          toast(message)
          if (nextId && nextId !== booking.id) onMoved(nextId)
        }}
      />
    </TabSwitch.Provider>
  )
}
