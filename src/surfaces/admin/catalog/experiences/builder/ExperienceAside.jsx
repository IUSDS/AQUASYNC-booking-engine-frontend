import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '../../../../../ui/Panel'
import { Button } from '../../../../../ui/Button'
import { Icon } from '../../../../../ui/Icon'
import { TextLink } from '../../../../../ui/TextLink'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { AuditTimeline } from '../../../../../components/AuditTimeline'
import { EXPERIENCE_STATUS, OFFERING_STATUS } from '../../../../../domain/status'
import { experienceReadiness } from '../../../../../domain/experiences'
import { lookup } from '../../../../../domain/bookings'
import { notSellingReason } from '../../../../../domain/catalog'
import { cx } from '../../../../../lib/cx'
import { canStore } from '../../../../../api/source'
import { apiPricing } from '../../../../../domain/rates'

const MEANING = {
  draft: 'Not on sale anywhere. Publish it once the checks below pass.',
  published: 'On sale wherever it has an active offering.',
  paused: 'Not on sale. Bookings already made still sail.',
  retired: 'No longer sold. Its bookings and history are kept.',
}

/**
 * The tour type's side panel: where it stands, what blocks publishing, where
 * it's offered — each offering one click away — and what changed (where
 * something keeps that: connected, the booking service doesn't).
 *
 * @param {{
 *   state: import('../../../../../api/store').WorkspaceState,
 *   experience: import('../../../../../api/store').WorkspaceState['experiences'][number],
 *   perms: import('../../permissions').CatalogPermissions,
 *   dirtyTabs: Set<string>,
 *   onChangeStatus: (initial?: string) => void,
 *   onDelete: () => void,
 * }} props
 */
export function ExperienceAside({ state, experience: x, perms, dirtyTabs, onChangeStatus, onDelete }) {
  const [historyOpen, setHistoryOpen] = useState(false)
  const readiness = experienceReadiness(x, state)
  const offerings = lookup(state).offeringList.filter((o) => o.experienceId === x.id)
  const history = [...x.audit].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <aside className="grid gap-5 max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1" aria-label="Experience status and summary">
      <Panel className="mb-0 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-ink-soft">Status</h2>
          <StatusBadge status={EXPERIENCE_STATUS[/** @type {keyof typeof EXPERIENCE_STATUS} */ (x.status)]} />
        </div>
        <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{MEANING[/** @type {keyof typeof MEANING} */ (x.status)]}</p>
        {perms.changeStatus && (
          <div className="mt-4 grid gap-2">
            <Button
              variant={x.status === 'draft' && readiness.ready ? 'primary' : 'default'}
              className="w-full"
              onClick={() => onChangeStatus(x.status === 'draft' ? 'published' : undefined)}
            >
              {x.status === 'draft' ? 'Publish experience' : 'Change status'}
            </Button>
            {x.status === 'draft' && (
              <Button variant="danger" className="w-full" onClick={onDelete}>
                Delete draft
              </Button>
            )}
          </div>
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
              <Link to={`/experiences/${x.id}${c.tab ? `/${c.tab}` : ''}`} replace className="group flex items-start gap-2.5 text-[13px] leading-snug">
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
      </Panel>

      <Panel className="mb-0 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-ink-soft">Offered on</h2>
          <TextLink to="/offerings" arrow={false}>Matrix</TextLink>
        </div>
        {offerings.length ? (
          <ul className="mt-3 grid gap-2.5">
            {offerings.map((o) => {
              const reason = notSellingReason(o)
              return (
                <li key={o.id}>
                  <Link to={`/offerings/${o.id}`} className="group flex items-start justify-between gap-3 text-[13px]">
                    <span className="min-w-0">
                      <span className="font-medium text-ink group-hover:underline">{o.yacht.name}</span>
                      <span className="block text-xs text-muted">
                        {o.capacity.value} guests{apiPricing() ? '' : ` · ${o.price.amount ? (o.price.source === 'offering' ? 'own rate' : 'default rate') : 'no rate'}`}
                        {reason && ` · not selling — ${reason}`}
                      </span>
                    </span>
                    <StatusBadge status={OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (o.status)]} />
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
            Not offered on any yacht yet. Pair it with the yachts that suit it in the{' '}
            <Link to="/offerings" className="font-medium text-accent hover:underline">offering matrix</Link>.
          </p>
        )}
      </Panel>

      {canStore('catalogHistory') && (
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
            <AuditTimeline events={historyOpen ? history : history.slice(0, 3)} timeZone={state.workspace.timezone} />
          </div>
        </Panel>
      )}
    </aside>
  )
}
