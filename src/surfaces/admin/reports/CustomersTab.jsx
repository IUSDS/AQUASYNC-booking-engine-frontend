import { useState } from 'react'
import * as api from '../../../api/reports'
import { CLASSIFICATIONS, SOURCES, SOURCE_GROUPS } from '../../../domain/reports'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { BarList, ColumnChart, SegmentedBar } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { Button } from '../../../ui/Button'
import { Field, Input, Select } from '../../../ui/Field'
import { Notice } from '../../../ui/Notice'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { $, axis$, bucketShort, cancelledText, count, csv$, dateOf, fileName, num, pct, rangeText, statusWord, zoneNote } from './format'
import { Pager, Pills, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { VIEWS, pagingOf, reportQuery, viewOf } from './views'

/**
 * Customers & marketing (the booking service's "Customer & Marketing"
 * reports): contacts (`GET /contacts`), customer types
 * (`GET /customer-types`) and where bookings come from
 * (`GET /booking-sources`). Which one is open is `report` in the URL.
 *
 * @param {import('./PerformanceTab').TabProps} props
 */
export function CustomersTab(props) {
  const view = viewOf('customers', props.params.get('report'))
  const pills = (
    <div className="mb-5">
      <Pills label="Customer and marketing reports" items={VIEWS.customers} value={view.key} onChange={(k) => props.update({ report: k })} />
    </div>
  )
  if (view.key === 'customer-types') return <TypesView {...props} pills={pills} />
  if (view.key === 'booking-sources') return <SourcesView {...props} pills={pills} />
  return <ContactsView {...props} pills={pills} />
}

/** @typedef {import('./PerformanceTab').TabProps & { pills: import('react').ReactNode }} Props */

/* ---------------------------------------------------------------------------
   Contacts
--------------------------------------------------------------------------- */

const LANGUAGES = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', nl: 'Dutch' }

/** @param {string | null | undefined} code */
const languageName = (code) => (code ? (LANGUAGES[/** @type {keyof typeof LANGUAGES} */ (String(code).toLowerCase().slice(0, 2))] ?? String(code).toUpperCase()) : null)

/** @param {Props} props */
function ContactsView({ filters, today, reset, update, params, pills }) {
  const paging = pagingOf(params)
  const optin = params.get('optin') ?? ''
  const country = params.get('country') ?? ''
  const lang = params.get('lang') ?? ''
  const search = params.get('q') ?? ''
  const asked = reportQuery('contacts', filters, today)
  // With every date and no filter on bookings the list is every customer, booked or not; otherwise, who booked.
  const everyone = 'period' in asked && asked.period === 'all' && !filters.yacht && !filters.status.length && !filters.source && !filters.user
  const base = {
    ...asked,
    report_on: everyone ? 'created' : 'booked',
    ...(optin === 'yes' ? { marketing_opt_in: true } : optin === 'no' ? { marketing_opt_in: false } : {}),
    ...(country ? { country } : {}),
    ...(lang ? { language: lang } : {}),
    ...(search ? { search } : {}),
  }
  const report = useReport(api.contacts, { ...base, ...paging.query })
  usePrimaryReport('contacts', base)
  const placed = /** @type {any} */ (report.data)?.contact_details_available !== false
  const controls = <ContactFilters key={`${optin}|${country}|${lang}|${search}`} optin={optin} country={country} lang={lang} search={search} placed={placed} update={update} />
  return (
    <>
      {pills}
      <ReportState report={report} label="Contacts">
        {(data) => <Contacts data={data} query={base} paging={paging} controls={controls} update={update} reset={reset} />}
      </ReportState>
    </>
  )
}

/**
 * The contact list's own filters, applied together so typing a name doesn't
 * read the report at every keystroke. `placed` is whether the service keeps
 * countries and languages: until its database has the columns it refuses to
 * filter by them.
 *
 * @param {{ optin: string, country: string, lang: string, search: string, placed: boolean, update: (patch: Record<string, string>) => void }} props
 */
function ContactFilters({ optin, country, lang, search, placed, update }) {
  const [draft, setDraft] = useState({ optin, country, lang, search })
  return (
    <form
      aria-label="Contact filters"
      className="mb-5 flex flex-wrap items-end gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        update({ optin: draft.optin, country: draft.country.trim(), lang: draft.lang, q: draft.search.trim() })
      }}
    >
      <Field label="Find a contact" className="min-w-[200px] flex-[1.4]">
        <Input type="search" value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} placeholder="Name, email, phone or company" />
      </Field>
      <Field label="Marketing" className="min-w-[170px] flex-1">
        <Select value={draft.optin} onChange={(e) => setDraft({ ...draft, optin: e.target.value })}>
          <option value="">Everyone</option>
          <option value="yes">Opted in</option>
          <option value="no">Not opted in</option>
        </Select>
      </Field>
      {placed && (
        <>
          <Field label="Country" className="min-w-[130px] flex-1">
            {/* The service keeps the two-letter code, and matches it whole. */}
            <Input value={draft.country} maxLength={2} onChange={(e) => setDraft({ ...draft, country: e.target.value.toUpperCase() })} placeholder="US" />
          </Field>
          <Field label="Language" className="min-w-[150px] flex-1">
            <Select value={draft.lang} onChange={(e) => setDraft({ ...draft, lang: e.target.value })}>
              <option value="">Any</option>
              {Object.entries(LANGUAGES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
      <Button type="submit">Show contacts</Button>
    </form>
  )
}

/** Where a marketing opt-in was given, in words. @param {string | null | undefined} source */
function optInWhere(source) {
  if (!source) return ''
  if (String(source).startsWith('widget:')) return 'a booking widget'
  return { checkout: 'online checkout', phone: 'on the phone', unsubscribe: 'unsubscribe link', import: 'an import', admin: 'the console' }[String(source)] ?? String(source).replaceAll('_', ' ')
}

/**
 * @param {{ data: any, query: Record<string, unknown>, paging: import('./views').Paging, controls: import('react').ReactNode, update: (patch: Record<string, string>) => void, reset: () => void }} props
 */
function Contacts({ data, query, paging, controls, update, reset }) {
  const state = useWorkspace()
  const exporter = useExport()
  const tz = data.timezone ?? state.workspace.timezone
  const rows = /** @type {any[]} */ (data.contacts ?? [])
  const s = data.summary ?? {}
  const cur = data.currency
  const total = Number(s.contacts ?? rows.length)
  const opted = Number(s.marketing_opt_in_count ?? 0)
  const nameOf = (/** @type {any} */ c) => c.full_name ?? 'No name'
  const head = ['Name', 'Email', 'Phone', 'Company', 'Marketing opt-in', 'Opted in on', 'Opted in through', 'Postal code', 'Country', 'Language', 'Bookings', 'Guests', 'Total booked', 'First booking', 'Last booking']
  const exportIt = () =>
    exporter(api.contacts, query, fileName('contacts', data.from, data.to), () => [
      head,
      ...rows.map((c) => [
        nameOf(c),
        c.email ?? '',
        c.phone ?? '',
        c.company_name ?? '',
        c.marketing_opt_in ? 'Yes' : 'No',
        String(c.marketing_opt_in_at ?? '').slice(0, 10),
        c.marketing_opt_in_source ?? '',
        c.postal_code ?? '',
        c.country ?? '',
        c.language ?? '',
        c.booking_count ?? 0,
        c.pax_count ?? 0,
        csv$(c.total_booked_cents),
        String(c.first_booking_at ?? '').slice(0, 10),
        String(c.last_booking_at ?? '').slice(0, 10),
      ]),
    ])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {data.from ? `${rangeText(data.from, data.to)} · customers who booked in these dates` : data.report_on === 'booked' ? 'All dates · customers with a booking like this' : 'All dates · every customer'}
        {zoneNote(data)} · <strong className="font-semibold">{count(total, 'contact')}</strong>
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Contacts', value: num(total), hint: 'One row per customer, never twice' },
          { label: 'Opted in to marketing', value: num(opted), hint: total ? `${Math.round((opted / total) * 100)}% of these contacts` : 'Nobody in these dates' },
          { label: 'Bookings', value: num(s.booking_count), hint: `${num(s.pax_count)} guests · ${cancelledText(data, 'cancelled left out')}` },
          { label: 'Total booked', value: $(s.total_booked_cents, cur), hint: 'On these contacts’ bookings' },
        ]}
      />
      <Section title="Contacts" sub="Each customer once: how to reach them, whether they agreed to marketing (when and where), where they are, and what they’ve booked" onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] pt-[22px] max-[600px]:px-4">{controls}</div>
        {rows.length ? (
          <Table label="Contacts">
            <thead>
              <tr>
                <Th>Contact</Th>
                <Th>Marketing</Th>
                <Th>Postal code</Th>
                <Th>Country</Th>
                <Th>Language</Th>
                <Th align="right">Bookings</Th>
                <Th align="right">Guests</Th>
                <Th align="right">Total booked</Th>
                <Th>First and last booking</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c, i) => (
                <tr key={c.customer_id ?? i}>
                  <Td className="min-w-[200px]">
                    <span className="font-medium">{nameOf(c)}</span>
                    <CellSub>{[c.email, c.phone].filter(Boolean).join(' · ') || 'No contact details'}</CellSub>
                    {c.company_name && <CellSub>{c.company_name}</CellSub>}
                  </Td>
                  <Td className="min-w-[170px]">
                    {c.marketing_opt_in ? <span className="font-medium text-status-default-fg">Opted in</span> : <span className="text-muted">Not opted in</span>}
                    {c.marketing_opt_in && (c.marketing_opt_in_at || c.marketing_opt_in_source) && (
                      <CellSub>
                        {[c.marketing_opt_in_at ? dateOf(c.marketing_opt_in_at, tz) : '', optInWhere(c.marketing_opt_in_source)].filter(Boolean).join(' · ')}
                      </CellSub>
                    )}
                  </Td>
                  <Td>{c.postal_code ?? <span className="text-muted">—</span>}</Td>
                  <Td>{c.country ?? <span className="text-muted">—</span>}</Td>
                  <Td>{languageName(c.language) ?? <span className="text-muted">—</span>}</Td>
                  <Td align="right" className="tabular-nums">
                    {num(c.booking_count)}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {num(c.pax_count)}
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(c.total_booked_cents, cur, true)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {c.first_booking_at ? dateOf(c.first_booking_at, tz) : <span className="text-muted">No bookings</span>}
                    {c.last_booking_at && c.last_booking_at !== c.first_booking_at && <CellSub>latest {dateOf(c.last_booking_at, tz)}</CellSub>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-[25px] py-10 text-center text-[13px] text-muted">No contacts match.</p>
        )}
        <Pager label="Contacts" pagination={data.pagination} shown={rows.length} paging={paging} onChange={update} />
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
          Marketing opt-in only ever turns on from a customer’s own choice, and says when and where it was given. Postal code, country and language are kept on the customer’s record; the booking widget doesn’t ask for them yet, so many are blank. The export has every row.
        </p>
      </Section>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Customer types — worked out, not recorded
--------------------------------------------------------------------------- */

const TYPE_WORDS = { new: 'New', returning: 'Returning', business: 'Business', individual: 'Individual' }

/** @param {Props} props */
function TypesView({ filters, today, reset, update, params, pills }) {
  const classification = params.get('class') === 'business_individual' ? 'business_individual' : 'new_returning'
  const query = { ...reportQuery('customer-types', filters, today), classification, group_by: 'experience' }
  const report = useReport(api.customerTypes, query)
  usePrimaryReport('customer-types', query)
  const controls = (
    <div className="mb-5 flex flex-wrap gap-4">
      <Field label="Sort customers by" className="min-w-[220px] max-w-sm flex-1">
        <Select value={classification} onChange={(e) => update({ class: e.target.value === 'business_individual' ? 'business_individual' : '' })}>
          {Object.entries(CLASSIFICATIONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  )
  return (
    <>
      {pills}
      <ReportState report={report} label="Customer types">
        {(data) => <Types data={data} query={query} controls={controls} reset={reset} />}
      </ReportState>
    </>
  )
}

/**
 * The service sends a row per type and tour, and each type's own figures in
 * `summary.by_type`. Those aren't the rows added up: someone who booked two
 * tours is one customer, on two rows.
 *
 * @param {{ data: any, query: Record<string, unknown>, controls: import('react').ReactNode, reset: () => void }} props
 */
function Types({ data, query, controls, reset }) {
  const exporter = useExport()
  const s = data.summary ?? {}
  const cur = data.currency
  const business = data.classification === 'business_individual'
  const kinds = /** @type {(keyof typeof TYPE_WORDS)[]} */ (business ? ['business', 'individual'] : ['new', 'returning'])
  const types = kinds.filter((k) => s.by_type?.[k]).map((k) => ({ key: k, name: TYPE_WORDS[k], ...s.by_type[k], tours: /** @type {any[]} */ (data.types ?? []).filter((t) => t.customer_type === k) }))
  const figures = (/** @type {any} */ t) => [t.customer_count, t.booking_count, t.pax_count]
  const money = (/** @type {any} */ t) => [t.subtotal_cents, t.total_tax_cents, t.booking_total_cents, t.total_paid_cents]
  const head = ['Type', 'Tour', 'Customers', 'Bookings', 'Guests', 'Subtotal', 'Tax', 'Total', 'Paid']
  const exportIt = () =>
    exporter(api.customerTypes, query, fileName(`customer-types-${business ? 'business-individual' : 'new-returning'}`, data.from, data.to), () => [
      head,
      ...types.flatMap((t) => [[t.name, 'All tours', ...figures(t).map((x) => x ?? 0), ...money(t).map(csv$)], ...t.tours.map((i) => [t.name, i.experience ?? '', ...figures(i).map((x) => x ?? 0), ...money(i).map(csv$)])]),
    ])
  usePrimaryExport(exportIt)
  const cells = (/** @type {any} */ t, /** @type {boolean} */ strong) => (
    <>
      {figures(t).map((v, i) => (
        <Td key={`n${i}`} align="right" className={strong ? 'font-semibold tabular-nums' : 'tabular-nums'}>
          {num(v)}
        </Td>
      ))}
      {money(t).map((v, i) => (
        <Td key={`m${i}`} align="right" className={strong ? 'font-semibold whitespace-nowrap tabular-nums' : 'whitespace-nowrap tabular-nums'}>
          {$(v, cur, true)}
        </Td>
      ))}
    </>
  )
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by booking date{zoneNote(data)} · <strong className="font-semibold">{count(s.customer_count, 'customer')}</strong> · {cancelledText(data, 'cancelled left out')}
      </ScopeLine>
      <Notice tone="info" title="Worked out, not recorded" className="mb-5">
        The booking service doesn’t record a type for each customer, so this report works one out from what it does know. {business ? 'Business means a company name is on the customer’s record.' : 'Returning means the customer booked before these dates began.'} Each customer has one type, so the totals count everyone once.
      </Notice>
      <Tiles
        items={[
          { label: 'Customers', value: num(s.customer_count), hint: `${count(s.booking_count, 'booking')} · ${num(s.pax_count)} guests` },
          ...kinds.map((k) => {
            const t = s.by_type?.[k]
            return { label: `${TYPE_WORDS[k]} customers`, value: num(t?.customer_count), hint: t ? `${$(t.booking_total_cents, cur)} booked · ${count(t.booking_count, 'booking')}` : 'None in these dates' }
          }),
          { label: 'Total booked', value: $(s.booking_total_cents, cur), hint: `${$(s.total_paid_cents, cur)} paid` },
        ]}
      />
      <Section title="Customer types" sub={business ? 'Business or individual — by whether a company name is on record' : 'New or returning — by whether the customer booked before these dates'} onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] pt-[22px] max-[600px]:px-4">
          {controls}
          <BarList label="Booking total by customer type" valueHead="Booking total" empty="No bookings in these dates." rows={types.map((t) => ({ key: t.key, text: t.name, label: t.name, sub: `${count(t.customer_count, 'customer')} · ${count(t.booking_count, 'booking')}`, value: Math.max(0, t.booking_total_cents), display: $(t.booking_total_cents, cur) }))} />
        </div>
        {types.length > 0 && (
          <>
            <Table label="Customer types">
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
                {types.map((t) => [
                  <tr key={t.key} className="bg-[#f4f7fc]">
                    <Td className="font-semibold">{t.name}</Td>
                    <Td className="text-muted">{count(t.tours.length, 'tour')}</Td>
                    {cells(t, true)}
                  </tr>,
                  ...t.tours.map((i) => (
                    <tr key={`${t.key}-${i.tour_type_id}`}>
                      <Td />
                      <Td className="min-w-[200px]">{i.experience ?? 'A tour'}</Td>
                      {cells(i, false)}
                    </tr>
                  )),
                ])}
              </tbody>
            </Table>
            <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">Someone who booked two tours is counted on both rows and once in their type, so the customers on the rows can add up to more.</p>
          </>
        )}
      </Section>
    </>
  )
}

/* ---------------------------------------------------------------------------
   Booking sources — online against direct
--------------------------------------------------------------------------- */

/** @param {Props} props */
function SourcesView({ filters, today, reset, update, params, pills }) {
  const group = params.get('sgroup') === 'source' || params.get('sgroup') === 'widget' ? /** @type {string} */ (params.get('sgroup')) : 'channel'
  const bucket = params.get('bucket') === 'day' || params.get('bucket') === 'month' ? /** @type {string} */ (params.get('bucket')) : ''
  const query = { ...reportQuery('booking-sources', filters, today), group_by: group, ...(bucket ? { time_bucket: bucket } : {}) }
  const report = useReport(api.bookingSources, query)
  usePrimaryReport('booking-sources', query)
  const controls = (
    <div className="mb-5 flex flex-wrap gap-4">
      <Field label="Divide bookings by" className="min-w-[200px] flex-1">
        <Select value={group} onChange={(e) => update({ sgroup: e.target.value === 'channel' ? '' : e.target.value })}>
          {Object.entries(SOURCE_GROUPS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Over time" className="min-w-[170px] flex-1">
        <Select value={bucket} onChange={(e) => update({ bucket: e.target.value })}>
          <option value="">The whole range</option>
          <option value="day">By day</option>
          <option value="month">By month</option>
        </Select>
      </Field>
    </div>
  )
  return (
    <>
      {pills}
      <ReportState report={report} label="Booking sources">
        {(data) => <Sources data={data} query={query} controls={controls} reset={reset} />}
      </ReportState>
    </>
  )
}

/** @param {{ data: any, query: Record<string, any>, controls: import('react').ReactNode, reset: () => void }} props */
function Sources({ data, query, controls, reset }) {
  const exporter = useExport()
  const rows = /** @type {any[]} */ (data.sources ?? [])
  const s = data.summary ?? {}
  const cur = data.currency
  const group = /** @type {keyof typeof SOURCE_GROUPS} */ (data.group_by)
  // "none" when the whole range is one row per source.
  const bucket = data.time_bucket === 'day' || data.time_bucket === 'month' ? data.time_bucket : null
  // A row's own `label` is its period's: "Dec 2026".
  const labelOf = (/** @type {any} */ r) => {
    if (group === 'channel') return r.channel_label
    if (group === 'source') return SOURCES[/** @type {keyof typeof SOURCES} */ (r.source)] ?? statusWord(r.source ?? 'not recorded')
    return r.widget === '(deleted widget)' ? 'A deleted widget' : (r.widget ?? 'No widget')
  }
  const online = s.by_channel?.online ?? {}
  const direct = s.by_channel?.direct ?? {}
  const all = s.booking_count ?? 0
  const share = (/** @type {any} */ c) => `${all ? Math.round(((c.booking_count ?? 0) / all) * 100) : 0}%`
  const figures = (/** @type {any} */ r) => [r.booking_count, r.pax_count]
  const money = (/** @type {any} */ r) => [r.subtotal_cents, r.total_tax_cents, r.booking_total_cents, r.total_paid_cents, r.processing_fees_cents]
  const head = [...(bucket ? [bucket === 'day' ? 'Day' : 'Month'] : []), 'Source', 'Bookings', 'Guests', '% of bookings', 'Subtotal', 'Tax', 'Total', 'Paid', 'Processing fees']
  const exportIt = () => exporter(api.bookingSources, query, fileName(`booking-sources-${group}`, data.from, data.to), () => [head, ...rows.map((r) => [...(bucket ? [r.label ?? ''] : []), labelOf(r), ...figures(r).map((x) => x ?? 0), r.percent_of_bookings ?? '', ...money(r).map(csv$)])])
  usePrimaryExport(exportIt)
  const buckets = bucket ? [...new Map(rows.map((r) => [r.bucket, r.label])).entries()].sort(([a], [b]) => a.localeCompare(b)) : []
  const series = bucket ? [...new Set(rows.map(labelOf))].slice(0, 6) : []
  const colors = [SERIES.blue, SERIES.orange, SERIES.muted, SERIES.blue, SERIES.orange, SERIES.muted]
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by booking date{zoneNote(data)} · <strong className="font-semibold">{count(all, 'booking')}</strong> · {cancelledText(data, 'cancelled left out')}
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Online bookings', value: num(online.booking_count), hint: `${share(online)} · guests booking for themselves` },
          { label: 'Direct bookings', value: num(direct.booking_count), hint: `${share(direct)} · taken by staff, and everything else` },
          { label: 'Booked online', value: $(online.booking_total_cents, cur), hint: 'Their booking total' },
          { label: 'Booked direct', value: $(direct.booking_total_cents, cur), hint: 'Their booking total' },
        ]}
      />
      <Section title="Booking sources" sub={`${SOURCE_GROUPS[group] ?? 'Sources'}${bucket ? `, by ${bucket}` : ''} — where bookings came from, and what they’re worth`} onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] pt-[22px] pb-6 max-[600px]:px-4">
          {controls}
          {bucket ? (
            <ColumnChart
              label={`Booking total by ${bucket} and source`}
              categories={buckets.map(([key, label]) => ({ key, label: label ?? key, short: bucketShort(key) }))}
              series={series.map((name, i) => ({ key: name, label: name, color: colors[i], values: buckets.map(([key]) => rows.filter((r) => r.bucket === key && labelOf(r) === name).reduce((n, r) => n + (r.booking_total_cents ?? 0), 0)) }))}
              format={(v) => $(v, cur)}
              axis={axis$}
              empty="No bookings in these dates."
            />
          ) : (
            <SegmentedBar
              label="Online against direct"
              parts={[
                { key: 'online', label: 'Online', value: online.booking_count ?? 0, display: count(online.booking_count, 'booking'), color: SERIES.blue },
                { key: 'direct', label: 'Direct', value: direct.booking_count ?? 0, display: count(direct.booking_count, 'booking'), color: SERIES.orange },
              ]}
            />
          )}
        </div>
        {rows.length > 0 ? (
          <Table label="Booking sources">
            <thead>
              <tr>
                {head.map((h, i) => (
                  <Th key={h} align={i > (bucket ? 1 : 0) ? 'right' : 'left'}>
                    {h}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[#f4f7fc]">
                {bucket && <Td />}
                <Td className="font-semibold">Totals</Td>
                {figures(s).map((v, i) => (
                  <Td key={`n${i}`} align="right" className="font-semibold tabular-nums">
                    {num(v)}
                  </Td>
                ))}
                <Td align="right" className="font-semibold tabular-nums">
                  100%
                </Td>
                {money(s).map((v, i) => (
                  <Td key={`m${i}`} align="right" className="font-semibold whitespace-nowrap tabular-nums">
                    {$(v, cur, true)}
                  </Td>
                ))}
              </tr>
              {rows.map((r) => (
                <tr key={[r.bucket, r.channel, r.source, r.widget_id].join('|')}>
                  {bucket && <Td className="whitespace-nowrap">{r.label ?? r.bucket}</Td>}
                  <Td className="font-medium">
                    {labelOf(r)}
                    {group !== 'channel' && <CellSub>{r.channel_label}</CellSub>}
                  </Td>
                  {figures(r).map((v, i) => (
                    <Td key={`n${i}`} align="right" className="tabular-nums">
                      {num(v)}
                    </Td>
                  ))}
                  <Td align="right" className="tabular-nums">
                    {pct(r.percent_of_bookings)}
                  </Td>
                  {money(r).map((v, i) => (
                    <Td key={`m${i}`} align="right" className="whitespace-nowrap tabular-nums">
                      {$(v, cur, true)}
                    </Td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-[25px] pb-8 text-center text-[13px] text-muted">No bookings in these dates.</p>
        )}
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">Online is a guest booking for themselves; direct is everything else. Processing fees are negative.{bucket ? ` Each share is of that ${bucket}’s bookings.` : ''}</p>
      </Section>
    </>
  )
}
