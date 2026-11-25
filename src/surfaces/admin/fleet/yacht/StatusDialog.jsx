import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { StatusBadge } from '../../../../components/StatusBadge'
import { YACHT_STATUS } from '../../../../domain/status'
import { nextStatuses, statusImpact } from '../../../../domain/fleet'
import { changeYachtStatus } from '../../../../api/yachts'
import { canStore } from '../../../../api/source'

const DESCRIPTIONS = {
  active: 'Bookable on every active offering.',
  maintenance: 'Out for work. Schedule the dates as a maintenance window too.',
  offline: 'Out of service for another reason — damage, crew, inspection.',
  seasonal_layup: 'Laid up for the off-season.',
  retired: 'Leaves the fleet. Bookings and history are kept.',
  draft: 'Back to a draft profile. It must pass the publish checklist again.',
}

/**
 * Change a yacht's status (Screen 4 "Status & lifecycle").
 *
 * The consequence is shown before the button that causes it: which offerings
 * stop selling, which bookings get a re-accommodation task, and — in words —
 * that nothing is cancelled. Publishing is gated by the checklist, and says
 * which item is missing.
 *
 * Connected, the API keeps draft, active and retired, and no history — so
 * there's no reason to give, and what it says a retirement cost (offerings
 * that stopped selling) comes back in the toast.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yacht: import('../../../../domain/yachts').Yacht,
 *   initial?: string,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function StatusDialog({ state, yacht, initial, onClose, onDone }) {
  const options = nextStatuses(yacht.status)
  const [status, setStatus] = useState(/** @type {keyof typeof YACHT_STATUS} */ (initial && options.includes(/** @type {any} */ (initial)) ? initial : options[0]))
  const [reason, setReason] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const reasoned = canStore('yachtHistory')

  const impact = statusImpact(state, yacht, status)
  const publishing = yacht.status === 'draft' && status === 'active'
  const flagCount = impact.toFlag.length
  const label = YACHT_STATUS[status]

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await changeYachtStatus(yacht.id, { status, reason })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(
      (publishing
        ? `${yacht.name} is published and bookable`
        : `${yacht.name} is now ${label.toLowerCase()}${flagCount ? ` · ${flagCount} booking${flagCount === 1 ? '' : 's'} flagged` : ''}`) +
        (result.warning ? ` · ${result.warning}` : ''),
    )
  }

  const confirmLabel = publishing
    ? `Publish ${yacht.name}`
    : status === 'active'
      ? 'Return to service'
      : flagCount
        ? `Change status and flag ${flagCount} booking${flagCount === 1 ? '' : 's'}`
        : 'Change status'

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={publishing ? `Publish ${yacht.name}?` : `Change ${yacht.name}’s status`}
      description={
        <span className="inline-flex items-center gap-2">
          Currently <StatusBadge status={YACHT_STATUS[yacht.status]} />
        </span>
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant={impact.leavingService && flagCount ? 'destructive' : 'primary'}
            type="submit"
            form="yacht-status"
            disabled={Boolean(impact.blocked) || busy}
          >
            {busy ? 'Saving…' : confirmLabel}
          </Button>
        </>
      }
    >
      <form id="yacht-status" onSubmit={submit} className="grid gap-5">
        {options.length > 1 && (
          <ChoiceCards
            legend="New status"
            name="yacht-status"
            value={status}
            onChange={(v) => {
              setStatus(/** @type {keyof typeof YACHT_STATUS} */ (v))
              setError(null)
            }}
            columns={options.length > 3 ? 3 : 2}
            options={options.map((o) => ({ value: o, label: YACHT_STATUS[o], description: DESCRIPTIONS[o] }))}
          />
        )}

        <section aria-label="What happens" className="grid gap-2.5">
          <h3 className="text-[13px] font-semibold text-ink-soft">What happens</h3>

          {impact.blocked ? (
            <Notice tone="warning" title={`${yacht.name} can’t take bookings yet`}>
              <ul className="mt-1 grid gap-1">
                {impact.blocked.checks
                  .filter((c) => !c.ok)
                  .map((c) => (
                    <li key={c.id}>
                      <Link to={`/fleet/${yacht.id}${c.tab ? `/${c.tab}` : ''}`} onClick={onClose} className="font-semibold underline">
                        {c.label}
                      </Link>{' '}
                      — {c.detail}
                    </li>
                  ))}
              </ul>
            </Notice>
          ) : impact.leavingService ? (
            <>
              <Notice tone={flagCount ? 'warning' : 'info'}>
                {impact.offerings.length
                  ? `${impact.offerings.length} active offering${impact.offerings.length === 1 ? '' : 's'} stop${impact.offerings.length === 1 ? 's' : ''} taking new bookings on ${yacht.name}. `
                  : ''}
                {flagCount
                  ? `${flagCount} upcoming booking${flagCount === 1 ? ' gets' : 's get'} a re-accommodation task. `
                  : impact.upcoming.length
                    ? ''
                    : 'No upcoming bookings are affected. '}
                {impact.alreadyFlagged.length
                  ? `${impact.alreadyFlagged.length} already ha${impact.alreadyFlagged.length === 1 ? 's' : 've'} one. `
                  : ''}
                <strong className="font-semibold">Nothing is cancelled, moved or refunded</strong> — staff decide each booking.
              </Notice>
              {impact.upcoming.length > 0 && (
                <ul className="grid max-h-56 gap-1.5 overflow-y-auto rounded-xl border border-line bg-white px-4 py-3 text-[13px]">
                  {impact.upcoming.map((v) => (
                    <li key={v.id} className="flex flex-wrap justify-between gap-x-4">
                      <span>
                        <span className="font-semibold">{v.id}</span> · {v.customer?.name} · {v.guests} guests
                      </span>
                      <span className="text-muted">
                        {v.dateLabel} · {v.timeLabel} {v.zone}
                        {v.booking.flag && ' · already flagged'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {status === 'retired' && (
                <p className="text-xs text-muted">A retired yacht disappears from booking forms and the fleet grid. Its profile, bookings and audit trail stay.</p>
              )}
            </>
          ) : (
            <Notice tone="success">
              {publishing
                ? `Every publishing check passes. ${yacht.name} becomes bookable on the offerings you activate for it.`
                : `New bookings open again on ${impact.offerings.length} offering${impact.offerings.length === 1 ? '' : 's'}. Bookings flagged while it was out stay flagged until staff close each task.`}
            </Notice>
          )}
        </section>

        {!impact.blocked && reasoned && (
          <Field label={publishing ? 'Note (optional)' : 'Reason'} required={!publishing} hint="Recorded on the yacht and on every affected booking.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={publishing ? '' : 'e.g. Hurricane preparation — hauled out at Snead Island'} />
          </Field>
        )}

        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
