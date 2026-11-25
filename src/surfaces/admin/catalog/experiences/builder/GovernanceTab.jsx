import { Link } from 'react-router-dom'
import { ChoiceCards, Field, Input, Select, Textarea } from '../../../../../ui/Field'
import { FieldGroup } from '../../../../../ui/FormPanel'
import { describeWeather } from '../../../../../domain/policy'
import { canAccess } from '../../../layout/navigation'
import { isInFleet } from '../../../../../domain/yachts'
import { categoriesInOrder, choosable } from '../../../../../domain/fleetSetup'
import { allYachts } from '../../../../../domain/bookings'
import { listJoin } from '../../../../../lib/text'
import { CONNECTED, canStore } from '../../../../../api/source'
import { cx } from '../../../../../lib/cx'

/**
 * Governance (PRD Screen 7): when it may be sold and what happens when plans
 * change — the booking window and notice customers see online, whether it can
 * be bought online at all, the weather decision, which kinds of yacht may run
 * it, and age and safety rules.
 *
 * Choosing categories shows, straight away, which of the fleet's yachts that
 * lets in and which it leaves out.
 *
 * Connected, the booking service has no quote-only flag, weather library or
 * age and safety rules; what a weather cancellation gets is part of the
 * cancellation policy.
 *
 * @param {import('./CommercialTab').BuilderTabProps} props
 */
export function GovernanceTab({ state, draft, setDraft }) {
  /** @type {ReturnType<typeof import('./forms').governanceDraft>} */
  const d = draft
  const set = (/** @type {Partial<typeof d>} */ patch) => setDraft({ ...d, ...patch })
  const toggle = (/** @type {string} */ c, /** @type {boolean} */ on) =>
    set({ eligibleCategoryIds: on ? [...d.eligibleCategoryIds, c] : d.eligibleCategoryIds.filter((x) => x !== c) })

  const fleet = allYachts(state).filter(isInFleet)
  const all = d.eligibleCategoryIds.length === 0
  const inYachts = fleet.filter((y) => all || d.eligibleCategoryIds.includes(y.categoryId))
  const categories = choosable(categoriesInOrder(state.yachtCategories), d.eligibleCategoryIds)
  const outYachts = fleet.filter((y) => !inYachts.includes(y))
  const weather = state.weatherPolicies.find((p) => p.id === d.weatherPolicyId) ?? state.weatherPolicies[0]
  const weatherLibrary = canStore('weatherPolicies') && weather

  return (
    <>
      <FieldGroup title="When it can be sold" sub="These bind online sales. Staff can still book outside them by phone — the booking form says when they are.">
        <Field label="Booking window · days" required hint="How far ahead customers can book.">
          <Input type="number" inputMode="numeric" min={1} max={1095} value={d.bookingWindowDays} onChange={(e) => set({ bookingWindowDays: e.target.value })} />
        </Field>
        <Field
          label="Minimum notice · hours"
          required
          hint={CONNECTED ? 'Online sales close this long before departure — 1.5 is 90 minutes. Saved as the cutoff and the minimum lead time.' : 'Online sales close this long before departure — 1.5 is 90 minutes.'}
        >
          <Input type="number" inputMode="decimal" min={0} max={720} step="any" value={d.cutoffHours} onChange={(e) => set({ cutoffHours: e.target.value })} />
        </Field>
      </FieldGroup>

      {canStore('onlineBooking') && (
        <ChoiceCards
          legend="How it’s sold"
          name="online"
          columns={2}
          value={d.onlineBooking ? 'online' : 'quote'}
          onChange={(v) => set({ onlineBooking: v === 'online' })}
          options={[
            { value: 'online', label: 'Online and by staff', description: 'Customers can book and pay on the booking site and widget.' },
            { value: 'quote', label: 'Staff quote only', description: 'Customers enquire; staff build a quote. Right for weddings, corporate and custom trips.' },
          ]}
        />
      )}

      {weatherLibrary ? (
        <section className="grid gap-3">
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Weather</h3>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-start gap-4 max-[900px]:grid-cols-1">
            <Field label="Weather policy" required hint="When the go / no-go call is made, who makes it, and what the guest is offered.">
              <Select value={d.weatherPolicyId} onChange={(e) => set({ weatherPolicyId: e.target.value })}>
                {state.weatherPolicies.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · v{p.version}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="rounded-xl bg-[#e4efff] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#2d5a92]">
              {describeWeather(weather)}
              {canAccess(state.session.role, 'pricing') && (
                <>
                  {' '}
                  <Link to="/pricing/policies?kind=weather" className="font-medium underline-offset-2 hover:underline">
                    Edit in the policy library
                  </Link>
                </>
              )}
            </p>
          </div>
        </section>
      ) : (
        <p className="rounded-xl bg-[#e4efff] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#2d5a92]">
          <strong className="font-semibold">Weather: </strong>
          what a weather cancellation gets is part of the cancellation policy, chosen on the Commercial tab.
        </p>
      )}

      <section className="grid gap-3">
        <div>
          <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Eligible yachts</h3>
          <p className="mt-0.5 text-xs text-muted">Choose none to allow every category. You don’t sell an offshore fishing charter on a pontoon.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const on = d.eligibleCategoryIds.includes(c.id)
            return (
              <label
                key={c.id}
                className={cx(
                  'flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] transition-colors',
                  on ? 'border-accent/40 bg-accent-wash/60 text-ink' : 'border-field-line bg-white text-muted hover:bg-white',
                )}
              >
                <input type="checkbox" checked={on} onChange={(e) => toggle(c.id, e.target.checked)} className="size-3.5 accent-accent" />
                {c.name}
              </label>
            )
          })}
        </div>
        <p className="rounded-xl bg-accent-wash/45 px-4 py-3 text-[13px] text-ink-soft">
          {all ? 'Every category is eligible. ' : ''}
          {inYachts.length ? `Can run on ${listJoin(inYachts.map((y) => y.name))}.` : 'No yacht in the fleet can run it.'}
          {outYachts.length > 0 && <span className="text-muted"> Not {listJoin(outYachts.map((y) => `${y.name} (${y.category})`))}.</span>}
        </p>
      </section>

      {canStore('guestRules') && (
        <FieldGroup title="Age & safety">
          <Field label="Minimum age" hint="Blank for no minimum.">
            <Input type="number" inputMode="numeric" min={0} max={21} value={d.minAge} placeholder="—" onChange={(e) => set({ minAge: e.target.value })} />
          </Field>
          <Field label="Safety notes" hint="Shown to guests before they book and printed on the crew brief." className="col-span-2 max-[1100px]:col-span-1">
            <Textarea value={d.safetyNotes} rows={2} onChange={(e) => set({ safetyNotes: e.target.value })} />
          </Field>
        </FieldGroup>
      )}
    </>
  )
}
