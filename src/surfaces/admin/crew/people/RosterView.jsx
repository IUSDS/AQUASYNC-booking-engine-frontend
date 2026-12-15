import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Avatar } from '../../../../ui/Avatar'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { EMPLOYMENT, awayLabel, kindOf, priorityLabel, rolesLabel } from '../../../../domain/crew'
import { rosterRows } from '../../../../domain/crewViews'
import { formatCalendarDate, formatTime, localDate } from '../../../../domain/time'
import { BookingLink } from '../../../../components/BookingLink'

/**
 * The crew roster (PRD §11.3 Screen 24): roles, employment, status — and the
 * three things that decide whether someone can sail this week: whether
 * they're away, their weakest certificate, and the yachts they're checked
 * out on.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, perms: import('../permissions').CrewPermissions }} props
 */
export function RosterView({ state }) {
  const rows = rosterRows(state)
  return (
    <Panel>
      <PanelHead title="Crew roster" sub={`${rows.filter((r) => r.person.status === 'active').length} active · employment, roles and what each person can crew today.`} />
      {rows.length ? (
        <Table label="Crew roster">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Status</Th>
              <Th>Certificates</Th>
              <Th>Checked out on</Th>
              <Th>Next trip</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ person: c, next, upcoming, away, certificate, blocked, yachts }) => (
              <tr key={c.id} className="hover:bg-row-hover/70">
                <Td className="min-w-[220px]">
                  <span className="flex items-center gap-3">
                    <Avatar name={c.name} size="small" />
                    <span>
                      <Link to={`/crew/people/${c.id}`} className="font-medium hover:text-accent hover:underline">
                        {c.name}
                      </Link>
                      <CellSub>
                        {rolesLabel(c)} · {EMPLOYMENT[/** @type {keyof typeof EMPLOYMENT} */ (c.employment)]}
                      </CellSub>
                    </span>
                  </span>
                </Td>
                <Td className="min-w-[160px]">
                  <StatusBadge status={c.status !== 'active' ? 'Inactive' : blocked ? 'Not eligible' : away ? 'Away' : 'Active'} />
                  {c.status === 'active' && (blocked || away) && <CellSub>{blocked ?? (away ? awayLabel(away) : '')}</CellSub>}
                </Td>
                <Td className="min-w-[200px]">
                  {certificate ? (
                    <>
                      <span className={certificate.status.key === 'expired' ? 'text-status-critical-fg' : certificate.status.key === 'valid' ? '' : 'text-status-warning-fg'}>
                        {kindOf(certificate.cert.kind).label}
                      </span>
                      <CellSub>
                        {certificate.status.label}
                        {c.certificates.length > 1 ? ` · ${c.certificates.length} on file` : ''}
                      </CellSub>
                    </>
                  ) : (
                    <span className="text-status-critical-fg">None on file</span>
                  )}
                </Td>
                <Td className="min-w-[200px]">
                  {yachts.length ? (
                    yachts.map((q) => (
                      <span key={q.yacht?.id} className="mr-2 inline-block whitespace-nowrap">
                        {q.yacht?.name}
                        <span className="text-xs text-muted"> · {priorityLabel(q.priority).toLowerCase()}</span>
                      </span>
                    ))
                  ) : (
                    <span className="text-muted">No yacht yet</span>
                  )}
                </Td>
                <Td className="min-w-[160px]">
                  {next ? (
                    <>
                      <BookingLink bookingId={next.booking.id} tab="crew" className="hover:text-accent hover:underline">
                        {formatCalendarDate(localDate(next.booking.starts_at, next.booking.timezone), 'weekday')} · {formatTime(next.booking.starts_at, next.booking.timezone)}
                      </BookingLink>
                      <CellSub>
                        {next.assignment.role} · {next.booking.id}
                        {upcoming > 1 ? ` · ${upcoming - 1} more` : ''}
                      </CellSub>
                    </>
                  ) : (
                    <span className="text-muted">Nothing booked</span>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="users" title="No crew yet">
          Add the captains, mates and hosts who run your trips — with their certificates and the yachts they’re checked out on.
        </EmptyState>
      )}
    </Panel>
  )
}
