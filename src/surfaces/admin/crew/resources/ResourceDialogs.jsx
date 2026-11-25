import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Input, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { CheckList } from '../../../../ui/CheckList'
import { RESOURCE_KINDS, plural } from '../../../../domain/resources'
import { choosable, isArchived, otherIds } from '../../../../domain/fleetSetup'
import { allYachts } from '../../../../domain/bookings'
import { addOutOfService, saveResource } from '../../../../api/resources'
import { canStore } from '../../../../api/source'

/**
 * Add or edit a resource: what it is, how many the company owns, the region
 * it serves (or every region), and how long it's tied up after a trip
 * (charging, rinsing, the run back).
 *
 * Connected, the booking service keeps the name, kind, quantity and regions,
 * and the yachts it's limited to; the unit, turnaround and note aren't asked.
 *
 * Regions and yachts are checked together: a yacht must be on the list (if
 * there is one) and operate in one of the regions (if there are any).
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   resource: import('../../../../api/store').WorkspaceState['resources'][number] | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function ResourceDialog({ state, resource: r, onClose, onDone }) {
  const details = canStore('resourceDetails')
  const regions = choosable(state.regions, r?.regionId ?? null)
  const [name, setName] = useState(r?.name ?? '')
  const [regionId, setRegionId] = useState(r?.regionId ?? '')
  const [otherRegionIds, setOtherRegionIds] = useState(/** @type {string[]} */ (r?.otherRegionIds ?? []))
  const [yachtIds, setYachtIds] = useState(/** @type {string[]} */ (r?.yachtIds ?? []))
  const yachts = allYachts(state).filter((y) => y.status !== 'retired' || yachtIds.includes(y.id))
  const [kind, setKind] = useState(r?.kind ?? 'water_toy')
  const [unit, setUnit] = useState(r?.unit ?? '')
  const [quantity, setQuantity] = useState(String(r?.quantity ?? 1))
  const [buffer, setBuffer] = useState(String(r?.bufferMinutes ?? 0))
  const [note, setNote] = useState(r?.note ?? '')
  const [openedAt] = useState(r?.updatedAt ?? null)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveResource(
      r?.id ?? null,
      { name, kind, unit, quantity: Number(quantity), bufferMinutes: Number(buffer), note, regionId: regionId || null, otherRegionIds: otherIds(regionId || null, otherRegionIds), yachtIds },
      openedAt,
    )
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(r ? `${name.trim()} saved` : `${name.trim()} added to the inventory`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={r ? `Edit ${r.name}` : 'Add a resource'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="resource" disabled={busy}>
            {busy ? 'Saving…' : r ? 'Save' : 'Add resource'}
          </Button>
        </>
      }
    >
      <form id="resource" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="E-foils" />
          </Field>
          <Field label="Kind">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(RESOURCE_KINDS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Owned" required>
            <Input type="number" inputMode="numeric" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </Field>
          <Field label="Home region" hint="One in a region serves only yachts there.">
            <Select value={regionId} onChange={(e) => setRegionId(e.target.value)}>
              {!r?.regionId && <option value="">Every region</option>}
              {regions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
          {details && (
            <>
              <Field label="One of them is a…" hint="For sentences like “2 boards free”.">
                <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="board" />
              </Field>
              <Field label="Turnaround · minutes" hint="Tied up after each trip.">
                <Input type="number" inputMode="numeric" min={0} value={buffer} onChange={(e) => setBuffer(e.target.value)} />
              </Field>
            </>
          )}
        </div>
        {regionId && (
          <CheckList
            legend="Also kept for"
            options={choosable(state.regions, r?.otherRegionIds ?? [])
              .filter((g) => g.id !== regionId)
              .map((g) => ({ id: g.id, label: g.name, sub: isArchived(g) ? 'Archived' : undefined }))}
            value={otherIds(regionId, otherRegionIds)}
            onChange={setOtherRegionIds}
            empty="There’s only one region."
            hint="Shared kit — the same units serve yachts in each of these, one trip at a time."
          />
        )}
        <CheckList
          legend="Only for these yachts"
          options={yachts.map((y) => ({ id: y.id, label: y.name, sub: [y.regionName, ...y.otherRegionNames].filter(Boolean).join(' + ') || undefined }))}
          value={yachtIds}
          onChange={setYachtIds}
          empty="No yachts yet."
          hint={
            yachtIds.length
              ? `Only these yachts can take it${regionId ? ', and only while they operate in one of its regions' : ''}. A yacht in the same region that isn’t ticked can’t.`
              : `Tick none for every yacht${regionId ? ' in its regions' : ''}.`
          }
        />
        {details && (
          <Field label="Note for staff">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Units away for repair, hire or replacement for some days. If trips already
 * hold more than is left, they're named afterwards — nothing is taken from
 * them.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   resource: import('../../../../api/store').WorkspaceState['resources'][number],
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function OutOfServiceDialog({ state, resource: r, onClose, onDone }) {
  const [count, setCount] = useState('1')
  const [from, setFrom] = useState(state.workspace.today)
  const [to, setTo] = useState(state.workspace.today)
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = addOutOfService(r.id, { from, to, count: Number(count), reason })
    if (!result.ok) return setError(result.error)
    const n = Number(count)
    onDone(result.short ? `${n} ${plural(r, n)} out of service — that leaves trips short; see the warning` : `${n} ${plural(r, n)} out of service`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${r.name} out of service`}
      description={`${r.quantity} owned. Trips that already hold more than is left keep their allocation and show a warning.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="out-of-service">
            Record
          </Button>
        </>
      }
    >
      <form id="out-of-service" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-3 gap-4 max-[600px]:grid-cols-1">
          <Field label="How many" required>
            <Input type="number" inputMode="numeric" min={1} max={r.quantity} value={count} onChange={(e) => setCount(e.target.value)} />
          </Field>
          <Field label="From" required>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Until" required>
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <Field label="Why" required>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="At the repair shop" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
