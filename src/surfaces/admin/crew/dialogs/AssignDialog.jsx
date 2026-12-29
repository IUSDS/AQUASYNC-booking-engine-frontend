import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Avatar } from '../../../../ui/Avatar'
import { ChoiceCards, Field, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { StatusBadge } from '../../../../components/StatusBadge'
import { crewCandidates, lookup, tripFor } from '../../../../domain/bookings'
import { headlineCertificate, hoursLabel, priorityLabel } from '../../../../domain/crew'
import { formatDateTime } from '../../../../domain/time'
import { assignCrew, proposeCrew, recordResponse } from '../../../../api/crew'
import { CONNECTED } from '../../../../api/source'
import { readCandidates } from '../../../../api/crewCandidates'
import { useReport } from '../../reports/useReport'

/**
 * Choose who fills a role (PRD §11.3 Screen 25, §13.6) — from the booking or
 * the assignment board, and the way to staff a trip without dragging.
 *
 * Everyone who works the role is listed with their eligibility already
 * worked out, best first: the yacht's regular crew, then back-ups, then the
 * people who can't, each saying why ("Away — Time off · Sep 24 – Sep 27").
 * From the board it proposes (a draft to send later); from the booking it
 * sends the offer at once. Replacing someone needs a reason.
 *
 * Connected, a booking from the booking service is offered at once from
 * either place — the service keeps no drafts — and the offer is recorded
 * there; it doesn't message crew yet, so the operator tells them. The service's
 * own word on who can take the trip replaces the console's once it's in.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   booking: import('../../../../api/store').WorkspaceState['bookings'][number],
 *   role: string,
 *   replaces?: import('../../../../api/store').WorkspaceState['bookings'][number]['assignments'][number] | null,
 *   mode: 'offer' | 'propose',
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function AssignDialog({ state, booking, role, replaces = null, mode, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(/** @type {string | null} */ (null))
  const l = lookup(state)
  const yacht = l.yachts.get(booking.yachtId)
  const online = CONNECTED && Boolean(booking.api)
  const { data } = useReport(readCandidates, online ? { uuid: booking.api.id, role } : null)
  const said = /** @type {Record<string, { ok: boolean, problem: string, priority: number | null }>} */ (data ?? {})
  const candidates = crewCandidates(state, tripFor(booking, role))
    .filter((c) => c.person.id !== replaces?.crewId)
    .map((c) => {
      const s = said[c.person.id]
      return s ? { ...c, ok: s.ok, priority: s.priority ?? c.priority, problems: s.ok ? [] : c.problems.length ? c.problems : [s.problem] } : c
    })
    .sort((a, b) => Number(b.ok) - Number(a.ok) || (a.priority ?? 99) - (b.priority ?? 99) || a.person.name.localeCompare(b.person.name))
  const needsReason = Boolean(replaces && replaces.state !== 'proposed')
  const proposing = mode === 'propose' && !replaces && !online

  const choose = async (/** @type {string} */ crewId, /** @type {string} */ name) => {
    setBusy(crewId)
    const result = online
      ? await import('../../../../api/liveBookings').then((m) => m.assignCrewOnline(booking.id, { role, crewId, reason, replaces: replaces?.id ?? null }))
      : proposing
        ? proposeCrew(booking.id, { role, crewId })
        : assignCrew(booking.id, { role, crewId, reason, replaces: replaces?.id ?? null })
    setBusy(null)
    if (!result.ok) return setError(result.error)
    onDone(proposing ? `${name} proposed for ${booking.id}` : online ? `${name} offered the ${role.toLowerCase()} role — let them know` : `Offer sent to ${name}`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={replaces ? `Replace ${l.crew.get(replaces.crewId)?.name ?? 'the'} ${role.toLowerCase()}` : `Choose a ${role.toLowerCase()}`}
      description={`${booking.id} · ${yacht?.name} · ${formatDateTime(booking.starts_at, booking.timezone)} · ${booking.guests.length} guests`}
    >
      {needsReason && (
        <Field label="Why are they being replaced?" required hint="Goes to them with the release." className="mb-5">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      )}

      <ul className="grid gap-2" aria-label={`${role} candidates`}>
        {candidates.map(({ person, ok, problems, warnings, priority, dayMinutes }) => (
          <li key={person.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line-soft bg-white/70 px-4 py-3">
            <Avatar name={person.name} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {person.name}
                {priority === 1 && <span className="ml-2 rounded-full bg-accent-wash px-2 py-0.5 text-[11px] font-semibold text-accent">Regular on {yacht?.name}</span>}
              </p>
              <p className="text-xs text-muted">
                {headlineCertificate(person)}
                {priority !== null && priority > 1 ? ` · ${priorityLabel(priority)}` : ''}
                {ok ? ` · ${hoursLabel(dayMinutes)} that day with this trip` : ''}
                {warnings.filter((w) => !/^(First back-up|Back-up)/.test(w)).map((w) => (
                  <span key={w} className="text-status-warning-fg"> · {w}</span>
                ))}
              </p>
            </div>
            {ok ? (
              <>
                <StatusBadge status="Eligible" />
                <Button size="small" variant="primary" disabled={busy !== null} onClick={() => choose(person.id, person.name)}>
                  {busy === person.id ? 'Saving…' : proposing ? 'Propose' : online ? 'Offer' : 'Send offer'}
                </Button>
              </>
            ) : (
              <span className="max-w-[260px] text-right text-xs text-muted">
                <StatusBadge status="Not eligible" />
                <span className="mt-1 block">{problems[0]}</span>
              </span>
            )}
          </li>
        ))}
      </ul>

      {!candidates.some((c) => c.ok) && (
        <Notice tone="warning" className="mt-4" title={`No ${role.toLowerCase()} can take this trip`}>
          Free someone from an overlapping trip, renew a certificate, check someone out on {yacht?.name}, or move the trip.
        </Notice>
      )}
      {error && <Notice tone="critical" className="mt-4">{error}</Notice>}
    </Modal>
  )
}

/**
 * Record an answer that came outside the crew app — accepted or declined —
 * with how it was given.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   booking: import('../../../../api/store').WorkspaceState['bookings'][number],
 *   assignment: import('../../../../api/store').WorkspaceState['bookings'][number]['assignments'][number],
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function ResponseDialog({ state, booking, assignment, onClose, onDone }) {
  const [response, setResponse] = useState(/** @type {'accepted'|'declined'} */ ('accepted'))
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const name = lookup(state).crew.get(assignment.crewId)?.name ?? 'Crew'

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result =
      CONNECTED && booking.api
        ? await import('../../../../api/liveBookings').then((m) => m.recordResponseOnline(booking.id, assignment.id, { response, reason }))
        : recordResponse(booking.id, assignment.id, { response, reason })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(response === 'accepted' ? `${name} confirmed on ${booking.id}` : `${name} declined — ${booking.id} needs a ${assignment.role.toLowerCase()}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Record ${name}’s answer`}
      description={`${assignment.role} on ${booking.id}. Use this when they answered outside the crew app.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="crew-response" disabled={busy}>
            {busy ? 'Saving…' : response === 'accepted' ? 'Record acceptance' : 'Record decline'}
          </Button>
        </>
      }
    >
      <form id="crew-response" onSubmit={submit} className="grid gap-4">
        <ChoiceCards
          legend="Their answer"
          name="response"
          columns={2}
          value={response}
          onChange={(v) => setResponse(/** @type {'accepted'|'declined'} */ (v))}
          options={[
            { value: 'accepted', label: 'Accepted', description: 'The role counts as filled.' },
            { value: 'declined', label: 'Declined', description: 'The trip goes back on the board for someone else.' },
          ]}
        />
        <Field label={response === 'accepted' ? 'How was it confirmed?' : 'Why did they decline?'} required>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={response === 'accepted' ? 'Confirmed by phone at 9:10 AM' : 'Already booked elsewhere that day'} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
