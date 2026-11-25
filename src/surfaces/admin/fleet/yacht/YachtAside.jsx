import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { StatusBadge } from '../../../../components/StatusBadge'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { YACHT_STATUS } from '../../../../domain/status'
import { MAINTENANCE_KINDS, isOpenWindow, publishReadiness, windowLabel } from '../../../../domain/yachts'
import { lastService, upcomingOn } from '../../../../domain/fleet'
import { formatCalendarDate } from '../../../../domain/time'
import { cx } from '../../../../lib/cx'
import { canStore } from '../../../../api/source'

const MEANING = {
  draft: 'Not bookable. Publish it once the checks below pass.',
  active: 'In service and bookable on its active offerings.',
  maintenance: 'Out for work. Not bookable; upcoming trips are flagged for re-accommodation.',
  offline: 'Out of service. Not bookable; upcoming trips are flagged for re-accommodation.',
  seasonal_layup: 'Laid up for the season. Not bookable.',
  retired: 'Retired. Kept for its history; it can’t take bookings.',
}

/**
 * The yacht's side panel: where it stands, what stops it being published, and
 * what's coming up for it — the answers a tab shouldn't have to be opened for.
 * Connected, the API keeps no history of a yacht, so that card isn't shown.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yacht: import('../../../../domain/yachts').Yacht,
 *   perms: import('../permissions').FleetPermissions,
 *   onChangeStatus: (initial?: string) => void,
 *   onDelete?: () => void,
 *   dirtyTabs: Set<string>,
 * }} props
 */
export function YachtAside({ state, yacht, perms, onChangeStatus, onDelete, dirtyTabs }) {
  const [historyOpen, setHistoryOpen] = useState(false)
  const today = state.workspace.today
  const readiness = publishReadiness(yacht, today)
  const upcoming = upcomingOn(state, yacht.id)
  const flagged = upcoming.filter((v) => v.booking.flag).length
  const offerings = state.offerings.filter((o) => o.yachtId === yacht.id && o.status === 'active').length
  const nextWindow = state.maintenance
    .filter((m) => m.yachtId === yacht.id && isOpenWindow(m, today))
    .sort((a, b) => a.from.localeCompare(b.from))[0]
  const service = lastService(state, yacht.id)
  const history = [...yacht.audit].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <aside className="grid gap-5 max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1" aria-label="Yacht status and summary">
      <Panel className="mb-0 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-ink-soft">Status</h2>
          <StatusBadge status={YACHT_STATUS[yacht.status]} />
        </div>
        <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{MEANING[yacht.status]}</p>
        {perms.changeStatus && (
          <Button
            variant={yacht.status === 'draft' && readiness.ready ? 'primary' : 'default'}
            className="mt-4 w-full"
            onClick={() => onChangeStatus(yacht.status === 'draft' ? 'active' : undefined)}
          >
            {yacht.status === 'draft' ? 'Publish yacht' : 'Change status'}
          </Button>
        )}
        {perms.changeStatus && yacht.status === 'draft' && onDelete && (
          <Button variant="danger" size="small" className="mt-2 w-full" onClick={onDelete}>
            Delete draft
          </Button>
        )}
      </Panel>

      <Panel className="mb-0 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-ink-soft">Publishing checks</h2>
          <span className={cx('text-xs tabular-nums', readiness.ready ? 'text-status-default-fg' : 'text-status-warning-fg')}>
            {readiness.checks.length - readiness.missing} of {readiness.checks.length}
          </span>
        </div>
        <ul className="mt-3 grid gap-2">
          {readiness.checks.map((c) => (
            <li key={c.id}>
              <Link
                to={`/fleet/${yacht.id}${c.tab ? `/${c.tab}` : ''}`}
                replace
                className="group flex items-start gap-2.5 rounded-lg text-[13px] leading-snug"
              >
                <span
                  className={cx(
                    'mt-px grid size-[18px] shrink-0 place-items-center rounded-full',
                    c.ok ? 'bg-status-default-bg text-status-default-fg' : 'bg-status-warning-bg text-status-warning-fg',
                  )}
                >
                  <Icon name={c.ok ? 'check' : 'warning'} size={11} />
                </span>
                <span className="min-w-0">
                  <span className={cx('group-hover:underline', c.ok ? 'text-ink-soft' : 'font-medium text-ink')}>{c.label}</span>
                  <span className="sr-only">{c.ok ? ' — done' : ' — to do'}</span>
                  {!c.ok && c.detail && <span className="mt-0.5 block text-xs text-muted">{c.detail}</span>}
                  {dirtyTabs.has(c.tab) && <span className="mt-0.5 block text-xs text-status-warning-fg">Unsaved changes on this tab</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {yacht.status !== 'draft' && !readiness.ready && (
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {yacht.name} is already published, so it stays bookable — but it couldn’t be published like this today.
          </p>
        )}
      </Panel>

      <Panel className="mb-0 p-5">
        <h2 className="text-[13px] font-semibold text-ink-soft">Coming up</h2>
        <dl className="mt-3 grid gap-3 text-[13px]">
          <Row
            label="Upcoming trips"
            value={
              upcoming.length ? (
                <Link to={`/bookings?yacht=${yacht.id}`} className="font-medium text-accent hover:underline">
                  {upcoming.length} booking{upcoming.length === 1 ? '' : 's'}
                </Link>
              ) : (
                'None'
              )
            }
            note={flagged ? `${flagged} to re-accommodate` : undefined}
          />
          <Row label="Active offerings" value={offerings ? String(offerings) : 'None'} />
          <Row
            label="Maintenance"
            value={nextWindow ? `${MAINTENANCE_KINDS[/** @type {keyof typeof MAINTENANCE_KINDS} */ (nextWindow.kind)]}, ${windowLabel(nextWindow)}` : 'None scheduled'}
          />
          <Row
            label="Next service due"
            value={service.nextDue ? formatCalendarDate(service.nextDue, 'medium') : '—'}
            note={service.dueInDays !== null && service.dueInDays <= 30 ? (service.dueInDays < 0 ? 'Overdue' : service.dueInDays === 0 ? 'Due today' : `In ${service.dueInDays} days`) : undefined}
          />
        </dl>
        {perms.maintain && yacht.status !== 'retired' && (
          <Button as={Link} to={`/fleet/maintenance?yacht=${yacht.id}&new=maintenance`} size="small" className="mt-4 w-full">
            <Icon name="wrench" size={14} />
            Schedule maintenance
          </Button>
        )}
      </Panel>

      {canStore('yachtHistory') && (
        <Panel className="mb-0 p-5 max-[1100px]:col-span-full">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[13px] font-semibold text-ink-soft">History</h2>
            {history.length > 3 && (
              <button type="button" onClick={() => setHistoryOpen((o) => !o)} className="text-xs font-semibold text-accent hover:underline" aria-expanded={historyOpen}>
                {historyOpen ? 'Show less' : `Show all ${history.length}`}
              </button>
            )}
          </div>
          <div className="mt-4">
            <AuditTimeline events={historyOpen ? history : history.slice(0, 3)} timeZone={yacht.timezone} />
          </div>
        </Panel>
      )}
    </aside>
  )
}

/** @param {{ label: string, value: import('react').ReactNode, note?: string }} props */
function Row({ label, value, note }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right">
        <span className="font-medium text-ink">{value}</span>
        {note && <span className="block text-xs font-medium text-status-warning-fg">{note}</span>}
      </dd>
    </div>
  )
}
