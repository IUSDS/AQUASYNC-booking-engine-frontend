import { useNavigate } from 'react-router-dom'
import { Icon } from '../../../../ui/Icon'
import { TextLink } from '../../../../ui/TextLink'
import { cx } from '../../../../lib/cx'
import { useBookingQuickView } from '../../../../hooks/useBookingQuickView'

/** The booking tab each kind of task is fixed on. */
const TASK_TABS = { crew: 'crew', balance: 'payments', documents: 'documents' }

/**
 * The task centre (PRD §11.3 Screen 2): exceptions first, statistics second.
 *
 * Everything in the list is a trip that cannot leave as it stands — an
 * unassigned captain, an unpaid balance, an unsigned waiver. Each row opens the
 * booking it belongs to over the dashboard, on the tab where the fix lives.
 *
 * @param {{
 *   tasks: { id: string, bookingId: string, title: string, detail: string, icon: string, to?: string }[],
 *   readyPercent: number,
 *   limit?: number,
 * }} props
 */
export function OperationsCard({ tasks, readyPercent, limit = 5 }) {
  const navigate = useNavigate()
  const quick = useBookingQuickView()

  return (
    <article className="card-enter card-enter-3 relative col-start-4 row-span-2 row-start-1 flex min-h-[590px] min-w-0 flex-col overflow-hidden rounded-card bg-[#edf3ff]/83 px-3.5 pt-[23px] pb-3.5 max-[1250px]:col-start-3 max-[1250px]:min-h-[640px] max-[920px]:col-start-2 max-[920px]:row-span-2 max-[920px]:row-start-2 max-[920px]:min-h-[600px] max-[600px]:col-auto max-[600px]:row-auto max-[600px]:min-h-[460px] min-[1500px]:min-h-[680px]">
      <div className="mb-[15px] flex items-center justify-between gap-2.5 px-2.5">
        <h2 className="font-display text-[19px] font-[550] tracking-[-0.45px]">Operations</h2>
        <span className="font-display text-[35px] font-normal tracking-[-1px] tabular-nums">
          {String(tasks.length).padStart(2, '0')}
        </span>
      </div>

      <div className="px-3 pt-[5px] pb-[18px]">
        <div className="mb-2.5 flex justify-between text-[11px] text-[#687993]">
          <span>Ready {readyPercent}%</span>
          <span>Pending {100 - readyPercent}%</span>
        </div>
        <div className="flex h-8 overflow-hidden rounded-[13px] bg-[#d7e0ed]">
          <span
            className="rounded-[13px] bg-[#5e91f3] transition-[width] duration-500"
            style={{ width: `${readyPercent}%` }}
          />
        </div>
      </div>

      {/* The stacked shadow reads as sheets of paper behind the panel — the
          queue has depth even when only five items are shown. */}
      <div className="mt-[19px] flex-1 rounded-[24px] bg-deep-panel px-[18px] py-[23px] text-white shadow-[0_-9px_0_-3px_#a0b3d1,0_-17px_0_-7px_#e1e9f7] max-[1250px]:px-[15px]">
        <h3 className="mb-[21px] text-lg font-normal text-[#f0f3f9]">Needs your attention</h3>

        {tasks.length === 0 ? (
          <p className="text-[13px] text-[#a4b1c7]">All caught up.</p>
        ) : (
          tasks.slice(0, limit).map((task) => (
            <button
              key={task.id}
              onClick={() => (task.to ? navigate(task.to) : quick.open(task.bookingId, TASK_TABS[/** @type {keyof typeof TASK_TABS} */ (task.id.split(':').at(-1))] ?? ''))}
              className="group flex w-full items-start gap-[11px] border-b border-white/6 py-3.5 text-left text-white min-[1500px]:py-[18px]"
            >
              <span
                className={cx(
                  'grid size-9 shrink-0 place-items-center rounded-full bg-white/8 text-[#d6e3fb] transition-colors',
                  'group-hover:bg-[#5484dc]',
                )}
              >
                <Icon name={task.icon} size={17} />
              </span>
              <span>
                <strong className="block text-xs leading-normal font-normal max-[600px]:text-sm">
                  {task.title}
                </strong>
                <small className="mt-1 block text-[10px] leading-normal text-[#a4b1c7] max-[600px]:text-xs">
                  {task.detail}
                </small>
              </span>
            </button>
          ))
        )}

        <TextLink to="/day-sheet" className="mt-5 text-xs text-[#b5cef9]">
          Open day sheet
        </TextLink>
      </div>
    </article>
  )
}
