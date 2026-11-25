import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, ChoiceCards, Field, Input, MoneyInput, Select } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { DayPicker } from '../../../../ui/DayPicker'
import { BASIS, priceLabel as basePriceLabel } from '../../../../domain/experiences'
import { formatMoney, money, parseAmount, toAmountInput } from '../../../../domain/money'
import { SEASON_LAYERS, apiPricing, describeEntry, entryProblem, rangeLabel } from '../../../../domain/rates'
import { canStore } from '../../../../api/source'
import { SpecificityLadder } from './SpecificityLadder'

/**
 * The guided rule builder (PRD Screen 15 design note: "prefer a guided rule
 * builder over a raw grid"). One rule, asked as two questions — which
 * departures, and what happens to their price — with the rule read back as a
 * sentence and placed on the specificity ladder as it's built.
 *
 * Changes stay in the card's draft until the draft is saved.
 *
 * Connected, a rule sets a price — the booking service has no percentages —
 * and a per-person price's floor is an amount rather than a number of
 * guests. A condition of a rule it already holds can be changed but not
 * removed, so it's shown ticked and fixed.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   experience: import('../../../../domain/experiences').Experience | null,
 *   offerings: import('../../../../domain/offerings').Offering[],
 *   entries: import('../../../../domain/rates').RateEntry[],
 *   entry: import('../../../../domain/rates').RateEntry | null,
 *   saved?: import('../../../../domain/rates').RateEntry | null,
 *   onClose: () => void,
 *   onSave: (entry: import('../../../../domain/rates').RateEntry) => void,
 * }} props `saved` is this rule as the booking service holds it, when it does.
 */
export function EntryDialog({ state, experience, offerings, entries, entry, saved = null, onClose, onSave }) {
  const basis = experience?.basis ?? 'per_charter'
  const adjustments = canStore('rateAdjustments')
  const [f, setF] = useState(() => formOf(entry, state, basis, adjustments))
  // What a saved rule can't lose, connected.
  const keep = canStore('clearRuleConditions') || !saved ? null : saved
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [id] = useState(() => entry?.id ?? `entry-${Date.now().toString(36)}`)
  const set = (/** @type {Partial<typeof f>} */ patch) => {
    setF((x) => ({ ...x, ...patch }))
    setError(null)
  }
  const built = entryOf(f, id)
  const words = describeEntry(state, built, experience)
  const problem = entryProblem(state, entries, built, experience)
  const variants = experience?.variants ?? []

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const label = f.label.trim() || suggestLabel(words.covers)
    if (problem) return setError(problem)
    onSave({ ...built, label })
  }

  return (
    <Modal
      open
      size="xwide"
      onClose={onClose}
      title={entry ? `Edit “${entry.label}”` : 'Add a rule'}
      description="Say which departures it covers and what it does to their price. It’s saved with the draft."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="rate-entry">
            {entry ? 'Update rule' : 'Add rule'}
          </Button>
        </>
      }
    >
      <form id="rate-entry" onSubmit={submit} className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-6 max-[860px]:grid-cols-1">
        <div className="grid gap-5">
          <section className="grid gap-3">
            <h3 className="text-[13px] font-semibold text-ink-soft">1 · Which departures?</h3>
            <p className="-mt-2 text-xs text-muted">Tick none to cover every departure. Each one you tick makes the rule more specific.</p>

            <Selector
              label="Only one variant"
              disabled={!variants.length}
              kept={Boolean(keep?.variantId)}
              note={!variants.length ? `${experience?.name ?? 'This tour type'} has no variants.` : undefined}
              on={f.useVariant}
              onToggle={(v) => set({ useVariant: v })}
            >
              <Select value={f.variantId} onChange={(e) => set({ variantId: e.target.value })} aria-label="Variant">
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Selector>

            <Selector label="Only in a season" kept={Boolean(keep?.seasonId)} on={f.useSeason} onToggle={(v) => set({ useSeason: v })}>
              <Select value={f.seasonId} onChange={(e) => set({ seasonId: e.target.value })} aria-label="Season">
                {Object.entries(SEASON_LAYERS).map(([layer, meta]) => (
                  <optgroup key={layer} label={apiPricing() ? (layer === 'base' ? 'Priority 0' : 'Higher priority') : meta.label}>
                    {state.seasons
                      .filter((x) => x.layer === layer && (x.status !== 'archived' || x.id === entry?.seasonId))
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} · {x.ranges.map(rangeLabel).slice(0, 2).join(', ')}
                          {x.ranges.length > 2 ? '…' : ''}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </Select>
            </Selector>

            <Selector label="Only on certain days" on={f.useDays} onToggle={(v) => set({ useDays: v })}>
              <DayPicker legend="Days of the week" value={f.days} onChange={(days) => set({ days })} />
            </Selector>

            <Selector label="Only when booked a certain time ahead" kept={Boolean(keep?.lead)} on={f.useLead} onToggle={(v) => set({ useLead: v })}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="From · days ahead">
                  <Input type="number" inputMode="numeric" min={0} value={f.leadMin} onChange={(e) => set({ leadMin: e.target.value })} />
                </Field>
                <Field label="To · days ahead" hint="Blank: or more">
                  <Input type="number" inputMode="numeric" min={0} value={f.leadMax} onChange={(e) => set({ leadMax: e.target.value })} />
                </Field>
              </div>
            </Selector>

            <Selector label="Only for certain party sizes" kept={Boolean(keep?.party)} on={f.useParty} onToggle={(v) => set({ useParty: v })}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="From · guests">
                  <Input type="number" inputMode="numeric" min={1} value={f.partyMin} onChange={(e) => set({ partyMin: e.target.value })} />
                </Field>
                <Field label="To · guests" hint="Blank: or more">
                  <Input type="number" inputMode="numeric" min={1} value={f.partyMax} onChange={(e) => set({ partyMax: e.target.value })} />
                </Field>
              </div>
            </Selector>
          </section>

          <section className="grid gap-3">
            <h3 className="text-[13px] font-semibold text-ink-soft">2 · What happens to the price?</h3>
            {adjustments && (
              <ChoiceCards
                legend="The rule"
                name="price-type"
                columns={2}
                value={f.type}
                onChange={(type) => set({ type: /** @type {'adjust'|'set'} */ (type) })}
                options={[
                  { value: 'adjust', label: 'Move the base rate', description: 'Each yacht’s own base rate, up or down by a percentage. One rule prices every hull fairly.' },
                  { value: 'set', label: 'Set the price', description: 'The same price on every yacht this card covers.' },
                ]}
              />
            )}
            {f.type === 'adjust' ? (
              <div className="grid grid-cols-2 gap-3 max-[600px]:grid-cols-1">
                <Field label="Direction">
                  <Select value={f.direction} onChange={(e) => set({ direction: /** @type {'up'|'down'} */ (e.target.value) })}>
                    <option value="up">More than the base rate</option>
                    <option value="down">Less than the base rate</option>
                  </Select>
                </Field>
                <Field label="By · percent" required>
                  <Input type="number" inputMode="decimal" min={0} step="0.5" value={f.percent} onChange={(e) => set({ percent: e.target.value })} />
                </Field>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 max-[600px]:grid-cols-1">
                <Field label="Price" required>
                  <MoneyInput value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
                </Field>
                <Field label="Charged">
                  <Select value={f.basis} onChange={(e) => set({ basis: e.target.value })}>
                    {Object.entries(BASIS).map(([value, b]) => (
                      <option key={value} value={value}>
                        {b.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {f.basis === 'per_person_min' &&
                  (apiPricing() ? (
                    <Field label="Minimum charge" required hint="A small party pays this at least.">
                      <MoneyInput value={f.minimumAmount} onChange={(e) => set({ minimumAmount: e.target.value })} />
                    </Field>
                  ) : (
                    <Field label="Minimum billed" required>
                      <Input type="number" inputMode="numeric" min={2} value={f.minimumGuests} onChange={(e) => set({ minimumGuests: e.target.value })} />
                    </Field>
                  ))}
              </div>
            )}
          </section>

          <Field label="Name on the price breakdown" hint={`Customers see it as a line — “${suggestLabel(words.covers)}”, say.`}>
            <Input value={f.label} placeholder={suggestLabel(words.covers)} onChange={(e) => set({ label: e.target.value })} />
          </Field>
        </div>

        <aside className="grid gap-4 rounded-2xl bg-[#f6f8fb] p-5 max-[860px]:order-first">
          <div>
            <p className="text-xs font-semibold tracking-[1.2px] text-muted uppercase">This rule says</p>
            <p className="mt-2 text-[15px] leading-relaxed text-ink">
              <span className="font-medium">{words.covers}</span>
              {' → '}
              {words.price}.
            </p>
            <Examples built={built} offerings={offerings} />
          </div>
          <SpecificityLadder entries={entries.filter((e) => e.id !== built.id).concat(built)} winner={built} />
          {(error ?? problem) && <Notice tone={error ? 'critical' : 'warning'}>{error ?? problem}</Notice>}
        </aside>
      </form>
    </Modal>
  )
}

/**
 * One selector: a tick box that reveals its control. A `kept` one is a
 * condition the booking service holds — it stays ticked, and can be changed.
 *
 * @param {{ label: string, on: boolean, onToggle: (on: boolean) => void, disabled?: boolean, kept?: boolean, note?: string, children: import('react').ReactNode }} props
 */
function Selector({ label, on, onToggle, disabled = false, kept = false, note, children }) {
  return (
    <div className="grid gap-2.5">
      <Checkbox
        label={label}
        description={kept ? 'Saved on the booking service — it can be changed, not removed.' : note}
        checked={on || kept}
        disabled={disabled || kept}
        onChange={(e) => onToggle(e.target.checked)}
      />
      {(on || kept) && !disabled && <div className="ml-8 max-[600px]:ml-2">{children}</div>}
    </div>
  )
}

/**
 * What the rule does to a few real offerings' base rates.
 *
 * @param {{ built: import('../../../../domain/rates').RateEntry, offerings: import('../../../../domain/offerings').Offering[] }} props
 */
function Examples({ built, offerings }) {
  const shown = offerings.filter((o) => o.price.amount).slice(0, 4)
  if (!shown.length) return null
  return (
    <ul className="mt-3 grid gap-1 text-xs text-muted">
      {shown.map((o) => {
        const base = /** @type {import('../../../../domain/money').Money} */ (o.price.amount)
        const after =
          built.price.type === 'adjust'
            ? money(Math.round(base.amount_cents * (1 + built.price.percent / 100)))
            : built.price.amount
        if (!base) return null
        return (
          <li key={o.id} className="flex justify-between gap-3">
            <span className="truncate">{o.yacht.name} · base {basePriceLabel(base, o.experience)}</span>
            <span className="shrink-0 font-medium text-ink-soft tabular-nums">{after.amount_cents > 0 ? formatMoney(after) : '—'}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** "High season · Weekends" → "High season weekend rate". @param {string} covers */
function suggestLabel(covers) {
  if (covers === 'Every departure') return 'Standard rate'
  return covers
    .split(' · ')
    .map((p, i) => (i === 0 ? p : p.toLowerCase()))
    .join(', ')
    .replace(/^Weekends$/, 'Weekend rate')
}

/**
 * @param {import('../../../../domain/rates').RateEntry | null} e
 * @param {import('../../../../api/store').WorkspaceState} state
 * @param {string} basis
 * @param {boolean} adjustments Whether a rule may move a base rate rather than set a price.
 */
function formOf(e, state, basis, adjustments) {
  return {
    label: e?.label ?? '',
    useVariant: Boolean(e?.variantId),
    variantId: e?.variantId ?? '',
    useSeason: Boolean(e?.seasonId),
    seasonId: e?.seasonId ?? state.seasons.find((x) => x.status !== 'archived')?.id ?? '',
    useDays: Boolean(e?.days),
    days: e?.days ?? [6, 0],
    useLead: Boolean(e?.lead),
    leadMin: String(e?.lead?.minDays ?? 0),
    leadMax: e?.lead ? (e.lead.maxDays === null ? '' : String(e.lead.maxDays)) : '2',
    useParty: Boolean(e?.party),
    partyMin: String(e?.party?.min ?? 10),
    partyMax: e?.party?.max ? String(e.party.max) : '',
    type: /** @type {'adjust'|'set'} */ (e?.price.type ?? (adjustments ? 'adjust' : 'set')),
    direction: /** @type {'up'|'down'} */ (e?.price.type === 'adjust' && e.price.percent < 0 ? 'down' : 'up'),
    percent: e?.price.type === 'adjust' ? String(Math.abs(e.price.percent)) : '10',
    amount: e?.price.type === 'set' ? toAmountInput(e.price.amount) : '',
    basis: e?.price.type === 'set' ? e.price.basis : basis,
    minimumGuests: e?.price.type === 'set' && e.price.minimumGuests ? String(e.price.minimumGuests) : '',
    minimumAmount: e?.price.type === 'set' && e.price.minimumAmount ? toAmountInput(e.price.minimumAmount) : '',
  }
}

/**
 * @param {ReturnType<typeof formOf>} f
 * @param {string} id
 * @returns {import('../../../../domain/rates').RateEntry}
 */
function entryOf(f, id) {
  const num = (/** @type {string} */ t) => (t.trim() === '' ? null : Number(t))
  return {
    id,
    label: f.label.trim(),
    variantId: f.useVariant && f.variantId ? f.variantId : null,
    seasonId: f.useSeason && f.seasonId ? f.seasonId : null,
    days: f.useDays ? [...f.days] : null,
    lead: f.useLead ? { minDays: num(f.leadMin) ?? 0, maxDays: num(f.leadMax) } : null,
    party: f.useParty ? { min: num(f.partyMin) ?? 1, max: num(f.partyMax) } : null,
    price:
      f.type === 'adjust'
        ? { type: 'adjust', percent: (f.direction === 'down' ? -1 : 1) * (Number(f.percent) || 0) }
        : {
            type: 'set',
            amount: money(parseAmount(f.amount) ?? 0),
            basis: f.basis,
            minimumGuests: f.basis === 'per_person_min' ? num(f.minimumGuests) : null,
            minimumAmount: f.basis === 'per_person_min' && f.minimumAmount.trim() ? money(parseAmount(f.minimumAmount) ?? -1) : null,
          },
  }
}
