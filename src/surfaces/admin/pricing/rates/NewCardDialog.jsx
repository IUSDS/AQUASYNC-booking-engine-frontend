import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, ChoiceCards, Field, Input, Select } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { lookup } from '../../../../domain/bookings'
import { addDays } from '../../../../domain/time'
import { apiPricing, cardInForce, cardLabel, describeEntry } from '../../../../domain/rates'
import { scopeName } from '../../../../domain/pricingViews'
import { createRateCard } from '../../../../api/rateCards'

/**
 * Start a rate card: what it prices, the dates it covers, and whether to
 * begin from another card's rules — the usual way to write next year's prices.
 * It starts as a draft; nothing sells at it until it's published.
 *
 * Connected, this is also how a card is replaced (`copyOf`): the booking
 * service keeps no versions, so the next card starts as a copy. Its saved
 * rules can't be deleted later, so the copy asks which to bring.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   initialScope?: import('../../../../domain/rates').CardScope,
 *   copyOf?: import('../../../../domain/rates').RateCard | null,
 *   onClose: () => void,
 *   onDone: (id: string, warning?: string) => void,
 * }} props
 */
export function NewCardDialog({ state, initialScope, copyOf = null, onClose, onDone }) {
  const l = lookup(state)
  const experiences = state.experiences.filter((x) => x.status !== 'retired')
  const offerings = l.offeringList.filter((o) => o.status !== 'retired')
  const nextYear = Number(state.workspace.today.slice(0, 4)) + 1
  const firstScope = copyOf?.scope ?? initialScope
  const [scope, setScope] = useState(() => (firstScope ? `${firstScope.kind}:${firstScope.id}` : `experience:${experiences[0]?.id ?? ''}`))
  // A copy starts the day after the card it replaces ends, else from today.
  const [from, setFrom] = useState(() => (copyOf ? (copyOf.validTo ? addDays(copyOf.validTo, 1) : state.workspace.today) : `${nextYear}-01-01`))
  const [to, setTo] = useState(copyOf ? '' : `${nextYear}-12-31`)
  const [start, setStart] = useState('copy')
  const [kind, id] = scope.split(':')
  const parsed = /** @type {import('../../../../domain/rates').CardScope} */ ({ kind, id })
  const defaultName = copyOf ? copyOf.name : `${scopeName(state, parsed).replace(/^Private /, '')} ${from.slice(0, 4)}`
  const [name, setName] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const api = apiPricing()

  // Copy from the card asked for, else the card in force today for this scope, or its tour type's.
  const resolved = kind === 'offering' ? l.resolvedOfferings.get(id) : null
  const sourceCard =
    copyOf ??
    (kind === 'experience'
      ? (state.rateCards.find((c) => c.status === 'published' && c.scope.kind === 'experience' && c.scope.id === id) ?? null)
      : resolved
        ? cardInForce(state.rateCards, resolved, state.workspace.today)
        : null)
  // The rules left out of a copy — every other rule of the source comes along.
  const [left, setLeft] = useState(/** @type {string[]} */ ([]))
  const experience = kind === 'experience' ? (l.experiences.get(id) ?? null) : (resolved?.experience ?? null)

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await createRateCard({
      name: name.trim() || defaultName,
      scope: parsed,
      validFrom: from,
      validTo: to || null,
      copyFrom: start === 'copy' ? (sourceCard?.id ?? null) : null,
      entryIds: start === 'copy' && api && sourceCard ? sourceCard.entries.filter((e) => !left.includes(e.id)).map((e) => e.id) : null,
    })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(/** @type {string} */ (result.id), result.warning)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={copyOf ? `Copy ${cardLabel(copyOf)} into a new draft` : 'New rate card'}
      description={
        copyOf
          ? 'The new card starts as a draft with the rules you choose. Publish it once the old one is ended or archived.'
          : 'It starts as a draft. Preview it, then publish — nothing sells at a draft.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="new-card" disabled={busy}>
            {busy ? 'Creating…' : 'Create draft'}
          </Button>
        </>
      }
    >
      <form id="new-card" onSubmit={submit} className="grid gap-4">
        <Field label="What it prices" required hint="A tour-type card is the default for every yacht that runs it. An offering card replaces it for one yacht.">
          <Select
            value={scope}
            disabled={Boolean(copyOf)}
            onChange={(e) => {
              setScope(e.target.value)
              setError(null)
            }}
          >
            <optgroup label="Tour type — every yacht">
              {experiences.map((x) => (
                <option key={x.id} value={`experience:${x.id}`}>
                  {x.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="One offering">
              {offerings.map((o) => (
                <option key={o.id} value={`offering:${o.id}`}>
                  {o.name}
                </option>
              ))}
            </optgroup>
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label={api ? 'Sells from' : 'First departure it prices'} required hint={api ? 'It prices bookings made from this date.' : undefined}>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={api ? 'Sells until' : 'Last departure'} hint="Leave blank to run until another card replaces it.">
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <Field label="Name" hint="Staff see it in lists; customers never do.">
          <Input value={name} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />
        </Field>
        {!copyOf && (
          <ChoiceCards
            legend="Start from"
            name="start"
            columns={2}
            value={start}
            onChange={setStart}
            options={[
              {
                value: 'copy',
                label: sourceCard ? `${sourceCard.name}’s rules` : 'Another card’s rules',
                description: sourceCard ? `${sourceCard.entries.length} rules to adjust — the quickest way to write next year’s prices.` : 'There’s no card to copy for this yet.',
              },
              {
                value: 'empty',
                label: 'No rules',
                description: api ? 'Add rules before publishing — a card with none prices nothing.' : 'Every departure sells at the base rate until you add some.',
              },
            ]}
          />
        )}
        {api && start === 'copy' && sourceCard && sourceCard.entries.length > 0 && (
          <fieldset className="m-0 grid gap-2 border-0 p-0">
            <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Rules to copy</legend>
            <p className="-mt-1 text-xs text-muted">Leave out any you don’t want — once saved, a rule can be changed but not deleted.</p>
            {sourceCard.entries.map((e) => (
              <Checkbox
                key={e.id}
                label={e.label || describeEntry(state, e, experience).covers}
                description={describeEntry(state, e, experience).price}
                checked={!left.includes(e.id)}
                onChange={(ev) => setLeft(ev.target.checked ? left.filter((x) => x !== e.id) : [...left, e.id])}
              />
            ))}
          </fieldset>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
