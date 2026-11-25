import { useState } from 'react'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { ChoiceCards, Field, Input, Select, Textarea } from '../../../ui/Field'
import { declinePrivacyRequest, eraseCustomer, logPrivacyRequest, recordConsent, setTags } from '../../../api/customers'
import { CONSENT_KINDS, CONSENT_SOURCES, PRIVACY_CHANNELS, STAFF_SOURCES, consentNow, dueFrom, erasurePlan, tagsInUse } from '../../../domain/customers'
import { formatMoney } from '../../../domain/money'
import { formatCalendarDate } from '../../../domain/time'

/**
 * @typedef {import('../../../api/store').WorkspaceState} State
 * @typedef {State['customers'][number]} Customer
 * @typedef {(message: string) => void} Done
 */

/**
 * Tags — free text, suggested from the ones already in use so "VIP" doesn't
 * become "vip", "V.I.P." and "Vip".
 *
 * @param {{ customer: Customer, state: State, onClose: () => void, onDone: Done }} props
 */
export function TagsDialog({ customer: c, state, onClose, onDone }) {
  const [tags, setLocal] = useState(c.tags)
  const [text, setText] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const suggestions = tagsInUse(state).filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase()))
  const add = (/** @type {string} */ t) => {
    const clean = t.trim()
    if (!clean) return
    const known = tagsInUse(state).find((x) => x.toLowerCase() === clean.toLowerCase())
    if (!tags.some((x) => x.toLowerCase() === clean.toLowerCase())) setLocal([...tags, known ?? clean])
    setText('')
    setError(null)
  }
  const save = () => {
    const result = setTags(c.id, text.trim() ? [...tags, text] : tags)
    if (!result.ok) return setError(result.error)
    onDone('Tags saved')
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Tags"
      description="For finding and grouping customers. Not shown to them."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            Save tags
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <ul className="flex min-h-9 flex-wrap gap-1.5" aria-label="Tags on this customer">
          {tags.length ? (
            tags.map((t) => (
              <li key={t} className="flex items-center gap-1 rounded-full bg-accent-wash px-3 py-1 text-xs font-medium text-tab-selected-fg">
                {t}
                <button type="button" aria-label={`Remove ${t}`} className="ml-0.5 rounded-full px-1 hover:bg-white" onClick={() => setLocal(tags.filter((x) => x !== t))}>
                  ×
                </button>
              </li>
            ))
          ) : (
            <li className="text-sm text-muted">No tags yet.</li>
          )}
        </ul>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            add(text)
          }}
          className="flex gap-2"
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">New tag</span>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a tag and press Enter" maxLength={24} />
          </label>
          <Button type="submit">Add</Button>
        </form>
        {suggestions.length > 0 && (
          <div>
            <p className="mb-2 text-xs text-muted">In use elsewhere</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.slice(0, 10).map((t) => (
                <button key={t} type="button" onClick={() => add(t)} className="rounded-full border border-field-line px-3 py-1 text-xs text-ink-soft hover:bg-accent-wash">
                  + {t}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </div>
    </Modal>
  )
}

/**
 * Record a consent given or withdrawn through staff. A yes needs the words
 * they used — the evidence. A no takes effect at once and needs nothing.
 *
 * @param {{ customer: Customer, kind: keyof typeof CONSENT_KINDS, onClose: () => void, onDone: Done }} props
 */
export function ConsentDialog({ customer: c, kind, onClose, onDone }) {
  const now = consentNow(c, kind)
  const [granted, setGranted] = useState(now?.granted ? 'no' : 'yes')
  const [source, setSource] = useState(/** @type {string} */ ('phone'))
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const meta = CONSENT_KINDS[kind]

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = recordConsent(c.id, { kind, granted: granted === 'yes', source, note })
    if (!result.ok) return setError(result.error)
    onDone(`${meta.label}: ${granted === 'yes' ? 'opted in' : 'opted out'}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={meta.label}
      description={meta.hint}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="consent-dialog">
            Record
          </Button>
        </>
      }
    >
      <form id="consent-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <ChoiceCards
          legend="What did they say?"
          name="consent-granted"
          value={granted}
          onChange={(v) => {
            setGranted(v)
            setError(null)
          }}
          columns={2}
          options={[
            { value: 'yes', label: 'Yes, opt them in', description: 'Only with their clear agreement.' },
            { value: 'no', label: 'No, opt them out', description: 'Takes effect at once.' },
          ]}
        />
        <Field label="How did they tell you?">
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            {STAFF_SOURCES.map((k) => (
              <option key={k} value={k}>
                {CONSENT_SOURCES[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={granted === 'yes' ? 'How they agreed' : 'Note'} hint={granted === 'yes' ? 'Their words, or the form. It’s the record if anyone asks.' : 'Optional.'} required={granted === 'yes'}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Log a privacy request the day it arrives. The due date follows from when it
 * was received, not when it was logged.
 *
 * @param {{ customer: Customer, today: string, onClose: () => void, onDone: Done }} props
 */
export function PrivacyRequestDialog({ customer: c, today, onClose, onDone }) {
  const [kind, setKind] = useState('erasure')
  const [via, setVia] = useState('email')
  const [receivedOn, setReceivedOn] = useState(today)
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = logPrivacyRequest(c.id, { kind, via, receivedOn, note })
    if (!result.ok) return setError(result.error)
    onDone(`Request logged · due ${formatCalendarDate(dueFrom(receivedOn), 'medium')}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Log a privacy request"
      description={c.name}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="privacy-dialog">
            Log request
          </Button>
        </>
      }
    >
      <form id="privacy-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <ChoiceCards
          legend="What did they ask for?"
          name="privacy-kind"
          value={kind}
          onChange={setKind}
          columns={2}
          options={[
            { value: 'erasure', label: 'Erase my data', description: 'The owner reviews and erases — or declines with a reason.' },
            { value: 'export', label: 'Send me my data', description: 'The owner exports everything we hold and sends it.' },
          ]}
        />
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="How it arrived">
            <Select value={via} onChange={(e) => setVia(e.target.value)}>
              {Object.entries(PRIVACY_CHANNELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Received on" hint={/^\d{4}-\d{2}-\d{2}$/.test(receivedOn) ? `Due ${formatCalendarDate(dueFrom(receivedOn), 'medium')}` : undefined}>
            <Input type="date" value={receivedOn} max={today} onChange={(e) => setReceivedOn(e.target.value)} />
          </Field>
        </div>
        <Field label="What they asked" hint="In their words, if you have them.">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Erasure (SDD §13.6), with every consequence stated before anything
 * happens: what blocks it, what goes, what is pseudonymised, what stays and
 * until when. Confirmed by typing their name.
 *
 * @param {{ customer: Customer, state: State, onClose: () => void, onDone: Done }} props
 */
export function EraseDialog({ customer: c, state, onClose, onDone }) {
  const plan = erasurePlan(state, c)
  const [confirm, setConfirm] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = eraseCustomer(c.id, { confirm, reason })
    if (!result.ok) return setError(result.error)
    onDone(`${c.name} erased`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Erase ${c.name}?`}
      description={plan.request ? `Answering their request of ${formatCalendarDate(plan.request.receivedOn, 'medium')}.` : 'There is no erasure request on file.'}
      size="wide"
      footer={
        plan.blockers.length ? (
          <Button onClick={onClose}>Got it</Button>
        ) : (
          <>
            <Button onClick={onClose}>Keep them</Button>
            <Button variant="destructive" type="submit" form="erase-dialog">
              Erase {c.name}
            </Button>
          </>
        )
      }
    >
      {plan.blockers.length ? (
        <Notice tone="critical" title="Not yet — this has to happen first">
          <ul className="mt-1 grid list-disc gap-1 pl-4">
            {plan.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Notice>
      ) : (
        <form id="erase-dialog" onSubmit={submit} noValidate className="grid gap-4 text-[13px] leading-relaxed">
          <section>
            <h3 className="text-sm font-semibold">Goes</h3>
            <p className="text-ink-soft">Their name, email, phone and language; tags, notes and consent history.</p>
          </section>
          <section>
            <h3 className="text-sm font-semibold">Pseudonymised</h3>
            <p className="text-ink-soft">
              {plan.bookings
                ? `${plan.bookings} booking${plan.bookings === 1 ? '' : 's'} and ${plan.guests} guest place${plan.guests === 1 ? '' : 's'}: names become “Erased customer”, booking answers (emergency contacts, dietary needs) and notes are cleared, and mentions of them in each booking’s history become “[erased]”.`
                : 'Nothing — they have no bookings.'}
              {plan.quotesWithdrawn ? ` ${plan.quotesWithdrawn} open quote${plan.quotesWithdrawn === 1 ? ' is' : 's are'} withdrawn.` : ''}
            </p>
          </section>
          <section>
            <h3 className="text-sm font-semibold">Stays, until {plan.keepUntil}</h3>
            <p className="text-ink-soft">
              Amounts, dates, payments and refunds ({formatMoney(plan.paid, { cents: true })} paid), the terms each booking was sold on, and the signed documents themselves — financial and contractual records are kept for the retention period, then deleted.
            </p>
          </section>
          <Notice tone="warning">This can’t be undone. If they book again, they’ll be a new customer.</Notice>
          {!plan.request && (
            <Field label="Why are you erasing them?" hint="There’s no request on file, so the reason goes on record." required>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
            </Field>
          )}
          <Field label={`Type ${c.name} to confirm`} required>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </Field>
          {error && <Notice tone="critical">{error}</Notice>}
        </form>
      )}
    </Modal>
  )
}

/**
 * Decline a privacy request, with the reason that goes back to them.
 *
 * @param {{ customer: Customer, requestId: string, onClose: () => void, onDone: Done }} props
 */
export function DeclineDialog({ customer: c, requestId, onClose, onDone }) {
  return (
    <ReasonDialog
      title="Decline this request?"
      description={c.name}
      tone="warning"
      notice="They’re told why. Decline when you can’t confirm the request is really from them, or a legal hold applies — otherwise answer it."
      label="Reason, as sent to them"
      confirmLabel="Decline request"
      confirmVariant="destructive"
      onConfirm={(reason) => declinePrivacyRequest(c.id, requestId, { reason })}
      onClose={onClose}
      onDone={() => onDone('Request declined')}
    />
  )
}
