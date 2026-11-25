import { Checkbox, Field, Input, MoneyInput } from '../../../../ui/Field'
import { priceLabel } from '../../../../domain/experiences'
import { toAmountInput } from '../../../../domain/money'

/**
 * A departure's capacity: the offering's unless staff set one, and never above
 * the yacht's insured limit — which is stated, not editable (PRD §4
 * Principles 3–4).
 *
 * @param {{
 *   offering: import('../../../../domain/offerings').Offering,
 *   value: string,
 *   onChange: (value: string) => void,
 *   disabled?: boolean,
 * }} props
 */
export function CapacityField({ offering, value, onChange, disabled = false }) {
  const inherited = offering.capacity.value
  const ceiling = offering.capacity.ceiling
  const own = value.trim() !== ''
  return (
    <div className="grid content-start gap-2">
      <Field
        label="Capacity · guests"
        hint={
          own
            ? `The offering sells ${inherited}. ${offering.yacht.name} is insured for ${ceiling} — that can’t be exceeded.`
            : `From the offering: ${inherited}. ${offering.yacht.name} is insured for ${ceiling}.`
        }
      >
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={ceiling}
          value={own ? value : String(inherited)}
          disabled={disabled || !own}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      <Checkbox
        label="Use the offering’s capacity"
        checked={!own}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked ? '' : String(inherited))}
        className="py-2.5"
      />
    </div>
  )
}

/**
 * A departure's own price, replacing the rate card for this one sailing (SDD
 * §5.5 step 1). Shows the rate it overrides and which rule that comes from;
 * only an owner can set it.
 *
 * @param {{
 *   rate: ReturnType<typeof import('../../../../domain/rates').departureRate> | null,
 *   value: string,
 *   onChange: (value: string) => void,
 *   canEdit: boolean,
 * }} props
 */
export function PriceField({ rate: departure, value, onChange, canEdit }) {
  const rate = departure?.source === 'slot' ? departure.overrides : (departure?.amount ?? null)
  const unit = departure?.overridesUnit ?? { basis: 'per_charter', minimumGuests: null }
  const own = value.trim() !== ''
  const rateText = rate ? priceLabel(rate, unit) : 'no rate set'
  const from = departure?.from ?? 'the offering'
  return (
    <div className="grid content-start gap-2">
      <Field
        label="Price"
        hint={
          own
            ? `Replaces ${rateText} (${from}) for this departure only. Rate-card rules and variant adjustments don’t apply on top.`
            : `${rateText}, from ${from}.`
        }
      >
        <MoneyInput value={own ? value : rate ? toAmountInput(rate) : ''} disabled={!canEdit || !own} onChange={(e) => onChange(e.target.value)} />
      </Field>
      {canEdit ? (
        <Checkbox
          label="Use the rate card"
          checked={!own}
          onChange={(e) => onChange(e.target.checked ? '' : rate ? toAmountInput(rate) : '')}
          className="py-2.5"
        />
      ) : (
        <p className="text-xs text-muted">Only an owner admin changes what a departure costs.</p>
      )}
    </div>
  )
}
