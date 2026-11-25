import { Checkbox, Field, Input, Select, Textarea } from '../../../../../ui/Field'
import { Icon } from '../../../../../ui/Icon'
import { FUEL_POLICIES, FUEL_TYPES, GUEST_TEXT_LIMIT, guestCeiling } from '../../../../../domain/yachts'
import { canStore } from '../../../../../api/source'
import { FieldGroup } from '../../../../../ui/FormPanel'
import { cx } from '../../../../../lib/cx'

/**
 * Specifications (Screen 4), grouped the way a surveyor reads them:
 * dimensions, build, propulsion, accommodation, capacity & safety, commercial
 * — the API's whole specification (§4.3), so nothing it holds is hidden.
 *
 * The guest ceiling is not a field. It is worked out from the insured and
 * certified limits, shown read-only with the reason, and there is nowhere to
 * override it (PRD §4 Principle 4).
 *
 * @param {import('./types').TabProps<ReturnType<typeof import('./forms').specificationsDraft>>} props
 */
export function SpecificationsTab({ draft, setDraft }) {
  const set = (/** @type {Partial<typeof draft>} */ patch) => setDraft({ ...draft, ...patch })
  const ceiling = guestCeiling({ specs: { insuredCapacity: Number(draft.insuredCapacity) || 0, certifiedCapacity: Number(draft.certifiedCapacity) || 0 } })
  const fuels = draft.fuel && !FUEL_TYPES.includes(draft.fuel) ? [draft.fuel, ...FUEL_TYPES] : FUEL_TYPES

  /**
   * @param {typeof import('./forms').NUMERIC[number]} key
   * @param {string} label
   * @param {{ step?: number, hint?: string, required?: boolean, suffix?: string }} [opts]
   */
  const number = (key, label, opts = {}) => (
    <Field label={opts.suffix ? `${label} · ${opts.suffix}` : label} hint={opts.hint} required={opts.required}>
      <Input
        type="number"
        inputMode={opts.step && opts.step < 1 ? 'decimal' : 'numeric'}
        min={0}
        step={opts.step ?? 1}
        value={draft[key]}
        placeholder="—"
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  )

  /** @param {'builder'|'model'|'flagState'|'engineMake'|'shoesPolicy'} key @param {string} label @param {{ placeholder?: string, hint?: string, maxLength?: number }} [opts] */
  const text = (key, label, opts = {}) => (
    <Field label={label} hint={opts.hint}>
      <Input value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} placeholder={opts.placeholder} maxLength={opts.maxLength ?? 255} />
    </Field>
  )

  return (
    <>
      <FieldGroup title="Dimensions">
        {number('lengthFt', 'Length', { suffix: 'ft', step: 0.1 })}
        {number('beamFt', 'Beam', { suffix: 'ft', step: 0.1 })}
        {number('draftFt', 'Draft', { suffix: 'ft', step: 0.1 })}
        {number('airDraftFt', 'Air draft', { suffix: 'ft', step: 0.1, hint: 'Height above the water — bridges.' })}
        {number('displacementLb', 'Displacement', { suffix: 'lb' })}
      </FieldGroup>

      <FieldGroup title="Build">
        {text('builder', 'Builder')}
        {text('model', 'Model')}
        {number('year', 'Year built')}
        {number('refitYear', 'Last refit', { hint: 'The year, if it has had one.' })}
        {text('flagState', 'Flag state', { placeholder: 'e.g. US', maxLength: 64 })}
      </FieldGroup>

      <FieldGroup title="Propulsion & speed">
        {text('engineMake', 'Engine make', { placeholder: 'e.g. Volvo Penta IPS 800' })}
        {number('engineCount', 'Engines')}
        {number('horsepower', 'Total horsepower', { suffix: 'hp' })}
        <Field label="Fuel">
          <Select value={draft.fuel} onChange={(e) => set({ fuel: e.target.value })}>
            <option value="">Not stated</option>
            {fuels.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </Select>
        </Field>
        {number('fuelCapacityGal', 'Fuel capacity', { suffix: 'gal' })}
        {number('rangeNm', 'Range', { suffix: 'nm' })}
        {number('cruiseKnots', 'Cruising speed', { suffix: 'knots', step: 0.1 })}
        {number('maxKnots', 'Top speed', { suffix: 'knots', step: 0.1 })}
      </FieldGroup>

      <FieldGroup title="Accommodation">
        {number('cabins', 'Cabins')}
        {number('berths', 'Berths')}
        {number('heads', 'Heads')}
        {number('showers', 'Showers')}
        {number('waterCapacityGal', 'Fresh water', { suffix: 'gal' })}
      </FieldGroup>

      <section>
        <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Capacity & safety</h3>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_300px] items-start gap-5 max-[1100px]:grid-cols-1">
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            {number('insuredCapacity', 'Insured guest limit', { required: true, hint: 'From the insurance policy. Infants count.' })}
            {number('certifiedCapacity', 'Certified capacity', { hint: 'From the certificate of inspection, if it has one.' })}
            {number('minCrew', 'Minimum crew', { hint: 'Counted with guests for life jackets.' })}
            <div className="grid grid-cols-2 gap-3">
              {number('lifeJacketsAdult', 'Life jackets · adult')}
              {number('lifeJacketsChild', 'Child')}
            </div>
          </div>

          <div
            className={cx(
              'rounded-2xl border px-5 py-4',
              ceiling.value ? 'border-accent/25 bg-accent-wash/55' : 'border-status-warning-fg/25 bg-status-warning-bg',
            )}
          >
            <p className="flex items-center gap-2 text-xs font-medium text-ink-soft">
              <Icon name="users" size={15} />
              Guest ceiling
            </p>
            <p className="mt-2 font-display text-[30px] leading-none tracking-[-1px] tabular-nums">
              {ceiling.value ? `${ceiling.value} guests` : 'Not set'}
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-muted">{ceiling.explanation}</p>
            <p className="mt-2 text-xs leading-relaxed font-medium text-ink-soft">
              No booking can exceed it, and there is no override — not for staff, not for owners.
            </p>
          </div>
        </div>
      </section>

      <section>
        <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Commercial</h3>
        <div className="mt-3 grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Fuel policy" hint="Shown to customers on the yacht page and quote.">
            <Select value={draft.fuelPolicy ?? ''} onChange={(e) => set({ fuelPolicy: e.target.value || null })}>
              <option value="">Not stated</option>
              {Object.entries(FUEL_POLICIES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          {text('shoesPolicy', 'Shoes', { placeholder: 'e.g. Bare feet or soft soles on deck' })}
          <div className="col-span-full grid grid-cols-2 gap-3 max-[600px]:grid-cols-1">
            <Checkbox label="Pets welcome" checked={draft.petsAllowed} onChange={(e) => set({ petsAllowed: e.target.checked })} />
            <Checkbox label="Smoking on deck" checked={draft.smokingAllowed} onChange={(e) => set({ smokingAllowed: e.target.checked })} />
          </div>
          <Field label="Accessibility notes" hint="Be specific — boarding, steps, heads. Customers read this before they book." className="col-span-full">
            <Textarea value={draft.accessibility} onChange={(e) => set({ accessibility: e.target.value })} rows={2} />
          </Field>
        </div>
      </section>

      {canStore('yachtGuestInfo') && (
        <section>
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Guest-facing information</h3>
          <p className="mt-1 text-xs text-muted">Shown in the booking widget when a guest opens the yacht’s photos and details.</p>
          <div className="mt-3 grid gap-4">
            <Field label="Yacht description" hint="A few sentences on what it’s like aboard — space, shade, the feel of the day.">
              <Textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} rows={3} maxLength={GUEST_TEXT_LIMIT} />
            </Field>
            <Field label="Guest guidelines" hint="What to bring and what to expect at boarding. Fuel, pets, smoking and accessibility are shown from the fields above.">
              <Textarea value={draft.guidelines} onChange={(e) => set({ guidelines: e.target.value })} rows={3} maxLength={GUEST_TEXT_LIMIT} />
            </Field>
          </div>
        </section>
      )}
    </>
  )
}
