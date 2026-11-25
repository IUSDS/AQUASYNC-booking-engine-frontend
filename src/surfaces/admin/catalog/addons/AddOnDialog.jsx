import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { ADDON_BASIS, ADDON_CATEGORIES, categoryLabel } from '../../../../domain/addons'
import { money, parseAmount, toAmountInput } from '../../../../domain/money'
import { saveAddOn } from '../../../../api/addons'
import { canStore } from '../../../../api/source'

/**
 * @typedef {import('../../../../api/store').WorkspaceState} State
 * @typedef {State['addons'][number]} Addon
 */

/** Minutes as hours to type — 1.5 for 90. @param {number} minutes */
const hours = (minutes) => String(Math.round((minutes / 60) * 100) / 100)

/** A typed whole number, or NaN for the rule to refuse in words. @param {string} t */
const whole = (t) => (t.trim() === '' ? NaN : Number(t))

/** @param {Addon | null} a */
function draftOf(a) {
  return {
    name: a?.name ?? '',
    description: a?.description ?? '',
    category: a?.category ?? '',
    price: a ? toAmountInput(a.price) : '',
    basis: a?.basis ?? 'flat',
    taxable: a?.taxable ?? true,
    minQuantity: String(a?.minQuantity ?? 1),
    maxQuantity: a?.maxQuantity === null || a?.maxQuantity === undefined ? (a ? '' : '1') : String(a.maxQuantity),
    leadHours: hours(a?.leadMinutes ?? 0),
    extendsMinutes: String(a?.extendsMinutes ?? 0),
    resourceId: a?.resourceId ?? '',
    unitsPer: String(a?.unitsPer ?? 1),
  }
}

/** @param {ReturnType<typeof draftOf>} d @returns {import('../../../../domain/addons').AddonInput} */
function inputOf(d) {
  const lead = d.leadHours.trim() === '' ? 0 : Number(d.leadHours)
  return {
    name: d.name,
    description: d.description,
    category: d.category,
    // An unreadable amount becomes −1, which the rule refuses in words.
    price: money(d.price.trim() ? (parseAmount(d.price) ?? -1) : -1),
    basis: d.basis,
    taxable: d.taxable,
    minQuantity: whole(d.minQuantity),
    maxQuantity: d.maxQuantity.trim() === '' ? null : Number(d.maxQuantity),
    leadMinutes: Number.isFinite(lead) ? Math.round(lead * 60) : -1,
    extendsMinutes: whole(d.extendsMinutes),
    resourceId: d.resourceId || null,
    unitsPer: whole(d.unitsPer),
  }
}

/**
 * Add an add-on to the catalog, or change one (SDD §5.9): what it is and
 * lists at, how the price multiplies out, what one booking may buy, the
 * notice it needs, and the resource it takes. A new one lands as a draft.
 *
 * @param {{ state: State, addon: Addon | null, onClose: () => void, onDone: (message: string) => void }} props
 */
export function AddOnDialog({ state, addon, onClose, onDone }) {
  const [draft, setDraft] = useState(() => draftOf(addon))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft((d) => ({ ...d, ...patch }))
    setError(null)
  }
  const units = canStore('resourceScaling')
  const resources = state.resources.filter((r) => r.status === 'active' || r.id === addon?.resourceId)
  const known = !draft.category || draft.category in ADDON_CATEGORIES

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveAddOn(addon?.id ?? null, inputOf(draft))
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(addon ? `${draft.name.trim()} saved` : `${draft.name.trim()} added as a draft`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={addon ? `Edit ${addon.name}` : 'New add-on'}
      description={addon ? undefined : 'It lands as a draft. Activate it, then offer it on the experiences it suits.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="addon-form" disabled={busy}>
            {busy ? 'Saving…' : addon ? 'Save add-on' : 'Add add-on'}
          </Button>
        </>
      }
    >
      <form id="addon-form" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 max-[600px]:grid-cols-1">
          <Field label="Name" required hint="As customers see it on the booking page.">
            <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" autoFocus placeholder="e.g. Paddleboard package" />
          </Field>
          <Field label="Category" hint="How the catalog groups it.">
            <Select value={draft.category} onChange={(e) => set({ category: e.target.value })}>
              <option value="">Uncategorised</option>
              {!known && <option value={draft.category}>{categoryLabel(draft.category)}</option>}
              {Object.entries(ADDON_CATEGORIES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description" hint="Optional — what’s included, for customers.">
          <Textarea rows={2} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>

        <div className="grid grid-cols-3 gap-4 max-[700px]:grid-cols-1">
          <Field label="Price" required>
            <MoneyInput value={draft.price} onChange={(e) => set({ price: e.target.value })} placeholder="0" />
          </Field>
          <Field label="Priced" hint={ADDON_BASIS[/** @type {keyof typeof ADDON_BASIS} */ (draft.basis)]?.description}>
            <Select value={draft.basis} onChange={(e) => set({ basis: e.target.value })}>
              {Object.entries(ADDON_BASIS).map(([value, b]) => (
                <option key={value} value={value}>
                  {b.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="self-end pb-1">
            <Checkbox label="Taxable" description="Taxes that cover add-ons apply." checked={draft.taxable} onChange={(e) => set({ taxable: e.target.checked })} />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
          <Field label="Least per booking" hint="0 lets a booking skip it.">
            <Input type="number" inputMode="numeric" min={0} value={draft.minQuantity} onChange={(e) => set({ minQuantity: e.target.value })} />
          </Field>
          <Field label="Most per booking" hint="Blank for no limit.">
            <Input type="number" inputMode="numeric" min={1} value={draft.maxQuantity} placeholder="No limit" onChange={(e) => set({ maxQuantity: e.target.value })} />
          </Field>
          <Field label="Notice · hours" hint="How long before departure it can still be added.">
            <Input type="number" inputMode="decimal" min={0} step="any" value={draft.leadHours} onChange={(e) => set({ leadHours: e.target.value })} />
          </Field>
          <Field label="Lengthens the trip · minutes" hint="0 unless it adds time, like an extra hour.">
            <Input type="number" inputMode="numeric" min={0} step={15} value={draft.extendsMinutes} onChange={(e) => set({ extendsMinutes: e.target.value })} />
          </Field>
        </div>

        <div className={units ? 'grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 max-[600px]:grid-cols-1' : 'grid'}>
          <Field label="Resource it takes" hint="From the shared inventory — how many exist is counted there, not here.">
            <Select value={draft.resourceId} onChange={(e) => set({ resourceId: e.target.value })}>
              {!addon?.resourceId && <option value="">None</option>}
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.status !== 'active' ? ' · retired' : ''}
                </option>
              ))}
            </Select>
          </Field>
          {units && (
            <Field label="Units each" hint="How many of the resource one takes.">
              <Input type="number" inputMode="numeric" min={1} max={50} value={draft.unitsPer} disabled={!draft.resourceId} onChange={(e) => set({ unitsPer: e.target.value })} />
            </Field>
          )}
        </div>

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
