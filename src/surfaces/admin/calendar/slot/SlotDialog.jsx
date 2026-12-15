import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Field, Input, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { StaleNotice } from '../../../../ui/StaleNotice'
import { actorName } from '../../../../api/audit'
import { StatusBadge } from '../../../../components/StatusBadge'
import { CapacityIndicator } from '../../../../components/CapacityIndicator'
import { HoldCountdown } from '../../../../components/HoldCountdown'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { BookingLink } from '../../../../components/BookingLink'
import { MaintenanceDialogs } from '../../fleet/maintenance/MaintenanceDialogs'
import { blockHere, newBlocks } from '../blocking'
import { isLive } from '../../../../domain/bookings'
import { checkSlotDraft, slotView } from '../../../../domain/calendar'
import { MODES, priceLabel } from '../../../../domain/experiences'
import { SLOT_SOURCES } from '../../../../domain/slots'
import { toAmountInput } from '../../../../domain/money'
import { formatCalendarDate, formatDateTime, formatDuration, formatTime, localDate, localTime } from '../../../../domain/time'
import { cancelSlot, closeSlot, deleteSlot, reopenSlot, updateSlot } from '../../../../api/calendar'
import { CONNECTED, canStore } from '../../../../api/source'
import { ExplainPanel } from './ExplainPanel'
import { releaseHold } from '../../../../api/holds'
import { bookSlotHref } from '../links'
import { CapacityField, PriceField } from './SlotFields'
import { parseCapacity, parsePrice } from './forms'

const CHANNELS = { website: 'Website checkout', widget: 'Booking widget', partner: 'Partner API' }

/**
 * What the editor's fields start from.
 *
 * @param {import('../../../../api/store').WorkspaceState['slots'][number]} slot
 */
function formValues(slot) {
  return {
    date: localDate(slot.starts_at, slot.timezone),
    time: localTime(slot.starts_at, slot.timezone),
    endTime: localTime(slot.ends_at, slot.timezone),
    capacity: slot.capacity === null ? '' : String(slot.capacity),
    price: slot.priceOverride ? toAmountInput(slot.priceOverride) : '',
    label: slot.label ?? '',
    note: slot.note,
  }
}

/** @type {Record<string, 'success'|'warning'|'critical'|'info'>} */
const NOTICE_TONE = {
  open: 'success',
  booked: 'success',
  held: 'info',
  full: 'info',
  closed: 'info',
  cancelled: 'critical',
  blocked: 'warning',
  unavailable: 'warning',
  sailed: 'info',
  unsold: 'info',
}

/**
 * The slot editor and quick view (PRD §11.3 Screen 12, §19 "slot quick view —
 * capacity, holds, bookings").
 *
 * Opens on what the departure is doing and why, then who is on it and who is
 * checking out right now, then what can be changed. The time of a departure
 * with guests on it is fixed — they are moved by rebooking, never by editing
 * the slot under them. Closing stops sales and touches nobody; cancelling
 * turns every booking into a re-accommodation task. The yacht can be blocked
 * for the day from here too — maintenance or a blackout — or the block on it
 * changed or lifted. A booking on it opens over the editor.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   slotId: string,
 *   perms: import('../permissions').CalendarPermissions,
 *   canBlock?: boolean,
 *   templateNames: Map<string, string>,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function SlotDialog({ state, slotId, perms, canBlock = false, templateNames, onClose, onDone }) {
  const slot = state.slots.find((x) => x.id === slotId)
  if (!slot) {
    return (
      <Modal open onClose={onClose} title="Departure not found" footer={<Button onClick={onClose}>Close</Button>}>
        <p className="text-[13px] text-muted">The link may be from another workspace, or the departure was never saved.</p>
      </Modal>
    )
  }
  return <SlotEditor key={slot.id} state={state} slot={slot} perms={perms} canBlock={canBlock} templateNames={templateNames} onClose={onClose} onDone={onDone} />
}

/**
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   slot: import('../../../../api/store').WorkspaceState['slots'][number],
 *   perms: import('../permissions').CalendarPermissions,
 *   canBlock: boolean,
 *   templateNames: Map<string, string>,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
function SlotEditor({ state, slot, perms, canBlock, templateNames, onClose, onDone }) {
  const v = slotView(state, slot)
  const tz = slot.timezone
  // The version the editor opened. Another person's save moves `slot.updatedAt`
  // on, which is what makes the editor stale (PRD §23.3).
  const [base, setBase] = useState(() => ({ at: slot.updatedAt, values: formValues(slot) }))
  const initial = base.values
  const [form, setForm] = useState(initial)
  const [confirm, setConfirm] = useState(/** @type {{ kind: 'close' | 'cancel' | 'delete' } | { kind: 'release', holdId: string } | null} */ (null))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [fleet, setFleet] = useState(/** @type {import('../../fleet/maintenance/MaintenanceDialogs').FleetDialog} */ (null))
  // Connected, a departure keeps no note or history, and can't be moved.
  const kept = canStore('slotHistory')
  const set = (/** @type {Partial<typeof form>} */ patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }

  const past = slot.starts_at <= state.workspace.now
  const live = v.bookings.filter((b) => isLive(b.booking))
  // Blocking the hull for the day: what blocks it now, or the ways to block it.
  const block = canBlock ? blockHere(state, slot.yachtId, v.date) : null
  const blocks = canBlock && !block && v.date >= state.workspace.today && v.yacht?.status === 'active' ? newBlocks(v.yacht, v.date) : []
  const onIt = live.length || v.apiBookings.length
  const editable = perms.schedule && slot.status !== 'cancelled' && !past && Boolean(v.offering)
  const movable = editable && slot.source !== 'template' && !live.length && !v.holds.length && !CONNECTED
  // Made by mistake and never touched: nothing booked or held on it, ever — what was sold keeps its record, so that one is closed instead.
  const api = /** @type {any} */ (slot).api
  const deletable = perms.schedule && !v.bookings.length && !v.holds.length && !(v.apiBookings?.length ?? 0) && !((api?.confirmed ?? 0) + (api?.held ?? 0))
  const dirty = Object.keys(initial).some((k) => initial[/** @type {keyof typeof initial} */ (k)] !== form[/** @type {keyof typeof form} */ (k)])
  const stale = slot.updatedAt !== base.at
  const lastChange = stale ? (slot.audit.filter((e) => e.at > base.at).at(-1) ?? null) : null
  const loadLatest = () => {
    const values = formValues(slot)
    setBase({ at: slot.updatedAt, values })
    setForm(values)
    setError(null)
  }
  const draft = {
    kind: /** @type {'one_time'|'charter_window'} */ (slot.source === 'charter_window' ? 'charter_window' : 'one_time'),
    offeringId: slot.offeringId,
    variantId: slot.variantId,
    date: form.date,
    time: form.time,
    endTime: form.endTime,
    capacity: parseCapacity(form.capacity),
  }
  const check = editable && dirty ? checkSlotDraft(state, draft, slot) : null

  const save = async () => {
    const price = parsePrice(form.price)
    if (price === undefined) return setError('Enter the price as an amount, like 1500 or 1,500.00.')
    setBusy(true)
    const result = await updateSlot(slot.id, { ...draft, price_cents: price, label: form.label, note: form.note }, base.at)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(`${v.title} ${formatCalendarDate(form.date, 'short')} saved`)
  }

  const source =
    slot.source === 'template' && slot.templateId ? (
      <Link to={`/calendar/templates/${slot.templateId}`} onClick={onClose} className="font-medium text-accent hover:underline">
        {templateNames.get(slot.templateId) ?? SLOT_SOURCES.template}
      </Link>
    ) : (
      SLOT_SOURCES[/** @type {keyof typeof SLOT_SOURCES} */ (slot.source)]
    )

  const history = [
    { id: `${slot.id}-created`, at: slot.createdAt, actor: slot.createdBy, action: `Created · ${SLOT_SOURCES[/** @type {keyof typeof SLOT_SOURCES} */ (slot.source)]}` },
    ...slot.audit,
  ]

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="wide"
        title={v.title}
        description={`${v.yacht?.name ?? ''} · ${formatCalendarDate(v.date, 'long')} · ${v.timeLabel}–${v.endTimeLabel} ${v.zone}`}
        footer={
          <>
            {(editable || deletable) && (
              <span className="mr-auto flex flex-wrap gap-2 max-[600px]:mr-0 max-[600px]:w-full">
                {editable && slot.status === 'open' && <Button onClick={() => setConfirm({ kind: 'close' })}>Close to sales</Button>}
                {editable && slot.status === 'closed' && (
                  <Button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      const result = await reopenSlot(slot.id)
                      setBusy(false)
                      if (!result.ok) return setError(result.error)
                      onDone(`${v.title} ${formatCalendarDate(v.date, 'short')} is back on sale`)
                    }}
                  >
                    Reopen
                  </Button>
                )}
                {editable && (
                  <Button variant="danger" onClick={() => setConfirm({ kind: 'cancel' })}>
                    Cancel departure
                  </Button>
                )}
                {deletable && (
                  <Button variant="danger" onClick={() => setConfirm({ kind: 'delete' })}>
                    Delete
                  </Button>
                )}
              </span>
            )}
            {v.bookable && (
              <Button as={Link} to={bookSlotHref(v)} variant={dirty ? 'default' : 'primary'}>
                Book this departure
              </Button>
            )}
            {editable && (
              <Button variant="primary" onClick={save} disabled={!dirty || stale || busy || (check !== null && !check.ok)}>
                Save changes
              </Button>
            )}
            {!editable && !v.bookable && <Button onClick={onClose}>Close</Button>}
          </>
        }
      >
        <div className="grid gap-5">
          {stale && editable && (
            <StaleNotice
              thing="departure"
              change={lastChange && { actor: lastChange.actor, when: formatDateTime(lastChange.at, tz, 'medium') }}
              you={actorName(state)}
              dirty={dirty}
              onLoad={loadLatest}
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={v.state.label} />
            <span className="rounded-full bg-status-neutral-bg px-2.5 py-1 text-[11px] font-medium text-status-neutral-fg">
              {v.experience ? MODES[/** @type {keyof typeof MODES} */ (v.experience.mode)].long : 'Departure'}
            </span>
            {v.variant && <span className="rounded-full bg-status-neutral-bg px-2.5 py-1 text-[11px] font-medium text-status-neutral-fg">{v.variant.label}</span>}
          </div>

          <Notice tone={NOTICE_TONE[v.state.key] ?? 'info'}>
            {v.state.reason}
            {v.state.notes.length > 0 && (
              <ul className="mt-1 grid gap-0.5">
                {v.state.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </Notice>

          <dl className="grid grid-cols-3 gap-x-6 gap-y-4 rounded-2xl bg-[#f6f8fb] p-4 max-[720px]:grid-cols-1">
            <div className="min-w-0">
              <dt className="text-xs text-muted">Seats</dt>
              <dd className="mt-1.5">
                <CapacityIndicator mode={v.mode} confirmed={v.confirmed} held={v.held} total={v.total} />
              </dd>
              {v.capacity && <dd className="mt-1 text-xs text-muted">{v.capacity.explanation}</dd>}
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted">Price</dt>
              <dd className="mt-1 text-sm font-medium text-ink">{v.price?.amount ? priceLabel(v.price.amount, v.price.unit) : 'No rate set'}</dd>
              {v.price && (
                <dd className="mt-0.5 text-xs text-muted">
                  {v.price.source === 'slot'
                    ? `Set on this departure · the rate card would charge ${v.price.overrides ? priceLabel(v.price.overrides, v.price.overridesUnit) : 'nothing'}`
                    : `From ${v.price.from}`}
                </dd>
              )}
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted">From</dt>
              <dd className="mt-1 text-sm text-ink">{source}</dd>
              <dd className="mt-0.5 text-xs text-muted">
                {formatDuration(v.minutes)}
                {v.buffers ? ` · hull out ${formatTime(v.occupied.from, tz)}–${formatTime(v.occupied.to, tz)}` : ''}
              </dd>
            </div>
          </dl>

          {CONNECTED && slot.status !== 'cancelled' && !past && <ExplainPanel slot={slot} minimum={v.offering?.party.min ?? 1} />}

          {slot.note && !editable && (
            <p className="rounded-xl bg-notice px-4 py-3 text-[13px] text-notice-fg">
              <span className="font-semibold">Note: </span>
              {slot.note}
            </p>
          )}

          {v.holds.length > 0 && (
            <section aria-label="Checkouts in progress" className="grid gap-2">
              <h3 className="text-[13px] font-semibold text-ink-soft">Checkouts in progress</h3>
              {v.holds.map((h) => (
                <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-active-fg/20 bg-status-active-bg/60 px-3.5 py-2.5 text-[13px]">
                  <span>
                    <span className="font-medium text-ink">
                      {v.mode === 'exclusive' ? 'The whole yacht' : `${h.seats} seat${h.seats === 1 ? '' : 's'}`} · {CHANNELS[/** @type {keyof typeof CHANNELS} */ (h.channel)] ?? h.channel}
                    </span>
                    <span className="block text-xs text-muted">
                      Started {formatTime(h.startedAt, tz)} · held until {formatTime(h.expiresAt, tz)} {v.zone}, then released automatically
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <HoldCountdown expiresAt={h.expiresAt} timeZone={tz} />
                    {perms.schedule && (
                      <Button size="small" onClick={() => setConfirm({ kind: 'release', holdId: h.id })}>
                        Release
                      </Button>
                    )}
                  </span>
                </div>
              ))}
            </section>
          )}

          <section aria-label="Bookings on this departure" className="grid gap-2">
            <h3 className="text-[13px] font-semibold text-ink-soft">
              {v.bookings.length || v.apiBookings.length ? `Booked on it · ${v.bookings.length || v.apiBookings.length}` : 'Booked on it'}
            </h3>
            {v.apiBookings.length > 0 ? (
              <ul className="grid gap-1.5">
                {v.apiBookings.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-white px-3.5 py-2.5 text-[13px] shadow-[inset_0_0_0_1px_#e1e7ef]">
                    <span>
                      <BookingLink bookingId={b.reference} className="font-semibold text-accent hover:underline">
                        {b.reference}
                      </BookingLink>{' '}
                      · {b.customer || 'Guest'} · {b.guests} guest{b.guests === 1 ? '' : 's'}
                    </span>
                    <StatusBadge status={b.status.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())} />
                  </li>
                ))}
              </ul>
            ) : v.bookings.length ? (
              <ul className="grid gap-1.5">
                {v.bookings.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-white px-3.5 py-2.5 text-[13px] shadow-[inset_0_0_0_1px_#e1e7ef]">
                    <span>
                      <BookingLink bookingId={b.id} className="font-semibold text-accent hover:underline">
                        {b.id}
                      </BookingLink>{' '}
                      · {b.customer?.name} · {b.guests} guests
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      <StatusBadge status={b.statusLabel} />
                      {b.paymentLabel && <StatusBadge status={b.paymentLabel} />}
                      {b.flagged && <StatusBadge status="Needs re-accommodation" />}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">Nobody yet.</p>
            )}
          </section>

          {(block || blocks.length > 0) && (
            <section aria-label="Block this day" className="grid gap-3 rounded-2xl border border-line bg-[#fbfcfe] px-4 py-3.5">
              {block ? (
                <div>
                  <h3 className="text-[13px] font-semibold text-ink-soft">
                    {block.type === 'maintenance' ? 'Blocked for maintenance' : 'Blacked out'} · {block.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">{block.detail}</p>
                </div>
              ) : (
                <div>
                  <h3 className="text-[13px] font-semibold text-ink-soft">Take {v.yacht?.name} out of service this day</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Blocks the whole day, local time, for as long as you choose.{' '}
                    {onIt ? `${onIt === 1 ? 'The booking on it is' : `The ${onIt} bookings on it are`} flagged for re-accommodation — never cancelled.` : 'Nothing is booked on it.'}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {(block ? block.actions : blocks).map((a) => (
                  <Button key={a.key} size="small" variant={a.danger ? 'danger' : 'default'} onClick={() => setFleet(a.dialog)}>
                    <Icon name={a.icon} size={14} />
                    {block ? a.label : a.key === 'maintenance' ? 'Block for maintenance' : 'Add a blackout'}
                  </Button>
                ))}
              </div>
            </section>
          )}

          {editable && v.offering && (
            <section aria-label="Change this departure" className="grid gap-4 border-t border-line pt-5">
              <h3 className="text-[13px] font-semibold text-ink-soft">Change this departure</h3>
              {slot.source === 'charter_window' && (
                <Field label="Charter name" required>
                  <Input value={form.label} onChange={(e) => set({ label: e.target.value })} autoComplete="off" />
                </Field>
              )}
              {movable ? (
                <div className={slot.source === 'charter_window' ? 'grid grid-cols-3 gap-4 max-[600px]:grid-cols-1' : 'grid grid-cols-2 gap-4 max-[600px]:grid-cols-1'}>
                  <Field label="Date" required>
                    <Input type="date" value={form.date} min={state.workspace.today} onChange={(e) => set({ date: e.target.value })} />
                  </Field>
                  <Field label={`Departs · ${v.zone}`} required>
                    <Input type="time" step={900} value={form.time} onChange={(e) => set({ time: e.target.value })} />
                  </Field>
                  {slot.source === 'charter_window' && (
                    <Field label={`Returns · ${v.zone}`} required>
                      <Input type="time" step={900} value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
                    </Field>
                  )}
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-muted">
                  {CONNECTED
                    ? 'The booking service can’t move a departure. To change its time, cancel it and add another.'
                    : slot.source === 'template'
                      ? 'Its date and time come from its schedule — change the schedule, or close this one and add a one-time departure.'
                      : 'Guests are booked or checking out on it, so its time is fixed. Rebook them to move them.'}
                </p>
              )}
              <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
                <CapacityField offering={v.offering} value={form.capacity} onChange={(val) => set({ capacity: val })} />
                <PriceField rate={v.price} value={form.price} onChange={(val) => set({ price: val })} canEdit={perms.price} />
              </div>
              {kept && (
                <Field label="Note for staff">
                  <Textarea value={form.note} rows={2} onChange={(e) => set({ note: e.target.value })} />
                </Field>
              )}
              {check && !check.ok && <Notice tone="warning">{check.error}</Notice>}
              {check?.ok && check.warnings.length > 0 && (
                <Notice tone="warning">
                  <ul className="grid gap-0.5">
                    {check.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </Notice>
              )}
            </section>
          )}

          {error && <Notice tone="critical">{error}</Notice>}

          {kept && (
            <section aria-label="History" className="border-t border-line pt-4">
              <button type="button" onClick={() => setHistoryOpen((o) => !o)} aria-expanded={historyOpen} className="text-xs font-semibold text-accent hover:underline">
                {historyOpen ? 'Hide history' : `History · ${history.length} ${history.length === 1 ? 'entry' : 'entries'}`}
              </button>
              {historyOpen && (
                <div className="mt-4">
                  <AuditTimeline events={history} timeZone={tz} />
                </div>
              )}
              {!historyOpen && (
                <p className="mt-1 text-xs text-muted">
                  Added {formatDateTime(slot.createdAt, tz, 'medium')} by {slot.createdBy}
                </p>
              )}
            </section>
          )}
        </div>
      </Modal>

      <MaintenanceDialogs
        state={state}
        dialog={fleet}
        onClose={() => setFleet(null)}
        onDone={(message) => {
          setFleet(null)
          onDone(message)
        }}
      />
      {confirm?.kind === 'close' && (
        <ReasonDialog
          title="Close this departure to sales?"
          description={`${v.title} · ${formatCalendarDate(v.date, 'weekday')} · ${v.timeLabel}`}
          notice={
            live.length
              ? `It stops selling. The ${live.length} booking${live.length === 1 ? '' : 's'} on it still sail${live.length === 1 ? 's' : ''} — nobody is moved or refunded.`
              : 'It stops selling. It stays on the calendar, and you can reopen it.'
          }
          label="Why is it closed?"
          askReason={kept}
          confirmLabel="Close to sales"
          onConfirm={(reason) => closeSlot(slot.id, { reason })}
          onClose={() => setConfirm(null)}
          onDone={() => onDone(`${v.title} ${formatCalendarDate(v.date, 'short')} closed to sales`)}
        />
      )}
      {confirm?.kind === 'cancel' && (
        <ReasonDialog
          title="Cancel this departure?"
          description={`${v.title} · ${formatCalendarDate(v.date, 'weekday')} · ${v.timeLabel}`}
          tone="warning"
          notice={
            CONNECTED ? (
              v.apiBookings.length ? (
                <>
                  {v.apiBookings.length} booking{v.apiBookings.length === 1 ? '' : 's'} on it stay{v.apiBookings.length === 1 ? 's' : ''} as {v.apiBookings.length === 1 ? 'it is' : 'they are'}.{' '}
                  <strong className="font-semibold">Nobody is cancelled or refunded here</strong> — rebook or refund each one.
                </>
              ) : (
                'Nothing is booked on it. It can’t be reopened from here — add a new departure instead.'
              )
            ) : live.length ? (
              <>
                {live.length} booking{live.length === 1 ? '' : 's'} on it will get a re-accommodation task.{' '}
                <strong className="font-semibold">Nobody is cancelled or refunded here</strong> — staff rebook or refund each one, with the operator refund.
                {v.holds.length > 0 && ' Checkouts in progress are released.'}
              </>
            ) : (
              `Nothing is booked on it${v.holds.length ? ', and the checkout in progress is released' : ''}. It stays on the calendar as cancelled and can’t be reopened — add a new departure instead.`
            )
          }
          label="Why is it cancelled?"
          askReason={kept}
          confirmLabel={live.length ? `Cancel and flag ${live.length} booking${live.length === 1 ? '' : 's'}` : 'Cancel departure'}
          confirmVariant="destructive"
          onConfirm={(reason) => cancelSlot(slot.id, { reason })}
          onClose={() => setConfirm(null)}
          onDone={() => onDone(`${v.title} ${formatCalendarDate(v.date, 'short')} cancelled${live.length ? ` · ${live.length} booking${live.length === 1 ? '' : 's'} flagged` : ''}`)}
        />
      )}
      {confirm?.kind === 'delete' && (
        <DeleteDialog
          title="Delete this departure?"
          description={`${v.title} · ${formatCalendarDate(v.date, 'weekday')} · ${v.timeLabel}`}
          confirmLabel="Delete departure"
          onConfirm={() => deleteSlot(slot.id)}
          onClose={() => setConfirm(null)}
          onDone={() => onDone(`${v.title} ${formatCalendarDate(v.date, 'short')} deleted`)}
          instead={slot.status === 'open' && editable ? { label: 'Close it to sales instead', run: () => ({ ok: true }), done: () => setConfirm({ kind: 'close' }) } : null}
        >
          <p className="text-[13px] text-ink-soft">
            For a departure made by mistake — it comes off the calendar for good. Nothing has been booked or held on it.
            {slot.source === 'template' && ' Its schedule may build it again on its next run — edit or pause the schedule if it shouldn’t.'}
          </p>
        </DeleteDialog>
      )}
      {confirm?.kind === 'release' && (
        <ReasonDialog
          title="Release this hold?"
          description={`${v.title} · ${formatCalendarDate(v.date, 'weekday')} · ${v.timeLabel}`}
          notice="The seats go back on sale now. If the customer is still paying, their checkout will fail and they’ll be asked to choose again."
          label="Why release it early?"
          confirmLabel="Release hold"
          onConfirm={(reason) => releaseHold(confirm.holdId, { reason })}
          onClose={() => setConfirm(null)}
          onDone={() => {
            setConfirm(null)
            onDone('Hold released — seats back on sale')
          }}
        />
      )}
    </>
  )
}
