import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Panel } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { Field, Input, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { useClock } from '../../../hooks/useClock'
import { useToast } from '../../../hooks/useToast'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { moveStage, refreshEnquiries } from '../../../api/sales'
import { waitingOn } from '../../../api/source'
import { OPEN_STAGES, SOURCES, STAGE_LABELS, briefLine, dealValue, isDue, isOpen, proposalBadge, salesOverview, salesRows, sinceLabel, stageBadge } from '../../../domain/sales'
import { formatMoney, money } from '../../../domain/money'
import { liveParams } from '../../../lib/url'
import { cx } from '../../../lib/cx'
import { EnquiryDialog } from './EnquiryDialog'

/** @typedef {import('../../../domain/sales').Enquiry} Enquiry */

/**
 * Sales: every enquiry, from the website, the booking chat or a phone call,
 * as a deal moving towards a booking. The board shows open deals by stage and
 * moves one with a drag; the list puts the most overdue first.
 */
export function SalesPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['sales'])
  if (waiting) return <ModuleLoad {...waiting} />
  return <Sales />
}

function Sales() {
  const state = useWorkspace()
  const now = useClock(30000)
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)

  // Enquiries arrive without staff doing anything: read them again on the way in, and while the page is open.
  useEffect(() => {
    void refreshEnquiries()
    const timer = setInterval(() => void refreshEnquiries(), 60000)
    return () => clearInterval(timer)
  }, [])

  const filter = { q: params.get('q') ?? '', owner: params.get('owner') ?? '', view: params.get('view') ?? 'open' }
  const board = filter.view === 'open' && params.get('layout') !== 'list'
  const rows = salesRows(state, filter, now)
  const o = salesOverview(state, now)

  /** @param {Record<string, string | null>} patch */
  const update = (patch) =>
    setParams(
      () => {
        const next = liveParams()
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        return next
      },
      { replace: true },
    )

  /** @param {string} id @param {string} stage */
  const move = async (id, stage) => {
    const r = await moveStage(id, { stage })
    toast(r.ok ? `${r.enquiry.full_name} moved to ${STAGE_LABELS[/** @type {keyof typeof STAGE_LABELS} */ (stage)]}` : r.error)
  }

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title="Enquiries & deals"
        sub="Everyone who has asked about a charter, what to do next for each, and the proposals they’ve been sent."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Icon name="plus" size={16} />
            Add enquiry
          </Button>
        }
      />

      <StatStrip
        items={[
          { label: 'Open deals', value: o.open, hint: `${formatMoney(o.openValue)} in play` },
          { label: 'Waiting for a first reply', value: o.unanswered, hint: o.unanswered ? 'Reply within the hour' : 'Everyone has been answered', tone: o.unanswered ? 'alert' : 'default' },
          { label: 'Need you now', value: o.due, hint: 'Next step is due, or not set' },
          { label: 'Booked this month', value: o.wonThisMonth, hint: `${formatMoney(o.wonValue)}${o.winRate === null ? '' : ` · ${o.winRate}% of closed deals won`}` },
        ]}
      />

      <Panel>
        <div className="flex flex-col gap-4 px-6 pt-6 pb-5 max-[600px]:px-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              label="Deals"
              value={filter.view}
              onChange={(key) => update({ view: key === 'open' ? null : key })}
              items={[
                { key: 'open', label: 'Open', count: o.open },
                { key: 'due', label: 'Need you now', count: o.due },
                { key: 'booked', label: 'Booked', count: o.booked },
                { key: 'lost', label: 'Lost', count: o.lost },
              ]}
            />
            {filter.view === 'open' && (
              <Tabs
                label="Show as"
                value={board ? 'board' : 'list'}
                onChange={(key) => update({ layout: key === 'list' ? 'list' : null })}
                items={[
                  { key: 'board', label: 'Board' },
                  { key: 'list', label: 'List' },
                ]}
              />
            )}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search" className="min-w-[260px] flex-[2] max-[600px]:min-w-full">
              <Input type="search" value={filter.q} onChange={(e) => update({ q: e.target.value })} placeholder="Name, email, phone, occasion or reference" />
            </Field>
            <Field label="Owner" className="min-w-[170px] flex-1">
              <Select value={filter.owner} onChange={(e) => update({ owner: e.target.value })}>
                <option value="">Anyone</option>
                <option value="none">Nobody yet</option>
                {state.staff.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                    {u.id === state.session.userId ? ' (you)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        {board ? (
          <Board rows={rows} now={now} staff={state.staff} onMove={move} />
        ) : rows.length ? (
          <Table label="Enquiries">
            <thead>
              <tr>
                <Th>Client</Th>
                <Th>Stage</Th>
                <Th>{filter.view === 'lost' ? 'Why' : filter.view === 'booked' ? 'Booking' : 'Next step'}</Th>
                <Th>Proposal</Th>
                <Th align="right">Value</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="cursor-pointer transition-colors hover:bg-row-hover" onClick={() => navigate(`/sales/${e.id}`)}>
                  <Td>
                    <Link to={`/sales/${e.id}`} className="font-medium hover:text-accent hover:underline" onClick={(event) => event.stopPropagation()}>
                      {e.full_name}
                    </Link>
                    <CellSub>{briefLine(e)}</CellSub>
                  </Td>
                  <Td>
                    <StatusBadge status={stageBadge(e.stage)} />
                    <CellSub>
                      {SOURCES[e.source] ?? e.source} · {sinceLabel(e.created_at, now)}
                    </CellSub>
                  </Td>
                  <Td>{e.stage === 'lost' ? e.lost_reason : e.stage === 'booked' ? (e.guest_booking?.reference ?? 'Not in the booking engine') : <NextStep e={e} now={now} />}</Td>
                  <Td>{e.latest_proposal ? <StatusBadge status={proposalBadge(e.latest_proposal)} /> : '—'}</Td>
                  <Td align="right" className="tabular-nums">
                    {dealValue(e).amount_cents ? formatMoney(dealValue(e)) : '—'}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="funnel" title={filter.q || filter.owner ? 'No deals match' : filter.view === 'due' ? 'Nothing is waiting on you' : 'No deals here yet'}>
            {filter.q || filter.owner ? 'Try part of a name, or another owner.' : filter.view === 'due' ? 'Every open deal has a next step, and none is late.' : 'Enquiries from your website and booking chat arrive here by themselves. Add the ones that come by phone.'}
          </EmptyState>
        )}
      </Panel>

      {adding && (
        <EnquiryDialog
          onClose={() => setAdding(false)}
          onDone={(e) => {
            setAdding(false)
            toast(`${e.full_name} added`)
            navigate(`/sales/${e.id}`)
          }}
        />
      )}
    </>
  )
}

/** What to do next on a deal, and when. @param {{ e: Enquiry, now: string }} props */
function NextStep({ e, now }) {
  if (!e.next_step) return <span className="text-status-critical-fg">No next step</span>
  const due = isDue(e, now)
  return (
    <>
      {e.next_step}
      {e.next_step_at && <small className={cx('mt-1 block text-xs', due ? 'font-medium text-status-critical-fg' : 'text-[#7b889a]')}>{due ? `Was due ${sinceLabel(e.next_step_at, now)}` : `Due ${sinceLabel(e.next_step_at, now)}`}</small>}
    </>
  )
}

/**
 * Open deals by stage. A card drags to another stage; the same move is on the
 * deal's own page for a keyboard or a phone. On a narrow screen the columns
 * sit side by side and swipe.
 *
 * @param {{ rows: Enquiry[], now: string, staff: { id: string, name: string }[], onMove: (id: string, stage: string) => void }} props
 */
function Board({ rows, now, staff, onMove }) {
  const [over, setOver] = useState(/** @type {string | null} */ (null))
  return (
    <div role="region" aria-label="Deals by stage" tabIndex={0} className="flex snap-x gap-3 overflow-x-auto px-6 pb-6 max-[600px]:px-4">
      {OPEN_STAGES.map((stage) => {
        const deals = rows.filter((e) => e.stage === stage.key)
        const value = deals.reduce((n, e) => n + dealValue(e).amount_cents, 0)
        return (
          <section
            key={stage.key}
            aria-label={stage.label}
            onDragOver={(event) => {
              event.preventDefault()
              setOver(stage.key)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(/** @type {Node | null} */ (event.relatedTarget))) setOver(null)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setOver(null)
              const id = event.dataTransfer.getData('text/plain')
              const deal = rows.find((e) => e.id === id)
              if (deal && isOpen(deal) && deal.stage !== stage.key) onMove(id, stage.key)
            }}
            className={cx('min-h-[220px] min-w-[220px] flex-1 snap-start rounded-2xl bg-[#edf2f7]/70 p-2.5 transition-shadow max-[600px]:min-w-[78vw]', over === stage.key && 'ring-2 ring-accent/50')}
          >
            <h2 className="flex items-baseline justify-between gap-2 px-1.5 pt-1 text-[13px] font-semibold">
              <span>
                {stage.label} <span className="font-normal text-muted tabular-nums">{deals.length}</span>
              </span>
              {value > 0 && <span className="text-xs font-normal text-muted tabular-nums">{formatMoney(money(value, deals[0].currency))}</span>}
            </h2>
            <p className="mb-2.5 px-1.5 text-[11px] text-muted">{stage.hint}</p>
            <ul className="grid gap-2">
              {deals.map((e) => (
                <li key={e.id}>
                  <DealCard e={e} now={now} owner={staff.find((u) => u.id === e.owner_id)?.name ?? null} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/** @param {{ e: Enquiry, now: string, owner: string | null }} props */
function DealCard({ e, now, owner }) {
  const p = e.latest_proposal
  const value = dealValue(e)
  return (
    <Link
      to={`/sales/${e.id}`}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', e.id)
        event.dataTransfer.effectAllowed = 'move'
      }}
      className="block rounded-xl border border-white bg-white/95 p-3 shadow-[0_2px_8px_#2846700d] transition-shadow hover:shadow-[0_6px_18px_#28467020]"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{e.full_name}</span>
        {value.amount_cents > 0 && <span className="shrink-0 text-xs text-ink-soft tabular-nums">{formatMoney(value)}</span>}
      </span>
      <span className="mt-1 block text-xs leading-relaxed text-muted">{briefLine(e)}</span>
      {p && (
        <span className="mt-2 block">
          <StatusBadge status={proposalBadge(p)} />
        </span>
      )}
      <span className="mt-2.5 block border-t border-line-soft/60 pt-2 text-xs">
        <NextStep e={e} now={now} />
      </span>
      <span className="mt-1.5 block text-[11px] text-muted">{owner ?? 'Nobody on it yet'}</span>
    </Link>
  )
}
