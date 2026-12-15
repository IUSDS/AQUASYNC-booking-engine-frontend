import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, Field, Input, Textarea } from '../../../../ui/Field'
import { canStore } from '../../../../api/source'
import { Notice } from '../../../../ui/Notice'
import { bookingsInRange } from '../../../../domain/fleet'
import { allYachts } from '../../../../domain/bookings'
import { isInFleet, windowDays, windowLabel } from '../../../../domain/yachts'
import { addDays } from '../../../../domain/time'
import { createBlackout, updateBlackout } from '../../../../api/fleet'
import { AffectedBookings } from './AffectedBookings'
import { cx } from '../../../../lib/cx'
import { listJoin } from '../../../../lib/text'

/**
 * Add or change a blackout — a closure that isn't maintenance: a holiday, a
 * harbour closure, a private event (PRD §11.3 Screen 5). Same promise as a
 * maintenance window: the bookings it covers are listed first and become
 * tasks, never cancellations.
 *
 * A new blackout starts on `yachtIds` from `from` when they're given (the
 * calendar's yacht and day), else every yacht from tomorrow.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   record?: import('../../../../api/store').WorkspaceState['blackouts'][number],
 *   yachtIds?: string[],
 *   from?: string,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function BlackoutDialog({ state, record, yachtIds: asked, from, onClose, onDone }) {
  const today = state.workspace.today
  const yachts = allYachts(state).filter(isInFleet)
  const start = from && from >= today ? from : addDays(today, 1)
  const chosen = asked?.filter((id) => yachts.some((y) => y.id === id)) ?? []
  const [form, setForm] = useState(() => ({
    name: record?.name ?? '',
    from: record?.from ?? start,
    to: record?.to ?? start,
    reason: record?.reason ?? '',
    yachtIds: record?.yachtIds ?? (chosen.length ? chosen : yachts.map((y) => y.id)),
  }))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  // Connected, a blackout keeps one reason (its name here), and covers chosen yachts or every one, new ones too.
  const details = canStore('blackoutDetails')
  // Connected, a change moves its days and rewords it; the yacht it covers stays as made.
  const yachtsFixed = Boolean(record) && !details
  const [fleetWide, setFleetWide] = useState(false)
  const set = (/** @type {Partial<typeof form>} */ patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }
  const toggle = (/** @type {string[]} */ ids, /** @type {boolean} */ on) =>
    set({ yachtIds: on ? [...new Set([...form.yachtIds, ...ids])] : form.yachtIds.filter((id) => !ids.includes(id)) })

  const valid = form.from && form.to && form.from <= form.to
  const affected = valid ? bookingsInRange(state, fleetWide ? { ...form, yachtIds: yachts.map((y) => y.id) } : form) : []
  const toFlag = affected.filter((v) => !v.booking.flag).length

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    const input = fleetWide ? { ...form, yachtIds: yachts.map((y) => y.id), fleetWide } : form
    setBusy(true)
    const result = record ? await updateBlackout(record.id, input) : await createBlackout(input)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(
      `${record ? 'Blackout updated' : 'Blackout added'} · ${form.name.trim()} ${windowLabel(form)}${toFlag ? ` · ${toFlag} booking${toFlag === 1 ? '' : 's'} flagged` : ''}${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`,
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={record ? 'Change blackout' : 'Add a blackout'}
      description="No sailing on these days for the yachts you choose — all day, local time."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="blackout" disabled={busy}>
            {toFlag ? `Save blackout and flag ${toFlag} booking${toFlag === 1 ? '' : 's'}` : 'Save blackout'}
          </Button>
        </>
      }
    >
      <form id="blackout" onSubmit={submit} className="grid gap-4">
        <Field label={details ? 'Name' : 'Reason'} required hint="Shown to staff on the calendar and on flagged bookings.">
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={details ? 'e.g. Thanksgiving Day' : 'e.g. Thanksgiving Day — company holiday'} />
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="First day" required>
            <Input type="date" value={form.from} min={today} onChange={(e) => set({ from: e.target.value, to: form.to < e.target.value ? e.target.value : form.to })} />
          </Field>
          <Field label="Last day" required hint={valid ? `${windowDays(form)} day${windowDays(form) === 1 ? '' : 's'}` : undefined}>
            <Input type="date" value={form.to} min={form.from} onChange={(e) => set({ to: e.target.value })} />
          </Field>
        </div>
        {details && (
          <Field label="Reason">
            <Textarea value={form.reason} onChange={(e) => set({ reason: e.target.value })} rows={2} placeholder="e.g. Channel closed to charter traffic by the city." />
          </Field>
        )}

        {yachtsFixed && (
          <p className="rounded-xl bg-accent-wash/45 px-4 py-3 text-[13px] text-ink-soft">
            Covers {/** @type {any} */ (record).fleetWide ? 'every yacht, including ones added later' : listJoin(yachts.filter((y) => form.yachtIds.includes(y.id)).map((y) => y.name)) || 'a yacht no longer in the fleet'}. The booking service keeps that as made — lift this blackout and add another to cover different yachts.
          </p>
        )}

        {!details && !yachtsFixed && (
          <Checkbox
            label="Every yacht"
            description="The whole company, including yachts added later — one blackout on the booking service instead of one per yacht."
            checked={fleetWide}
            onChange={(e) => setFleetWide(e.target.checked)}
          />
        )}

        {!fleetWide && !yachtsFixed && (
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="text-[13px] font-medium text-ink-soft">
              Yachts <span className="font-normal text-muted">· {form.yachtIds.length} of {yachts.length}</span>
            </legend>
            <div className="mt-2 grid gap-3">
              {state.fleets.map((fleet) => {
                const inFleet = yachts.filter((y) => y.fleetId === fleet.id)
                if (!inFleet.length) return null
                const all = inFleet.every((y) => form.yachtIds.includes(y.id))
                return (
                  <div key={fleet.id} className="rounded-xl border border-field-line bg-white/70 px-3.5 py-3">
                    <label className="flex items-center gap-2.5 text-[13px] font-semibold text-ink-soft">
                      <input type="checkbox" checked={all} onChange={(e) => toggle(inFleet.map((y) => y.id), e.target.checked)} className="size-4 accent-accent" />
                      All of {fleet.name}
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2 pl-[26px]">
                      {inFleet.map((y) => {
                        const on = form.yachtIds.includes(y.id)
                        return (
                          <label
                            key={y.id}
                            className={cx(
                              'flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition-colors',
                              on ? 'border-accent/40 bg-accent-wash/60 text-ink' : 'border-field-line bg-white text-muted',
                            )}
                          >
                            <input type="checkbox" checked={on} onChange={(e) => toggle([y.id], e.target.checked)} className="size-3.5 accent-accent" />
                            {y.name}
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </fieldset>
        )}

        {valid && <AffectedBookings views={affected} blocks />}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
