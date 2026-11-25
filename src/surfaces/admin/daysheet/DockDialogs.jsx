import { useState } from 'react'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { ChoiceCards, Field, MoneyInput, Textarea } from '../../../ui/Field'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { markDeparted, markReturned, settleHold, undoCheckIn } from '../../../api/dock'
import { markNoShow } from '../../../api/bookings'
import { formatMoney, parseAmount } from '../../../domain/money'
import { formatTime, zoneLabel } from '../../../domain/time'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { contactOf } from '../../../domain/bookings'

/**
 * @typedef {import('../../../domain/daySheet').Departure} Departure
 * @typedef {(message: string) => void} Done
 */

/** @param {Departure} d */
const when = (d) => `${formatTime(d.starts_at, d.timezone)} ${zoneLabel(d.starts_at, d.timezone)} · ${d.experience?.name ?? 'Trip'}`

/**
 * See the boat off. Every party still expected must be checked in or marked a
 * no-show first; the refusal names who's missing.
 *
 * @param {{ departure: Departure, onClose: () => void, onDone: Done }} props
 */
export function DepartDialog({ departure: d, onClose, onDone }) {
  const { nameOf } = useNames()
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const aboard = d.sailing.reduce((n, b) => n + (b.checkIn?.arrived.length ?? 0), 0)

  const submit = () => {
    const result = markDeparted(d.sailing.map((b) => b.id))
    if (!result.ok) return setError(result.error)
    onDone(`${d.yacht?.name ?? 'The boat'} departed with ${aboard} guest${aboard === 1 ? '' : 's'}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Mark ${d.yacht?.name ?? 'the boat'} departed?`}
      description={when(d)}
      footer={
        <>
          <Button onClick={onClose}>Not yet</Button>
          <Button variant="primary" onClick={submit}>
            Mark departed
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <ul className="grid gap-2 text-sm">
          {d.sailing.map((b) => (
            <li key={b.id} className="flex justify-between gap-3 rounded-xl bg-row-hover px-3.5 py-2.5">
              <span>
                <span className="font-medium">{nameOf(b)}</span> <span className="text-muted">· {b.id}</span>
              </span>
              <span className="text-muted tabular-nums">{b.checkIn ? `${b.checkIn.arrived.length} of ${b.guests.length} aboard` : 'Not checked in'}</span>
            </li>
          ))}
        </ul>
        <Notice>The trip moves to in progress. Mark it returned when the boat is back at the dock.</Notice>
        {error && <Notice tone="critical">{error}</Notice>}
      </div>
    </Modal>
  )
}

/**
 * Bring the boat back. Each party's damage hold is released — or, if
 * something was damaged, part or all of it charged, with what happened.
 *
 * @param {{ departure: Departure, onClose: () => void, onDone: Done }} props
 */
export function ReturnDialog({ departure: d, onClose, onDone }) {
  const { nameOf } = useNames()
  const out = d.sailing.filter((b) => b.status === 'in_progress')
  const [choices, setChoices] = useState(
    /** @type {Record<string, { charge: string, amount: string, reason: string }>} */ (Object.fromEntries(out.map((b) => [b.id, { charge: 'release', amount: '', reason: '' }]))),
  )
  const [error, setError] = useState(/** @type {string | null} */ (null))
  /** @param {string} id @param {Partial<(typeof choices)[string]>} patch */
  const set = (id, patch) => {
    setChoices({ ...choices, [id]: { ...choices[id], ...patch } })
    setError(null)
  }

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    /** @type {{ bookingId: string, damage: { amount_cents: number, reason: string } | null }[]} */
    const returns = []
    for (const b of out) {
      const c = choices[b.id]
      if (c.charge !== 'charge') {
        returns.push({ bookingId: b.id, damage: null })
        continue
      }
      const cents = parseAmount(c.amount)
      if (cents === null) return setError(`Enter the amount to charge ${b.id}, like 120 or 120.50.`)
      returns.push({ bookingId: b.id, damage: { amount_cents: cents, reason: c.reason } })
    }
    const result = markReturned(returns)
    if (!result.ok) return setError(result.error)
    onDone(`${d.yacht?.name ?? 'The boat'} is back · trip completed`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Mark ${d.yacht?.name ?? 'the boat'} returned?`}
      description={when(d)}
      size="wide"
      footer={
        <>
          <Button onClick={onClose}>Not yet</Button>
          <Button variant="primary" type="submit" form="return-dialog">
            Mark returned
          </Button>
        </>
      }
    >
      <form id="return-dialog" onSubmit={submit} noValidate className="grid gap-5">
        {out.map((b) => {
          const hold = b.damageHold?.state === 'authorized' ? b.damageHold : null
          const c = choices[b.id]
          const name = nameOf(b)
          return (
            <section key={b.id} className="grid gap-3">
              <h3 className="text-sm font-semibold">
                {name} <span className="font-normal text-muted">· {b.id}</span>
              </h3>
              {hold ? (
                <>
                  <ChoiceCards
                    legend={`Damage hold of ${formatMoney(hold.amount)} on ${name.split(' ')[0]}’s card`}
                    name={`hold-${b.id}`}
                    value={c.charge}
                    onChange={(v) => set(b.id, { charge: v })}
                    columns={2}
                    options={[
                      { value: 'release', label: 'Release the hold', description: 'Nothing damaged. The authorization drops off their card.' },
                      { value: 'charge', label: 'Charge for damage', description: `Up to ${formatMoney(hold.amount)}. The rest is released.`, tone: 'distinct' },
                    ]}
                  />
                  {c.charge === 'charge' && (
                    <div className="grid grid-cols-[180px_minmax(0,1fr)] gap-3 max-[600px]:grid-cols-1">
                      <Field label="Amount to charge" required>
                        <MoneyInput value={c.amount} onChange={(e) => set(b.id, { amount: e.target.value })} />
                      </Field>
                      <Field label="What was damaged?" hint="Sent to the guest with the charge." required>
                        <Textarea rows={2} value={c.reason} onChange={(e) => set(b.id, { reason: e.target.value })} />
                      </Field>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[13px] text-muted">No damage hold on this booking.</p>
              )}
            </section>
          )
        })}
        <Notice>The trip completes, the crew’s assignments close, and the lead guest is asked for a review.</Notice>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * A party that never turned up. The consequence first: nothing is refunded,
 * and the record stays.
 *
 * @param {{ party: Departure['parties'][number], onClose: () => void, onDone: Done }} props
 */
export function NoShowDialog({ party, onClose, onDone }) {
  const { booking: b, customer } = party
  const { yachts } = useNames()
  return (
    <ReasonDialog
      title={`Mark ${customer?.name ?? b.id} a no-show?`}
      description={`${b.id} · ${formatTime(b.starts_at, b.timezone)} ${zoneLabel(b.starts_at, b.timezone)} on ${yachts.get(b.yachtId)?.name ?? 'the boat'}`}
      tone="warning"
      notice="No refund is issued — what’s been paid is kept under the booking’s terms. Their crew is released (on a shared trip it stays with the boat), and the booking stays in history."
      label="What happened?"
      confirmLabel="Mark no-show"
      confirmVariant="destructive"
      onConfirm={(reason) => markNoShow(b.id, { reason })}
      onClose={onClose}
      onDone={() => onDone(`${b.id} marked as a no-show`)}
    />
  )
}

/**
 * Undo a check-in made by mistake, while the boat is still at the dock.
 *
 * @param {{ bookingId: string, onClose: () => void, onDone: Done }} props
 */
export function UndoCheckInDialog({ bookingId, onClose, onDone }) {
  return (
    <ReasonDialog
      title="Undo this check-in?"
      notice="The party goes back to waiting for check-in. Signatures, payments and the damage hold taken stay as they are."
      label="Why is it being undone?"
      confirmLabel="Undo check-in"
      onConfirm={(reason) => undoCheckIn(bookingId, { reason })}
      onClose={onClose}
      onDone={() => onDone('Check-in undone')}
    />
  )
}

/** The lead guest's name as each booking recorded it, and yachts by id. */
function useNames() {
  const state = useWorkspace()
  return {
    nameOf: (/** @type {import('../../../api/store').WorkspaceState['bookings'][number]} */ b) => contactOf(b, state)?.name ?? b.id,
    yachts: new Map(state.yachts.map((y) => [y.id, y])),
  }
}

/**
 * Settle a hold the captain left for the dock: look the boat over, then
 * release it or charge for what was damaged. The captain's report leads.
 *
 * @param {{ item: ReturnType<typeof import('../../../domain/daySheet').holdsToSettle>[number], onClose: () => void, onDone: Done }} props
 */
export function SettleHoldDialog({ item, onClose, onDone }) {
  const { booking: b, hold, customer, yacht } = item
  const [charge, setCharge] = useState('release')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const first = (customer?.name ?? 'the guest').split(' ')[0]

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    let damage = null
    if (charge === 'charge') {
      const cents = parseAmount(amount)
      if (cents === null) return setError('Enter the amount to charge, like 120 or 120.50.')
      damage = { amount_cents: cents, reason }
    }
    const r = settleHold(b.id, { damage })
    if (!r.ok) return setError(r.error)
    onDone(damage ? `${formatMoney({ amount_cents: damage.amount_cents, currency: hold.amount.currency }, { cents: true })} charged to ${first} · the rest released` : `Hold released for ${first}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Settle the damage hold"
      description={`${customer?.name ?? 'Guest'} · ${b.id} · ${yacht?.name ?? 'Yacht'}`}
      footer={
        <>
          <Button onClick={onClose}>Not yet</Button>
          <Button variant={charge === 'charge' ? 'destructive' : 'primary'} type="submit" form="settle-hold">
            {charge === 'charge' ? 'Charge' : 'Release the hold'}
          </Button>
        </>
      }
    >
      <form id="settle-hold" onSubmit={submit} noValidate className="grid gap-4">
        {hold.report ? (
          <Notice tone="warning" title={`${hold.report.by} reported damage`}>
            “{hold.report.note}”
          </Notice>
        ) : (
          <Notice>The trip is over and this hold was never settled.</Notice>
        )}
        <ChoiceCards
          legend={`Damage hold of ${formatMoney(hold.amount)} on ${first}’s card`}
          name="settle"
          value={charge}
          onChange={(v) => (setCharge(v), setError(null))}
          columns={2}
          options={[
            { value: 'release', label: 'Release the hold', description: 'Nothing to charge. The authorization drops off their card.' },
            { value: 'charge', label: 'Charge for damage', description: `Up to ${formatMoney(hold.amount)}. The rest is released.`, tone: 'distinct' },
          ]}
        />
        {charge === 'charge' && (
          <div className="grid grid-cols-[180px_minmax(0,1fr)] gap-3 max-[600px]:grid-cols-1">
            <Field label="Amount to charge" required>
              <MoneyInput value={amount} onChange={(e) => (setAmount(e.target.value), setError(null))} />
            </Field>
            <Field label="What was damaged?" hint="Sent to the guest with the charge." required>
              <Textarea rows={2} value={reason} onChange={(e) => (setReason(e.target.value), setError(null))} />
            </Field>
          </div>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
