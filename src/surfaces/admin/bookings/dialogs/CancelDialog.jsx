import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { Icon } from '../../../../ui/Icon'
import { formatMoney } from '../../../../domain/money'
import { formatDateTime } from '../../../../domain/time'
import { WEATHER_OFFERS, noticeText } from '../../../../domain/policy'
import { cancelBooking, previewCancellation } from '../../../../api/bookings'
import { cx } from '../../../../lib/cx'

/**
 * Cancel with a refund preview (PRD §11.3 Screen 22, §13.8).
 *
 * The refund is computed from the terms snapshotted at confirmation and shown
 * before anything is committed. "We cancelled" and "they cancelled" are never
 * confused: the operator-weather branch is drawn in its own colour, offers
 * only what the booking's weather terms promise (refund, credit, or a free
 * reschedule instead), and changes the preview as it is chosen.
 *
 * @param {import('./types').OpenDialogProps} props
 */
export function CancelDialog({ booking, view, state, onClose, onDone, onOpen }) {
  const [initiator, setInitiator] = useState(/** @type {import('../../../../domain/policy').CancellationInitiator} */ ('customer'))
  const offers = booking.terms.weather.offers
  const settles = /** @type {('full_refund'|'credit')[]} */ (offers.filter((o) => o !== 'reschedule'))
  const [weatherOption, setWeatherOption] = useState(settles[0] ?? 'full_refund')
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  const preview = previewCancellation(booking, initiator, state.workspace)
  const weather = initiator === 'operator_weather'
  const asCredit = weather && weatherOption === 'credit'
  const refund = asCredit ? { ...preview.amount, amount_cents: 0 } : preview.amount
  const creditCode = preview.creditBack ? (state.credits.find((c) => c.id === preview.creditBack?.creditId)?.code ?? 'the credit') : null

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = cancelBooking(booking.id, { initiator, weatherOption, reason })
    if (!result.ok) return setError(result.error)
    onDone(refund.amount_cents > 0 ? `Booking cancelled · ${formatMoney(refund, { cents: true })} refund requested` : 'Booking cancelled')
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={`Cancel ${booking.id}`}
      description={`${view.customer?.name} · ${view.experience?.name} on ${view.yacht?.name} · ${formatDateTime(booking.starts_at, booking.timezone)}`}
      footer={
        <>
          <Button onClick={onClose}>Keep booking</Button>
          <Button variant="destructive" type="submit" form="cancel-booking">
            {refund.amount_cents > 0 ? `Cancel and refund ${formatMoney(refund, { cents: true })}` : 'Cancel booking'}
          </Button>
        </>
      }
    >
      <form id="cancel-booking" onSubmit={submit} className="grid gap-5">
        <ChoiceCards
          legend="Who is cancelling?"
          name="initiator"
          value={initiator}
          onChange={(v) => setInitiator(/** @type {any} */ (v))}
          options={[
            { value: 'customer', label: 'The customer', description: 'Refund follows the tier on the agreed policy.' },
            { value: 'operator_weather', label: 'Us — weather', description: `${booking.terms.weather.name}: ${listOffers(offers)}.`, tone: 'distinct' },
            { value: 'operator', label: 'Us — other reason', description: 'Everything paid is refunded.' },
          ]}
        />

        {weather && (
          <div className="rounded-2xl border border-[#b9d1f3] bg-[#f0f6ff] p-4">
            <ChoiceCards
              legend="What does the guest choose?"
              name="weather"
              columns={2}
              value={weatherOption}
              onChange={(v) => setWeatherOption(/** @type {any} */ (v))}
              options={settles.map((o) => ({
                value: o,
                label: o === 'credit' ? 'Credit note' : WEATHER_OFFERS[o].label,
                description: o === 'credit' ? 'Held as credit toward a future trip. No refund is sent.' : 'Everything paid goes back to the original card.',
              }))}
            />
            {offers.includes('reschedule') && (
              <button
                type="button"
                onClick={() => onOpen('rebook', { weather: true })}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
              >
                The guest would rather reschedule — rebook without a fee instead
                <Icon name="arrow" size={13} />
              </button>
            )}
            <p className="mt-3 text-xs text-[#2d5a92]">
              The call is made up to {noticeText(booking.terms.weather.decisionHours)} before departure
              {booking.terms.weather.captainDecides ? ', by the captain or the office' : ', by the office'}.
            </p>
          </div>
        )}

        <section
          aria-label="Refund preview"
          className={cx('rounded-2xl p-5', weather ? 'bg-[#e4efff]' : 'bg-[#f5f7fa]')}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs text-muted">{asCredit ? 'Credit to issue' : 'Refund to the customer'}</p>
              <p className="mt-1 font-display text-[32px] leading-none font-normal tracking-[-1px] tabular-nums">
                {formatMoney(asCredit ? preview.amount : refund, { cents: true })}
              </p>
            </div>
            <p className="text-right text-xs text-muted">
              {formatMoney(preview.paid, { cents: true })} paid · {preview.days === 0 ? 'departs today' : `${preview.days} days before departure`}
            </p>
          </div>
          <p className="mt-3 border-t border-hairline/70 pt-3 text-[13px] leading-relaxed text-ink-soft">
            <strong className="font-semibold">{preview.percent}% applies.</strong> {preview.tier}
            {initiator === 'customer' && ` · from ${booking.terms.cancellation.name} v${booking.terms.cancellation.version}, agreed at confirmation.`}
          </p>
          {preview.creditBack && (
            <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
              {preview.creditBack.amount.amount_cents > 0 ? (
                <>
                  <strong className="font-semibold">Plus {formatMoney(preview.creditBack.amount, { cents: true })} back on {creditCode}</strong>
                  {preview.creditBack.amount.amount_cents < preview.creditBack.spent.amount_cents
                    ? ` — the same ${preview.percent}% of the ${formatMoney(preview.creditBack.spent, { cents: true })} it paid, as for cash.`
                    : ' — everything it paid.'}
                </>
              ) : (
                `The ${formatMoney(preview.creditBack.spent, { cents: true })} paid with ${creditCode} isn’t returned at this tier.`
              )}
            </p>
          )}
        </section>

        <Field label="Reason" required hint="Kept on the booking’s timeline and shown to finance with the refund.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>

        <ul className="grid gap-1.5 text-[13px] text-ink-soft">
          <li className="flex gap-2"><Icon name="check" size={15} className="mt-0.5 text-muted" />{view.yacht?.name} is released for this time slot.</li>
          <li className="flex gap-2"><Icon name="check" size={15} className="mt-0.5 text-muted" />Crew assignments are released and the crew is told.</li>
          <li className="flex gap-2"><Icon name="check" size={15} className="mt-0.5 text-muted" />{view.customer?.name} is emailed the cancellation{asCredit ? ' and the credit note' : refund.amount_cents > 0 ? ' and refund confirmation' : ''}.</li>
        </ul>

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/** "full refund, credit or free reschedule" @param {(keyof typeof WEATHER_OFFERS)[]} offers */
function listOffers(offers) {
  const words = offers.map((o) => WEATHER_OFFERS[o].label.toLowerCase())
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`
}
