import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Checkbox, ChoiceCards, Field, Input, MoneyInput, Select, Textarea } from '../../../../../ui/Field'
import { PriceBreakdown } from '../../../../../components/PriceBreakdown'
import { MediaEditor } from '../../../../../components/MediaEditor'
import { money, parseAmount } from '../../../../../domain/money'
import { quoteTrip, rateSourceLabel } from '../../../../../domain/quote'
import { apiPricing, cardInForce, cardLabel, validityLabel } from '../../../../../domain/rates'
import { policyLabel } from '../../../../../domain/policy'
import { choosable } from '../../../../../domain/fleetSetup'
import { canStore } from '../../../../../api/source'
import { canAccess } from '../../../layout/navigation'
import { BASIS, mergeCrew, priceLabel, ruleCondition, tripAddons, tripMinutes, variantFor } from '../../../../../domain/experiences'
import { addDays, formatCalendarDate, weekdayOf } from '../../../../../domain/time'
import { CrewRulesEditor } from '../../CrewRulesEditor'
import { ResourceRequirementsEditor } from '../../ResourceRequirementsEditor'
import { requirementLabel } from '../../../../../domain/resources'
import { crewRules } from '../../crewRows'
import { resourceRows as resourceRowsOf } from '../../resourceRows'
import { cx } from '../../../../../lib/cx'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SOURCE = { yacht: 'Yacht', experience: 'Tour type', offering: 'This offering' }

/**
 * The offering's own settings (PRD §11.3 Screen 9) — the attributes that only
 * exist at the intersection of a yacht and an experience.
 *
 * Every field says what it inherits and from where (PRD §4 Principle 3), and
 * capacity shows the yacht's hard ceiling beside it (Principle 4). A price
 * preview works out a real departure from the values as typed, before saving.
 *
 * @param {{
 *   state: import('../../../../../api/store').WorkspaceState,
 *   offering: import('../../../../../domain/offerings').Offering,
 *   draft: ReturnType<typeof import('./forms').offeringDraft>,
 *   setDraft: (next: ReturnType<typeof import('./forms').offeringDraft>) => void,
 *   canEdit: boolean,
 * }} props
 */
export function OfferingForm({ state, offering: o, draft: d, setDraft, canEdit }) {
  const set = (/** @type {Partial<typeof d>} */ patch) => setDraft({ ...d, ...patch })
  const { yacht, experience: x } = o
  const ceiling = yacht.capacity
  const inheritedCapacity = Math.min(x.defaultCapacity, ceiling)
  const capacity = d.capacityOverride.trim() ? Math.min(Number(d.capacityOverride) || 0, ceiling) : inheritedCapacity
  const merged = mergeCrew(yacht, x, { crewOverrides: crewRules(d.crew) })
  // Connected, the booking service keeps capacity, party, terms, marina, a dated
  // season and the headline; the rest (own rate, crew, resources, words, photos)
  // isn't an offering's. What it holds can change but not go back to inheriting.
  const extras = canStore('offeringExtras')
  const dated = !canStore('recurringSeason')
  const api = apiPricing()

  return (
    <>
      <section className="grid gap-4">
        <SectionTitle title="Capacity & party" sub={`${yacht.name} is insured for ${ceiling} guests. Nothing here can go above that — there is no override for it.`} />
        <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-5 max-[900px]:grid-cols-1">
          <div className="grid gap-3">
            <Field
              label="Capacity · guests"
              hint={
                !extras
                  ? `Up to ${ceiling}, ${yacht.name}’s insured limit.`
                  : d.capacityOverride.trim()
                    ? `The ${x.name} default is ${x.defaultCapacity}.`
                    : `Inherited: ${inheritedCapacity} from ${x.name}${x.defaultCapacity > ceiling ? `, capped at ${ceiling}` : ''}.`
              }
            >
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={ceiling}
                value={!extras || d.capacityOverride.trim() ? d.capacityOverride : String(inheritedCapacity)}
                placeholder={String(inheritedCapacity)}
                disabled={extras && !d.capacityOverride.trim()}
                onChange={(e) => set({ capacityOverride: e.target.value })}
              />
            </Field>
            {extras && (
              <Checkbox
                label="Use the tour type default"
                checked={!d.capacityOverride.trim()}
                onChange={(e) => set({ capacityOverride: e.target.checked ? '' : String(inheritedCapacity) })}
                className="py-2.5"
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Smallest party" hint="Blank for 1.">
              <Input type="number" inputMode="numeric" min={1} value={d.minParty} placeholder="1" onChange={(e) => set({ minParty: e.target.value })} />
            </Field>
            <Field label="Largest party" hint={`Blank for the capacity (${capacity}).`}>
              <Input type="number" inputMode="numeric" min={1} max={capacity} value={d.maxParty} placeholder={String(capacity)} onChange={(e) => set({ maxParty: e.target.value })} />
            </Field>
          </div>
        </div>
        <Resolution
          steps={[
            { label: 'This offering', value: d.capacityOverride.trim() ? d.capacityOverride : '—', active: Boolean(d.capacityOverride.trim()) },
            ...(canStore('defaultCapacity') ? [{ label: `${x.name} default`, value: String(x.defaultCapacity), active: !d.capacityOverride.trim() }] : []),
            { label: `${yacht.name}’s insured limit`, value: String(ceiling), active: !canStore('defaultCapacity') && !d.capacityOverride.trim(), ceiling: true },
          ]}
          result={`${capacity} guest${capacity === 1 ? '' : 's'}${x.mode === 'shared' ? ' per departure, across every party' : ''}`}
        />
      </section>

      <section className="grid gap-4">
        <SectionTitle title="Price & terms" />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 max-[900px]:grid-cols-1">
          <div className="grid gap-3">
            {!api && (
              <>
                <Field
                  label={`Rate · ${BASIS[/** @type {keyof typeof BASIS} */ (x.basis)]?.suffix ?? ''}`}
                  hint={x.defaultPrice ? `The ${x.name} rate is ${priceLabel(x.defaultPrice, x)}.` : `${x.name} has no default rate, so this offering needs its own.`}
                >
                  <MoneyInput
                    value={d.priceOverride.trim() ? d.priceOverride : x.defaultPrice ? String(x.defaultPrice.amount_cents / 100) : ''}
                    disabled={!d.priceOverride.trim() && Boolean(x.defaultPrice)}
                    onChange={(e) => set({ priceOverride: e.target.value })}
                  />
                </Field>
                {x.defaultPrice && (
                  <Checkbox
                    label="Use the tour type rate"
                    checked={!d.priceOverride.trim()}
                    onChange={(e) => set({ priceOverride: e.target.checked ? '' : String(x.defaultPrice ? x.defaultPrice.amount_cents / 100 : '') })}
                    className="py-2.5"
                  />
                )}
              </>
            )}
            <RateCardNote state={state} offering={o} />
          </div>
          <div className="grid gap-4">
            <Field label="Cancellation policy" hint="Copied onto each booking at confirmation.">
              <Select value={d.cancellationPolicyId} onChange={(e) => set({ cancellationPolicyId: e.target.value })}>
                {(extras || !o.cancellationPolicyId) && <option value="">Tour type’s · {state.cancellationPolicies.find((p) => p.id === x.cancellationPolicyId)?.name ?? 'none set'}</option>}
                {choosable(state.cancellationPolicies, o.cancellationPolicyId).map((p) => (
                  <option key={p.id} value={p.id}>
                    {policyLabel(p)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Deposit policy" hint="Sets the payment schedule for new bookings.">
              <Select value={d.depositPolicyId} onChange={(e) => set({ depositPolicyId: e.target.value })}>
                {(extras || !o.depositPolicyId) && <option value="">Tour type’s · {state.depositPolicies.find((p) => p.id === x.depositPolicyId)?.name ?? 'none set'}</option>}
                {choosable(state.depositPolicies, o.depositPolicyId).map((p) => (
                  <option key={p.id} value={p.id}>
                    {policyLabel(p)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
        <PricePreview state={state} offering={o} priceText={d.priceOverride} capacity={capacity} />
      </section>

      <section className="grid gap-4">
        <SectionTitle title="Crew" sub="What every trip on this offering needs, and where each rule comes from. A role set here replaces the others for that role, on this yacht only." />
        <ul className="grid gap-1.5 rounded-2xl bg-accent-wash/45 px-5 py-4 text-[13px]">
          {merged.map((r, i) => (
            <li key={`${r.role}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span>
                <span className="font-medium text-ink">
                  {r.count > 1 ? `${r.count} × ` : ''}
                  {r.role}
                </span>
                <span className="text-muted"> · {ruleCondition(r).toLowerCase()}</span>
              </span>
              <span className={cx('text-xs', r.source === 'offering' ? 'font-semibold text-accent' : 'text-muted')}>{SOURCE[r.source]}</span>
            </li>
          ))}
        </ul>
        <CrewRulesEditor
          rows={d.crew}
          onChange={(crew) => set({ crew })}
          canEdit={canEdit}
          addLabel="Override a role here"
          emptyText="No overrides — the yacht’s and the tour type’s rules apply."
        />
      </section>

      {extras && (
        <section className="grid gap-4">
          <SectionTitle title="Resources" sub="What each trip takes from the shared inventory. The tour type’s list applies unless this offering sets its own." />
          <Checkbox
            label="Use the tour type’s resources"
            description={
              (x.resourceRequirements ?? []).length
                ? (x.resourceRequirements ?? []).map((r) => `${state.resources.find((res) => res.id === r.resourceId)?.name}: ${requirementLabel(r, state.resources.find((res) => res.id === r.resourceId))}`).join(' · ')
                : `${x.name} takes nothing from the inventory.`
            }
            checked={!d.ownResources}
            onChange={(e) => set({ ownResources: !e.target.checked, resources: e.target.checked ? d.resources : resourceRowsOf(x.resourceRequirements ?? []) })}
          />
          {d.ownResources && (
            <ResourceRequirementsEditor
              rows={d.resources}
              onChange={(resources) => set({ resources })}
              resources={state.resources}
              canEdit={canEdit}
              emptyText="None on this yacht — it carries everything the trip needs."
            />
          )}
        </section>
      )}

      <section className="grid gap-4">
        <SectionTitle title="Departure & season" />
        {extras ? (
          <Field label="Departure point" hint={`Blank uses ${yacht.name}’s home marina: ${yacht.marina}.`}>
            <Input value={d.departurePoint} placeholder={yacht.marina} onChange={(e) => set({ departurePoint: e.target.value })} />
          </Field>
        ) : (
          <Field label="Departs from" hint={o.departureMarinaId ? 'It can move to another marina, not back to the home marina.' : 'Guests are told to meet the boat here.'}>
            <Select value={d.departureMarinaId} onChange={(e) => set({ departureMarinaId: e.target.value })}>
              {!o.departureMarinaId && <option value="">{yacht.name}’s home marina{yacht.marina ? ` · ${yacht.marina}` : ''}</option>}
              {choosable(state.marinas, o.departureMarinaId).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
          </Field>
        )}
        {dated && o.season ? (
          <p className="text-xs text-muted">Seasonal: it sells for trips between these dates. The dates can move, but it can’t go back to year-round.</p>
        ) : (
          <ChoiceCards
            legend="Operating season"
            name="season"
            columns={2}
            value={d.season ? 'seasonal' : 'year'}
            onChange={(v) =>
              set({ season: v === 'seasonal' ? (d.season ?? (dated ? { from: state.workspace.today, to: addDays(state.workspace.today, 182) } : { from: '03-01', to: '11-30' })) : null })
            }
            options={[
              { value: 'year', label: 'Year-round', description: 'Bookable on any date the yacht can sail.' },
              { value: 'seasonal', label: 'Seasonal', description: dated ? 'It sells only for trips between two dates.' : 'Outside the season it can’t be booked — online or by staff.' },
            ]}
          />
        )}
        {d.season && dated && (
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <Field label="First trip date" required>
              <Input type="date" value={d.season.from} onChange={(e) => set({ season: { ...d.season, from: e.target.value } })} />
            </Field>
            <Field label="Last trip date" required>
              <Input type="date" value={d.season.to} min={d.season.from} onChange={(e) => set({ season: { ...d.season, to: e.target.value } })} />
            </Field>
          </div>
        )}
        {d.season && !dated && (
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <MonthDay label="Season opens" value={d.season.from} onChange={(from) => set({ season: { ...d.season, from } })} />
            <MonthDay label="Season closes" value={d.season.to} onChange={(to) => set({ season: { ...d.season, to } })} />
          </div>
        )}
      </section>

      <section className="grid gap-4">
        <SectionTitle title="What customers see" sub={extras ? `Leave blank to use ${x.name}’s own words and photos.` : `Leave blank to use “${o.name}”.`} />
        <Field label="Headline">
          <Input value={d.headline} placeholder={o.name} maxLength={255} onChange={(e) => set({ headline: e.target.value })} />
        </Field>
        {extras && (
          <>
            <Field label="Description">
              <Textarea value={d.description} rows={3} placeholder={x.description} onChange={(e) => set({ description: e.target.value })} />
            </Field>
            <MediaEditor
              ownerId={o.id}
              ownerName={o.name}
              photos={d.media}
              onChange={(media) => set({ media })}
              canEdit={canEdit}
              emptyText={`No photos of its own — it shows ${x.name}’s and ${yacht.name}’s.`}
            />
          </>
        )}
      </section>
    </>
  )
}

/** @param {{ title: string, sub?: string }} props */
function SectionTitle({ title, sub }) {
  return (
    <div>
      <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">{title}</h3>
      {sub && <p className="mt-0.5 text-xs leading-relaxed text-muted">{sub}</p>}
    </div>
  )
}

/**
 * The resolution chain for one value, drawn left to right: which layer set it,
 * which it overrode, and the ceiling nothing passes.
 *
 * @param {{ steps: { label: string, value: string, active: boolean, ceiling?: boolean }[], result: string }} props
 */
function Resolution({ steps, result }) {
  return (
    <div className="rounded-2xl border border-field-line bg-white/70 px-5 py-4">
      <ol className="flex flex-wrap items-center gap-2 text-[13px]" aria-label="How capacity resolves">
        {steps.map((step, i) => (
          <li key={step.label} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true" className="text-faint">→</span>}
            <span
              className={cx(
                'rounded-full px-3 py-1.5',
                step.active ? 'bg-accent text-white' : step.ceiling ? 'bg-[#fff2d9] text-status-warning-fg' : 'bg-[#eef2f7] text-muted',
              )}
            >
              {step.label}: <span className="font-semibold tabular-nums">{step.value}</span>
              {step.ceiling && ' · hard limit'}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2.5 text-[13px] text-ink-soft">
        Sells as <strong className="font-semibold">{result}</strong>.
      </p>
    </div>
  )
}

/**
 * "What would this cost?" — a real departure priced from the values as typed.
 *
 * @param {{
 *   state: import('../../../../../api/store').WorkspaceState,
 *   offering: import('../../../../../domain/offerings').Offering,
 *   priceText: string,
 *   capacity: number,
 * }} props
 */
function PricePreview({ state, offering: o, priceText, capacity }) {
  const { experience: x } = o
  const [date, setDate] = useState(() => addDays(state.workspace.today, 8))
  const [guests, setGuests] = useState(() => String(Math.min(6, Math.max(1, capacity))))
  const [variantId, setVariantId] = useState(x.variants[0]?.id ?? null)

  // Connected, the card in force prices it alone — there's no base rate under it.
  const api = apiPricing()
  const cents = api ? null : priceText.trim() ? parseAmount(priceText) : (x.defaultPrice?.amount_cents ?? null)
  const variant = variantFor(x, variantId)
  const count = Math.max(1, Math.min(capacity, Math.floor(Number(guests) || 1)))
  // Priced the way checkout would, booked today, from the base rate as typed.
  const priced =
    (api || (cents && cents > 0)) && date
      ? quoteTrip(state, {
          offeringId: o.id,
          experience: x,
          base: cents ? money(cents) : null,
          variant,
          durationMinutes: tripMinutes(x, variantId),
          date,
          bookedOn: state.workspace.today,
          guests: count,
          addons: tripAddons(state, x, []).map((a) => ({ addon: a.addon, quantity: a.quantity })),
          today: state.workspace.today,
          discountIds: [],
        })
      : null
  const weekday = date ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekdayOf(date)] : ''

  return (
    <div className="rounded-2xl bg-[#f6f8fb] p-5">
      <p className="text-xs font-semibold tracking-[1.2px] text-muted uppercase">What would this cost?</p>
      <div className={cx('mt-3 grid gap-3', x.variants.length ? 'grid-cols-3 max-[700px]:grid-cols-1' : 'grid-cols-2 max-[600px]:grid-cols-1')}>
        <Field label="Date">
          <Input type="date" value={date} min={state.workspace.today} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Guests">
          <Input type="number" inputMode="numeric" min={1} max={capacity} value={guests} onChange={(e) => setGuests(e.target.value)} />
        </Field>
        {x.variants.length > 0 && (
          <Field label="Variant">
            <Select value={variant?.id ?? ''} onChange={(e) => setVariantId(e.target.value)}>
              {x.variants.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      <div className="mt-4">
        {priced ? (
          <PriceBreakdown
            lines={priced.lines}
            total={priced.total}
            caption={`A ${weekday} departure (${formatCalendarDate(date, 'medium')}) for ${count} guest${count === 1 ? '' : 's'}${
              tripAddons(state, x, []).length ? ', with required add-ons' : ''
            }, booked today. ${rateSourceLabel(priced.rate)}. Optional add-ons, discounts and gratuity would change it.`}
          />
        ) : (
          <p className="text-[13px] text-muted">{api ? 'No rule on a rate card in force prices this departure.' : 'Set a rate to see a price.'}</p>
        )}
      </div>
    </div>
  )
}

/**
 * A day of the year as month and day — seasons repeat every year.
 *
 * @param {{ label: string, value: string, onChange: (value: string) => void }} props
 */
function MonthDay({ label, value, onChange }) {
  const [m, d] = value.split('-').map(Number)
  const days = new Date(Date.UTC(2024, m, 0)).getUTCDate()
  const pad = (/** @type {number} */ n) => String(n).padStart(2, '0')
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">{label}</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-2">
        <Select aria-label={`${label} month`} value={m} onChange={(e) => onChange(`${pad(Number(e.target.value))}-${pad(Math.min(d, new Date(Date.UTC(2024, Number(e.target.value), 0)).getUTCDate()))}`)}>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>{name}</option>
          ))}
        </Select>
        <Select aria-label={`${label} day`} value={d} onChange={(e) => onChange(`${pad(m)}-${pad(Number(e.target.value))}`)}>
          {Array.from({ length: days }, (_, i) => (
            <option key={i + 1} value={i + 1}>{i + 1}</option>
          ))}
        </Select>
      </div>
    </fieldset>
  )
}

/**
 * Which rate card prices this offering today — its own, or the tour type's —
 * so "the rate" above is never mistaken for the price on every date.
 *
 * @param {{ state: import('../../../../../api/store').WorkspaceState, offering: import('../../../../../domain/offerings').Offering }} props
 */
function RateCardNote({ state, offering }) {
  const card = cardInForce(state.rateCards, offering, state.workspace.today)
  const owner = canAccess(state.session.role, 'pricing')
  const whose = card?.scope.kind === 'offering' ? 'this offering’s own card' : 'the tour type’s card'
  return (
    <p className="text-xs leading-relaxed text-muted">
      {apiPricing() ? (
        card ? (
          <>
            Priced by <span className="text-ink-soft">{cardLabel(card)}</span> ({whose}, {validityLabel(card).replace(/^From /, 'from ')}), by season, day, lead time and party size.
          </>
        ) : (
          'No rate card is in force today, so it can’t be sold until one is published.'
        )
      ) : card ? (
        <>
          The base rate. <span className="text-ink-soft">{card.name}</span> v{card.version} ({whose},{' '}
          {validityLabel(card).replace(/^From /, 'from ')}) changes it by season, day, lead time or party size.
        </>
      ) : (
        'No rate card is in force today, so this rate applies on every date.'
      )}{' '}
      {owner && (
        <Link to={card ? `/pricing/rate-cards/${card.id}` : '/pricing'} className="font-medium text-accent hover:underline">
          {card ? 'Open the card' : 'Rate cards'}
        </Link>
      )}
    </p>
  )
}
