import { formatMoney, money } from './money'
import { addDays, daysBetween, formatCalendarDate, weekdayOf } from './time'
import { BASIS } from './experiences'
import { WEEKDAYS, daysLabel } from './slots'
import { canStore } from '../api/source'

/**
 * Seasons and rate cards (PRD §11.3 Screens 14–15, SDD §5.5).
 *
 * A **season** is a named set of date ranges the whole catalog shares, so
 * moving the start of high season is one edit. Base seasons (high, shoulder,
 * low) never overlap each other; special periods (holidays, species seasons)
 * sit on top of them and win where they overlap.
 *
 * A **rate card** is a versioned, dated price list for one offering, or for a
 * tour type as the default its offerings share. Each **entry** is one rule:
 * which departures it covers (season, days, variant, how far ahead it was
 * booked, party size) and what it does to the price — set it outright, or
 * move the offering's base rate up or down by a percentage.
 *
 * How a departure's rate is found (SDD §5.5):
 *  1. A departure with its own price sells at it. Stop.
 *  2. Otherwise take the published card in force on the trip date — the
 *     offering's own, else the tour type's.
 *  3. Keep the entries whose selectors all match.
 *  4. The most specific wins: a variant beats a season, a season beats days of
 *     the week, days beat lead time, lead time beats party size. Between equals
 *     the narrower rule wins (a holiday over high season, "Saturday" over
 *     "weekends").
 *  5. No card, or no entry matches: the offering's base rate.
 *
 * Connected to the booking service, its own rules apply instead
 * (`apiPricing()`): a card is the one in force on the **booking** date, its
 * entries set prices (there are no percentages and no base rate), specificity
 * is a score — variant 16, season 8, weekdays 4, lead time 2, party 1 — with
 * the season's priority breaking a tie, and an entry whose season has been
 * archived matches every date (the API drops the window, not the entry).
 * Cards have no versions there: a new card is a copy.
 *
 * Publishing a card never touches a booking already made — each keeps the
 * price lines it was sold at.
 *
 * @typedef {import('./money').Money} Money
 * @typedef {{ from: string, to: string }} DateRange Inclusive local dates.
 * @typedef {{
 *   id: string, name: string, layer: 'base'|'overlay', tone: string, ranges: DateRange[], note: string,
 *   code: string | null, priority: number | null, status: string,
 * }} Season
 *
 * Connected to the booking service, a season is one date range with a
 * priority: where two cover the same day the higher wins, and two at the same
 * priority can't overlap. `layer` is then read from the priority (above 0 is
 * a special period). An archived season prices nothing.
 * @typedef {{ minDays: number, maxDays: number | null }} LeadBand Days between booking and departure.
 * @typedef {{ min: number, max: number | null }} PartyBand
 * @typedef {{ type: 'set', amount: Money, basis: string, minimumGuests: number | null, minimumAmount?: Money | null } | { type: 'adjust', percent: number }} EntryPrice
 * @typedef {{
 *   id: string, label: string,
 *   seasonId: string | null, days: number[] | null, variantId: string | null,
 *   lead: LeadBand | null, party: PartyBand | null,
 *   price: EntryPrice,
 * }} RateEntry
 * @typedef {{ kind: 'offering'|'experience', id: string }} CardScope
 * @typedef {{
 *   id: string, lineage: string, name: string, version: number,
 *   scope: CardScope, status: 'draft'|'published'|'superseded'|'archived',
 *   validFrom: string, validTo: string | null, entries: RateEntry[], note: string,
 *   createdAt: string, createdBy: string, publishedAt: string | null, publishedBy: string | null,
 *   updatedAt: string, audit: { id: string, at: string, actor: string, action: string, reason?: string }[],
 * }} RateCard
 */

export const SEASON_LAYERS = {
  base: { label: 'Base season', description: 'High, shoulder and low. They never overlap each other.' },
  overlay: { label: 'Special period', description: 'Holidays and species seasons. They sit on top of a base season and win where both apply.' },
}

/** Season colours on the year timeline, picked per season. */
export const SEASON_TONES = {
  amber: { label: 'Amber', bar: 'bg-[#f2b84b]', soft: 'bg-[#fdf1d6] text-[#7a5410]' },
  coral: { label: 'Coral', bar: 'bg-[#ec8a6f]', soft: 'bg-[#fde6df] text-[#8a3a22]' },
  sea: { label: 'Sea', bar: 'bg-[#5fb3c7]', soft: 'bg-[#dff1f5] text-[#1f5d6c]' },
  sky: { label: 'Sky', bar: 'bg-[#7ea6e8]', soft: 'bg-[#e4edfc] text-[#2d5a92]' },
  violet: { label: 'Violet', bar: 'bg-[#a78bdb]', soft: 'bg-[#eee7fa] text-[#53398a]' },
  sage: { label: 'Sage', bar: 'bg-[#8fbf8f]', soft: 'bg-[#e5f2e5] text-[#2f5f2f]' },
}

export const CARD_STATUS = {
  draft: { label: 'Draft', description: 'Being edited. Nothing sells at it until it is published.' },
  published: { label: 'Published', description: 'In force for departures in its dates.' },
  superseded: { label: 'Superseded', description: 'Replaced by a newer version. Bookings made under it keep their prices.' },
  archived: { label: 'Archived', description: 'Withdrawn. Its offerings fall back to the next card or their base rate.' },
}

/**
 * The selector ladder, most specific first (SDD §5.5 step 4). The screen
 * draws it so "most specific wins" is something an operator can see.
 */
export const SPECIFICITY = [
  { key: 'variant', label: 'Variant', example: 'Afternoon, 6 hours' },
  { key: 'season', label: 'Season', example: 'High season, Holidays' },
  { key: 'days', label: 'Days of the week', example: 'Weekends, Friday' },
  { key: 'lead', label: 'Booking lead time', example: 'Booked 0–2 days ahead' },
  { key: 'party', label: 'Party size', example: '10 or more guests' },
]

/** Whether prices follow the booking service's rules — connected — rather than the sample workspace's. */
export const apiPricing = () => !canStore('cardVersions')

/** "Half-day rates 2026 v2", or just the name where cards have no versions. @param {Pick<RateCard, 'name' | 'version'>} c */
export const cardLabel = (c) => (apiPricing() ? c.name : `${c.name} v${c.version}`)

/** What a card's dates are dates of: departures here, bookings on the booking service. */
export const cardWindowNoun = () => (apiPricing() ? 'bookings' : 'departures')

/* ---------------------------------------------------------------------------
   Seasons
--------------------------------------------------------------------------- */

/** @param {Pick<Season, 'ranges'> & { status?: string }} season @param {string} date */
export const inRanges = (season, date) => season.status !== 'archived' && season.ranges.some((r) => date >= r.from && date <= r.to)

/**
 * The seasons a date falls in: its base season, and any special periods.
 *
 * @param {Season[]} seasons
 * @param {string} date
 */
export function seasonsOn(seasons, date) {
  const hits = seasons.filter((x) => inRanges(x, date))
  return { base: hits.find((x) => x.layer === 'base') ?? null, overlays: hits.filter((x) => x.layer === 'overlay') }
}

/** "Feb 1 – Apr 30, 2026" @param {DateRange} r */
export function rangeLabel(r) {
  const sameYear = r.from.slice(0, 4) === r.to.slice(0, 4)
  return sameYear
    ? `${formatCalendarDate(r.from, 'short')} – ${formatCalendarDate(r.to, 'short')}, ${r.to.slice(0, 4)}`
    : `${formatCalendarDate(r.from, 'medium')} – ${formatCalendarDate(r.to, 'medium')}`
}

/** Days covered, counting both ends. @param {DateRange} r */
export const rangeDays = (r) => daysBetween(r.from, r.to) + 1

/**
 * Why a season can't be saved alongside the others, or null (SDD §5.12, PRD
 * Screen 14 "overlap validation"): every range runs forwards, no range repeats
 * a day of another in the same season, and no base season shares a day with
 * another base season. With a priority (connected), it's the API's rule
 * instead: no active season at the same priority shares a day with it.
 *
 * @param {Season[]} seasons The library as it stands.
 * @param {Pick<Season, 'id' | 'name' | 'layer' | 'ranges'> & Partial<Pick<Season, 'code' | 'priority' | 'status'>>} draft
 */
export function seasonProblem(seasons, draft) {
  if (!draft.name.trim()) return 'Give the season a name operators will recognise.'
  if (draft.name.trim().length > 255) return 'Keep the name under 255 characters.'
  if (seasons.some((x) => x.id !== draft.id && x.status !== 'archived' && x.name.trim().toLowerCase() === draft.name.trim().toLowerCase())) {
    return `There is already a season called “${draft.name.trim()}”.`
  }
  const code = draft.code?.trim()
  if (code && code.length > 64) return 'Keep the code under 64 characters.'
  if (code && seasons.some((x) => x.id !== draft.id && x.code?.trim().toLowerCase() === code.toLowerCase())) return `Another season already has the code ${code}.`
  if (!draft.ranges.length) return 'Add at least one date range.'
  for (const r of draft.ranges) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.from) || !/^\d{4}-\d{2}-\d{2}$/.test(r.to)) return 'Every range needs a start and an end date.'
    if (r.to < r.from) return `${rangeLabel({ from: r.to, to: r.from })} runs backwards — the end is before the start.`
    if (draft.ranges.length > 1 && rangeDays(r) > 366) return 'A range can be a year at most. Add one range per year instead.'
  }
  if (draft.priority !== null && draft.priority !== undefined) {
    if (!Number.isInteger(draft.priority)) return 'The priority is a whole number.'
    if (draft.status === 'archived') return null
    const [r] = draft.ranges
    const other = seasons.find((x) => x.id !== draft.id && x.status !== 'archived' && x.priority === draft.priority && x.ranges.some((o) => r.from <= o.to && o.from <= r.to))
    if (other) {
      const clash = other.ranges.find((o) => r.from <= o.to && o.from <= r.to) ?? r
      const from = r.from > clash.from ? r.from : clash.from
      const to = r.to < clash.to ? r.to : clash.to
      return `${other.name} already covers ${rangeLabel({ from, to })} at priority ${draft.priority}. Seasons at the same priority can’t overlap — shorten one, or give this a higher priority so it wins.`
    }
    return null
  }
  const sorted = [...draft.ranges].sort((a, b) => a.from.localeCompare(b.from))
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].from <= sorted[i - 1].to) return `${rangeLabel(sorted[i - 1])} and ${rangeLabel(sorted[i])} overlap. Merge them into one range.`
  }
  if (draft.layer === 'base') {
    for (const other of seasons.filter((x) => x.id !== draft.id && x.layer === 'base' && x.status !== 'archived')) {
      for (const r of draft.ranges) {
        const clash = other.ranges.find((o) => r.from <= o.to && o.from <= r.to)
        if (clash) {
          const from = r.from > clash.from ? r.from : clash.from
          const to = r.to < clash.to ? r.to : clash.to
          return `${other.name} already covers ${rangeLabel({ from, to })}. Base seasons can’t overlap — shorten one of them, or make this a special period.`
        }
      }
    }
  }
  return null
}

/**
 * Rate-card entries that name a season — the "used by" list, and the reason
 * a season in use can't be deleted.
 *
 * @param {RateCard[]} cards
 * @param {string} seasonId
 */
export function seasonUsage(cards, seasonId) {
  return cards
    .filter((c) => c.status === 'draft' || c.status === 'published')
    .map((card) => ({ card, entries: card.entries.filter((e) => e.seasonId === seasonId) }))
    .filter((u) => u.entries.length)
}

/* ---------------------------------------------------------------------------
   Words
--------------------------------------------------------------------------- */

/** "Fridays" for one day, else the usual "Weekends", "Mon–Thu". @param {number[]} days */
export function ruleDays(days) {
  if (days.length === 1) return `${WEEKDAYS.find((d) => d.value === days[0])?.long ?? 'That day'}s`
  return daysLabel(days)
}

/** "Booked 0–2 days ahead", "Booked 90+ days ahead". @param {LeadBand} b */
export function leadLabel(b) {
  if (b.maxDays === null) return `Booked ${b.minDays}+ days ahead`
  if (b.minDays === 0) return b.maxDays === 0 ? 'Booked on the day' : `Booked within ${b.maxDays} day${b.maxDays === 1 ? '' : 's'}`
  return `Booked ${b.minDays}–${b.maxDays} days ahead`
}

/** "10+ guests", "2–4 guests", "Up to 6 guests". @param {PartyBand} b */
export function partyLabel(b) {
  if (b.max === null) return `${b.min}+ guests`
  if (b.min <= 1) return `Up to ${b.max} guests`
  return b.min === b.max ? `${b.min} guests` : `${b.min}–${b.max} guests`
}

/**
 * What an entry covers and what it does, in words: "High season · Weekends"
 * and "+30% on the base rate" or "$2,450 per charter".
 *
 * @param {{ seasons: Season[] }} lib
 * @param {RateEntry} entry
 * @param {{ variants: { id: string, label: string }[], basis: string } | null} experience
 */
export function describeEntry(lib, entry, experience) {
  const parts = []
  if (entry.variantId) parts.push(experience?.variants.find((v) => v.id === entry.variantId)?.label ?? 'A removed variant')
  if (entry.seasonId) parts.push(lib.seasons.find((x) => x.id === entry.seasonId)?.name ?? 'A removed season')
  if (entry.days) parts.push(ruleDays(entry.days))
  if (entry.lead) parts.push(leadLabel(entry.lead))
  if (entry.party) parts.push(partyLabel(entry.party))
  return { covers: parts.length ? parts.join(' · ') : 'Every departure', price: priceLabel(entry.price) }
}

/** @param {EntryPrice} price */
export function priceLabel(price) {
  if (price.type === 'adjust') {
    if (!price.percent) return 'The base rate'
    return `${price.percent > 0 ? '+' : '−'}${Math.abs(price.percent)}% on the base rate`
  }
  const suffix = BASIS[/** @type {keyof typeof BASIS} */ (price.basis)]?.suffix ?? ''
  const minimum =
    price.basis !== 'per_person_min'
      ? ''
      : price.minimumAmount
        ? ` (${formatMoney(price.minimumAmount)} minimum)`
        : price.minimumGuests
          ? ` (${price.minimumGuests} minimum)`
          : ''
  return `${formatMoney(price.amount)} ${suffix}${minimum}`.trim()
}

/** "Jan 1 – Dec 31, 2026", "From Jan 1, 2027". @param {Pick<RateCard, 'validFrom' | 'validTo'>} c */
export function validityLabel(c) {
  if (!c.validTo) return `From ${formatCalendarDate(c.validFrom, 'medium')}`
  return rangeLabel({ from: c.validFrom, to: c.validTo })
}

/**
 * Which offerings a card prices: the one it's set on, or every offering of
 * the tour type that doesn't have its own card in force.
 *
 * @param {{ offerings: { id: string, experienceId: string, status: string }[], rateCards: RateCard[] }} s
 * @param {RateCard} card
 */
export function cardOfferings(s, card) {
  if (card.scope.kind === 'offering') return s.offerings.filter((o) => o.id === card.scope.id)
  return s.offerings.filter((o) => o.experienceId === card.scope.id && o.status !== 'retired')
}

/* ---------------------------------------------------------------------------
   Resolution
--------------------------------------------------------------------------- */

/**
 * The published card in force for an offering on a date — its own first,
 * then its tour type's, and of those the one that started latest. The date is
 * the departure's here, the booking's on the booking service (`cardDate`).
 *
 * @param {RateCard[]} cards
 * @param {{ id: string, experienceId: string }} offering
 * @param {string} date
 */
export function cardInForce(cards, offering, date) {
  const live = (/** @type {RateCard} */ c) => c.status === 'published' && c.validFrom <= date && (!c.validTo || date <= c.validTo)
  const latest = (/** @type {RateCard[]} */ list) => [...list].sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? null
  return (
    latest(cards.filter((c) => live(c) && c.scope.kind === 'offering' && c.scope.id === offering.id)) ??
    latest(cards.filter((c) => live(c) && c.scope.kind === 'experience' && c.scope.id === offering.experienceId))
  )
}

/** The date that picks the card: the departure's, or — on the booking service — the booking's. @param {string} departureDate @param {string} bookedOn */
export const cardDate = (departureDate, bookedOn) => (apiPricing() ? bookedOn : departureDate)

/**
 * Does an entry cover this departure? When it doesn't, say which selector
 * failed — the preview shows it beside the entry.
 *
 * @param {Season[]} seasons
 * @param {RateEntry} entry
 * @param {{ date: string, variantId: string | null, leadDays: number, guests: number }} trip
 * @returns {string | null} null when it matches.
 */
export function entryMiss(seasons, entry, trip) {
  if (entry.variantId && entry.variantId !== trip.variantId) return 'Another variant'
  if (entry.seasonId) {
    const season = seasons.find((x) => x.id === entry.seasonId)
    // The booking service drops an archived season's window and keeps the entry, so it matches every date.
    const unbounded = apiPricing() && season?.status === 'archived'
    if (!unbounded && (!season || !inRanges(season, trip.date))) return `Not in ${season?.name ?? 'that season'}`
  }
  if (entry.days && !entry.days.includes(weekdayOf(trip.date))) return `Not on ${ruleDays(entry.days).replace(/^Weekdays$/, 'a weekday').replace(/^Weekends$/, 'a weekend')}`
  if (entry.lead && (trip.leadDays < entry.lead.minDays || (entry.lead.maxDays !== null && trip.leadDays > entry.lead.maxDays))) {
    return `Booked ${trip.leadDays} day${trip.leadDays === 1 ? '' : 's'} ahead`
  }
  if (entry.party && (trip.guests < entry.party.min || (entry.party.max !== null && trip.guests > entry.party.max))) {
    return `${trip.guests} guest${trip.guests === 1 ? '' : 's'}`
  }
  return null
}

/**
 * How specific an entry is, as a tuple compared left to right: the selector
 * ladder first, then — between rules on the same rung — the narrower one.
 *
 * @param {Season[]} seasons
 * @param {RateEntry} entry
 */
export function specificity(seasons, entry) {
  const season = entry.seasonId ? seasons.find((x) => x.id === entry.seasonId) : null
  if (apiPricing()) {
    const score = (entry.variantId ? 16 : 0) + (entry.seasonId ? 8 : 0) + (entry.days ? 4 : 0) + (entry.lead ? 2 : 0) + (entry.party ? 1 : 0)
    return [score, season && season.status !== 'archived' ? (season.priority ?? 0) : 0]
  }
  return [
    entry.variantId ? 1 : 0,
    entry.seasonId ? (season?.layer === 'overlay' ? 2 : 1) : 0,
    entry.days ? 1 : 0,
    entry.lead ? 1 : 0,
    entry.party ? 1 : 0,
    // Narrower wins among equals.
    entry.seasonId ? -(season?.ranges.reduce((n, r) => n + rangeDays(r), 0) ?? 0) : 0,
    entry.days ? -entry.days.length : 0,
    entry.lead ? -((entry.lead.maxDays ?? 3650) - entry.lead.minDays) : 0,
    entry.party ? -((entry.party.max ?? 1000) - entry.party.min) : 0,
  ]
}

/** @param {number[]} a @param {number[]} b */
const compare = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i]
  return 0
}

/**
 * The rate a departure sells at, and why.
 *
 * `rate` is the unit amount on `basis` before the variant's modifier; when the
 * winning entry adjusts the base rather than setting a price, `adjust` carries
 * the percentage so the price lines can show it as its own modifier line.
 *
 * @param {{ seasons: Season[], rateCards: RateCard[] }} lib
 * @param {{
 *   offering: { id: string, experienceId: string },
 *   experience: { basis: string, minimumGuests?: number | null, variants: { id: string }[] },
 *   base: Money | null,
 *   slotPrice?: Money | null,
 *   date: string,
 *   bookedOn?: string,
 *   variantId: string | null,
 *   leadDays: number,
 *   guests: number,
 * }} input `bookedOn` picks the card on the booking service; it defaults to the departure date.
 */
export function resolveRate(lib, { offering, experience, base, slotPrice = null, date, bookedOn = date, variantId, leadDays, guests }) {
  const variant = experience.variants.find((v) => v.id === variantId)?.id ?? experience.variants[0]?.id ?? null
  const plain = { basis: experience.basis, minimumGuests: experience.minimumGuests ?? null }
  const trip = { date, variantId: variant, leadDays: Math.max(0, leadDays), guests }

  if (slotPrice) {
    return { ...plain, rate: slotPrice, base, source: /** @type {const} */ ('slot'), card: null, entry: null, adjust: null, ownVariantRate: true, candidates: [] }
  }

  const card = cardInForce(lib.rateCards, offering, cardDate(date, bookedOn))
  const candidates = (card?.entries ?? []).map((entry) => ({ entry, miss: entryMiss(lib.seasons, entry, trip) }))
  const winner = candidates
    .filter((c) => !c.miss)
    .sort((a, b) => compare(specificity(lib.seasons, a.entry), specificity(lib.seasons, b.entry)))[0]?.entry ?? null

  if (!winner) {
    return { ...plain, rate: base, base, source: /** @type {const} */ ('base'), card, entry: null, adjust: null, ownVariantRate: false, candidates }
  }
  if (winner.price.type === 'adjust') {
    const rate = base ? money(Math.round(base.amount_cents * (1 + winner.price.percent / 100)), base.currency) : null
    return {
      ...plain,
      rate,
      base,
      source: /** @type {const} */ ('entry'),
      card,
      entry: winner,
      adjust: { percent: winner.price.percent },
      ownVariantRate: Boolean(winner.variantId),
      candidates,
    }
  }
  return {
    basis: winner.price.basis,
    minimumGuests: winner.price.minimumGuests,
    minimumAmount: winner.price.minimumAmount ?? null,
    rate: winner.price.amount,
    base,
    source: /** @type {const} */ ('entry'),
    card,
    entry: winner,
    adjust: null,
    ownVariantRate: Boolean(winner.variantId),
    candidates,
  }
}

/**
 * What one departure sells at for a party booking today, before add-ons,
 * fees and tax — the calendar's price. A departure's own price replaces the
 * rate card for that departure only (SDD §5.5 step 1), so `overrides` keeps
 * what the card would have charged.
 *
 * @param {{ seasons: Season[], rateCards: RateCard[] }} lib
 * @param {{
 *   slot: { priceOverride?: Money | null, variantId: string | null },
 *   offering: { id: string, experienceId: string, price: { amount: Money | null }, experience: { basis: string, minimumGuests?: number | null, variants: { id: string, priceModifierPercent?: number }[] } },
 *   date: string,
 *   today: string,
 * }} input
 */
export function departureRate(lib, { slot, offering, date, today }) {
  const x = offering.experience
  const r = resolveRate(lib, { offering, experience: x, base: offering.price.amount, date, bookedOn: today, variantId: slot.variantId, leadDays: leadDaysFor(today, date), guests: 1 })
  const variant = x.variants.find((v) => v.id === slot.variantId) ?? x.variants[0] ?? null
  const modifier = !r.ownVariantRate ? (variant?.priceModifierPercent ?? 0) : 0
  const card = r.rate ? money(Math.round(r.rate.amount_cents * (1 + modifier / 100)), r.rate.currency) : null
  const unit = { basis: r.basis, minimumGuests: r.minimumGuests, minimumAmount: 'minimumAmount' in r ? r.minimumAmount : null }
  const from = !r.card
    ? 'the offering’s base rate'
    : r.entry
      ? `${r.entry.label || describeEntry(lib, r.entry, x).covers} · ${cardLabel(r.card)}`
      : `${cardLabel(r.card)} · base rate`
  if (slot.priceOverride) return { amount: slot.priceOverride, unit: { basis: x.basis, minimumGuests: x.minimumGuests ?? null }, source: /** @type {const} */ ('slot'), overrides: card, overridesUnit: unit, from }
  return { amount: card, unit, source: r.source, overrides: null, overridesUnit: unit, from }
}

/**
 * Days between booking and departure, for lead-time bands.
 *
 * @param {string} bookedOn
 * @param {string} departureDate
 */
export const leadDaysFor = (bookedOn, departureDate) => Math.max(0, daysBetween(bookedOn, departureDate))

/* ---------------------------------------------------------------------------
   Editing
--------------------------------------------------------------------------- */

/** Two entries with the same selectors would make resolution ambiguous (SDD §5.5 unique constraint). @param {RateEntry} e */
export const selectorKey = (e) =>
  JSON.stringify([
    e.variantId,
    e.seasonId,
    e.days ? [...e.days].sort() : null,
    e.lead ? [e.lead.minDays, e.lead.maxDays] : null,
    e.party ? [e.party.min, e.party.max] : null,
  ])

/**
 * Why an entry can't be saved, or null (SDD §5.12 "Rate card entry").
 *
 * @param {{ seasons: Season[] }} lib
 * @param {RateEntry[]} entries The card's other entries.
 * @param {RateEntry} entry
 * @param {{ variants: { id: string }[] } | null} experience
 */
export function entryProblem(lib, entries, entry, experience) {
  if (entry.seasonId && !lib.seasons.some((x) => x.id === entry.seasonId)) return 'Choose a season from the seasons list.'
  if (entry.days && !entry.days.length) return 'Pick at least one day, or cover every day.'
  if (entry.variantId && experience && !experience.variants.some((v) => v.id === entry.variantId)) return 'Choose one of the tour type’s variants.'
  if (entry.lead) {
    const { minDays, maxDays } = entry.lead
    if (!Number.isInteger(minDays) || minDays < 0 || (maxDays !== null && (!Number.isInteger(maxDays) || maxDays < minDays))) {
      return 'Lead time runs from a whole number of days to the same or more.'
    }
  }
  if (entry.party) {
    const { min, max } = entry.party
    if (!Number.isInteger(min) || min < 1 || (max !== null && (!Number.isInteger(max) || max < min))) return 'Party size runs from 1 guest to the same or more.'
  }
  if (entry.price.type === 'set') {
    if (!(entry.price.amount.amount_cents > 0)) return 'Enter a price above zero.'
    if (!BASIS[/** @type {keyof typeof BASIS} */ (entry.price.basis)]) return 'Choose how the price is charged.'
    if (entry.price.basis === 'per_person_min') {
      // The booking service floors the charge at an amount; the sample workspace at a number of guests.
      if (apiPricing() ? !(entry.price.minimumAmount && entry.price.minimumAmount.amount_cents > 0) : !(entry.price.minimumGuests && entry.price.minimumGuests >= 2)) {
        return apiPricing() ? 'Set the minimum charge.' : 'Set the minimum number of guests billed — at least 2.'
      }
    }
  } else if (apiPricing()) {
    return 'The booking service’s rules set a price — they can’t move a base rate by a percentage.'
  } else if (!Number.isFinite(entry.price.percent) || entry.price.percent <= -100 || entry.price.percent > 500) {
    return 'An adjustment is between −99% and +500%.'
  }
  const key = selectorKey(entry)
  const twin = entries.find((e) => e.id !== entry.id && selectorKey(e) === key)
  if (twin) return `“${twin.label || 'Another entry'}” already covers exactly these departures. Change one of them, or edit that one.`
  if ((entry.label ?? '').length > 255) return 'Keep the name under 255 characters.'
  return null
}

/**
 * Why a card can't be published, or null: valid dates, entries that each
 * pass, and no other published card for the same offering or tour type on
 * the same dates — except the version this one replaces.
 *
 * @param {{ seasons: Season[], rateCards: RateCard[] }} lib
 * @param {RateCard} card
 * @param {{ variants: { id: string }[] } | null} experience
 */
export function publishProblem(lib, card, experience) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(card.validFrom)) return 'Set the first departure date this card prices.'
  if (card.validTo && card.validTo < card.validFrom) return 'The card ends before it starts.'
  // The booking service won't publish a card no departure could be priced from.
  if (apiPricing() && !card.entries.length) return 'Add at least one rule — a card with none would leave every departure without a price.'
  for (const entry of card.entries) {
    const problem = entryProblem(lib, card.entries, entry, experience)
    if (problem) return `${entry.label || 'An entry'}: ${problem}`
  }
  const clash = lib.rateCards.find(
    (c) =>
      c.id !== card.id &&
      c.lineage !== card.lineage &&
      c.status === 'published' &&
      c.scope.kind === card.scope.kind &&
      c.scope.id === card.scope.id &&
      c.validFrom <= (card.validTo ?? '9999-12-31') &&
      card.validFrom <= (c.validTo ?? '9999-12-31'),
  )
  if (clash) {
    return `${cardLabel(clash)} already prices ${validityLabel(clash).replace(/^From /, `${cardWindowNoun()} from `)}. Only one card can be in force on a date — end that one the day before ${formatCalendarDate(card.validFrom, 'medium')}, or start this one later.`
  }
  return null
}

/**
 * The day before a date, for "end the old card the day before".
 *
 * @param {string} date
 */
export const dayBefore = (date) => addDays(date, -1)

/**
 * Plain words for what a published card's publication changes — shown in the
 * publish dialog.
 *
 * @param {{ seasons: Season[], rateCards: RateCard[], offerings: { id: string, experienceId: string, status: string }[] }} s
 * @param {RateCard} card
 */
export function publishEffect(s, card) {
  const previous = s.rateCards.find((c) => c.lineage === card.lineage && c.status === 'published' && c.id !== card.id)
  const covered = cardOfferings(s, card).filter((o) => o.status === 'active')
  const overridden =
    card.scope.kind === 'experience'
      ? covered.filter((o) => s.rateCards.some((c) => c.status === 'published' && c.scope.kind === 'offering' && c.scope.id === o.id))
      : []
  return { previous, covered, overridden }
}

