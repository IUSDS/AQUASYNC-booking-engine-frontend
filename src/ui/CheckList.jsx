import { cx } from '../lib/cx'

/**
 * Pick any number from a short list — the other regions a fleet operates in,
 * the yachts a resource is limited to. A fieldset of checkboxes rather than a
 * multi-select, so every choice is visible and needs no modifier key.
 *
 * @param {{
 *   legend: string,
 *   hint?: import('react').ReactNode,
 *   options: { id: string, label: string, sub?: string }[],
 *   value: string[],
 *   onChange: (next: string[]) => void,
 *   empty?: string,
 *   className?: string,
 * }} props
 */
export function CheckList({ legend, hint, options, value, onChange, empty = 'Nothing to choose from yet.', className }) {
  const toggle = (/** @type {string} */ id, /** @type {boolean} */ on) => onChange(on ? [...new Set([...value, id])] : value.filter((x) => x !== id))
  return (
    <fieldset className={cx('grid gap-2', className)}>
      <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">{legend}</legend>
      {options.length ? (
        <div className="grid grid-cols-2 gap-2 max-[600px]:grid-cols-1">
          {options.map((o) => (
            <label
              key={o.id}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-field-line bg-white/70 px-3 py-2.5 text-sm transition-colors hover:bg-white has-checked:border-accent/40 has-checked:bg-accent-wash/50"
            >
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-accent" checked={value.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />
              <span className="min-w-0">
                <span className="block text-ink-soft">{o.label}</span>
                {o.sub && <span className="block text-xs text-muted">{o.sub}</span>}
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">{empty}</p>
      )}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </fieldset>
  )
}
