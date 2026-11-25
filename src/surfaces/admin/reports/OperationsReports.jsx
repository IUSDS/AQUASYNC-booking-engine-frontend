import { Link } from 'react-router-dom'
import * as api from '../../../api/reports'
import { ALLOCATIONS, DATE_ON, SOURCES } from '../../../domain/reports'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { BarList, SegmentedBar } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { Field, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { $, cancelledText, count, csv$, dateTimeOf, field, fileName, listOf, localDay, localWhen, num, pct, rangeText, statusWord, zoneNote } from './format'
import { Pager, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { pagingOf, reportQuery } from './views'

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
 * Who made a booking, from a booking-details row.
 *
 * @param {any} b
 * @param {{ id: string, name: string }[]} staff
 */
function sellerText(b, staff) {
  const kind = field(b.seller ?? {}, ['kind']) ?? b.seller_kind ?? null
  const user = field(b.seller ?? {}, ['user', 'user_id']) ?? b.seller_user_id ?? b.created_by ?? null
  if (kind === 'online') return 'Booked online'
  if (kind === 'staff' || (!kind && user)) return `Booked by ${staff.find((u) => u.id === user)?.name ?? user ?? 'staff'}`
  if (kind === 'unattributed') return 'No staff member recorded'
  return ''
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
  const rows = listOf(data, ['bookings', 'rows', 'items'])
  const s = data.summary ?? {}
  const cur = data.currency
  const total = (/** @type {any} */ b) => field(b, ['total_cents', 'booking_total_cents']) ?? 0
  const tax = (/** @type {any} */ b) => field(b, ['tax_cents', 'total_tax_cents']) ?? 0
  const refunds = (/** @type {any} */ b) => -Math.abs(Number(field(b, ['refunds_cents', 'refund_cents', 'refunded_cents']) ?? 0))
  const payments = (/** @type {any} */ b) => field(b, ['payments_cents', 'payment_cents', 'gross_payment_cents']) ?? 0
  const fees = (/** @type {any} */ b) => -Math.abs(Number(field(b, ['processing_fees_cents', 'fees_cents']) ?? 0))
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
        String(b.created_at_local ?? b.created_at ?? '').slice(0, 16).replace('T', ' '),
        field(b, ['party_size', 'pax_count']) ?? '',
        b.status ?? '',
        b.source ?? '',
        sellerText(b, state.staff),
        csv$(field(b, ['subtotal_cents'])),
        csv$(tax(b)),
        csv$(total(b)),
        csv$(b.deposit_due_cents),
        csv$(payments(b)),
        csv$(refunds(b)),
        csv$(b.paid_cents),
        csv$(fees(b)),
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
          { label: 'Guests', value: num(s.pax_count), hint: `On ${count(s.booking_count, 'booking')}` },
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
                  {$(-Math.abs(Number(s.processing_fees_cents ?? 0)), cur, true)}
                </Td>
                <Td align="right" className="font-semibold tabular-nums">
                  {$(s.outstanding_cents, cur, true)}
                </Td>
              </tr>
              {rows.map((b) => [
                <tr key={b.booking_id ?? b.reference}>
                  <Td>
                    <Link to={`/bookings/${encodeURIComponent(b.reference)}`} className="font-medium whitespace-nowrap text-accent hover:underline">
                      {b.reference}
                    </Link>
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
                    {localDay(b.created_at_local, b.created_at, tz)}
                    <CellSub>{SOURCES[/** @type {keyof typeof SOURCES} */ (b.source)] ?? (b.source ? statusWord(b.source) : 'Source not recorded')}</CellSub>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {num(field(b, ['party_size', 'pax_count']))}
                  </Td>
                  <Td>
                    {badge(b.status)}
                    <CellSub>{sellerText(b, state.staff)}</CellSub>
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(total(b), b.currency ?? cur, true)}
                    <CellSub>
                      {$(field(b, ['subtotal_cents']), b.currency ?? cur, true)} + {$(tax(b), b.currency ?? cur, true)} tax
                    </CellSub>
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(b.deposit_due_cents, b.currency ?? cur, true)}
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(b.paid_cents, b.currency ?? cur, true)}
                    <CellSub>
                      {$(payments(b), b.currency ?? cur, true)} in · {$(refunds(b), b.currency ?? cur, true)} back
                    </CellSub>
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(fees(b), b.currency ?? cur, true)}
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    <span className="font-semibold">{$(b.outstanding_cents, b.currency ?? cur, true)}</span>
                    <CellSub>{statusWord(b.payment_state)}</CellSub>
                  </Td>
                </tr>,
                ...(withPayments
                  ? [
                      <tr key={`${b.booking_id ?? b.reference}-ledger`}>
                        <Td />
                        <Td colSpan={9} className="pt-0 text-[13px] text-ink-soft">
                          <Ledger booking={b} tz={tz} currency={b.currency ?? cur} />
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
          Subtotal + tax = total. Paid is payments less refunds, from the ledger; outstanding is what a live booking still owes (a cancelled one owes nothing). Trip times are on the boat’s clock. Processing fees and refunds are negative. The export has every row, not just this page.
        </p>
      </Section>
    </>
  )
}

/** A booking's payments and refunds, one line each. @param {{ booking: any, tz: string, currency: string | null }} props */
function Ledger({ booking, tz, currency }) {
  const pays = listOf(booking, ['payments'])
  const backs = listOf(booking, ['refunds'])
  if (!pays.length && !backs.length) return <p className="text-muted">No payment or refund recorded.</p>
  return (
    <ul className="grid gap-1">
      {pays.map((p, i) => (
        <li key={field(p, ['payment_id', 'id']) ?? `p${i}`}>
          Payment · {dateTimeOf(field(p, ['received_at', 'at', 'created_at']), tz)} · {statusWord(p.method ?? 'payment')} · <span className="tabular-nums">{$(p.amount_cents, currency, true)}</span>
          {p.reference ? <span className="text-muted"> · {p.reference}</span> : null}
        </li>
      ))}
      {backs.map((r, i) => (
        <li key={field(r, ['refund_id', 'id']) ?? `r${i}`}>
          Refund · {dateTimeOf(field(r, ['refunded_at', 'at', 'created_at']), tz)} · <span className="tabular-nums">{$(-Math.abs(Number(r.amount_cents ?? 0)), currency, true)}</span>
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
  const allocation = params.get('alloc') === 'full' ? 'full' : 'split'
  const status = params.get('astatus') ?? ''
  const member = params.get('crew') ?? ''
  const query = {
    ...reportQuery('crew', filters, today),
    report_on: filters.basis === 'departure' ? 'availability' : 'created',
    allocation,
    ...(status ? { assignment_status: status } : {}),
    ...(member ? { crew_member_id: member } : {}),
  }
  const report = useReport(api.crew, query)
  usePrimaryReport('crew', query)
  const controls = (
    <div className="mb-5 flex flex-wrap gap-4">
      <Field label="Share each booking’s money" className="min-w-[210px] flex-1">
        <Select value={allocation} onChange={(e) => update({ alloc: e.target.value === 'full' ? 'full' : '' })}>
          {Object.entries(ALLOCATIONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Assignments" className="min-w-[190px] flex-1">
        <Select value={status} onChange={(e) => update({ astatus: e.target.value })}>
          <option value="">Crew on the trip</option>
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

/** @param {{ data: any, query: Record<string, unknown>, controls: import('react').ReactNode, reset: () => void }} props */
function Crew({ data, query, controls, reset }) {
  const exporter = useExport()
  const rows = listOf(data, ['crew', 'crew_members', 'rows'])
  const s = data.summary ?? {}
  const cur = data.currency
  const full = data.allocation === 'full' || query.allocation === 'full'
  const nameOf = (/** @type {any} */ c) => field(c, ['crew_member', 'crew_member_name', 'name']) ?? 'A crew member'
  const figures = (/** @type {any} */ c) => [
    field(c, ['availabilities', 'availability_count', 'departures']),
    field(c, ['bookings', 'booking_count']),
    field(c, ['pax_count', 'guests']),
  ]
  const money = (/** @type {any} */ c) => [field(c, ['subtotal_cents']), field(c, ['tax_cents', 'total_tax_cents']), field(c, ['total_cents', 'booking_total_cents'])]
  const after = (/** @type {any} */ c) => [field(c, ['revenue_collected_cents', 'total_paid_cents', 'paid_cents']), field(c, ['net_revenue_cents', 'net_cents'])]
  const head = ['Crew member', 'Item', 'Departures', 'Bookings', 'Pax', 'Subtotal', 'Tax', 'Total', '% of total', 'Revenue collected', 'Net revenue']
  const line = (/** @type {any} */ c, /** @type {string} */ who, /** @type {string} */ item) => [who, item, ...figures(c).map((x) => x ?? 0), ...money(c).map(csv$), field(c, ['percent_of_total']) ?? '', ...after(c).map(csv$)]
  const exportIt = () =>
    exporter(api.crew, query, fileName(`crew-${full ? 'full' : 'split'}`, data.from, data.to), () => [
      head,
      ['Totals', '', ...line(s, '', '').slice(2)],
      ...rows.flatMap((c) => [line(c, nameOf(c), 'All items'), ...listOf(c, ['items']).map((i) => line(i, nameOf(c), i.item ?? ''))]),
    ])
  usePrimaryExport(exportIt)
  const cells = (/** @type {any} */ c, /** @type {boolean} */ strong) => {
    const cls = strong ? 'font-semibold tabular-nums' : 'tabular-nums'
    return (
      <>
        {figures(c).map((v, i) => (
          <Td key={`n${i}`} align="right" className={cls}>
            {num(v)}
          </Td>
        ))}
        {money(c).map((v, i) => (
          <Td key={`m${i}`} align="right" className={`whitespace-nowrap ${cls}`}>
            {$(v, cur, true)}
          </Td>
        ))}
        <Td align="right" className={cls}>
          {pct(field(c, ['percent_of_total']))}
        </Td>
        {after(c).map((v, i) => (
          <Td key={`a${i}`} align="right" className={`whitespace-nowrap ${cls}`}>
            {$(v, cur, true)}
          </Td>
        ))}
      </>
    )
  }
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by {onWords(data.report_on)}
        {zoneNote(data)} · <strong className="font-semibold">{count(field(s, ['crew_members']) ?? rows.length, 'crew member')}</strong> · {full ? 'each credited in full' : 'money split between the crew'}
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Booking total', value: $(field(s, ['total_cents', 'booking_total_cents']), cur), hint: `Each booking counted once · ${count(field(s, ['bookings', 'booking_count']), 'booking')}` },
          { label: 'Revenue collected', value: $(field(s, ['revenue_collected_cents', 'total_paid_cents']), cur), hint: `Net ${$(field(s, ['net_revenue_cents']), cur)} after fees` },
          { label: 'Crew members', value: num(field(s, ['crew_members']) ?? rows.length), hint: `On ${count(field(s, ['availabilities', 'availability_count']), 'departure')}` },
          { label: 'Guests', value: num(field(s, ['pax_count'])), hint: 'Counted once per booking' },
        ]}
      />
      <Section title="Crew" sub="Each crew member, the trips they crewed and those bookings’ money — departures, bookings and guests count for everyone aboard" onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] pt-[22px] pb-2 max-[600px]:px-4">
          {controls}
          <BarList
            label="Booking total by crew member"
            valueHead={full ? 'Booking total (in full)' : 'Share of booking total'}
            empty="Nobody crewed a booking in these dates."
            rows={rows.slice(0, 10).map((c, i) => ({ key: field(c, ['crew_member_id', 'id']) ?? `c${i}`, text: nameOf(c), label: nameOf(c), sub: `${count(field(c, ['bookings', 'booking_count']), 'booking')} · ${pct(field(c, ['percent_of_total']))} of the total`, value: Math.max(0, Number(field(c, ['total_cents']) ?? 0)), display: $(field(c, ['total_cents']), cur) }))}
          />
        </div>
        {rows.length > 0 && (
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
              {rows.map((c, n) => [
                <tr key={field(c, ['crew_member_id', 'id']) ?? n}>
                  <Td className="font-medium">{nameOf(c)}</Td>
                  <Td className="text-muted">{count(listOf(c, ['items']).length, 'item')}</Td>
                  {cells(c, false)}
                </tr>,
                ...listOf(c, ['items']).map((i, j) => (
                  <tr key={`${field(c, ['crew_member_id', 'id']) ?? n}-${i.offering_id ?? j}`}>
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
          {full
            ? 'In full: each crew member is credited with all of a booking’s money, so the rows add up to more than the totals — the totals count each booking once.'
            : 'Split: a booking’s money is shared between its crew in exact cents, so the rows add up to the totals and the percentages to 100.'}{' '}
          Departures, bookings and guests count for every crew member aboard, so they don’t add up across rows. Cancelled bookings are left out.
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
 * @param {{ data: any, query: Record<string, unknown>, paging: import('./views').Paging, controls: import('react').ReactNode, update: (patch: Record<string, string>) => void, reset: () => void }} props
 */
function Resources({ data, query, paging, controls, update, reset }) {
  const state = useWorkspace()
  const exporter = useExport()
  const tz = data.timezone ?? state.workspace.timezone
  const usage = listOf(data, ['usage', 'rows'])
  const resources = listOf(data, ['resources'])
  const s = data.summary ?? {}
  const cur = data.currency
  const units = (/** @type {any} */ u, /** @type {string[]} */ names) => Number(field(u, names) ?? 0)
  const over = (/** @type {any} */ u) => {
    const v = field(u, ['overbooked_units', 'overbooked'])
    return typeof v === 'boolean' ? (v ? 1 : 0) : Number(v ?? 0)
  }
  const head = ['Departure (local)', 'Yacht', 'Tour', 'Resource', 'Needed', 'Extras', 'Used', 'In use', 'Available', 'Overbooked', 'Bookings', 'Subtotal', 'Tax', 'Total', 'Paid']
  const exportIt = () =>
    exporter(api.resourceUsage, query, fileName('resource-usage', data.from, data.to), () => [
      head,
      ...usage.map((u) => [
        String(u.starts_at_local ?? u.starts_at ?? '').slice(0, 16).replace('T', ' '),
        u.yacht ?? '',
        u.tour_type ?? '',
        u.resource ?? '',
        units(u, ['required_units']),
        units(u, ['extras_units']),
        units(u, ['used_units']),
        units(u, ['in_use_units', 'in_use']),
        units(u, ['available_units', 'available']),
        over(u),
        listOf(u, ['bookings']).map((b) => b.reference ?? b.booking_id).join(' '),
        csv$(u.subtotal_cents),
        csv$(u.tax_cents),
        csv$(u.total_cents),
        csv$(field(u, ['total_paid_cents', 'paid_cents'])),
      ]),
    ])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by trip date{zoneNote(data)} · <strong className="font-semibold">{count(field(s, ['usage_rows']) ?? usage.length, 'departure row')}</strong> · holds not counted
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Units used', value: num(field(s, ['used_units'])), hint: `Across ${count(field(s, ['departures']), 'departure')}` },
          { label: 'Resources used', value: `${num(field(s, ['resources_used']))} of ${num(field(s, ['resources']) ?? resources.length)}`, hint: 'Each listed below with its busiest moment' },
          { label: 'Overbooked', value: num(field(s, ['overbooked_rows']) ?? usage.filter((u) => over(u) > 0).length), hint: 'Departures wanting more than is on hand' },
          { label: 'Bookings using them', value: $(field(s, ['total_cents']), cur), hint: `${count(field(s, ['bookings']), 'booking')} · each counted once` },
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
                  <Th align="right">Owned</Th>
                  <Th align="right">Departures</Th>
                  <Th align="right">Units used</Th>
                  <Th align="right">Most in use at once</Th>
                  <Th align="right">Overbooked</Th>
                </tr>
              </thead>
              <tbody>
                {resources.map((x, i) => (
                  <tr key={field(x, ['resource_id', 'id']) ?? i}>
                    <Td>
                      <span className="font-medium">{field(x, ['resource', 'name']) ?? 'A resource'}</span>
                      <CellSub>{statusWord(x.kind ?? 'resource')}</CellSub>
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(field(x, ['quantity_owned', 'quantity']))}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(field(x, ['departures', 'departure_count']))}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(field(x, ['used_units']))}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {num(field(x, ['peak_in_use_units', 'peak_used_units', 'peak_units']))}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {Number(field(x, ['overbooked_departures']) ?? 0) > 0 ? <StatusBadge status={`${num(field(x, ['overbooked_departures']))} overbooked`} /> : <span className="text-muted">None</span>}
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
                {usage.map((u, i) => {
                  const inUse = units(u, ['in_use_units', 'in_use'])
                  const left = units(u, ['available_units', 'available'])
                  const usable = field(u, ['usable_units', 'quantity_owned'])
                  return (
                    <tr key={`${field(u, ['availability_id', 'departure_id']) ?? i}-${field(u, ['resource_id']) ?? i}`}>
                      <Td className="min-w-[180px]">
                        {localWhen(u.starts_at_local, u.starts_at, tz)}
                        <CellSub>
                          {u.yacht} · {u.tour_type}
                        </CellSub>
                      </Td>
                      <Td>{u.resource}</Td>
                      <Td align="right" className="tabular-nums">
                        {num(units(u, ['required_units']))}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {num(units(u, ['extras_units']))}
                      </Td>
                      <Td align="right" className="font-semibold tabular-nums">
                        {num(units(u, ['used_units']))}
                      </Td>
                      <Td className="min-w-[180px]">
                        {usable ? (
                          <SegmentedBar
                            label={`${u.resource} in use`}
                            parts={[
                              { key: 'use', label: 'In use', value: Math.min(inUse, Number(usable)), display: num(inUse), color: over(u) ? SERIES.orange : SERIES.blue },
                              { key: 'left', label: 'Left', value: left, display: num(left), color: SERIES.muted },
                            ]}
                          />
                        ) : (
                          <span className="tabular-nums">
                            {num(inUse)} · {num(left)} left
                          </span>
                        )}
                        {over(u) > 0 && (
                          <p className="mt-1.5 text-xs font-medium text-status-critical-fg">
                            {num(over(u))} more than {usable ? `the ${num(usable)} on hand` : 'on hand'}
                          </p>
                        )}
                      </Td>
                      <Td className="text-[13px]">
                        {listOf(u, ['bookings']).map((b, j) => (
                          <span key={b.booking_id ?? j} className="mr-2 inline-block whitespace-nowrap">
                            <Link to={`/bookings/${encodeURIComponent(b.reference ?? b.booking_id)}`} className="font-medium text-accent hover:underline">
                              {b.reference ?? b.booking_id}
                            </Link>
                            {b.units !== undefined ? <span className="text-muted"> ×{b.units}</span> : null}
                          </span>
                        ))}
                      </Td>
                      <Td align="right" className="whitespace-nowrap tabular-nums">
                        {$(u.total_cents, u.currency ?? cur, true)}
                      </Td>
                      <Td align="right" className="whitespace-nowrap tabular-nums">
                        {$(field(u, ['total_paid_cents', 'paid_cents']), u.currency ?? cur, true)}
                      </Td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          ) : (
            <p className="px-[25px] py-10 text-center text-[13px] text-muted">No departure in these dates uses a resource.</p>
          )}
          <Pager label="Resource usage" pagination={data.pagination} shown={usage.length} paging={paging} onChange={update} />
          <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
            Needed counts once per departure; extras count per booking. In use is what every departure overlapping this one holds, turnaround included; holds that aren’t bookings yet aren’t counted, so the room left can be less than shown. A booking using two resources appears under both, so the money on these rows doesn’t add across resources — the tile counts each booking once.
          </p>
        </Section>
      </div>
    </>
  )
}
