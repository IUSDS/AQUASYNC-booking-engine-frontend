import { Checkbox, Input, Select } from '../../../../../ui/Field'
import { Button } from '../../../../../ui/Button'
import { Icon } from '../../../../../ui/Icon'
import { CREW_ROLES, crewFor } from '../../../../../domain/yachts'
import { qualifiedCrew } from '../../../../../domain/fleet'
import { canStore } from '../../../../../api/source'

/** @typedef {import('./forms').CrewDraft} CrewDraft */

/**
 * Crew requirements (Screen 4): the baseline roles and the party size each
 * one kicks in at ("mate required above 12 guests"). The consequence is
 * worked out underneath — what a trip of each size needs — alongside who is
 * actually qualified to fill it, so a rule nobody can staff shows up here and
 * not on the day.
 *
 * @param {import('./types').TabProps<CrewDraft>} props
 */
export function CrewRequirementsTab({ state, yacht, draft, setDraft, canEdit }) {
  const rows = draft.crewRequirements
  const setRows = (/** @type {typeof rows} */ next) => setDraft({ ...draft, crewRequirements: next })
  const update = (/** @type {number} */ i, /** @type {Partial<typeof rows[number]>} */ patch) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const ceiling = yacht.capacity
  const breakpoints = [...new Set(rows.map((r) => r.aboveGuests).filter((n) => n && n < ceiling))].sort((a, b) => (a ?? 0) - (b ?? 0))
  const bands = ceiling
    ? [0, ...breakpoints].map((start, i, all) => {
        const from = (start ?? 0) + 1
        const to = all[i + 1] ?? ceiling
        return { from, to, crew: crewFor({ crewRequirements: rows }, from) }
      })
    : []

  const people = qualifiedCrew(state, yacht.id)
  const byRole = CREW_ROLES.map((role) => ({ role, people: people.filter((p) => p.person.roles.includes(role)) })).filter(
    (g) => g.people.length || rows.some((r) => r.role === g.role),
  )

  return (
    <>
      <section>
        <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Roles on every trip</h3>
        <ul className="mt-3 grid gap-2.5">
          {rows.map((r, i) => {
            const base = r.role === 'Captain' && !r.aboveGuests && rows.findIndex((x) => x.role === 'Captain' && !x.aboveGuests) === i
            return (
              <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-field-line bg-white/70 px-3.5 py-3">
                <div className="w-[150px]">
                  <Select aria-label="Role" value={r.role} onChange={(e) => update(i, { role: e.target.value })} disabled={base} className="py-2">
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
                    onChange={(e) => update(i, { count: Math.floor(Number(e.target.value) || 0) })}
                    className="py-2 text-center"
                  />
                </label>
                <div className="w-[190px]">
                  <Select
                    aria-label={`When a ${r.role.toLowerCase()} is needed`}
                    value={r.aboveGuests ? 'above' : 'always'}
                    onChange={(e) => update(i, { aboveGuests: e.target.value === 'always' ? null : Math.min(12, Math.max(1, ceiling - 1)) })}
                    disabled={base}
                    className="py-2"
                  >
                    <option value="always">On every trip</option>
                    <option value="above">Above a party size</option>
                  </Select>
                </div>
                {r.aboveGuests !== null && (
                  <label className="flex w-[190px] items-center gap-2 text-[13px] text-muted">
                    above
                    <Input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      aria-label={`${r.role} needed above this many guests`}
                      value={r.aboveGuests}
                      onChange={(e) => update(i, { aboveGuests: Math.floor(Number(e.target.value) || 0) })}
                      className="py-2 text-center"
                    />
                    guests
                  </label>
                )}
                {base ? (
                  <span className="ml-auto text-xs text-muted">Every trip needs a captain</span>
                ) : (
                  canEdit && (
                    <button
                      type="button"
                      onClick={() => setRows(rows.filter((_, j) => j !== i))}
                      aria-label={`Remove ${r.role}`}
                      className="ml-auto grid size-8 place-items-center rounded-full text-muted transition hover:bg-accent-wash hover:text-ink"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )
                )}
              </li>
            )
          })}
        </ul>
        {canEdit && (
          <Button size="small" className="mt-3" onClick={() => setRows([...rows, { role: 'Mate', count: 1, aboveGuests: Math.min(12, Math.max(1, ceiling - 1)) }])}>
            <Icon name="plus" size={14} />
            Add a role
          </Button>
        )}
      </section>

      <section className="grid gap-2.5">
        <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Eligibility</h3>
        {canStore('unqualifiedCrew') ? (
          <Checkbox
            label={`Crew must be qualified on ${yacht.name}`}
            description="Only people signed off on this hull can be offered its trips. Turn off only for identical sister ships."
            checked={draft.requireQualification}
            onChange={(e) => setDraft({ ...draft, requireQualification: e.target.checked })}
          />
        ) : (
          <Checkbox
            label={`Crew must be qualified on ${yacht.name}`}
            description="Always — the booking service only offers a yacht’s trips to the people checked out on it."
            checked
            disabled
            readOnly
          />
        )}
        <Checkbox
          label="Certificates valid through the trip date"
          description="Always enforced — an expired or lapsing certificate blocks the assignment. This can’t be turned off."
          checked
          disabled
          readOnly
        />
      </section>

      <div className="grid grid-cols-2 gap-4 max-[900px]:grid-cols-1">
        <section className="rounded-2xl bg-accent-wash/45 px-5 py-4">
          <h3 className="text-[13px] font-semibold text-ink-soft">What a trip needs</h3>
          {bands.length ? (
            <ul className="mt-2.5 grid gap-1.5 text-sm">
              {bands.map((b) => (
                <li key={b.from} className="flex justify-between gap-4">
                  <span className="text-muted tabular-nums">
                    {b.from === b.to ? `${b.from} guest${b.from === 1 ? '' : 's'}` : `${b.from}–${b.to} guests`}
                  </span>
                  <span className="font-medium text-ink">{b.crew}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-muted">Set the insured guest limit to see this.</p>
          )}
        </section>

        <section className="rounded-2xl border border-field-line bg-white/60 px-5 py-4">
          <h3 className="text-[13px] font-semibold text-ink-soft">Qualified on {yacht.name}</h3>
          <ul className="mt-2.5 grid gap-2 text-sm">
            {byRole.map((g) => (
              <li key={g.role}>
                <span className="text-muted">{g.role}s · </span>
                {g.people.length ? (
                  g.people.map((p, i) => (
                    <span key={p.person.id} className={p.usable ? 'text-ink' : 'text-status-critical-fg'}>
                      {i > 0 && ', '}
                      {p.person.name}
                      {p.note && <span className="text-xs text-muted"> ({p.note})</span>}
                    </span>
                  ))
                ) : (
                  <span className="font-medium text-status-critical-fg">nobody qualified yet</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
