import { Field, Input, Select } from '../../../ui/Field'
import { Notice } from '../../../ui/Notice'
import { formatMoney } from '../../../domain/money'
import { noticeWords } from '../../../domain/addons'
import { bookableYachts } from '../../../domain/bookings'
import { statusPhrase } from '../../../domain/yachts'
import { MODES, startBandLabel } from '../../../domain/experiences'
import { formatDuration } from '../../../domain/time'
import { experiencesFor } from './trip'
import { cx } from '../../../lib/cx'

/**
 * The trip builder shared by the quote composer and the manual booking form:
 * offering (yacht × experience), variant, date and time, party, add-ons.
 *
 * Only experiences the chosen yacht actually sells can be picked, and only the
 * add-ons that experience permits are listed, at its prices — a required one
 * is shown ticked and can't be removed. The party limit is the offering's,
 * stated with where it comes from; the yacht's insured limit is a fact, not a
 * field. An add-on that needs more notice than the departure allows is shown
 * locked, with the reason, rather than hidden.
 *
 * @param {{
 *   state: import('../../../api/store').WorkspaceState,
 *   draft: import('./trip').TripDraft,
 *   onChange: (draft: import('./trip').TripDraft) => void,
 *   evaluation: ReturnType<typeof import('./trip').evaluateTrip>,
 *   section?: (title: string, children: import('react').ReactNode) => import('react').ReactNode,
 * }} props
 */
export function TripFields({ state, draft, onChange, evaluation, section = defaultSection }) {
  const offered = experiencesFor(state, draft.yachtId)
  const { yacht, experience, offering, variant, guests } = evaluation
  // A quote on something that has since stopped selling still shows what it was for.
  const options = experience && !offered.some((x) => x.id === experience.id) ? [...offered, experience] : offered
  const limit = offering?.party.max ?? yacht?.capacity ?? 0
  const over = Boolean(yacht) && guests > limit

  const set = (/** @type {Partial<import('./trip').TripDraft>} */ patch) => onChange({ ...draft, ...patch })
  const setParty = (/** @type {'adults'|'children'|'infants'} */ key, /** @type {string} */ value) =>
    set({ party: { ...draft.party, [key]: Math.max(0, Math.floor(Number(value) || 0)) } })
  const chooseExperience = (/** @type {string} */ id) => {
    const next = state.experiences.find((x) => x.id === id)
    set({ experienceId: id, variantId: next?.variants[0]?.id ?? null })
  }

  return (
    <>
      {section(
        'Offering',
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <Field label="Yacht" required>
              <Select
                value={draft.yachtId}
                onChange={(e) => {
                  const next = experiencesFor(state, e.target.value)
                  const keep = next.find((x) => x.id === draft.experienceId)
                  const first = keep ?? next[0]
                  onChange({
                    ...draft,
                    yachtId: e.target.value,
                    experienceId: first?.id ?? '',
                    variantId: keep ? draft.variantId : (first?.variants[0]?.id ?? null),
                  })
                }}
              >
                {bookableYachts(state).map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} · {y.model}
                    {y.status !== 'active' ? ` · ${statusPhrase(y.status)}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Experience"
              required
              hint={
                !offered.length
                  ? 'This yacht has no experiences on sale.'
                  : experience
                    ? `${MODES[/** @type {keyof typeof MODES} */ (experience.mode)].long}${offering && !offering.selling ? ' · not on sale' : ''}`
                    : undefined
              }
            >
              <Select value={draft.experienceId} onChange={(e) => chooseExperience(e.target.value)} disabled={!options.length}>
                {options.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {experience && experience.variants.length > 0 && (
            <Field
              label="Variant"
              required
              hint={
                variant
                  ? [
                      formatDuration(variant.durationMinutes),
                      startBandLabel(variant) && `starts ${startBandLabel(variant)}`,
                      variant.priceModifierPercent ? `${variant.priceModifierPercent > 0 ? '+' : ''}${variant.priceModifierPercent}% on the charter rate` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : undefined
              }
            >
              <Select value={variant?.id ?? ''} onChange={(e) => set({ variantId: e.target.value })}>
                {experience.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>,
      )}

      {section(
        'Date & party',
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <Field label="Date" required>
              <Input type="date" value={draft.date} min={state.workspace.today} onChange={(e) => set({ date: e.target.value })} />
            </Field>
            <Field label="Departure time" required hint={yacht ? `Local time at ${offering?.departurePoint.value ?? yacht.marina}` : undefined}>
              <Input type="time" value={draft.time} step={900} onChange={(e) => set({ time: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Adults" required>
              <Input type="number" inputMode="numeric" min={1} value={draft.party.adults} onChange={(e) => setParty('adults', e.target.value)} />
            </Field>
            <Field label="Children">
              <Input type="number" inputMode="numeric" min={0} value={draft.party.children} onChange={(e) => setParty('children', e.target.value)} />
            </Field>
            <Field label="Infants">
              <Input type="number" inputMode="numeric" min={0} value={draft.party.infants} onChange={(e) => setParty('infants', e.target.value)} />
            </Field>
          </div>
          {yacht && (
            <p className={cx('text-xs leading-relaxed', over ? 'font-semibold text-status-critical-fg' : 'text-muted')}>
              {guests} of {limit} guests, infants included. {offering ? offering.capacity.explanation : `${yacht.name}’s insured limit.`} It can’t be exceeded.
            </p>
          )}
        </div>,
      )}

      {section(
        'Add-ons',
        evaluation.addonOptions.length ? (
          <ul className="grid gap-2">
            {evaluation.addonOptions.map(({ addon, quantity, locked, lockedReason, required, overridden, stock }) => (
              <li
                key={addon.id}
                className={cx(
                  'flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-3',
                  quantity > 0 && !locked ? 'border-accent/40 bg-accent-wash/50' : 'border-field-line bg-white/70',
                  locked && 'opacity-70',
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {addon.name}{' '}
                    <span className="font-normal text-muted">
                      · {formatMoney(addon.price)}
                      {overridden ? ` for ${experience?.name}` : ''}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {locked
                      ? lockedReason
                      : [
                          required && `Included with ${experience?.name}`,
                          addon.description,
                          addon.extendsMinutes && 'Extends the trip — rechecks turnaround',
                          addon.leadMinutes ? `${noticeWords(addon.leadMinutes)} notice` : null,
                          stock?.label,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Available'}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <span className="sr-only">{addon.name} quantity</span>
                  Qty
                  <input
                    type="number"
                    min={required ? 1 : 0}
                    max={addon.maxQuantity ?? undefined}
                    value={locked ? 0 : quantity}
                    disabled={locked}
                    onChange={(e) =>
                      set({
                        addons: {
                          ...draft.addons,
                          [addon.id]: Math.min(addon.maxQuantity ?? Infinity, Math.max(required ? 1 : 0, Math.floor(Number(e.target.value) || 0))),
                        },
                      })
                    }
                    className="w-16 rounded-lg border border-field-line bg-white px-2 py-1.5 text-center text-sm text-ink tabular-nums disabled:bg-[#f3f6fa]"
                  />
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-muted">
            {experience ? `${experience.name} doesn’t offer add-ons.` : 'Choose an experience to see its add-ons.'}
          </p>
        ),
      )}

      <Notice
        tone={evaluation.availability.ok ? 'success' : 'warning'}
        title={evaluation.availability.ok ? 'Available' : 'Not available as it stands'}
      >
        {evaluation.availability.message}
        {evaluation.availability.notes.length > 0 && (
          <ul className="mt-1.5 grid gap-0.5">
            {evaluation.availability.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </Notice>
    </>
  )
}

/** @param {string} title @param {import('react').ReactNode} children */
function defaultSection(title, children) {
  return (
    <section key={title} className="grid gap-3">
      <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">{title}</h3>
      {children}
    </section>
  )
}
