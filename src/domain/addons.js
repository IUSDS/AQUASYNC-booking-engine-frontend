import { formatMoney } from './money'
import { draftOnlySentence, inUseSentence } from './removal'

/**
 * The add-on catalog (SDD §5.9): extras defined once for the company — a
 * paddleboard package, a photographer, an extra hour — and offered on the
 * tour types they suit, each tour type on its own terms.
 *
 * An add-on lands as a draft and sells only once it's active *and* offered
 * on a tour type. Its quantities bound what one booking may buy; how many
 * exist is the resource's, which an add-on points at and never counts.
 *
 * The `addonProblem` rules are the API's, run before anything is sent.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['addons'][number]} Addon
 * @typedef {{
 *   name: string, description: string, category: string,
 *   price: import('./money').Money, basis: string, taxable: boolean,
 *   minQuantity: number, maxQuantity: number | null, leadMinutes: number, extendsMinutes: number,
 *   resourceId: string | null, unitsPer: number,
 * }} AddonInput
 */

export const ADDON_STATUS = {
  draft: 'Draft',
  active: 'Active',
  retired: 'Retired',
  archived: 'Archived',
}

/** How an add-on's price multiplies out. The suffix is what follows a price. */
export const ADDON_BASIS = {
  flat: { label: 'Each', suffix: 'each', description: 'The price per unit, whatever the party or the trip.' },
  per_person: { label: 'Per person', suffix: 'per person', description: 'Times the party — every guest gets one.' },
  per_hour: { label: 'Per hour', suffix: 'per hour', description: 'Times the trip’s length in hours.' },
  per_charter: { label: 'Per charter', suffix: 'per charter', description: 'Once per booking, like a flat price, but reads as part of the charter.' },
}

/** Categories the catalog groups by. Anything else typed is kept as it is. */
export const ADDON_CATEGORIES = {
  food_beverage: 'Food & drink',
  water_toys: 'Water toys',
  services: 'Services',
  time: 'Extra time',
  celebration: 'Celebrations',
  fishing: 'Fishing',
}

/** "Water toys", or a typed category as it was typed. @param {string | null | undefined} category */
export const categoryLabel = (category) =>
  !category ? 'Uncategorised' : (ADDON_CATEGORIES[/** @type {keyof typeof ADDON_CATEGORIES} */ (category)] ?? category.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()))

/** "$80 each", "$45 per person". @param {Pick<Addon, 'price' | 'basis'>} a @param {import('./money').Money | null} [price] */
export function addonPriceLabel(a, price = null) {
  const basis = ADDON_BASIS[/** @type {keyof typeof ADDON_BASIS} */ (a.basis)]
  return `${formatMoney(price ?? a.price)} ${basis?.suffix ?? ''}`.trim()
}

/**
 * "24 hours’", "3 days’", "90 minutes’" — the notice an add-on needs, as it
 * reads before "notice".
 *
 * @param {number} minutes
 */
export function noticeWords(minutes) {
  if (minutes >= 4320 && minutes % 1440 === 0) return `${minutes / 1440} days’`
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'}’`
  return `${minutes} minutes’`
}

/** What an add-on can move to. Draft only at the start; archived is out of every list. @param {string} status */
export function nextAddonStatuses(status) {
  switch (status) {
    case 'draft':
      return ['active', 'archived']
    case 'active':
      return ['retired']
    case 'retired':
      return ['active', 'archived']
    default:
      return ['active']
  }
}

/** Only these can be offered on a tour type — a retired or archived add-on never could sell. @param {Pick<Addon, 'status'>} a */
export const attachable = (a) => a.status === 'draft' || a.status === 'active'

export const ARCHIVE_INSTEAD = 'Archive it instead — whatever bought it keeps it.'

/**
 * What uses an add-on, keyed as the booking service keys its refusal to
 * delete one (DELETE /admin/catalog/add-ons/{id}): every experience it was
 * ever offered on — a withdrawn offer too, since it still explains old
 * invoice lines — and every quote that chose it.
 *
 * @param {import('../api/store').WorkspaceState} s
 * @param {string} id
 */
export function addonUses(s, id) {
  return {
    attachments: s.experiences.filter((x) => x.addons.some((l) => l.addonId === id) || (x.retiredAddonIds ?? []).includes(id)).length,
    quotes: s.bookings.filter((b) => b.status === 'quote' && (b.addons ?? []).some((a) => a.addonId === id)).length,
  }
}

/**
 * Why an add-on can't be deleted, or null: only a draft nothing offers or
 * quoted goes; anything else is archived.
 *
 * @param {import('../api/store').WorkspaceState} s
 * @param {string} id
 */
export function addonDeleteProblem(s, id) {
  const a = s.addons.find((x) => x.id === id)
  if (!a) return 'This add-on no longer exists.'
  if (a.status !== 'draft') return draftOnlySentence('add-on', ADDON_STATUS[/** @type {keyof typeof ADDON_STATUS} */ (a.status)] ?? a.status, ARCHIVE_INSTEAD)
  return inUseSentence(a.name, addonUses(s, id), ARCHIVE_INSTEAD)
}

const isWhole = (/** @type {unknown} */ n, min = 0, max = Infinity) => Number.isInteger(n) && /** @type {number} */ (n) >= min && /** @type {number} */ (n) <= max

/**
 * Why an add-on can't be saved, or null.
 *
 * @param {State} s
 * @param {AddonInput} input
 * @param {Addon | null} before
 */
export function addonProblem(s, input, before) {
  const name = input.name.trim()
  if (!name) return 'Give the add-on a name customers will recognise.'
  if (name.length > 255) return 'Keep the name under 255 characters.'
  const clash = s.addons.find((a) => a.id !== before?.id && a.status !== 'archived' && a.name.trim().toLowerCase() === name.toLowerCase())
  if (clash) return `There is already an add-on called ${clash.name}.`
  if (input.category.trim().length > 64) return 'Keep the category under 64 characters.'
  if (!(input.price.amount_cents >= 0)) return 'Enter a price of zero or more.'
  if (!ADDON_BASIS[/** @type {keyof typeof ADDON_BASIS} */ (input.basis)]) return 'Choose how the price multiplies out.'
  if (!isWhole(input.minQuantity)) return 'The least a booking can buy is a whole number, 0 or more.'
  if (input.maxQuantity !== null && !isWhole(input.maxQuantity, 1)) return 'The most a booking can buy is a whole number, at least 1 — or blank for no limit.'
  if (input.maxQuantity !== null && input.maxQuantity < input.minQuantity) return 'The most a booking can buy can’t be below the least.'
  // The API keeps these once set: an edit can change them, not take them away.
  if (before && before.maxQuantity !== null && input.maxQuantity === null) return 'The most a booking can buy can’t be removed once it’s set — change it instead.'
  if (before?.resourceId && !input.resourceId) return 'The resource can’t be removed once it’s set — choose another instead.'
  if (!isWhole(input.leadMinutes, 0, 1576800)) return 'The notice is a whole number of minutes, up to three years.'
  if (!isWhole(input.extendsMinutes, 0, 43200)) return 'The extra time is a whole number of minutes, up to 30 days.'
  // A resource it already points at may have been retired since; a newly chosen one must be active.
  if (input.resourceId && input.resourceId !== before?.resourceId && s.resources.find((r) => r.id === input.resourceId)?.status !== 'active') {
    return 'Choose an active resource from the inventory.'
  }
  if (!isWhole(input.unitsPer, 1, 50)) return 'Each one takes 1 to 50 units of the resource.'
  return null
}
