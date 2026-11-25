import { ChoiceCards } from '../../../../ui/Field'
import { lookup } from '../../../../domain/bookings'
import { cx } from '../../../../lib/cx'

/**
 * Where a fee or discount applies (PRD Screen 16 "scope"): every trip, some
 * tour types, or some offerings — picked from the catalog, never typed.
 *
 * Connected, the booking service ties a rule to one item, and its scope is
 * fixed once it's made: `single` lets one be picked, `locked` shows the
 * scope rather than offering to change it, and `kinds` leaves out a kind the
 * rule can't have.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   value: import('../../../../domain/charges').RuleScope,
 *   onChange: (scope: import('../../../../domain/charges').RuleScope) => void,
 *   legend?: string,
 *   single?: boolean,
 *   locked?: string | null,
 *   kinds?: ('company' | 'experience' | 'offering')[],
 * }} props `locked` is the sentence that says why it can't change.
 */
export function ScopePicker({ state, value, onChange, legend = 'Applies to', single = false, locked = null, kinds = ['company', 'experience', 'offering'] }) {
  const l = lookup(state)
  const experiences = state.experiences.filter((x) => x.status !== 'retired')
  const offerings = l.offeringList.filter((o) => o.status !== 'retired')
  const ids = value.kind === 'company' ? [] : value.ids
  const toggle = (/** @type {string} */ id, /** @type {boolean} */ on) => {
    if (value.kind === 'company') return
    onChange({ kind: value.kind, ids: on ? (single ? [id] : [...ids, id]) : ids.filter((x) => x !== id) })
  }
  const options = value.kind === 'experience' ? experiences.map((x) => ({ id: x.id, name: x.name })) : offerings.map((o) => ({ id: o.id, name: o.name }))

  if (locked) {
    const names =
      value.kind === 'company'
        ? 'Every trip'
        : value.ids.map((id) => (value.kind === 'experience' ? l.experiences.get(id)?.name : l.resolvedOfferings.get(id)?.name) ?? 'A removed item').join(', ')
    return (
      <div className="grid gap-1">
        <p className="text-[13px] font-medium text-ink-soft">{legend}</p>
        <p className="rounded-xl bg-accent-wash/45 px-4 py-3 text-[13px] text-ink-soft">
          <span className="font-medium">{names}.</span> {locked}
        </p>
      </div>
    )
  }

  const choices = [
    { value: 'company', label: 'Every trip', description: 'The whole company.' },
    { value: 'experience', label: single ? 'One tour type' : 'Some tour types', description: 'On every yacht that runs it.' },
    { value: 'offering', label: single ? 'One offering' : 'Some offerings', description: 'One tour type on one yacht.' },
  ].filter((c) => kinds.includes(/** @type {'company' | 'experience' | 'offering'} */ (c.value)))

  return (
    <div className="grid gap-3">
      <ChoiceCards
        legend={legend}
        name="scope"
        value={value.kind}
        columns={choices.length === 2 ? 2 : 3}
        onChange={(kind) => onChange(kind === 'company' ? { kind: 'company' } : { kind: /** @type {'experience'|'offering'} */ (kind), ids: [] })}
        options={choices}
      />
      {value.kind !== 'company' && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={value.kind === 'experience' ? 'Tour types' : 'Offerings'}>
          {options.map((o) => {
            const on = ids.includes(o.id)
            return (
              <label
                key={o.id}
                className={cx(
                  'flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] transition-colors',
                  on ? 'border-accent/40 bg-accent-wash/60 text-ink' : 'border-field-line bg-white text-muted hover:bg-white',
                )}
              >
                <input type={single ? 'radio' : 'checkbox'} name={single ? 'scope-item' : undefined} checked={on} onChange={(e) => toggle(o.id, e.target.checked)} className="size-3.5 accent-accent" />
                {o.name}
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}
