import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { MovesPanel } from './MovesPanel'

/**
 * Timeline tab (PRD §11.3 Screen 20): every status change, payment, document
 * and override, with its actor, reason and time — audit-grade, newest first.
 *
 * @param {import('./types').TabProps} props
 */
export function TimelineTab({ booking, state }) {
  return (
    <>
      {booking.api?.kind === 'booking' && <MovesPanel booking={booking} state={state} />}
      <Panel>
        <PanelHead title="Timeline" sub={`${booking.audit.length} entries · times in the yacht’s local zone`} />
        <PanelBody>
          <AuditTimeline events={booking.audit} timeZone={booking.timezone} />
        </PanelBody>
      </Panel>
    </>
  )
}
