import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Avatar } from '../../../../ui/Avatar'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { Notice } from '../../../../ui/Notice'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useToast } from '../../../../hooks/useToast'
import { ASSIGNMENT_STATE } from '../../../../domain/status'
import { crewEligibility, crewSlots, isLive, lookup, tripFor } from '../../../../domain/bookings'
import { headlineCertificate } from '../../../../domain/crew'
import { freeFor, plural } from '../../../../domain/resources'
import { formatDateTime } from '../../../../domain/time'
import { sendOffers, withdrawAssignment } from '../../../../api/crew'
import { canAccess } from '../../layout/navigation'
import { CONNECTED } from '../../../../api/source'

/**
 * Crew & resources tab (PRD §11.3 Screen 20): the roles this trip needs, who
 * fills each and in what state, and the equipment allocated to it.
 *
 * Roles come from the yacht's baseline, the tour type and the party size, so
 * "Mate required above 12 guests" appears on its own when the party grows. A
 * role only counts as filled once it is accepted. Anyone already on the trip
 * is re-checked, so a certificate that lapsed or time off recorded since shows
 * here as a conflict rather than staying silent.
 *
 * @param {import('./types').TabProps} props
 */
export function CrewTab({ booking, state, perms, open }) {
  const toast = useToast()
  const slots = crewSlots(booking, state)
  const editable = perms.operate && isLive(booking)
  const l = lookup(state)
  const yacht = l.yachts.get(booking.yachtId)
  const released = booking.assignments.filter((a) => a.state === 'released' || a.state === 'declined')
  const board = canAccess(state.session.role, 'crew')

  return (
    <>
      {booking.crewOverride && (
        <Notice tone="warning" className="mb-5" title="Confirmed without a captain">
          “{booking.crewOverride.reason}” — {booking.crewOverride.by}, {formatDateTime(booking.crewOverride.at, booking.timezone, 'medium')}. It can’t be checked in until a captain has
          accepted.
        </Notice>
      )}

      <Panel>
        <PanelHead
          title="Crew"
          sub={`What ${yacht?.name} needs with ${booking.guests.length} guests on this trip.`}
          action={board ? <Button size="small" as={Link} to="/crew">Assignment board</Button> : undefined}
        />
        <Table label="Crew assignments">
          <thead>
            <tr>
              <Th>Role</Th>
              <Th>Assigned</Th>
              <Th>State</Th>
              {editable && (
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => {
              const a = slot.assignment
              const conflict = a && slot.person && isLive(booking) ? crewEligibility(state, slot.person, tripFor(booking, slot.role)).problems[0] : null
              return (
                <tr key={slot.key}>
                  <Td>
                    <span className="font-medium">{slot.role}</span>
                    {slot.requiredBecause && <CellSub>{slot.requiredBecause}</CellSub>}
                  </Td>
                  <Td>
                    {slot.person ? (
                      <span className="flex items-center gap-2.5">
                        <Avatar name={slot.person.name} size="small" />
                        <span>
                          {board ? (
                            <Link to={`/crew/people/${slot.person.id}`} className="hover:text-accent hover:underline">
                              {slot.person.name}
                            </Link>
                          ) : (
                            slot.person.name
                          )}
                          <CellSub>{headlineCertificate(slot.person)}</CellSub>
                          {conflict && <span className="mt-0.5 block text-xs font-medium text-status-critical-fg">Conflict: {conflict}</span>}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted">Nobody yet</span>
                    )}
                  </Td>
                  <Td>
                    <StatusBadge status={a ? ASSIGNMENT_STATE[/** @type {keyof typeof ASSIGNMENT_STATE} */ (a.state)] : slot.role === 'Captain' ? 'Captain needed' : 'Unassigned'} />
                  </Td>
                  {editable && (
                    <Td align="right" className="whitespace-nowrap">
                      <span className="inline-flex gap-2">
                        {a?.state === 'proposed' && !(CONNECTED && booking.api) && (
                          <>
                            <Button
                              size="small"
                              variant="primary"
                              onClick={() => {
                                const r = sendOffers([{ bookingId: booking.id, assignmentId: a.id }])
                                toast(r.sent ? `Offer sent to ${slot.person?.name}` : `Not sent — ${r.skipped[0]?.reason ?? 'no longer eligible'}`)
                              }}
                            >
                              Send offer
                            </Button>
                            <Button
                              size="small"
                              onClick={() => {
                                const r = withdrawAssignment(booking.id, a.id, { reason: '' })
                                toast(r.ok ? 'Proposal withdrawn' : r.error)
                              }}
                            >
                              Withdraw
                            </Button>
                          </>
                        )}
                        {(a?.state === 'offered' || (a?.state === 'proposed' && CONNECTED && booking.api)) && (
                          <Button size="small" onClick={() => open('accept', { assignmentId: a.id })}>
                            Record answer
                          </Button>
                        )}
                        {a && (a.state !== 'proposed' || (CONNECTED && booking.api)) && (
                          <Button size="small" onClick={() => open('release', { assignmentId: a.id })}>
                            Release
                          </Button>
                        )}
                        <Button size="small" variant={slot.person ? 'default' : 'primary'} onClick={() => open('crew', { role: slot.role, replaces: a?.id ?? null })}>
                          {slot.person ? 'Replace' : 'Assign'}
                        </Button>
                      </span>
                    </Td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </Table>
        {isLive(booking) && (
          <div className="px-6 pt-1 pb-6">
            <Notice>
              Only eligible crew can be offered a role: the right role and certificates for this date, checked out on {yacht?.name}, not away, not on an overlapping trip and within
              their daily hours. Anything that changes after they’re assigned shows here as a conflict.
            </Notice>
          </div>
        )}
      </Panel>

      <Panel>
        <PanelHead title="Resources" sub={isLive(booking) ? 'Allocated to this trip when it was booked.' : 'What this trip held.'} />
        <Table label="Resources">
          <thead>
            <tr>
              <Th>Resource</Th>
              <Th>Because</Th>
              <Th align="right">Allocated</Th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <Td>
                Life jackets
                <CellSub>Carried on {yacht?.name}: {(yacht?.specs.lifeJacketsAdult ?? 0) + (yacht?.specs.lifeJacketsChild ?? 0)}</CellSub>
              </Td>
              <Td className="text-muted">One per guest, sized on board</Td>
              <Td align="right" className="tabular-nums">{booking.guests.length}</Td>
            </tr>
            {(booking.resources ?? []).map((r, i) => {
              const resource = state.resources.find((x) => x.id === r.resourceId)
              const addon = r.ref ? l.addons.get(r.ref) : null
              const room = resource && isLive(booking) ? freeFor(state, resource, booking) : null
              const short = room ? room.usable - room.held < 0 : false
              return (
                <tr key={`${r.resourceId}-${i}`}>
                  <Td>
                    {board && resource ? (
                      <Link to="/crew/resources" className="hover:text-accent hover:underline">
                        {resource.name}
                      </Link>
                    ) : (
                      (resource?.name ?? 'A removed resource')
                    )}
                    {short && resource && room && (
                      <span className="mt-0.5 block text-xs font-medium text-status-critical-fg">
                        Short: {room.held} {plural(resource, room.held)} held in this window, {room.usable} usable
                      </span>
                    )}
                  </Td>
                  <Td className="text-muted">{addon ? `${addon.name} add-on` : r.mandatory ? 'Required by the trip' : 'Optional for the trip'}</Td>
                  <Td align="right" className="tabular-nums">{r.quantity}</Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      </Panel>

      {released.length > 0 && (
        <Panel>
          <PanelHead title="Previous assignments" />
          <ul className="px-6 pb-5">
            {released.map((a, i) => (
              <li key={a.id ?? `${a.crewId}-${i}`} className="flex items-center justify-between border-b border-dashed border-hairline/70 py-3 text-sm last:border-0">
                <span>
                  {l.crew.get(a.crewId)?.name} · {a.role}
                </span>
                <StatusBadge status={ASSIGNMENT_STATE[/** @type {keyof typeof ASSIGNMENT_STATE} */ (a.state)]} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  )
}
