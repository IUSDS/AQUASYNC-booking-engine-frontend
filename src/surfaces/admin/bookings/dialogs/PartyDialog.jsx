import { useMemo, useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Input, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { formatMoney } from '../../../../domain/money'
import { lookup, offeringFor } from '../../../../domain/bookings'
import { priceForParty, updateParty } from '../../../../api/bookings'

/**
 * Change the party size (PRD §11.3 Screen 20). The limit is the offering's —
 * its capacity, never above the yacht's insured limit — shown as a fact with
 * where it comes from, not as a setting: there is no way past it (PRD §4
 * Principle 4). The new total is previewed before saving, and the change lands
 * on the balance.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function PartyDialog({ booking, view, state, onClose, onDone }) {
  const yacht = lookup(state).yachts.get(booking.yachtId)
  const offering = offeringFor(state, booking.yachtId, booking.experienceId)
  const limit = offering?.party.max ?? yacht.capacity
  const [adults, setAdults] = useState(String(booking.party.adults))
  const [children, setChildren] = useState(String(booking.party.children))
  const [infants, setInfants] = useState(String(booking.party.infants))
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  const party = { adults: Number(adults) || 0, children: Number(children) || 0, infants: Number(infants) || 0 }
  const size = party.adults + party.children + party.infants
  const over = size > limit

  const price = useMemo(() => (size > 0 ? priceForParty(state, booking, size) : null), [state, booking, size])
  const delta = price ? price.total.amount_cents - booking.price.total.amount_cents : 0

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = updateParty(booking.id, { ...party, reason })
    if (!result.ok) return setError(result.error)
    onDone(`Party updated to ${size} guests`)
  }

  const count = (/** @type {string} */ label, /** @type {string} */ value, /** @type {(v: string) => void} */ set, min = 0) => (
    <Field label={label}>
      <Input type="number" inputMode="numeric" min={min} max={limit} value={value} onChange={(e) => set(e.target.value)} />
    </Field>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title="Change party size"
      description={`${booking.id} · currently ${view.guests} guests`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="party" disabled={over || size < 1}>
            Save party
          </Button>
        </>
      }
    >
      <form id="party" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-3 gap-3">
          {count('Adults', adults, setAdults, 1)}
          {count('Children', children, setChildren)}
          {count('Infants', infants, setInfants)}
        </div>

        <Notice tone={over ? 'critical' : 'info'} title={`Guest limit: ${limit}`}>
          {over
            ? `${size} guests is over the limit for this trip. No booking can exceed it — rebook onto a larger yacht instead.`
            : `${offering?.capacity.explanation ?? yacht.ceiling.explanation} Infants count. This limit can’t be overridden.`}
        </Notice>

        {price && !over && (
          <p className="text-[13px] text-ink-soft">
            {delta === 0
              ? `${view.experience?.name} is priced per charter — the total stays ${formatMoney(booking.price.total, { cents: true })}.`
              : `New total ${formatMoney(price.total, { cents: true })} (${delta > 0 ? '+' : '−'}${formatMoney({ amount_cents: Math.abs(delta), currency: price.total.currency }, { cents: true })}), applied to the balance.`}
          </p>
        )}

        <Field label="Reason" required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Two more friends joining, confirmed by phone" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
