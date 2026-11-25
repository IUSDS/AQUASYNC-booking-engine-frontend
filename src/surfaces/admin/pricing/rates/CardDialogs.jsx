import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Field, Input, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { Icon } from '../../../../ui/Icon'
import { formatCalendarDate } from '../../../../domain/time'
import { apiPricing, cardLabel, cardWindowNoun, dayBefore, publishEffect, publishProblem, validityLabel } from '../../../../domain/rates'
import { bookingsInCardDates } from '../../../../domain/pricingViews'
import { lookup } from '../../../../domain/bookings'
import { endRateCard, publishRateCard } from '../../../../api/rateCards'
import { canStore } from '../../../../api/source'

/**
 * Publish a draft card — with what it replaces, what it prices, and the
 * promise that bookings already made keep their prices, before the button.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   card: import('../../../../domain/rates').RateCard,
 *   experience: import('../../../../domain/experiences').Experience | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 *   onEndOther: (card: import('../../../../domain/rates').RateCard) => void,
 * }} props
 */
export function PublishCardDialog({ state, card, experience, onClose, onDone, onEndOther }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const versioned = canStore('cardVersions')
  const problem = publishProblem(state, card, experience)
  const effect = publishEffect(state, card)
  const kept = bookingsInCardDates(state, card)
  const clash = state.rateCards.find(
    (c) =>
      c.lineage !== card.lineage &&
      c.status === 'published' &&
      c.scope.kind === card.scope.kind &&
      c.scope.id === card.scope.id &&
      c.validFrom <= (card.validTo ?? '9999-12-31') &&
      card.validFrom <= (c.validTo ?? '9999-12-31'),
  )

  const submit = async (/** @type {import('react').FormEvent} */ event) => {
    event.preventDefault()
    setBusy(true)
    const result = await publishRateCard(card.id, { note })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(`${cardLabel(card)} published`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={`Publish ${cardLabel(card)}?`}
      description={`Prices ${cardWindowNoun()} ${validityLabel(card).replace(/^From /, 'from ')}.`}
      footer={
        <>
          <Button onClick={onClose}>Not yet</Button>
          <Button variant="primary" type="submit" form="publish-card" disabled={Boolean(problem) || busy}>
            {versioned ? `Publish v${card.version}` : 'Publish card'}
          </Button>
        </>
      }
    >
      <form id="publish-card" onSubmit={submit} className="grid gap-4">
        {problem ? (
          <Notice tone="critical" title="This draft can’t be published yet" action={clash && clash.validFrom < card.validFrom ? <Button size="small" onClick={() => onEndOther(clash)}>End {clash.name} on {formatCalendarDate(dayBefore(card.validFrom), 'short')}</Button> : undefined}>
            {problem}
          </Notice>
        ) : (
          <ul className="grid gap-2 text-[13px] text-ink-soft">
            <li className="flex gap-2">
              <Icon name="check" size={15} className="mt-0.5 text-accent" />
              {effect.previous && versioned
                ? `Replaces v${effect.previous.version} for every date it covers. v${effect.previous.version} is kept, marked superseded.`
                : 'Comes into force for its dates.'}
            </li>
            <li className="flex gap-2">
              <Icon name="check" size={15} className="mt-0.5 text-accent" />
              {effect.covered.length
                ? `Prices ${effect.covered.length} selling offering${effect.covered.length === 1 ? '' : 's'}: ${effect.covered.map((o) => lookup(state).resolvedOfferings.get(o.id)?.name ?? o.id).slice(0, 4).join(', ')}${effect.covered.length > 4 ? '…' : ''}.`
                : 'No offering is selling under it yet — it applies as soon as one is.'}
            </li>
            {effect.overridden.length > 0 && (
              <li className="flex gap-2">
                <Icon name="warning" size={15} className="mt-0.5 text-status-warning-fg" />
                {effect.overridden.length} of them {effect.overridden.length === 1 ? 'has' : 'have'} a card of {effect.overridden.length === 1 ? 'its' : 'their'} own, which still wins on the dates it covers.
              </li>
            )}
            <li className="flex gap-2">
              <Icon name="check" size={15} className="mt-0.5 text-accent" />
              {kept.length
                ? `${kept.length} booking${kept.length === 1 ? '' : 's'} already made for these dates keep the price${kept.length === 1 ? '' : 's'} they were sold at.`
                : apiPricing()
                  ? 'Bookings already made keep the prices they were sold at.'
                  : 'No bookings have been made for these dates yet.'}
            </li>
          </ul>
        )}
        {versioned && (
          <Field label="Note for the history" hint="Optional — why the prices changed.">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * End a published card earlier — usually so next year's card can start.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   card: import('../../../../domain/rates').RateCard,
 *   suggested?: string | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function EndCardDialog({ state, card, suggested = null, onClose, onDone }) {
  const [date, setDate] = useState(suggested ?? card.validTo ?? state.workspace.today)
  const [reason, setReason] = useState(suggested ? 'Next year’s card takes over.' : '')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const submit = async (/** @type {import('react').FormEvent} */ event) => {
    event.preventDefault()
    setBusy(true)
    const result = await endRateCard(card.id, { validTo: date, reason })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(`${card.name} now ends ${formatCalendarDate(date, 'medium')}`)
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`End ${card.name} early`}
      description={`It prices ${cardWindowNoun()} ${validityLabel(card).replace(/^From /, 'from ')}.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="end-card" disabled={busy}>
            End on {date ? formatCalendarDate(date, 'short') : '…'}
          </Button>
        </>
      }
    >
      <form id="end-card" onSubmit={submit} className="grid gap-4">
        <Field label={apiPricing() ? 'Last booking date it prices' : 'Last departure it prices'} required>
          <Input type="date" value={date} min={state.workspace.today} max={card.validTo ?? undefined} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {canStore('cardVersions') && (
          <Field label="Reason" required>
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        <p className="text-xs leading-relaxed text-muted">
          {apiPricing()
            ? 'Bookings made after that date are priced by whatever card is in force then. Bookings already made keep their prices.'
            : 'Departures after that date sell at whatever card is in force then, or the base rate. Bookings already made keep their prices.'}
        </p>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
