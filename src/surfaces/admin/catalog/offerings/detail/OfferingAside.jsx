import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '../../../../../ui/Panel'
import { Button } from '../../../../../ui/Button'
import { Icon } from '../../../../../ui/Icon'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { AuditTimeline } from '../../../../../components/AuditTimeline'
import { canStore } from '../../../../../api/source'
import { OFFERING_STATUS } from '../../../../../domain/status'
import { notSellingReason, offeringReadiness, upcomingOnOffering } from '../../../../../domain/catalog'
import { relativeDay } from '../../../../../domain/time'
import { seasonLabel } from '../../../../../domain/offerings'
import { TEMPLATE_STATUS, recurrenceLabel } from '../../../../../domain/slots'
import { calendarPermissions } from '../../../calendar/permissions'
import { cx } from '../../../../../lib/cx'

const MEANING = {
  draft: 'Not on sale. Activate it once the checks below pass.',
  active: 'On sale — online and by staff, within the tour type’s rules.',
  paused: 'Not on sale for now. Bookings already made still sail.',
  retired: 'No longer sold on this yacht. Its bookings and history are kept.',
}

/**
 * The offering's side panel: whether it sells and why not, what blocks
 * activation, what's been sold on it, and its history.
 *
 * @param {{
 *   state: import('../../../../../api/store').WorkspaceState,
 *   offering: import('../../../../../domain/offerings').Offering,
 *   perms: import('../../permissions').CatalogPermissions,
 *   onChangeStatus: (initial?: string) => void,
 *   onDiscard: () => void,
 * }} props
 */
export function OfferingAside({ state, offering: o, perms, onChangeStatus, onDiscard }) {
  const [historyOpen, setHistoryOpen] = useState(false)
  const readiness = offeringReadiness(state, o)
  const reason = notSellingReason(o)
  const upcoming = upcomingOnOffering(state, o.id)
  const history = [...o.audit].sort((a, b) => b.at.localeCompare(a.at))
  const next = upcoming[0]
  const templates = state.scheduleTemplates.filter((t) => t.offeringId === o.id)
  const canSchedule = calendarPermissions(state.session.role).schedule

  return (
    <aside className="grid gap-5 max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1" aria-label="Offering status and summary">
      <Panel className="mb-0 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-ink-soft">Status</h2>
          <StatusBadge status={OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (o.status)]} />
        </div>
        <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{MEANING[/** @type {keyof typeof MEANING} */ (o.status)]}</p>
        {reason && (
          <p className="mt-2.5 flex items-start gap-2 rounded-xl bg-status-warning-bg px-3 py-2.5 text-[13px] text-status-warning-fg">
            <Icon name="warning" size={15} className="mt-px shrink-0" />
            Not selling right now: {reason}.
          </p>
        )}
        {perms.changeStatus && (
          <div className="mt-4 grid gap-2">
            <Button
              variant={o.status === 'draft' && readiness.ready ? 'primary' : 'default'}
              className="w-full"
              onClick={() => onChangeStatus(o.status === 'draft' ? 'active' : undefined)}
            >
              {o.status === 'draft' ? 'Activate offering' : 'Change status'}
            </Button>
            {o.status === 'draft' && (
              <Button variant="danger" className="w-full" onClick={onDiscard}>
                Delete draft
              </Button>
            )}
          </div>
        )}
      </Panel>

      <Panel className="mb-0 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-ink-soft">{o.status === 'draft' ? 'Before it can sell' : 'Sale checks'}</h2>
          <span className={cx('text-xs tabular-nums', readiness.ready ? 'text-status-default-fg' : 'text-status-warning-fg')}>
            {readiness.checks.length - readiness.missing} of {readiness.checks.length}
          </span>
        </div>
        <ul className="mt-3 grid gap-2">
          {readiness.checks.map((c) => (
            <li key={c.id} className="flex items-start gap-2.5 text-[13px] leading-snug">
              <span
                className={cx(
                  'mt-px grid size-[18px] shrink-0 place-items-center rounded-full',
                  c.ok ? 'bg-status-default-bg text-status-default-fg' : 'bg-status-warning-bg text-status-warning-fg',
                )}
              >
                <Icon name={c.ok ? 'check' : 'warning'} size={11} />
              </span>
              <span className="min-w-0">
                {c.to && !c.ok ? (
                  <Link to={c.to} className="font-medium text-ink hover:underline">{c.label}</Link>
                ) : (
                  <span className={c.ok ? 'text-ink-soft' : 'font-medium text-ink'}>{c.label}</span>
                )}
                <span className="sr-only">{c.ok ? ' — done' : ' — to do'}</span>
                {!c.ok && c.detail && <span className="mt-0.5 block text-xs text-muted">{c.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
        {readiness.warnings.length > 0 && (
          <ul className="mt-3 grid gap-1.5 border-t border-line-soft/70 pt-3 text-xs text-status-warning-fg">
            {readiness.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel className="mb-0 p-5">
        <h2 className="text-[13px] font-semibold text-ink-soft">Sold on it</h2>
        <dl className="mt-3 grid gap-3 text-[13px]">
          <Row
            label="Upcoming trips"
            value={
              upcoming.length ? (
                <Link to={`/bookings?yacht=${o.yachtId}&experience=${o.experienceId}`} className="font-medium text-accent hover:underline">
                  {upcoming.length} booking{upcoming.length === 1 ? '' : 's'}
                </Link>
              ) : (
                'None'
              )
            }
          />
          <Row label="Next trip" value={next ? `${relativeDay(next.date, state.workspace.today)} · ${next.timeLabel}` : '—'} />
          <Row label="Season" value={seasonLabel(o.season)} />
          <Row label="Departs from" value={o.departurePoint.value.split(',')[0]} />
        </dl>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button as={Link} to={`/fleet/${o.yachtId}`} size="small">
            <Icon name="ship" size={14} />
            Yacht
          </Button>
          <Button as={Link} to={`/experiences/${o.experienceId}`} size="small">
            <Icon name="book" size={14} />
            Experience
          </Button>
        </div>
      </Panel>

      <Panel className="mb-0 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-ink-soft">Schedule</h2>
          <Link to={`/calendar/open?yacht=${o.yachtId}&experience=${o.experienceId}&show=all`} className="text-xs font-semibold text-accent hover:underline">
            On the calendar
          </Link>
        </div>
        {templates.length ? (
          <ul className="mt-3 grid gap-2.5 text-[13px]">
            {templates.map((t) => (
              <li key={t.id}>
                <Link to={`/calendar/templates/${t.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                  {t.name}
                </Link>
                <span className="mt-0.5 block text-xs text-muted">
                  {recurrenceLabel(t)}
                  {t.status !== 'active' ? ` · ${TEMPLATE_STATUS[/** @type {keyof typeof TEMPLATE_STATUS} */ (t.status)]}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2.5 text-[13px] leading-relaxed text-muted">No schedule — its departures are added by hand on the calendar.</p>
        )}
        {canSchedule && o.status !== 'retired' && (
          <Button as={Link} to={`/calendar/templates/new?offering=${o.id}`} size="small" className="mt-4 w-full">
            <Icon name="repeat" size={14} />
            New schedule
          </Button>
        )}
      </Panel>

      {canStore('catalogHistory') && (
        <Panel className="mb-0 p-5 max-[1100px]:col-span-full">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[13px] font-semibold text-ink-soft">History</h2>
            {history.length > 3 && (
              <button type="button" onClick={() => setHistoryOpen((v) => !v)} className="text-xs font-semibold text-accent hover:underline" aria-expanded={historyOpen}>
                {historyOpen ? 'Show less' : `Show all ${history.length}`}
              </button>
            )}
          </div>
          <div className="mt-4">
            <AuditTimeline events={historyOpen ? history : history.slice(0, 3)} timeZone={o.yacht.timezone} />
          </div>
        </Panel>
      )}
    </aside>
  )
}

/** @param {{ label: string, value: import('react').ReactNode }} props */
function Row({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-ink first-letter:uppercase">{value}</dd>
    </div>
  )
}
