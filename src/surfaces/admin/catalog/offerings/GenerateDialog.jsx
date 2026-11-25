import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Notice } from '../../../../ui/Notice'
import { generationPreview } from '../../../../domain/catalog'
import { generateOfferings } from '../../../../api/catalog'

/**
 * "Generate draft pairs" (PRD §11.3 Screen 8, §13.11 — "offerings generated
 * as a matrix, then pruned"). Shows exactly what would be created and what is
 * skipped, and why, before anything is written. Drafts never sell; each is
 * activated — or discarded — on its own.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function GenerateDialog({ state, onClose, onDone }) {
  const { create, skipped } = generationPreview(state)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const byYacht = [...new Set(create.map((c) => c.yacht.name))].map((name) => ({
    name,
    experiences: create.filter((c) => c.yacht.name === name).map((c) => c.experience.name),
  }))

  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    const result = await generateOfferings()
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(`${result.created} draft offering${result.created === 1 ? '' : 's'} created — activate the ones you’ll sell`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title="Generate draft pairs"
      description="A draft for every yacht and experience that could run together and isn’t offered yet."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!create.length || busy}>
            {create.length ? `Create ${create.length} draft${create.length === 1 ? '' : 's'}` : 'Nothing to create'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <Notice>Drafts don’t sell. Activate the pairings you want; discard the rest from the matrix — nothing sold is ever removed.</Notice>
        {create.length > 0 ? (
          <section>
            <h3 className="text-[13px] font-semibold text-ink-soft">Will be created</h3>
            <ul className="mt-2 grid gap-2 text-[13px]">
              {byYacht.map((y) => (
                <li key={y.name} className="rounded-xl border border-line bg-white px-4 py-2.5">
                  <span className="font-medium text-ink">{y.name}</span>
                  <span className="text-muted"> · {y.experiences.join(', ')}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="text-[13px] text-muted">Every eligible pairing already has an offering.</p>
        )}
        {skipped.length > 0 && (
          <section>
            <h3 className="text-[13px] font-semibold text-ink-soft">Skipped · {skipped.length}</h3>
            <ul className="mt-2 grid gap-1.5 text-[13px]">
              {skipped.map((s) => (
                <li key={`${s.yacht.id}-${s.experience.id}`} className="flex flex-wrap justify-between gap-x-4 text-muted">
                  <span>
                    <span className="text-ink-soft">{s.experience.name}</span> on {s.yacht.name}
                  </span>
                  <span>{s.reason}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </div>
    </Modal>
  )
}
