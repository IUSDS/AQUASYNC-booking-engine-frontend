import { useEffect, useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Input, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { formatMoney } from '../../../../domain/money'
import { formatDateTime, localTime } from '../../../../domain/time'
import { lookup, offeringFor } from '../../../../domain/bookings'
import { isInFleet } from '../../../../domain/yachts'
import { MOVE_REASONS, moveBooking, moveCost, previewMove, priceMove } from '../../../../api/reschedule'

/** Wait for typing to stop before asking the booking service. */
const PAUSE_MS = 350

/**
 * Move a booking to another date, time or yacht, or change its party, in the
 * booking service. Both the "Rebook" and "Change party size" actions open it:
 * to the service they are one thing, a trip that has to be checked again.
 *
 * The new trip is checked as it's chosen, and priced beside the old price.
 * Staff choose which of the two the booking keeps. The move and the price are
 * two steps for the service, so if the price fails after the move the dialog
 * stays open, says the booking has moved, and offers the price again.
 *
 * @param {import('./types').OpenDialogProps & { party?: boolean }} props
 */
export function RescheduleOnlineDialog({ booking, view, state, onClose, onDone, party = false }) {
  const yachts = lookup(state).yachts
  const choices = state.offerings
    .filter((o) => o.experienceId === booking.experienceId && (o.status === 'active' || o.yachtId === booking.yachtId))
    .map((o) => yachts.get(o.yachtId))
    .filter((y) => y && (isInFleet(y) || y.id === booking.yachtId))

  const [move, setMove] = useState({ yachtId: booking.yachtId, date: view.date, time: localTime(booking.starts_at, booking.timezone), party: String(booking.guests.length) })
  const [reason, setReason] = useState('customer_request')
  const [note, setNote] = useState('')
  const [price, setPrice] = useState(/** @type {'' | 'keep' | 'new'} */ (''))
  const [got, setGot] = useState(
    /** @type {{ key: string, check: Awaited<ReturnType<typeof previewMove>>, cost: Awaited<ReturnType<typeof moveCost>> } | null} */ (null),
  )
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  // Moved, but the new price didn't go on: the lines it still needs.
  const [unpriced, setUnpriced] = useState(/** @type {{ lines: any[], total: import('../../../../domain/money').Money } | null} */ (null))

  const guests = Number(move.party)
  const unchanged = move.yachtId === booking.yachtId && move.date === view.date && move.time === localTime(booking.starts_at, booking.timezone) && guests === booking.guests.length
  const ready = !unchanged && !unpriced && Boolean(move.date && move.time) && Number.isInteger(guests) && guests > 0
  const key = ready ? JSON.stringify([move.yachtId, move.date, move.time, guests]) : ''

  useEffect(() => {
    if (!key) return
    const [yachtId, date, time, size] = JSON.parse(key)
    const to = { yachtId, date, time, guests: size }
    const stop = new AbortController()
    const timer = setTimeout(() => {
      Promise.all([previewMove(booking.id, to, stop.signal), moveCost(booking.id, to, stop.signal)]).then(([check, cost]) => {
        if (!stop.signal.aborted) setGot({ key, check, cost })
      })
    }, PAUSE_MS)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [key, booking.id])

  const current = got && got.key === key ? got : null
  const check = current?.check ?? null
  const cost = current?.cost ?? null
  const free = Boolean(check?.ok && check.bookable)
  const delta = cost?.ok ? cost.total.amount_cents - booking.price.total.amount_cents : 0
  const complimentary = booking.price.total.amount_cents === 0
  const differs = Boolean(cost?.ok) && delta !== 0
  const over = cost?.ok && booking.api?.money?.paid > cost.total.amount_cents

  const set = (/** @type {Partial<typeof move>} */ patch) => {
    setMove({ ...move, ...patch })
    setPrice('')
    setError(null)
  }

  const moved = `${booking.id} moved`
  const putPrice = async (/** @type {any[]} */ lines, /** @type {import('../../../../domain/money').Money} */ total) => {
    const priced = await priceMove(booking.id, lines, total.amount_cents)
    if (priced.ok) return onDone(`${moved} · now ${formatMoney(total, { cents: true })}`)
    setUnpriced({ lines, total })
    setError(priced.error)
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    if (unpriced) {
      setBusy(true)
      await putPrice(unpriced.lines, unpriced.total)
      return setBusy(false)
    }
    if (!free) return
    if (differs && !price) return setError('Choose which price the booking keeps.')
    setBusy(true)
    const result = await moveBooking(booking.id, { ...move, guests }, { reason, note })
    if (!result.ok) setError(result.error)
    else if (differs && price === 'new' && cost?.ok) await putPrice(cost.lines, cost.total)
    else onDone(moved)
    setBusy(false)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={party ? 'Change party size' : 'Rebook or reschedule'}
      description={`${booking.id} · ${unpriced ? 'moved' : `currently ${formatDateTime(booking.starts_at, booking.timezone)} on ${view.yacht?.name} · ${booking.guests.length} guests`}`}
      footer={
        unpriced ? (
          <>
            <Button onClick={() => onDone(`${moved} at its old price`)}>Keep the old price</Button>
            <Button variant="primary" type="submit" form="reschedule-online" disabled={busy}>
              {busy ? 'Saving…' : 'Try the new price again'}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="reschedule-online" disabled={!free || busy}>
              {busy ? 'Moving…' : party ? 'Change party' : 'Move booking'}
            </Button>
          </>
        )
      }
    >
      <form id="reschedule-online" onSubmit={submit} noValidate className="grid gap-4">
        {unpriced ? (
          <Notice tone="warning" title="The booking has moved, but it’s still at its old price">
            {booking.id} is on its new trip. The new price of {formatMoney(unpriced.total, { cents: true })} couldn’t be saved. Try it again, or keep the old price and change it later from the booking.
          </Notice>
        ) : (
          <>
            <div className={party ? 'max-w-[220px]' : 'grid grid-cols-4 gap-4 max-[700px]:grid-cols-2'}>
              {!party && (
                <>
                  <Field label="Yacht" required>
                    <Select value={move.yachtId} onChange={(e) => set({ yachtId: e.target.value })}>
                      {choices.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="New date" required>
                    <Input type="date" value={move.date} min={state.workspace.today} onChange={(e) => set({ date: e.target.value })} />
                  </Field>
                  <Field label="Departure time" required>
                    <Input type="time" value={move.time} step={900} onChange={(e) => set({ time: e.target.value })} />
                  </Field>
                </>
              )}
              <Field label="Guests" required hint={party ? `Up to ${offeringFor(state, move.yachtId, booking.experienceId)?.party.max ?? yachts.get(move.yachtId)?.capacity ?? '—'} on this trip.` : undefined}>
                <Input type="number" inputMode="numeric" min={1} value={move.party} onChange={(e) => set({ party: e.target.value })} />
              </Field>
            </div>

            <div aria-live="polite">
              {!ready ? (
                <p className="text-[13px] text-muted">{party ? 'Enter the new number of guests to check it fits.' : 'Change the yacht, date, time or party to check the new trip.'}</p>
              ) : !check ? (
                <p className="text-[13px] text-muted">Checking the new trip…</p>
              ) : !check.ok ? (
                <Notice tone="critical">{check.error}</Notice>
              ) : check.bookable ? (
                <Notice tone="success" title={party ? 'They fit on this trip' : 'This trip is free'}>
                  {check.newDeparture ? 'There’s no departure at that time yet; moving the booking adds one.' : 'The seats move with the booking.'}
                </Notice>
              ) : (
                <Notice tone="warning" title={party ? 'That party doesn’t fit' : 'This trip isn’t available'}>
                  {check.message || 'Choose another date, time or yacht.'}
                </Notice>
              )}
            </div>

            {free && cost && !cost.ok && <Notice tone="warning">The new trip couldn’t be priced: {cost.error} The booking keeps its price of {formatMoney(booking.price.total, { cents: true })}.</Notice>}
            {free && cost?.ok && !differs && <p className="text-[13px] text-muted">The price stays at {formatMoney(booking.price.total, { cents: true })}.</p>}
            {free && cost?.ok && differs && (
              <>
                <ChoiceCards
                  legend="Which price does it keep?"
                  name="move-price"
                  columns={2}
                  value={price}
                  onChange={(v) => {
                    setPrice(/** @type {'keep' | 'new'} */ (v))
                    setError(null)
                  }}
                  options={[
                    { value: 'keep', label: `Keep ${formatMoney(booking.price.total, { cents: true })}`, description: complimentary ? 'The trip stays complimentary.' : 'What the customer agreed to.' },
                    { value: 'new', label: `Charge ${formatMoney(cost.total, { cents: true })}`, description: `${formatMoney({ amount_cents: Math.abs(delta), currency: cost.total.currency }, { cents: true })} ${delta > 0 ? 'more' : 'less'}, at today’s rates for the new trip.` },
                  ]}
                />
                {price === 'new' && (!cost.extras || cost.byHand) && (
                  <Notice tone="warning">
                    {cost.extras
                      ? 'This booking’s price was changed by hand after it was made. The new price replaces every line, so put any discount or fee back afterwards.'
                      : 'The add-ons and codes this booking was made with couldn’t be read, so the new price leaves them out. Check its price lines afterwards.'}
                  </Notice>
                )}
                {price === 'new' && over && <Notice tone="warning">More than that has already been paid. Refund the difference from Price & payments.</Notice>}
              </>
            )}

            <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
              <Field label="Why?" required>
                <Select value={reason} onChange={(e) => setReason(e.target.value)}>
                  {Object.entries(MOVE_REASONS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Note" required={reason === 'other'} hint="Kept with the move.">
                <Textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              The booking keeps its reference, payments, documents and extras. Its crew move with it; if one of them would be on two trips at once, nothing moves.
              Customers aren’t told automatically, so let them know.
            </p>
          </>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/** @param {import('./types').OpenDialogProps} props */
export function PartyOnlineDialog(props) {
  return <RescheduleOnlineDialog {...props} party />
}
