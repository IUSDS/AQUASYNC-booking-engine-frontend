import { clockNow, commit, getState } from './store'
import { actorName, fail } from './audit'
import { del, get, patch, post } from './http'
import { CONNECTED } from './source'
import { galleryFromApi, galleryProblem, saveGallery } from './gallery'
import { isOnline } from '../domain/embeds'
import { lookup } from '../domain/bookings'
import { apiInstant } from '../domain/time'
import { DEFAULT_SETTINGS, brandingToApi, normaliseOrigin, widgetProblem } from '../domain/widgets'

/**
 * Booking widgets' actions (domain/widgets.js) — the Booking Engine's
 * `/v2/admin/widgets` when the console is connected (api/source.js), the
 * store when it isn't, with the same rules either way: a new widget is a
 * draft; publishing needs something on sale to show; only a published widget
 * can be disabled, and only one that isn't published can be deleted.
 *
 * Region photos — the picture a widget's first step shows for each region —
 * save here too, through the same gallery code as a yacht's.
 *
 * @typedef {import('../domain/widgets').Widget} Widget
 * @typedef {import('../domain/widgets').WidgetInput} WidgetInput
 * @typedef {import('../components/MediaEditor').Photo} Photo
 * @typedef {import('./audit').Result & { discard?: boolean }} SaveResult
 */

const WIDGETS = '/v2/admin/widgets'

/** @param {'idle' | 'loading' | 'ready' | 'error'} status @param {string | null} [error] */
function setSync(status, error = null) {
  commit((s) => ({ ...s, sync: { ...s.sync, widgets: { status, error } } }))
}

/** @param {Widget} record */
function keep(record) {
  commit((s) => ({ ...s, widgets: s.widgets.some((w) => w.id === record.id) ? s.widgets.map((w) => (w.id === record.id ? record : w)) : [record, ...s.widgets] }))
}

/* ---------------------------------------------------------------------------
   The API's shapes
--------------------------------------------------------------------------- */

/** @param {any} r @returns {Widget} */
export function widgetFromApi(r) {
  const s = r.settings ?? {}
  const b = r.branding ?? {}
  return {
    id: r.id,
    name: r.name,
    type: r.widget_type,
    publicKey: r.public_key,
    status: r.status,
    settings: {
      defaultRegionId: s.default_region_id ?? null,
      columns: s.columns ?? DEFAULT_SETTINGS.columns,
      showPrices: s.show_prices ?? DEFAULT_SETTINGS.showPrices,
      showDescriptions: s.show_descriptions ?? DEFAULT_SETTINGS.showDescriptions,
      buttonLabel: s.button_label ?? DEFAULT_SETTINGS.buttonLabel,
      embedHeight: s.embed_height ?? DEFAULT_SETTINGS.embedHeight,
      categoryLabels: s.category_labels ?? {},
      allowChildren: s.allow_children ?? DEFAULT_SETTINGS.allowChildren,
      childAgeLimit: s.child_age_limit ?? DEFAULT_SETTINGS.childAgeLimit,
      bookingQuestions: (s.booking_questions ?? []).map((/** @type {any} */ q) => ({
        id: q.id,
        label: q.label,
        type: q.type ?? 'text',
        required: Boolean(q.required),
        options: q.options ?? [],
        helpText: q.help_text ?? '',
      })),
    },
    branding: {
      brandName: b.brand_name ?? '',
      logoUrl: b.logo_url ?? '',
      primaryColor: b.primary_color ?? '',
      accentColor: b.accent_color ?? '',
      textColor: b.text_color ?? '',
      backgroundColor: b.background_color ?? '',
      fontFamily: b.font_family ?? '',
      cornerRadius: b.corner_radius ?? null,
      buttonStyle: b.button_style ?? '',
    },
    allowedOrigins: r.allowed_origins ?? [],
    offeringIds: r.offering_ids ?? [],
    publishedAt: r.published_at ? apiInstant(r.published_at) : null,
    disabledAt: r.disabled_at ? apiInstant(r.disabled_at) : null,
    createdBy: r.created_by ?? null,
    createdAt: apiInstant(r.created_at),
    updatedAt: apiInstant(r.updated_at),
  }
}

/** What a save sends. Branding left empty goes as null, which clears it. @param {WidgetInput} w */
export function widgetToApi(w) {
  const s = w.settings
  const or = (/** @type {string} */ v) => v.trim() || null
  return {
    name: w.name.trim(),
    widget_type: w.type,
    offering_ids: w.offeringIds,
    settings: {
      default_region_id: s.defaultRegionId,
      columns: s.columns,
      show_prices: s.showPrices,
      show_descriptions: s.showDescriptions,
      button_label: s.buttonLabel.trim(),
      embed_height: s.embedHeight,
      category_labels: Object.fromEntries(Object.entries(s.categoryLabels).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
      allow_children: s.allowChildren,
      child_age_limit: s.childAgeLimit,
      booking_questions: s.bookingQuestions.map((q) => ({
        id: q.id,
        label: q.label.trim(),
        type: q.type,
        required: q.required,
        options: q.type === 'select' ? q.options.map((o) => o.trim()) : [],
        help_text: or(q.helpText),
      })),
    },
    branding: brandingToApi(w.branding),
    allowed_origins: [...new Set(w.allowedOrigins.map((o) => /** @type {string} */ (normaliseOrigin(o))))],
  }
}

/** The input as the store keeps it: trimmed, origins cleaned, empty labels dropped. @param {WidgetInput} w */
const tidy = (w) => {
  const api = widgetToApi(w)
  return {
    ...w,
    name: api.name,
    allowedOrigins: api.allowed_origins,
    settings: { ...w.settings, buttonLabel: api.settings.button_label, categoryLabels: api.settings.category_labels },
  }
}

/** Load every widget of the company. */
export async function loadWidgets() {
  if (!CONNECTED || getState().sync.widgets?.status === 'loading') return
  setSync('loading')
  const r = await get(WIDGETS)
  if (!r.ok) return setSync('error', r.error)
  if (!Array.isArray(r.data?.widgets)) return setSync('error', 'The booking service sent the widgets in a shape this console doesn’t read.')
  commit((s) => ({ ...s, widgets: r.data.widgets.map(widgetFromApi), sync: { ...s.sync, widgets: { status: 'ready', error: null } } }))
}

/**
 * @typedef {{ views: number | null, journeys: number | null, quotes: number | null, carts: number | null, orders: number | null, bookings: number | null, bookedCents: number | null, currency: string, from: string | null, to: string | null }} WidgetStats
 */

/**
 * A widget's numbers as the guest sees it, from the widget's own counters
 * (views and journeys) and its quotes, carts, orders and bookings. Booked is
 * what those bookings are worth, not money received.
 *
 * @param {any} d The API's answer — its totals on their own or under `totals`/`summary`.
 * @returns {WidgetStats}
 */
export function statsFromApi(d) {
  const t = d?.totals ?? d?.summary ?? d ?? {}
  /** @param {...unknown} vs */
  const n = (...vs) => {
    const v = vs.find((x) => typeof x === 'number' && Number.isFinite(x))
    return typeof v === 'number' ? v : null
  }
  return {
    views: n(t.views, t.view_count, t.widget_views),
    journeys: n(t.journeys, t.journeys_started, t.journey_count, t.starts),
    quotes: n(t.quotes, t.quote_count),
    carts: n(t.carts, t.cart_count),
    orders: n(t.orders, t.order_count),
    bookings: n(t.bookings, t.booking_count),
    bookedCents: n(t.booked_cents, t.booked_total_cents, t.booking_total_cents),
    currency: String(t.currency ?? d?.currency ?? 'usd'),
    from: d?.from ?? d?.period?.from ?? null,
    to: d?.to ?? d?.period?.to ?? null,
  }
}

/**
 * A widget's numbers from the booking service. The sample workspace counts
 * its own (surfaces/widget/journey/sampleApi.js, `sampleWidgetStats`).
 *
 * @param {string} id
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ ok: true, stats: WidgetStats } | { ok: false, error: string }>}
 */
export async function widgetStats(id, signal) {
  const r = await get(`${WIDGETS}/${encodeURIComponent(id)}/stats`, { signal })
  if (!r.ok) return { ok: false, error: r.error }
  return { ok: true, stats: statsFromApi(r.data) }
}

/* ---------------------------------------------------------------------------
   The sample workspace's rules
--------------------------------------------------------------------------- */

/**
 * How many of the chosen offerings a guest could see today — or, with none
 * chosen, how many at all. The API's `_on_sale`.
 *
 * @param {ReturnType<typeof getState>} s
 * @param {string[]} offeringIds
 */
export function onSale(s, offeringIds) {
  const online = lookup(s).offeringList.filter(isOnline)
  return offeringIds.length ? online.filter((o) => offeringIds.includes(o.id)).length : online.length
}

/** A public key like the API's: `wgt_` and 24 random URL-safe characters. */
function newPublicKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return `wgt_${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

const findWidget = (/** @type {string} */ id) => getState().widgets.find((w) => w.id === id) ?? null

/** @param {string} id @param {(w: Widget) => Widget} update */
function changeWidget(id, update) {
  commit((s) => ({ ...s, widgets: s.widgets.map((w) => (w.id === id ? { ...update(w), updatedAt: clockNow() } : w)) }))
}

/** Offerings the widget names that aren't this company's. @param {string[]} ids */
function unknownOffering(ids) {
  const s = getState()
  return ids.find((id) => !s.offerings.some((o) => o.id === id)) ?? null
}

/* ---------------------------------------------------------------------------
   Actions
--------------------------------------------------------------------------- */

/**
 * A new widget, as a draft. Nothing is public until it's published.
 *
 * @param {WidgetInput} input
 * @returns {Promise<SaveResult & { id?: string }>}
 */
export async function createWidget(input) {
  const problem = widgetProblem(input)
  if (problem) return fail(problem)
  if (CONNECTED) {
    const r = await post(WIDGETS, widgetToApi(input))
    if (!r.ok) return r
    const widget = widgetFromApi(r.data)
    keep(widget)
    return { ok: true, id: widget.id }
  }
  const missing = unknownOffering(input.offeringIds)
  if (missing) return fail('One of those items no longer exists. Choose again.')
  const now = clockNow()
  const s = getState()
  /** @type {Widget} */
  const widget = {
    ...tidy(input),
    id: `widget-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    publicKey: newPublicKey(),
    status: 'draft',
    publishedAt: null,
    disabledAt: null,
    createdBy: actorName(s),
    createdAt: now,
    updatedAt: now,
  }
  keep(widget)
  return { ok: true, id: widget.id }
}

/**
 * Save a widget's setup. Works on a live widget too — the change shows on
 * every site at once — but a published widget can't be left with nothing
 * on sale.
 *
 * @param {string} id
 * @param {WidgetInput} input
 * @returns {Promise<SaveResult>}
 */
export async function saveWidget(id, input) {
  const current = findWidget(id)
  if (!current) return fail('This widget no longer exists.')
  const problem = widgetProblem(input)
  if (problem) return fail(problem)
  if (CONNECTED) {
    const r = await patch(`${WIDGETS}/${id}`, widgetToApi(input))
    if (!r.ok) return r
    keep(widgetFromApi(r.data))
    return { ok: true }
  }
  if (unknownOffering(input.offeringIds)) return fail('One of those items no longer exists. Choose again.')
  if (current.status === 'published' && !onSale(getState(), input.offeringIds)) {
    return fail('A published widget needs at least one item on sale. Disable the widget first, or choose items that are on sale.')
  }
  changeWidget(id, (w) => ({ ...w, ...tidy(input) }))
  return { ok: true }
}

/**
 * Make a widget live. Refused while none of its items is on sale — there
 * would be an empty box on the operator's site.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function publishWidget(id) {
  const current = findWidget(id)
  if (!current) return fail('This widget no longer exists.')
  if (current.status === 'published') return { ok: true }
  if (CONNECTED) {
    const r = await post(`${WIDGETS}/${id}/publish`)
    if (!r.ok) return r
    keep(widgetFromApi(r.data))
    return { ok: true }
  }
  if (!onSale(getState(), current.offeringIds)) {
    return fail('This widget has nothing on sale to show. Put one of its items on sale, or choose others, then publish it.')
  }
  changeWidget(id, (w) => ({ ...w, status: 'published', publishedAt: clockNow(), disabledAt: null }))
  return { ok: true }
}

/**
 * Switch a live widget off. Copies on other sites stop showing at once;
 * nothing is deleted, and publishing brings it back.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function disableWidget(id) {
  const current = findWidget(id)
  if (!current) return fail('This widget no longer exists.')
  if (current.status !== 'published') return fail(`Only a published widget can be disabled; this one is ${current.status}.`)
  if (CONNECTED) {
    const r = await post(`${WIDGETS}/${id}/disable`)
    if (!r.ok) return r
    keep(widgetFromApi(r.data))
    return { ok: true }
  }
  changeWidget(id, (w) => ({ ...w, status: 'disabled', disabledAt: clockNow() }))
  return { ok: true }
}

/**
 * Delete a widget that isn't live. A published one is refused — disable it
 * first, so copies on other sites stop before they break.
 *
 * @param {string} id
 * @returns {Promise<SaveResult>}
 */
export async function deleteWidget(id) {
  const current = findWidget(id)
  if (!current) return { ok: true }
  if (current.status === 'published') return fail('Disable this widget first, so copies on other websites stop showing, then delete it.')
  if (CONNECTED) {
    const r = await del(`${WIDGETS}/${id}`)
    // Already gone — deleted from another screen — is what was wanted.
    if (!r.ok && r.code !== 'NOT_FOUND') return r
  }
  commit((s) => ({ ...s, widgets: s.widgets.filter((w) => w.id !== id) }))
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Region photos
--------------------------------------------------------------------------- */

/** A region's photos as the console holds them. @param {ReturnType<typeof getState>} s @param {string} regionId @returns {Photo[]} */
export const regionPhotos = (s, regionId) => s.regionPhotos.find((r) => r.regionId === regionId)?.media ?? []

/** @param {string} regionId @param {Photo[]} media */
function keepPhotos(regionId, media) {
  commit((s) => ({
    ...s,
    regionPhotos: s.regionPhotos.some((r) => r.regionId === regionId)
      ? s.regionPhotos.map((r) => (r.regionId === regionId ? { regionId, media } : r))
      : [...s.regionPhotos, { regionId, media }],
  }))
}

/**
 * Read a region's photos from the booking service. They aren't part of the
 * console's start-up — only this screen shows them.
 *
 * @param {string} regionId
 * @returns {Promise<import('./audit').Result>}
 */
export async function loadRegionPhotos(regionId) {
  if (!CONNECTED) return { ok: true }
  const r = await get(`/v2/admin/regions/${regionId}/media`)
  if (!r.ok) return r
  keepPhotos(regionId, galleryFromApi(r.data?.media ?? [], '/v2/region-media'))
  return { ok: true }
}

/**
 * Save a region's photos — exactly one cover, every photo described. The
 * cover is what a widget's region step shows.
 *
 * @param {string} regionId
 * @param {Photo[]} media
 * @returns {Promise<SaveResult>}
 */
export async function saveRegionPhotos(regionId, media) {
  const s = getState()
  if (!s.regions.some((r) => r.id === regionId)) return fail('This region no longer exists.')
  const problem = galleryProblem(media)
  if (problem) return fail(problem)
  if (!CONNECTED) {
    keepPhotos(regionId, media.map((m) => ({ ...m, caption: m.caption.trim(), alt: m.alt.trim() })))
    return { ok: true }
  }
  return saveGallery({
    before: regionPhotos(s, regionId),
    media,
    list: `/v2/admin/regions/${regionId}/media`,
    item: '/v2/admin/region-media',
    fileBase: '/v2/region-media',
    keep: (gallery) => keepPhotos(regionId, gallery),
  })
}
