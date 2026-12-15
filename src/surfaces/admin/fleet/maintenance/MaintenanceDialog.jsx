import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '../../../../ui/Field'
import { canStore } from '../../../../api/source'
import { Notice } from '../../../../ui/Notice'
import { MAINTENANCE_KINDS, isInFleet, rangesOverlap, windowDays, windowLabel } from '../../../../domain/yachts'
import { bookingsInRange } from '../../../../domain/fleet'
import { allYachts } from '../../../../domain/bookings'
import { addDays } from '../../../../domain/time'
import { scheduleMaintenance, updateMaintenance } from '../../../../api/fleet'
import { AffectedBookings } from './AffectedBookings'

/**
 * Schedule or change a maintenance window (PRD §11.3 Screen 5).
 *
 * The bookings the dates land on are listed live as the dates change, before
 * anything is saved, and the button says what saving will do: "Save window
 * and flag 2 bookings".
 *
 * A new window starts on `yachtId` from `from` when they're given (the day the
 * calendar was looking at), else tomorrow.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   record?: import('../../../../api/store').WorkspaceState['maintenance'][number],
 *   yachtId?: string,
 *   from?: string,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function MaintenanceDialog({ state, record: existing, yachtId, from, onClose, onDone }) {
  const today = state.workspace.today
  const start = from && from >= today ? from : addDays(today, 1)
  const yachts = allYachts(state).filter((y) => isInFleet(y) || y.id === existing?.yachtId)
  const [form, setForm] = useState(() => ({
    yachtId: existing?.yachtId ?? (yachts.some((y) => y.id === yachtId) ? yachtId : yachts[0]?.id) ?? '',
    kind: /** @type {keyof typeof MAINTENANCE_KINDS} */ (existing?.kind ?? 'scheduled'),
    from: existing?.from ?? start,
    to: existing?.to ?? start,
    reason: existing?.reason ?? '',
    vendor: existing?.vendor ?? '',
    blocksBookings: existing?.blocksBookings ?? true,
  }))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof form>} */ patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }
  // Connected, a window has no kind of work or vendor, and always blocks bookings.
  const details = canStore('maintenanceDetails')

  const valid = form.from && form.to && form.from <= form.to
  const affected = valid ? bookingsInRange(state, { yachtIds: [form.yachtId], from: form.from, to: form.to }) : []
  const toFlag = form.blocksBookings ? affected.filter((v) => !v.booking.flag).length : 0
  const overlaps = valid
    ? state.maintenance.filter(
        (m) => m.id !== existing?.id && m.yachtId === form.yachtId && m.status === 'scheduled' && rangesOverlap(m, form),
      )
    : []
  const yacht = yachts.find((y) => y.id === form.yachtId)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await (existing ? updateMaintenance(existing.id, form) : scheduleMaintenance(form))
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(
      `${existing ? 'Window updated' : 'Maintenance scheduled'} · ${yacht?.name} ${windowLabel(form)}${toFlag ? ` · ${toFlag} booking${toFlag === 1 ? '' : 's'} flagged` : ''}${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`,
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={existing ? 'Change maintenance window' : 'Schedule maintenance'}
      description={details ? 'All-day, in the yacht’s local time. A blocking window stops new bookings on those days.' : 'All-day, in the yacht’s local time. It stops new bookings on those days.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="maintenance-window" disabled={busy}>
            {toFlag ? `Save window and flag ${toFlag} booking${toFlag === 1 ? '' : 's'}` : 'Save window'}
          </Button>
        </>
      }
    >
      <form id="maintenance-window" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Yacht" required>
            <Select value={form.yachtId} onChange={(e) => set({ yachtId: e.target.value })} disabled={Boolean(existing)}>
              {yachts.map((y) => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </Select>
          </Field>
          {details && (
            <Field label="Kind of work" required>
              <Select value={form.kind} onChange={(e) => set({ kind: /** @type {keyof typeof MAINTENANCE_KINDS} */ (e.target.value) })}>
                {Object.entries(MAINTENANCE_KINDS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="First day" required className={details ? undefined : 'col-start-1'}>
            <Input
              type="date"
              value={form.from}
              min={existing && existing.from < today ? existing.from : today}
              onChange={(e) => set({ from: e.target.value, to: form.to < e.target.value ? e.target.value : form.to })}
            />
          </Field>
          <Field label="Last day" required hint={valid ? `${windowDays(form)} day${windowDays(form) === 1 ? '' : 's'}` : undefined}>
            <Input type="date" value={form.to} min={form.from} onChange={(e) => set({ to: e.target.value })} />
          </Field>
        </div>

        <Field label="Work to be done" required hint="Staff see this on every booking the window flags.">
          <Textarea value={form.reason} onChange={(e) => set({ reason: e.target.value })} rows={2} placeholder="e.g. Engine service — replace port injectors" />
        </Field>
        {details && (
          <Field label="Vendor">
            <Input value={form.vendor} onChange={(e) => set({ vendor: e.target.value })} placeholder="e.g. Gulf Marine Diesel" />
          </Field>
        )}
        {details && (
          <Checkbox
            label="Block bookings on these days"
            description="Turn off for work that doesn’t take the hull out — an evening survey at the dock, say. It is still recorded."
            checked={form.blocksBookings}
            onChange={(e) => set({ blocksBookings: e.target.checked })}
          />
        )}

        {overlaps.length > 0 && (
          <Notice tone="warning">
            Overlaps {overlaps.map((m) => `${m.reason} (${windowLabel(m)})`).join(' and ')} on {yacht?.name}. Both will stand — check this isn’t a duplicate.
          </Notice>
        )}

        {valid && <AffectedBookings views={affected} blocks={form.blocksBookings} />}

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
