import { useState } from 'react'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from '../../../ui/Field'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { createEnquiry, updateEnquiry } from '../../../api/sales'
import { OCCASIONS, SOURCES, STAFF_SOURCES } from '../../../domain/sales'
import { money, parseAmount, toAmountInput } from '../../../domain/money'

/** @typedef {import('../../../domain/sales').Enquiry} Enquiry */

const amount = (/** @type {number | null | undefined} */ cents) => (cents === null || cents === undefined ? '' : toAmountInput(money(cents)))

/**
 * Add an enquiry that came by phone, email or in person, or correct one.
 * Only a name and a way to reach them are needed: the rest is asked on the
 * next call.
 *
 * @param {{ enquiry?: Enquiry | null, onClose: () => void, onDone: (e: Enquiry) => void }} props
 */
export function EnquiryDialog({ enquiry = null, onClose, onDone }) {
  const state = useWorkspace()
  const [draft, setDraft] = useState({
    full_name: enquiry?.full_name ?? '',
    email: enquiry?.email ?? '',
    phone: enquiry?.phone ?? '',
    source: 'phone',
    owner_id: enquiry ? (enquiry.owner_id ?? '') : state.session.userId,
    occasion: enquiry?.occasion ?? '',
    destination: enquiry?.destination ?? '',
    date_from: enquiry?.date_from ?? '',
    date_to: enquiry?.date_to ?? '',
    dates_flexible: enquiry?.dates_flexible ?? false,
    guests: enquiry?.guests ? String(enquiry.guests) : '',
    budget: amount(enquiry?.budget_cents),
    value: amount(enquiry?.value_cents),
    interest: enquiry?.interest ?? '',
    message: enquiry?.message ?? '',
  })
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const currency = (enquiry?.currency ?? state.workspace.currency).toUpperCase()

  /** @param {keyof typeof draft} key */
  const bind = (key) => ({
    value: /** @type {string} */ (draft[key]),
    onChange: (/** @type {import('react').ChangeEvent<any>} */ e) => {
      setDraft((d) => ({ ...d, [key]: e.target.value }))
      setError(null)
    },
  })

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    if (draft.full_name.trim().length < 2) return setError('Enter their name.')
    if (!draft.email.trim() && !draft.phone.trim()) return setError('Add an email address or a phone number, so you can reach them.')
    if (draft.date_to && !draft.date_from) return setError('Enter the first date too.')
    if (draft.date_to && draft.date_to < draft.date_from) return setError('The last date is before the first.')
    const guests = draft.guests.trim() ? Number(draft.guests) : null
    if (guests !== null && (!Number.isInteger(guests) || guests < 1)) return setError('Enter the guests as a whole number.')
    const [budget, value] = [draft.budget, draft.value].map((t) => (t.trim() ? parseAmount(t) : undefined))
    if (budget === null || value === null) return setError('Enter amounts like 2500 or 2,500.00.')

    /** @type {Record<string, any>} */
    const body = {
      ...Object.fromEntries(/** @type {const} */ (['full_name', 'email', 'phone', 'owner_id', 'occasion', 'destination', 'date_from', 'date_to', 'interest', 'message']).map((k) => [k, draft[k].trim() || null])),
      dates_flexible: draft.dates_flexible,
      guests,
      budget_cents: budget ?? null,
      value_cents: value ?? null,
    }
    setBusy(true)
    const r = enquiry
      ? await updateEnquiry(enquiry.id, Object.fromEntries(Object.entries(body).filter(([k, v]) => v !== /** @type {any} */ (enquiry)[k])))
      : await createEnquiry({ ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null)), source: draft.source, currency: state.workspace.currency.toLowerCase() })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onDone(r.enquiry)
  }

  const pair = 'grid grid-cols-2 gap-4 max-[600px]:grid-cols-1'
  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={enquiry ? 'Edit enquiry' : 'Add an enquiry'}
      description={enquiry ? undefined : 'A name and one way to reach them is enough to start.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="enquiry-dialog" disabled={busy}>
            {busy ? 'Saving…' : enquiry ? 'Save changes' : 'Add enquiry'}
          </Button>
        </>
      }
    >
      <form id="enquiry-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <div className={pair}>
          <Field label="Name" required>
            <Input {...bind('full_name')} maxLength={160} autoComplete="off" />
          </Field>
          {enquiry ? (
            <Owner bind={bind('owner_id')} staff={state.staff} />
          ) : (
            <Field label="How they got in touch">
              <Select {...bind('source')}>
                {STAFF_SOURCES.map((x) => (
                  <option key={x} value={x}>
                    {SOURCES[x]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <div className={pair}>
          <Field label="Email">
            <Input type="email" {...bind('email')} maxLength={254} autoComplete="off" />
          </Field>
          <Field label="Phone">
            <Input type="tel" {...bind('phone')} maxLength={32} autoComplete="off" />
          </Field>
        </div>
        <div className={pair}>
          <Field label="Occasion">
            <Input {...bind('occasion')} maxLength={80} list="enquiry-occasions" autoComplete="off" />
          </Field>
          <Field label="Guests">
            <Input inputMode="numeric" {...bind('guests')} maxLength={4} autoComplete="off" />
          </Field>
        </div>
        <div className={pair}>
          <Field label="First date">
            <Input type="date" {...bind('date_from')} />
          </Field>
          <Field label="Last date" hint="Leave blank for a single day.">
            <Input type="date" min={draft.date_from} {...bind('date_to')} />
          </Field>
        </div>
        <Checkbox label="Their dates can move" checked={draft.dates_flexible} onChange={(e) => setDraft({ ...draft, dates_flexible: e.target.checked })} />
        <div className={pair}>
          <Field label="Where from">
            <Input {...bind('destination')} maxLength={160} list="enquiry-places" autoComplete="off" />
          </Field>
          <Field label="Yacht or trip they mentioned">
            <Input {...bind('interest')} maxLength={255} autoComplete="off" />
          </Field>
        </div>
        <div className={pair}>
          <Field label="Their budget">
            <MoneyInput currency={currency} {...bind('budget')} />
          </Field>
          <Field label="Deal value" hint="What you expect to charge. Until you set it, their budget is used.">
            <MoneyInput currency={currency} {...bind('value')} />
          </Field>
        </div>
        {!enquiry && <Owner bind={bind('owner_id')} staff={state.staff} />}
        <Field label="In their words">
          <Textarea {...bind('message')} maxLength={4000} />
        </Field>
        <datalist id="enquiry-occasions">
          {OCCASIONS.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <datalist id="enquiry-places">
          {state.regions.map((r) => (
            <option key={r.id} value={r.name} />
          ))}
        </datalist>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/** @param {{ bind: any, staff: { id: string, name: string }[] }} props */
function Owner({ bind, staff }) {
  return (
    <Field label="Owner">
      <Select {...bind}>
        <option value="">Nobody yet</option>
        {staff.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </Select>
    </Field>
  )
}
