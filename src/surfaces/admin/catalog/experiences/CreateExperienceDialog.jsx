import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Input } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { FAMILIES } from '../../../../domain/families'
import { BASIS, MODES, durationLabel } from '../../../../domain/experiences'
import { createExperience } from '../../../../api/tourTypes'
import { canStore } from '../../../../api/source'
import { cx } from '../../../../lib/cx'

/**
 * Create an experience from one of the nine charter families (SDD §5.3, PRD
 * §13.11). The family fills in a sensible starting point — mode, length,
 * variants, crew, terms, questions — which the builder then edits. It stays a
 * draft until it is published. Connected, it fills in what the booking
 * service keeps: length, mode, buffers, window and variants.
 *
 * @param {{
 *   onClose: () => void,
 *   onCreated: (id: string, name: string, warning?: string) => void,
 * }} props
 */
export function CreateExperienceDialog({ onClose, onCreated }) {
  const [family, setFamily] = useState(/** @type {keyof typeof FAMILIES} */ ('private_charter'))
  const [name, setName] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const pricing = canStore('tourTypePricing')

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await createExperience({ family, name: name.trim() || FAMILIES[family].label })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onCreated(result.id ?? '', name.trim() || FAMILIES[family].label, result.warning)
  }

  return (
    <Modal
      open
      size="xwide"
      onClose={onClose}
      title="Create an experience"
      description="Start from the kind of trip it is. Everything it fills in can be changed — it stays a draft until you publish it."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="create-experience" disabled={busy}>
            Create draft
          </Button>
        </>
      }
    >
      <form id="create-experience" onSubmit={submit} className="grid gap-5">
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">Starting point</legend>
          <div className="grid grid-cols-3 gap-2.5 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
            {Object.entries(FAMILIES).map(([key, f]) => {
              const t = f.template
              const selected = family === key
              return (
                <label
                  key={key}
                  className={cx(
                    'flex cursor-pointer flex-col gap-1.5 rounded-2xl border px-4 py-3.5 transition-colors',
                    selected ? 'border-accent bg-accent-wash/60 ring-2 ring-accent/15' : 'border-field-line bg-white/70 hover:bg-white',
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="family"
                      value={key}
                      checked={selected}
                      onChange={() => setFamily(/** @type {keyof typeof FAMILIES} */ (key))}
                      className="size-4 accent-accent"
                    />
                    <span className="text-sm font-medium text-ink">{f.label}</span>
                  </span>
                  <span className="pl-[26px] text-xs leading-relaxed text-muted">{f.blurb}</span>
                  <span className="pl-[26px] text-[11px] font-medium text-ink-soft">
                    {MODES[t.mode].label} · {durationLabel({ durationMinutes: t.durationMinutes, variants: t.variants })}
                    {pricing && ` · ${BASIS[t.basis].label.toLowerCase()}`}
                    {!t.onlineBooking && canStore('onlineBooking') && ' · quote only'}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <Field label="Name" hint={`Leave blank to call it “${FAMILIES[family].label}”. Customers see this name.`}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={FAMILIES[family].label} autoComplete="off" />
        </Field>

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
