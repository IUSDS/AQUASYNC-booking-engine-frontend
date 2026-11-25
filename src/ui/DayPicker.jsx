import { WEEKDAYS } from '../domain/slots'
import { cx } from '../lib/cx'

/**
 * Days of the week as toggle buttons, Monday first — how an operator reads a
 * week. Used by schedule templates, rate-card entries and discounts.
 *
 * @param {{
 *   legend: string,
 *   value: number[],
 *   onChange: (days: number[]) => void,
 *   required?: boolean,
 *   hint?: string,
 * }} props
 */
export function DayPicker({ legend, value, onChange, required = false, hint }) {
  return (
    <fieldset className="m-0 grid gap-2 border-0 p-0">
      <legend className="mb-2 text-[13px] font-medium text-ink-soft">
        {legend}
        {required && <span className="ml-1 text-status-critical-fg" aria-hidden="true">*</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {WEEKDAYS.map((d) => {
          const on = value.includes(d.value)
          return (
            <button
              key={d.value}
              type="button"
              aria-pressed={on}
              aria-label={d.long}
              onClick={() => onChange(on ? value.filter((x) => x !== d.value) : [...value, d.value])}
              className={cx(
                'min-w-[58px] rounded-xl border px-3 py-2.5 text-[13px] font-medium transition-colors max-[600px]:min-w-[44px] max-[600px]:px-2',
                on ? 'border-accent bg-accent text-white' : 'border-field-line bg-white/80 text-ink-soft hover:border-hairline hover:bg-white',
              )}
            >
              {d.short}
            </button>
          )
        })}
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </fieldset>
  )
}
