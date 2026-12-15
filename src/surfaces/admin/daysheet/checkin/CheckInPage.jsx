import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { TextLink } from '../../../../ui/TextLink'
import { StatusBadge } from '../../../../components/StatusBadge'
import { BookingLink } from '../../../../components/BookingLink'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { clockNow } from '../../../../api/store'
import { checkIn } from '../../../../api/dock'
import { contactOf, lookup } from '../../../../domain/bookings'
import { checkInPicture, departureStep, departuresOn, dockState, formatSeconds } from '../../../../domain/daySheet'
import { ASSIGNMENT_STATE, BOOKING_STATUS, DOCUMENT_STATE } from '../../../../domain/status'
import { formatMoney } from '../../../../domain/money'
import { formatDateTime, formatTime, localDate } from '../../../../domain/time'
import { GUEST_TYPES, describeParty } from '../../bookings/detail/words'
import { cx } from '../../../../lib/cx'
import { dockPermissions } from '../permissions'
import { useSunlight } from '../useSunlight'
import { CollectDialog, HoldDialog, SignDialog } from './CheckInDialogs'
import { DepartDialog, UndoCheckInDialog } from '../DockDialogs'

/**
 * Check-in (PRD §11.3 Screen 28, §13.7): one party, everything that stands
 * between them and the boat, and the way to clear each of it here on the
 * dock — sign on the tablet, take the balance, authorize the damage hold,
 * tick who's arrived. While anything is left, the page says exactly what
 * ("Check-in is blocked: 1 waiver unsigned, balance $800 outstanding.").
 *
 * A full page, not a popup: it's handed to guests to sign, and it has to
 * survive a queue. The time from opening it to checking in is recorded —
 * check-in time per party is the dock's success metric.
 */
export function CheckInPage() {
  const { bookingId = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const [sun, setSun] = useSunlight()
  const [opened] = useState(clockNow)
  const [arrived, setArrived] = useState(/** @type {string[]} */ ([]))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [dialog, setDialog] = useState(
    /** @type {null | { kind: 'agreement' } | { kind: 'waiver', guestId: string } | { kind: 'collect' } | { kind: 'hold' } | { kind: 'depart' } | { kind: 'undo' }} */ (null),
  )

  const l = lookup(state)
  const b = l.bookings.get(bookingId)
  const perms = dockPermissions(state.session.role)
  const today = state.workspace.today

  if (!b || !['confirmed', 'checked_in', 'in_progress', 'completed', 'no_show'].includes(b.status)) {
    return (
      <Panel className="dock-surface mt-2">
        <EmptyState icon="check" title="Nothing to check in" action={<TextLink to="/day-sheet">Back to the day sheet</TextLink>}>
          {b ? `${b.id} is ${BOOKING_STATUS[/** @type {keyof typeof BOOKING_STATUS} */ (b.status)].toLowerCase()}, so it isn’t on a day sheet.` : 'This booking doesn’t exist — check the reference on the guest’s email.'}
        </EmptyState>
      </Panel>
    )
  }

  const customer = contactOf(b, state)
  const yacht = l.yachts.get(b.yachtId)
  const experience = l.experiences.get(b.experienceId)
  const date = localDate(b.starts_at, b.timezone)
  const waiting = b.status === 'confirmed'
  const picture = checkInPicture(state, b, waiting ? { arrived } : {})
  const departure = departuresOn(state, date).find((d) => d.parties.some((p) => p.booking.id === b.id))
  const step = departure ? departureStep(departure, today) : null
  const sheet = `/day-sheet${date === today ? '' : `?date=${date}`}`
  const lead = b.guests[0]
  const signed = b.guests.filter((g) => g.waiver === 'signed')

  const done = (/** @type {string} */ message) => {
    setDialog(null)
    setError(null)
    toast(message)
  }
  /** @param {string} id */
  const toggle = (id) => {
    setArrived(arrived.includes(id) ? arrived.filter((x) => x !== id) : [...arrived, id])
    setError(null)
  }
  const submit = () => {
    const seconds = (Date.parse(clockNow()) - Date.parse(opened)) / 1000
    const result = checkIn(b.id, { arrived, seconds })
    if (!result.ok) return setError(result.error)
    toast(`${customer?.name ?? b.id} checked in · ${arrived.length} of ${b.guests.length} guests`)
  }

  const guestFor = dialog?.kind === 'waiver' ? b.guests.find((g) => g.id === dialog.guestId) : null

  return (
    <>
      <Link to={sheet} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Day sheet
      </Link>
      <PageHeader
        className="mt-2"
        eyebrow={`Check-in · ${b.id}`}
        title={customer?.name ?? b.id}
        sub={`${experience?.name ?? 'Trip'} on ${yacht?.name ?? 'a removed yacht'} · ${formatDateTime(b.starts_at, b.timezone)} · ${yacht?.marina ?? ''} · ${describeParty(b.party)}`}
        actions={
          <>
            <Button aria-pressed={sun} onClick={() => setSun(!sun)} size="large" variant={sun ? 'primary' : 'default'}>
              <Icon name="sun" size={16} />
              Sunlight mode {sun ? 'on' : 'off'}
            </Button>
            {perms.manifest && (
              <Button as={Link} to={`/day-sheet/manifest/${b.id}`} size="large">
                <Icon name="book" size={16} />
                Manifest
              </Button>
            )}
          </>
        }
      >
        <div className="mt-4">
          <StatusBadge status={dockState(state, b).label} />
        </div>
      </PageHeader>

      {!waiting ? (
        <Done
          booking={b}
          customerName={customer?.name ?? b.id}
          canSail={perms.sail && step?.step === 'depart'}
          waitingFor={step?.step === 'none' ? step.reason : ''}
          onDepart={() => setDialog({ kind: 'depart' })}
          onUndo={() => setDialog({ kind: 'undo' })}
          sheet={sheet}
          canUndo={perms.checkIn && b.status === 'checked_in'}
        />
      ) : (
        <>
          <Notice
            tone={picture.canCheckIn ? 'success' : 'warning'}
            title={picture.canCheckIn ? `Ready — ${arrived.length} of ${b.guests.length} guests here` : picture.summary}
            className="mb-5 text-sm"
          >
            {picture.canCheckIn
              ? 'Everything is signed, paid and crewed. Check them in.'
              : picture.blockers.some((x) => x.id === 'crew')
                ? 'Clear what you can below. Crew can only be fixed by the office.'
                : 'Each of these can be cleared below, here on the dock.'}
          </Notice>

          <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)] items-start gap-5 max-[1000px]:grid-cols-1">
            <div className="grid gap-5">
              <Step n={1} title="Documents" done={picture.docs.complete} sub={picture.docs.complete ? 'Everything is signed' : 'Hand the tablet to whoever still has to sign'}>
                <ul className="grid gap-2">
                  {picture.docs.agreementRequired && (
                    <Line
                      label="Charter agreement"
                      sub={(() => {
                        const doc = b.documents.find((d) => d.name === 'Charter agreement')
                        return doc?.status === 'signed' ? `Signed by ${doc.signedBy ?? 'the lead guest'}${doc.signedAt ? ` · ${formatDateTime(doc.signedAt, b.timezone, 'short')}` : ''}` : 'Signed once, by the lead guest'
                      })()}
                      status={picture.docs.agreementSigned ? 'Signed' : 'Awaiting signature'}
                      action={
                        !picture.docs.agreementSigned && perms.checkIn ? (
                          <Button variant="primary" size="large" onClick={() => setDialog({ kind: 'agreement' })}>
                            Sign on tablet
                          </Button>
                        ) : null
                      }
                    />
                  )}
                  {picture.docs.waiversRequired ? (
                    <>
                      {b.guests.map((g, i) =>
                        g.waiver === 'signed' ? null : (
                          <Line
                            key={g.id}
                            label={`Waiver · ${g.name ?? `Guest ${i + 1}`}`}
                            sub={`${GUEST_TYPES[/** @type {keyof typeof GUEST_TYPES} */ (g.type)]}${i === 0 ? ' · lead guest' : ''}${g.name ? '' : ' · details not given yet'}`}
                            status={DOCUMENT_STATE[/** @type {keyof typeof DOCUMENT_STATE} */ (g.waiver)]}
                            action={
                              perms.checkIn ? (
                                <Button variant="primary" size="large" onClick={() => setDialog({ kind: 'waiver', guestId: g.id })}>
                                  Sign on tablet
                                </Button>
                              ) : null
                            }
                          />
                        ),
                      )}
                      {signed.length > 0 && (
                        <Line
                          label={`${signed.length} of ${b.guests.length} waivers signed`}
                          sub={signed.map((g) => g.name ?? 'Unnamed guest').join(', ')}
                          status="Signed"
                        />
                      )}
                    </>
                  ) : (
                    <li className="text-[13px] text-muted">This trip doesn’t ask for guest waivers.</li>
                  )}
                </ul>
              </Step>

              <Step n={2} title="Balance" done={picture.owed.amount_cents <= 0} sub={picture.owed.amount_cents > 0 ? 'Taken before anyone boards' : 'Paid in full'}>
                {picture.owed.amount_cents > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm">
                      <span className="font-display text-[26px] font-medium tracking-[-0.6px] text-status-critical-fg tabular-nums">{formatMoney(picture.owed, { cents: true })}</span>
                      <span className="ml-2 text-muted">still owed</span>
                    </p>
                    {perms.checkIn && (
                      <Button variant="primary" size="large" onClick={() => setDialog({ kind: 'collect' })}>
                        <Icon name="money" size={16} />
                        Take {formatMoney(picture.owed, { cents: true })}
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted">Nothing to collect.</p>
                )}
              </Step>

              {picture.holdAmount && (
                <Step n={3} title="Damage hold" done={picture.held} sub={`${formatMoney(picture.holdAmount)} on the guest’s card — required for ${experience?.name ?? 'this trip'}`}>
                  {b.damageHold ? (
                    <p className="text-sm text-muted">
                      Authorized · code {b.damageHold.reference} · {formatTime(b.damageHold.at, b.timezone)} by {b.damageHold.by}
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="max-w-md text-[13px] leading-relaxed text-muted">A pre-authorization, not a charge. It’s released when the boat is back, unless something is damaged.</p>
                      {perms.checkIn && (
                        <Button variant="primary" size="large" onClick={() => setDialog({ kind: 'hold' })}>
                          Authorize hold
                        </Button>
                      )}
                    </div>
                  )}
                </Step>
              )}

              <Step n={picture.holdAmount ? 4 : 3} title="Crew" done={picture.crew.every((c) => !c.problem)} sub={picture.crew.length ? 'Confirmed and eligible for this trip' : 'No crew needed'}>
                <ul className="grid gap-2">
                  {picture.crew.map((c) => (
                    <Line
                      key={c.key}
                      label={`${c.role} · ${c.person?.name ?? 'Nobody assigned'}`}
                      sub={c.problem ?? 'Accepted · eligible on the day'}
                      status={c.assignment ? (c.problem && c.assignment.state === 'accepted' ? 'Not eligible' : ASSIGNMENT_STATE[/** @type {keyof typeof ASSIGNMENT_STATE} */ (c.assignment.state)]) : 'Unassigned'}
                    />
                  ))}
                </ul>
                {picture.crew.some((c) => c.problem) && (
                  <Notice tone="warning" className="mt-3" action={
                      perms.office ? (
                        <BookingLink bookingId={b.id} tab="crew" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
                          Fix the crew
                          <Icon name="arrow" size={14} />
                        </BookingLink>
                      ) : undefined
                    }>
                    The dock can’t assign crew — {perms.office ? 'fix it on the booking' : 'call the office'}. The party can’t board until a confirmed, eligible {picture.crew.find((c) => c.problem)?.role.toLowerCase()} is on it.
                  </Notice>
                )}
              </Step>
            </div>

            <Panel className="dock-surface sticky top-4 mb-0 max-[1000px]:static">
              <PanelHead
                title="Who’s here"
                sub={`${arrived.length} of ${b.guests.length} ticked · ${b.guests.length} booked`}
                action={
                  <Button size="large" onClick={() => setArrived(arrived.length === b.guests.length ? [] : b.guests.map((g) => g.id))}>
                    {arrived.length === b.guests.length ? 'Clear' : `All ${b.guests.length} here`}
                  </Button>
                }
              />
              <PanelBody className="grid gap-2">
                <ul className="grid gap-2" aria-label="Guests">
                  {b.guests.map((g, i) => {
                    const on = arrived.includes(g.id)
                    return (
                      <li key={g.id}>
                        <label
                          className={cx(
                            'flex min-h-[52px] cursor-pointer items-center gap-3.5 rounded-[14px] border px-4 py-2.5 text-sm transition-colors',
                            on ? 'border-accent/50 bg-accent-wash/60' : 'border-field-line bg-white/70 hover:bg-white',
                          )}
                        >
                          <input type="checkbox" checked={on} onChange={() => toggle(g.id)} className="size-[22px] shrink-0 accent-accent" />
                          <span className="min-w-0 flex-1">
                            <span className={cx('block font-medium', !g.name && 'text-muted italic')}>{g.name ?? `Guest ${i + 1} — details not given`}</span>
                            <span className="block text-xs text-muted">
                              {GUEST_TYPES[/** @type {keyof typeof GUEST_TYPES} */ (g.type)]}
                              {g === lead ? ' · lead guest' : ''}
                              {picture.docs.waiversRequired && g.waiver !== 'signed' ? ' · waiver unsigned' : ''}
                            </span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
                {arrived.length > 0 && arrived.length < b.guests.length && (
                  <p className="text-xs leading-relaxed text-muted">
                    {b.guests.length - arrived.length} not here will be recorded as not arrived — nobody is removed from the booking.
                  </p>
                )}
                <div className="mt-2 grid gap-2 border-t border-line pt-4">
                  {error && <Notice tone="critical">{error}</Notice>}
                  <Button variant="primary" size="large" className="min-h-[56px] text-base" disabled={!perms.checkIn || !picture.canCheckIn} onClick={submit}>
                    <Icon name="check" size={18} />
                    {arrived.length ? `Check in ${arrived.length} guest${arrived.length === 1 ? '' : 's'}` : 'Check in'}
                  </Button>
                  {!picture.canCheckIn && <p className="text-center text-xs font-medium text-status-warning-fg">{picture.summary}</p>}
                </div>
              </PanelBody>
            </Panel>
          </div>
        </>
      )}

      {dialog?.kind === 'agreement' && (
        <SignDialog booking={b} document="agreement" suggestedName={customer?.name ?? ''} onClose={() => setDialog(null)} onDone={done} />
      )}
      {dialog?.kind === 'waiver' && guestFor && (
        <SignDialog booking={b} document="waiver" guest={guestFor} suggestedName={guestFor.name ?? ''} onClose={() => setDialog(null)} onDone={done} />
      )}
      {dialog?.kind === 'collect' && <CollectDialog booking={b} owed={picture.owed} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'hold' && picture.holdAmount && <HoldDialog booking={b} amount={picture.holdAmount} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'depart' && departure && <DepartDialog departure={departure} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'undo' && (
        <UndoCheckInDialog
          bookingId={b.id}
          onClose={() => setDialog(null)}
          onDone={(m) => {
            setArrived([])
            done(m)
          }}
        />
      )}
    </>
  )
}

/**
 * One numbered step of the check-in, ticked when it's clear.
 *
 * @param {{ n: number, title: string, sub: string, done: boolean, children: import('react').ReactNode }} props
 */
function Step({ n, title, sub, done, children }) {
  return (
    <Panel className="dock-surface mb-0">
      <div className="flex items-center gap-3.5 border-b border-line px-6 py-4 max-[600px]:px-4">
        <span
          className={cx('grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold', done ? 'bg-status-default-bg text-status-default-fg' : 'bg-status-warning-bg text-status-warning-fg')}
          aria-hidden="true"
        >
          {done ? <Icon name="check" size={17} /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold">
            {title}
            <span className="sr-only">{done ? ' — done' : ' — needs doing'}</span>
          </h2>
          <p className="text-xs text-muted">{sub}</p>
        </div>
        <StatusBadge status={done ? 'Done' : 'To do'} className="max-[600px]:hidden" />
      </div>
      <div className="px-6 py-4 max-[600px]:px-4">{children}</div>
    </Panel>
  )
}

/**
 * @param {{ label: string, sub: string, status: string, action?: import('react').ReactNode }} props
 */
function Line({ label, sub, status, action }) {
  return (
    <li className="flex min-h-[52px] flex-wrap items-center gap-3 rounded-[14px] bg-row-hover px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted">{sub}</p>
      </div>
      <StatusBadge status={status} />
      {action}
    </li>
  )
}

/**
 * After check-in: who boarded, how long it took, and what comes next — see
 * the boat off, or undo a mistake while it's still at the dock.
 *
 * @param {{
 *   booking: import('../../../../api/store').WorkspaceState['bookings'][number],
 *   customerName: string,
 *   canSail: boolean,
 *   waitingFor: string,
 *   canUndo: boolean,
 *   sheet: string,
 *   onDepart: () => void,
 *   onUndo: () => void,
 * }} props
 */
function Done({ booking: b, customerName, canSail, waitingFor, canUndo, sheet, onDepart, onUndo }) {
  const c = b.checkIn
  const title =
    b.status === 'checked_in'
      ? `${customerName} is checked in`
      : b.status === 'in_progress'
        ? 'On the water'
        : b.status === 'completed'
          ? 'Back at the dock · trip completed'
          : 'Marked a no-show'
  return (
    <Panel className="dock-surface">
      <div className="flex flex-wrap items-center gap-5 px-6 py-6 max-[600px]:px-4">
        <span className={cx('grid size-14 shrink-0 place-items-center rounded-full', b.status === 'no_show' ? 'bg-status-critical-bg text-status-critical-fg' : 'bg-status-default-bg text-status-default-fg')}>
          <Icon name={b.status === 'no_show' ? 'close' : 'check'} size={26} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[24px] font-medium tracking-[-0.6px]">{title}</h2>
          <p className="mt-1 text-sm text-muted">
            {c
              ? `${c.arrived.length} of ${b.guests.length} guests · checked in ${formatTime(c.at, b.timezone)} by ${c.by}${c.seconds ? ` · took ${formatSeconds(c.seconds)}` : ''}`
              : 'This party didn’t board.'}
            {b.departedAt && ` · left ${formatTime(b.departedAt, b.timezone)}`}
            {b.returnedAt && ` · back ${formatTime(b.returnedAt, b.timezone)}`}
          </p>
          {c && c.arrived.length < b.guests.length && (
            <p className="mt-1 text-[13px] text-muted">
              Not here: {b.guests.flatMap((g, i) => (c.arrived.includes(g.id) ? [] : [g.name ?? `Guest ${i + 1}`])).join(', ')}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {canUndo && (
            <Button size="large" onClick={onUndo}>
              Undo check-in
            </Button>
          )}
          {canSail && (
            <Button size="large" onClick={onDepart}>
              <Icon name="ship" size={16} />
              Mark departed
            </Button>
          )}
          <Button as={Link} to={sheet} variant="primary" size="large">
            Back to the day sheet
          </Button>
        </div>
      </div>
      {b.status === 'checked_in' && waitingFor && <p className="border-t border-line px-6 py-3 text-xs text-muted max-[600px]:px-4">The boat leaves once everyone is checked in · {waitingFor.toLowerCase()}.</p>}
    </Panel>
  )
}
