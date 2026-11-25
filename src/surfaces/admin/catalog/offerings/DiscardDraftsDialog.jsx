import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { discardableDrafts } from '../../../../domain/catalog'
import { discardOfferings } from '../../../../api/catalog'

/**
 * Prune: delete draft offerings nothing uses. Only drafts never scheduled,
 * priced, quoted or sold are listed — anything else is retired, never
 * removed. Connected, each is a delete of its own; one the booking service
 * refuses is kept and named, and the rest still go.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function DiscardDraftsDialog({ state, onClose, onDone }) {
  const drafts = discardableDrafts(state)
  const [chosen, setChosen] = useState(() => new Set(drafts.map((o) => o.id)))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const toggle = (/** @type {string} */ id, /** @type {boolean} */ on) =>
    setChosen((c) => {
      const next = new Set(c)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const submit = async () => {
    setBusy(true)
    const result = await discardOfferings([...chosen])
    setBusy(false)
    if (!result.ok) return setError(result.error)
    const done = `${result.removed} draft offering${result.removed === 1 ? '' : 's'} deleted`
    onDone(result.warning ? `${done} · ${result.warning}` : done)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title="Delete draft offerings"
      description="Drafts nothing was ever scheduled, priced or sold on. Untick any you want to keep. This can’t be undone."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={submit} disabled={!chosen.size || busy}>
            {busy ? 'Deleting…' : `Delete ${chosen.size} draft${chosen.size === 1 ? '' : 's'}`}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <ul className="grid grid-cols-2 gap-2.5 max-[600px]:grid-cols-1">
          {drafts.map((o) => (
            <li key={o.id}>
              <Checkbox
                label={o.name}
                description={`${o.capacity.value} guests · ${o.price.amount ? 'has a rate' : 'no rate yet'}`}
                checked={chosen.has(o.id)}
                onChange={(e) => toggle(o.id, e.target.checked)}
              />
            </li>
          ))}
        </ul>
        {error && <Notice tone="critical">{error}</Notice>}
      </div>
    </Modal>
  )
}
