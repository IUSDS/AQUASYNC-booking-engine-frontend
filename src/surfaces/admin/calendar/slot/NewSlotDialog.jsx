import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Input, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { bookableYachts, lookup } from '../../../../domain/bookings'
import { checkSlotDraft } from '../../../../domain/calendar'
import { MODES, startBandLabel, tripMinutes } from '../../../../domain/experiences'
import { statusPhrase } from '../../../../domain/yachts'
import { addDays, formatCalendarDate, formatClock, formatDuration, zoneLabel, zonedInstant } from '../../../../domain/time'
import { createSlot } from '../../../../api/calendar'
import { canStore } from '../../../../api/source'
import { CapacityField, PriceField } from './SlotFields'
import { departureRate } from '../../../../domain/rates'
import { clockPlus, offeringsFor, parseCapacity, parsePrice } from './forms'

const KINDS = [
  {
    value: 'one_time',
    label: 'One-time departure',
    description: 'An extra sailing of an offering, sold like any other — online and by staff.',
  },
  {
    value: 'charter_window',
    label: 'Charter window',
    description: 'A private window drawn around an enquiry — a wedding, a corporate day. Any length, as far ahead as it needs.',
  },
]

/**
 * Add a departure (PRD §11.3 Screen 10 — "create one-time slot; create ad-hoc
 * charter window, the normal path for weddings, corporate, custom").
 *
 * The date and time are checked against the hull as they are typed — a
 * booking, a buffer, a maintenance day or the season stops it with the reason;
 * an overlap with another open departure is allowed and said out loud.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   initial: { kind: 'one_time' | 'charter_window', yachtId?: string, date?: string, time?: string },
 *   canPrice: boolean,
 *   onClose: () => void,
 *   onDone: (message: string, date: string) => void,
 * }} props
 */
export function NewSlotDialog({ state, initial, canPrice, onClose, onDone }) {
  const today = state.workspace.today
  const yachts = bookableYachts(state)
  // Connected there are no charter windows: the API keeps no name on a departure.
  const windows = canStore('charterWindows')
  const [form, setForm] = useState(() => {
    const kind = windows ? initial.kind : 'one_time'
    const yachtId = yachts.find((y) => y.id === initial.yachtId)?.id ?? yachts.find((y) => y.status === 'active')?.id ?? yachts[0]?.id ?? ''
    const offering = offeringsFor(state, yachtId, kind)[0]
    return {
      kind,
      yachtId,
      offeringId: offering?.id ?? '',
      variantId: offering?.experience.variants[0]?.id ?? null,
      date: initial.date && initial.date >= today ? initial.date : addDays(today, 1),
      time: initial.time ?? '10:00',
      endTime: '',
      capacity: '',
      price: '',
      label: '',
      note: '',
    }
  })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof form>} */ patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }

  const offerings = offeringsFor(state, form.yachtId, form.kind)
  const offering = lookup(state).resolvedOfferings.get(form.offeringId) ?? null
  const experience = offering?.experience ?? null
  const variant = experience?.variants.find((v) => v.id === form.variantId) ?? experience?.variants[0] ?? null
  const trip = experience ? tripMinutes(experience, variant?.id ?? null) : 0
  const endTime = form.endTime || (form.time ? clockPlus(form.time, trip) : '')
  const draft = {
    kind: /** @type {'one_time'|'charter_window'} */ (form.kind),
    offeringId: form.offeringId,
    variantId: form.kind === 'one_time' ? (variant?.id ?? null) : null,
    date: form.date,
    time: form.time,
    endTime,
    capacity: parseCapacity(form.capacity),
  }
  const check = checkSlotDraft(state, draft)
  const yacht = yachts.find((y) => y.id === form.yachtId)
  const zone = yacht && form.date && form.time ? zoneLabel(zonedInstant(form.date, form.time, yacht.timezone), yacht.timezone) : ''

  /** @param {'one_time'|'charter_window'} kind @param {string} yachtId */
  const chooseOffering = (kind, yachtId) => {
    const list = offeringsFor(state, yachtId, kind)
    const keep = list.find((o) => o.id === form.offeringId) ?? list[0]
    set({ kind, yachtId, offeringId: keep?.id ?? '', variantId: keep?.experience.variants[0]?.id ?? null, endTime: '' })
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    const price = parsePrice(form.price)
    if (price === undefined) return setError('Enter the price as an amount, like 1500 or 1,500.00.')
    setBusy(true)
    const result = await createSlot({ ...draft, price_cents: price, label: form.label, note: form.note })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(
      `${form.kind === 'charter_window' ? `${form.label.trim()} added` : 'Departure added'} · ${yacht?.name}, ${formatCalendarDate(form.date, 'weekday')}`,
      form.date,
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={form.kind === 'charter_window' ? 'New charter window' : 'New departure'}
      description="Times are the marina’s local time. It goes on sale as soon as it’s added."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="new-slot" disabled={!check.ok || busy}>
            {form.kind === 'charter_window' ? 'Add charter window' : 'Add departure'}
          </Button>
        </>
      }
    >
      <form id="new-slot" onSubmit={submit} className="grid gap-5">
        {windows && (
          <ChoiceCards
            legend="What are you adding?"
            name="slot-kind"
            columns={2}
            value={form.kind}
            onChange={(v) => chooseOffering(/** @type {'one_time'|'charter_window'} */ (v), form.yachtId)}
            options={KINDS}
          />
        )}

        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Yacht" required>
            <Select value={form.yachtId} onChange={(e) => chooseOffering(form.kind, e.target.value)}>
              {yachts.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                  {y.status !== 'active' ? ` · ${statusPhrase(y.status)}` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Offering"
            required
            hint={
              !offerings.length
                ? form.kind === 'charter_window'
                  ? `${yacht?.name} has no private charter on sale.`
                  : `${yacht?.name} has nothing on sale.`
                : experience
                  ? `${MODES[/** @type {keyof typeof MODES} */ (experience.mode)].long} · ${formatDuration(trip)}`
                  : undefined
            }
          >
            <Select
              value={form.offeringId}
              disabled={!offerings.length}
              onChange={(e) => {
                const next = offerings.find((o) => o.id === e.target.value)
                set({ offeringId: e.target.value, variantId: next?.experience.variants[0]?.id ?? null, endTime: '' })
              }}
            >
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.experience.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {form.kind === 'charter_window' && (
          <Field label="Charter name" required hint="How staff will recognise it on the calendar and in the booking.">
            <Input value={form.label} onChange={(e) => set({ label: e.target.value })} placeholder="e.g. Garcia wedding" autoComplete="off" />
          </Field>
        )}

        {form.kind === 'one_time' && experience && experience.variants.length > 0 && (
          <Field
            label="Variant"
            required
            hint={variant && startBandLabel(variant) ? `${formatDuration(variant.durationMinutes)} · usually starts ${startBandLabel(variant)}` : undefined}
          >
            <Select value={variant?.id ?? ''} onChange={(e) => set({ variantId: e.target.value })}>
              {experience.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <div className={form.kind === 'charter_window' ? 'grid grid-cols-3 gap-4 max-[600px]:grid-cols-1' : 'grid grid-cols-2 gap-4 max-[600px]:grid-cols-1'}>
          <Field label="Date" required>
            <Input type="date" value={form.date} min={today} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label={`Departs${zone ? ` · ${zone}` : ''}`} required hint={form.kind === 'one_time' && trip && endTime ? `Back at ${formatClock(endTime)}` : undefined}>
            <Input type="time" step={900} value={form.time} onChange={(e) => set({ time: e.target.value })} />
          </Field>
          {form.kind === 'charter_window' && (
            <Field label={`Returns${zone ? ` · ${zone}` : ''}`} required hint={experience ? `${experience.name} runs ${formatDuration(trip)}` : undefined}>
              <Input type="time" step={900} value={endTime} onChange={(e) => set({ endTime: e.target.value })} />
            </Field>
          )}
        </div>

        {offering && (
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <CapacityField offering={offering} value={form.capacity} onChange={(v) => set({ capacity: v })} />
            <PriceField
              rate={departureRate(state, { slot: { priceOverride: null, variantId: draft.variantId }, offering, date: form.date || state.workspace.today, today: state.workspace.today })}
              value={form.price}
              onChange={(v) => set({ price: v })}
              canEdit={canPrice}
            />
          </div>
        )}

        {canStore('slotHistory') && (
          <Field label="Note for staff">
            <Textarea value={form.note} rows={2} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Ceremony on the foredeck at 3:30 PM" />
          </Field>
        )}

        {check.ok ? (
          <Notice tone="success" title="Free to add">
            Nothing else holds {yacht?.name} then, setup and turnaround included.
            {check.warnings.length > 0 && (
              <ul className="mt-1.5 grid gap-1">
                {check.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </Notice>
        ) : (
          <Notice tone="warning" title="Can’t be added as it stands">
            {check.error}
          </Notice>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
