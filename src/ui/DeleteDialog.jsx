import { useState } from 'react'
import { Modal } from './Modal'
import { Button } from './Button'
import { Notice } from './Notice'

/**
 * @typedef {{ ok: true } | { ok: false, error: string, conflict?: boolean }} Result
 */

/**
 * Delete something made by mistake — for good, unlike closing or archiving.
 * The body says what goes with it. If the delete is refused because the
 * thing is in use (a 409 from the booking service, or the same rule on the
 * sample workspace), the refusal is shown and, where there is one, the
 * gentler way out sits beside it: archive, pause, close or deactivate.
 *
 * `blocked` says up front that it's in use — what the screen already knows —
 * so the delete is offered disabled and the way out straight away.
 *
 * @param {{
 *   title: string,
 *   description?: string,
 *   children?: import('react').ReactNode,
 *   confirmLabel?: string,
 *   blocked?: import('react').ReactNode,
 *   onConfirm: () => Result | Promise<Result>,
 *   onClose: () => void,
 *   onDone: (result: Result) => void,
 *   instead?: { label: string, run: () => Result | Promise<Result>, done: (result: Result) => void } | null,
 * }} props
 */
export function DeleteDialog({ title, description, children, confirmLabel = 'Delete', blocked = null, onConfirm, onClose, onDone, instead = null }) {
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [refused, setRefused] = useState(false)
  const [busy, setBusy] = useState(/** @type {'delete' | 'instead' | null} */ (null))
  const stuck = refused || Boolean(blocked)

  const confirm = async () => {
    setBusy('delete')
    const result = await onConfirm()
    setBusy(null)
    if (!result.ok) {
      setError(result.error)
      setRefused(Boolean(result.conflict))
      return
    }
    onDone(result)
  }
  const fallback = async () => {
    if (!instead) return
    setBusy('instead')
    const result = await instead.run()
    setBusy(null)
    if (!result.ok) return setError(result.error)
    instead.done(result)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          {stuck && instead && (
            <Button variant="primary" disabled={busy !== null} onClick={fallback}>
              {busy === 'instead' ? 'Saving…' : instead.label}
            </Button>
          )}
          {!(refused && instead) && (
            <Button variant="destructive" disabled={busy !== null || Boolean(blocked)} onClick={confirm}>
              {busy === 'delete' ? 'Deleting…' : confirmLabel}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4">
        {blocked ? <Notice tone="warning">{blocked}</Notice> : children}
        {error && (
          <Notice tone={refused ? 'warning' : 'critical'} title={refused ? 'It can’t be deleted' : undefined}>
            {error}
          </Notice>
        )}
      </div>
    </Modal>
  )
}
