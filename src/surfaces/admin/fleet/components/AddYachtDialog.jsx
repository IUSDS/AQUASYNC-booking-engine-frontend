import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Input, Select } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { categoriesInOrder, choosable, resolveFleet } from '../../../../domain/fleetSetup'
import { createYacht } from '../../../../api/yachts'

/**
 * Add a yacht (PRD §11.3 Screen 3). Asks only for what identifies the hull
 * and the insured guest limit — no offering may ever exceed it, so the API
 * wants it from the start. Everything else is filled in on the profile, tab
 * by tab, and the yacht stays a draft until the publish checklist passes.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   onClose: () => void,
 *   onCreated: (id: string, name: string, warning?: string) => void,
 * }} props
 */
export function AddYachtDialog({ state, onClose, onCreated }) {
  const fleets = choosable(state.fleets)
  const categories = choosable(categoriesInOrder(state.yachtCategories))
  const [form, setForm] = useState({
    name: '',
    fleetId: fleets[0]?.id ?? '',
    categoryId: '',
    insuredCapacity: '',
    builder: '',
    model: '',
    lengthFt: '',
  })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof form>} */ patch) => setForm((f) => ({ ...f, ...patch }))
  const record = fleets.find((f) => f.id === form.fleetId)
  const fleet = record ? resolveFleet(record, state) : null

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await createYacht({
      ...form,
      insuredCapacity: form.insuredCapacity === '' ? NaN : Number(form.insuredCapacity),
      lengthFt: form.lengthFt ? Number(form.lengthFt) : null,
    })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onCreated(result.id ?? '', form.name.trim(), result.warning)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a yacht"
      description="It starts as a draft. Nothing can be booked on it until you publish it."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="add-yacht" disabled={busy}>
            {busy ? 'Saving…' : 'Create draft profile'}
          </Button>
        </>
      }
    >
      <form id="add-yacht" onSubmit={submit} className="grid gap-4">
        <Field label="Yacht name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Fleet" required hint={fleet ? [fleet.regionName, fleet.marinaName && `sails from ${fleet.marinaName}`].filter(Boolean).join(' · ') || undefined : undefined}>
            <Select value={form.fleetId} onChange={(e) => set({ fleetId: e.target.value })}>
              {!fleets.length && <option value="">Add a fleet in Fleet setup first</option>}
              {fleets.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Category" required>
            <Select value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
              <option value="">Choose…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Insured guest limit" required hint="From the insurance policy. No booking can ever exceed it.">
          <Input type="number" inputMode="numeric" min={1} max={500} value={form.insuredCapacity} onChange={(e) => set({ insuredCapacity: e.target.value })} className="max-w-[140px]" />
        </Field>
        <div className="grid grid-cols-[1fr_1fr_110px] gap-4 max-[600px]:grid-cols-2">
          <Field label="Builder">
            <Input value={form.builder} onChange={(e) => set({ builder: e.target.value })} placeholder="e.g. Lagoon" />
          </Field>
          <Field label="Model">
            <Input value={form.model} onChange={(e) => set({ model: e.target.value })} placeholder="e.g. 65" />
          </Field>
          <Field label="Length · ft">
            <Input type="number" inputMode="decimal" min={10} value={form.lengthFt} onChange={(e) => set({ lengthFt: e.target.value })} />
          </Field>
        </div>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
