import { Input, Select } from '../../../ui/Field'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { CREW_ROLES } from '../../../domain/yachts'

/**
 * Crew lines a tour type or an offering adds on top of the yacht: who, how
 * many, and when — every trip, above a party size, or on longer trips
 * (SDD §4.6 "optional thresholds").
 *
 * @param {{
 *   rows: import('./crewRows').CrewRow[],
 *   onChange: (rows: import('./crewRows').CrewRow[]) => void,
 *   canEdit: boolean,
 *   addLabel?: string,
 *   emptyText: string,
 * }} props
 */
export function CrewRulesEditor({ rows, onChange, canEdit, addLabel = 'Add a role', emptyText }) {
  const update = (/** @type {number} */ i, /** @type {Partial<import('./crewRows').CrewRow>} */ patch) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  return (
    <div className="grid gap-2.5">
      {rows.length === 0 && <p className="rounded-xl bg-white/60 px-4 py-3 text-[13px] text-muted">{emptyText}</p>}
      <ul className="grid gap-2.5">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-field-line bg-white/70 px-3.5 py-3">
            <div className="w-[150px]">
              <Select aria-label="Role" value={r.role} onChange={(e) => update(i, { role: e.target.value })} className="py-2">
                {CREW_ROLES.map((role) => (
                  <option key={role}>{role}</option>
                ))}
              </Select>
            </div>
            <label className="flex w-[100px] items-center gap-2 text-[13px] text-muted">
              ×
              <Input
                type="number"
                min={1}
                max={4}
                inputMode="numeric"
                aria-label={`${r.role} count`}
                value={r.count}
                onChange={(e) => update(i, { count: e.target.value })}
                className="py-2 text-center"
              />
            </label>
            <div className="w-[200px]">
              <Select
                aria-label={`When a ${r.role.toLowerCase()} is needed`}
                value={r.when}
                onChange={(e) => {
                  const when = /** @type {'always'|'guests'|'minutes'} */ (e.target.value)
                  update(i, { when, threshold: when === 'guests' ? '12' : when === 'minutes' ? '5' : '' })
                }}
                className="py-2"
              >
                <option value="always">On every trip</option>
                <option value="guests">Above a party size</option>
                <option value="minutes">On longer trips</option>
              </Select>
            </div>
            {r.when !== 'always' && (
              <label className="flex w-[200px] items-center gap-2 text-[13px] text-muted">
                {r.when === 'guests' ? 'above' : 'over'}
                <Input
                  type="number"
                  min={1}
                  step={r.when === 'minutes' ? 0.5 : 1}
                  inputMode="decimal"
                  aria-label={r.when === 'guests' ? `${r.role} needed above this many guests` : `${r.role} needed on trips over this many hours`}
                  value={r.threshold}
                  onChange={(e) => update(i, { threshold: e.target.value })}
                  className="py-2 text-center"
                />
                {r.when === 'guests' ? 'guests' : 'hours'}
              </label>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
                aria-label={`Remove ${r.role}`}
                className="ml-auto grid size-8 place-items-center rounded-full text-muted transition hover:bg-accent-wash hover:text-ink"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <Button size="small" className="justify-self-start" onClick={() => onChange([...rows, { role: 'Host', count: '1', when: 'always', threshold: '' }])}>
          <Icon name="plus" size={14} />
          {addLabel}
        </Button>
      )}
    </div>
  )
}
