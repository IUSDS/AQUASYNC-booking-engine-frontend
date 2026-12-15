import { StatusBadge } from './StatusBadge'
import { BookingLink } from './BookingLink'
import { useBookingQuickView } from '../hooks/useBookingQuickView'
import { YachtThumb } from './YachtThumb'
import { formatMoney } from '../domain/money'
import { relativeDay } from '../domain/time'
import { CellSub, SortTh, Table, Td, Th } from '../ui/Table'

/**
 * The bookings table.
 *
 * Shared by the dashboard and the bookings list — the PRD's funnel is one list
 * from first quote to completed trip (§11.2), so it is one table too. Rows are
 * booking views from `domain/bookings`, which already carry every derived fact
 * (payment state, readiness, zone), so the table only lays them out.
 *
 * A row opens its booking over the page (the quick view), so the list, its
 * filters and its scroll stay where they were; the quick view links on to the
 * booking's own page. Each row's reference is a real link rather than a
 * `role="button"` row, so keyboard and screen-reader users get the same as a
 * mouse click, and Ctrl/⌘-click still opens the whole page in a new tab.
 * Sorting is optional: pass `sort` and `onSort` to make the headers sortable.
 *
 * @param {{
 *   rows: import('../domain/bookings').BookingView[],
 *   today: string,
 *   label?: string,
 *   sort?: { key: string, dir: 'asc'|'desc' },
 *   onSort?: (key: string) => void,
 *   empty?: import('react').ReactNode,
 * }} props
 */
export function BookingsTable({ rows, today, label = 'Bookings', sort, onSort, empty }) {
  const quick = useBookingQuickView()
  const sortable = Boolean(sort && onSort)

  /** @param {string} text @param {string} key @param {'left'|'right'} [align] */
  const head = (text, key, align) =>
    sortable ? (
      <SortTh label={text} sortKey={key} sort={sort} onSort={onSort} align={align} />
    ) : (
      <Th align={align}>{text}</Th>
    )

  return (
    <>
      <Table label={label}>
        <thead>
          <tr>
            {head('Booking / guest', 'reference')}
            <Th>Yacht / experience</Th>
            {head('Departure', 'departure')}
            {head('Party', 'party')}
            {head('Total', 'total')}
            <Th>Status</Th>
            <Th>
              <span className="sr-only">Open</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={() => quick.open(row.id)}
              className="cursor-pointer transition-colors hover:bg-row-hover"
            >
              <Td>
                <BookingLink bookingId={row.id} onClick={(event) => event.stopPropagation()} className="font-medium text-accent hover:underline">
                  {row.id}
                </BookingLink>
                <CellSub>{row.customer?.name}</CellSub>
              </Td>
              <Td>
                <div className="flex items-center gap-3">
                  <YachtThumb yacht={row.yacht} className="h-[42px] w-[54px] max-[600px]:hidden" />
                  <div className="min-w-0">
                    <strong className="font-medium whitespace-nowrap">{row.yacht?.name}</strong>
                    <CellSub>{row.experience?.name}</CellSub>
                  </div>
                </div>
              </Td>
              <Td className="whitespace-nowrap">
                {row.timeLabel}
                <CellSub>
                  {row.dateLabel} · {row.zone}
                </CellSub>
              </Td>
              <Td className="whitespace-nowrap">{row.guests} guests</Td>
              <Td className="whitespace-nowrap tabular-nums">
                {formatMoney(row.total)}
                <CellSub>{totalSub(row, today)}</CellSub>
              </Td>
              <Td>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status={row.statusLabel} />
                  {row.paymentLabel && !['Paid in full', 'No payment due'].includes(row.paymentLabel) && (
                    <StatusBadge status={row.paymentLabel} />
                  )}
                  {row.flagged && <StatusBadge status="Needs re-accommodation" />}
                </div>
              </Td>
              <Td align="right">
                <BookingLink
                  bookingId={row.id}
                  onClick={(event) => event.stopPropagation()}
                  aria-label={`Open ${row.id}`}
                  className="inline-flex rounded-btn border border-[#d8e1ee] bg-white/75 px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-accent-wash"
                >
                  Open
                </BookingLink>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {rows.length === 0 && empty}
    </>
  )
}

/**
 * The line under the total: what has been paid, or for a quote, when it runs
 * out (PRD §11.3 Screen 18 — "expiry countdowns shown on each row").
 *
 * @param {import('../domain/bookings').BookingView} row
 * @param {string} today
 */
function totalSub(row, today) {
  const b = row.booking
  if (b.quote && b.status === 'quote') {
    if (b.quote.state === 'sent' || b.quote.state === 'draft') {
      const when = relativeDay(b.quote.expiresOn, today)
      return when.endsWith('ago') ? `Expired ${when}` : `Expires ${when}`
    }
    return 'Not accepted'
  }
  if (row.paymentLabel === 'Paid in full') return 'Paid in full'
  if (row.paymentLabel === 'Refunded') return 'Refunded in full'
  if (row.paymentLabel === 'Partially refunded') return `${formatMoney(row.paid)} retained`
  return `${formatMoney(row.paid)} paid`
}
