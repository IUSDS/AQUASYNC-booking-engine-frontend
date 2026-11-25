import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { EmptyState } from '../../../../ui/EmptyState'
import { Field, Select } from '../../../../ui/Field'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { CapacityIndicator } from '../../../../components/CapacityIndicator'
import { slotsBetween } from '../../../../domain/calendar'
import { SLOT_SOURCES } from '../../../../domain/slots'
import { priceLabel } from '../../../../domain/experiences'
import { addDays, formatCalendarDate, formatDateRange, formatDuration } from '../../../../domain/time'
import { bookSlotHref } from '../links'

const RANGES = [7, 14, 30, 60]

/**
 * What's still for sale (PRD §11.3 Screen 10 design note — "if a faster
 * 'what's open' scan is wanted, add it as a view toggle within this screen").
 *
 * Every departure from the chosen day forward, soonest first, with its seats,
 * its price and — for one that can't be sold — why not, in the same words the
 * booking form uses. "Book" opens the booking form already filled in.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yachts: import('../../../../domain/yachts').Yacht[],
 *   date: string,
 *   experienceId: string,
 *   days: number,
 *   show: 'bookable' | 'all',
 *   templateNames: Map<string, string>,
 *   onParams: (patch: Record<string, string | null>) => void,
 *   onOpenSlot: (slotId: string) => void,
 * }} props
 */
export function OpenSlotsView({ state, yachts, date, experienceId, days, show, templateNames, onParams, onOpenSlot }) {
  const today = state.workspace.today
  const from = date < today ? today : date
  const to = addDays(from, days - 1)
  const all = slotsBetween(state, { from, to, yachtIds: yachts.map((y) => y.id), experienceId }).filter(
    (v) => v.state.key !== 'sailed' && v.state.key !== 'unsold',
  )
  const rows = show === 'all' ? all : all.filter((v) => v.bookable)
  const bookable = all.filter((v) => v.bookable)
  const seats = bookable.filter((v) => v.mode === 'shared').reduce((n, v) => n + v.remaining, 0)
  const charters = bookable.filter((v) => v.mode === 'exclusive').length

  /** @type {Map<string, typeof rows>} */
  const byDate = new Map()
  for (const v of rows) byDate.set(v.date, [...(byDate.get(v.date) ?? []), v])

  return (
    <Panel>
      <PanelHead
        title={`Open slots · ${formatDateRange(from, to)}`}
        sub={`${bookable.length} departures open to sell — ${charters} private charter${charters === 1 ? '' : 's'} and ${seats} shared seat${seats === 1 ? '' : 's'}`}
        action={
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Looking ahead" className="w-[150px]">
              <Select value={String(days)} onChange={(e) => onParams({ days: e.target.value === '14' ? null : e.target.value })}>
                {RANGES.map((n) => (
                  <option key={n} value={n}>
                    {n} days
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Show" className="w-[220px]">
              <Select value={show} onChange={(e) => onParams({ show: e.target.value === 'all' ? 'all' : null })}>
                <option value="bookable">Only what can be sold</option>
                <option value="all">Every departure</option>
              </Select>
            </Field>
          </div>
        }
        className="max-[920px]:flex-col max-[920px]:items-start"
      />

      {rows.length ? (
        <Table label="Departures">
          <thead>
            <tr>
              <Th>Departs</Th>
              <Th>Trip</Th>
              <Th>Seats</Th>
              <Th>Price</Th>
              <Th>Status</Th>
              <Th align="right">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {[...byDate].map(([day, list]) => (
              <Fragment key={day}>
                <tr>
                  <th colSpan={6} scope="colgroup" className="border-t border-[#e7ecf3] bg-[#f6f8fb]/80 px-[23px] py-2.5 text-left text-xs font-semibold text-ink-soft max-[600px]:px-4">
                    {formatCalendarDate(day, 'long')}
                    {day === today ? ' · today' : ''}
                  </th>
                </tr>
                {list.map((v) => (
                  <tr key={v.id} className="hover:bg-row-hover/70">
                    <Td className="whitespace-nowrap">
                      <span className="font-medium tabular-nums">
                        {v.timeLabel} <span className="text-xs font-normal text-muted">{v.zone}</span>
                      </span>
                      <CellSub>
                        {formatDuration(v.minutes)} ·{' '}
                        {v.slot.templateId ? templateNames.get(v.slot.templateId) ?? SLOT_SOURCES.template : SLOT_SOURCES[/** @type {keyof typeof SLOT_SOURCES} */ (v.slot.source)]}
                      </CellSub>
                    </Td>
                    <Td className="min-w-[220px]">
                      <span className="font-medium">{v.title}</span>
                      <CellSub>
                        {v.yacht?.name}
                        {v.variant ? ` · ${v.variant.label}` : ''}
                        {v.slot.label ? ` · ${v.experience?.name}` : ''}
                      </CellSub>
                    </Td>
                    <Td className="min-w-[190px]">
                      <CapacityIndicator mode={v.mode} confirmed={v.confirmed} held={v.held} total={v.total} />
                    </Td>
                    <Td className="whitespace-nowrap">
                      {v.price?.amount ? priceLabel(v.price.amount, v.price.unit) : '—'}
                      {v.price?.source === 'slot' ? <CellSub>Set on this departure</CellSub> : v.price?.source === 'entry' && <CellSub>{v.price.from.split(' · ')[0]}</CellSub>}
                    </Td>
                    <Td className="min-w-[200px]">
                      <StatusBadge status={v.state.label} />
                      {(!v.bookable || v.state.notes.length > 0) && (
                        <CellSub>{v.bookable ? v.state.notes.join(' ') : v.state.reason}</CellSub>
                      )}
                    </Td>
                    <Td align="right" className="whitespace-nowrap">
                      <span className="inline-flex gap-1.5">
                        {v.bookable && (
                          <Button as={Link} to={bookSlotHref(v)} size="small" variant="primary">
                            Book
                          </Button>
                        )}
                        <Button size="small" onClick={() => onOpenSlot(v.id)}>
                          Details
                        </Button>
                      </span>
                    </Td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          icon="calendar"
          title={show === 'all' ? 'No departures in these dates' : 'Nothing open to sell in these dates'}
          action={show === 'all' ? undefined : <Button onClick={() => onParams({ show: 'all' })}>Show every departure</Button>}
        >
          {show === 'all'
            ? 'No schedule builds departures here yet. Add one, or give an offering a schedule.'
            : 'Every departure is booked, held, closed or blocked. Look further ahead, or show every departure to see why.'}
        </EmptyState>
      )}
    </Panel>
  )
}
