import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { isOpenWindow, maintenanceLabel, windowLabel } from '../../../../domain/yachts'
import { allYachts, lookup } from '../../../../domain/bookings'
import { parseAmount } from '../../../../domain/money'
import { addDays, formatCalendarDate } from '../../../../domain/time'
import { addServiceEntry, completeMaintenance } from '../../../../api/fleet'

/**
 * Record work done on a hull (PRD §11.3 Screen 5 "Maintenance logs": work
 * done, vendor, cost, engine hours, next service due).
 *
 * Two ways in, one form: signing off a scheduled window — which can also put
 * a yacht that is in maintenance back into service — or logging work that
 * happened without one.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   record?: import('../../../../api/store').WorkspaceState['maintenance'][number],
 *   yachtId?: string,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function ServiceDialog({ state, record, yachtId, onClose, onDone }) {
  const today = state.workspace.today
  const signOff = Boolean(record)
  const yachts = allYachts(state).filter((y) => y.status !== 'retired')
  const [form, setForm] = useState(() => ({
    yachtId: record?.yachtId ?? (yachts.some((y) => y.id === yachtId) ? yachtId : yachts[0]?.id) ?? '',
    date: record ? (record.to < today ? record.to : today) : today,
    work: record?.reason ?? '',
    vendor: record?.vendor ?? '',
    cost: '',
    engineHours: '',
    nextServiceDue: '',
    returnToService: true,
  }))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof form>} */ patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }

  const yacht = lookup(state).yachts.get(form.yachtId)
  const otherOpen = record ? state.maintenance.filter((m) => m.id !== record.id && m.yachtId === record.yachtId && isOpenWindow(m, today) && m.from <= today) : []
  const canReturn = signOff && yacht?.status === 'maintenance' && otherOpen.length === 0
  const early = record && form.date < record.to

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    const cost_cents = form.cost.trim() ? parseAmount(form.cost) : null
    if (form.cost.trim() && cost_cents === null) return setError('Enter the cost as an amount, like 1,250 or 1250.00.')
    const engineHours = form.engineHours.trim() ? Number(form.engineHours) : null
    const common = { work: form.work, vendor: form.vendor, cost_cents, engineHours, nextServiceDue: form.nextServiceDue }
    setBusy(true)
    const result = await (record
      ? completeMaintenance(record.id, { ...common, completedOn: form.date, returnToService: canReturn && form.returnToService })
      : addServiceEntry({ ...common, yachtId: form.yachtId, date: form.date }))
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(
      record
        ? `${yacht?.name} maintenance signed off${canReturn && form.returnToService ? ' · back in service' : ''}${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`
        : `Service logged for ${yacht?.name}`,
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={signOff ? `Sign off ${yacht?.name}’s maintenance` : 'Log service'}
      description={
        record
          ? `${maintenanceLabel(record)} · ${windowLabel(record)}`
          : 'Work done without a scheduled window — a fix at the dock, a quick service.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="service-entry" disabled={busy}>
            {signOff ? 'Sign off and log work' : 'Log service'}
          </Button>
        </>
      }
    >
      <form id="service-entry" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {!signOff && (
            <Field label="Yacht" required>
              <Select value={form.yachtId} onChange={(e) => set({ yachtId: e.target.value })}>
                {yachts.map((y) => (
                  <option key={y.id} value={y.id}>{y.name}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label={signOff ? 'Finished on' : 'Date of work'} required>
            <Input type="date" value={form.date} min={record?.from} max={today} onChange={(e) => set({ date: e.target.value })} />
          </Field>
        </div>

        {early && (
          <Notice tone="success">
            Finishing early releases {formatCalendarDate(addDays(form.date, 1), 'short')}
            {addDays(form.date, 1) < record.to ? `–${formatCalendarDate(record.to, 'short')}` : ''} for booking.
          </Notice>
        )}

        <Field label="Work done" required>
          <Textarea value={form.work} onChange={(e) => set({ work: e.target.value })} rows={2} />
        </Field>
        <div className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
          <Field label="Vendor">
            <Input value={form.vendor} onChange={(e) => set({ vendor: e.target.value })} />
          </Field>
          <Field label="Cost">
            <MoneyInput value={form.cost} onChange={(e) => set({ cost: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Engine hours" hint="Reading at the end of the work.">
            <Input type="number" inputMode="numeric" min={0} value={form.engineHours} onChange={(e) => set({ engineHours: e.target.value })} />
          </Field>
          <Field label="Next service due" hint="Shows on the fleet and the yacht’s profile.">
            <Input type="date" value={form.nextServiceDue} min={addDays(form.date || today, 1)} onChange={(e) => set({ nextServiceDue: e.target.value })} />
          </Field>
        </div>

        {canReturn && (
          <Checkbox
            label={`Put ${yacht?.name} back in service`}
            description="Changes its status from Maintenance to Active, so it can be booked again."
            checked={form.returnToService}
            onChange={(e) => set({ returnToService: e.target.checked })}
          />
        )}
        {signOff && yacht?.status === 'maintenance' && otherOpen.length > 0 && (
          <Notice>{yacht.name} has another window in progress, so it stays in maintenance.</Notice>
        )}

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
