import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../../../ui/Modal'
import { Button } from '../../../../../ui/Button'
import { Checkbox, ChoiceCards, Field, Textarea } from '../../../../../ui/Field'
import { Notice } from '../../../../../ui/Notice'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { OFFERING_STATUS } from '../../../../../domain/status'
import { nextOfferingStatuses, offeringReadiness, upcomingOnOffering } from '../../../../../domain/catalog'
import { changeOfferingStatus } from '../../../../../api/catalog'
import { canStore } from '../../../../../api/source'

const DESCRIPTIONS = {
  active: 'On sale — online and by staff, within the tour type’s rules.',
  paused: 'Stops new sales now. Bookings already made still sail.',
  retired: 'No longer sold on this yacht. Bookings and history are kept.',
  draft: 'Back to a draft, to rework and activate again.',
}

/**
 * Change an offering's status (SDD §3.6). Activation is held to the
 * checklist. Pausing or retiring stops new sales and nothing else; for a
 * retirement with bookings still to sail, raising re-accommodation tasks is
 * offered as an explicit choice rather than done as a side effect.
 *
 * @param {{
 *   state: import('../../../../../api/store').WorkspaceState,
 *   offering: import('../../../../../domain/offerings').Offering,
 *   initial?: string,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function OfferingStatusDialog({ state, offering: o, initial, onClose, onDone }) {
  const options = nextOfferingStatuses(o.status)
  const [status, setStatus] = useState(() => /** @type {keyof typeof OFFERING_STATUS} */ (options.includes(/** @type {any} */ (initial)) ? initial : options[0]))
  const [reason, setReason] = useState('')
  const [flag, setFlag] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)

  const activating = status === 'active'
  const readiness = offeringReadiness(state, o)
  const blocked = activating && !readiness.ready
  const upcoming = upcomingOnOffering(state, o.id)
  // Connected, the booking service keeps no reason against an offering.
  const needsReason = canStore('catalogHistory') && (!activating || o.status !== 'draft')

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await changeOfferingStatus(o.id, { status, reason, flagBookings: flag })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    const done = activating
      ? `${o.name} is on sale`
      : `${o.name} is ${OFFERING_STATUS[status].toLowerCase()}${result.flagged ? ` · ${result.flagged} booking${result.flagged === 1 ? '' : 's'} flagged` : ''}`
    onDone(result.warning ? `${done} · ${result.warning}` : done)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={o.status === 'draft' ? `Activate ${o.name}?` : `Change ${o.name}’s status`}
      description={
        <span className="inline-flex items-center gap-2">
          Currently <StatusBadge status={OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (o.status)]} />
        </span>
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={flag ? 'destructive' : 'primary'} type="submit" form="offering-status" disabled={blocked || busy}>
            {activating ? 'Put on sale' : flag ? `Retire and flag ${upcoming.length} booking${upcoming.length === 1 ? '' : 's'}` : `Mark as ${OFFERING_STATUS[status].toLowerCase()}`}
          </Button>
        </>
      }
    >
      <form id="offering-status" onSubmit={submit} className="grid gap-5">
        {options.length > 1 && (
          <ChoiceCards
            legend="New status"
            name="offering-status"
            columns={2}
            value={status}
            onChange={(v) => {
              setStatus(/** @type {keyof typeof OFFERING_STATUS} */ (v))
              setFlag(false)
              setError(null)
            }}
            options={options.map((s) => ({ value: s, label: OFFERING_STATUS[s], description: DESCRIPTIONS[s] }))}
          />
        )}

        <section aria-label="What happens" className="grid gap-2.5">
          <h3 className="text-[13px] font-semibold text-ink-soft">What happens</h3>
          {blocked ? (
            <Notice tone="warning" title="It can’t go on sale yet">
              <ul className="mt-1 grid gap-1">
                {readiness.checks
                  .filter((c) => !c.ok)
                  .map((c) => (
                    <li key={c.id}>
                      {c.to ? (
                        <Link to={c.to} onClick={onClose} className="font-semibold underline">{c.label}</Link>
                      ) : (
                        <span className="font-semibold">{c.label}</span>
                      )}{' '}
                      — {c.detail}
                    </li>
                  ))}
              </ul>
            </Notice>
          ) : activating ? (
            <Notice tone="success">
              Every check passes.{' '}
              {o.experience.onlineBooking
                ? 'Customers can book it online, and staff by phone.'
                : `${o.experience.name} is quote only, so staff sell it by quote.`}
              {readiness.warnings.map((w) => (
                <span key={w} className="mt-1 block">{w}</span>
              ))}
            </Notice>
          ) : (
            <Notice tone={upcoming.length ? 'warning' : 'info'}>
              New sales stop now.{' '}
              {upcoming.length
                ? `${upcoming.length} upcoming booking${upcoming.length === 1 ? '' : 's'} keep${upcoming.length === 1 ? 's' : ''} its trip — nothing is cancelled or moved.`
                : 'No upcoming bookings are affected.'}
            </Notice>
          )}
          {status === 'retired' && upcoming.length > 0 && (
            <Checkbox
              label={`Also raise re-accommodation tasks for ${upcoming.length === 1 ? 'that booking' : `those ${upcoming.length} bookings`}`}
              description="For when the trips themselves won’t run. Each booking then shows the reason and the options: rebook or cancel with the operator refund."
              checked={flag}
              onChange={(e) => setFlag(e.target.checked)}
            />
          )}
        </section>

        {!blocked && needsReason && (
          <Field label={activating ? 'Note (optional)' : 'Reason'} required={!activating} hint="Recorded on the offering’s history.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Sea Breeze covers this route this season" />
          </Field>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
