/**
 * The modal dialogs open right now, in the order they were shown — the last
 * is the one on top.
 *
 * A modal `<dialog>` covers the page and makes the rest of it inert: anything
 * outside the top dialog can't be seen through its backdrop or heard by a
 * screen reader. The toast reads this to show its confirmation inside the
 * dialog on top (ui/Toast.jsx), so "Payment recorded" is seen and heard while
 * the booking it was recorded on stays open.
 */

/** @type {HTMLDialogElement[]} */
const stack = []
/** @type {Set<() => void>} */
const listeners = new Set()

const emit = () => {
  for (const listener of listeners) listener()
}

/**
 * Note a dialog as shown. Returns the function that notes it closed.
 *
 * @param {HTMLDialogElement} dialog
 */
export function pushModal(dialog) {
  stack.push(dialog)
  emit()
  return () => {
    const at = stack.lastIndexOf(dialog)
    if (at >= 0) stack.splice(at, 1)
    emit()
  }
}

/** The dialog on top, or null when none is open. */
export function topModal() {
  return stack.at(-1) ?? null
}

/** @param {() => void} listener */
export function subscribeModals(listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
