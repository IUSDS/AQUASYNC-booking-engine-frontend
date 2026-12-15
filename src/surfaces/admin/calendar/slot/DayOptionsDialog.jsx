import { Link } from 'react-router-dom'
import { Modal } from '../../../../ui/Modal'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { canStore } from '../../../../api/source'
import { canAccess } from '../../layout/navigation'
import { formatCalendarDate, zoneLabel, zonedInstant } from '../../../../domain/time'
import { statusPhrase } from '../../../../domain/yachts'
import { blockHere, newBlocks } from '../blocking'
import { minuteLabel } from '../links'
import { cx } from '../../../../lib/cx'

/**
 * @typedef {import('../blocking').FleetDialog} FleetDialog
 * @typedef {{ kind: 'new', slotKind: 'one_time' | 'charter_window' } | { kind: 'fleet', dialog: NonNullable<FleetDialog> }} DayChoice
 */

/**
 * Everything that can be done with a stretch of a yacht's day, listed where it
 * was clicked (PRD §11.3 Screen 11): sell it — a departure, a charter window,
 * a booking — or take the hull out of service for it, a maintenance window or
 * a blackout, without going to Fleet. A day that's already blocked says what
 * blocks it, and offers to change, sign off, cancel or lift that.
 *
 * With no yacht (the header's "Block dates") it offers only the blocks, and
 * their dialogs ask which yachts.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yacht: import('../../../../domain/yachts').Yacht | null,
 *   date: string,
 *   time?: string,
 *   canSchedule: boolean,
 *   canBlock: boolean,
 *   bookable?: boolean,
 *   onChoose: (choice: DayChoice) => void,
 *   onClose: () => void,
 * }} props
 */
export function DayOptionsDialog({ state, yacht, date, time, canSchedule, canBlock, bookable = true, onChoose, onClose }) {
  const today = state.workspace.today
  const past = date < today
  const block = yacht ? blockHere(state, yacht.id, date) : null
  const outOfService = yacht && yacht.status !== 'active' && !past ? `${yacht.name} is ${statusPhrase(yacht.status)}.` : null
  const free = !block && !outOfService && !past
  const at = time ? minuteLabel(Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))) : null
  const zone = yacht ? zoneLabel(zonedInstant(date, time || '12:00', yacht.timezone), yacht.timezone) : ''

  const sell = yacht && canSchedule && free
  const book = bookable && yacht && free && canAccess(state.session.role, 'booking-new', state.workspace.modules)
  const bookHref = yacht ? `/bookings/new?${new URLSearchParams({ yacht: yacht.id, date, ...(time ? { time } : {}) })}` : ''
  const blocks = canBlock && free ? newBlocks(yacht, date) : []

  return (
    <Modal
      open
      onClose={onClose}
      title={yacht ? yacht.name : 'Block dates'}
      description={`${formatCalendarDate(date, 'long')}${at ? ` · from ${at} ${zone}` : ''}`}
    >
      <div className="grid gap-5">
        {block && (
          <section aria-label="What blocks this day" className="grid gap-2.5">
            <Notice tone="warning" title={`${block.type === 'maintenance' ? 'Blocked for maintenance' : 'Blacked out'} · ${block.title}`}>
              {block.detail}. Nothing can be sold on {yacht?.name} that day.
            </Notice>
            {canBlock && (
              <ul className="grid gap-2">
                {block.actions.map((a) => (
                  <Option key={a.key} icon={a.icon} label={a.label} danger={a.danger} onClick={() => onChoose({ kind: 'fleet', dialog: a.dialog })} />
                ))}
              </ul>
            )}
          </section>
        )}

        {outOfService && (
          <Notice tone="warning" title="Not sailing">
            {outOfService} Change that on{' '}
            <Link to={`/fleet/${yacht?.id}`} className="font-semibold underline">
              its profile
            </Link>
            .
          </Notice>
        )}

        {(sell || book) && (
          <Group title="Sell this time">
            {sell && (
              <Option
                icon="plus"
                label="Add a departure"
                sub={`A one-time departure ${at ? `at ${at}` : 'on this day'}, on sale wherever ${yacht?.name}’s trips are sold.`}
                onClick={() => onChoose({ kind: 'new', slotKind: 'one_time' })}
              />
            )}
            {sell && canStore('charterWindows') && (
              <Option
                icon="calendar"
                label="Add a charter window"
                sub="A named private window with its own return time — an offsite, a wedding."
                onClick={() => onChoose({ kind: 'new', slotKind: 'charter_window' })}
              />
            )}
            {book && <Option icon="book" label="Book a trip here" sub={`The booking form, with ${yacht?.name}, this day${at ? ' and time' : ''} filled in.`} to={bookHref} />}
          </Group>
        )}

        {blocks.length > 0 && (
          <Group title={yacht ? 'Take the yacht out of service' : 'Block dates'}>
            {blocks.map((b) => (
              <Option key={b.key} icon={b.icon} label={b.label} sub={b.sub} tone="warning" onClick={() => onChoose({ kind: 'fleet', dialog: b.dialog })} />
            ))}
          </Group>
        )}

        {!block && !outOfService && !sell && !book && !blocks.length && (
          <p className="text-[13px] text-muted">{past ? 'This day has passed — nothing can be added or blocked on it.' : 'Your role can see this day but not change it.'}</p>
        )}

        {canBlock && (
          <p className="text-xs text-muted">
            Every window and blackout is listed in{' '}
            <Link to={`/fleet/maintenance${yacht ? `?yacht=${yacht.id}` : ''}`} className="font-semibold text-accent hover:underline">
              Fleet · Maintenance & blackouts
            </Link>
            .
          </p>
        )}
      </div>
    </Modal>
  )
}

/** @param {{ title: string, children: import('react').ReactNode }} props */
function Group({ title, children }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h3 className="text-[11px] font-[550] tracking-[0.8px] text-head uppercase">{title}</h3>
      <ul className="grid gap-2">{children}</ul>
    </section>
  )
}

/**
 * One thing to do — a button, or a link when it leaves the calendar.
 *
 * @param {{
 *   icon: import('../../../../ui/Icon').IconName,
 *   label: string,
 *   sub?: string,
 *   tone?: 'warning',
 *   danger?: boolean,
 *   onClick?: () => void,
 *   to?: string,
 * }} props
 */
function Option({ icon, label, sub, tone, danger, onClick, to }) {
  const className =
    'group flex w-full items-start gap-3.5 rounded-2xl border border-line bg-white px-4 py-3 text-left transition-colors hover:border-accent/35 hover:bg-accent-wash/45'
  const body = (
    <>
      <span
        className={cx(
          'grid size-9 shrink-0 place-items-center rounded-full',
          danger ? 'bg-status-critical-bg text-status-critical-fg' : tone === 'warning' ? 'bg-status-warning-bg text-status-warning-fg' : 'bg-accent-wash text-accent',
        )}
      >
        <Icon name={icon} size={17} />
      </span>
      <span className="min-w-0 flex-1 self-center">
        <span className={cx('block text-[13px] font-semibold', danger ? 'text-status-critical-fg' : 'text-ink')}>{label}</span>
        {sub && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{sub}</span>}
      </span>
      <Icon name="arrow" size={15} className="mt-2.5 shrink-0 text-faint transition-colors group-hover:text-accent" />
    </>
  )
  return (
    <li>
      {to ? (
        <Link to={to} className={className}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={className}>
          {body}
        </button>
      )}
    </li>
  )
}
