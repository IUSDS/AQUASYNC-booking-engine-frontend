import { useState } from 'react'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Notice } from '../../ui/Notice'
import { Checkbox, Field, Input, Select } from '../../ui/Field'
import { useToast } from '../../hooks/useToast'
import { askAboutMyData, setMyConsent, signOutPortal, updateMyDetails } from '../../api/portal'
import { CONSENT_KINDS, CONSENT_SOURCES, consentNow, LANGUAGES, PRIVACY_KINDS } from '../../domain/customers'
import { formatCalendarDate } from '../../domain/time'
import { PortalHeading } from './PortalTrips'
import { usePortal } from './usePortal'

/** "At checkout" → "at checkout", leaving "My Trips" as it is. @param {string} t */
const lowerFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1)

/** Profile & consents (Screen 5): contact details, what we may send, language, and your data. */
export function PortalProfilePage() {
  const { state, customer } = usePortal()
  const toast = useToast()
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [language, setLanguage] = useState(customer?.language ?? 'en')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [dataError, setDataError] = useState(/** @type {string | null} */ (null))
  const [erasing, setErasing] = useState(false)
  if (!customer) return null
  /** @param {string} kind */
  const asked = (kind) => customer.privacyRequests.some((r) => r.kind === kind && r.status === 'open')
  const dirty = name !== customer.name || phone !== (customer.phone ?? '') || language !== customer.language
  const office = state.workspace.letterhead

  /** @param {import('react').FormEvent} e */
  const save = (e) => {
    e.preventDefault()
    const r = updateMyDetails({ name, phone, language })
    if (!r.ok) return setError(r.error)
    setError(null)
    toast('Your details are saved')
  }
  /** @param {string} kind @param {boolean} granted */
  const consent = (kind, granted) => {
    const r = setMyConsent(kind, granted)
    toast(r.ok ? `${CONSENT_KINDS[/** @type {keyof typeof CONSENT_KINDS} */ (kind)].label}: ${granted ? 'yes, thanks' : 'off — we won’t send them'}` : r.error)
  }
  /** @param {'export' | 'erasure'} kind */
  const ask = (kind) => {
    const r = askAboutMyData(kind)
    setErasing(false)
    if (!r.ok) return setDataError(r.error)
    setDataError(null)
    toast(kind === 'export' ? 'Request sent — your data arrives by email' : 'Request sent — we’ll confirm by email')
  }

  return (
    <div className="grid gap-6">
      <PortalHeading eyebrow="My Trips · Profile" title="Your details" sub="How we reach you about your trips, and what else you’re happy to hear from us." />
      <div className="grid grid-cols-2 items-start gap-5 max-[900px]:grid-cols-1">
        <form onSubmit={save} noValidate aria-label="Contact details" className="grid gap-4 rounded-[22px] bg-white p-6 max-[600px]:p-5">
          <h2 className="text-[15px] font-semibold">Contact details</h2>
          <Field label="Name">
            <Input value={name} autoComplete="name" onChange={(e) => (setName(e.target.value), setError(null))} />
          </Field>
          <Field label="Phone" hint="For the day of your trip.">
            <Input type="tel" autoComplete="tel" value={phone} onChange={(e) => (setPhone(e.target.value), setError(null))} />
          </Field>
          <Field label="Emails in">
            <Select value={language} onChange={(e) => (setLanguage(e.target.value), setError(null))}>
              {Object.entries(LANGUAGES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-[13px] text-ink-soft">
            Email: <span className="font-medium text-ink">{customer.email}</span> — it’s how you sign in. To change it,{' '}
            <a href={`mailto:${office.email}`} className="font-medium text-accent hover:underline">
              email us
            </a>
            .
          </p>
          {error && <Notice tone="critical">{error}</Notice>}
          <Button type="submit" variant="primary" disabled={!dirty} className="justify-self-start">
            Save
          </Button>
          <p className="text-xs text-muted">Trips you have coming up use these details.</p>
        </form>

        <div className="grid gap-5">
          <section aria-label="What we may send" className="grid gap-3 rounded-[22px] bg-white p-6 max-[600px]:p-5">
            <h2 className="text-[15px] font-semibold">What we may send</h2>
            {Object.entries(CONSENT_KINDS).map(([kind, k]) => {
              const now = consentNow(customer, /** @type {keyof typeof CONSENT_KINDS} */ (kind))
              return (
                <Checkbox
                  key={kind}
                  label={k.label}
                  description={`${k.hint}${now ? ` Last changed ${formatCalendarDate(now.at.slice(0, 10), 'medium')} · ${lowerFirst(CONSENT_SOURCES[/** @type {keyof typeof CONSENT_SOURCES} */ (now.source)] ?? now.source)}.` : ''}`}
                  checked={Boolean(now?.granted)}
                  onChange={(e) => consent(kind, e.target.checked)}
                />
              )
            })}
          </section>

          <section aria-label="Your data" className="grid gap-3 rounded-[22px] bg-white p-6 max-[600px]:p-5">
            <h2 className="text-[15px] font-semibold">Your data</h2>
            <p className="text-[13px] leading-relaxed text-ink-soft">Ask for a copy of everything we hold about you, or for it to be erased. We answer within 30 days. While a trip is ahead, we keep what it needs; payment records and signed documents are kept for seven years, as the law requires.</p>
            {customer.privacyRequests
              .filter((r) => r.status === 'open')
              .map((r) => (
                <Notice key={r.id} title={`${PRIVACY_KINDS[/** @type {keyof typeof PRIVACY_KINDS} */ (r.kind)].short} requested ${formatCalendarDate(r.receivedOn, 'medium')}`}>
                  We’ll reply by {formatCalendarDate(r.dueOn, 'medium')}.
                </Notice>
              ))}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => ask('export')} disabled={asked('export')}>
                Get a copy of my data
              </Button>
              <Button variant="danger" onClick={() => setErasing(true)} disabled={asked('erasure')}>
                Erase my data
              </Button>
            </div>
            {dataError && <Notice tone="critical">{dataError}</Notice>}
          </section>

          <Button onClick={signOutPortal} className="justify-self-start">
            Sign out
          </Button>
        </div>
      </div>

      {erasing && (
        <Modal
          open
          onClose={() => setErasing(false)}
          title="Ask us to erase your data?"
          footer={
            <>
              <Button onClick={() => setErasing(false)}>Keep my data</Button>
              <Button variant="destructive" onClick={() => ask('erasure')}>
                Send the request
              </Button>
            </>
          }
        >
          <div className="grid gap-2 text-sm leading-relaxed text-ink-soft">
            <p>We erase your name, contact details, answers and notes within 30 days, and you can’t sign in to My Trips afterwards.</p>
            <p>If you have a trip ahead or credit with us, we keep what that needs until it’s done. Payment records and signed documents are kept for seven years.</p>
          </div>
        </Modal>
      )}
    </div>
  )
}
