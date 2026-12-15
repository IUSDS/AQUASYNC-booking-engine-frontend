import { ChoiceCards, Field, Input } from '../../../../../ui/Field'
import { Button } from '../../../../../ui/Button'
import { Icon } from '../../../../../ui/Icon'
import { FieldGroup } from '../../../../../ui/FormPanel'
import { MODES, ruleCondition } from '../../../../../domain/experiences'
import { crewOnEachYacht } from '../../../../../domain/catalog'
import { formatDuration } from '../../../../../domain/time'
import { CrewRulesEditor } from '../../CrewRulesEditor'
import { crewRules } from '../../crewRows'
import { ResourceRequirementsEditor } from '../../ResourceRequirementsEditor'
import { CONNECTED, canStore } from '../../../../../api/source'
import { cx } from '../../../../../lib/cx'

/**
 * Operational (PRD Screen 7): how the trip runs — private or shared, how long,
 * its variants, the time around it and the crew it needs.
 *
 * Variants are "the same trip, but six hours" or "the same trip, in the
 * afternoon" without a second product to photograph and price (SDD §5.4).
 * Buffers here only ever lengthen the yacht's own; crew lines here replace the
 * yacht's rule for that role, and the preview shows the result on every yacht
 * that runs it.
 *
 * Connected, a variant has no price change (the booking service prices
 * variants on rate cards), crew comes across with the crew module, and a
 * resource is counted per booking.
 *
 * @param {import('./CommercialTab').BuilderTabProps} props
 */
export function OperationalTab({ state, experience, draft, setDraft, canEdit }) {
  /** @type {ReturnType<typeof import('./forms').operationalDraft>} */
  const d = draft
  const set = (/** @type {Partial<typeof d>} */ patch) => setDraft({ ...d, ...patch })
  const updateVariant = (/** @type {number} */ i, /** @type {Partial<typeof d.variants[number]>} */ patch) =>
    set({ variants: d.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) })
  const minutes = Number(d.durationMinutes) || 0
  const pricing = canStore('tourTypePricing')
  const onYachts = crewOnEachYacht(state, { ...experience, crewRequirements: crewRules(d.crew) })

  return (
    <>
      <ChoiceCards
        legend="Charter mode"
        name="mode"
        columns={2}
        value={d.mode}
        onChange={(mode) => set({ mode })}
        // The booking service sells whole yachts only: shared is offered only to a trip that already is, to move it to private.
        options={Object.entries(MODES)
          .filter(([value]) => !CONNECTED || value === 'exclusive' || experience.mode === 'shared')
          .map(([value, m]) => ({ value, label: m.long, description: value === 'shared' && CONNECTED ? 'No longer sold: departures with guests aboard keep them, but take no new bookings.' : m.description }))}
      />
      {CONNECTED && experience.mode !== 'shared' && <p className="-mt-3 text-xs text-muted">The booking service sells whole yachts only: one party has the yacht, whatever its size.</p>}

      <FieldGroup title="Length">
        <Field label="Standard length · minutes" required hint={minutes ? `${formatDuration(minutes)} — used when a trip has no variant.` : undefined}>
          <Input type="number" inputMode="numeric" min={15} step={15} value={d.durationMinutes} onChange={(e) => set({ durationMinutes: e.target.value })} />
        </Field>
      </FieldGroup>

      <section>
        <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Variants</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          The same trip at another length or time of day. A start band limits when it can depart online
          {pricing ? '; a price change is added to the charter rate as its own line.' : '; rate cards price each variant.'}
        </p>
        {d.variants.length === 0 ? (
          <p className="mt-3 rounded-xl bg-white/60 px-4 py-3 text-[13px] text-muted">
            No variants — every trip is {minutes ? formatDuration(minutes) : 'the standard length'}, at any start time.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2.5">
            {d.variants.map((v, i) => (
              <li
                key={v.id || i}
                className={cx(
                  'grid items-end gap-3 rounded-xl border border-field-line bg-white/70 px-3.5 py-3 max-[1100px]:grid-cols-3 max-[600px]:grid-cols-2',
                  pricing ? 'grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1.6fr)_110px_110px_auto]' : 'grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1.6fr)_110px_auto]',
                )}
              >
                <Field label="Name">
                  <Input value={v.label} onChange={(e) => updateVariant(i, { label: e.target.value })} placeholder="e.g. Afternoon" />
                </Field>
                <Field label="Minutes">
                  <Input type="number" inputMode="numeric" min={15} step={15} value={v.durationMinutes} onChange={(e) => updateVariant(i, { durationMinutes: e.target.value })} />
                </Field>
                <fieldset className="m-0 min-w-0 border-0 p-0 max-[600px]:col-span-2">
                  <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Starts between</legend>
                  <div className="flex items-center gap-2">
                    <Input type="time" aria-label={`${v.label || 'Variant'} earliest start`} value={v.startFrom} step={900} onChange={(e) => updateVariant(i, { startFrom: e.target.value })} />
                    <span className="text-xs text-muted">and</span>
                    <Input type="time" aria-label={`${v.label || 'Variant'} latest start`} value={v.startTo} step={900} onChange={(e) => updateVariant(i, { startTo: e.target.value })} />
                  </div>
                </fieldset>
                {pricing && (
                  <Field label="Price ±%">
                    <Input type="number" inputMode="decimal" value={v.priceModifierPercent} onChange={(e) => updateVariant(i, { priceModifierPercent: e.target.value })} />
                  </Field>
                )}
                <Field label="Min party">
                  <Input type="number" inputMode="numeric" min={1} value={v.minGuests} placeholder="—" onChange={(e) => updateVariant(i, { minGuests: e.target.value })} />
                </Field>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => set({ variants: d.variants.filter((_, j) => j !== i) })}
                    aria-label={`Remove ${v.label || 'variant'}`}
                    className="mb-1.5 grid size-9 place-items-center rounded-full text-muted transition hover:bg-accent-wash hover:text-ink"
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <Button
            size="small"
            className="mt-3"
            onClick={() =>
              set({
                variants: [
                  ...d.variants,
                  { id: '', label: '', durationMinutes: d.durationMinutes, startFrom: '', startTo: '', priceModifierPercent: '0', minGuests: '' },
                ],
              })
            }
          >
            <Icon name="plus" size={14} />
            Add a variant
          </Button>
        )}
      </section>

      <FieldGroup
        title="Time around the trip"
        sub="Leave blank to use each yacht’s own. A value here only ever lengthens it — the longer of the two applies."
      >
        <Field label="Setup · minutes" hint="Before guests board — for a wedding, the ceremony setup.">
          <Input type="number" inputMode="numeric" min={0} max={1440} value={d.setupMinutes} placeholder="Yacht’s own" onChange={(e) => set({ setupMinutes: e.target.value })} />
        </Field>
        {canStore('tourTypeBreakdown') && (
          <Field label="Breakdown · minutes" hint="After guests leave.">
            <Input type="number" inputMode="numeric" min={0} max={1440} value={d.breakdownMinutes} placeholder="Yacht’s own" onChange={(e) => set({ breakdownMinutes: e.target.value })} />
          </Field>
        )}
        <Field label="Minimum turnaround · minutes" hint="Floor under the yacht’s turnaround before the next charter.">
          <Input type="number" inputMode="numeric" min={0} max={1440} value={d.minTurnaroundMinutes} placeholder="Yacht’s own" onChange={(e) => set({ minTurnaroundMinutes: e.target.value })} />
        </Field>
      </FieldGroup>

      <section className="grid gap-3">
        <div>
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Crew this experience needs</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            On top of each yacht’s own crew rules. A role set here replaces the yacht’s rule for that role; an offering can override it again.
          </p>
        </div>
        <CrewRulesEditor
          rows={d.crew}
          onChange={(crew) => set({ crew })}
          canEdit={canEdit}
          emptyText="Nothing extra — each yacht’s own crew rules apply."
        />
        {onYachts.length > 0 && (
          <div className="rounded-2xl bg-accent-wash/45 px-5 py-4">
            <p className="text-[13px] font-semibold text-ink-soft">On each yacht that runs it</p>
            <ul className="mt-2 grid gap-1.5 text-[13px]">
              {onYachts.map(({ offering, rules }) => (
                <li key={offering.id} className="flex flex-wrap gap-x-2">
                  <span className="font-medium text-ink">{offering.yacht.name}</span>
                  <span className="text-muted">
                    {rules.map((r) => `${r.count > 1 ? `${r.count} × ` : ''}${r.role}${r.aboveGuests || r.aboveMinutes ? ` (${ruleCondition(r).toLowerCase()})` : ''}`).join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <div>
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Resources it takes</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            From the shared inventory — a tender for the island stop, a tackle set per guest. A booking isn’t sold if a resource it can’t sail without is all taken. Bookings already made keep what they were allocated.
          </p>
        </div>
        <ResourceRequirementsEditor
          rows={d.resources}
          onChange={(resources) => set({ resources })}
          resources={state.resources}
          perGuest={canStore('resourceScaling')}
          canEdit={canEdit}
          emptyText="None — the yacht carries everything this trip needs."
        />
      </section>
    </>
  )
}
