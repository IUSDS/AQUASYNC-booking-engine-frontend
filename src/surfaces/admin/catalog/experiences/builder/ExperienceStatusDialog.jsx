import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../../../ui/Modal'
import { Button } from '../../../../../ui/Button'
import { ChoiceCards, Field, Textarea } from '../../../../../ui/Field'
import { Notice } from '../../../../../ui/Notice'
import { StatusBadge } from '../../../../../components/StatusBadge'
import { EXPERIENCE_STATUS } from '../../../../../domain/status'
import { experienceReadiness } from '../../../../../domain/experiences'
import { lookup } from '../../../../../domain/bookings'
import { nextExperienceStatuses, upcomingOnOffering } from '../../../../../domain/catalog'
import { changeExperienceStatus } from '../../../../../api/tourTypes'
import { canStore } from '../../../../../api/source'
import { listJoin } from '../../../../../lib/text'

const DESCRIPTIONS = {
  published: 'On sale on every yacht with an active offering.',
  paused: 'Stops selling everywhere for now. Bookings already made still sail.',
  retired: 'No longer sold. Bookings and history are kept.',
  draft: 'Back to a draft — it stops selling, and must pass the publish checklist again.',
}

/**
 * Change a tour type's status (SDD §3.5). The dialog says what it does to the
 * yachts that sell it and the bookings already made — which is to say, those
 * bookings keep their trips — before the button that does it.
 *
 * @param {{
 *   state: import('../../../../../api/store').WorkspaceState,
 *   experience: import('../../../../../api/store').WorkspaceState['experiences'][number],
 *   initial?: string,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function ExperienceStatusDialog({ state, experience: x, initial, onClose, onDone }) {
  const options = nextExperienceStatuses(x.status)
  const [status, setStatus] = useState(() => /** @type {keyof typeof EXPERIENCE_STATUS} */ (options.includes(/** @type {any} */ (initial)) ? initial : options[0]))
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  // Connected, the booking service keeps no reason against a tour type.
  const reasoned = canStore('catalogHistory')

  const publishing = status === 'published'
  const readiness = experienceReadiness(x, state)
  const blocked = publishing && !readiness.ready
  const offerings = lookup(state).offeringList.filter((o) => o.experienceId === x.id)
  const active = offerings.filter((o) => o.status === 'active')
  const upcoming = offerings.flatMap((o) => upcomingOnOffering(state, o.id))

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await changeExperienceStatus(x.id, { status, reason })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    const done = publishing ? `${x.name} is published` : `${x.name} is now ${EXPERIENCE_STATUS[status].toLowerCase()}`
    onDone(result.warning ? `${done} · ${result.warning}` : done)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={x.status === 'draft' && publishing ? `Publish ${x.name}?` : `Change ${x.name}’s status`}
      description={
        <span className="inline-flex items-center gap-2">
          Currently <StatusBadge status={EXPERIENCE_STATUS[/** @type {keyof typeof EXPERIENCE_STATUS} */ (x.status)]} />
        </span>
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="experience-status" disabled={blocked || busy}>
            {publishing ? (x.status === 'draft' ? `Publish ${x.name}` : 'Put back on sale') : `Mark as ${EXPERIENCE_STATUS[status].toLowerCase()}`}
          </Button>
        </>
      }
    >
      <form id="experience-status" onSubmit={submit} className="grid gap-5">
        {options.length > 1 && (
          <ChoiceCards
            legend="New status"
            name="experience-status"
            value={status}
            columns={options.length > 2 ? 3 : 2}
            onChange={(v) => {
              setStatus(/** @type {keyof typeof EXPERIENCE_STATUS} */ (v))
              setError(null)
            }}
            options={options.map((o) => ({ value: o, label: EXPERIENCE_STATUS[o], description: DESCRIPTIONS[o] }))}
          />
        )}

        <section aria-label="What happens" className="grid gap-2.5">
          <h3 className="text-[13px] font-semibold text-ink-soft">What happens</h3>
          {blocked ? (
            <Notice tone="warning" title={`${x.name} isn’t ready to publish`}>
              <ul className="mt-1 grid gap-1">
                {readiness.checks
                  .filter((c) => !c.ok)
                  .map((c) => (
                    <li key={c.id}>
                      <Link to={`/experiences/${x.id}${c.tab ? `/${c.tab}` : ''}`} onClick={onClose} className="font-semibold underline">
                        {c.label}
                      </Link>{' '}
                      — {c.detail}
                    </li>
                  ))}
              </ul>
            </Notice>
          ) : publishing ? (
            <Notice tone="success">
              {active.length
                ? `It goes on sale on ${listJoin(active.map((o) => o.yacht.name))}.`
                : 'It isn’t offered on any yacht yet — activate an offering in the matrix to sell it.'}
            </Notice>
          ) : (
            <Notice tone={active.length ? 'warning' : 'info'}>
              {active.length ? `${listJoin(active.map((o) => o.yacht.name))} stop${active.length === 1 ? 's' : ''} selling it. ` : ''}
              {upcoming.length
                ? `${upcoming.length} upcoming booking${upcoming.length === 1 ? '' : 's'} keep${upcoming.length === 1 ? 's' : ''} its trip — `
                : 'No upcoming bookings are affected. '}
              {upcoming.length > 0 && <strong className="font-semibold">nothing is cancelled or moved.</strong>}
            </Notice>
          )}
        </section>

        {reasoned && !blocked && !(publishing && x.status === 'draft') && (
          <Field label={publishing ? 'Note (optional)' : 'Reason'} required={!publishing} hint="Recorded on the experience’s history.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Winter — sunset trips resume in March" />
          </Field>
        )}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
