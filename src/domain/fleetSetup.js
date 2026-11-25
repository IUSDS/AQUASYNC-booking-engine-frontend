/**
 * Fleet setup (PRD §11.3 Screen 3 "fleet groupings with region and home
 * marina defaults", SDD §4.1–4.2, §4.5): regions, marinas, the fleets that
 * pair them, the categories that say what kind of boat a yacht is, the
 * amenities a yacht can list, and the pickup points guests can be met at.
 *
 * A fleet stores links, not places. Its region gives the zone its departures
 * are shown in (yacht → region → company), and its home marina the point
 * sunset is worked out for, falling back to the region's default point.
 * `resolveFleet` fills both in, so every screen reads the same answer.
 *
 * A record in use is archived, never deleted: it stays attached wherever it
 * already is and can't be newly chosen. One nothing points at yet — made by
 * mistake — can be deleted (`checkDeleteSetup`). The API's rules, kept the
 * same on the sample workspace.
 *
 * A fleet operates in its home region and, since November 2026, in other
 * regions besides (`otherRegionIds`). The home still gives the time zone and
 * the sunset point; the others say where else its yachts sail, and a new
 * yacht in the fleet starts with all of them.
 *
 * The `check…` functions are the API's rules, run before anything is sent,
 * so a form can say what's wrong without a round trip.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['regions'][number]} Region
 * @typedef {State['marinas'][number]} Marina
 * @typedef {State['fleets'][number]} Fleet
 * @typedef {State['yachtCategories'][number]} YachtCategory
 * @typedef {State['amenityVocabulary'][number]} Amenity
 * @typedef {State['pickups'][number]} Pickup
 * @typedef {{ lat: number, lng: number }} Coordinates
 *
 * @typedef {{ name: string, timezone: string | null, coordinates: Coordinates | null }} RegionInput
 * @typedef {{ name: string, regionId: string | null, coordinates: Coordinates | null }} MarinaInput
 * @typedef {{ name: string, code: string | null, regionId: string | null, otherRegionIds: string[], homeMarinaId: string | null }} FleetInput
 * @typedef {{ name: string, slug: string | null, hullType: string | null, propulsion: string | null, displayOrder: number, icon: string | null }} CategoryInput
 * @typedef {{ name: string, group: string | null, icon: string | null, filterable: boolean }} AmenityInput
 * @typedef {{
 *   name: string, regionId: string | null, address: string, coordinates: Coordinates | null,
 *   surcharge: import('./money').Money, travelMinutes: number,
 * }} PickupInput
 */

export const HULL_TYPES = [
  { value: 'monohull', label: 'Monohull' },
  { value: 'catamaran', label: 'Catamaran' },
  { value: 'trimaran', label: 'Trimaran' },
  { value: 'rib', label: 'RIB' },
  { value: 'pontoon', label: 'Pontoon' },
]

/** The API's amenity groups (§4.5). Amenities affect search and choice, never price. */
export const AMENITY_GROUPS = [
  { value: 'comfort', label: 'Comfort' },
  { value: 'water_toys', label: 'Water toys' },
  { value: 'safety', label: 'Safety' },
  { value: 'galley', label: 'Galley' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'accessibility', label: 'Accessibility' },
]

export const PROPULSIONS = [
  { value: 'sail', label: 'Sail' },
  { value: 'power', label: 'Power' },
  { value: 'hybrid', label: 'Hybrid' },
]

/** @param {{ value: string, label: string }[]} options @param {string | null} value */
export const optionLabel = (options, value) => (value ? (options.find((o) => o.value === value)?.label ?? value) : '')

/** @param {{ status: string }} r */
export const isArchived = (r) => r.status === 'archived'

/**
 * What a picker offers: everything not archived, plus whatever is already
 * chosen — an archived value stays on the record that has it.
 *
 * @template {{ id: string, status: string }} T
 * @param {T[]} list
 * @param {string | string[] | null} [chosen]
 */
export function choosable(list, chosen = null) {
  const keep = new Set(Array.isArray(chosen) ? chosen : chosen ? [chosen] : [])
  return list.filter((r) => !isArchived(r) || keep.has(r.id))
}

/** Categories in the tenant's order: display order, then name. @param {YachtCategory[]} list */
export const categoriesInOrder = (list) => [...list].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))

/** @param {State} s @param {string | null} id */
export const categoryName = (s, id) => (id ? (s.yachtCategories.find((c) => c.id === id)?.name ?? '') : '')

/**
 * The tenant's categories for names a template gives (the charter families
 * name theirs), matched without regard to case. Names it doesn't have are
 * dropped rather than guessed.
 *
 * @param {State} s
 * @param {string[]} names
 */
export function categoryIdsByName(s, names) {
  const wanted = new Set(names.map((n) => n.toLowerCase()))
  return choosable(s.yachtCategories).filter((c) => wanted.has(c.name.toLowerCase())).map((c) => c.id)
}

/**
 * A fleet with its places filled in.
 *
 * @param {Fleet} fleet
 * @param {State} s
 */
export function resolveFleet(fleet, s) {
  const region = s.regions.find((r) => r.id === fleet.regionId) ?? null
  const marina = s.marinas.find((m) => m.id === fleet.homeMarinaId) ?? null
  // The API doesn't check zones; one this console can't format falls back like a missing one.
  const zone = region?.timezone && isTimeZone(region.timezone) ? region.timezone : null
  const others = otherIds(fleet.regionId, fleet.otherRegionIds)
  return {
    ...fleet,
    otherRegionIds: others,
    /** Every region it operates in, the home first. */
    regionIds: fleet.regionId ? [fleet.regionId, ...others] : others,
    otherRegionNames: others.map((id) => s.regions.find((r) => r.id === id)?.name).filter(Boolean),
    regionName: region?.name ?? '',
    marinaName: marina?.name ?? '',
    /** The zone its departures are shown in: the region's, else the company's. */
    timezone: zone ?? s.workspace.timezone,
    timezoneFrom: /** @type {'region' | 'company'} */ (zone ? 'region' : 'company'),
    /** Where sunset is worked out for: the home marina, else the region's default point. */
    coordinates: marina?.coordinates ?? region?.coordinates ?? null,
    coordinatesFrom: /** @type {'marina' | 'region' | null} */ (marina?.coordinates ? 'marina' : region?.coordinates ? 'region' : null),
  }
}

/** @typedef {ReturnType<typeof resolveFleet>} ResolvedFleet */

/**
 * The members of a set besides its home, once each and in a steady order —
 * how the console keeps a fleet's, yacht's or resource's other regions (and a
 * yacht's other marinas). The API lists the whole set, home first.
 *
 * @param {string | null | undefined} home
 * @param {string[] | null | undefined} ids
 */
export const otherIds = (home, ids) => [...new Set((ids ?? []).filter((id) => id && id !== home))].sort()

/** The whole set as the API takes it: the home (if any) first, then the others. @param {string | null | undefined} home @param {string[] | null | undefined} others */
export const fullSet = (home, others) => (home ? [home, ...otherIds(home, others)] : otherIds(home, others))

/**
 * Why other regions or marinas can't be saved, or null: each must be on the
 * list, and one archived since stays only if it was already there.
 *
 * @param {{ id: string, name: string, status: string }[]} list
 * @param {string[]} chosen
 * @param {string[]} had
 * @param {string} what 'region' | 'marina'
 */
export function checkOthers(list, chosen, had, what) {
  for (const id of chosen) {
    const found = list.find((r) => r.id === id)
    if (!found) return `Choose each ${what} from the list.`
    if (isArchived(found) && !had.includes(id)) return `${found.name} is archived and can’t be added.`
  }
  return null
}

/** "27.3336° N, 82.5446° W" @param {Coordinates | null} c */
export function formatCoordinates(c) {
  if (!c) return ''
  const part = (/** @type {number} */ v, /** @type {string} */ pos, /** @type {string} */ neg) => `${Math.abs(v).toFixed(4)}° ${v < 0 ? neg : pos}`
  return `${part(c.lat, 'N', 'S')}, ${part(c.lng, 'E', 'W')}`
}

/** @type {Map<string, boolean>} */
const zones = new Map()

/** Whether `Intl` knows the zone — asked once per name. @param {string} zone */
export function isTimeZone(zone) {
  let known = zones.get(zone)
  if (known === undefined) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: zone })
      known = true
    } catch {
      known = false
    }
    zones.set(zone, known)
  }
  return known
}

/** "Luxury Motor Yacht" → "luxury-motor-yacht". @param {string} text */
export const toSlug = (text) => text.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/* ---------------------------------------------------------------------------
   The API's rules
--------------------------------------------------------------------------- */

/** @param {string} what @param {string} name @param {{ id: string, name: string, status: string }[]} list @param {string | null} id */
function checkName(what, name, list, id) {
  if (!name.trim()) return `Give the ${what} a name.`
  if (name.trim().length > 255) return 'Keep the name under 255 characters.'
  const clash = list.find((r) => r.id !== id && !isArchived(r) && r.name.trim().toLowerCase() === name.trim().toLowerCase())
  return clash ? `There is already a ${what} called ${clash.name}.` : null
}

/** @param {Coordinates | null} c */
function checkCoordinates(c) {
  if (!c) return null
  if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return 'Enter both the latitude and the longitude, or neither — sunset can’t be worked out from one.'
  if (c.lat < -90 || c.lat > 90) return 'Latitude runs from -90 to 90.'
  if (c.lng < -180 || c.lng > 180) return 'Longitude runs from -180 to 180.'
  return null
}

/**
 * The API keeps a value once it's set — an edit can change it but not take
 * it away. Said here, before the save, rather than silently kept.
 *
 * @param {Record<string, unknown> | null} before
 * @param {Record<string, unknown>} after
 * @param {Record<string, string>} labels field → what to call it
 */
function checkKept(before, after, labels) {
  if (!before) return null
  for (const [field, label] of Object.entries(labels)) {
    const had = before[field] !== null && before[field] !== undefined && before[field] !== ''
    const has = after[field] !== null && after[field] !== undefined && after[field] !== ''
    if (had && !has) return `${label} can’t be removed once it’s set — change it instead.`
  }
  return null
}

/** @param {State} s @param {RegionInput} input @param {Region | null} before */
export function checkRegion(s, input, before) {
  return (
    checkName('region', input.name, s.regions, before?.id ?? null) ??
    (input.timezone && !isTimeZone(input.timezone) ? 'Choose a time zone from the list.' : null) ??
    checkCoordinates(input.coordinates) ??
    checkKept(before, input, { timezone: 'The time zone', coordinates: 'The default point' })
  )
}

/** @param {State} s @param {MarinaInput} input @param {Marina | null} before */
export function checkMarina(s, input, before) {
  return (
    checkName('marina', input.name, s.marinas, before?.id ?? null) ??
    (input.regionId && !s.regions.some((r) => r.id === input.regionId) ? 'Choose a region from the list.' : null) ??
    checkCoordinates(input.coordinates) ??
    checkKept(before, input, { regionId: 'The region', coordinates: 'The position' })
  )
}

/** @param {State} s @param {FleetInput} input @param {Fleet | null} before */
export function checkFleet(s, input, before) {
  const code = input.code?.trim() ?? ''
  const marina = input.homeMarinaId ? s.marinas.find((m) => m.id === input.homeMarinaId) : null
  return (
    checkName('fleet', input.name, s.fleets, before?.id ?? null) ??
    (code.length > 64 ? 'Keep the code under 64 characters.' : null) ??
    (code && s.fleets.some((f) => f.id !== before?.id && f.code?.toLowerCase() === code.toLowerCase()) ? 'A fleet with this code already exists.' : null) ??
    (input.regionId && !s.regions.some((r) => r.id === input.regionId) ? 'Choose a region from the list.' : null) ??
    checkOthers(s.regions, otherIds(input.regionId, input.otherRegionIds), before?.otherRegionIds ?? [], 'region') ??
    (input.homeMarinaId && !marina ? 'Choose a marina from the list.' : null) ??
    (marina && isArchived(marina) && marina.id !== before?.homeMarinaId ? `${marina.name} is archived and can’t be chosen.` : null) ??
    checkKept(before, { ...input, code }, { code: 'The code', regionId: 'The region', homeMarinaId: 'The home marina' })
  )
}

/** @param {State} s @param {CategoryInput} input @param {YachtCategory | null} before */
export function checkCategory(s, input, before) {
  const slug = input.slug?.trim() ?? ''
  return (
    checkName('category', input.name, s.yachtCategories, before?.id ?? null) ??
    (slug.length > 255 ? 'Keep the slug under 255 characters.' : null) ??
    (slug && s.yachtCategories.some((c) => c.id !== before?.id && c.slug === slug) ? 'A yacht category with this slug already exists.' : null) ??
    (input.hullType && !HULL_TYPES.some((h) => h.value === input.hullType) ? 'Choose a hull type from the list.' : null) ??
    (input.propulsion && !PROPULSIONS.some((p) => p.value === input.propulsion) ? 'Choose a propulsion from the list.' : null) ??
    (!Number.isInteger(input.displayOrder) || input.displayOrder < 0 ? 'The display order is a whole number, zero or more.' : null) ??
    ((input.icon?.length ?? 0) > 64 ? 'Keep the icon name under 64 characters.' : null) ??
    checkKept(before, { ...input, slug }, { slug: 'The slug', hullType: 'The hull type', propulsion: 'The propulsion', icon: 'The icon' })
  )
}

/** @param {State} s @param {AmenityInput} input @param {Amenity | null} before */
export function checkAmenity(s, input, before) {
  return (
    checkName('amenity', input.name, s.amenityVocabulary, before?.id ?? null) ??
    (input.group && !AMENITY_GROUPS.some((g) => g.value === input.group) ? 'Choose a group from the list.' : null) ??
    ((input.icon?.length ?? 0) > 64 ? 'Keep the icon name under 64 characters.' : null) ??
    checkKept(before, input, { group: 'The group', icon: 'The icon' })
  )
}

/**
 * A pickup point (SDD §5.9): where guests are met, what a pickup there adds
 * to the price, and how long the boat takes to get there. Archived like the
 * rest — on the API, its active flag.
 *
 * @param {State} s @param {PickupInput} input @param {Pickup | null} before
 */
export function checkPickup(s, input, before) {
  return (
    checkName('pickup point', input.name, s.pickups, before?.id ?? null) ??
    (input.regionId && !choosable(s.regions, before?.regionId).some((r) => r.id === input.regionId) ? 'Choose a region from the list.' : null) ??
    (input.address.trim().length > 500 ? 'Keep the address under 500 characters.' : null) ??
    checkCoordinates(input.coordinates) ??
    (!(input.surcharge.amount_cents >= 0) ? 'The pickup charge is zero or more.' : null) ??
    (!Number.isInteger(input.travelMinutes) || input.travelMinutes < 0 || input.travelMinutes > 1440 ? 'The time to get there is 0 to 1,440 minutes.' : null) ??
    checkKept(before, input, { regionId: 'The region', coordinates: 'The position' })
  )
}

/**
 * Whether a fleet can be archived: not while yachts are in it — they're
 * moved to another fleet first, never orphaned (SDD §4.1).
 *
 * @param {State} s
 * @param {string} fleetId
 */
export function checkArchiveFleet(s, fleetId) {
  const inside = s.yachts.filter((y) => y.fleetId === fleetId)
  if (!inside.length) return null
  return `This fleet still contains ${inside.length} yacht${inside.length === 1 ? '' : 's'}. Move ${inside.length === 1 ? 'it' : 'them'} to another fleet first — yachts are reassigned, never orphaned.`
}

/* ---------------------------------------------------------------------------
   Deleting
--------------------------------------------------------------------------- */

/** @param {number} n @param {string} one @param {string} many */
const counted = (n, one, many) => (n ? `${n} ${n === 1 ? one : many}` : '')

/**
 * What still points at a region, marina, fleet, category, amenity or pickup
 * point, as far as the console can see — the API's own list (SDD §7.1):
 *
 * - a region: fleets, yachts and resources that are in it or also operate
 *   there, and the marinas and pickup points in it;
 * - a fleet: any yacht in it, retired ones too;
 * - a category: yachts in it, and tour types that run on it;
 * - a marina: the yachts and fleets it's home to, yachts that also depart from
 *   it, and offerings that leave from it;
 * - an amenity: the yachts that list it;
 * - a pickup point: bookings and quotes that use it — which the console
 *   doesn't keep, so connected the booking service has the last word.
 *
 * @param {State} s
 * @param {'region' | 'marina' | 'fleet' | 'category' | 'amenity' | 'pickup'} kind
 * @param {string} id
 * @returns {string[]} "3 yachts", "1 marina" — empty when nothing does
 */
export function setupUses(s, kind, id) {
  /** @type {any[]} */
  const yachts = s.yachts
  if (kind === 'region') {
    const inRegion = (/** @type {any} */ r) => r.regionId === id || (r.otherRegionIds ?? []).includes(id)
    return [
      counted(s.fleets.filter(inRegion).length, 'fleet', 'fleets'),
      counted(yachts.filter(inRegion).length, 'yacht', 'yachts'),
      counted(s.marinas.filter((m) => m.regionId === id).length, 'marina', 'marinas'),
      counted(s.pickups.filter((p) => p.regionId === id).length, 'pickup point', 'pickup points'),
      counted(s.resources.filter(inRegion).length, 'resource', 'resources'),
    ].filter(Boolean)
  }
  if (kind === 'fleet') return [counted(yachts.filter((y) => y.fleetId === id).length, 'yacht', 'yachts')].filter(Boolean)
  if (kind === 'category') {
    return [
      counted(yachts.filter((y) => y.categoryId === id).length, 'yacht', 'yachts'),
      counted(s.experiences.filter((x) => (x.eligibleCategoryIds ?? []).includes(id)).length, 'tour type that runs on it', 'tour types that run on it'),
    ].filter(Boolean)
  }
  if (kind === 'marina') {
    return [
      counted(yachts.filter((y) => y.homeMarinaId === id || (y.otherMarinaIds ?? []).includes(id)).length, 'yacht', 'yachts'),
      counted(s.fleets.filter((f) => f.homeMarinaId === id).length, 'fleet', 'fleets'),
      counted(s.offerings.filter((o) => /** @type {any} */ (o).departureMarinaId === id).length, 'offering', 'offerings'),
    ].filter(Boolean)
  }
  if (kind === 'amenity') return [counted(yachts.filter((y) => y.amenities.some((/** @type {any} */ a) => a.amenityId === id)).length, 'yacht', 'yachts')].filter(Boolean)
  return []
}

/** How each kind is got out of the way when it can't be deleted. */
export const DELETE_INSTEAD = {
  region: 'Archive it instead — what is in it keeps it.',
  marina: 'Archive it instead — what points at it keeps pointing at it.',
  fleet: 'Move its yachts to another fleet first — yachts are reassigned, never orphaned — or archive it once it’s empty.',
  category: 'Archive it instead — the yachts in it keep it.',
  amenity: 'Archive it instead — the yachts that list it keep it.',
  pickup: 'Archive it instead — the bookings that use it keep it.',
}

/**
 * Why a setup record can't be deleted, or null. Only one nothing points at:
 * a delete is for a record made by mistake.
 *
 * @param {State} s
 * @param {keyof typeof DELETE_INSTEAD} kind
 * @param {string} id
 * @param {string} name
 */
export function checkDeleteSetup(s, kind, id, name) {
  const uses = setupUses(s, kind, id)
  return uses.length ? `${name} is still in use: ${uses.join(', ')}. ${DELETE_INSTEAD[kind]}` : null
}
