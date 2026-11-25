import { lookup } from './bookings'
import { BASIS, MODES, durationLabel } from './experiences'
import { formatMoney } from './money'
import { apiPricing } from './rates'
import { platformHost } from './settings'
import { OFFERING_STATUS } from './status'
import { statusPhrase } from './yachts'

/**
 * Online booking — the items guests can book, the booking flows that group
 * them, and the book buttons and embeds that put a flow, an item or one
 * departure on the operator's own website (the FareHarbor model).
 *
 * An item is an offering — a yacht running an experience — seen as a guest
 * sees it online. It keeps no price, length or guest limit of its own: those
 * come down the offering chain (`domain/offerings.js`), so a card on someone's
 * website can't advertise a price checkout won't charge. Its title and
 * description are the offering's own headline and description.
 *
 * A booking flow is an ordered list of blocks — an item, another flow (a
 * page within the page), or a link out — and the first flow is the default,
 * what the booking page shows when a link names none. Flows nest, never in a
 * circle: `nestableFlows` offers only the flows that can't lead back.
 *
 * The code that puts a booking on a website belongs to a widget now
 * (`domain/widgets.js`, the Booking Engine's widgets); `bookingHost` below
 * is still where that code loads from.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {import('./offerings').Offering} Offering
 * @typedef {{ id: string, type: 'item', itemId: string } | { id: string, type: 'flow', flowId: string } | { id: string, type: 'link', title: string, url: string }} FlowBlock
 * @typedef {{ id: string, at: string, actor: string, action: string, reason?: string }} AuditEntry
 * @typedef {{ id: string, name: string, includeCalendar: boolean, banner: string, blocks: FlowBlock[], createdAt: string, updatedAt: string, audit: AuditEntry[] }} BookingFlow
 */

/* ---------------------------------------------------------------------------
   Items
--------------------------------------------------------------------------- */

/**
 * Whether guests can book this offering online — the booking widget's own
 * rule (`onlineCatalog`): on sale, its tour type sold online, and priced.
 * Connected, offerings are priced on rate cards rather than carrying a rate.
 *
 * @param {Offering} o
 */
export const isOnline = (o) => o.selling && o.experience.onlineBooking !== false && (apiPricing() || Boolean(o.price.amount))

/**
 * Why guests can't book this offering online, in a few words — null when they can.
 *
 * @param {Offering} o
 */
export function whyOffline(o) {
  if (o.status === 'draft') return 'Draft — activate the offering to sell it'
  if (o.status !== 'active') return `The offering is ${OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (o.status)]?.toLowerCase() ?? o.status}`
  if (o.experience.status !== 'published') return `${o.experience.name} isn’t published`
  if (o.yacht.status !== 'active') return `${o.yacht.name} is ${statusPhrase(o.yacht.status)}`
  if (o.experience.onlineBooking === false) return `${o.experience.name} is sold by staff only`
  if (!apiPricing() && !o.price.amount) return 'No price yet'
  return null
}

/**
 * The photo an item shows: the offering's own, else its yacht's, else its
 * experience's.
 *
 * @param {Offering} o
 */
const itemPhoto = (o) =>
  o.media.find((m) => m.hero) ?? o.media[0] ?? o.yacht.hero ?? o.experience.media?.find((m) => m.hero) ?? o.experience.media?.[0] ?? null

/**
 * An offering as a bookable item.
 *
 * @param {Offering} o
 */
export function itemView(o) {
  const x = o.experience
  const length = durationLabel(x)
  const shared = x.mode === 'shared'
  return {
    id: o.id,
    offering: o,
    /** The offering's headline, else its name ("Half-day charter on Serenity"). */
    title: o.headline || o.name,
    yachtName: o.yacht.name,
    /** "65′ Lagoon · Catamaran". */
    yachtLine: o.yacht.subtitle,
    experienceName: x.name,
    length,
    /** "4 hours · Private charter" — the line under a card's price. */
    headline: `${length} · ${shared ? 'Shared trip' : 'Private charter'}`,
    guests: o.capacity.value,
    from: o.price.amount,
    basis: BASIS[/** @type {keyof typeof BASIS} */ (x.basis)]?.suffix ?? 'per charter',
    photo: itemPhoto(o),
    description: o.description || x.description || '',
    /** Derived, never typed: private or shared, where it sails (its fleet), what kind of yacht. */
    tags: [MODES[/** @type {keyof typeof MODES} */ (x.mode)]?.label, o.yacht.fleet?.name || o.yacht.marina || o.yacht.regionName, o.yacht.category].filter((t) => Boolean(t)),
    status: OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (o.status)] ?? o.status,
    online: isOnline(o),
    offline: whyOffline(o),
  }
}

/** @typedef {ReturnType<typeof itemView>} Item */

/**
 * Every item that isn't retired, yacht by yacht in fleet order, then by
 * experience.
 *
 * @param {State} s
 * @returns {Item[]}
 */
export function itemsOf(s) {
  const l = lookup(s)
  const order = new Map(l.yachtList.map((y, i) => [y.id, i]))
  return l.offeringList
    .filter((o) => o.status !== 'retired')
    .sort((a, b) => (order.get(a.yachtId) ?? 0) - (order.get(b.yachtId) ?? 0) || a.experience.name.localeCompare(b.experience.name))
    .map(itemView)
}

/**
 * The item for an offering id, retired ones included (a flow may still name one).
 *
 * @param {State} s
 * @param {string} id
 */
export function itemById(s, id) {
  const o = lookup(s).resolvedOfferings.get(id)
  return o ? itemView(o) : null
}

/** "From $2,050", or what stands in for it. @param {Item} item */
export const fromLabel = (item) => (item.from ? `From ${formatMoney(item.from)}` : apiPricing() ? 'Priced by rate card' : 'No price yet')

/* ---------------------------------------------------------------------------
   Booking flows
--------------------------------------------------------------------------- */

/**
 * One block of a flow, read against the workspace: the item, the flow it
 * opens, or the link — or what's left of something since removed.
 *
 * @param {State} s
 * @param {FlowBlock} b
 */
export function blockView(s, b) {
  if (b.type === 'item') {
    const item = itemById(s, b.itemId)
    return item ? { block: b, kind: /** @type {const} */ ('item'), item, label: item.title } : { block: b, kind: /** @type {const} */ ('missing'), label: 'Removed item' }
  }
  if (b.type === 'flow') {
    const flow = s.bookingFlows.find((f) => f.id === b.flowId)
    return flow ? { block: b, kind: /** @type {const} */ ('flow'), flow, label: `Flow: ${flow.name}` } : { block: b, kind: /** @type {const} */ ('missing'), label: 'Removed flow' }
  }
  return { block: b, kind: /** @type {const} */ ('link'), title: b.title, url: b.url, label: `Link: ${b.title}` }
}

/** @typedef {ReturnType<typeof blockView>} BlockView */

/**
 * Whether flow `from` leads to flow `to` through its nested flows.
 *
 * @param {BookingFlow[]} flows
 * @param {string} from
 * @param {string} to
 */
export function reaches(flows, from, to) {
  const seen = new Set()
  const walk = (/** @type {string} */ id) => {
    if (id === to) return true
    if (seen.has(id)) return false
    seen.add(id)
    const f = flows.find((x) => x.id === id)
    return Boolean(f?.blocks.some((b) => b.type === 'flow' && walk(b.flowId)))
  }
  return walk(from)
}

/**
 * The flows that can be added to this one as a page: not itself, not already
 * in it, and none that leads back to it — a guest would go round in a circle.
 *
 * @param {BookingFlow[]} flows
 * @param {string} flowId
 */
export function nestableFlows(flows, flowId) {
  const flow = flows.find((f) => f.id === flowId)
  return flows.filter((f) => f.id !== flowId && !flow?.blocks.some((b) => b.type === 'flow' && b.flowId === f.id) && !reaches(flows, f.id, flowId))
}

/**
 * Every item a flow leads to — its own and its nested flows' — in order,
 * each once.
 *
 * @param {BookingFlow[]} flows
 * @param {string} flowId
 * @returns {string[]}
 */
export function flowItemIds(flows, flowId) {
  /** @type {string[]} */
  const out = []
  const seen = new Set()
  const walk = (/** @type {string} */ id) => {
    if (seen.has(id)) return
    seen.add(id)
    for (const b of flows.find((f) => f.id === id)?.blocks ?? []) {
      if (b.type === 'item' && !out.includes(b.itemId)) out.push(b.itemId)
      if (b.type === 'flow') walk(b.flowId)
    }
  }
  walk(flowId)
  return out
}

/** The flows that show this item directly. @param {BookingFlow[]} flows @param {string} itemId */
export const flowsWithItem = (flows, itemId) => flows.filter((f) => f.blocks.some((b) => b.type === 'item' && b.itemId === itemId))

/** The flows that open this one as a page. @param {BookingFlow[]} flows @param {string} flowId */
export const flowsNesting = (flows, flowId) => flows.filter((f) => f.blocks.some((b) => b.type === 'flow' && b.flowId === flowId))

/**
 * Why a flow can't have this name.
 *
 * @param {BookingFlow[]} flows
 * @param {string} name
 * @param {string | null} [id] The flow being renamed.
 */
export function flowNameProblem(flows, name, id = null) {
  const n = name.trim()
  if (!n) return 'Give the flow a name.'
  if (n.length > 80) return 'Keep the name under 80 characters.'
  const twin = flows.find((f) => f.id !== id && f.name.trim().toLowerCase() === n.toLowerCase())
  return twin ? `Another flow is already called ${twin.name}.` : null
}

/**
 * Why a link block can't be added.
 *
 * @param {{ title: string, url: string }} link
 */
export function linkProblem({ title, url }) {
  if (!title.trim()) return 'Give the link a title guests will see.'
  if (title.trim().length > 80) return 'Keep the title under 80 characters.'
  try {
    const u = new URL(url.trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'Use a web address starting with https://.'
  } catch {
    return 'Enter the full web address, starting with https://.'
  }
  return null
}

/**
 * The next flow id: the highest numeric id plus one, so ids stay short in a
 * link (`?flow=1257685`).
 *
 * @param {BookingFlow[]} flows
 */
export function nextFlowId(flows) {
  const top = Math.max(1000000, ...flows.map((f) => Number(f.id)).filter((n) => Number.isFinite(n)))
  return String(top + 1)
}

/* ---------------------------------------------------------------------------
   Where widgets load from
--------------------------------------------------------------------------- */

/** The address embeds load from: the operator's own domain once it's live, else the platform's. @param {State} s */
export function bookingHost(s) {
  const custom = s.workspace.domains.custom
  return custom?.status === 'active' ? custom.host : platformHost(s)
}
