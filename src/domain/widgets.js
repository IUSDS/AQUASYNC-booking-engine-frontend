/**
 * Booking widgets — what an operator puts on their own website (Booking
 * Engine Phases 1–3: `/v2/admin/widgets`, `/v2/public/widgets/{key}/…`).
 *
 * A widget is one of three types — a Book Button, an Item Grid or a Calendar —
 * showing either every offering on sale or a chosen few, in the operator's
 * colours. It is a draft until it's published; a published widget answers the
 * public API under its **public key**, which is all the embed code carries
 * (the key names the company — no tenant header on a stranger's website). A
 * disabled widget, a draft and an unknown key all look the same from outside.
 *
 * The guest's way through a widget is the backend's: region → experience
 * category → offering → details → date → departure → guests and extras → a
 * live quote → the cart → their details → checkout, checked. Nothing is held,
 * booked or paid before that last step; taking the booking and the payment is
 * the next phase.
 *
 * The rules here are the API's own (models.py `WidgetCreate`, `WidgetSettings`,
 * `WidgetBranding`, `BookingQuestion`), so the console refuses what the API
 * would before sending it — and the sample workspace keeps the same rules.
 *
 * @typedef {{ id: string, label: string, type: keyof typeof QUESTION_TYPES, required: boolean, options: string[], helpText: string }} BookingQuestion
 * @typedef {{
 *   defaultRegionId: string | null, columns: number, showPrices: boolean, showDescriptions: boolean,
 *   buttonLabel: string, embedHeight: number, categoryLabels: Record<string, string>,
 *   allowChildren: boolean, childAgeLimit: number, bookingQuestions: BookingQuestion[],
 * }} WidgetSettings
 * @typedef {{
 *   brandName: string, logoUrl: string, primaryColor: string, accentColor: string, textColor: string,
 *   backgroundColor: string, fontFamily: string, cornerRadius: number | null, buttonStyle: '' | 'filled' | 'pill' | 'outline',
 * }} WidgetBranding
 * @typedef {{
 *   id: string, name: string, type: keyof typeof WIDGET_TYPES, publicKey: string, status: keyof typeof WIDGET_STATUS,
 *   settings: WidgetSettings, branding: WidgetBranding, allowedOrigins: string[], offeringIds: string[],
 *   publishedAt: string | null, disabledAt: string | null, createdBy: string | null, createdAt: string, updatedAt: string,
 * }} Widget
 * @typedef {Pick<Widget, 'name' | 'type' | 'settings' | 'branding' | 'allowedOrigins' | 'offeringIds'>} WidgetInput
 */

export const WIDGET_TYPES = {
  book_button: { label: 'Book button', hint: 'A button that opens the booking popup', icon: /** @type {const} */ ('link') },
  item_grid: { label: 'Item grid', hint: 'Your trips as cards, right on the page', icon: /** @type {const} */ ('grid') },
  calendar: { label: 'Calendar', hint: 'Open dates first, then the times', icon: /** @type {const} */ ('calendar') },
}

/** The three states, as the status badge says them. */
export const WIDGET_STATUS = { draft: 'Draft', published: 'Published', disabled: 'Disabled' }

/** What a widget does when nothing is set — the API's `DEFAULT_SETTINGS`. @type {WidgetSettings} */
export const DEFAULT_SETTINGS = {
  defaultRegionId: null,
  columns: 3,
  showPrices: true,
  showDescriptions: true,
  buttonLabel: 'Book now',
  embedHeight: 720,
  categoryLabels: {},
  allowChildren: true,
  childAgeLimit: 12,
  bookingQuestions: [],
}

export const BUTTON_STYLES = { filled: 'Filled', pill: 'Pill', outline: 'Outline' }

/** The kinds of question a widget's checkout can ask (the API's `QUESTION_TYPES`). */
export const QUESTION_TYPES = {
  text: 'Short answer',
  textarea: 'Long answer',
  select: 'Choice',
  checkbox: 'Tick box',
  number: 'Number',
  email: 'Email',
  phone: 'Phone',
  date: 'Date',
}

/** How a widget gets onto a website. */
export const EMBED_FORMATS = { js: 'JavaScript', html: 'Simple HTML', link: 'Direct link', wp: 'WordPress shortcode', qr: 'QR code' }

/** A widget's public key, as the API mints it. */
export const PUBLIC_KEY = /^wgt_[A-Za-z0-9_-]{16,44}$/

/**
 * Why a departure can't be booked, in the words the API gives a guest
 * (widget_booking_util `_PUBLIC_REASONS`).
 */
export const PUBLIC_REASONS = {
  SOLD_OUT: 'This departure is fully booked.',
  NOT_ENOUGH_SPACE: 'There are not enough places left on this departure for your group.',
  GUEST_COUNT_INVALID: 'This departure cannot take a group of that size.',
  TOO_FAR_AHEAD: 'This date is not open for booking yet.',
  BOOKING_CLOSED: 'Booking for this departure has closed.',
  EXTRA_NEEDS_MORE_NOTICE: 'One of the extras needs more notice than is left before this departure.',
  EXTRA_UNAVAILABLE: 'One of the selected extras is not available on this departure.',
  OUT_OF_SEASON: 'This experience does not run on this date.',
  UNAVAILABLE: 'This departure is not available.',
}

/** What a guest can do about a problem the checkout finds (widget_cart_util `_ACTIONS`). */
export const PROBLEM_ACTIONS = { refresh: 'Update the price', change: 'Change it', remove: 'Remove it' }

const HEX = /^#[0-9a-fA-F]{6}$/
const FONT = /^[A-Za-z0-9 ,'-]{1,100}$/
const ORIGIN = /^https?:\/\/(\*\.)?[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:\d{1,5})?$/
const QUESTION_ID = /^[a-z][a-z0-9_]{0,31}$/
const CATEGORY_KEY = /^[A-Za-z0-9_ -]{1,64}$/
const markup = (/** @type {string} */ v) => /[<>]/.test(v)

/* ---------------------------------------------------------------------------
   Allowed websites
--------------------------------------------------------------------------- */

/** `HTTPS://Example.com/` → `https://example.com`; null when it isn't an origin. @param {string} origin */
export function normaliseOrigin(origin) {
  const o = origin.trim().toLowerCase().replace(/\/+$/, '')
  return ORIGIN.test(o) ? o : null
}

/**
 * Whether a page at `origin` may show the widget. No list means anywhere;
 * `https://*.example.com` covers every subdomain of example.com.
 *
 * @param {string} origin
 * @param {string[]} allowed
 */
export function originAllowed(origin, allowed) {
  if (!allowed.length) return true
  const o = origin.toLowerCase()
  return allowed.some((a) => {
    if (!a.includes('*.')) return a === o
    const [scheme, host] = a.split('://*.')
    return o.startsWith(`${scheme}://`) && o.slice(scheme.length + 3).endsWith(`.${host}`)
  })
}

/* ---------------------------------------------------------------------------
   Checking a widget before it's saved
--------------------------------------------------------------------------- */

/**
 * A question id from its label: `Celebrating anything?` → `celebrating_anything`,
 * kept unique and within the API's pattern.
 *
 * @param {string} label
 * @param {string[]} taken
 */
export function questionId(label, taken) {
  const base = (label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '') || 'question').slice(0, 28)
  let id = base
  for (let n = 2; taken.includes(id); n++) id = `${base}_${n}`
  return id
}

/** Why a booking question can't be saved, or null. @param {BookingQuestion} q */
export function questionProblem(q) {
  const name = q.label.trim() || 'A question'
  if (!q.label.trim()) return 'Every question needs a label.'
  if (q.label.trim().length > 120) return `“${name}” is over 120 characters.`
  if (markup(q.label) || markup(q.helpText)) return `“${name}” can’t contain < or >.`
  if (!QUESTION_ID.test(q.id)) return `“${name}” needs an id of lowercase letters, digits and _.`
  if (q.helpText.trim().length > 200) return `The help text of “${name}” is over 200 characters.`
  if (q.type === 'select') {
    const options = q.options.map((o) => o.trim())
    if (options.length < 2) return `“${name}” is a choice — give it at least two options.`
    if (options.length > 20) return `“${name}” has more than 20 options.`
    if (options.some((o) => !o || o.length > 60 || markup(o))) return `Each option of “${name}” is 1 to 60 characters, without < or >.`
    if (new Set(options).size !== options.length) return `The options of “${name}” must all be different.`
  }
  return null
}

/**
 * Why a widget can't be saved as it is, or null — the API's validation, in
 * the console's words.
 *
 * @param {WidgetInput} w
 */
export function widgetProblem(w) {
  const name = w.name.trim()
  if (!name) return 'Give the widget a name — it’s how you’ll find it here.'
  if (name.length > 120) return 'Keep the name under 120 characters.'
  if (markup(name)) return 'The name can’t contain < or >.'
  if (!WIDGET_TYPES[w.type]) return 'Choose a widget type.'
  if (w.offeringIds.length > 500) return 'A widget can show at most 500 items.'

  const s = w.settings
  const label = s.buttonLabel.trim()
  if (!label || label.length > 40) return 'The button label is 1 to 40 characters.'
  if (markup(label)) return 'The button label can’t contain < or >.'
  if (!Number.isInteger(s.columns) || s.columns < 1 || s.columns > 6) return 'Cards per row is 1 to 6.'
  if (!Number.isInteger(s.embedHeight) || s.embedHeight < 300 || s.embedHeight > 2400) return 'The frame height is 300 to 2400 pixels.'
  if (!Number.isInteger(s.childAgeLimit) || s.childAgeLimit < 0 || s.childAgeLimit > 17) return 'The children’s age limit is 0 to 17.'
  const labels = Object.entries(s.categoryLabels)
  if (labels.length > 30) return 'At most 30 renamed categories.'
  for (const [key, text] of labels) {
    if (!CATEGORY_KEY.test(key)) return `“${key}” isn’t a category key.`
    if (!text.trim() || text.trim().length > 40 || markup(text)) return 'A category’s name is 1 to 40 characters, without < or >.'
  }
  if (s.bookingQuestions.length > 15) return 'Ask at most 15 questions.'
  const ids = s.bookingQuestions.map((q) => q.id)
  if (new Set(ids).size !== ids.length) return 'Two questions have the same id.'
  for (const q of s.bookingQuestions) {
    const problem = questionProblem(q)
    if (problem) return problem
  }

  const b = w.branding
  if (b.brandName.trim().length > 100) return 'Keep the brand name under 100 characters.'
  if (markup(b.brandName)) return 'The brand name can’t contain < or >.'
  if (b.logoUrl.trim() && (!/^https?:\/\/[^\s<>"']+$/.test(b.logoUrl.trim()) || b.logoUrl.trim().length > 1024)) return 'The logo is a web address starting with https://.'
  for (const [key, words] of /** @type {const} */ ([['primaryColor', 'main'], ['accentColor', 'accent'], ['textColor', 'text'], ['backgroundColor', 'background']])) {
    if (b[key] && !HEX.test(b[key])) return `The ${words} colour is a hex value like #1A73E8.`
  }
  if (b.fontFamily.trim() && !FONT.test(b.fontFamily.trim())) return 'A font is letters, digits, spaces, commas, apostrophes and hyphens.'
  if (b.cornerRadius !== null && (!Number.isInteger(b.cornerRadius) || b.cornerRadius < 0 || b.cornerRadius > 32)) return 'The corner radius is 0 to 32 pixels.'

  if (w.allowedOrigins.length > 20) return 'Allow at most 20 websites.'
  const bad = w.allowedOrigins.find((o) => !normaliseOrigin(o))
  if (bad !== undefined) return `“${bad}” isn’t a website address — use https://example.com, with no path.`
  return null
}

/* ---------------------------------------------------------------------------
   Words the guest sees
--------------------------------------------------------------------------- */

/** A tour type's family as a category key — `other` for one with none. @param {string | null | undefined} family */
export const categoryKey = (family) => family || 'other'

/**
 * A category's name: the operator's own for this widget, else the family
 * made readable (`half_day` → `Half Day`).
 *
 * @param {string} key
 * @param {Record<string, string>} labels
 */
export function categoryLabel(key, labels) {
  if (labels[key]) return labels[key]
  if (key === 'other') return 'Other Experiences'
  return key.replace(/[_-]/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase())
}

/** `240` → `4 hours`, `90` → `1 hour 30 minutes` — the API's `duration_label`. @param {number} minutes */
export function durationLabel(minutes) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  const parts = []
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`)
  if (rest || !parts.length) parts.push(`${rest} minute${rest === 1 ? '' : 's'}`)
  return parts.join(' ')
}

/* ---------------------------------------------------------------------------
   The operator's look
--------------------------------------------------------------------------- */

/**
 * Branding in the API's names, empty fields as null (which clears them).
 *
 * @param {WidgetBranding} b
 */
export function brandingToApi(b) {
  const or = (/** @type {string} */ v) => v.trim() || null
  return {
    brand_name: or(b.brandName),
    logo_url: or(b.logoUrl),
    primary_color: or(b.primaryColor)?.toLowerCase() ?? null,
    accent_color: or(b.accentColor)?.toLowerCase() ?? null,
    text_color: or(b.textColor)?.toLowerCase() ?? null,
    background_color: or(b.backgroundColor)?.toLowerCase() ?? null,
    font_family: or(b.fontFamily),
    corner_radius: b.cornerRadius,
    button_style: b.buttonStyle || null,
  }
}

/**
 * A widget's branding as the design tokens its screens read, so every
 * component draws in the operator's colours unchanged: the main colour is the
 * accent, the corner radius rounds cards and buttons, a pill rounds buttons
 * fully. Fields left empty keep the platform's.
 *
 * @param {Partial<{ primary_color: string | null, accent_color: string | null, text_color: string | null, background_color: string | null, font_family: string | null, corner_radius: number | null, button_style: string | null }>} b The API's names.
 * @returns {import('react').CSSProperties}
 */
export function brandVars(b) {
  /** @type {Record<string, string>} */
  const vars = {}
  if (b.primary_color) {
    vars['--color-accent'] = b.primary_color
    vars['--color-accent-strong'] = `color-mix(in srgb, ${b.primary_color} 80%, #000)`
    vars['--color-accent-wash'] = `color-mix(in srgb, ${b.primary_color} 11%, #fff)`
  }
  if (b.accent_color) vars['--aq-accent'] = b.accent_color
  if (b.text_color) {
    vars['--color-ink'] = b.text_color
    vars['--color-ink-soft'] = b.text_color
  }
  if (b.background_color) vars['--aq-background'] = b.background_color
  if (typeof b.corner_radius === 'number') {
    vars['--radius-card'] = `${Math.max(b.corner_radius, 4) + 6}px`
    vars['--radius-btn'] = `${b.corner_radius}px`
  }
  if (b.button_style === 'pill') vars['--radius-btn'] = '999px'
  if (b.font_family) {
    const font = `${b.font_family}, ui-sans-serif, system-ui, Arial, sans-serif`
    vars['--font-sans'] = font
    vars['--font-display'] = font
    vars.fontFamily = font
  }
  return /** @type {import('react').CSSProperties} */ (vars)
}

/* ---------------------------------------------------------------------------
   Embed code
--------------------------------------------------------------------------- */

/**
 * A widget's booking page. Embedded (`embed=1`) it drops its own header and
 * sizes the frame that holds it.
 *
 * @param {string} origin `https://kokomoyachts.aquasync.app`
 * @param {string} key
 * @param {{ embed?: boolean }} [options]
 */
export const widgetUrl = (origin, key, { embed = false } = {}) => `${origin}/book/${key}${embed ? '?embed=1' : ''}`

/** Safe in a double-quoted attribute. @param {string} v */
const attr = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
/** Safe as element text. @param {string} v */
const text = (v) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * The code that puts a widget on a website. The script reads the widget when
 * the page loads — its type, label and height — so a change made here shows
 * on every site at once, with no new code to paste.
 *
 * @param {keyof typeof EMBED_FORMATS} format
 * @param {{ origin: string, widget: Pick<Widget, 'publicKey' | 'name' | 'type' | 'settings'>, company: string }} o
 */
export function embedCode(format, { origin, widget, company }) {
  const key = widget.publicKey
  if (format === 'link' || format === 'qr') return widgetUrl(origin, key)
  if (format === 'js') return `<script src="${origin}/embed.js" data-widget="${key}" async></script>`
  if (format === 'wp') return `[aquasync_widget key="${key}"]`
  const comment = `<!-- ${text(company)} · ${text(widget.name).replace(/--/g, '—')} -->`
  if (widget.type === 'book_button') {
    return `${comment}\n<a href="${attr(widgetUrl(origin, key))}" target="_blank" rel="noopener">${text(widget.settings.buttonLabel)}</a>`
  }
  return `${comment}\n<iframe src="${attr(widgetUrl(origin, key, { embed: true }))}" title="Book with ${attr(company)}" width="100%" height="${widget.settings.embedHeight}" style="border:0" loading="lazy"></iframe>`
}
