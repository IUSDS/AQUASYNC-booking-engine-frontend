import { blockOn, maintenanceLabel, windowLabel } from '../../../domain/yachts'
import { canDeleteWindow } from '../../../api/fleet'

/**
 * Blocking a hull from the calendar — the same maintenance windows and
 * blackouts as Fleet · Maintenance & blackouts, started from the day being
 * looked at, and changed or lifted from the day they cover.
 *
 * Both are whole days in the yacht's local time: that is what a window and a
 * blackout are, here and on the booking service.
 *
 * @typedef {import('../fleet/maintenance/MaintenanceDialogs').FleetDialog} FleetDialog
 * @typedef {{ key: string, label: string, sub?: string, icon: import('../../../ui/Icon').IconName, danger?: boolean, dialog: NonNullable<FleetDialog> }} BlockAction
 */

/**
 * Ways to block a yacht from a day: a maintenance window, or a blackout.
 *
 * @param {{ id: string, name: string } | null} yacht null — no yacht chosen yet; the dialog asks
 * @param {string} date
 * @returns {BlockAction[]}
 */
export function newBlocks(yacht, date) {
  return [
    {
      key: 'maintenance',
      label: yacht ? `Block ${yacht.name} for maintenance` : 'Block a yacht for maintenance',
      sub: 'Takes the hull out of service from this day, for as many days as the work needs. Bookings on those days are flagged for re-accommodation — never cancelled.',
      icon: 'wrench',
      dialog: { kind: 'maintenance', yachtId: yacht?.id, from: date },
    },
    {
      key: 'blackout',
      label: 'Add a blackout',
      sub: yacht
        ? `Closes the day to charters on ${yacht.name}, or on more yachts — a holiday, a harbour closure, a private event.`
        : 'Closes days to charters on the yachts you choose — a holiday, a harbour closure, a private event.',
      icon: 'calendar',
      dialog: { kind: 'blackout', yachtIds: yacht ? [yacht.id] : undefined, from: date },
    },
  ]
}

/**
 * What blocks a yacht on a day, in words, and what can be done about it there
 * and then — change it, sign the work off, cancel or lift it.
 *
 * @param {import('../../../api/store').WorkspaceState} state
 * @param {string} yachtId
 * @param {string} date
 */
export function blockHere(state, yachtId, date) {
  const block = blockOn(state, yachtId, date)
  if (!block) return null
  const today = state.workspace.today

  if (block.type === 'maintenance') {
    const w = /** @type {import('../../../api/store').WorkspaceState['maintenance'][number]} */ (block.record)
    /** @type {(BlockAction | false)[]} */
    const actions = [
      { key: 'edit', label: 'Change the window', icon: 'pencil', dialog: { kind: 'editWindow', record: w } },
      w.from <= today && { key: 'signoff', label: 'Sign the work off', icon: 'check', dialog: { kind: 'signoff', record: w } },
      { key: 'cancel', label: 'Cancel the window', icon: 'close', danger: true, dialog: { kind: 'cancelWindow', record: w } },
      canDeleteWindow(state, w) && { key: 'delete', label: 'Delete it — scheduled by mistake', icon: 'trash', danger: true, dialog: { kind: 'deleteWindow', record: w } },
    ]
    return {
      type: /** @type {const} */ ('maintenance'),
      title: maintenanceLabel(w),
      detail: `${w.reason} · ${windowLabel(w)}`,
      actions: /** @type {BlockAction[]} */ (actions.filter(Boolean)),
    }
  }

  const b = /** @type {import('../../../api/store').WorkspaceState['blackouts'][number]} */ (block.record)
  return {
    type: /** @type {const} */ ('blackout'),
    title: b.name,
    detail: `${b.reason || 'Closed to charters'} · ${windowLabel(b)}`,
    actions: /** @type {BlockAction[]} */ ([
      { key: 'edit', label: 'Change the blackout', icon: 'pencil', dialog: { kind: 'editBlackout', record: b } },
      { key: 'lift', label: 'Lift the blackout', icon: 'close', danger: true, dialog: { kind: 'lift', record: b } },
    ]),
  }
}
