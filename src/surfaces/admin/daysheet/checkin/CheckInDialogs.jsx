import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Notice } from '../../../../ui/Notice'
import { Checkbox, ChoiceCards, Field, Input } from '../../../../ui/Field'
import { authorizeHold, collectAtDock, signOnTablet } from '../../../../api/dock'
import { formatMoney } from '../../../../domain/money'
import { contextFor, renderSections, versionFor } from '../../../../domain/documents'
import { DocumentSheet } from '../../../../components/DocumentSheet'
import { useWorkspace } from '../../../../hooks/useWorkspace'

/**
 * @typedef {import('../../../../api/store').WorkspaceState['bookings'][number]} Booking
 * @typedef {(message: string) => void} Done
 */

/**
 * Hand the tablet over: the guest reads the document, ticks that they agree
 * and types their name. A guest whose details were never given adds their
 * name here, so the manifest gets it too.
 *
 * @param {{
 *   booking: Booking,
 *   document: 'agreement' | 'waiver',
 *   guest?: Booking['guests'][number] | null,
 *   suggestedName: string,
 *   onClose: () => void,
 *   onDone: Done,
 * }} props
 */
export function SignDialog({ booking, document, guest = null, suggestedName, onClose, onDone }) {
  const [name, setName] = useState(suggestedName)
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const state = useWorkspace()
  const agreement = booking.documents.find((d) => d.name === 'Charter agreement')
  const title = document === 'agreement' ? 'Charter agreement' : 'Liability waiver'
  // The exact version this booking was sold with — what they're agreeing to.
  const version = versionFor(state, document, document === 'agreement' ? agreement?.version : booking.documentVersions?.waiver)

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = signOnTablet(booking.id, { document, guestId: guest?.id, name, agreed })
    if (!result.ok) return setError(result.error)
    onDone(`${title} signed by ${name.trim()}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Sign the ${title.toLowerCase()}`}
      description={document === 'agreement' ? `${agreement?.version ?? ''} · signed by the lead guest for the whole party`.trim() : 'Each guest signs their own. Hand the tablet over.'}
      footer={
        <>
          <Button onClick={onClose} size="large">
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="sign-dialog" size="large">
            Sign
          </Button>
        </>
      }
    >
      <form id="sign-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <div className="max-h-[300px] overflow-y-auto rounded-[16px]">
          {version ? (
            <DocumentSheet compact letterhead={state.workspace.letterhead} title={version.title} version={version.version} sections={renderSections(version.sections, contextFor(state, booking, name.trim() || suggestedName || undefined))} />
          ) : (
            <Notice tone="warning">The {title.toLowerCase()} this booking was sold with can’t be found. Call the office before anyone signs.</Notice>
          )}
        </div>
        <Checkbox label={`I’ve read the ${title.toLowerCase()} and agree to it`} checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <Field label="Full name, as a signature" hint={guest && !guest.name ? 'This guest’s details weren’t given — their name goes on the manifest too.' : undefined} required>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className="h-[52px] text-base" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Take the balance at the dock — card on the terminal, or cash. Always the
 * full outstanding amount, so the party can sail.
 *
 * @param {{ booking: Booking, owed: import('../../../../domain/money').Money, onClose: () => void, onDone: Done }} props
 */
export function CollectDialog({ booking, owed, onClose, onDone }) {
  const [method, setMethod] = useState(/** @type {'card_present' | 'cash'} */ ('card_present'))
  const [reference, setReference] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const amount = formatMoney(owed, { cents: true })

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = collectAtDock(booking.id, { method, reference })
    if (!result.ok) return setError(result.error)
    onDone(`${amount} taken · balance settled`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Take ${amount}`}
      description={`${booking.id} · the balance still owed`}
      footer={
        <>
          <Button onClick={onClose} size="large">
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="collect-dialog" size="large">
            Record {amount}
          </Button>
        </>
      }
    >
      <form id="collect-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <ChoiceCards
          legend="How are they paying?"
          name="collect-method"
          value={method}
          onChange={(v) => {
            setMethod(/** @type {'card_present' | 'cash'} */ (v))
            setError(null)
          }}
          columns={2}
          options={[
            { value: 'card_present', label: 'Card on the terminal', description: 'Tap, chip or swipe on the dock terminal, then enter its approval code.' },
            { value: 'cash', label: 'Cash', description: 'Count it in front of the guest. Finance reconciles the float at close.' },
          ]}
        />
        <Field label={method === 'card_present' ? 'Approval code' : 'Receipt number'} hint={method === 'cash' ? 'Optional — the number on the paper receipt, if you gave one.' : 'Printed on the terminal’s slip, so finance can match it.'} required={method === 'card_present'}>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" className="h-[52px] text-base" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Authorize the damage hold the tour type asks for (SDD §5.8): a
 * pre-authorization on the guest's card, not a sale.
 *
 * @param {{ booking: Booking, amount: import('../../../../domain/money').Money, onClose: () => void, onDone: Done }} props
 */
export function HoldDialog({ booking, amount, onClose, onDone }) {
  const [reference, setReference] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = authorizeHold(booking.id, { reference })
    if (!result.ok) return setError(result.error)
    onDone(`Damage hold of ${formatMoney(amount)} authorized`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Authorize a ${formatMoney(amount)} damage hold`}
      description={booking.id}
      footer={
        <>
          <Button onClick={onClose} size="large">
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="hold-dialog" size="large">
            Record authorization
          </Button>
        </>
      }
    >
      <form id="hold-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <Notice>
          Run {formatMoney(amount)} on the guest’s card as a <strong>pre-authorization</strong>, not a sale. Nothing is charged unless something is damaged — the hold is released when the boat is back.
        </Notice>
        <Field label="Authorization code" hint="Printed on the terminal’s slip." required>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" className="h-[52px] text-base" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
