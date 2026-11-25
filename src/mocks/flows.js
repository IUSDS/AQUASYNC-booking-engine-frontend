import { zonedInstant } from '../domain/time'

/**
 * Booking flows on the sample workspace — how KokomoYachts groups its items
 * online (domain/embeds.js). The first is the default: what the booking page
 * shows when a link names no flow. Items are offering ids; a flow block opens
 * another flow as a page; a link goes out to the operator's own site.
 *
 * There's no booking-service endpoint for flows yet, so connected the
 * console starts with none (api/store.js) and the flow screens say so.
 */

const TZ = 'America/New_York'
const CREATED = zonedInstant('2026-03-02', '10:15', TZ)

/** @param {string} flowId @param {string[]} itemIds */
const items = (flowId, itemIds) => itemIds.map((itemId, i) => ({ id: `${flowId}-i${i + 1}`, type: /** @type {const} */ ('item'), itemId }))
/** @param {string} flowId @param {string[]} flowIds */
const pages = (flowId, flowIds) => flowIds.map((nested, i) => ({ id: `${flowId}-f${i + 1}`, type: /** @type {const} */ ('flow'), flowId: nested }))
/** @param {string} flowId @param {string} title @param {string} url */
const link = (flowId, title, url) => ({ id: `${flowId}-l1`, type: /** @type {const} */ ('link'), title, url })

/**
 * @param {string} id @param {string} name
 * @param {(import('../domain/embeds').FlowBlock)[]} blocks
 * @param {{ includeCalendar?: boolean, banner?: string }} [extra]
 */
const flow = (id, name, blocks, extra = {}) => ({
  id,
  name,
  includeCalendar: extra.includeCalendar ?? true,
  banner: extra.banner ?? '',
  blocks,
  createdAt: CREATED,
  updatedAt: CREATED,
  audit: [{ id: `${id}-a1`, at: CREATED, actor: 'Hasnat Siddiqui', action: 'Flow created' }],
})

const ALL_ONLINE = [
  'serenity-half-day', 'serenity-sunset', 'serenity-dolphin', 'serenity-celebration',
  'sea-breeze-coastal', 'sea-breeze-half-day', 'sea-breeze-celebration',
  'azure-half-day', 'wanderlust-sunset', 'wanderlust-half-day',
]

export const bookingFlows = [
  flow('1105855', 'Default booking flow', [
    ...items('1105855', ALL_ONLINE),
    ...pages('1105855', ['1136590', '1136593', '1136597']),
    link('1105855', 'Private event inquiries', 'https://kokomoyachts.example/private-events'),
  ]),
  flow('1136496', 'Serenity only', items('1136496', ['serenity-half-day', 'serenity-sunset', 'serenity-dolphin', 'serenity-celebration'])),
  flow('1136502', 'Wanderlust only', [
    ...items('1136502', ['wanderlust-sunset', 'wanderlust-half-day']),
    link('1136502', 'Wanderlust on board', 'https://kokomoyachts.example/yachts/wanderlust'),
  ]),
  flow('1136590', 'Half day', items('1136590', ['serenity-half-day', 'sea-breeze-half-day', 'azure-half-day', 'wanderlust-half-day'])),
  flow('1136593', 'Celebrations', items('1136593', ['serenity-celebration', 'sea-breeze-celebration']), { banner: 'Bring your own cake — we’ll keep it cold.' }),
  flow('1136597', 'Sunset', items('1136597', ['serenity-sunset', 'wanderlust-sunset'])),
  flow('1141185', 'Dolphins & wildlife', [
    ...items('1141185', ['serenity-dolphin']),
    link('1141185', 'What you might see', 'https://kokomoyachts.example/wildlife'),
  ]),
  flow('1220332', 'By trip length', pages('1220332', ['1136590', '1136597', '1136593'])),
  flow('1234786', 'St. Petersburg', items('1234786', ['sea-breeze-coastal', 'sea-breeze-half-day', 'sea-breeze-celebration'])),
  flow('1238325', 'Sarasota', items('1238325', ['serenity-half-day', 'serenity-sunset', 'serenity-dolphin', 'serenity-celebration', 'azure-half-day', 'wanderlust-sunset', 'wanderlust-half-day'])),
  flow('1257684', 'Kokomo Yacht Club', items('1257684', ['serenity-half-day', 'sea-breeze-coastal', 'wanderlust-half-day']), { includeCalendar: false }),
]
