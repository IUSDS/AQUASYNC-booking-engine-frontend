import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { useToast } from '../../../../hooks/useToast'
import { AWAY_SHORT, UNAVAILABILITY_KINDS, hoursLabel } from '../../../../domain/crew'
import { availabilityGrid } from '../../../../domain/crewViews'
import { addDays, formatCalendarDate, weekdayOf } from '../../../../domain/time'
import { removeUnavailability } from '../../../../api/crew'
import { TimeOffDialog } from './TimeOffDialog'
import { cx } from '../../../../lib/cx'

/**
 * Availability (PRD §11.3 Screen 24 "unavailability calendar"): two weeks of
 * who is away, who is on trips and for how long, and who is free — then the
 * list of time off, where an entry is recorded or removed.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, perms: import('../permissions').CrewPermissions }} props
 */
export function AvailabilityView({ state, perms }) {
  const toast = useToast()
  const today = state.workspace.today
  const [start, setStart] = useState(today)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(/** @type {string | null} */ (null))
  const grid = availabilityGrid(state, start, 14)
  const entries = [...state.crewUnavailability].filter((u) => u.to >= today).sort((a, b) => a.from.localeCompare(b.from))
  const names = new Map(state.crew.map((c) => [c.id, c.name]))

  return (
    <>
      <Panel>
        <PanelHead
          title="Two weeks"
          sub="Away, on trips (hours that day), or free. Red means over the person’s daily limit."
          action={
            <span className="flex gap-1.5">
              <Button size="small" onClick={() => setStart(addDays(start, -7))} disabled={start <= today} aria-label="Earlier week">
                <Icon name="chevronLeft" size={14} />
              </Button>
              <Button size="small" onClick={() => setStart(today)} disabled={start === today}>
                Today
              </Button>
              <Button size="small" onClick={() => setStart(addDays(start, 7))} aria-label="Later week">
                <Icon name="chevronRight" size={14} />
              </Button>
            </span>
          }
        />
        <div className="overflow-x-auto px-[25px] pb-6 max-[600px]:px-4">
          <table className="w-full min-w-[860px] table-fixed border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="w-[140px] text-left font-medium text-muted">Crew</th>
                {grid.dates.map((d) => (
                  <th key={d} className={cx('text-center font-medium', d === today ? 'text-accent' : 'text-muted')}>
                    <span className="block">{formatCalendarDate(d, 'dow')}</span>
                    <span className="block tabular-nums">{d.slice(8)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map(({ person, cells }) => (
                <tr key={person.id}>
                  <th scope="row" className="truncate text-left font-medium">
                    <Link to={`/crew/people/${person.id}`} className="hover:text-accent hover:underline">
                      {person.name}
                    </Link>
                  </th>
                  {cells.map((cell) => (
                    <td
                      key={cell.date}
                      title={cell.away ? `${UNAVAILABILITY_KINDS[/** @type {keyof typeof UNAVAILABILITY_KINDS} */ (cell.away.kind)]}${cell.away.note ? ` — ${cell.away.note}` : ''}` : cell.trips.map((b) => b.id).join(', ') || 'Free'}
                      className={cx(
                        'h-10 rounded-md text-center align-middle tabular-nums',
                        cell.away ? 'bg-[#fdf1d6] text-[#7a5410]' : cell.over ? 'bg-status-critical-bg text-status-critical-fg' : cell.trips.length ? 'bg-accent-wash text-accent' : weekdayOf(cell.date) % 6 === 0 ? 'bg-[#f1f4f9]' : 'bg-[#f7f9fc]',
                      )}
                    >
                      {cell.away ? (AWAY_SHORT[/** @type {keyof typeof AWAY_SHORT} */ (cell.away.kind)] ?? 'Away') : cell.trips.length ? hoursLabel(cell.minutes) : ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHead
          title="Time away"
          sub="Time off, sickness, training and other work. Recording it takes the person out of every trip’s candidates on those days."
          action={
            perms.roster && (
              <Button size="small" variant="primary" onClick={() => setAdding(true)}>
                <Icon name="plus" size={15} />
                Record time away
              </Button>
            )
          }
        />
        {entries.length ? (
          <Table label="Time away">
            <thead>
              <tr>
                <Th>Crew</Th>
                <Th>Dates</Th>
                <Th>Why</Th>
                <Th align="right">
                  <span className="sr-only">Change or remove</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {entries.map((u) => (
                <tr key={u.id} className="hover:bg-row-hover/70">
                  <Td className="font-medium">{names.get(u.crewId)}</Td>
                  <Td className="whitespace-nowrap">
                    {u.from === u.to ? formatCalendarDate(u.from, 'weekday') : `${formatCalendarDate(u.from, 'short')} – ${formatCalendarDate(u.to, 'medium')}`}
                  </Td>
                  <Td>
                    {UNAVAILABILITY_KINDS[/** @type {keyof typeof UNAVAILABILITY_KINDS} */ (u.kind)]}
                    {u.note && <CellSub>{u.note}</CellSub>}
                  </Td>
                  <Td align="right">
                    {perms.roster && (
                      <span className="inline-flex gap-1.5">
                        <Button size="small" onClick={() => setEditing(u.id)} aria-label={`Change ${names.get(u.crewId)}’s time away`}>
                          Edit
                        </Button>
                        <Button
                          size="small"
                          onClick={async () => {
                            const r = await removeUnavailability(u.id)
                            toast(r.ok ? 'Time away removed' : r.error)
                          }}
                        >
                          Remove
                        </Button>
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-[25px] pb-6 text-[13px] text-muted">Nobody has time away coming up.</p>
        )}
      </Panel>

      {(adding || editing) && (
        <TimeOffDialog
          state={state}
          crewId={null}
          away={editing ? (state.crewUnavailability.find((u) => u.id === editing) ?? null) : null}
          onClose={() => {
            setAdding(false)
            setEditing(null)
          }}
          onDone={(m) => {
            setAdding(false)
            setEditing(null)
            toast(m)
          }}
        />
      )}
    </>
  )
}
