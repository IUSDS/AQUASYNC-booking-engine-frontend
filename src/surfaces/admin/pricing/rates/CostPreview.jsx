import { useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Field, Input, Select } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { Icon } from '../../../../ui/Icon'
import { PriceBreakdown } from '../../../../components/PriceBreakdown'
import { formatMoney } from '../../../../domain/money'
import { addDays, daysBetween, formatCalendarDate, weekdayOf } from '../../../../domain/time'
import { tripAddons, tripMinutes, variantFor } from '../../../../domain/experiences'
import { quoteTrip, rateSourceLabel } from '../../../../domain/quote'
import { apiPricing, describeEntry, seasonsOn, validityLabel } from '../../../../domain/rates'
import { cx } from '../../../../lib/cx'

/**
 * "What would this cost?" (PRD Screen 15): pick an offering, a date, a party
 * and when it's booked, and see the price checkout would charge — with the
 * card in force, the rule that won, and why each other rule didn't. A strip of
 * sample dates shows the same trip across the year, so a season or a weekend
 * rule can be checked before it's published.
 *
 * With `card`, the preview prices from that card — a draft included, as edited
 * — for dates it covers.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   offerings: import('../../../../domain/offerings').Offering[],
 *   card?: import('../../../../domain/rates').RateCard | null,
 *   title?: string,
 *   sub?: string,
 * }} props
 */
export function CostPreview({ state, offerings, card = null, title = 'What would this cost?', sub }) {
  const today = state.workspace.today
  const [offeringId, setOfferingId] = useState(() => offerings.find((o) => o.status === 'active')?.id ?? offerings[0]?.id ?? '')
  const [date, setDate] = useState(() => (card && card.validFrom > today ? nextWeekday(card.validFrom, 6) : nextWeekday(addDays(today, 1), 6)))
  const [guests, setGuests] = useState('6')
  const [variantId, setVariantId] = useState(/** @type {string | null} */ (null))
  const [bookedOn, setBookedOn] = useState(today)
  const [code, setCode] = useState('')

  const offering = offerings.find((o) => o.id === offeringId) ?? offerings[0] ?? null
  if (!offering) {
    return (
      <Panel>
        <PanelHead title={title} />
        <PanelBody className="text-[13px] text-muted">No offering sells under this yet, so there’s nothing to price.</PanelBody>
      </Panel>
    )
  }
  const x = offering.experience
  const variant = variantFor(x, variantId)
  const count = Math.max(1, Math.min(offering.party.max || 1, Math.floor(Number(guests) || 1)))
  const lib = card ? { ...state, rateCards: state.rateCards.map((c) => (c.id === card.id ? card : c)) } : state
  // A card being previewed prices every sample; here only for the departures it covers, on the booking service whatever the date.
  const covers = (/** @type {string} */ d) => !card || apiPricing() || (d >= card.validFrom && (!card.validTo || d <= card.validTo))

  const price = (/** @type {string} */ d) =>
    quoteTrip(lib, {
      offeringId: offering.id,
      experience: x,
      base: offering.price.amount,
      variant,
      durationMinutes: tripMinutes(x, variant?.id ?? null),
      date: d,
      bookedOn: bookedOn > d ? d : bookedOn,
      guests: count,
      addons: tripAddons(state, x, []).map((a) => ({ addon: a.addon, quantity: a.quantity })),
      today,
      discountCode: code,
      pin: card && covers(d) ? { cardId: card.id } : null,
    })

  const q = date ? price(date) : null
  const r = q?.why.resolution
  const samples = sampleDates(state, card && card.validFrom > today ? card.validFrom : today).map((s) => ({ ...s, q: price(s.date) }))
  const lead = date ? Math.max(0, daysBetween(bookedOn > date ? date : bookedOn, date)) : 0

  return (
    <Panel>
      <PanelHead title={title} sub={sub ?? 'Priced exactly as checkout would — before you publish anything.'} />
      <PanelBody className="max-[600px]:px-4">
        <div className="grid grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] gap-3 max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1">
          <Field label="Offering">
            <Select
              value={offering.id}
              onChange={(e) => {
                setOfferingId(e.target.value)
                setVariantId(null)
              }}
            >
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.status !== 'active' ? ` (${o.status})` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Departure date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Guests" hint={`Up to ${offering.party.max}`}>
            <Input type="number" inputMode="numeric" min={1} max={offering.party.max} value={guests} onChange={(e) => setGuests(e.target.value)} />
          </Field>
          <Field label="Booked on" hint={`${lead} day${lead === 1 ? '' : 's'} ahead`}>
            <Input type="date" value={bookedOn} max={date || undefined} onChange={(e) => setBookedOn(e.target.value)} />
          </Field>
          {x.variants.length > 0 && (
            <Field label="Variant">
              <Select value={variant?.id ?? ''} onChange={(e) => setVariantId(e.target.value)}>
                {x.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Discount code" hint="Optional">
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="WEEKDAY10" autoCapitalize="characters" />
          </Field>
        </div>

        {card && date && !covers(date) && (
          <Notice tone="warning" className="mt-4" title={`${card.name} doesn’t cover ${formatCalendarDate(date, 'medium')}`}>
            It prices departures {validityLabel(card).replace(/^From /, 'from ')}. The price below is what’s in force on that date instead.
          </Notice>
        )}

        {q && r ? (
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1">
            <div className="rounded-2xl bg-[#f6f8fb] p-5">
              <PriceBreakdown
                lines={q.lines}
                total={q.total}
                caption={`${formatCalendarDate(date, 'weekday')} · ${count} guest${count === 1 ? '' : 's'}${variant ? ` · ${variant.label}` : ''}, booked ${lead} day${lead === 1 ? '' : 's'} ahead.`}
              />
            </div>
            <WhyThisPrice state={state} q={q} experience={x} date={date} />
          </div>
        ) : (
          <p className="mt-5 text-[13px] text-muted">
            {apiPricing()
              ? `No card in force prices ${offering.name} for this booking — publish one, or add a rule that covers it.`
              : `${offering.name} has no base rate, so there’s nothing to price. Set one on the offering or its tour type.`}
          </p>
        )}

        {q && (
          <div className="mt-6">
            <h3 className="mb-2 text-[13px] font-semibold text-ink-soft">Across the year</h3>
            <div className="grid grid-cols-4 gap-2 max-[900px]:grid-cols-2">
              {samples.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setDate(s.date)}
                  aria-pressed={s.date === date}
                  className={cx(
                    'rounded-2xl border px-3.5 py-3 text-left transition-colors',
                    s.date === date ? 'border-accent bg-accent-wash/60 ring-2 ring-accent/15' : 'border-field-line bg-white/70 hover:bg-white',
                  )}
                >
                  <span className="block text-[11px] font-semibold tracking-[0.6px] text-muted uppercase">{s.label}</span>
                  <span className="mt-0.5 block text-xs text-ink-soft">{formatCalendarDate(s.date, 'weekday')}</span>
                  <span className="mt-2 block font-display text-[19px] leading-none tabular-nums">{s.q ? formatMoney(s.q.total) : '—'}</span>
                  <span className="mt-1.5 block truncate text-xs text-muted">{s.q?.why.resolution.entry?.label ?? (s.q?.rate.source === 'slot' ? 'Own price' : 'Base rate')}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}

/**
 * The reasoning behind a price: card, winning rule, the rules that matched
 * but lost, the ones that didn't apply and why, and what happened to a code.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   q: NonNullable<ReturnType<typeof quoteTrip>>,
 *   experience: import('../../../../domain/experiences').Experience,
 *   date: string,
 * }} props
 */
function WhyThisPrice({ state, q, experience, date }) {
  const r = q.why.resolution
  const on = seasonsOn(state.seasons, date)
  const seasons = [on.base, ...on.overlays].filter(Boolean).map((x) => x?.name)
  const matched = r.candidates.filter((c) => !c.miss && c.entry.id !== r.entry?.id)
  const missed = r.candidates.filter((c) => c.miss)
  const d = q.why.discounts
  return (
    <section aria-label="Why this price" className="grid gap-4 text-[13px]">
      <div>
        <p className="text-xs text-muted">Where the rate comes from</p>
        <p className="mt-1 font-medium text-ink">{rateSourceLabel(q.rate)}</p>
        <p className="mt-0.5 text-xs text-muted">
          {seasons.length ? `${formatCalendarDate(date, 'medium')} is in ${seasons.join(' and ')}` : `${formatCalendarDate(date, 'medium')} isn’t in any season`} · booked {q.why.leadDays} day
          {q.why.leadDays === 1 ? '' : 's'} ahead
        </p>
      </div>

      {r.card && (
        <ul className="grid gap-1.5">
          {r.entry && (
            <Rule tone="win" title={r.entry.label} detail={`${describeEntry(state, r.entry, experience).covers} · ${describeEntry(state, r.entry, experience).price}`} tag="Wins" />
          )}
          {matched.map((c) => (
            <Rule key={c.entry.id} tone="lost" title={c.entry.label} detail={describeEntry(state, c.entry, experience).covers} tag="Matches, less specific" />
          ))}
          {missed.map((c) => (
            <Rule key={c.entry.id} tone="miss" title={c.entry.label} detail={c.miss ?? ''} tag="Doesn’t apply" />
          ))}
          {!r.entry && <Rule tone="miss" title="No rule matched" detail="So the offering’s base rate applies." tag="Base rate" />}
        </ul>
      )}

      {(d.applied.length > 0 || d.skipped.length > 0 || d.codeProblem) && (
        <div className="rounded-xl bg-white/70 px-3.5 py-3 ring-1 ring-line-soft">
          <p className="text-xs text-muted">Discounts</p>
          {d.applied.map((x) => (
            <p key={x.id} className="mt-1 text-ink-soft">
              <Icon name="check" size={14} className="mr-1 inline text-[#2f7a55]" />
              {x.code ?? x.name} applied{x.code ? '' : ' automatically'}
            </p>
          ))}
          {d.skipped.map((x) => (
            <p key={x.id} className="mt-1 text-muted">
              {x.code ?? x.name} also qualifies, but doesn’t combine — the larger saving applies.
            </p>
          ))}
          {d.codeProblem && <p className="mt-1 text-status-critical-fg">{d.codeProblem}</p>}
        </div>
      )}
    </section>
  )
}

/** @param {{ tone: 'win'|'lost'|'miss', title: string, detail: string, tag: string }} props */
function Rule({ tone, title, detail, tag }) {
  return (
    <li
      className={cx(
        'flex items-start justify-between gap-3 rounded-xl px-3.5 py-2.5',
        tone === 'win' ? 'bg-accent-wash/70 ring-1 ring-accent/25' : tone === 'lost' ? 'bg-white/70 ring-1 ring-line-soft' : 'bg-transparent ring-1 ring-line-soft/70',
      )}
    >
      <span className="min-w-0">
        <span className={cx('block font-medium', tone === 'miss' ? 'text-muted' : 'text-ink')}>{title}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
      <span className={cx('shrink-0 text-[11px] font-semibold', tone === 'win' ? 'text-accent' : 'text-muted')}>{tag}</span>
    </li>
  )
}

/** The first `weekday` (0 = Sunday) on or after `from`. @param {string} from @param {number} weekday */
function nextWeekday(from, weekday) {
  return addDays(from, (weekday - weekdayOf(from) + 7) % 7)
}

/**
 * Sample dates that show a year's shape: the first weekday and weekend of
 * each base season ahead, and the first day of each special period — from
 * today, or from the card's first date when it starts later.
 *
 * @param {import('../../../../api/store').WorkspaceState} state
 * @param {string} from
 */
function sampleDates(state, from) {
  const until = addDays(from, 400)
  /** @type {{ key: string, label: string, date: string }[]} */
  const out = []
  for (const season of state.seasons) {
    const range = season.ranges.find((r) => r.to >= from && r.from <= until)
    if (!range) continue
    const start = range.from > from ? range.from : from
    if (season.layer === 'overlay') {
      out.push({ key: season.id, label: season.name, date: start })
      continue
    }
    for (const [weekday, word] of /** @type {const} */ ([[3, 'weekday'], [6, 'weekend']])) {
      const date = nextWeekday(start, weekday)
      if (date <= range.to) out.push({ key: `${season.id}-${word}`, label: `${season.name} ${word}`, date })
    }
  }
  if (!out.length) out.push({ key: 'weekday', label: 'Weekday', date: nextWeekday(from, 3) }, { key: 'weekend', label: 'Weekend', date: nextWeekday(from, 6) })
  const seen = new Set()
  return out
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((x) => !seen.has(x.date) && seen.add(x.date))
    .slice(0, 8)
}
