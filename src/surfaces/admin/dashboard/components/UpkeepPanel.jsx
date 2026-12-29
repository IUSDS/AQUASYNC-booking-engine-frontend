import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { CERTIFICATE_DAYS, SERVICE_DAYS, readUpkeep } from '../../../../api/expiring'
import { lookup } from '../../../../domain/bookings'
import { formatCalendarDate, relativeDay } from '../../../../domain/time'
import { cx } from '../../../../lib/cx'
import { useReport } from '../../reports/useReport'

/**
 * Yacht certificates about to lapse and services about to fall due. Only shown
 * when there's something on it, or when it couldn't be read.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
export function UpkeepPanel({ state }) {
  const { data, error } = useReport(readUpkeep, {})
  const rows = /** @type {{ id: string, yachtId: string, kind: 'certificate' | 'service', what: string, on: string }[] | null} */ (data)
  if (!error && !rows?.length) return null
  const yachts = lookup(state).yachts
  const today = state.workspace.today

  return (
    <Panel className="mt-[22px]">
      <PanelHead title="Certificates and services due" sub={`Yacht certificates lapsing within ${CERTIFICATE_DAYS} days, and services due within ${SERVICE_DAYS}.`} />
      {error ? (
        <p className="px-6 py-5 text-[13px] text-status-critical-fg">These couldn’t be read: {error}</p>
      ) : (
        <Table label="Certificates and services due">
          <thead>
            <tr>
              <Th>Yacht</Th>
              <Th>What</Th>
              <Th>Date</Th>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((x) => (
              <tr key={`${x.kind}-${x.id}`}>
                <Td>
                  <Link to={x.kind === 'certificate' ? `/fleet/${x.yachtId}/certificates` : '/fleet/maintenance'} className="font-medium text-accent hover:underline">
                    {yachts.get(x.yachtId)?.name ?? 'Yacht'}
                  </Link>
                </Td>
                <Td>{x.what}</Td>
                <Td>
                  <span className={cx(x.on < today && 'font-semibold text-status-critical-fg')}>
                    {x.on < today ? (x.kind === 'certificate' ? 'Expired ' : 'Overdue since ') : ''}
                    {formatCalendarDate(x.on, 'medium')}
                  </span>
                  <CellSub>{relativeDay(x.on, today)}</CellSub>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  )
}
