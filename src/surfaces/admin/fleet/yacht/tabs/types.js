/**
 * Shared prop shapes for the yacht profile tabs.
 *
 * @typedef {import('../../../../../api/store').WorkspaceState} State
 * @typedef {State['yachts'][number]} YachtRecord
 * @typedef {import('../../../../../domain/yachts').Yacht} Yacht
 */

/**
 * @template D
 * @typedef {{
 *   state: State,
 *   yacht: Yacht,
 *   record: YachtRecord,
 *   draft: D,
 *   setDraft: (next: D) => void,
 *   canEdit: boolean,
 * }} TabProps
 */

export {}
