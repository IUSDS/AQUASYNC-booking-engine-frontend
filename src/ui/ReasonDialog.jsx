import { useState } from 'react'
import { Modal } from './Modal'
import { Button } from './Button'
import { Field, Textarea } from './Field'
import { Notice } from './Notice'

/**
 * @template {{ ok: true } | { ok: false, error: string }} R
 * @typedef {R | Promise<R>} MaybeAsync
 */

/**
 * Close something with a reason — cancel a window, lift a blackout, cancel a
 * departure. The record is kept; the reason goes on it.
 *
 * `tone` and `confirmVariant` are for the ones with a consequence for a
 * customer: the notice says what happens to them, and the button looks like
 * it means it.
 *
 * `onConfirm` may answer at once or later (a save to the booking service);
 * the button waits either way. Where nothing would keep the reason,
 * `askReason={false}` leaves the field out.
 *
 * @template {{ ok: true } | { ok: false, error: string }} R
 * @param {{
 *   title: string,
 *   description?: string,
 *   notice: import('react').ReactNode,
 *   tone?: 'info' | 'warning',
 *   label: string,
 *   confirmLabel: string,
 *   confirmVariant?: 'primary' | 'destructive',
 *   askReason?: boolean,
 *   onConfirm: (reason: string) => MaybeAsync<R>,
 *   onClose: () => void,
 *   onDone: (result: R) => void,
 *   children?: import('react').ReactNode,
 * }} props
 */
export function ReasonDialog({
  title,
  description,
  notice,
  tone = 'info',
  label,
  confirmLabel,
  confirmVariant = 'primary',
  askReason = true,
  onConfirm,
  onClose,
  onDone,
  children,
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await onConfirm(reason)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(result)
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
          <Button variant={confirmVariant} type="submit" form="reason-dialog" disabled={busy}>
            {busy ? 'Saving…' : confirmLabel}
          </Button>
        </>
      }
    >
      <form id="reason-dialog" onSubmit={submit} className="grid gap-4">
        <Notice tone={tone}>{notice}</Notice>
        {children}
        {askReason && (
          <Field label={label} required>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
