import { Input, Select } from '../../../ui/Field'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'

/**
 * What a trip takes from the shared inventory (PRD Screen 7 "resource
 * requirements", SDD §4.8): which resource, how many, per booking or per
 * guest, and whether the trip can't sail without it. A mandatory one is
 * checked when a booking is made — the trip isn't sold if none is free.
 *
 * @param {{
 *   rows: import('./resourceRows').ResourceRow[],
 *   onChange: (rows: import('./resourceRows').ResourceRow[]) => void,
 *   resources: { id: string, name: string, quantity: number, status: string }[],
 *   canEdit: boolean,
 *   emptyText: string,
 *   perGuest?: boolean,
 * }} props `perGuest` offers counting a resource per guest, where something keeps it.
 */
export function ResourceRequirementsEditor({ rows, onChange, resources, canEdit, emptyText, perGuest = true }) {
  const active = resources.filter((r) => r.status === 'active')
  const update = (/** @type {number} */ i, /** @type {Partial<import('./resourceRows').ResourceRow>} */ patch) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const unused = active.filter((r) => !rows.some((row) => row.resourceId === r.id))

  return (
    <div className="grid gap-2.5">
      {rows.length === 0 && <p className="rounded-xl bg-white/60 px-4 py-3 text-[13px] text-muted">{emptyText}</p>}
      <ul className="grid gap-2.5">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-field-line bg-white/70 px-3.5 py-3">
            <div className="w-[220px] max-[600px]:w-full">
              <Select aria-label="Resource" value={r.resourceId} onChange={(e) => update(i, { resourceId: e.target.value })} className="py-2">
                {resources.map((res) => (
                  <option key={res.id} value={res.id} disabled={res.status !== 'active'}>
                    {res.name} · {res.quantity} owned
                  </option>
                ))}
              </Select>
            </div>
            <label className="flex w-[100px] items-center gap-2 text-[13px] text-muted">
              ×
              <Input type="number" min={1} aria-label="Quantity" value={r.quantity} onChange={(e) => update(i, { quantity: e.target.value })} className="py-2" />
            </label>
            {perGuest ? (
              <div className="w-[150px]">
                <Select aria-label="Per" value={r.per} onChange={(e) => update(i, { per: /** @type {'booking'|'guest'} */ (e.target.value) })} className="py-2">
                  <option value="booking">per booking</option>
                  <option value="guest">per guest</option>
                </Select>
              </div>
            ) : (
              <span className="text-[13px] text-muted">per booking</span>
            )}
            <label className="flex items-center gap-2 text-[13px] text-ink-soft">
              <input type="checkbox" checked={r.mandatory} onChange={(e) => update(i, { mandatory: e.target.checked })} className="size-4 accent-accent" />
              Can’t sail without it
            </label>
            {canEdit && (
              <Button size="small" className="ml-auto" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove this resource">
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && unused.length > 0 && (
        <div>
          <Button size="small" onClick={() => onChange([...rows, { resourceId: unused[0].id, quantity: '1', per: 'booking', mandatory: true }])}>
            <Icon name="plus" size={14} />
            Add a resource
          </Button>
        </div>
      )}
    </div>
  )
}
