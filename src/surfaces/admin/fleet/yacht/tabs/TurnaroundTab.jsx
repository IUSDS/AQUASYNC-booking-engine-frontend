import { Checkbox, Field, Input } from '../../../../../ui/Field'
import { Notice } from '../../../../../ui/Notice'
import { bufferExample, turnaroundConflicts } from '../../../../../domain/fleet'
import { formatDuration } from '../../../../../domain/time'
import { canStore } from '../../../../../api/source'
import { BookingLink } from '../../../../../components/BookingLink'

/** @typedef {import('./forms').TurnaroundDraft} TurnaroundDraft */

const ROWS = /** @type {const} */ ([
  { key: 'setupMinutes', label: 'Setup', help: 'Crew aboard before guests board — provisioning, safety check.' },
  { key: 'breakdownMinutes', label: 'Breakdown', help: 'After guests leave — unloading, securing the deck.' },
  { key: 'turnaroundMinutes', label: 'Turnaround', help: 'Between charters — cleaning, refuelling, resetting.' },
])

/**
 * Turnaround (Screen 4): the minutes around every trip that the hull is out
 * of use. Each value inherits the company default until it is set, and says
 * so. The effect on the calendar is spelled out on one of this yacht's real
 * trips, and drawn — so "why can't I book 2:30?" answers itself (Screen 11).
 *
 * Existing bookings never move. If new buffers would squeeze two of them, the
 * tab lists them before saving.
 *
 * Connected, the API keeps the turnaround only, as the yacht's own value;
 * setup and breakdown come from the company defaults.
 *
 * @param {import('./types').TabProps<TurnaroundDraft>} props
 */
export function TurnaroundTab({ state, yacht, draft, setDraft }) {
  const defaults = state.workspace.defaults
  const minutes = {
    setup: draft.setupMinutes === null ? defaults.setupMinutes : Number(draft.setupMinutes) || 0,
    breakdown: draft.breakdownMinutes === null ? defaults.breakdownMinutes : Number(draft.breakdownMinutes) || 0,
    turnaround: draft.turnaroundMinutes === null ? defaults.turnaroundMinutes : Number(draft.turnaroundMinutes) || 0,
  }

  const offered = state.offerings
    .filter((o) => o.yachtId === yacht.id && o.status === 'active')
    .map((o) => state.experiences.find((x) => x.id === o.experienceId))
    .filter((x) => x && x.mode === 'exclusive')
  const trip = offered.sort((a, b) => (b?.durationMinutes ?? 0) - (a?.durationMinutes ?? 0))[0]
  const tripMinutes = trip?.durationMinutes ?? 240
  const ex = bufferExample(minutes, tripMinutes)
  const total = minutes.setup + tripMinutes + minutes.breakdown + minutes.turnaround + minutes.setup

  const conflicts = turnaroundConflicts(state, yacht, {
    setupMinutes: minutes.setup,
    breakdownMinutes: minutes.breakdown,
    turnaroundMinutes: minutes.turnaround,
  })

  const ownBuffers = canStore('yachtBuffers')
  const rows = ownBuffers ? ROWS : ROWS.filter((r) => r.key === 'turnaroundMinutes')

  return (
    <>
      <div className={ownBuffers ? 'grid grid-cols-3 gap-4 max-[900px]:grid-cols-1' : 'grid max-w-[360px] gap-4'}>
        {rows.map((row) => {
          const inherited = draft[row.key] === null
          const fallback = defaults[row.key]
          return (
            <div key={row.key} className="grid content-start gap-2.5">
              <Field
                label={`${row.label} · minutes`}
                hint={!ownBuffers ? undefined : inherited ? `Inherited from company default: ${fallback} minutes` : `Company default is ${fallback} minutes`}
              >
                <Input
                  type="number"
                  min={0}
                  max={240}
                  step={5}
                  inputMode="numeric"
                  value={inherited ? String(fallback) : (draft[row.key] ?? '')}
                  disabled={inherited}
                  onChange={(e) => setDraft({ ...draft, [row.key]: e.target.value })}
                />
              </Field>
              {ownBuffers && (
                <Checkbox
                  label="Use the company default"
                  checked={inherited}
                  onChange={(e) => setDraft({ ...draft, [row.key]: e.target.checked ? null : String(fallback) })}
                  className="py-2.5"
                />
              )}
              <p className="text-xs leading-relaxed text-muted">
                {row.help}
                {!ownBuffers && ` Setup and breakdown come from the company: ${defaults.setupMinutes} and ${defaults.breakdownMinutes} minutes.`}
              </p>
            </div>
          )
        })}
      </div>

      <section className="rounded-2xl border border-field-line bg-white/70 px-5 py-5">
        <h3 className="text-[13px] font-semibold text-ink-soft">What this does to the calendar</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink">
          A {ex.boards} {trip ? trip.name.toLowerCase() : 'four-hour charter'} ({formatDuration(tripMinutes)}) holds {yacht.name} from{' '}
          <strong className="font-semibold">{ex.holdFrom}</strong> to <strong className="font-semibold">{ex.holdTo}</strong>. The next
          charter can board at <strong className="font-semibold">{ex.nextDeparture}</strong> at the earliest — {ex.gapMinutes} minutes
          after this one returns at {ex.returns}.
        </p>

        <div className="mt-5" aria-hidden="true">
          <div className="flex h-11 overflow-hidden rounded-xl text-[11px] font-medium">
            <Segment minutes={minutes.setup} total={total} className="bg-accent/25 text-accent-strong" label="Setup" />
            <Segment minutes={tripMinutes} total={total} className="bg-accent text-white" label="Guests aboard" />
            <Segment minutes={minutes.breakdown} total={total} className="bg-accent/25 text-accent-strong" label="Breakdown" />
            <Segment minutes={minutes.turnaround} total={total} className="buffer-hatch text-accent-strong" label="Turnaround" />
            <Segment minutes={minutes.setup} total={total} className="bg-[#dfe7f2] text-muted" label="Next setup" />
          </div>
          <div className="relative mt-1.5 h-4 text-[11px] text-muted tabular-nums">
            <span className="absolute left-0">{ex.holdFrom}</span>
            <span className="absolute -translate-x-1/2 max-[600px]:hidden" style={{ left: `${((minutes.setup + tripMinutes) / total) * 100}%` }}>
              {ex.returns}
            </span>
            <span className="absolute right-0">{ex.nextDeparture} next boarding</span>
          </div>
        </div>
      </section>

      {conflicts.length > 0 && (
        <Notice tone="warning" title={`${conflicts.length} upcoming pair${conflicts.length === 1 ? ' is' : 's are'} closer than this allows`}>
          <ul className="mt-1 grid gap-1">
            {conflicts.map((c) => (
              <li key={c.second.id}>
                <BookingLink bookingId={c.first.id} className="font-semibold underline">{c.first.id}</BookingLink> returns{' '}
                {c.first.endTimeLabel} and <BookingLink bookingId={c.second.id} className="font-semibold underline">{c.second.id}</BookingLink>{' '}
                boards {c.second.timeLabel} on {c.second.dateLabel} — {c.gapMinutes} minutes apart, {c.neededMinutes} needed.
              </li>
            ))}
          </ul>
          <p className="mt-2">Both bookings keep their times. The new buffer applies to everything booked from now on.</p>
        </Notice>
      )}
    </>
  )
}

/** @param {{ minutes: number, total: number, className: string, label: string }} props */
function Segment({ minutes, total, className, label }) {
  if (!minutes) return null
  const share = (minutes / total) * 100
  return (
    <div className={`flex min-w-0 items-center justify-center px-1 ${className}`} style={{ width: `${share}%` }}>
      {share > 9 && <span className="truncate">{label}</span>}
    </div>
  )
}
