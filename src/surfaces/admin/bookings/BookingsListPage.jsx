import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel } from '../../../ui/Panel'
import { Tabs } from '../../../ui/Tabs'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Checkbox, Field, Input, Select } from '../../../ui/Field'
import { EmptyState } from '../../../ui/EmptyState'
import { StatStrip } from '../../../ui/StatStrip'
import { BookingsTable } from '../../../components/BookingsTable'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { waitingOn } from '../../../api/source'
import { useBookingFilters, SECONDARY } from './useBookingFilters'
import {
  CHANNELS,
  PAYMENT_FILTERS,
  QUEUES,
  STATUS_FILTERS,
  allBookingViews,
  allYachts,
  filterBookings,
  inQueue,
  isLive,
  sortBookings,
} from '../../../domain/bookings'
import { formatMoney, sumMoney } from '../../../domain/money'
import { downloadCsv } from '../../../lib/csv'
import { cx } from '../../../lib/cx'

/**
 * Bookings list (PRD §11.3 Screen 19).
 *
 * One list for the whole funnel, from a first quote to a completed trip —
 * quotes are a filter here, not a module of their own (v2.1). Work queues sit
 * on top because staff come here with a job ("who still owes money?"); the
 * filters below narrow any queue further. Everything lives in the URL.
 */
export function BookingsListPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['bookings', 'quotes', 'customers', 'yachts', 'offerings', 'tourTypes', 'crewRules', 'crew'])
  if (waiting) return <ModuleLoad {...waiting} />
  return <BookingsList />
}

function BookingsList() {
  const state = useWorkspace()
  const today = state.workspace.today
  const { filters, update, reset, activeCount } = useBookingFilters()
  const [moreOpen, setMoreOpen] = useState(() => SECONDARY.some((k) => filters[k]))

  const views = useMemo(() => allBookingViews(state), [state])
  const queue = filters.queue ?? 'all'
  const sort = { key: filters.sort ?? 'departure', dir: /** @type {'asc'|'desc'} */ (filters.dir ?? 'asc') }

  const rows = useMemo(
    () =>
      sortBookings(
        filterBookings(views, { ...filters, queue, flagged: filters.flagged === '1' }),
        sort.key,
        sort.dir,
      ),
    [views, filters, queue, sort.key, sort.dir],
  )

  const live = views.filter((v) => isLive(v.booking))
  const openQuotes = views.filter((v) => v.booking.quote && ['draft', 'sent', 'open'].includes(v.booking.quote.state) && v.booking.status === 'quote')
  const attention = views.filter((v) => inQueue(v, 'attention'))
  const owed = sumMoney(live.map((v) => v.outstanding))

  const onSort = (/** @type {string} */ key) =>
    update({ sort: key, dir: sort.key === key && sort.dir === 'asc' ? 'desc' : 'asc' })

  const exportRows = () =>
    downloadCsv(`aquasync-bookings-${today}.csv`, [
      ['Reference', 'Guest', 'Email', 'Yacht', 'Experience', 'Departure date', 'Departure time', 'Zone', 'Guests', 'Status', 'Payment', 'Channel', 'Total', 'Paid', 'Outstanding'],
      ...rows.map((v) => [
        v.id,
        v.customer?.name ?? '',
        v.customer?.email ?? '',
        v.yacht?.name ?? '',
        v.experience?.name ?? '',
        v.date,
        v.timeLabel,
        v.zone,
        v.guests,
        v.statusLabel,
        v.paymentLabel ?? '',
        v.channelLabel,
        (v.total.amount_cents / 100).toFixed(2),
        (v.paid.amount_cents / 100).toFixed(2),
        (v.outstanding.amount_cents / 100).toFixed(2),
      ]),
    ])

  return (
    <>
      <PageHeader
        eyebrow="Daily operations"
        title="Bookings"
        sub="Every quote, reservation and completed trip — one list, one record each."
        actions={
          <>
            <Button onClick={exportRows} disabled={!rows.length}>
              <Icon name="download" size={16} />
              Export CSV
            </Button>
            <Button as={Link} to="/bookings/new" variant="primary">
              <Icon name="plus" size={16} />
              New booking
            </Button>
          </>
        }
      />

      <StatStrip
        items={[
          { label: 'Live bookings', value: live.length, hint: 'Confirmed and upcoming' },
          { label: 'Open quotes', value: openQuotes.length, hint: 'Draft or awaiting the customer' },
          { label: 'Need attention', value: attention.length, hint: 'Crew, documents, balance or re-accommodation', tone: attention.length ? 'alert' : 'default' },
          { label: 'Outstanding balance', value: formatMoney(owed), hint: 'Across live bookings' },
        ]}
      />

      <Panel>
        <div className="flex flex-col gap-4 px-6 pt-6 pb-5 max-[600px]:px-4">
          <Tabs
            label="Work queue"
            value={queue}
            onChange={(key) => update({ queue: key === 'all' ? null : key })}
            items={QUEUES.map((q) => ({ key: q.id, label: q.label, count: views.filter((v) => inQueue(v, q.id)).length }))}
          />

          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search" className="min-w-[260px] flex-[2] max-[600px]:min-w-full">
              <Input
                type="search"
                value={filters.q ?? ''}
                onChange={(e) => update({ q: e.target.value })}
                placeholder="Reference, guest, email or yacht"
              />
            </Field>
            <Field label="Status" className="min-w-[180px] flex-1">
              <Select value={filters.status ?? ''} onChange={(e) => update({ status: e.target.value })}>
                <option value="">Any status</option>
                <optgroup label="Booking">
                  {STATUS_FILTERS.filter((s) => !s.value.startsWith('quote:')).map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </optgroup>
                <optgroup label="Quote">
                  {STATUS_FILTERS.filter((s) => s.value.startsWith('quote:')).map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </optgroup>
              </Select>
            </Field>
            <Field label="Payment" className="min-w-[160px] flex-1">
              <Select value={filters.payment ?? ''} onChange={(e) => update({ payment: e.target.value })}>
                <option value="">Any payment state</option>
                {PAYMENT_FILTERS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </Field>
            <Button
              onClick={() => setMoreOpen((open) => !open)}
              aria-expanded={moreOpen}
              aria-controls="more-filters"
              className="mb-px"
            >
              More filters
              <span aria-hidden="true" className={cx('transition-transform', moreOpen && 'rotate-180')}>⌄</span>
            </Button>
          </div>

          {moreOpen && (
            <div id="more-filters" className="grid grid-cols-6 items-end gap-3 max-[1250px]:grid-cols-3 max-[600px]:grid-cols-1">
              <Field label="Yacht">
                <Select value={filters.yacht ?? ''} onChange={(e) => update({ yacht: e.target.value })}>
                  <option value="">All yachts</option>
                  {allYachts(state).map((y) => (
                    <option key={y.id} value={y.id}>{y.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Experience">
                <Select value={filters.experience ?? ''} onChange={(e) => update({ experience: e.target.value })}>
                  <option value="">All experiences</option>
                  {state.experiences.map((x) => (
                    <option key={x.id} value={x.id}>{x.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Channel">
                <Select value={filters.channel ?? ''} onChange={(e) => update({ channel: e.target.value })}>
                  <option value="">All channels</option>
                  {Object.entries(CHANNELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Departing from">
                <Input type="date" value={filters.from ?? ''} max={filters.to} onChange={(e) => update({ from: e.target.value })} />
              </Field>
              <Field label="Departing to">
                <Input type="date" value={filters.to ?? ''} min={filters.from} onChange={(e) => update({ to: e.target.value })} />
              </Field>
              <Checkbox
                label="Flagged only"
                checked={filters.flagged === '1'}
                onChange={(e) => update({ flagged: e.target.checked ? '1' : null })}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft/70 px-6 py-3 text-xs text-muted max-[600px]:px-4" aria-live="polite">
          <span>
            {rows.length} {rows.length === 1 ? 'booking' : 'bookings'}
            {activeCount > 0 && ` · ${activeCount} filter${activeCount === 1 ? '' : 's'} applied`}
          </span>
          <span className="flex items-center gap-4">
            Times shown in each yacht’s local zone
            {activeCount > 0 && (
              <button type="button" onClick={reset} className="font-semibold text-accent hover:underline">
                Clear filters
              </button>
            )}
          </span>
        </div>

        <BookingsTable
          rows={rows}
          today={today}
          label="Bookings"
          sort={sort}
          onSort={onSort}
          empty={
            <EmptyState
              icon="book"
              title="No bookings match these filters"
              action={activeCount > 0 || queue !== 'all' ? <Button onClick={reset}>Clear filters</Button> : undefined}
            >
              Try a wider date range or another status. Quotes, cancelled and completed trips are all in this list.
            </EmptyState>
          }
        />
      </Panel>
    </>
  )
}
