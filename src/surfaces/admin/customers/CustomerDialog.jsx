import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Field, Input, Select } from '../../../ui/Field'
import { possibleTwins, saveCustomer, saveCustomerOnline } from '../../../api/customers'
import { CONNECTED } from '../../../api/source'
import { LANGUAGES } from '../../../domain/customers'

/**
 * Add a customer, or correct one's details. Customers are matched on email, so
 * a second record for an address already on file is refused with a link to
 * the first. Bookings still ahead take the new details; trips already sailed
 * keep theirs.
 *
 * Connected, the booking service also keeps a company name, and — since
 * November 2026 — a postal code and country, for the contacts report.
 *
 * @param {{
 *   customer?: import('../../../api/store').WorkspaceState['customers'][number] | null,
 *   upcoming?: number,
 *   onClose: () => void,
 *   onDone: (message: string, id: string) => void,
 * }} props
 */
export function CustomerDialog({ customer = null, upcoming = 0, onClose, onDone }) {
  const [openedAt] = useState(customer?.updatedAt ?? null)
  const [draft, setDraft] = useState({
    name: customer?.name ?? '',
    email: customer?.email ?? '',
    phone: customer?.phone ?? '',
    language: customer?.language ?? 'en',
    companyName: customer?.companyName ?? '',
    postalCode: /** @type {any} */ (customer)?.postalCode ?? '',
    country: /** @type {any} */ (customer)?.country ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(/** @type {{ text: string, duplicateId?: string } | null} */ (null))
  // Connected, people already on file who look like this one; shown once, before the record is made.
  const [twins, setTwins] = useState(/** @type {Awaited<ReturnType<typeof possibleTwins>>} */ ([]))
  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
    if ('name' in patch || 'phone' in patch || 'email' in patch) setTwins([])
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    if (CONNECTED && !customer && !twins.length && draft.name.trim() && draft.email.trim()) {
      const found = await possibleTwins(draft)
      if (found.length) {
        setTwins(found)
        return setBusy(false)
      }
    }
    const result = CONNECTED ? await saveCustomerOnline(customer?.id ?? null, draft, openedAt) : saveCustomer(customer?.id ?? null, draft, openedAt)
    setBusy(false)
    if (!result.ok) return setError({ text: result.error, duplicateId: 'duplicateId' in result ? result.duplicateId : undefined })
    const moved = 'updatedBookings' in result && result.updatedBookings?.length ? ` · ${result.updatedBookings.length} upcoming booking${result.updatedBookings.length === 1 ? '' : 's'} updated` : ''
    const warning = 'warning' in result ? result.warning : undefined
    onDone(warning ?? (customer ? `Details saved${moved}` : `${draft.name.trim()} added`), /** @type {string} */ (result.id))
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={customer ? 'Edit details' : 'Add a customer'}
      description={customer ? undefined : 'For someone who has called or emailed before booking. Online bookings add the customer themselves.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="customer-dialog" disabled={busy}>
            {busy ? 'Saving…' : customer ? 'Save details' : twins.length ? 'Add anyway' : 'Add customer'}
          </Button>
        </>
      }
    >
      <form id="customer-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Name" required>
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Email" hint="One customer per email address." required>
            <Input type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Phone" hint="With the country code.">
            <Input type="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="off" />
          </Field>
        </div>
        {CONNECTED && (
          <Field label="Company" hint="For a booking made through a business.">
            <Input value={draft.companyName} onChange={(e) => set({ companyName: e.target.value })} autoComplete="off" />
          </Field>
        )}
        {CONNECTED && (
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <Field label="Postal code">
              <Input value={draft.postalCode} maxLength={20} onChange={(e) => set({ postalCode: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="Country" hint="Its two-letter code, like US.">
              <Input value={draft.country} maxLength={2} onChange={(e) => set({ country: e.target.value.toUpperCase() })} autoComplete="off" />
            </Field>
          </div>
        )}
        <Field label="Emails in" hint="The language of confirmations, reminders and documents.">
          <Select value={draft.language} onChange={(e) => set({ language: e.target.value })}>
            {Object.entries(LANGUAGES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        {customer && upcoming > 0 && (
          <Notice>
            {upcoming} upcoming booking{upcoming === 1 ? '' : 's'} will use the new details. Trips that have already sailed keep what they said at the time.
          </Notice>
        )}
        {twins.length > 0 && (
          <Notice tone="warning" title="They may already be a customer">
            <ul className="grid gap-1">
              {twins.map((t) => (
                <li key={t.id}>
                  <Link to={`/customers/${t.id}`} onClick={onClose} className="font-semibold underline">
                    {t.name}
                  </Link>{' '}
                  · {t.contact} ({t.on})
                </li>
              ))}
            </ul>
          </Notice>
        )}
        {error && (
          <Notice
            tone="critical"
            action={
              error.duplicateId ? (
                <Link to={`/customers/${error.duplicateId}`} onClick={onClose} className="text-[13px] font-semibold underline">
                  Open their record
                </Link>
              ) : undefined
            }
          >
            {error.text}
          </Notice>
        )}
      </form>
    </Modal>
  )
}
