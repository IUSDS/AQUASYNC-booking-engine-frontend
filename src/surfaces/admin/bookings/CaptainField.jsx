import { Field, Select, Textarea } from '../../../ui/Field'
import { crewCandidates, offeringFor } from '../../../domain/bookings'
import { priorityLabel } from '../../../domain/crew'
import { CONNECTED } from '../../../api/source'

/**
 * The captain rule at confirmation (PRD §11.3 Screen 25): a trip that needs a
 * captain is confirmed with one chosen — the regular captain for the yacht
 * is offered first — or with a recorded reason for confirming without.
 * Captains who can't take the trip are listed with why, so nobody wonders
 * where the usual skipper went.
 *
 * `value.captainId` null means "the best eligible captain".
 *
 * @param {{
 *   state: import('../../../api/store').WorkspaceState,
 *   trip: { id: string, yachtId: string, experienceId: string, starts_at: string, ends_at: string, timezone: string, guests: number } | null,
 *   value: { captainId: string | null, override: string },
 *   onChange: (value: { captainId: string | null, override: string }) => void,
 * }} props
 */
export function CaptainField({ state, trip, value, onChange }) {
  if (!trip) return null
  const offering = offeringFor(state, trip.yachtId, trip.experienceId)
  if (!offering?.crew.some((r) => r.role === 'Captain')) return null
  const candidates = crewCandidates(state, { ...trip, role: 'Captain' })
  const eligible = candidates.filter((c) => c.ok)
  const chosen = value.captainId === null ? (eligible[0]?.person.id ?? '') : value.captainId
  return (
    <div className="grid gap-3">
      <Field
        label="Captain"
        required
        hint={
          chosen
            ? CONNECTED
              ? 'They’re offered the trip when it’s booked. The booking service doesn’t message crew yet — let them know.'
              : 'They’re sent the offer when the booking is confirmed.'
            : 'The trip goes on the assignment board and can’t be checked in until a captain accepts.'
        }
      >
        <Select value={chosen} onChange={(e) => onChange({ ...value, captainId: e.target.value })}>
          {eligible.map((c) => (
            <option key={c.person.id} value={c.person.id}>
              {c.person.name} · {priorityLabel(c.priority).toLowerCase()}
            </option>
          ))}
          <option value="">Assign later — say why</option>
          {candidates
            .filter((c) => !c.ok)
            .map((c) => (
              <option key={c.person.id} value={c.person.id} disabled>
                {c.person.name} — {c.problems[0]}
              </option>
            ))}
        </Select>
      </Field>
      {!chosen && (
        <Field label="Why is it confirmed without a captain?" required>
          <Textarea rows={2} value={value.override} onChange={(e) => onChange({ ...value, override: e.target.value })} placeholder="Daniel confirms his week on Monday" />
        </Field>
      )}
    </div>
  )
}
