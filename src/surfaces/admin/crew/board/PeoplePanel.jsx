import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Avatar } from '../../../../ui/Avatar'
import { Select } from '../../../../ui/Field'
import { CREW_ROLES } from '../../../../domain/yachts'
import { awayLabel, hoursLabel, kindOf, rolesLabel } from '../../../../domain/crew'
import { cx } from '../../../../lib/cx'

/**
 * The people beside the board. Each one can be dragged onto a role, or chosen
 * and then placed — the same thing by keyboard or touch. Their week is
 * summed up so a manager can spread the load: trips, hours, time away, and a
 * certificate about to lapse.
 *
 * @param {{
 *   people: ReturnType<typeof import('../../../../domain/crewViews').crewLoad>,
 *   held: string | null,
 *   canAssign: boolean,
 *   onHold: (crewId: string | null) => void,
 *   range: string,
 * }} props
 */
export function PeoplePanel({ people, held, canAssign, onHold, range }) {
  const [role, setRole] = useState('all')
  const shown = people.filter((p) => role === 'all' || p.person.roles.includes(role))
  return (
    <Panel className="sticky top-3 mb-0 max-[1100px]:static max-[1100px]:order-first">
      <PanelHead title="People" sub={canAssign ? 'Drag onto a role, or choose a person and then a role.' : `Their ${range}.`} />
      <div className="px-4 pb-3">
        <Select aria-label="Show role" value={role} onChange={(e) => setRole(e.target.value)} className="py-2">
          <option value="all">Every role</option>
          {CREW_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}s
            </option>
          ))}
        </Select>
      </div>
      <ul className="grid max-h-[70vh] grid-cols-[minmax(0,1fr)] gap-2 overflow-y-auto px-4 pb-4 max-[1100px]:max-h-[360px] max-[1100px]:grid-cols-2 max-[700px]:grid-cols-1">
        {shown.map((p) => {
          const c = p.person
          const cert = p.certificate
          const certNote = cert && cert.status.key !== 'valid' ? `${kindOf(cert.cert.kind).short} ${cert.status.label.toLowerCase()}` : null
          return (
            <li key={c.id} className="min-w-0">
              <div
                draggable={canAssign}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', c.id)
                  e.dataTransfer.effectAllowed = 'copy'
                  onHold(c.id)
                }}
                onDragEnd={() => onHold(null)}
                className={cx(
                  'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors',
                  held === c.id ? 'border-accent bg-accent-wash ring-2 ring-accent/20' : 'border-line-soft bg-white/80',
                  canAssign && 'cursor-grab active:cursor-grabbing',
                )}
              >
                <Avatar name={c.name} size="small" />
                <span className="min-w-0 flex-1">
                  <Link to={`/crew/people/${c.id}`} className="block truncate text-[13px] font-medium hover:text-accent hover:underline" draggable={false}>
                    {c.name}
                  </Link>
                  <span className="block truncate text-xs text-muted">
                    {rolesLabel(c)} · {p.trips ? `${p.trips} trip${p.trips === 1 ? '' : 's'}, ${hoursLabel(p.minutes)}` : 'Free'}
                  </span>
                  {p.awayToday && <span className="block truncate text-xs text-status-warning-fg">Away today · {awayLabel(p.awayToday)}</span>}
                  {!p.awayToday && p.awayInRange[0] && <span className="block truncate text-xs text-muted">{awayLabel(p.awayInRange[0])}</span>}
                  {certNote && <span className={cx('block truncate text-xs', cert?.status.key === 'expired' ? 'text-status-critical-fg' : 'text-status-warning-fg')}>{certNote}</span>}
                </span>
                {canAssign && (
                  <button
                    type="button"
                    aria-pressed={held === c.id}
                    onClick={() => onHold(held === c.id ? null : c.id)}
                    className={cx(
                      'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors',
                      held === c.id ? 'bg-accent text-white' : 'bg-accent-wash text-accent hover:bg-accent hover:text-white',
                    )}
                  >
                    {held === c.id ? 'Chosen' : 'Choose'}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
