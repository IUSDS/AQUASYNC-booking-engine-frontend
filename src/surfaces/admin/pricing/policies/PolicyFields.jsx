import { Button } from '../../../../ui/Button'
import { Checkbox, ChoiceCards, Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Icon } from '../../../../ui/Icon'
import { APPLIES_TO, DEPOSIT_TYPES, WEATHER_OFFERS, WEATHER_TREATMENTS } from '../../../../domain/policy'
import { canStore } from '../../../../api/source'

/**
 * What a step's percentage is of, and the fee it keeps — the same two
 * controls on every step of the ladder.
 *
 * @param {{ label: string, appliesTo: string, fee: string, onChange: (patch: { appliesTo?: string, fee?: string }) => void }} props
 */
function StepTerms({ label, appliesTo, fee, onChange }) {
  return (
    <>
      <span>of</span>
      <span className="w-[160px] shrink-0">
        <Select value={appliesTo} onChange={(e) => onChange({ appliesTo: e.target.value })} aria-label={`${label} refunds a share of`}>
          {Object.entries(APPLIES_TO).map(([value, a]) => (
            <option key={value} value={value}>
              {a.words}
            </option>
          ))}
        </Select>
      </span>
      <span>less a fee of</span>
      <span className="w-[110px] shrink-0">
        <MoneyInput value={fee} onChange={(e) => onChange({ fee: e.target.value })} aria-label={`${label} fee`} />
      </span>
    </>
  )
}

/**
 * The cancellation ladder editor (PRD Screen 17 "tier ladder editor"): one
 * row per step, furthest from departure first — "from 30 days before
 * departure, refund 100% of everything paid" — ending with what happens
 * closer than the last step, which every ladder must say. A step can refund
 * a share of the deposit or the balance only, and keep a fee on top.
 *
 * Connected, the booking service keeps no rebooking terms; it keeps what a
 * weather cancellation gets here instead of in a weather policy.
 *
 * @param {{ draft: any, set: (patch: object) => void }} props
 */
export function CancellationFields({ draft: d, set }) {
  const setStep = (/** @type {number} */ i, /** @type {object} */ patch) => set({ steps: d.steps.map((/** @type {object} */ s, j) => (j === i ? { ...s, ...patch } : s)) })
  const weatherHere = !canStore('weatherPolicies')
  return (
    <>
      <fieldset className="m-0 grid gap-3 border-0 p-0">
        <legend className="mb-2 text-[13px] font-medium text-ink-soft">Refund ladder · when a customer cancels</legend>
        {d.steps.map((/** @type {{ amount: string, unit: string, refund: string, appliesTo: string, fee: string }} */ s, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
            <span className="w-10">From</span>
            <span className="w-[84px] shrink-0">
              <Input type="number" inputMode="numeric" min={1} value={s.amount} onChange={(e) => setStep(i, { amount: e.target.value })} aria-label={`Step ${i + 1} notice`} />
            </span>
            {canStore('cancellationHours') || s.unit === 'hours' ? (
              <>
                <span className="w-[160px] shrink-0">
                  <Select value={s.unit} onChange={(e) => setStep(i, { unit: e.target.value })} aria-label={`Step ${i + 1} unit`}>
                    <option value="days">days before</option>
                    <option value="hours">hours before</option>
                  </Select>
                </span>
                <span>departure, refund</span>
              </>
            ) : (
              <span>days before departure, refund</span>
            )}
            <span className="w-[84px] shrink-0">
              <Input type="number" inputMode="numeric" min={0} max={100} value={s.refund} onChange={(e) => setStep(i, { refund: e.target.value })} aria-label={`Step ${i + 1} refund percent`} />
            </span>
            <span>%</span>
            <StepTerms label={`Step ${i + 1}`} appliesTo={s.appliesTo} fee={s.fee} onChange={(patch) => setStep(i, patch)} />
            <Button size="small" className="ml-auto" onClick={() => set({ steps: d.steps.filter((/** @type {unknown} */ _, j) => j !== i) })} aria-label={`Remove step ${i + 1}`}>
              Remove
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
          <span>Closer than that, up to departure, refund</span>
          <span className="w-[84px] shrink-0">
            <Input type="number" inputMode="numeric" min={0} max={100} value={d.lastRefund} onChange={(e) => set({ lastRefund: e.target.value })} aria-label="Refund up to departure, percent" />
          </span>
          <span>%</span>
          <StepTerms
            label="The last step"
            appliesTo={d.lastAppliesTo}
            fee={d.lastFee}
            onChange={(patch) => set({ ...(patch.appliesTo !== undefined && { lastAppliesTo: patch.appliesTo }), ...(patch.fee !== undefined && { lastFee: patch.fee }) })}
          />
        </div>
        <div>
          <Button size="small" onClick={() => set({ steps: [...d.steps, { amount: '2', unit: 'days', refund: '0', appliesTo: 'total', fee: '0' }] })}>
            <Icon name="plus" size={14} />
            Add a step
          </Button>
        </div>
        <p className="text-xs text-muted">
          {weatherHere
            ? 'When we cancel for any other reason, the guest gets everything back, whatever the ladder says.'
            : 'When we cancel — for weather or any other reason — the guest gets everything back, whatever the ladder says.'}
        </p>
      </fieldset>
      {weatherHere && (
        <ChoiceCards
          legend="When we cancel for weather, the guest gets"
          name="weather-treatment"
          columns={3}
          value={d.weatherTreatment}
          onChange={(weatherTreatment) => set({ weatherTreatment })}
          options={Object.entries(WEATHER_TREATMENTS).map(([value, t]) => ({ value, label: t.label, description: t.description }))}
        />
      )}
      {canStore('rebookTerms') && (
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Moving dates is free until · days before" required>
            <Input type="number" inputMode="numeric" min={0} value={d.freeRebookDays} onChange={(e) => set({ freeRebookDays: e.target.value })} />
          </Field>
          <Field label="Rebooking fee after that" hint="0 for none. Staff can waive it with a reason.">
            <MoneyInput value={d.rebookFee} onChange={(e) => set({ rebookFee: e.target.value })} />
          </Field>
        </div>
      )}
      <Field label="Wording for customers" hint="Optional — shown beside the ladder on the booking page and in the confirmation.">
        <Textarea rows={2} value={d.displayText} onChange={(e) => set({ displayText: e.target.value })} placeholder="e.g. Free cancellation up to 48 hours before departure." />
      </Field>
    </>
  )
}

/**
 * Deposit terms (PRD Screen 17 "none / percent / fixed / full;
 * refundability"), with optional instalments between deposit and balance.
 *
 * A deposit's type is set when it's made — the booking service can't turn
 * one kind into another — so an existing policy shows its type rather than
 * offering the choice. Connected, there are no instalments.
 *
 * @param {{ draft: any, set: (patch: object) => void, typeLocked?: boolean }} props
 */
export function DepositFields({ draft: d, set, typeLocked = false }) {
  const setStage = (/** @type {number} */ i, /** @type {object} */ patch) => set({ stages: d.stages.map((/** @type {object} */ s, j) => (j === i ? { ...s, ...patch } : s)) })
  const type = DEPOSIT_TYPES[/** @type {keyof typeof DEPOSIT_TYPES} */ (d.type)]
  return (
    <>
      {typeLocked ? (
        <p className="rounded-xl bg-accent-wash/45 px-4 py-3 text-[13px] text-ink-soft">
          <span className="font-medium">At booking: {type?.label.toLowerCase()}.</span> {type?.description} A deposit’s type can’t change once it’s made — create a
          new policy for another.
        </p>
      ) : (
        <ChoiceCards
          legend="At booking"
          name="deposit-type"
          columns={2}
          value={d.type}
          onChange={(type) => set({ type })}
          options={Object.entries(DEPOSIT_TYPES).map(([value, t]) => ({ value, label: t.label, description: t.description }))}
        />
      )}
      {d.type !== 'full' && (
        <>
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            {d.type === 'percent' && (
              <Field label="Deposit · percent of the total" required>
                <Input type="number" inputMode="decimal" min={0} max={100} step="any" value={d.percent} onChange={(e) => set({ percent: e.target.value })} />
              </Field>
            )}
            {d.type === 'fixed' && (
              <Field label="Deposit amount" required>
                <MoneyInput value={d.amount} onChange={(e) => set({ amount: e.target.value })} />
              </Field>
            )}
            <Field label="Balance due · days before departure" hint="Blank: due with the booking.">
              <Input type="number" inputMode="numeric" min={0} max={365} value={d.balanceDaysBefore} onChange={(e) => set({ balanceDaysBefore: e.target.value })} />
            </Field>
          </div>
          {canStore('depositStages') && (
            <fieldset className="m-0 grid gap-2.5 border-0 p-0">
              <legend className="mb-2 text-[13px] font-medium text-ink-soft">Instalments between deposit and balance</legend>
              {d.stages.map((/** @type {{ percent: string, daysBefore: string }} */ s, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
                  <span className="w-[84px] shrink-0">
                    <Input type="number" inputMode="numeric" min={1} max={99} value={s.percent} onChange={(e) => setStage(i, { percent: e.target.value })} aria-label={`Instalment ${i + 1} percent`} />
                  </span>
                  <span>% due</span>
                  <span className="w-[84px] shrink-0">
                    <Input type="number" inputMode="numeric" min={1} value={s.daysBefore} onChange={(e) => setStage(i, { daysBefore: e.target.value })} aria-label={`Instalment ${i + 1} days before`} />
                  </span>
                  <span>days before departure</span>
                  <Button size="small" className="ml-auto" onClick={() => set({ stages: d.stages.filter((/** @type {unknown} */ _, j) => j !== i) })} aria-label={`Remove instalment ${i + 1}`}>
                    Remove
                  </Button>
                </div>
              ))}
              <div>
                <Button size="small" onClick={() => set({ stages: [...d.stages, { percent: '25', daysBefore: String((Number(d.balanceDaysBefore) || 14) + 30) }] })}>
                  <Icon name="plus" size={14} />
                  Add an instalment
                </Button>
              </div>
              <p className="text-xs text-muted">A booking made after an instalment’s date pays it with the deposit.</p>
            </fieldset>
          )}
          {d.type !== 'none' && (
            <Checkbox
              label="The deposit is refundable"
              description="Refunded under the cancellation ladder like the rest. Untick to keep it whatever the ladder says."
              checked={d.refundable}
              onChange={(e) => set({ refundable: e.target.checked })}
            />
          )}
        </>
      )}
    </>
  )
}

/**
 * Weather terms (PRD Screen 17 "decision window, refund treatment,
 * captain-delegated flag").
 *
 * @param {{ draft: any, set: (patch: object) => void }} props
 */
export function WeatherFields({ draft: d, set }) {
  const toggle = (/** @type {string} */ o, /** @type {boolean} */ on) => set({ offers: on ? [...d.offers, o] : d.offers.filter((/** @type {string} */ x) => x !== o) })
  return (
    <>
      <Field label="The call is made up to · hours before departure" required hint="The go / no-go decision.">
        <Input type="number" inputMode="numeric" min={0} max={168} value={d.decisionHours} onChange={(e) => set({ decisionHours: e.target.value })} />
      </Field>
      <fieldset className="m-0 grid gap-2.5 border-0 p-0">
        <legend className="mb-2 text-[13px] font-medium text-ink-soft">When we cancel for weather, the guest is offered</legend>
        <div className="grid grid-cols-3 gap-2.5 max-[800px]:grid-cols-1">
          {Object.entries(WEATHER_OFFERS).map(([value, o]) => (
            <Checkbox key={value} label={o.label} description={o.description} checked={d.offers.includes(value)} onChange={(e) => toggle(value, e.target.checked)} />
          ))}
        </div>
      </fieldset>
      <Checkbox
        label="The captain can make the call"
        description="Otherwise only office staff can cancel for weather."
        checked={d.captainDecides}
        onChange={(e) => set({ captainDecides: e.target.checked })}
      />
    </>
  )
}
