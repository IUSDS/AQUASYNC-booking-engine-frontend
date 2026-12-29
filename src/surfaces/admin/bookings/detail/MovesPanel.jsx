import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { readMoves } from '../../../../api/reschedule'
import { lookup } from '../../../../domain/bookings'
import { formatDateTime } from '../../../../domain/time'
import { useReport } from '../../reports/useReport'

/**
 * Where a connected booking has been moved from and to, with who asked and
 * why. Not shown for one that never moved.
 *
 * @param {Pick<import('./types').TabProps, 'booking' | 'state'>} props
 */
export function MovesPanel({ booking, state }) {
  const moves = booking.audit.filter((e) => e.action.startsWith('Rescheduled')).length
  const { data, error } = useReport(readMoves, moves ? { uuid: booking.api.id, moves } : null)
  if (!moves) return null
  const yachts = lookup(state).yachts
  const trip = (/** @type {any} */ x) => {
    const yacht = yachts.get(x.yachtId)
    return [x.startsAt && formatDateTime(x.startsAt, yacht?.timezone ?? booking.timezone, 'medium'), yacht?.name, x.guests && `${x.guests} guest${x.guests === 1 ? '' : 's'}`].filter(Boolean).join(' · ')
  }

  return (
    <Panel>
      <PanelHead title="Moves" sub="Every time this booking changed trip or party." />
      <PanelBody>
        {error ? (
          <p className="text-[13px] text-status-critical-fg">The moves couldn’t be read: {error}</p>
        ) : !data ? (
          <p className="text-[13px] text-muted">Reading the moves…</p>
        ) : (
          <ol className="grid gap-4 text-[13px]">
            {/** @type {any[]} */ (data).map((m) => (
              <li key={m.id}>
                <p className="text-muted line-through">{trip(m.from)}</p>
                <p className="font-medium">{trip(m.to)}</p>
                <p className="mt-0.5 text-xs text-muted">{[m.reason, m.note && `“${m.note}”`, m.by, m.at && formatDateTime(m.at, booking.timezone, 'medium')].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ol>
        )}
      </PanelBody>
    </Panel>
  )
}
