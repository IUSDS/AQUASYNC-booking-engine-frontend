import { useMemo, useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Input, MoneyInput } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { Icon } from '../../../../ui/Icon'
import { PriceBreakdown } from '../../../../components/PriceBreakdown'
import { formatMoney, parseAmount, toAmountInput } from '../../../../domain/money'
import { paymentSchedule } from '../../../../domain/pricing'
import { addDays, formatCalendarDate } from '../../../../domain/time'
import { nextReference } from '../../../../domain/bookings'
import { saveQuote } from '../../../../api/bookings'
import { TripFields } from '../TripFields'
import { draftFromBooking, evaluateTrip } from '../trip'

/**
 * Quote composer (PRD §11.3 Screen 18).
 *
 * Offering, slot, party and add-ons on the left; the full breakdown the
 * customer will see on the right, recomputed as anything changes. Custom lines
 * are allowed for bespoke trips, each with a required reason. Quotes over the
 * approval threshold say so before they can be sent.
 *
 * A quote the customer has already received is never edited under them —
 * saving it creates the next version with its own reference and marks this one
 * superseded (the "superseding re-quote").
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function QuoteComposerDialog({ booking, state, onClose, onDone }) {
  const q = booking.quote
  const today = state.workspace.today
  const supersedes = q?.state !== 'draft'
  const [draft, setDraft] = useState(() => draftFromBooking(booking))
  const [custom, setCustom] = useState(() =>
    booking.custom.map((c) => ({ label: c.label, amount: toAmountInput({ amount_cents: c.amount_cents, currency: 'usd' }), reason: c.reason })),
  )
  const [gratuity, setGratuity] = useState(String(booking.gratuityPercent || 0))
  const [code, setCode] = useState(() => {
    const used = booking.price.lines.find((l) => l.kind === 'discount' && l.ref)
    return state.discounts.find((d) => d.id === used?.ref)?.code ?? ''
  })
  const [expiresOn, setExpiresOn] = useState(() => (q && q.expiresOn >= today && !supersedes ? q.expiresOn : addDays(today, 7)))
  const [error, setError] = useState(/** @type {string | null} */ (null))

  const customLines = useMemo(
    () => custom.map((c) => ({ label: c.label, amount_cents: parseAmount(c.amount) ?? 0, reason: c.reason })),
    [custom],
  )
  const gratuityPercent = Math.min(25, Math.max(0, Number(gratuity) || 0))
  const evaluation = useMemo(
    () => evaluateTrip(state, draft, { ignore: [booking.id], custom: customLines, gratuityPercent, customerId: booking.customerId, discountCode: code }),
    [state, draft, booking.id, customLines, gratuityPercent, booking.customerId, code],
  )
  const price = evaluation.price
  const threshold = state.pricingRules.approvalThreshold
  const needsApproval = price && price.total.amount_cents > threshold.amount_cents

  const updateLine = (/** @type {number} */ i, /** @type {object} */ patch) =>
    setCustom((lines) => lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    if (custom.some((c) => parseAmount(c.amount) === null)) return setError('Every custom line needs an amount.')
    const result = saveQuote(booking.id, {
      yachtId: draft.yachtId,
      experienceId: draft.experienceId,
      variantId: evaluation.variant?.id ?? null,
      date: draft.date,
      time: draft.time,
      party: draft.party,
      addons: evaluation.addons,
      custom: customLines,
      gratuityPercent,
      expiresOn,
      discountCode: code,
    })
    if (!result.ok) return setError(result.error)
    onDone(result.id === booking.id ? 'Quote saved' : `Re-quote ${result.id} created · ${booking.id} superseded`, result.id)
  }

  return (
    <Modal
      open
      size="xwide"
      onClose={onClose}
      title={supersedes ? `Re-quote ${booking.id}` : `Edit quote ${booking.id}`}
      description={
        supersedes
          ? `Saving creates version ${(q?.version ?? 1) + 1} as ${nextReference(state)}. ${booking.id} is marked superseded and can no longer be accepted.`
          : 'This quote hasn’t been sent, so changes are saved to it directly.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="quote-composer" disabled={!price}>
            {supersedes ? 'Create re-quote' : 'Save quote'}
          </Button>
        </>
      }
    >
      <form id="quote-composer" onSubmit={submit} className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-7 max-[920px]:grid-cols-1">
        <div className="grid content-start gap-6">
          <TripFields state={state} draft={draft} onChange={setDraft} evaluation={evaluation} />

          <section className="grid gap-3">
            <h3 className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">Custom lines</h3>
            <p className="-mt-1 text-xs text-muted">For bespoke requests the catalog doesn’t cover. Each needs a reason — it is shown on the quote.</p>
            {custom.map((line, i) => (
              <div key={i} className="grid gap-3 rounded-xl border border-field-line bg-white/60 p-3.5">
                <div className="grid grid-cols-[minmax(0,1fr)_150px_auto] items-end gap-3 max-[600px]:grid-cols-1">
                  <Field label="Description" required>
                    <Input value={line.label} onChange={(e) => updateLine(i, { label: e.target.value })} />
                  </Field>
                  <Field label="Amount" required>
                    <MoneyInput value={line.amount} onChange={(e) => updateLine(i, { amount: e.target.value })} />
                  </Field>
                  <Button size="small" variant="danger" className="mb-1.5" onClick={() => setCustom((l) => l.filter((_, j) => j !== i))} aria-label={`Remove ${line.label || 'custom line'}`}>
                    <Icon name="close" size={14} />
                  </Button>
                </div>
                <Field label="Reason" required>
                  <Input value={line.reason} onChange={(e) => updateLine(i, { reason: e.target.value })} />
                </Field>
              </div>
            ))}
            <Button size="small" className="justify-self-start" onClick={() => setCustom((l) => [...l, { label: '', amount: '', reason: '' }])}>
              <Icon name="plus" size={14} /> Add custom line
            </Button>
          </section>

          <div className="grid grid-cols-3 gap-4 max-[760px]:grid-cols-1">
            <Field
              label="Discount code"
              hint={codeHint(price?.why.discounts)}
              error={price?.why.discounts.codeProblem ?? null}
            >
              <Input value={code} autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Optional" />
            </Field>
            <Field label="Crew gratuity" hint="Percent of the charter rate · 0–25%">
              <Input type="number" min={0} max={25} value={gratuity} onChange={(e) => setGratuity(e.target.value)} />
            </Field>
            <Field label="Quote expires" required hint="After this the customer must ask for a fresh quote.">
              <Input type="date" min={today} value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
            </Field>
          </div>
        </div>

        <aside className="grid content-start gap-4 max-[920px]:order-first">
          <div className="rounded-2xl bg-[#f6f8fb] p-5">
            <p className="mb-3 text-xs font-semibold tracking-[1.2px] text-muted uppercase">What the customer sees</p>
            {price ? (
              <PriceBreakdown
                lines={price.lines}
                total={price.total}
                split={paymentSchedule({ total: price.total, deposit: evaluation.terms.deposit, bookedOn: today, departureDate: draft.date }).map((s) => ({
                  label: s.label,
                  due_date: s.due_date,
                  amount: s.amount,
                }))}
                caption={`Valid until ${formatCalendarDate(expiresOn, 'medium')}. Price and availability are rechecked on acceptance.`}
              />
            ) : (
              <p className="text-[13px] text-muted">Complete the trip to see the price.</p>
            )}
          </div>
          {needsApproval && (
            <Notice tone="warning" title="Needs owner approval">
              Quotes over {formatMoney(threshold)} are approved by an owner before they are sent.
            </Notice>
          )}
          {error && <Notice tone="critical">{error}</Notice>}
        </aside>
      </form>
    </Modal>
  )
}

/**
 * What happened to the discounts, in a line under the field.
 *
 * @param {{ applied: { code: string | null, name: string }[], skipped: { code: string | null, name: string }[] } | undefined} d
 */
function codeHint(d) {
  if (!d) return 'Automatic discounts apply on their own.'
  const applied = d.applied.map((x) => x.code ?? `${x.name} (automatic)`)
  const skipped = d.skipped.map((x) => x.code ?? x.name)
  if (!applied.length) return 'Automatic discounts apply on their own.'
  return `Applied: ${applied.join(', ')}${skipped.length ? ` · ${skipped.join(', ')} doesn’t combine` : ''}`
}
