import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Tabs } from '../../../../ui/Tabs'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Checkbox, Field, Select } from '../../../../ui/Field'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { useToast } from '../../../../hooks/useToast'
import { allYachts, crewEligibility, lookup, tripFor } from '../../../../domain/bookings'
import { boardTrips, crewLoad } from '../../../../domain/crewViews'
import { addDays, formatCalendarDate } from '../../../../domain/time'
import { proposeCrew, sendOffers, suggestCrew, withdrawAssignment } from '../../../../api/crew'
import { CONNECTED } from '../../../../api/source'
import { AssignDialog, ResponseDialog } from '../dialogs/AssignDialog'
import { TripCard } from './TripCard'
import { PeoplePanel } from './PeoplePanel'
import { liveParams } from '../../../../lib/url'

const RANGES = [
  { key: 'week', label: 'Next 7 days', days: 7, offset: 0 },
  { key: 'today', label: 'Today', days: 1, offset: 0 },
  { key: 'tomorrow', label: 'Tomorrow', days: 1, offset: 1 },
  { key: 'fortnight', label: 'Next 14 days', days: 14, offset: 0 },
]

/**
 * The assignment board (PRD §11.3 Screen 25, §13.6): every upcoming trip with
 * the roles it needs, beside the people who could fill them.
 *
 * Drag a person onto a role, or pick a person and then a role — the second
 * way works by keyboard and on a phone. While someone is held, every empty
 * role on the board says whether they can take it and, if not, why: an
 * overlapping trip, an expired certificate, a missing qualification, time
 * off, or the daily-hour limit. A drop makes a proposal; nothing reaches the
 * crew member until the offer is sent.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, perms: import('../permissions').CrewPermissions }} props
 */
export function BoardView({ state, perms }) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const range = RANGES.find((r) => r.key === params.get('range')) ?? RANGES[0]
  const yachtId = params.get('yacht') ?? ''
  const needsOnly = params.get('needs') === '1'
  const today = state.workspace.today
  const from = addDays(today, range.offset)
  const to = addDays(from, range.days - 1)
  const [held, setHeld] = useState(/** @type {string | null} */ (null))
  const [dialog, setDialog] = useState(
    /** @type {{ kind: 'choose', bookingId: string, role: string, replaces: string | null } | { kind: 'answer' | 'release', bookingId: string, assignmentId: string } | null} */ (null),
  )

  const all = boardTrips(state, { from, to, yachtId })
  const trips = needsOnly ? all.filter((t) => t.open || t.conflicts) : all
  const people = crewLoad(state, { from, to })
  const proposals = all.flatMap((t) => t.slots.filter((x) => x.assignment?.state === 'proposed').map((x) => ({ bookingId: t.booking.id, assignmentId: /** @type {string} */ (x.assignment?.id) })))
  const needing = all.filter((t) => t.open)
  const heldPerson = held ? lookup(state).crew.get(held) ?? null : null

  // Escape lets go of whoever is held.
  useEffect(() => {
    if (!held) return
    const onKey = (/** @type {KeyboardEvent} */ e) => e.key === 'Escape' && setHeld(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [held])

  /** What the held person would mean for an empty role. @param {string} bookingId @param {string} role */
  const fitFor = (bookingId, role) => {
    if (!heldPerson) return null
    const b = state.bookings.find((x) => x.id === bookingId)
    if (!b) return null
    if (!heldPerson.roles.includes(role)) return { ok: false, reason: `Doesn’t work as a ${role.toLowerCase()}` }
    const check = crewEligibility(state, heldPerson, tripFor(b, role))
    return { ok: check.ok, reason: check.problems[0] ?? null }
  }

  // Connected, the booking service keeps no drafts: a person dropped on a role is offered it there.
  const propose = async (/** @type {string} */ bookingId, /** @type {string} */ role, /** @type {string} */ crewId) => {
    const result = CONNECTED
      ? await import('../../../../api/liveBookings').then((m) => m.assignCrewOnline(bookingId, { role, crewId, reason: '' }))
      : proposeCrew(bookingId, { role, crewId })
    const name = lookup(state).crew.get(crewId)?.name
    toast(result.ok ? (CONNECTED ? `${name} offered the ${role.toLowerCase()} role on ${bookingId} — let them know` : `${name} proposed for ${bookingId} — send the offer when you’re ready`) : result.error)
    if (result.ok) setHeld(null)
  }
  const setParam = (/** @type {string} */ key, /** @type {string} */ value) => {
    setParams(
      () => {
        const next = liveParams()
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const byDate = trips.reduce((groups, t) => {
    const g = groups.get(t.date) ?? []
    g.push(t)
    groups.set(t.date, g)
    return groups
  }, /** @type {Map<string, typeof trips>} */ (new Map()))

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <Tabs label="Dates" items={RANGES.map((r) => ({ key: r.key, label: r.label }))} value={range.key} onChange={(k) => setParam('range', k === 'week' ? '' : k)} />
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Yacht" className="w-[200px] max-[600px]:w-full">
            <Select value={yachtId} onChange={(e) => setParam('yacht', e.target.value)}>
              <option value="">All yachts</option>
              {allYachts(state)
                .filter((y) => y.status !== 'retired' && y.status !== 'draft')
                .map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Checkbox label="Only trips that need someone" checked={needsOnly} onChange={(e) => setParam('needs', e.target.checked ? '1' : '')} className="py-2.5" />
        </div>
      </div>

      {perms.assign && (needing.length > 0 || proposals.length > 0) && (
        <Notice
          className="mb-5"
          tone={needing.some((t) => t.urgency === 'critical') ? 'warning' : 'info'}
          title={
            needing.length
              ? `${needing.length} trip${needing.length === 1 ? '' : 's'} need${needing.length === 1 ? 's' : ''} crew ${range.days === 1 ? (range.offset ? 'tomorrow' : 'today') : `in the next ${range.days} days`}`
              : `${proposals.length} proposal${proposals.length === 1 ? '' : 's'} not sent yet`
          }
          action={
            <span className="flex flex-wrap gap-2">
              {needing.length > 0 && !CONNECTED && (
                <Button
                  size="small"
                  onClick={() => {
                    const r = suggestCrew(needing.map((t) => t.booking.id))
                    toast(`${r.proposed} proposed from each yacht’s regular crew${r.unfilled.length ? ` · ${r.unfilled.length} role${r.unfilled.length === 1 ? '' : 's'} nobody can take` : ''} — check them, then send`)
                  }}
                >
                  Suggest crew
                </Button>
              )}
              {proposals.length > 0 && !CONNECTED && (
                <Button
                  size="small"
                  variant="primary"
                  onClick={() => {
                    const r = sendOffers(proposals)
                    toast(`${r.sent} offer${r.sent === 1 ? '' : 's'} sent${r.skipped.length ? ` · ${r.skipped.length} kept back: ${r.skipped[0].name} — ${r.skipped[0].reason}` : ''}`)
                  }}
                >
                  Send {proposals.length} offer{proposals.length === 1 ? '' : 's'}
                </Button>
              )}
            </span>
          }
        >
          {CONNECTED
            ? 'Drag a person onto a role, or choose a person and then a role. They’re offered it at once — let them know — and a role counts as filled once it’s accepted.'
            : 'Drag a person onto a role, or choose a person and then a role. Proposals stay on the board until you send them; a role counts as filled once it’s accepted.'}
        </Notice>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          {heldPerson && (
            <div className="sticky top-3 z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-tab-selected px-4 py-3 text-[13px] text-tab-selected-fg shadow-lg">
              <span>
                <strong className="font-semibold">{heldPerson.name}</strong> — choose a role below. Roles they can’t take say why.
              </span>
              <Button size="small" onClick={() => setHeld(null)}>
                Cancel
              </Button>
            </div>
          )}
          {trips.length ? (
            [...byDate.entries()].map(([date, list]) => (
              <section key={date} className="mb-6" aria-label={formatCalendarDate(date, 'long')}>
                <h2 className="mb-2.5 text-[13px] font-semibold text-ink-soft">
                  {date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : formatCalendarDate(date, 'weekday')}
                  <span className="ml-2 font-normal text-muted">
                    {list.length} trip{list.length === 1 ? '' : 's'}
                    {list.some((t) => t.open) ? ` · ${list.filter((t) => t.open).length} need crew` : ''}
                  </span>
                </h2>
                <div className="grid gap-3">
                  {list.map((t) => (
                    <TripCard
                      key={t.booking.id}
                      trip={t}
                      state={state}
                      canAssign={perms.assign}
                      held={heldPerson}
                      fitFor={fitFor}
                      onDropPerson={(role, crewId) => propose(t.booking.id, role, crewId)}
                      onChoose={(role, replaces) => setDialog({ kind: 'choose', bookingId: t.booking.id, role, replaces })}
                      onSend={(assignmentId) => {
                        if (CONNECTED) return setDialog({ kind: 'answer', bookingId: t.booking.id, assignmentId })
                        const r = sendOffers([{ bookingId: t.booking.id, assignmentId }])
                        toast(r.sent ? 'Offer sent' : `Not sent — ${r.skipped[0]?.reason ?? 'no longer eligible'}`)
                      }}
                      onWithdraw={async (assignmentId, state_) =>
                        state_ === 'proposed'
                          ? toast(
                              (CONNECTED
                                ? await import('../../../../api/liveBookings').then((m) => m.withdrawAssignmentOnline(t.booking.id, assignmentId, { reason: '' }))
                                : withdrawAssignment(t.booking.id, assignmentId, { reason: '' })
                              ).ok
                                ? 'Proposal withdrawn'
                                : 'Couldn’t withdraw',
                            )
                          : setDialog({ kind: 'release', bookingId: t.booking.id, assignmentId })
                      }
                      onAnswer={(assignmentId) => setDialog({ kind: 'answer', bookingId: t.booking.id, assignmentId })}
                    />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <Panel>
              <EmptyState icon="users" title={needsOnly ? 'Every trip is staffed' : 'No trips in these dates'}>
                {needsOnly ? 'Nothing in these dates is waiting for crew.' : 'Choose a longer range, or another yacht.'}
              </EmptyState>
            </Panel>
          )}
        </div>
        <PeoplePanel people={people} held={held} canAssign={perms.assign} onHold={setHeld} range={range.label.toLowerCase()} />
      </div>

      <BoardDialogs
        state={state}
        dialog={dialog}
        onClose={() => setDialog(null)}
        onDone={(m) => {
          setDialog(null)
          toast(m)
        }}
      />
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <Icon name="check" size={13} />
        Proposed roles are drafts. Offered roles wait for the crew member’s answer in the crew app.
      </p>
    </>
  )
}

/**
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   dialog: { kind: 'choose', bookingId: string, role: string, replaces: string | null } | { kind: 'answer' | 'release', bookingId: string, assignmentId: string } | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
function BoardDialogs({ state, dialog, onClose, onDone }) {
  if (!dialog) return null
  const booking = state.bookings.find((b) => b.id === dialog.bookingId)
  if (!booking) return null
  if (dialog.kind === 'choose') {
    const replaces = dialog.replaces ? (booking.assignments.find((a) => a.id === dialog.replaces) ?? null) : null
    return <AssignDialog state={state} booking={booking} role={dialog.role} replaces={replaces} mode="propose" onClose={onClose} onDone={onDone} />
  }
  const assignment = booking.assignments.find((a) => a.id === dialog.assignmentId)
  if (!assignment) return null
  if (dialog.kind === 'answer') return <ResponseDialog state={state} booking={booking} assignment={assignment} onClose={onClose} onDone={onDone} />
  const name = lookup(state).crew.get(assignment.crewId)?.name ?? 'Crew'
  return (
    <ReasonDialog
      title={`Release ${name} from ${booking.id}?`}
      notice={`${name} is told they’re no longer ${assignment.role.toLowerCase()} on this trip, and the role goes back on the board.`}
      tone="warning"
      label="Why?"
      confirmLabel={`Release ${name}`}
      confirmVariant="destructive"
      onConfirm={(reason) =>
        CONNECTED
          ? import('../../../../api/liveBookings').then((m) => m.withdrawAssignmentOnline(booking.id, assignment.id, { reason }))
          : withdrawAssignment(booking.id, assignment.id, { reason })
      }
      onClose={onClose}
      onDone={() => onDone(`${name} released from ${booking.id}`)}
    />
  )
}
