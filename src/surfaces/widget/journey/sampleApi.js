import { getState } from '../../../api/store'
import { priceTrip } from '../../../api/bookings'
import { checkAvailability, lookup, termsFor } from '../../../domain/bookings'
import { isOnline } from '../../../domain/embeds'
import { permittedAddons } from '../../../domain/experiences'
import { paymentSchedule } from '../../../domain/pricing'
import { describeCancellation, describeDeposit, describeWeather } from '../../../domain/policy'
import { isRequired, publishedVersion } from '../../../domain/documents'
import { addDays, localDate, localTime, minutesBetween, zonedInstant } from '../../../domain/time'
import { PUBLIC_REASONS, brandVars, brandingToApi, categoryKey, categoryLabel, durationLabel } from '../../../domain/widgets'
import { departuresOn } from '../checkout'

/**
 * The public widget API, answered by the sample workspace — the same calls
 * and the same shapes as the Booking Engine's (api/widgetPublic.js), built
 * from the console's own rules: what's on sale online (`isOnline`), the
 * widget's online availability (`departuresOn`), and the one price pipeline
 * (`priceTrip`). Quotes, carts and orders live in this page's memory, like
 * everything else on the sample workspace: an order's bookings are shown to
 * the guest as the API would, but never added to the console's bookings.
 *
 * `drafts` lets the console preview a widget that isn't published yet —
 * from outside, a draft is the same 404 as an unknown key.
 *
 * @typedef {import('../../../api/store').WorkspaceState} State
 * @typedef {import('../../../domain/offerings').Offering} Offering
 * @typedef {import('../../../domain/widgets').Widget} Widget
 * @typedef {import('../../../api/http').HttpResult} HttpResult
 */

const QUOTE_HOURS = 168
const CART_IDLE_HOURS = 24
const CART_MAX_HOURS = 7 * 24
const CART_MAX_ITEMS = 10
const SUMMARY_LENGTH = 240

/** @param {any} data @param {number} [status] @returns {HttpResult} */
const ok = (data, status = 200) => ({ ok: true, data: structuredClone(data), status })
/** @param {number} status @param {string} code @param {string} error @param {Record<string, any>} [extra] @returns {HttpResult} */
const refuse = (status, code, error, extra = {}) => ({ ok: false, status, code, error, problem: { status, code, detail: error, ...extra } })
const notFound = (/** @type {string} */ what) => refuse(404, 'NOT_FOUND', `${what} not found.`)
/** @param {string} field @param {string} message */
const invalid = (field, message) => refuse(400, 'VALIDATION_FAILED', message, { field })

/** @type {Map<string, any>} */
const quotes = new Map()
/** @type {Map<string, any>} */
const carts = new Map()
/** Orders by their access token; a cart keeps its order's reference. @type {Map<string, any>} */
const orders = new Map()
let bookingNumber = 7100
/** Visits counted per widget key in this page: opened, and started. @type {Map<string, { views: number, journeys: number }>} */
const visits = new Map()

/**
 * A widget's numbers as the API's stats endpoint gives them, counted from
 * this page's own quotes, carts and orders — the sample workspace keeps
 * nothing else. What was booked is by currency.
 *
 * @param {string} key
 */
export function sampleWidgetStats(key) {
  const { today } = getState().workspace
  const placed = [...orders.values()].filter((o) => o.widgetKey === key)
  const bookings = placed.flatMap((o) => o.bookings)
  /** @type {Record<string, number>} */
  const booked = {}
  for (const b of bookings) booked[b.money.currency] = (booked[b.money.currency] ?? 0) + b.money.total_cents
  return {
    from: addDays(today, -29),
    to: today,
    totals: {
      ...(visits.get(key) ?? { views: 0, journeys: 0 }),
      quotes: [...quotes.values()].filter((q) => q.widgetKey === key).length,
      carts: [...carts.values()].filter((c) => c.widgetKey === key).length,
      orders: placed.length,
      bookings: bookings.length,
      booked_cents: booked,
    },
  }
}

const randomId = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()
const hoursFrom = (/** @type {string} */ iso, /** @type {number} */ h) => new Date(Date.parse(iso) + h * 3600000).toISOString()

/** A photo's address: a library photo's 800 px file, else one held in this page. @param {any} p */
const photoUrl = (p) => (p?.file ? `/media/${p.file}-800.webp` : (p?.url ?? null))
/** @param {any} p */
const image = (p) => (photoUrl(p) ? { url: photoUrl(p), alt_text: p.alt ?? '' } : null)

/** @param {string | null | undefined} text */
function summary(text) {
  const t = (text ?? '').trim()
  if (t.length <= SUMMARY_LENGTH) return t || null
  return `${t.slice(0, SUMMARY_LENGTH).replace(/\s+\S*$/, '').replace(/[,;:.]$/, '')}…`
}

/** The regions an offering sells in: its yacht's. @param {Offering} o */
const regionsOf = (o) => [o.yacht.regionId].filter((r) => Boolean(r))

/**
 * The offerings a widget shows: what a guest can book online, narrowed to the
 * widget's choice when it has one, in the operator's order.
 *
 * @param {State} s
 * @param {Widget} w
 * @param {{ regionId?: string | null, category?: string | null }} [q]
 */
function scope(s, w, { regionId = null, category = null } = {}) {
  const online = lookup(s).offeringList.filter(isOnline)
  let rows = w.offeringIds.length ? w.offeringIds.map((id) => online.find((o) => o.id === id)).filter((o) => o !== undefined) : online
  if (regionId) rows = rows.filter((o) => regionsOf(o).includes(regionId))
  if (category) rows = rows.filter((o) => categoryKey(o.experience.family) === category)
  return rows
}

/** An offering's picture: its experience's cover, else its yacht's. @param {Offering} o */
const coverOf = (o) => image(o.experience.media?.find((m) => m.hero) ?? o.experience.media?.[0] ?? o.yacht.hero)

/** The lowest base rate, the API's `starting_price`. @param {Offering} o */
function startingPrice(o) {
  const amount = o.price.amount
  if (!amount) return null
  const basis = o.experience.basis
  const per = basis === 'per_hour' ? 'hour' : basis?.startsWith('per_person') ? 'person' : 'charter'
  return {
    amount_cents: amount.amount_cents,
    currency: amount.currency,
    basis,
    per,
    minimum_cents: null,
    total_for_party_size: { party_size: 1, amount_cents: amount.amount_cents },
    includes: 'base_rate',
  }
}

/** The most a booking may be for. The API has no smallest party. @param {Offering} o */
const capacityOf = (o) => ({ max_party_size: o.party.max })

/**
 * The party a calendar, a day's departures or the booking options were asked
 * about, or the API's refusal of one too big. Nobody chosen yet is no party.
 *
 * @param {Offering} o
 * @param {number | undefined} size
 */
function partyOf(o, size) {
  const max = capacityOf(o).max_party_size
  if (size && size > max) return { failed: invalid('adults', `This experience takes up to ${max} guests; you chose ${size}.`) }
  return { guests: { adults: size ?? 0, children: 0, party_size: size ?? null }, party: size ?? o.party.min }
}

/** @param {State} s @param {Widget} w @param {Offering} o */
function card(s, w, o) {
  const key = categoryKey(o.experience.family)
  return {
    offering_id: o.id,
    title: o.headline || o.experience.name,
    subtitle: o.yacht.name,
    description: w.settings.showDescriptions ? summary(o.description || o.experience.description) : null,
    image: coverOf(o),
    duration_minutes: o.experience.durationMinutes,
    duration_label: durationLabel(o.experience.durationMinutes),
    starting_price: w.settings.showPrices ? startingPrice(o) : null,
    capacity: capacityOf(o),
    category: { key, label: categoryLabel(key, w.settings.categoryLabels) },
    yacht: { id: o.yacht.id, name: o.yacht.name },
    region_ids: regionsOf(o),
  }
}

/** The active pickup points in the yacht's region. @param {State} s @param {Offering} o */
const pickupsFor = (s, o) =>
  s.pickups
    .filter((p) => p.status === 'active' && p.regionId === o.yacht.regionId)
    .map((p) => ({ id: p.id, name: p.name, address: p.address, latitude: p.coordinates?.lat ?? null, longitude: p.coordinates?.lng ?? null, surcharge_cents: p.surcharge.amount_cents, travel_time_minutes: p.travelMinutes }))

/** @param {State} s @param {Offering} o */
function meetingPoint(s, o) {
  const marina = s.marinas.find((m) => m.id === o.yacht.marinaId)
  return { name: o.departurePoint.value || marina?.name || null, latitude: marina?.coordinates?.lat ?? null, longitude: marina?.coordinates?.lng ?? null, kind: o.departurePoint.source === 'offering' ? 'departure_marina' : 'home_marina' }
}

/* ---------------------------------------------------------------------------
   Departures, in the API's words
--------------------------------------------------------------------------- */

const PUBLIC_CODES = /** @type {Record<string, string>} */ ({
  PARTY_SIZE_INVALID: 'GUEST_COUNT_INVALID',
  TOO_FAR_AHEAD: 'TOO_FAR_AHEAD',
  PAST_CUTOFF: 'BOOKING_CLOSED',
  ADDON_LEAD_TIME: 'EXTRA_NEEDS_MORE_NOTICE',
  RESOURCE_UNAVAILABLE: 'EXTRA_UNAVAILABLE',
  OUT_OF_SEASON: 'OUT_OF_SEASON',
})

/** The engine's refusal as something a guest may be told. @param {string | null} code @param {number | null} left */
function publicReason(code, left) {
  if (!code) return null
  const pub = code === 'CAPACITY_UNAVAILABLE' ? ((left ?? 0) > 0 ? 'NOT_ENOUGH_SPACE' : 'SOLD_OUT') : (PUBLIC_CODES[code] ?? 'UNAVAILABLE')
  return { code: pub, message: PUBLIC_REASONS[/** @type {keyof typeof PUBLIC_REASONS} */ (pub)] }
}

/** The boat's own clock, with its offset: `2027-01-23T09:00:00-05:00`. @param {string} date @param {string} time @param {string} tz */
function localStamp(date, time, tz) {
  const ahead = Math.round((Date.parse(`${date}T${time}:00Z`) - Date.parse(zonedInstant(date, time, tz))) / 60000)
  const part = (/** @type {number} */ n) => String(Math.floor(n)).padStart(2, '0')
  return `${date}T${time}:00${ahead < 0 ? '-' : '+'}${part(Math.abs(ahead) / 60)}:${part(Math.abs(ahead) % 60)}`
}

/** @param {State} s @param {any} slot */
function departureOf(s, slot) {
  const start = localTime(slot.starts_at, slot.timezone)
  const end = localTime(slot.ends_at, slot.timezone)
  const date = localDate(slot.starts_at, slot.timezone)
  const minutes = minutesBetween(slot.starts_at, slot.ends_at)
  return {
    departure_id: slot.id,
    date,
    time: start,
    starts_at: slot.starts_at,
    starts_at_local: localStamp(date, start, slot.timezone),
    ends_at: slot.ends_at,
    ends_at_local: localStamp(localDate(slot.ends_at, slot.timezone), end, slot.timezone),
    timezone: slot.timezone,
    duration_minutes: minutes,
    duration_label: durationLabel(minutes),
  }
}

/** One departure as the departures step shows it. @param {State} s @param {Offering} o @param {ReturnType<typeof departuresOn>[number]} d */
function departureView(s, o, d) {
  const variant = d.slot.variantId ? o.experience.variants.find((v) => v.id === d.slot.variantId) : null
  return {
    ...departureOf(s, d.slot),
    variant: variant ? { id: variant.id, label: variant.label } : null,
    charter_mode: d.shared ? 'shared' : 'exclusive',
    spots_left: d.seatsLeft ?? o.capacity.value,
    bookable: d.ok,
    unavailable_reason: d.ok ? null : publicReason(d.code, d.seatsLeft),
  }
}

/* ---------------------------------------------------------------------------
   Extras
--------------------------------------------------------------------------- */

const PER_HEAD = new Set(['per_person', 'per_person_min'])

/** @param {any} entry @param {number} party */
function defaultQuantity(entry, party) {
  const low = Math.max(entry.addon.minQuantity || 1, 1)
  if (!PER_HEAD.has(entry.addon.basis)) return low
  const q = Math.max(low, party)
  return entry.addon.maxQuantity ? Math.min(q, entry.addon.maxQuantity) : q
}

/** An extra's public terms, as a trip's page lists it. @param {any} entry */
function publicAddOn(entry) {
  const a = entry.addon
  return {
    add_on_id: a.id,
    name: a.name,
    slug: a.id,
    description: a.description || null,
    category: a.category || null,
    price_cents: entry.price.amount_cents,
    currency: entry.price.currency,
    price_basis: a.basis === 'per_person_min' ? 'per_person_with_minimum' : a.basis,
    taxable: a.taxable,
    min_quantity: a.minQuantity || 1,
    max_quantity: a.maxQuantity ?? null,
    lead_time_minutes: a.leadMinutes ?? 0,
    extends_duration_minutes: a.extendsMinutes ?? 0,
    is_required: entry.required,
    is_default: entry.preselected,
  }
}

/** An extra in the booking step: its terms, and how many a guest may choose. @param {any} entry @param {number} party @param {boolean | null} available */
function addOnView(entry, party, available) {
  const a = entry.addon
  return {
    ...publicAddOn(entry),
    per_guest: PER_HEAD.has(a.basis),
    quantity: { min: Math.max(a.minQuantity || 1, 1), max: a.maxQuantity ?? null, default: defaultQuantity(entry, party) },
    available,
  }
}

/* ---------------------------------------------------------------------------
   Quotes
--------------------------------------------------------------------------- */

const LINE_KINDS = /** @type {Record<string, string>} */ ({ base: 'base', modifier: 'base', addon: 'addon', fee: 'fee', surcharge: 'fee', discount: 'discount', tax: 'tax', gratuity: 'gratuity', custom: 'base', credit: 'discount' })

/**
 * Price a selection: the checks the API makes, in its order — the
 * departure, the guests, the pickup, the extras, the departure for this party
 * — then the one price pipeline.
 *
 * @param {State} s
 * @param {Widget} w
 * @param {any} body
 */
function priceSelection(s, w, body) {
  const slot = s.slots.find((x) => x.id === body.departure_id && x.status === 'open')
  const o = slot ? scope(s, w).find((x) => x.id === slot.offeringId) : null
  if (!slot || !o) return { failed: notFound('Departure') }

  const adults = Number(body.adults)
  const children = Number(body.children ?? 0)
  if (!(adults >= 1)) return { failed: invalid('adults', 'At least one adult is needed on every booking.') }
  if (children < 0) return { failed: invalid('children', 'The number of children cannot be negative.') }
  if (children && !w.settings.allowChildren) return { failed: invalid('children', 'This booking is for adults only.') }
  const party = adults + children
  const tooMany = partyOf(o, party).failed
  if (tooMany) return { failed: tooMany }

  const pickup = body.pickup_location_id ? pickupsFor(s, o).find((p) => p.id === body.pickup_location_id) : null
  if (body.pickup_location_id && !pickup) return { failed: invalid('pickup_location_id', 'That pickup point is not available for this experience.') }

  const offered = permittedAddons(s, o.experience)
  /** @type {Map<string, number>} */
  const chosen = new Map()
  for (const item of body.add_ons ?? []) chosen.set(item.add_on_id, (chosen.get(item.add_on_id) ?? 0) + Number(item.quantity || 1))
  for (const [id, quantity] of chosen) {
    const entry = offered.find((e) => e.addon.id === id)
    if (!entry) return { failed: invalid('add_ons', 'One of those extras isn’t offered on this experience.') }
    const max = entry.addon.maxQuantity
    if (quantity < Math.max(entry.addon.minQuantity || 1, 1) || (max && quantity > max)) return { failed: invalid('add_ons', `${entry.addon.name}: choose between ${Math.max(entry.addon.minQuantity || 1, 1)} and ${max}.`) }
  }
  for (const entry of offered) if (entry.required && !chosen.has(entry.addon.id)) chosen.set(entry.addon.id, defaultQuantity(entry, party))
  const addons = [...chosen].map(([addonId, quantity]) => ({ addonId, quantity }))

  const check = checkAvailability(s, { yachtId: slot.yachtId, experienceId: slot.experienceId, variantId: slot.variantId, startsAt: slot.starts_at, guests: party, online: true, addons })
  if (!check.ok) {
    const left = /** @type {any} */ (check).capacityRemaining ?? null
    const reason = publicReason(check.code ?? 'UNAVAILABLE', left)
    return { failed: refuse(409, 'DEPARTURE_UNAVAILABLE', reason?.message ?? PUBLIC_REASONS.UNAVAILABLE, { reason: reason?.code, spots_left: left }) }
  }

  const price = priceTrip(s, { yachtId: slot.yachtId, experienceId: slot.experienceId, variantId: slot.variantId, startsAt: slot.starts_at, guests: party, addons, discountCode: body.discount_code?.trim() || null })
  if (!price) return { failed: refuse(409, 'PRICE_UNAVAILABLE', 'This experience cannot be priced online right now.') }
  if (price.why.discounts.codeProblem) return { failed: invalid('discount_code', price.why.discounts.codeProblem) }

  const lines = price.lines.map((l) => ({ kind: LINE_KINDS[l.kind] ?? l.kind, label: l.label, quantity: 1, unit_amount_cents: l.amount.amount_cents, amount_cents: l.amount.amount_cents }))
  if (pickup?.surcharge_cents) lines.push({ kind: 'fee', label: `Pickup · ${pickup.name}`, quantity: 1, unit_amount_cents: pickup.surcharge_cents, amount_cents: pickup.surcharge_cents })
  const sum = (/** @type {string} */ kind) => lines.filter((l) => l.kind === kind).reduce((n, l) => n + l.amount_cents, 0)
  const total = price.total.amount_cents + (pickup?.surcharge_cents ?? 0)
  const currency = price.total.currency
  const terms = termsFor(s, slot.yachtId, slot.experienceId)
  const date = localDate(slot.starts_at, slot.timezone)
  const schedule = paymentSchedule({ total: { amount_cents: total, currency }, deposit: terms.deposit, bookedOn: s.workspace.today, departureDate: date })
  const dueNow = schedule[0]?.due_date === s.workspace.today ? schedule[0].amount.amount_cents : 0
  const names = new Map(offered.map((e) => [e.addon.id, e.addon.name]))

  return {
    offering: o,
    slot,
    inputs: { departure_id: slot.id, adults, children, add_ons: [...chosen].map(([add_on_id, quantity]) => ({ add_on_id, quantity })), pickup_location_id: pickup?.id, discount_code: body.discount_code?.trim() || undefined },
    pickup,
    rendered: {
      offering_id: o.id,
      departure: departureOf(s, slot),
      guests: { adults, children, party_size: party },
      pickup_location_id: pickup?.id ?? null,
      discount_code: body.discount_code?.trim() || null,
      add_ons: [...chosen].map(([add_on_id, quantity]) => ({ add_on_id, quantity, name: names.get(add_on_id) ?? null })),
      currency,
      lines,
      breakdown: {
        base_cents: sum('base'),
        add_ons_cents: sum('addon'),
        fees_cents: sum('fee'),
        subtotal_cents: sum('base') + sum('addon') + sum('fee'),
        discounts_cents: Math.abs(sum('discount')),
        gratuity_cents: sum('gratuity'),
        taxes_cents: sum('tax'),
        total_cents: total,
      },
      payment: {
        deposit_due_now_cents: dueNow,
        balance_cents: total - dueNow,
        balance_due_on: schedule.length > 1 ? schedule[schedule.length - 1].due_date : null,
        deposit_type: terms.deposit.type,
        deposit_refundable: Boolean(terms.deposit.refundable),
      },
      terms: { cancellation: describeCancellation(terms.cancellation).join('. ') + '.', weather: describeWeather(terms.weather), deposit: describeDeposit(terms.deposit) },
      cancellation: {
        name: terms.cancellation.name ?? null,
        summary: describeCancellation(terms.cancellation).join('. ') + '.',
        weather: describeWeather(terms.weather),
        tiers: terms.cancellation.tiers.map((t) => ({ days_before_start: t.minHours / 24, refund_percent: String(t.refundPercent), fee_cents: t.fee?.amount_cents ?? 0 })),
      },
    },
  }
}

/** A stored quote as a guest sees it. @param {any} q @param {any} [validity] */
function renderQuote(q, validity) {
  const { cancellation, ...rendered } = q.rendered
  void cancellation
  return {
    quote_id: q.id,
    status: Date.parse(q.expiresAt) < Date.now() ? 'expired' : 'active',
    is_expired: Date.parse(q.expiresAt) < Date.now(),
    expires_at: q.expiresAt,
    ...rendered,
    ...(validity ? { validity } : {}),
  }
}

/** What stops a quote being used now: expired, a price that moved, a departure that can't take the party. @param {State} s @param {Widget} w @param {any} q */
function quoteProblems(s, w, q) {
  if (Date.parse(q.expiresAt) < Date.now()) return [{ code: 'QUOTE_EXPIRED', message: 'This quote has expired. Create a new one.' }]
  const again = priceSelection(s, w, q.inputs)
  if (again.failed) {
    if (again.failed.code === 'DEPARTURE_UNAVAILABLE') return [{ code: again.failed.problem?.reason ?? 'UNAVAILABLE', message: again.failed.error }]
    if (again.failed.code === 'NOT_FOUND') return [{ code: 'UNAVAILABLE', message: PUBLIC_REASONS.UNAVAILABLE }]
    return [{ code: 'PRICE_UNAVAILABLE', message: 'This experience cannot be priced online right now.' }]
  }
  if (again.rendered.breakdown.total_cents !== q.rendered.breakdown.total_cents) {
    return [{ code: 'PRICE_CHANGED', message: 'The price has changed since this quote was made.', current_total_cents: again.rendered.breakdown.total_cents }]
  }
  return []
}

/** @param {State} s @param {Widget} w @param {any} body */
function makeQuote(s, w, body) {
  const priced = priceSelection(s, w, body)
  if (priced.failed) return { failed: priced.failed }
  const created = nowIso()
  const q = { id: randomId(), widgetKey: w.publicKey, offeringId: priced.offering.id, availabilityId: priced.slot.id, yachtId: priced.slot.yachtId, inputs: priced.inputs, pickup: priced.pickup, rendered: priced.rendered, createdAt: created, expiresAt: hoursFrom(created, QUOTE_HOURS) }
  quotes.set(q.id, q)
  return { quote: q }
}

/* ---------------------------------------------------------------------------
   Carts
--------------------------------------------------------------------------- */

const ACTIONS = /** @type {Record<string, string>} */ ({ QUOTE_EXPIRED: 'refresh', PRICE_CHANGED: 'refresh', PRICE_UNAVAILABLE: 'remove', OFFERING_UNAVAILABLE: 'remove', ITEMS_OVERLAP: 'remove', CURRENCY_MISMATCH: 'remove' })
/** @param {any} p @param {string} scope @param {string} [itemId] */
const problemOf = (p, scope, itemId) => ({ ...p, scope, action: ACTIONS[p.code] ?? 'change', ...(itemId ? { item_id: itemId } : {}) })

/** Whether two quotes need the same yacht at the same time. @param {any} a @param {any} b */
function clash(a, b) {
  const da = a.rendered.departure
  const db = b.rendered.departure
  return a.yachtId === b.yachtId && da.starts_at < db.ends_at && db.starts_at < da.ends_at
}

/** @param {any} cart */
const expired = (cart) => Date.parse(cart.expiresAt) < Date.now()
/** @param {any} cart */
function touch(cart) {
  const now = nowIso()
  const idle = hoursFrom(now, CART_IDLE_HOURS)
  const cap = hoursFrom(cart.createdAt, CART_MAX_HOURS)
  cart.expiresAt = idle < cap ? idle : cap
}

/** @param {State} s @param {Widget} w @param {any} cart @param {boolean} [validate] */
function cartView(s, w, cart, validate = false) {
  const entries = cart.items.map((/** @type {any} */ item) => ({ item, quote: quotes.get(item.quoteId), offering: scope(s, w).find((o) => o.id === quotes.get(item.quoteId)?.offeringId) ?? null }))
  /** @type {Record<string, { valid: boolean, problems: any[] }>} */
  const validity = {}
  if (validate) {
    for (const e of entries) {
      const found = !e.offering
        ? [problemOf({ code: 'OFFERING_UNAVAILABLE', message: 'This yacht can no longer be booked here.' }, 'item', e.item.id)]
        : quoteProblems(s, w, e.quote).map((p) => problemOf(p, 'item', e.item.id))
      validity[e.item.id] = { valid: !found.length, problems: found }
    }
  }
  const rendered = entries.map((/** @type {any} */ e) => e.quote.rendered)
  const payments = rendered.map((/** @type {any} */ r) => r.payment)
  const keys = ['base_cents', 'add_ons_cents', 'fees_cents', 'subtotal_cents', 'discounts_cents', 'gratuity_cents', 'taxes_cents', 'total_cents']
  const due = payments.map((/** @type {any} */ p) => p.balance_due_on).filter(Boolean).sort()
  const view = {
    status: 'open',
    expires_at: cart.expiresAt,
    max_items: CART_MAX_ITEMS,
    items: entries.map((/** @type {any} */ e) => {
      const o = e.offering
      return {
        item_id: e.item.id,
        position: e.item.position,
        offering: { offering_id: e.quote.offeringId, title: o ? o.headline || o.experience.name : 'This trip', subtitle: o?.yacht.name ?? null, image: o ? coverOf(o) : null, yacht: { id: e.quote.yachtId, name: o?.yacht.name ?? null } },
        departure: e.quote.rendered.departure,
        guests: e.quote.rendered.guests,
        pickup: e.quote.pickup ?? null,
        add_ons: e.quote.rendered.add_ons,
        quote: { quote_id: e.quote.id, status: renderQuote(e.quote).status, is_expired: renderQuote(e.quote).is_expired, expires_at: e.quote.expiresAt, discount_code: e.quote.rendered.discount_code },
        pricing: { currency: e.quote.rendered.currency, lines: e.quote.rendered.lines, breakdown: e.quote.rendered.breakdown, payment: e.quote.rendered.payment },
        cancellation_policy: e.quote.rendered.cancellation,
        ...(validate ? { validity: validity[e.item.id] } : {}),
      }
    }),
    totals: {
      currency: rendered[0]?.currency ?? null,
      item_count: rendered.length,
      guest_count: rendered.reduce((/** @type {number} */ n, /** @type {any} */ r) => n + r.guests.party_size, 0),
      breakdown: Object.fromEntries(keys.map((k) => [k, rendered.reduce((/** @type {number} */ n, /** @type {any} */ r) => n + r.breakdown[k], 0)])),
      payment: {
        deposit_due_now_cents: payments.reduce((/** @type {number} */ n, /** @type {any} */ p) => n + p.deposit_due_now_cents, 0),
        balance_cents: payments.reduce((/** @type {number} */ n, /** @type {any} */ p) => n + p.balance_cents, 0),
        balance_due_on: due[0] ?? null,
        deposit_refundable: payments.length ? payments.every((/** @type {any} */ p) => p.deposit_refundable) : null,
      },
    },
    customer: cart.customer,
    questions: w.settings.bookingQuestions.map((q) => ({ id: q.id, label: q.label, type: q.type, required: q.required, options: q.options, help_text: q.helpText || null })),
  }
  if (!validate) return view
  const problems = Object.values(validity).flatMap((v) => v.problems)
  if (!entries.length) problems.push(problemOf({ code: 'CART_EMPTY', message: 'Your cart is empty.' }, 'cart'))
  entries.forEach((/** @type {any} */ later, /** @type {number} */ i) => {
    if (entries.slice(0, i).some((/** @type {any} */ earlier) => clash(earlier.quote, later.quote))) {
      problems.push(problemOf({ code: 'ITEMS_OVERLAP', message: 'This overlaps another booking of the same yacht in your cart.' }, 'item', later.item.id))
    }
  })
  if (!cart.customer) problems.push(problemOf({ code: 'CUSTOMER_DETAILS_REQUIRED', message: 'Add your name, email and phone number.' }, 'customer'))
  else {
    const missing = answerProblem(w, cart.customer.answers)
    if (missing) problems.push(problemOf({ code: 'ANSWERS_REQUIRED', message: missing.message, field: missing.field }, 'customer'))
  }
  const terms = agreementsFor(s, entries)
  return {
    ...view,
    items: view.items.map((/** @type {any} */ item) => ({ ...item, agreements: terms.get(item.item_id) ?? [] })),
    agreements: onceEach(terms),
    validation: { ready: !problems.length, checked_at: nowIso(), problems },
  }
}

/**
 * The agreements each trip in a cart needs signed: its experience's required
 * templates at their published version, written out. Accepted at checkout,
 * one is signed with the booking; otherwise it waits for the guest to sign.
 *
 * @param {State} s
 * @param {any[]} entries
 * @returns {Map<string, any[]>} By cart item.
 */
function agreementsFor(s, entries) {
  return new Map(
    entries.map((e) => {
      const x = e.offering?.experience
      const asked = x ? s.documentTemplates.map((t) => ({ t, v: publishedVersion(t) })).filter(({ t, v }) => v && isRequired(s, x, t)) : []
      return [
        e.item.id,
        asked.map(({ t, v }) => ({
          template_id: t.id,
          code: t.id,
          version: v?.version,
          name: v?.title,
          kind: t.kind,
          required: true,
          required_before_confirmation: false,
          text: v?.sections.map((/** @type {{ heading: string, body: string }} */ x2) => `${x2.heading}\n${x2.body}`).join('\n\n'),
        })),
      ]
    }),
  )
}

/** Each agreement once for the cart, with the trips it covers and not its wording — what a tick box is for. @param {Map<string, any[]>} terms */
function onceEach(terms) {
  /** @type {Map<string, any>} */
  const found = new Map()
  for (const [itemId, list] of terms) {
    for (const { text, ...a } of list) {
      void text
      const had = found.get(a.template_id) ?? { ...a, item_ids: [] }
      found.set(a.template_id, { ...had, item_ids: [...had.item_ids, itemId] })
    }
  }
  return [...found.values()]
}

/** How an order stands, from its bookings. @param {any[]} bookings */
function orderStatus(bookings) {
  if (bookings.every((b) => b.status === 'cancelled')) return 'cancelled'
  if (bookings.every((b) => b.status === 'confirmed')) return 'confirmed'
  return bookings.some((b) => b.status === 'confirmed') ? 'partially_confirmed' : 'received'
}

/** An order as the API answers it. @param {any} order */
function orderView(order) {
  const add = (/** @type {string} */ k) => order.bookings.reduce((/** @type {number} */ n, /** @type {any} */ b) => n + b.money[k], 0)
  const money = { total_cents: add('total_cents'), deposit_due_cents: add('deposit_due_cents'), paid_cents: 0, balance_cents: add('total_cents'), currency: order.currency }
  return {
    order: { reference: order.reference, status: orderStatus(order.bookings), placed_at: order.placedAt, ...money },
    customer: { full_name: order.customer.full_name, email: order.customer.email },
    bookings: order.bookings,
    payment: { online_payment: false, state: 'unpaid', message: 'Nothing has been charged. The operator will tell you how to pay.' },
    pending: order.bookings.flatMap((/** @type {any} */ b) => [
      { type: 'operator_confirmation', booking: b.reference, message: 'Waiting for the operator to confirm this booking.' },
      ...b.documents
        .filter((/** @type {any} */ d) => d.status === 'pending')
        .map((/** @type {any} */ d) => ({ type: 'sign_document', booking: b.reference, name: d.name, required_before_confirmation: d.required_before_confirmation, sign_url: d.sign_url, link_expires_at: null })),
      ...(b.money.deposit_due_cents > 0 ? [{ type: 'payment', booking: b.reference, amount_cents: b.money.deposit_due_cents, currency: b.money.currency, available: false, message: 'Online payment is not available yet. The operator will tell you how to pay.' }] : []),
    ]),
  }
}

/** A required question left unanswered, an answer of the wrong kind, or one to a question not asked. @param {Widget} w @param {Record<string, any>} answers */
function answerProblem(w, answers) {
  const asked = new Map(w.settings.bookingQuestions.map((q) => [q.id, q]))
  for (const id of Object.keys(answers)) if (!asked.has(id)) return { field: `answers.${id}`, message: 'That question isn’t asked here.' }
  for (const q of w.settings.bookingQuestions) {
    const a = answers[q.id]
    const empty = a === undefined || a === null || a === '' || (q.type === 'checkbox' && a === false)
    if (empty) {
      if (q.required) return { field: `answers.${q.id}`, message: `Answer “${q.label}”.` }
      continue
    }
    if (q.type === 'select' && !q.options.includes(String(a))) return { field: `answers.${q.id}`, message: `Choose one of the options for “${q.label}”.` }
    if (q.type === 'number' && !Number.isFinite(Number(a))) return { field: `answers.${q.id}`, message: `“${q.label}” is a number.` }
    if ((q.type === 'text' && String(a).length > 300) || (q.type === 'textarea' && String(a).length > 2000)) return { field: `answers.${q.id}`, message: `The answer to “${q.label}” is too long.` }
  }
  return null
}

/** A quote that may go in a cart: one this widget made that still stands. @param {State} s @param {Widget} w @param {string} quoteId */
function acceptQuote(s, w, quoteId) {
  const q = quotes.get(quoteId)
  if (!q || q.widgetKey !== w.publicKey) return { failed: notFound('Quote') }
  const problems = quoteProblems(s, w, q)
  if (problems.length) return { failed: refuse(409, 'QUOTE_NOT_VALID', problems[0].message, { problems }) }
  return { quote: q }
}

/** The rules across items: not already there, the same currency, the yacht free at that time. @param {any} q @param {any[]} others */
function guard(q, others) {
  for (const item of others) {
    const other = quotes.get(item.quoteId)
    if (other.availabilityId === q.availabilityId) return refuse(409, 'ALREADY_IN_CART', 'This departure is already in your cart. Update that booking with the new quote instead.', { item_id: item.id })
    if (other.rendered.currency !== q.rendered.currency) return refuse(409, 'CURRENCY_MISMATCH', 'Your cart is priced in another currency.')
    if (clash(other, q)) return refuse(409, 'ITEMS_OVERLAP', 'This overlaps another booking of the same yacht in your cart.', { item_id: item.id })
  }
  return null
}

/* ---------------------------------------------------------------------------
   The API
--------------------------------------------------------------------------- */

/**
 * @param {string} key
 * @param {{ drafts?: boolean }} [options]
 * @returns {import('../../../api/widgetPublic').WidgetApi}
 */
export function sampleWidgetApi(key, { drafts = false } = {}) {
  /** The widget behind the key — a published one, or any when previewing. */
  const live = () => {
    const s = getState()
    const w = s.widgets.find((x) => x.publicKey === key && (x.status === 'published' || drafts))
    return w ? { s, w } : null
  }
  /** @template T @param {(s: State, w: Widget) => T} fn @returns {Promise<T | HttpResult>} */
  const run = async (fn) => {
    const found = live()
    return found ? fn(found.s, found.w) : notFound('Widget')
  }
  /** @param {State} s @param {Widget} w @param {string} id */
  const offering = (s, w, id) => scope(s, w).find((o) => o.id === id) ?? null
  /** @param {string} token */
  const cartFor = (token) => {
    const cart = carts.get(token)
    return cart && cart.widgetKey === key ? { cart } : { failed: refuse(404, 'NOT_FOUND', 'Cart not found.') }
  }
  /** A cart still being filled in. One that became an order answers as a lapsed one does: only its order can be read. @param {string} token */
  const openCart = (token) => {
    const found = cartFor(token)
    return found.cart && (found.cart.orderRef || expired(found.cart)) ? { failed: refuse(410, 'CART_EXPIRED', 'This cart has expired. Start a new one.') } : found
  }
  /** The order a cart became, with nothing to say who holds its token. @param {any} cart */
  const orderOf = (cart) => [...orders.values()].find((o) => o.reference === cart.orderRef) ?? null

  return /** @type {any} */ ({
    key,
    config: () =>
      run((s, w) =>
        ok({
          key: w.publicKey,
          name: w.name,
          widget_type: w.type,
          settings: { default_region_id: w.settings.defaultRegionId, columns: w.settings.columns, show_prices: w.settings.showPrices, show_descriptions: w.settings.showDescriptions, button_label: w.settings.buttonLabel, embed_height: w.settings.embedHeight, category_labels: w.settings.categoryLabels, allow_children: w.settings.allowChildren, child_age_limit: w.settings.childAgeLimit, booking_questions: w.settings.bookingQuestions },
          branding: { ...brandingToApi(w.branding), css_variables: brandVars(brandingToApi(w.branding)) },
          navigation: ['region', 'experience', 'offering', 'details'],
          embedding: { allowed_origins: w.allowedOrigins, frame_ancestors: w.allowedOrigins.length ? `'self' ${w.allowedOrigins.join(' ')}` : '*' },
        }),
      ),

    regions: () =>
      run((s, w) => {
        const rows = scope(s, w)
        const shown = s.regions.filter((r) => r.status === 'active' && rows.some((o) => regionsOf(o).includes(r.id)))
        return ok({
          regions: shown
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((r) => {
              const here = rows.filter((o) => regionsOf(o).includes(r.id))
              const cover = s.regionPhotos.find((p) => p.regionId === r.id)?.media
              return { id: r.id, name: r.name, image: image(cover?.find((m) => m.hero) ?? cover?.[0]), latitude: r.coordinates?.lat ?? null, longitude: r.coordinates?.lng ?? null, offering_count: here.length, category_count: new Set(here.map((o) => categoryKey(o.experience.family))).size }
            }),
        })
      }),

    categories: (regionId) =>
      run((s, w) => {
        const region = s.regions.find((r) => r.id === regionId && r.status === 'active')
        const rows = region ? scope(s, w, { regionId }) : []
        if (!rows.length) return notFound('Region')
        /** @type {Map<string, Offering[]>} */
        const groups = new Map()
        for (const o of rows) {
          const k = categoryKey(o.experience.family)
          groups.set(k, [...(groups.get(k) ?? []), o])
        }
        return ok({
          region: { id: region?.id, name: region?.name },
          categories: [...groups]
            .map(([k, group]) => ({ key: k, label: categoryLabel(k, w.settings.categoryLabels), offering_count: group.length, image: group.map(coverOf).find((i) => i !== null) ?? null }))
            .sort((a, b) => a.label.localeCompare(b.label)),
        })
      }),

    offerings: ({ regionId = null, category = null, limit = 24, offset = 0 }) =>
      run((s, w) => {
        const rows = scope(s, w, { regionId, category })
        return ok({ total: rows.length, limit, offset, offerings: rows.slice(offset, offset + limit).map((o) => card(s, w, o)) })
      }),

    offering: (id) =>
      run((s, w) => {
        const o = offering(s, w, id)
        if (!o) return notFound('Offering')
        const names = new Map(s.amenityVocabulary.map((a) => [a.id, a]))
        const gallery = [
          ...(o.experience.media ?? []).map((m) => ({ ...m, source: 'experience' })),
          ...o.yacht.media.map((m) => ({ ...m, source: 'yacht' })),
        ]
          .filter((m) => photoUrl(m))
          .map((m) => ({ id: m.id, url: photoUrl(m), alt_text: m.alt, source: m.source }))
        const spec = o.yacht.specs
        const key2 = categoryKey(o.experience.family)
        return ok({
          ...card(s, w, o),
          description: o.description || o.experience.description || null,
          regions: s.regions.filter((r) => regionsOf(o).includes(r.id)).map((r) => ({ id: r.id, name: r.name })),
          cover: gallery[0] ?? null,
          gallery,
          durations: o.experience.variants.map((v) => ({ id: v.id, label: v.label, duration_minutes: v.durationMinutes, duration_label: durationLabel(v.durationMinutes) })),
          capacity: { ...capacityOf(o), yacht_max_guests: o.yacht.capacity },
          charter_mode: o.experience.mode,
          starting_price: w.settings.showPrices ? startingPrice(o) : null,
          meeting_point: meetingPoint(s, o),
          pickup_locations: pickupsFor(s, o),
          season: { starts_on: o.season?.from ?? null, ends_on: o.season?.to ?? null },
          category: { key: key2, label: categoryLabel(key2, w.settings.categoryLabels) },
          yacht: {
            id: o.yacht.id,
            name: o.yacht.name,
            capacity_max_guests: o.yacht.capacity,
            category: o.yacht.category || null,
            specifications: Object.fromEntries(
              /** @type {[string, unknown][]} */ ([
                ['length_ft', spec.lengthFt],
                ['beam_ft', spec.beamFt],
                ['draft_ft', spec.draftFt],
                ['builder', spec.builder],
                ['model', spec.model],
                ['year_built', spec.year],
                ['cabins', spec.cabins],
                ['berths', spec.berths],
                ['heads', spec.heads],
                ['cruising_speed_kts', spec.cruiseKnots],
              ]).filter(([, v]) => v),
            ),
            amenities: o.yacht.amenities.map((a) => ({ name: names.get(a.amenityId)?.name ?? a.amenityId, quantity: a.quantity, note: a.note || null })),
          },
          add_ons: permittedAddons(s, o.experience).map(publicAddOn),
        })
      }),

    calendar: (id, { startDate, endDate, partySize }) =>
      run((s, w) => {
        const o = offering(s, w, id)
        if (!o) return notFound('Offering')
        const today = s.workspace.today
        const first = startDate && startDate > today ? startDate : today
        const last = endDate ?? addDays(first, 29)
        if (last < first) return invalid('end_date', 'end_date must not be before start_date.')
        if (addDays(first, 61) < last) return invalid('end_date', 'Ask for at most 62 days at a time.')
        const { guests, party, failed } = partyOf(o, partySize)
        if (failed) return failed
        const days = []
        for (let d = first; d <= last; d = addDays(d, 1)) {
          const deps = departuresOn(s, { offeringId: o.id, date: d, guests: party }).map((x) => departureView(s, o, x))
          if (!deps.length) continue
          const bookable = deps.filter((x) => x.bookable)
          days.push({
            date: d,
            status: bookable.length ? 'available' : deps.some((x) => ['SOLD_OUT', 'NOT_ENOUGH_SPACE'].includes(x.unavailable_reason?.code ?? '')) ? 'sold_out' : 'unavailable',
            departures: deps.length,
            bookable_departures: bookable.length,
            spots_left: Math.max(0, ...(bookable.length ? bookable : deps).map((x) => x.spots_left)),
          })
        }
        return ok({ offering_id: o.id, timezone: o.yacht.timezone, ...guests, from: first, to: last, days, bookable_dates: days.filter((d) => d.status === 'available').map((d) => d.date) })
      }),

    departures: (id, { date, partySize }) =>
      run((s, w) => {
        const o = offering(s, w, id)
        if (!o) return notFound('Offering')
        const { guests, party, failed } = partyOf(o, partySize)
        if (failed) return failed
        return ok({ offering_id: o.id, date, timezone: o.yacht.timezone, ...guests, departures: departuresOn(s, { offeringId: o.id, date, guests: party }).map((x) => departureView(s, o, x)) })
      }),

    bookingOptions: (id, { departureId, partySize }) =>
      run((s, w) => {
        const o = offering(s, w, id)
        if (!o) return notFound('Offering')
        const { guests, party, failed } = partyOf(o, partySize)
        if (failed) return failed
        const slot = departureId ? s.slots.find((x) => x.id === departureId && x.offeringId === o.id) : null
        if (departureId && !slot) return notFound('Departure')
        const minutesAhead = slot ? minutesBetween(s.workspace.now, slot.starts_at) : null
        const check = slot ? checkAvailability(s, { yachtId: slot.yachtId, experienceId: slot.experienceId, variantId: slot.variantId, startsAt: slot.starts_at, guests: party, online: true }) : null
        const offered = permittedAddons(s, o.experience)
        /** @param {any} e */
        const view = (e) => addOnView(e, party, minutesAhead === null ? null : !(e.addon.leadMinutes && minutesAhead < e.addon.leadMinutes))
        const optional = offered.filter((e) => !e.required)
        return ok({
          offering_id: o.id,
          guests: { ...capacityOf(o), min_adults: 1, allow_children: w.settings.allowChildren, child_age_limit: w.settings.allowChildren ? w.settings.childAgeLimit : null, ...guests },
          pickup: { meeting_point: meetingPoint(s, o), locations: pickupsFor(s, o) },
          questions: w.settings.bookingQuestions.map((q) => ({ id: q.id, label: q.label, type: q.type, required: q.required, options: q.options, help_text: q.helpText || null })),
          packages: optional.filter((e) => (e.addon.category ?? '').toLowerCase() === 'package').map(view),
          add_ons: optional.filter((e) => (e.addon.category ?? '').toLowerCase() !== 'package').map(view),
          included: offered.filter((e) => e.required).map(view),
          gratuity: null,
          discount: { accepts_code: true },
          departure: slot ? { departure_id: slot.id, bookable: Boolean(check?.ok), unavailable_reason: check?.ok ? null : publicReason(check?.code ?? 'UNAVAILABLE', /** @type {any} */ (check)?.capacityRemaining ?? null) } : null,
          quote: { valid_for_hours: QUOTE_HOURS },
        })
      }),

    quote: (body) =>
      run((s, w) => {
        const made = makeQuote(s, w, body)
        return made.failed ?? ok(renderQuote(made.quote), 201)
      }),

    getQuote: (quoteId) =>
      run((s, w) => {
        const q = quotes.get(quoteId)
        if (!q || q.widgetKey !== w.publicKey) return notFound('Quote')
        const problems = quoteProblems(s, w, q)
        return ok(renderQuote(q, { valid: !problems.length, problems }))
      }),

    createCart: (quoteId) =>
      run((s, w) => {
        const accepted = quoteId ? acceptQuote(s, w, quoteId) : null
        if (accepted?.failed) return accepted.failed
        const token = `crt_${randomId().replace(/-/g, '')}${randomId().replace(/-/g, '').slice(0, 11)}`
        const created = nowIso()
        const cart = { id: randomId(), widgetKey: key, createdAt: created, expiresAt: created, items: /** @type {any[]} */ ([]), customer: null }
        if (accepted?.quote) cart.items.push({ id: randomId(), quoteId: accepted.quote.id, position: 0 })
        touch(cart)
        carts.set(token, cart)
        return ok({ ...cartView(s, w, cart), cart_token: token }, 201)
      }),

    getCart: (token) =>
      run((s, w) => {
        const found = openCart(token)
        return found.failed ?? ok(cartView(s, w, found.cart))
      }),

    addItem: (token, quoteId) =>
      run((s, w) => {
        const found = openCart(token)
        if (found.failed) return found.failed
        const cart = found.cart
        if (cart.items.some((/** @type {any} */ i) => i.quoteId === quoteId)) return ok(cartView(s, w, cart), 201)
        const accepted = acceptQuote(s, w, quoteId)
        if (accepted.failed) return accepted.failed
        if (cart.items.length >= CART_MAX_ITEMS) return refuse(409, 'CART_FULL', `A cart holds at most ${CART_MAX_ITEMS} bookings.`)
        const clashFound = guard(accepted.quote, cart.items)
        if (clashFound) return clashFound
        cart.items.push({ id: randomId(), quoteId, position: cart.items.length })
        touch(cart)
        return ok(cartView(s, w, cart), 201)
      }),

    replaceItem: (token, itemId, quoteId) =>
      run((s, w) => {
        const found = openCart(token)
        if (found.failed) return found.failed
        const cart = found.cart
        const item = cart.items.find((/** @type {any} */ i) => i.id === itemId)
        if (!item) return notFound('Cart item')
        const accepted = acceptQuote(s, w, quoteId)
        if (accepted.failed) return accepted.failed
        const clashFound = guard(accepted.quote, cart.items.filter((/** @type {any} */ i) => i.id !== itemId))
        if (clashFound) return clashFound
        item.quoteId = quoteId
        touch(cart)
        return ok(cartView(s, w, cart))
      }),

    refreshItem: (token, itemId) =>
      run((s, w) => {
        const found = openCart(token)
        if (found.failed) return found.failed
        const cart = found.cart
        const item = cart.items.find((/** @type {any} */ i) => i.id === itemId)
        if (!item) return notFound('Cart item')
        const old = quotes.get(item.quoteId)
        const made = makeQuote(s, w, old.inputs)
        if (made.failed) return made.failed
        item.quoteId = made.quote.id
        touch(cart)
        const before = old.rendered.breakdown.total_cents
        const after = made.quote.rendered.breakdown.total_cents
        return ok({ ...cartView(s, w, cart), refreshed: { item_id: itemId, previous_total_cents: before, new_total_cents: after, changed: before !== after } })
      }),

    removeItem: (token, itemId) =>
      run((s, w) => {
        const found = openCart(token)
        if (found.failed) return found.failed
        const cart = found.cart
        if (!cart.items.some((/** @type {any} */ i) => i.id === itemId)) return notFound('Cart item')
        cart.items = cart.items.filter((/** @type {any} */ i) => i.id !== itemId)
        touch(cart)
        return ok(cartView(s, w, cart))
      }),

    setCustomer: (token, details) =>
      run((s, w) => {
        const found = openCart(token)
        if (found.failed) return found.failed
        const name = details.full_name.split(/\s+/).filter(Boolean).join(' ')
        if (name.length < 2) return invalid('full_name', 'Enter your full name.')
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(details.email.trim())) return invalid('email', 'Enter a valid email address.')
        const digits = details.phone.replace(/\D/g, '')
        if (digits.length < 7 || digits.length > 15) return invalid('phone', 'Enter a valid phone number (7 to 15 digits).')
        const problem = answerProblem(w, details.answers ?? {})
        if (problem) return invalid(problem.field, problem.message)
        found.cart.customer = { full_name: name, email: details.email.trim(), phone: details.phone.trim(), marketing_consent: Boolean(details.marketing_consent), answers: details.answers ?? {} }
        touch(found.cart)
        return ok(cartView(s, w, found.cart))
      }),

    checkout: (token) =>
      run((s, w) => {
        const found = openCart(token)
        return found.failed ?? ok(cartView(s, w, found.cart, true))
      }),

    placeOrder: (token, agreements, idempotencyKey) =>
      run((s, w) => {
        void idempotencyKey
        const held = cartFor(token)
        if (held.failed) return held.failed
        // Asked again — a double click, a retry — it's the first order, without its token.
        const had = orderOf(held.cart)
        if (had) return { ...ok(orderView(had)), replayed: true }
        const found = openCart(token)
        if (found.failed) return found.failed
        const cart = found.cart
        const checked = cartView(s, w, cart, true)
        if (!checked.validation.ready) return refuse(409, 'CART_NOT_READY', 'Your cart is not ready to book.', { problems: checked.validation.problems })
        const known = new Set(checked.agreements.map((/** @type {any} */ a) => a.template_id))
        const unknown = agreements.filter((id) => !known.has(id))
        if (unknown.length) return invalid('agreements', `These are not part of your booking: ${unknown.join(', ')}.`)
        const accepted = new Set(agreements)
        const placed = nowIso()
        const order = {
          widgetKey: key,
          reference: `ORD-${randomId().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
          placedAt: placed,
          currency: checked.totals.currency,
          customer: cart.customer,
          bookings: checked.items.map((/** @type {any} */ item) => ({
            reference: `BK-${++bookingNumber}`,
            status: 'hold',
            experience: item.offering.title,
            yacht: item.offering.yacht.name,
            departs_from: null,
            pickup: item.pickup ? { name: item.pickup.name, address: item.pickup.address } : null,
            departure: { starts_at_local: item.departure.starts_at_local, ends_at_local: item.departure.ends_at_local, timezone: item.departure.timezone },
            guests: item.guests.party_size,
            money: {
              currency: item.pricing.currency,
              total_cents: item.pricing.breakdown.total_cents,
              deposit_due_cents: item.pricing.payment.deposit_due_now_cents,
              paid_cents: 0,
              balance_cents: item.pricing.breakdown.total_cents,
            },
            // The sample workspace has no signing page, so nothing here has a link to one.
            documents: item.agreements.map((/** @type {any} */ a) => ({ template_code: a.code, name: a.name, kind: a.kind, status: accepted.has(a.template_id) ? 'signed' : 'pending', required: a.required, required_before_confirmation: a.required_before_confirmation, signed_at: accepted.has(a.template_id) ? placed : null, sign_url: null, link_expires_at: null })),
          })),
        }
        const orderToken = `ord_${randomId().replace(/-/g, '')}`
        orders.set(orderToken, order)
        cart.orderRef = order.reference
        return ok({ ...orderView(order), access_token: orderToken }, 201)
      }),

    cartOrder: (token) =>
      run(() => {
        const found = cartFor(token)
        if (found.failed) return found.failed
        const had = orderOf(found.cart)
        return had ? ok(orderView(had)) : refuse(404, 'ORDER_NOT_FOUND', 'No order has been placed for this cart.')
      }),

    myOrder: (orderToken) =>
      run(() => {
        if (!orderToken) return refuse(401, 'ORDER_TOKEN_REQUIRED', 'Send the order’s token in the X-Order-Token header.')
        const had = orders.get(orderToken)
        return had ? ok(orderView(had)) : refuse(404, 'ORDER_NOT_FOUND', 'Order not found.')
      }),

    accessLink: () => run(() => ok({ message: 'If those details match a booking, we have emailed you a link.' }, 202)),

    event: (type) =>
      run(() => {
        const had = visits.get(key) ?? { views: 0, journeys: 0 }
        visits.set(key, type === 'view' ? { ...had, views: had.views + 1 } : { ...had, journeys: had.journeys + 1 })
        return ok(null, 204)
      }),
  })
}
