import { Link } from 'react-router-dom'
import { ChoiceCards, Field, Input, MoneyInput, Select } from '../../../../../ui/Field'
import { PolicySummary } from '../../../../../components/PolicySummary'
import { BASIS } from '../../../../../domain/experiences'
import { baseRate } from '../../../../../domain/pricing'
import { formatMoney, money, parseAmount } from '../../../../../domain/money'
import { policyLabel, previewTerms } from '../../../../../domain/policy'
import { choosable } from '../../../../../domain/fleetSetup'
import { CONNECTED, canStore } from '../../../../../api/source'
import { canAccess } from '../../../layout/navigation'

/**
 * @typedef {{
 *   state: import('../../../../../api/store').WorkspaceState,
 *   experience: import('../../../../../api/store').WorkspaceState['experiences'][number],
 *   draft: any,
 *   setDraft: (next: any) => void,
 *   canEdit: boolean,
 * }} BuilderTabProps
 */

/**
 * Commercial (PRD Screen 7): what it costs and on what terms — the pricing
 * basis, the default capacity and rate offerings inherit, and which
 * cancellation and deposit policies from the library it sells under (each
 * offering may pick its own). A worked example under the rate shows what
 * the basis does to a real party, so "per person with a minimum" is never
 * abstract.
 *
 * Connected, the booking service prices on rate cards and takes capacity from
 * each offering, so the basis, rate and capacity aren't here; a draft may have no policies yet, and an archived policy
 * stays on the tour type that has it but can't be newly chosen.
 *
 * @param {BuilderTabProps} props
 */
export function CommercialTab({ state, experience, draft, setDraft }) {
  /** @type {ReturnType<typeof import('./forms').commercialDraft>} */
  const d = draft
  const set = (/** @type {Partial<typeof d>} */ patch) => setDraft({ ...d, ...patch })
  const pricing = canStore('tourTypePricing')
  const terms = previewTerms(state, { cancellationPolicyId: d.cancellationPolicyId || null, depositPolicyId: d.depositPolicyId || null, weatherPolicyId: experience.weatherPolicyId })
  const library = canAccess(state.session.role, 'pricing')
  const basis = BASIS[/** @type {keyof typeof BASIS} */ (d.basis)]
  const cents = d.defaultPrice.trim() ? parseAmount(d.defaultPrice) : null
  const example =
    pricing && cents && cents > 0
      ? baseRate(money(cents), { basis: d.basis, minimumGuests: Number(d.minimumGuests) || 0 }, 4, 240)
      : null
  const cancellations = choosable(state.cancellationPolicies, experience.cancellationPolicyId)
  const deposits = choosable(state.depositPolicies, experience.depositPolicyId)

  return (
    <>
      {pricing && (
        <ChoiceCards
          legend="How it’s priced"
          name="basis"
          columns={2}
          value={d.basis}
          onChange={(basis) => set({ basis })}
          options={Object.entries(BASIS).map(([value, b]) => ({ value, label: b.label, description: b.description }))}
        />
      )}

      <div className="grid grid-cols-3 gap-4 max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1">
        {pricing && (
          <Field
            label={`Default rate · ${basis?.suffix ?? ''}`}
            hint="Offerings use this unless they set their own rate. Rate cards in Pricing move it by season, day, lead time or party size."
          >
            <MoneyInput value={d.defaultPrice} onChange={(e) => set({ defaultPrice: e.target.value })} placeholder="0" />
          </Field>
        )}
        {pricing && d.basis === 'per_person_min' && (
          <Field label="Minimum billed guests" required hint="Parties smaller than this still pay for this many.">
            <Input type="number" inputMode="numeric" min={2} value={d.minimumGuests} onChange={(e) => set({ minimumGuests: e.target.value })} />
          </Field>
        )}
        {canStore('defaultCapacity') && (
          <Field
            label="Default capacity"
            required
            hint="Offerings can change it for each yacht — never above that yacht’s insured limit."
          >
            <Input type="number" inputMode="numeric" min={1} max={500} value={d.defaultCapacity} onChange={(e) => set({ defaultCapacity: e.target.value })} />
          </Field>
        )}
        {canStore('damageHold') && (
          <Field label="Damage hold at check-in" hint="Authorized on the guest’s card at the dock, released after the trip. Blank for none.">
            <MoneyInput value={d.damageHold} onChange={(e) => set({ damageHold: e.target.value })} placeholder="None" />
          </Field>
        )}
      </div>

      {example && (
        <p className="-mt-2 rounded-xl bg-accent-wash/50 px-4 py-3 text-[13px] text-ink-soft">
          <span className="font-medium">Example:</span> a party of 4 on a 4-hour trip starts at {formatMoney(example.amount)} ({example.detail.toLowerCase()}), before
          add-ons, fees and tax.
        </p>
      )}
      {!pricing && (
        <p className="-mt-2 rounded-xl bg-accent-wash/50 px-4 py-3 text-[13px] text-ink-soft">
          The booking service prices tour types on rate cards, by season, day and party size — there’s no rate to set here.
        </p>
      )}

      <section className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-start gap-5 max-[900px]:grid-cols-1">
        <div className="grid gap-4">
          <Field label="Cancellation policy" required hint={CONNECTED ? 'The refund ladder, and what a weather cancellation gets. Needed to publish.' : 'The refund ladder, and when moving dates starts to cost.'}>
            <Select value={d.cancellationPolicyId} onChange={(e) => set({ cancellationPolicyId: e.target.value })}>
              {!d.cancellationPolicyId && <option value="">{cancellations.length ? 'Choose a policy' : 'No cancellation policies yet'}</option>}
              {cancellations.map((p) => (
                <option key={p.id} value={p.id}>
                  {policyLabel(p)}
                  {p.status === 'archived' ? ' · archived' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Deposit policy" required hint="What’s taken at booking, and when the rest falls due.">
            <Select value={d.depositPolicyId} onChange={(e) => set({ depositPolicyId: e.target.value })}>
              {!d.depositPolicyId && <option value="">{deposits.length ? 'Choose a policy' : 'No deposit policies yet'}</option>}
              {deposits.map((p) => (
                <option key={p.id} value={p.id}>
                  {policyLabel(p)}
                  {p.status === 'archived' ? ' · archived' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-xs leading-relaxed text-muted">
            Both are copied onto each booking when it’s confirmed — later edits to the library never touch it.{' '}
            {library && (
              <Link to="/pricing/policies" className="font-medium text-accent hover:underline">
                Open the policy library
              </Link>
            )}
          </p>
        </div>
        <div className="rounded-2xl border border-field-line bg-white/70 px-5 py-4">
          {terms ? (
            <PolicySummary terms={terms} />
          ) : (
            <p className="text-[13px] text-muted">Choose a cancellation policy to see the terms customers will read.</p>
          )}
        </div>
      </section>
    </>
  )
}
