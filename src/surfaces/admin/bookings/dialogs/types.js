/**
 * @typedef {{
 *   booking: import('../detail/types').TabProps['booking'],
 *   view: import('../detail/types').TabProps['view'],
 *   state: import('../detail/types').TabProps['state'],
 *   onClose: () => void,
 *   onOpen: (kind: string, payload?: any) => void,
 *   onDone: (message: string, nextId?: string) => void,
 * }} DialogProps
 *
 * @typedef {DialogProps & { payload?: any }} OpenDialogProps
 *
 * @typedef {Omit<DialogProps, never> & { dialog: { kind: string, payload?: any } | null }} DialogHostProps
 */

export {}
