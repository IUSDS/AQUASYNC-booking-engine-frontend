import * as api from '../../../api/reports'
import { DATE_ON, SOURCES } from '../../../domain/reports'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { BarList, SegmentedBar } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { Field, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { $, cancelledText, count, csv$, dateTimeOf, fileName, localDay, localWhen, num, rangeText, statusWord, zoneNote } from './format'
import { Pager, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { pagingOf, reportQuery } from './views'
import { BookingLink } from '../../../components/BookingLink'

/**
 * Operations' rebuilt reports: booking details (`GET /booking-details`),
 * crew (`GET /crew`) and resource usage (`GET /resource-usage`).
 *
 * @typedef {import('./PerformanceTab').TabProps & { pills: import('react').ReactNode }} Props
 */

/** "Booking date" or "trip date" — what the window is read on. @param {string | undefined} on */
const onWords = (on) => (on === 'availability' ? DATE_ON.availability : DATE_ON.created).toLowerCase()

/** The booking statuses' words in the console's own badge. @param {string} s */
const badge = (s) => <StatusBadge status={statusWord(s)} />

/**
 * Who made a booking, from a booking-details row. The service keeps only the
 * id it was made under, so staff are named from the console's own list.
 *
 * @param {any} b
 * @param {{ id: string, name: string }[]} staff
 */
function sellerText(b, staff) {
  if (b.kind === 'online') return 'Booked online'
  if (b.kind === 'staff') return `Booked by ${staff.find((u) => u.id === b.user_id)?.name ?? b.user_id}`
  return 'No staff member recorded'
}

/* ---------------------------------------------------------------------------
   Booking details
--------------------------------------------------------------------------- */

/** @param {Props} props */
export function BookingDetailsView({ filters, today, reset, update, params, pills }) {
  const paging = pagingOf(params)
  const withPayments = params.get('payments') === '1'
  const base = { ...reportQuery('booking-details', filters, today), report_on: filters.basis === 'departure' ? 'availability' : 'created', ...(withPayments ? { include_payments: true } : {}) }
  const report = useReport(api.bookingDetails, { ...base, ...paging.query })
  usePrimaryReport('booking-details', base)
  return (
    <>
      {pills}
      <ReportState report={report} label="Booking details">
        {(data) => <BookingDetails data={data} query={base} paging={paging} withPayments={withPayments} update={update} reset={reset} />}
      </ReportState>
    </>
  )
}

/**
 * @param {{ data: any, query: Record<string, unknown>, paging: import('./views').Paging, withPayments: boolean, update: (patch: Record<string, string>) => void, reset: () => void }} props
 */
function BookingDetails({ data, query, paging, withPayments, update, reset }) {
  const state = useWorkspace()
  const exporter = useExport()
  const tz = data.timezone ?? state.workspace.timezone
  const rows = /** @type {any[]} */ (data.bookings ?? [])
  const s = data.summary ?? {}
  const cur = data.currency
  // This report sends refunds as a positive amount; here, as everywhere, money going back is negative.
  const refunds = (/** @type {any} */ b) => -(b.refunds_cents ?? 0)
  const head = ['Booking', 'Customer', 'Email', 'Phone', 'Yacht', 'Tour', 'Trip (local)', 'Booked (local)', 'Guests', 'Status', 'Source', 'Sold by', 'Subtotal', 'Tax', 'Total', 'Deposit', 'Payments', 'Refunds', 'Paid', 'Fees', 'Outstanding', 'Payment']
  const exportIt = () =>
    exporter(api.bookingDetails, query, fileName('booking-details', data.from, data.to), () => [
      head,
      ...rows.map((b) => [
        b.reference,
        b.customer_name ?? '',
        b.customer_email ?? '',
        b.customer_phone ?? '',
        b.yacht ?? '',
        b.tour_type ?? '',
        String(b.starts_at_local ?? b.starts_at ?? '').slice(0, 16).replace('T', ' '),
        String(b.booked_at_local ?? b.booked_at ?? '').slice(0, 16).replace('T', ' '),
        b.party_size ?? '',
        b.status ?? '',
        b.source ?? '',
        sellerText(b, state.staff),
        csv$(b.subtotal_cents),
        csv$(b.tax_cents),
        csv$(b.total_cents),
        csv$(b.deposit_due_cents),
        csv$(b.payments_cents),
        csv$(refunds(b)),
        csv$(b.paid_cents),
        csv$(b.processing_fees_cents),
        csv$(b.outstanding_cents),
        b.payment_state ?? '',
      ]),
    ])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by {onWords(data.report_on)}
        {zoneNote(data)} · <strong className="font-semibold">{count(s.booking_count ?? data.pagination?.total ?? rows.length, 'booking')}</strong> · {cancelledText(data, 'every status')}
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Booking total', value: $(s.total_cents, cur), hint: `${$(s.subtotal_cents, cur)} + ${$(s.tax_cents, cur)} tax · ${count(s.booking_count, 'booking')}` },
          { label: 'Paid', value: $(s.paid_cents, cur), hint: 'Payments less refunds, from the ledger' },
          { label: 'Outstanding', value: $(s.outstanding_cents, cur), hint: `${$(s.deposit_due_cents, cur)} of deposits asked for` },
          { label: 'Guests', value: num(s.pax_count), hint: s.cancelled_count ? `${num(s.cancelled_count)} cancelled left out` : `On ${count(s.booking_count, 'booking')}` },
        ]}
      />
      <Section title="Booking details" sub="One row per booking: who booked, what and when, the price, what the ledger shows paid and what is left" onExport={exportIt} bodyClassName="p-0">
        <div className="flex flex-wrap items-center gap-4 px-[25px] py-[18px] max-[600px]:px-4">
          <label className="flex items-center gap-2 text-[13px] text-ink-soft">
            {/* Ticks at once; the URL, which the router updates in a transition, follows. */}
            <input key={String(withPayments)} type="checkbox" className="size-4 accent-accent" defaultChecked={withPayments} onChange={(e) => update({ payments: e.target.checked ? '1' : '' })} />
            Show each payment and refund
          </label>
        </div>
        {rows.length ? (
          <Table label="Booking details">
            <thead>
              <tr>
                <Th>Booking</Th>
                <Th>Trip</Th>
                <Th>Booked</Th>
                <Th align="right">Guests</Th>
                <Th>Status</Th>
                <Th align="right">Total</Th>
                <Th align="right">Deposit</Th>
                <Th align="right">Paid</Th>
                <Th align="right">Fees</Th>
                <Th align="right">Outstanding</Th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[#f4f7fc]">
                <Td colSpan={3} className="font-semibold">
                  Totals · {count(s.booking_count, 'booking')}
                </Td>
                <Td align="right" className="font-semibold tabular-nums">
                  {num(s.pax_count)}
                </Td>
                <Td />
                <Td align="right" className="font-semibold tabular-nums">
                  {$(s.total_cents, cur, true)}
                </Td>
                <Td align="right" className="font-semibold tabular-nums">
                  {$(s.deposit_due_cents, cur, true)}
                </Td>
                <Td align="right" className="font-semibold tabular-nums">
                  {$(s.paid_cents, cur, true)}
                </Td>
                <Td align="right" className="font-semibold tabular-nums">
                  {$(s.processing_fees_cents, cur, true)}
                </Td>
                <Td align="right" className="font-semibold tabular-nums">
                  {$(s.outstanding_cents, cur, true)}
                </Td>
              </tr>
              {rows.map((b) => [
                <tr key={b.booking_id ?? b.reference}>
                  <Td>
                    <BookingLink bookingId={b.reference} className="font-medium whitespace-nowrap text-accent hover:underline">
                      {b.reference}
                    </BookingLink>
                    <CellSub>{b.customer_name ?? 'No name'}</CellSub>
                    <CellSub>{[b.customer_email, b.customer_phone].filter(Boolean).join(' · ') || 'No contact details'}</CellSub>
                  </Td>
                  <Td className="min-w-[190px]">
                    {localWhen(b.starts_at_local, b.starts_at, tz)}
                    <CellSub>
                      {b.yacht} · {b.tour_type}
                    </CellSub>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {localDay(b.booked_at_local, b.booked_at, tz)}
                    <CellSub>{SOURCES[/** @type {keyof typeof SOURCES} */ (b.source)] ?? (b.source ? statusWord(b.source) : 'Source not recorded')}</CellSub>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {num(b.party_size)}
                  </Td>
                  <Td>
                    {badge(b.status)}
                    <CellSub>{sellerText(b, state.staff)}</CellSub>
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(b.total_cents, cur, true)}
                    <CellSub>
                      {$(b.subtotal_cents, cur, true)} + {$(b.tax_cents, cur, true)} tax
                    </CellSub>
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(b.deposit_due_cents, cur, true)}
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(b.paid_cents, cur, true)}
                    <CellSub>
                      {$(b.payments_cents, cur, true)} in · {$(refunds(b), cur, true)} back
                    </CellSub>
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(b.processing_fees_cents, cur, true)}
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    <span className="font-semibold">{$(b.outstanding_cents, cur, true)}</span>
                    <CellSub>{statusWord(b.payment_state)}</CellSub>
                  </Td>
                </tr>,
                ...(withPayments
                  ? [
                      <tr key={`${b.booking_id ?? b.reference}-ledger`}>
                        <Td />
                        <Td colSpan={9} className="pt-0 text-[13px] text-ink-soft">
                          <Ledger booking={b} tz={tz} currency={cur} />
                        </Td>
                      </tr>,
                    ]
                  : []),
              ])}
            </tbody>
          </Table>
        ) : (
          <p className="px-[25px] py-10 text-center text-[13px] text-muted">No bookings in these dates.</p>
        )}
        <Pager label="Booking details" pagination={data.pagination} shown={rows.length} paging={paging} onChange={update} />
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          Subtotal + tax = total. Paid is payments less refunds, from the ledger; outstanding is what a live booking still owes (a cancelled one owes nothing). The totals leave cancelled bookings out of the booked money, not out of what was paid. Trip times are on the boat’s clock. Processing fees and refunds are negative. The export has every row, not just this page.
        </p>
      </Section>
    </>
  )
}

/** A booking's payments and refunds, one line each. @param {{ booking: any, tz: string, currency: string | null }} props */
function Ledger({ booking, tz, currency }) {
  const pays = /** @type {any[]} */ (booking.payments ?? [])
  const backs = /** @type {any[]} */ (booking.refunds ?? [])
  if (!pays.length && !backs.length) return <p className="text-muted">No payment or refund recorded.</p>
  return (
    <ul className="grid gap-1">
      {pays.map((p) => (
        <li key={p.id}>
          Payment · {dateTimeOf(p.at, tz)} · {statusWord(p.method ?? 'payment')} · <span className="tabular-nums">{$(p.amount_cents, currency, true)}</span>
          {p.reference ? <span className="text-muted"> · {p.reference}</span> : null}
        </li>
      ))}
      {backs.map((r) => (
        <li key={r.id}>
          Refund · {dateTimeOf(r.at, tz)} · <span className="tabular-nums">{$(-(r.amount_cents ?? 0), currency, true)}</span>
          {r.reference ? <span className="text-muted"> · {r.reference}</span> : null}
        </li>
      ))}
    </ul>
  )
}

/* ---------------------------------------------------------------------------
   Crew
--------------------------------------------------------------------------- */

const ASSIGNMENT_WORDS = { proposed: 'Proposed', offered: 'Offered', accepted: 'Accepted', completed: 'Completed', declined: 'Declined', released: 'Released' }

/** @param {Props} props */
export function CrewView({ filters, today, reset, update, params, pills }) {
  const state = useWorkspace()
  const status = params.get('astatus') ?? ''
  const member = params.get('crew') ?? ''
  const query = {
    ...reportQuery('crew', filters, today),
    report_on: filters.basis === 'departure' ? 'availability' : 'created',
    ...(status ? { assignment_status: status } : {}),
    ...(member ? { crew_member_id: member } : {}),
  }
  const report = useReport(api.crew, query)
  usePrimaryReport('crew', query)
  const controls = (
    <div className="mb-5 flex flex-wrap gap-4">
      <Field label="Assignments" className="min-w-[190px] flex-1">
        <Select value={status} onChange={(e) => update({ astatus: e.target.value })}>
          <option value="">Accepted or completed</option>
          {Object.entries(ASSIGNMENT_WORDS).map(([k, v]) => (
            <option key={k} value={k}>
              Only {v.toLowerCase()}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Crew member" className="min-w-[190px] flex-1">
        <Select value={member} onChange={(e) => update({ crew: e.target.value })}>
          <option value="">Everyone</option>
          {state.crew.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  )
  return (
    <>
      {pills}
      <ReportState report={report} label="Crew">
        {(data) => <Crew data={data} query={query} controls={controls} reset={reset} />}
      </ReportState>
    </>
  )
}

const CREW_FIGURES = /** @type {const} */ (['availabilities', 'bookings', 'pax_count', 'subtotal_cents', 'tax_cents', 'total_cents'])

/**
 * The report's rows — one per crew member per item — gathered by person, each
 * with their own totals. A booking is for one item, so a person's rows never
 * count the same booking twice.
 *
 * @param {any[]} rows
 */
function byPerson(rows) {
  /** @type {Map<string, any[]>} */
  const people = new Map()
  for (const r of rows) people.set(r.crew_member_id, [...(people.get(r.crew_member_id) ?? []), r])
  return [...people.values()].map((items) => ({
    id: items[0].crew_member_id,
    name: items[0].crew_member ?? 'A crew member',
    items,
    .../** @type {Record<typeof CREW_FIGURES[number], number>} */ (Object.fromEntries(CREW_FIGURES.map((k) => [k, items.reduce((n, i) => n + (i[k] ?? 0), 0)]))),
  }))
}

/** @param {{ data: any, query: Record<string, unknown>, controls: import('react').ReactNode, reset: () => void }} props */
function Crew({ data, query, controls, reset }) {
  const exporter = useExport()
  const people = byPerson(data.crew ?? [])
  const ranked = [...people].sort((a, b) => b.total_cents - a.total_cents).slice(0, 10)
  const s = data.summary ?? {}
  const cur = data.currency
  const head = ['Crew member', 'Item', 'Departures', 'Bookings', 'Pax', 'Subtotal', 'Tax', 'Total']
  const line = (/** @type {any} */ c) => CREW_FIGURES.map((k) => (k.endsWith('_cents') ? csv$(c[k]) : (c[k] ?? 0)))
  const exportIt = () => exporter(api.crew, query, fileName('crew', data.from, data.to), () => [head, ['Totals', '', ...line(s)], ...people.flatMap((c) => c.items.map((i) => [c.name, i.item ?? '', ...line(i)]))])
  usePrimaryExport(exportIt)
  const cells = (/** @type {any} */ c, /** @type {boolean} */ strong) =>
    CREW_FIGURES.map((k) => (
      <Td key={k} align="right" className={`whitespace-nowrap tabular-nums ${strong ? 'font-semibold' : ''}`}>
        {k.endsWith('_cents') ? $(c[k], cur, true) : num(c[k])}
      </Td>
    ))
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by {onWords(data.report_on)}
        {zoneNote(data)} · <strong className="font-semibold">{count(s.crew_members, 'crew member')}</strong> · {cancelledText(data, 'cancelled left out')}
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Booking total', value: $(s.total_cents, cur), hint: `${$(s.subtotal_cents, cur)} + ${$(s.tax_cents, cur)} tax · each booking counted once` },
          { label: 'Bookings crewed', value: num(s.bookings), hint: `On ${count(s.availabilities, 'departure')}` },
          { label: 'Crew members', value: num(s.crew_members), hint: 'Who worked them' },
          { label: 'Guests', value: num(s.pax_count), hint: 'Counted once per booking' },
        ]}
      />
      <Section title="Crew" sub="Each crew member, the trips they crewed and what those bookings came to" onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] pt-[22px] pb-2 max-[600px]:px-4">
          {controls}
          <BarList
            label="Booking total by crew member"
            valueHead="Booking total"
            empty="Nobody crewed a booking in these dates."
            rows={ranked.map((c) => ({ key: c.id, text: c.name, label: c.name, sub: `${count(c.bookings, 'booking')} · ${count(c.availabilities, 'departure')}`, value: Math.max(0, c.total_cents), display: $(c.total_cents, cur) }))}
          />
        </div>
        {people.length > 0 && (
          <Table label="Crew">
            <thead>
              <tr>
                {head.map((h, i) => (
                  <Th key={h} align={i > 1 ? 'right' : 'left'}>
                    {h}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[#f4f7fc]">
                <Td className="font-semibold">Totals</Td>
                <Td className="text-muted">Each booking once</Td>
                {cells(s, true)}
              </tr>
              {people.map((c) => [
                <tr key={c.id}>
                  <Td className="font-medium">{c.name}</Td>
                  <Td className="text-muted">{count(c.items.length, 'item')}</Td>
                  {cells(c, false)}
                </tr>,
                ...c.items.map((i) => (
                  <tr key={`${c.id}-${i.offering_id}`}>
                    <Td />
                    <Td className="min-w-[200px] text-ink-soft">{i.item ?? 'An item'}</Td>
                    {cells(i, false)}
                  </tr>
                )),
              ])}
            </tbody>
          </Table>
        )}
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          A crew member’s row has the whole of every booking they worked. Where two people crewed the same booking it’s in both rows, so the rows can add up to more than the totals, which count each booking once. This is what the trips were booked for, not what guests have paid or crew have earned.
        </p>
      </Section>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Resource usage
--------------------------------------------------------------------------- */

/** @param {Props} props */
export function ResourceView({ filters, today, reset, update, params, pills }) {
  const state = useWorkspace()
  const paging = pagingOf(params)
  const resource = params.get('resource') ?? ''
  const kind = params.get('rkind') ?? ''
  const base = { ...reportQuery('resource-usage', filters, today), ...(resource ? { resource_id: resource } : {}), ...(kind ? { kind } : {}) }
  const report = useReport(api.resourceUsage, { ...base, ...paging.query })
  usePrimaryReport('resource-usage', base)
  const resources = state.resources.filter((x) => x.status !== 'retired')
  const kinds = [...new Set(resources.map((x) => x.kind))]
  const controls = (
    <div className="mb-5 flex flex-wrap gap-4">
      <Field label="Resource" className="min-w-[200px] flex-1">
        <Select value={resource} onChange={(e) => update({ resource: e.target.value })}>
          <option value="">Every resource</option>
          {resources.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Kind" className="min-w-[170px] flex-1">
        <Select value={kind} onChange={(e) => update({ rkind: e.target.value })}>
          <option value="">Every kind</option>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {statusWord(k)}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  )
  return (
    <>
      {pills}
      <ReportState report={report} label="Resource usage">
        {(data) => <Resources data={data} query={base} paging={paging} controls={controls} update={update} reset={reset} />}
      </ReportState>
    </>
  )
}

/**
 * How many more of a resource its busiest departure wanted than there are.
 * The service counts overbooking on each departure, not on the resource, but
 * a resource is overbooked somewhere exactly when its peak is past its stock.
 *
 * @param {any} x
 */
const overAtPeak = (x) => Math.max(0, (x.peak_in_use_units ?? 0) - (x.quantity_owned ?? 0))

/**
 * @param {{ data: any, query: Record<string, unknown>, paging: import('./views').Paging, controls: import('react').ReactNode, update: (patch: Record<string, string>) => void, reset: () => void }} props
 */
function Resources({ data, query, paging, controls, update, reset }) {
  const state = useWorkspace()
  const exporter = useExport()
  const tz = data.timezone ?? state.workspace.timezone
  const usage = /** @type {any[]} */ (data.usage ?? [])
  const resources = /** @type {any[]} */ (data.resources ?? [])
  const s = data.summary ?? {}
  const cur = data.currency
  const head = ['Departure', 'Yacht', 'Tour', 'Resource', 'Needed', 'Extras', 'Used', 'In use', 'Available', 'Overbooked', 'Bookings', 'Subtotal', 'Tax', 'Total', 'Paid']
  const exportIt = () =>
    exporter(api.resourceUsage, query, fileName('resource-usage', data.from, data.to), () => [
      head,
      ...usage.map((u) => [
        dateTimeOf(u.starts_at, tz),
        u.yacht ?? '',
        u.tour_type ?? '',
        u.resource ?? '',
        u.mandatory_units,
        u.addon_units,
        u.used_units,
        u.in_use_units,
        u.available_units,
        u.overbooked_units,
        (u.bookings ?? []).map((/** @type {any} */ b) => b.reference).join(' '),
        csv$(u.subtotal_cents),
        csv$(u.tax_cents),
        csv$(u.amount_cents),
        csv$(u.total_paid_cents),
      ]),
    ])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by trip date{zoneNote(data)} · <strong className="font-semibold">{count(s.usage_rows, 'departure row')}</strong> · holds not counted
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Units used', value: num(s.used_units), hint: `Across ${count(s.departures, 'departure')}` },
          { label: 'Resources used', value: `${num(s.resources_used)} of ${num(s.resources)}`, hint: 'Each listed below with its busiest moment' },
          { label: 'Overbooked', value: num(resources.filter((x) => overAtPeak(x) > 0).length), hint: 'Resources a departure wants more of than there are' },
          { label: 'Bookings using them', value: $(s.amount_cents, cur), hint: `${count(s.bookings, 'booking')} · each counted once` },
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <Section title="Resources" sub="Every resource, how much of it these departures used, and its busiest moment" bodyClassName="p-0">
          <div className="px-[25px] pt-[22px] max-[600px]:px-4">{controls}</div>
          {resources.length ? (
            <Table label="Resources">
              <thead>
                <tr>
                  <Th>Resource</Th>
                  <Th align="right">On hand</Th>
                  <Th align="right">Departures</Th>
                  <Th align="right">Units used</Th>
                  <Th align="right">Most in use at once</Th>
                  <Th align="right">Left at its busiest</Th>
                </tr>
              </thead>
              <tbody>
                {resources.map((x) => (
                  <tr key={x.resource_id}>
                    <Td>
                      <span className="font-medium">{x.resource}</span>
                      <CellSub>{statusWord(x.kind ?? 'resource')}</CellSub>
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(x.quantity_owned)}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(x.departures_used)}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(x.used_units)}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(x.peak_in_use_units)}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {overAtPeak(x) > 0 ? <span className="font-medium text-status-critical-fg">{num(overAtPeak(x))} too few</span> : num(x.min_available_units)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="px-[25px] pb-8 text-[13px] text-muted max-[600px]:px-4">No resources match.</p>
          )}
        </Section>

        <Section title="By departure" sub="Each resource on each departure: what the trip needs, what its bookings’ extras take, and what that leaves" onExport={exportIt} bodyClassName="p-0">
          {usage.length ? (
            <Table label="Resource usage by departure">
              <thead>
                <tr>
                  <Th>Departure</Th>
                  <Th>Resource</Th>
                  <Th align="right">Needed</Th>
                  <Th align="right">Extras</Th>
                  <Th align="right">Used</Th>
                  <Th>In use · left</Th>
                  <Th>Bookings</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Paid</Th>
                </tr>
              </thead>
              <tbody>
                {usage.map((u) => (
                  <tr key={`${u.availability_id}-${u.resource_id}`}>
                    <Td className="min-w-[180px]">
                      {dateTimeOf(u.starts_at, tz)}
                      <CellSub>
                        {u.yacht} · {u.tour_type}
                      </CellSub>
                    </Td>
                    <Td>{u.resource}</Td>
                    <Td align="right" className="tabular-nums">
                      {num(u.mandatory_units)}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(u.addon_units)}
                    </Td>
                    <Td align="right" className="font-semibold tabular-nums">
                      {num(u.used_units)}
                    </Td>
                    <Td className="min-w-[180px]">
                      {u.quantity_owned ? (
                        <SegmentedBar
                          label={`${u.resource} in use`}
                          parts={[
                            { key: 'use', label: 'In use', value: Math.min(u.in_use_units, u.quantity_owned), display: num(u.in_use_units), color: u.overbooked_units ? SERIES.orange : SERIES.blue },
                            { key: 'left', label: 'Left', value: u.available_units, display: num(u.available_units), color: SERIES.muted },
                          ]}
                        />
                      ) : (
                        <span className="tabular-nums">
                          {num(u.in_use_units)} · {num(u.available_units)} left
                        </span>
                      )}
                      {u.overbooked_units > 0 && (
                        <p className="mt-1.5 text-xs font-medium text-status-critical-fg">
                          {num(u.overbooked_units)} more than the {num(u.quantity_owned)} on hand
                        </p>
                      )}
                    </Td>
                    <Td className="text-[13px]">
                      {(u.bookings ?? []).map((/** @type {any} */ b) => (
                        <span key={b.booking_id} className="mr-2 inline-block whitespace-nowrap">
                          <BookingLink bookingId={b.reference} className="font-medium text-accent hover:underline">
                            {b.reference}
                          </BookingLink>
                          {b.addon_units > 0 && <span className="text-muted"> +{num(b.addon_units)}</span>}
                        </span>
                      ))}
                    </Td>
                    <Td align="right" className="whitespace-nowrap tabular-nums">
                      {$(u.amount_cents, cur, true)}
                    </Td>
                    <Td align="right" className="whitespace-nowrap tabular-nums">
                      {$(u.total_paid_cents, cur, true)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="px-[25px] py-10 text-center text-[13px] text-muted">No departure in these dates uses a resource.</p>
          )}
          <Pager label="Resource usage" pagination={data.pagination} shown={usage.length} paging={paging} onChange={update} />
          <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
            Needed counts once per departure; extras count per booking, shown as +1 beside the booking that took them. In use is what every departure overlapping this one holds; holds that aren’t bookings yet aren’t counted, so the room left can be less than shown. A booking using two resources appears under both, so the money on these rows doesn’t add across resources — the tile counts each booking once.
          </p>
        </Section>
      </div>
    </>
  )
}
