import { clockNow, commit, getState, newId } from './store'
import { entry, fail } from './audit'
import { canStore } from './source'
import { blockView, flowNameProblem, flowsNesting, linkProblem, nestableFlows, nextFlowId } from '../domain/embeds'

/**
 * Booking flows' actions (domain/embeds.js) — how items are grouped for
 * guests online. The booking service has no endpoint for flows yet, so these
 * change the sample workspace only; connected, every one refuses
 * (`canStore('bookingFlows')`) and the flow screens say they aren't connected.
 * Each is shaped like the endpoint that will replace it and writes an audit
 * line on the flow.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('../domain/embeds').BookingFlow} BookingFlow
 * @typedef {import('../domain/embeds').FlowBlock} FlowBlock
 * @typedef {import('./audit').Result} Result
 */

const NOT_KEPT = 'Booking flows aren’t kept by the booking service yet, so there’s nowhere to save this.'

/** @returns {Result | null} */
const refused = () => (canStore('bookingFlows') ? null : fail(NOT_KEPT))

/** @param {string} id */
const findFlow = (id) => getState().bookingFlows.find((f) => f.id === id) ?? null

/**
 * Replace one flow, stamping it changed with an audit line.
 *
 * @param {string} id
 * @param {string} action
 * @param {(flow: BookingFlow) => BookingFlow} update
 */
function changeFlow(id, action, update) {
  commit((s) => ({
    ...s,
    bookingFlows: s.bookingFlows.map((f) => (f.id === id ? { ...update(f), updatedAt: clockNow(), audit: [...f.audit, entry(s, action)] } : f)),
  }))
}

/**
 * A new flow, at the end of the list. It starts empty — items, flows and
 * links are added in the builder.
 *
 * @param {{ name: string, includeCalendar: boolean }} input
 * @returns {Result}
 */
export function createFlow({ name, includeCalendar }) {
  const no = refused()
  if (no) return no
  const s = getState()
  const problem = flowNameProblem(s.bookingFlows, name)
  if (problem) return fail(problem)
  const id = nextFlowId(s.bookingFlows)
  const now = clockNow()
  /** @type {BookingFlow} */
  const flow = { id, name: name.trim(), includeCalendar, banner: '', blocks: [], createdAt: now, updatedAt: now, audit: [entry(s, 'Flow created')] }
  commit((st) => ({ ...st, bookingFlows: [...st.bookingFlows, flow] }))
  return { ok: true, id }
}

/**
 * A flow's page settings: its name, whether guests can search it by date,
 * and a line of banner text over its items.
 *
 * @param {string} id
 * @param {{ name: string, includeCalendar: boolean, banner: string }} input
 * @returns {Result}
 */
export function saveFlowSettings(id, { name, includeCalendar, banner }) {
  const no = refused()
  if (no) return no
  const flow = findFlow(id)
  if (!flow) return fail('This flow no longer exists.')
  const problem = flowNameProblem(getState().bookingFlows, name, id)
  if (problem) return fail(problem)
  if (banner.trim().length > 140) return fail('Keep the banner under 140 characters — it’s one line over the items.')
  changeFlow(id, 'Page settings updated', (f) => ({ ...f, name: name.trim(), includeCalendar, banner: banner.trim() }))
  return { ok: true }
}

/**
 * Delete a flow. Flows that opened it as a page lose that block.
 *
 * @param {string} id
 * @returns {Result & { unlinked?: string[] }}
 */
export function deleteFlow(id) {
  const no = refused()
  if (no) return no
  const s = getState()
  const flow = findFlow(id)
  if (!flow) return fail('This flow no longer exists.')
  if (s.bookingFlows.length === 1) return fail('This is the only flow. Online booking needs a default — make another before deleting this one.')
  const nesting = flowsNesting(s.bookingFlows, id)
  commit((st) => ({
    ...st,
    bookingFlows: st.bookingFlows
      .filter((f) => f.id !== id)
      .map((f) =>
        nesting.some((n) => n.id === f.id)
          ? { ...f, blocks: f.blocks.filter((b) => !(b.type === 'flow' && b.flowId === id)), updatedAt: clockNow(), audit: [...f.audit, entry(st, `Flow page removed · ${flow.name} was deleted`)] }
          : f,
      ),
  }))
  return { ok: true, unlinked: nesting.map((f) => f.name) }
}

/**
 * Move a flow in the list. The one on top is the default.
 *
 * @param {number} from
 * @param {number} to
 * @returns {Result & { defaultName?: string, defaultChanged?: boolean }}
 */
export function moveFlow(from, to) {
  const no = refused()
  if (no) return no
  const list = [...getState().bookingFlows]
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return fail('That flow can’t move there.')
  if (from === to) return { ok: true, defaultName: list[0].name, defaultChanged: false }
  const before = list[0].id
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved)
  const defaultChanged = list[0].id !== before
  commit((s) => ({
    ...s,
    bookingFlows: list.map((f) => (defaultChanged && f.id === list[0].id ? { ...f, audit: [...f.audit, entry(s, 'Made the default flow')] } : f)),
  }))
  return { ok: true, defaultName: list[0].name, defaultChanged }
}

/**
 * Add items to a flow, each a block of its own at the end. Items already in
 * it are skipped rather than shown twice.
 *
 * @param {string} flowId
 * @param {string[]} itemIds Offering ids.
 * @returns {Result & { added?: number, skipped?: number }}
 */
export function addItemBlocks(flowId, itemIds) {
  const no = refused()
  if (no) return no
  const s = getState()
  const flow = findFlow(flowId)
  if (!flow) return fail('This flow no longer exists.')
  if (!itemIds.length) return fail('Choose at least one item to add.')
  const unknown = itemIds.find((id) => !s.offerings.some((o) => o.id === id))
  if (unknown) return fail('One of those items no longer exists. Reload the list and choose again.')
  const present = new Set(flow.blocks.flatMap((b) => (b.type === 'item' ? [b.itemId] : [])))
  const fresh = itemIds.filter((id) => !present.has(id))
  if (!fresh.length) return fail(itemIds.length === 1 ? 'That item is already in this flow.' : 'Those items are already in this flow.')
  /** @type {FlowBlock[]} */
  const blocks = fresh.map((itemId) => ({ id: newId('blk'), type: 'item', itemId }))
  changeFlow(flowId, `${fresh.length} item${fresh.length === 1 ? '' : 's'} added`, (f) => ({ ...f, blocks: [...f.blocks, ...blocks] }))
  return { ok: true, added: fresh.length, skipped: itemIds.length - fresh.length }
}

/**
 * Open another flow as a page inside this one — refused when it would lead
 * back here.
 *
 * @param {string} flowId
 * @param {string} nestedId
 * @returns {Result}
 */
export function addFlowBlock(flowId, nestedId) {
  const no = refused()
  if (no) return no
  const flows = getState().bookingFlows
  const flow = findFlow(flowId)
  const nested = findFlow(nestedId)
  if (!flow || !nested) return fail('That flow no longer exists.')
  if (!nestableFlows(flows, flowId).some((f) => f.id === nestedId)) {
    if (flow.blocks.some((b) => b.type === 'flow' && b.flowId === nestedId)) return fail(`${nested.name} is already a page in this flow.`)
    return fail(`${nested.name} already leads back to ${flow.name}, so guests would go round in a circle.`)
  }
  changeFlow(flowId, `Flow page added · ${nested.name}`, (f) => ({ ...f, blocks: [...f.blocks, { id: newId('blk'), type: 'flow', flowId: nestedId }] }))
  return { ok: true }
}

/**
 * A link out of the flow — a page on the operator's own site.
 *
 * @param {string} flowId
 * @param {{ title: string, url: string }} link
 * @returns {Result}
 */
export function addLinkBlock(flowId, link) {
  const no = refused()
  if (no) return no
  if (!findFlow(flowId)) return fail('This flow no longer exists.')
  const problem = linkProblem(link)
  if (problem) return fail(problem)
  const title = link.title.trim()
  changeFlow(flowId, `Link added · ${title}`, (f) => ({ ...f, blocks: [...f.blocks, { id: newId('blk'), type: 'link', title, url: link.url.trim() }] }))
  return { ok: true }
}

/**
 * Take a block out of a flow. The item or flow it showed is untouched.
 *
 * @param {string} flowId
 * @param {string} blockId
 * @returns {Result}
 */
export function removeBlock(flowId, blockId) {
  const no = refused()
  if (no) return no
  const flow = findFlow(flowId)
  const block = flow?.blocks.find((b) => b.id === blockId)
  if (!flow || !block) return fail('That block is already gone.')
  changeFlow(flowId, `Block removed · ${blockView(getState(), block).label}`, (f) => ({ ...f, blocks: f.blocks.filter((b) => b.id !== blockId) }))
  return { ok: true }
}

/**
 * Move a block within its flow — what guests see first.
 *
 * @param {string} flowId
 * @param {number} from
 * @param {number} to
 * @returns {Result}
 */
export function moveBlock(flowId, from, to) {
  const no = refused()
  if (no) return no
  const flow = findFlow(flowId)
  if (!flow) return fail('This flow no longer exists.')
  if (from < 0 || from >= flow.blocks.length || to < 0 || to >= flow.blocks.length) return fail('That block can’t move there.')
  if (from === to) return { ok: true }
  const blocks = [...flow.blocks]
  const [moved] = blocks.splice(from, 1)
  blocks.splice(to, 0, moved)
  changeFlow(flowId, 'Blocks reordered', (f) => ({ ...f, blocks }))
  return { ok: true }
}

/**
 * An item has been deleted: take it out of every flow that showed it.
 *
 * @param {string} itemId
 * @param {string} title What it was called, for the audit line.
 * @returns {{ ok: true, flows: string[] }}
 */
export function forgetItem(itemId, title) {
  const s = getState()
  const hit = s.bookingFlows.filter((f) => f.blocks.some((b) => b.type === 'item' && b.itemId === itemId))
  if (!hit.length) return { ok: true, flows: [] }
  commit((st) => ({
    ...st,
    bookingFlows: st.bookingFlows.map((f) =>
      hit.some((h) => h.id === f.id)
        ? { ...f, blocks: f.blocks.filter((b) => !(b.type === 'item' && b.itemId === itemId)), updatedAt: clockNow(), audit: [...f.audit, entry(st, `Item removed · ${title} was deleted`)] }
        : f,
    ),
  }))
  return { ok: true, flows: hit.map((f) => f.name) }
}
