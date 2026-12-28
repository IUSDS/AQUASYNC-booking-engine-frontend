import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { EmptyState } from '../../../ui/EmptyState'
import { TextLink } from '../../../ui/TextLink'
import { DetailList } from '../../../ui/DetailList'
import { Field, Input, Select, Textarea } from '../../../ui/Field'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { YachtThumb } from '../../../components/YachtThumb'
import { useClock } from '../../../hooks/useClock'
import { useToast } from '../../../hooks/useToast'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { logActivity, moveStage, readEnquiry, updateEnquiry } from '../../../api/sales'
import { CONNECTED, waitingOn } from '../../../api/source'
import { lookup } from '../../../domain/bookings'
import { formatMoney } from '../../../domain/money'
import { addDays, formatDateTime, localDate, localTime, zonedInstant } from '../../../domain/time'
import { LOGGABLE, OPEN_STAGES, SOURCES, STAGE_LABELS, activityLabel, datesLabel, dealValue, isDue, isOpen, matchFleet, sinceLabel } from '../../../domain/sales'
import { cx } from '../../../lib/cx'
import { EnquiryDialog } from './EnquiryDialog'
import { BookedDialog, LostDialog } from './StageDialogs'
import { ProposalsPanel } from './ProposalsPanel'

/** @typedef {import('../../../domain/sales').Enquiry} Enquiry */

/**
 * One deal: what they asked for, where it stands, what to do next, everything
 * said so far, and the proposals they've been sent. Read again each time it's
 * opened, since the client may have opened or answered a proposal meanwhile.
 */
export function EnquiryPage() {
  const { enquiryId = '' } = useParams()
  const state = useWorkspace()
  const waiting = waitingOn(state, ['sales'])
  if (waiting) return <ModuleLoad {...waiting} />
  return <Deal key={enquiryId} id={enquiryId} />
}

/** @param {{ id: string }} props */
function Deal({ id }) {
  const state = useWorkspace()
  const now = useClock(30000)
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {null | 'edit' | 'booked' | 'lost'} */ (null))
  const [problem, setProblem] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const e = state.enquiries.find((x) => x.id === id)

  useEffect(() => {
    let showing = true
    const read = async () => {
      const r = await readEnquiry(id)
      if (showing) setProblem(r.ok ? null : r.error)
    }
    void read()
    const timer = setInterval(read, 60000)
    return () => {
      showing = false
      clearInterval(timer)
    }
  }, [id])

  if (!e) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="funnel" title="No such enquiry" action={<TextLink to="/sales">Back to sales</TextLink>}>
          It may belong to another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const open = isOpen(e)
  /** @param {string} stage */
  const move = async (stage) => {
    setBusy(true)
    const r = await moveStage(e.id, { stage })
    setBusy(false)
    toast(r.ok ? `Moved to ${STAGE_LABELS[/** @type {keyof typeof STAGE_LABELS} */ (stage)]}` : r.error)
  }
  const saved = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }
  const known = state.customers.find((c) => c.id === e.customer_id)
  const owner = state.staff.find((u) => u.id === e.owner_id)

  return (
    <>
      <Link to="/sales" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Sales
      </Link>
      <PageHeader
        className="mt-4 mb-5"
        eyebrow={`${e.reference} · ${SOURCES[e.source] ?? e.source} · ${sinceLabel(e.created_at, now)}`}
        title={e.full_name}
        actions={
          <>
            <Button onClick={() => setDialog('edit')}>Edit</Button>
            {open && (
              <>
                <Button onClick={() => setDialog('lost')}>Mark lost</Button>
                <Button onClick={() => setDialog('booked')}>Mark booked</Button>
                <Button as={Link} to={`/sales/${e.id}/proposals/new`} variant="primary">
                  <Icon name="plus" size={16} />
                  New proposal
                </Button>
              </>
            )}
            {!open && (
              <Button onClick={() => move('qualified')} disabled={busy}>
                Reopen deal
              </Button>
            )}
          </>
        }
      >
        <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {e.email && (
            <a href={`mailto:${e.email}`} className="hover:text-accent hover:underline">
              {e.email}
            </a>
          )}
          {e.phone && (
            <a href={`tel:${e.phone.replace(/[^\d+]/g, '')}`} className="hover:text-accent hover:underline">
              {e.phone}
            </a>
          )}
          {known && (
            <Link to={`/customers/${known.id}`} className="font-medium text-accent hover:underline">
              Has a customer record
            </Link>
          )}
        </p>
      </PageHeader>

      {problem && (
        <Notice tone="warning" className="mb-5" title="This may be out of date">
          {problem}
        </Notice>
      )}
      {open && e.guest_booking && (
        <Notice
          tone="success"
          className="mb-5"
          title={`They have a booking: ${e.guest_booking.reference}`}
          action={
            <button type="button" className="text-[13px] font-semibold underline" onClick={() => setDialog('booked')}>
              Mark booked
            </button>
          }
        >
          It was made after this enquiry, with the same email.
        </Notice>
      )}

      {open ? (
        <Stages stage={e.stage} busy={busy} onMove={move} />
      ) : (
        <Notice tone={e.stage === 'booked' ? 'success' : 'info'} className="mb-5" title={e.stage === 'booked' ? 'Booked' : 'Lost'}>
          {e.stage === 'lost' ? e.lost_reason : e.guest_booking && e.booking_id ? <Link to={`/bookings/${e.guest_booking.reference}`} className="font-semibold underline">{e.guest_booking.reference}</Link> : 'No booking is linked.'}
          {e.closed_at && ` · ${sinceLabel(e.closed_at, now)}`}
        </Notice>
      )}

      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-5 max-[1000px]:grid-cols-1 max-[1000px]:gap-0">
        <div className="min-w-0">
          {open && <NextStepPanel key={`${e.next_step}|${e.next_step_at}`} e={e} now={now} />}
          <ProposalsPanel e={e} now={now} />
          <HistoryPanel e={e} />
        </div>
        <div className="min-w-0">
          <Panel>
            <PanelHead title="What they want" />
            <PanelBody>
              {e.message && <blockquote className="mb-5 rounded-xl bg-[#f3f6fa] px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-ink-soft">{e.message}</blockquote>}
              <DetailList
                columns={2}
                className="max-[600px]:grid-cols-2!"
                items={[
                  { label: 'Occasion', value: e.occasion ?? '—' },
                  { label: 'Guests', value: e.guests ?? '—' },
                  { label: 'When', value: datesLabel(e) ?? '—' },
                  { label: 'Where from', value: e.destination ?? '—' },
                  { label: 'Their budget', value: e.budget_cents === null ? '—' : formatMoney({ amount_cents: e.budget_cents, currency: e.currency }) },
                  { label: 'Deal value', value: dealValue(e).amount_cents ? formatMoney(dealValue(e)) : '—', hint: e.value_cents === null && e.budget_cents !== null ? 'Their budget, until you set one' : undefined },
                  { label: 'Asked about', value: e.interest ?? '—' },
                  { label: 'Owner', value: owner?.name ?? 'Nobody yet' },
                ]}
              />
            </PanelBody>
          </Panel>
          {open && <FitPanel e={e} />}
        </div>
      </div>

      {dialog === 'edit' && <EnquiryDialog enquiry={e} onClose={() => setDialog(null)} onDone={() => saved('Changes saved')} />}
      {dialog === 'lost' && <LostDialog e={e} onClose={() => setDialog(null)} onDone={() => saved('Marked as lost')} />}
      {dialog === 'booked' && <BookedDialog e={e} onClose={() => setDialog(null)} onDone={() => saved('Marked as booked')} />}
    </>
  )
}

/** Where an open deal stands. Pressing a stage moves it there. @param {{ stage: string, busy: boolean, onMove: (stage: string) => void }} props */
function Stages({ stage, busy, onMove }) {
  const at = OPEN_STAGES.findIndex((s) => s.key === stage)
  return (
    <div role="group" aria-label="Stage" className="mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-white/60 bg-white/55 p-1.5 [scrollbar-width:none]">
      {OPEN_STAGES.map((s, i) => (
        <button
          key={s.key}
          type="button"
          aria-pressed={i === at}
          disabled={busy || i === at}
          title={s.hint}
          onClick={() => onMove(s.key)}
          className={cx(
            'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors',
            i === at ? 'bg-deep text-white' : i < at ? 'bg-accent-wash text-tab-selected-fg hover:bg-white' : 'text-tab-idle hover:bg-white',
          )}
        >
          {i < at && <Icon name="check" size={13} />}
          {s.label}
        </button>
      ))}
    </div>
  )
}

/**
 * The one thing to do next. Done clears it and asks for another, so an open
 * deal is never left without one.
 *
 * @param {{ e: Enquiry, now: string }} props
 */
function NextStepPanel({ e, now }) {
  const { workspace } = useWorkspace()
  const toast = useToast()
  const tz = workspace.timezone
  const today = localDate(now, tz)
  const [editing, setEditing] = useState(!e.next_step)
  const [text, setText] = useState(e.next_step ?? '')
  const [date, setDate] = useState(e.next_step_at ? localDate(e.next_step_at, tz) : addDays(today, 1))
  const [time, setTime] = useState(e.next_step_at ? localTime(e.next_step_at, tz) : '10:00')
  const [busy, setBusy] = useState(false)
  const due = isDue(e, now)

  /** @param {Record<string, any>} body @param {string} message */
  const save = async (body, message) => {
    setBusy(true)
    const r = await updateEnquiry(e.id, body)
    setBusy(false)
    toast(r.ok ? message : r.error)
  }

  if (!editing) {
    return (
      <Panel className={due ? 'border-status-critical-fg/30' : undefined}>
        <div className="flex flex-wrap items-center gap-4 px-[25px] py-5 max-[600px]:px-5">
          <span className={cx('grid size-10 shrink-0 place-items-center rounded-full', due ? 'bg-status-critical-bg text-status-critical-fg' : 'bg-accent-wash text-accent')}>
            <Icon name="clock" size={18} />
          </span>
          <div className="min-w-[180px] flex-1">
            <h2 className="text-xs text-muted">Next step</h2>
            <p className="mt-0.5 font-medium">{e.next_step}</p>
            {e.next_step_at && (
              <p className={cx('mt-0.5 text-xs', due ? 'font-medium text-status-critical-fg' : 'text-muted')}>
                {due ? 'Was due' : 'Due'} {sinceLabel(e.next_step_at, now)}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <Button size="small" onClick={() => setEditing(true)}>
              Change
            </Button>
            <Button size="small" variant="primary" disabled={busy} onClick={() => save({ next_step: null, next_step_at: null }, 'Done. What’s next?')}>
              Done
            </Button>
          </div>
        </div>
      </Panel>
    )
  }
  return (
    <Panel>
      <form
        className="flex flex-wrap items-end gap-3 px-[25px] py-5 max-[600px]:px-5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim()) return toast('Write what to do next.')
          if (!date || !time) return toast('Choose when.')
          void save({ next_step: text.trim(), next_step_at: zonedInstant(date, time, tz) }, 'Next step saved').then(() => setEditing(false))
        }}
      >
        <Field label="Next step" className="min-w-[220px] flex-1">
          <Input value={text} maxLength={200} onChange={(event) => setText(event.target.value)} placeholder="Call about the menu" autoComplete="off" />
        </Field>
        <Field label="Day" className="w-[160px] max-[600px]:flex-1">
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Time" className="w-[130px] max-[600px]:flex-1">
          <Input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>
          Save
        </Button>
        {e.next_step && <Button onClick={() => setEditing(false)}>Cancel</Button>}
      </form>
    </Panel>
  )
}

/** Everything said and done on the deal, newest first, and where to add to it. @param {{ e: Enquiry }} props */
function HistoryPanel({ e }) {
  const { workspace, staff } = useWorkspace()
  const toast = useToast()
  const [kind, setKind] = useState('note')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)

  return (
    <Panel>
      <PanelHead title="History" />
      <PanelBody>
        <form
          className="mb-6 grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!body.trim()) return toast('Write what happened first.')
            setBusy(true)
            const r = await logActivity(e.id, { kind, body: body.trim() })
            setBusy(false)
            if (!r.ok) return toast(r.error)
            setBody('')
            toast('Added')
          }}
        >
          <Field label="Add to the history">
            <Textarea rows={2} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} placeholder="What was said, or what the team should know" />
          </Field>
          <div className="flex flex-wrap items-center gap-2.5">
            <Select aria-label="Kind" value={kind} onChange={(event) => setKind(event.target.value)} className="w-[140px]!">
              {LOGGABLE.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </Select>
            <Button type="submit" disabled={busy}>
              Add
            </Button>
            {kind !== 'note' && !e.first_response_at && <span className="text-xs text-muted">Counts as your first reply.</span>}
          </div>
        </form>
        {e.activities ? (
          <ol>
            {e.activities.map((a, i, list) => {
              const theirs = ['client_message', 'proposal_viewed', 'proposal_approved', 'proposal_declined'].includes(a.kind)
              const by = a.actor_id ? (staff.find((u) => u.id === a.actor_id)?.name ?? 'Staff') : theirs ? e.full_name : null
              return (
                <li key={a.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < list.length - 1 && <span aria-hidden="true" className="absolute top-4 bottom-0 left-[5px] w-px bg-hairline" />}
                  <span aria-hidden="true" className={cx('relative z-10 mt-1.5 size-[11px] shrink-0 rounded-full', theirs ? 'bg-accent' : 'bg-[#b8c6da]')} />
                  <div className="min-w-0">
                    <p className="text-sm">{activityLabel(a.kind)}</p>
                    {a.body && <p className="mt-1 rounded-lg bg-[#f3f6fa] px-3 py-2 text-[13px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line text-ink-soft">{a.body}</p>}
                    <p className="mt-1 text-xs text-muted">
                      {by && `${by} · `}
                      <time dateTime={a.created_at}>{formatDateTime(a.created_at, workspace.timezone, 'medium')}</time>
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="text-sm text-muted">Loading…</p>
        )}
      </PanelBody>
    </Panel>
  )
}

/** The yachts that suit the brief, each one press from a proposal. @param {{ e: Enquiry }} props */
function FitPanel({ e }) {
  const state = useWorkspace()
  if (waitingOn(state, ['offerings', 'yachts', 'tourTypes', 'departures'])) return null
  const found = matchFleet(state, e)
  const [top, rest] = [found.slice(0, 3), found.length - 3]
  return (
    <Panel>
      <PanelHead title="Yachts that fit" sub={e.guests || e.date_from || e.destination ? 'From your fleet, best match first.' : 'Add guests, dates or a place for a better match.'} />
      {top.length ? (
        <ul>
          {top.map(({ offering: o, fits, checks, price }) => (
            <li key={o.id} className="flex items-center gap-3.5 border-b border-line-soft/50 px-[25px] py-3.5 last:border-0 max-[600px]:px-5">
              <YachtThumb yacht={lookup(state).yachts.get(o.yachtId)} className="size-14" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{o.yacht.name}</p>
                <p className="text-xs text-muted">
                  {o.experience.name}
                  {price && !CONNECTED ? ` · ${formatMoney(price)}` : ''}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-status-default-fg">{fits.join(' · ')}</p>
                {checks.length > 0 && <p className="text-xs leading-relaxed text-status-warning-fg">{checks.join(' · ')}</p>}
              </div>
              <Button as={Link} size="small" to={`/sales/${e.id}/proposals/new?offering=${encodeURIComponent(o.id)}`} aria-label={`Propose ${o.yacht.name}`}>
                Propose
              </Button>
            </li>
          ))}
          {rest > 0 && <li className="px-[25px] py-3 text-xs text-muted max-[600px]:px-5">{rest} more in the proposal’s yacht list.</li>}
        </ul>
      ) : (
        <EmptyState icon="ship" title="Nothing in the fleet takes this party">
          You can still propose a yacht from outside your fleet by name.
        </EmptyState>
      )}
    </Panel>
  )
}
