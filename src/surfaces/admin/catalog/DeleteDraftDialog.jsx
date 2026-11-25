import { useState } from 'react'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'

/**
 * Delete a draft the catalog made by mistake — a tour type, an offering, an
 * add-on. The booking service deletes only a draft nothing uses, so what
 * stands in the way is said here before the button, when the console can
 * already see it, and in the booking service's own count when it refuses.
 * Either way the non-destructive way out — retire it, archive it — sits
 * beside it.
 *
 * @param {{
 *   title: string,
 *   description?: string,
 *   problem: string | null,
 *   children: import('react').ReactNode,
 *   confirmLabel: string,
 *   onDelete: () => Promise<{ ok: boolean, error?: string }>,
 *   instead?: { label: string, onClick: () => void } | null,
 *   onClose: () => void,
 *   onDeleted: () => void,
 * }} props
 */
export function DeleteDraftDialog({ title, description, problem, children, confirmLabel, onDelete, instead = null, onClose, onDeleted }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  // As it stood when the dialog opened: once the delete lands, the record is gone and the check would say so.
  const [known] = useState(problem)
  const blocked = known ?? error

  const remove = async () => {
    setBusy(true)
    const result = await onDelete()
    setBusy(false)
    if (!result.ok) return setError(result.error ?? 'It couldn’t be deleted.')
    onDeleted()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={
        blocked ? (
          <>
            <Button onClick={onClose}>Keep it</Button>
            {instead && (
              <Button variant="danger" onClick={instead.onClick}>
                {instead.label}
              </Button>
            )}
          </>
        ) : (
          <>
            <Button onClick={onClose}>Keep it</Button>
            <Button variant="destructive" disabled={busy} onClick={remove}>
              {busy ? 'Deleting…' : confirmLabel}
            </Button>
          </>
        )
      }
    >
      {blocked ? (
        <Notice tone={known ? 'warning' : 'critical'} title="It can’t be deleted">
          {blocked}
        </Notice>
      ) : (
        <div className="grid gap-3 text-[13px] leading-relaxed text-ink-soft">{children}</div>
      )}
    </Modal>
  )
}
