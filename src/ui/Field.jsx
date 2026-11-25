import { Children, cloneElement, isValidElement, useId } from 'react'
import { cx } from '../lib/cx'

/**
 * Form controls (PRD §16).
 *
 * `Field` owns the label, the helper line and the error, and wires them to the
 * control it wraps — `id`, `aria-describedby`, `aria-invalid`, `required` — so
 * no form has to remember to. Required fields say so in words as well as with
 * the asterisk.
 *
 * Inputs use 16px text below 600px: anything smaller makes iOS zoom the page
 * when the field takes focus.
 */

const CONTROL =
  'w-full rounded-xl border border-field-line bg-white/90 px-3.5 py-[11px] text-base text-ink transition-colors placeholder:text-faint hover:border-hairline focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15 disabled:cursor-not-allowed disabled:bg-[#f3f6fa] disabled:text-muted sm:text-sm aria-invalid:border-status-critical-fg'

/**
 * @param {{
 *   label: import('react').ReactNode,
 *   hint?: import('react').ReactNode,
 *   error?: string | null,
 *   required?: boolean,
 *   className?: string,
 *   children: import('react').ReactElement,
 * }} props
 */
export function Field({ label, hint, error, required, className, children }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const control = Children.only(children)

  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-ink-soft">
        {label}
        {required && (
          <span className="ml-1 text-status-critical-fg" aria-hidden="true">
            *
          </span>
        )}
        {required && <span className="sr-only"> (required)</span>}
      </label>
      {isValidElement(control) &&
        cloneElement(control, {
          id,
          required,
          'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
          'aria-invalid': error ? true : undefined,
        })}
      {hint && (
        <p id={hintId} className="text-xs leading-relaxed text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-status-critical-fg">
          {error}
        </p>
      )}
    </div>
  )
}

/** @param {import('react').InputHTMLAttributes<HTMLInputElement>} props */
export function Input({ className, ...props }) {
  return <input {...props} className={cx(CONTROL, className)} />
}

/**
 * A money input: the currency sits inside the field, so the amount is never
 * ambiguous (PRD §16 "money inputs always show currency").
 *
 * @param {import('react').InputHTMLAttributes<HTMLInputElement> & { currency?: string }} props
 */
export function MoneyInput({ currency = 'USD', className, ...props }) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted"
      >
        $
      </span>
      <input
        inputMode="decimal"
        autoComplete="off"
        {...props}
        className={cx(CONTROL, 'pr-14 pl-7 tabular-nums', className)}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-muted"
      >
        {currency}
      </span>
    </div>
  )
}

/**
 * The field shell matches the inputs; the chevron, the open list and its rows
 * come from the "Dropdowns" section of styles/index.css, which styles every
 * <select> in the app.
 *
 * @param {import('react').SelectHTMLAttributes<HTMLSelectElement>} props
 */
export function Select({ className, children, ...props }) {
  return (
    <select {...props} className={cx(CONTROL, className)}>
      {children}
    </select>
  )
}

/** @param {import('react').TextareaHTMLAttributes<HTMLTextAreaElement>} props */
export function Textarea({ className, rows = 3, ...props }) {
  return <textarea rows={rows} {...props} className={cx(CONTROL, 'resize-y leading-relaxed', className)} />
}

/**
 * A checkbox with its label beside it — the whole row is the hit target.
 *
 * @param {import('react').InputHTMLAttributes<HTMLInputElement> & {
 *   label: import('react').ReactNode,
 *   description?: import('react').ReactNode,
 * }} props
 */
export function Checkbox({ label, description, className, ...props }) {
  return (
    <label
      className={cx(
        'flex cursor-pointer items-start gap-3 rounded-xl border border-field-line bg-white/70 px-3.5 py-3 text-sm transition-colors hover:bg-white has-checked:border-accent/40 has-checked:bg-accent-wash/50 has-disabled:cursor-not-allowed has-disabled:opacity-60',
        className,
      )}
    >
      <input type="checkbox" {...props} className="mt-0.5 size-[18px] shrink-0 accent-accent" />
      <span>
        <span className="block font-medium text-ink-soft">{label}</span>
        {description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>}
      </span>
    </label>
  )
}

/**
 * A group of mutually exclusive choices drawn as cards. Used where the choice
 * changes what happens next — the cancellation branch, the settlement method —
 * so each option can explain its consequence.
 *
 * @param {{
 *   legend: string,
 *   name: string,
 *   value: string,
 *   onChange: (value: string) => void,
 *   options: { value: string, label: string, description?: string, tone?: 'default'|'distinct' }[],
 *   columns?: 1 | 2 | 3,
 * }} props
 */
export function ChoiceCards({ legend, name, value, onChange, options, columns = 3 }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-medium text-ink-soft">{legend}</legend>
      <div
        className={cx(
          'grid gap-2.5 max-[600px]:grid-cols-1',
          columns === 3 ? 'grid-cols-3' : columns === 2 ? 'grid-cols-2' : 'grid-cols-1',
        )}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              'flex cursor-pointer flex-col gap-1 rounded-2xl border px-4 py-3.5 transition-colors',
              value === option.value
                ? option.tone === 'distinct'
                  ? 'border-[#5b8fd6] bg-[#e4efff] ring-2 ring-[#5b8fd6]/25'
                  : 'border-accent bg-accent-wash/60 ring-2 ring-accent/15'
                : 'border-field-line bg-white/70 hover:bg-white',
            )}
          >
            <span className="flex items-center gap-2.5">
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                className="size-4 accent-accent"
              />
              <span className="text-sm font-medium text-ink">{option.label}</span>
            </span>
            {option.description && (
              <span className="pl-[26px] text-xs leading-relaxed text-muted">{option.description}</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
