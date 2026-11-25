import { useState } from 'react'
import * as api from '../../../api/reports'
import { CLASSIFICATIONS, DATE_ON, SOURCES, SOURCE_GROUPS } from '../../../domain/reports'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { BarList, ColumnChart, SegmentedBar } from '../../../ui/Charts'
import { SERIES } from '../../../ui/chartColors'
import { Button } from '../../../ui/Button'
import { Field, Input, Select } from '../../../ui/Field'
import { Notice } from '../../../ui/Notice'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { $, axis$, bucketShort, cancelledText, count, csv$, dateOf, field, fileName, listOf, num, pct, rangeText, statusWord, zoneNote } from './format'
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
  const base = {
    ...reportQuery('contacts', filters, today),
    report_on: filters.basis === 'departure' ? 'availability' : 'created',
    ...(optin === 'yes' ? { marketing_opt_in: true } : optin === 'no' ? { marketing_opt_in: false } : {}),
    ...(country ? { country } : {}),
    ...(lang ? { language: lang } : {}),
    ...(search ? { search } : {}),
  }
  const report = useReport(api.contacts, { ...base, ...paging.query })
  usePrimaryReport('contacts', base)
  const controls = <ContactFilters key={`${optin}|${country}|${lang}|${search}`} optin={optin} country={country} lang={lang} search={search} update={update} />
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
 * read the report at every keystroke.
 *
 * @param {{ optin: string, country: string, lang: string, search: string, update: (patch: Record<string, string>) => void }} props
 */
function ContactFilters({ optin, country, lang, search, update }) {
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
        <Input type="search" value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} placeholder="Name, email or phone" />
      </Field>
      <Field label="Marketing" className="min-w-[170px] flex-1">
        <Select value={draft.optin} onChange={(e) => setDraft({ ...draft, optin: e.target.value })}>
          <option value="">Everyone</option>
          <option value="yes">Opted in</option>
          <option value="no">Not opted in</option>
        </Select>
      </Field>
      <Field label="Country" className="min-w-[130px] flex-1">
        <Input value={draft.country} maxLength={60} onChange={(e) => setDraft({ ...draft, country: e.target.value })} placeholder="US" />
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
  const rows = listOf(data, ['contacts', 'customers', 'rows'])
  const s = data.summary ?? {}
  const cur = data.currency
  const total = Number(field(s, ['contacts', 'customers', 'count']) ?? data.pagination?.total ?? rows.length)
  const opted = Number(field(s, ['marketing_opt_in_count', 'opted_in']) ?? rows.filter((c) => c.marketing_opt_in).length)
  const nameOf = (/** @type {any} */ c) => field(c, ['name', 'full_name', 'customer_name']) ?? 'No name'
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
        field(c, ['booking_count', 'bookings']) ?? 0,
        field(c, ['pax_count', 'guests']) ?? 0,
        csv$(field(c, ['total_booked_cents', 'total_cents'])),
        String(c.first_booking_at ?? '').slice(0, 10),
        String(c.last_booking_at ?? '').slice(0, 10),
      ]),
    ])
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {data.from ? `${rangeText(data.from, data.to)} · customers who booked in these dates, by ${(data.report_on === 'availability' ? DATE_ON.availability : DATE_ON.created).toLowerCase()}` : 'All dates · every customer'}
        {zoneNote(data)} · <strong className="font-semibold">{count(total, 'contact')}</strong>
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Contacts', value: num(total), hint: 'One row per customer, never twice' },
          { label: 'Opted in to marketing', value: num(opted), hint: total ? `${Math.round((opted / total) * 100)}% of these contacts` : 'Nobody in these dates' },
          { label: 'Bookings', value: num(field(s, ['booking_count', 'bookings'])), hint: `${num(field(s, ['pax_count', 'guests']))} guests · cancelled left out` },
          { label: 'Total booked', value: $(field(s, ['total_booked_cents', 'total_cents']), cur), hint: 'On these contacts’ bookings' },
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
                <tr key={field(c, ['customer_id', 'id']) ?? i}>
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
                    {num(field(c, ['booking_count', 'bookings']))}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {num(field(c, ['pax_count', 'guests']))}
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {$(field(c, ['total_booked_cents', 'total_cents']), c.currency ?? cur, true)}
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
  const query = { ...reportQuery('customer-types', filters, today), classification }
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

/** @param {{ data: any, query: Record<string, unknown>, controls: import('react').ReactNode, reset: () => void }} props */
function Types({ data, query, controls, reset }) {
  const exporter = useExport()
  const rows = listOf(data, ['types', 'customer_types', 'rows'])
  const s = data.summary ?? {}
  const cur = data.currency
  const business = (data.classification ?? query.classification) === 'business_individual'
  const typeName = (/** @type {any} */ t) => field(t, ['label']) ?? TYPE_WORDS[/** @type {keyof typeof TYPE_WORDS} */ (field(t, ['type', 'customer_type']))] ?? statusWord(field(t, ['type', 'customer_type']) ?? 'other')
  const figures = (/** @type {any} */ t) => [field(t, ['customers', 'customer_count']), field(t, ['booking_count', 'bookings']), field(t, ['pax_count', 'guests'])]
  const money = (/** @type {any} */ t) => [field(t, ['subtotal_cents']), field(t, ['tax_cents', 'total_tax_cents']), field(t, ['total_cents', 'booking_total_cents']), field(t, ['total_paid_cents', 'paid_cents'])]
  const head = ['Type', 'Item', 'Customers', 'Bookings', 'Guests', 'Subtotal', 'Tax', 'Total', 'Paid']
  const exportIt = () =>
    exporter(api.customerTypes, query, fileName(`customer-types-${business ? 'business-individual' : 'new-returning'}`, data.from, data.to), () => [
      head,
      ...rows.flatMap((t) => [[typeName(t), 'All items', ...figures(t).map((x) => x ?? 0), ...money(t).map(csv$)], ...listOf(t, ['items', 'experiences']).map((i) => [typeName(t), i.item ?? i.experience ?? '', ...figures(i).map((x) => x ?? 0), ...money(i).map(csv$)])]),
    ])
  usePrimaryExport(exportIt)
  const derivation = field(data, ['derivation', 'classification_note', 'note']) ?? (business ? 'Business means a company name is on the customer’s record.' : 'Returning means the customer booked before these dates began.')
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
        {rangeText(data.from, data.to)} · counted by booking date{zoneNote(data)} · <strong className="font-semibold">{count(field(s, ['customers', 'customer_count']), 'customer')}</strong> · {cancelledText(data, 'cancelled left out')}
      </ScopeLine>
      <Notice tone="info" title="Worked out, not recorded" className="mb-5">
        The booking service doesn’t record a type for each customer, so this report works one out from what it does know. {derivation} Each customer has one type, so the totals count everyone once.
      </Notice>
      <Tiles
        items={[
          { label: 'Customers', value: num(field(s, ['customers', 'customer_count'])), hint: `${count(field(s, ['booking_count', 'bookings']), 'booking')} · ${num(field(s, ['pax_count']))} guests` },
          ...(business ? ['business', 'individual'] : ['new', 'returning']).map((k) => {
            const t = rows.find((r) => field(r, ['type', 'customer_type']) === k)
            return { label: `${TYPE_WORDS[/** @type {keyof typeof TYPE_WORDS} */ (k)]} customers`, value: num(t ? field(t, ['customers', 'customer_count']) : 0), hint: t ? `${$(field(t, ['total_cents']), cur)} booked · ${count(field(t, ['booking_count']), 'booking')}` : 'None in these dates' }
          }),
          { label: 'Total booked', value: $(field(s, ['total_cents', 'booking_total_cents']), cur), hint: `${$(field(s, ['total_paid_cents']), cur)} paid` },
        ]}
      />
      <Section title="Customer types" sub={business ? 'Business or individual — by whether a company name is on record' : 'New or returning — by whether the customer booked before these dates'} onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] pt-[22px] max-[600px]:px-4">
          {controls}
          <BarList label="Booking total by customer type" valueHead="Booking total" empty="No bookings in these dates." rows={rows.map((t, i) => ({ key: String(field(t, ['type']) ?? i), text: typeName(t), label: typeName(t), sub: `${count(field(t, ['customers', 'customer_count']), 'customer')} · ${count(field(t, ['booking_count']), 'booking')}`, value: Math.max(0, Number(field(t, ['total_cents']) ?? 0)), display: $(field(t, ['total_cents']), cur) }))} />
        </div>
        {rows.length > 0 && (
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
              {rows.map((t, n) => [
                <tr key={String(field(t, ['type']) ?? n)} className="bg-[#f4f7fc]">
                  <Td className="font-semibold">{typeName(t)}</Td>
                  <Td className="text-muted">{count(listOf(t, ['items', 'experiences']).length, 'item')}</Td>
                  {cells(t, true)}
                </tr>,
                ...listOf(t, ['items', 'experiences']).map((i, j) => (
                  <tr key={`${String(field(t, ['type']) ?? n)}-${i.offering_id ?? j}`}>
                    <Td />
                    <Td className="min-w-[200px]">{i.item ?? i.experience ?? 'An item'}</Td>
                    {cells(i, false)}
                  </tr>
                )),
              ])}
            </tbody>
          </Table>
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
  const rows = listOf(data, ['sources', 'rows', 'groups', 'channels'])
  const s = data.summary ?? {}
  const cur = data.currency
  const group = data.group_by ?? query.group_by
  const bucket = data.time_bucket ?? query.time_bucket ?? null
  const labelOf = (/** @type {any} */ r) => {
    const named = field(r, ['widget_name', 'label', 'name'])
    const key = field(r, [group, 'channel', 'source', 'widget_id'])
    if (group === 'channel') return key === 'online' ? 'Online' : key === 'direct' ? 'Direct' : String(named ?? statusWord(key))
    if (group === 'source') return SOURCES[/** @type {keyof typeof SOURCES} */ (key)] ?? String(named ?? statusWord(key ?? 'not recorded'))
    return named ? String(named) : key ? String(key) : 'No widget recorded'
  }
  const byChannel = (/** @type {'online' | 'direct'} */ c) => {
    const given = s.by_channel?.[c]
    if (given) return { bookings: Number(field(given, ['booking_count', 'bookings']) ?? 0), total: Number(field(given, ['total_cents']) ?? 0) }
    const mine = rows.filter((r) => field(r, ['channel']) === c)
    return { bookings: mine.reduce((n, r) => n + Number(r.booking_count ?? 0), 0), total: mine.reduce((n, r) => n + Number(r.total_cents ?? 0), 0) }
  }
  const online = byChannel('online')
  const direct = byChannel('direct')
  const all = Number(field(s, ['booking_count', 'bookings']) ?? online.bookings + direct.bookings)
  const figures = (/** @type {any} */ r) => [field(r, ['booking_count', 'bookings']), field(r, ['pax_count', 'guests'])]
  const money = (/** @type {any} */ r) => [field(r, ['subtotal_cents']), field(r, ['tax_cents', 'total_tax_cents']), field(r, ['total_cents', 'booking_total_cents']), field(r, ['total_paid_cents', 'paid_cents']), field(r, ['processing_fees_cents'])]
  const head = [...(bucket ? [bucket === 'day' ? 'Day' : 'Month'] : []), 'Source', 'Bookings', 'Guests', '% of bookings', 'Subtotal', 'Tax', 'Total', 'Paid', 'Processing fees']
  const exportIt = () => exporter(api.bookingSources, query, fileName(`booking-sources-${group}`, data.from, data.to), () => [head, ...rows.map((r) => [...(bucket ? [r.bucket ?? ''] : []), labelOf(r), ...figures(r).map((x) => x ?? 0), field(r, ['percent_of_bookings']) ?? '', ...money(r).map(csv$)])])
  usePrimaryExport(exportIt)
  const buckets = bucket ? [...new Set(rows.map((r) => String(r.bucket ?? '')))].sort() : []
  const series = bucket ? [...new Set(rows.map(labelOf))].slice(0, 6) : []
  const colors = [SERIES.blue, SERIES.orange, SERIES.muted, SERIES.blue, SERIES.orange, SERIES.muted]
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · counted by booking date{zoneNote(data)} · <strong className="font-semibold">{count(all, 'booking')}</strong> · {cancelledText(data, 'cancelled left out')}
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Online bookings', value: num(online.bookings), hint: `${all ? Math.round((online.bookings / all) * 100) : 0}% · guests on the website or a booking widget` },
          { label: 'Direct bookings', value: num(direct.bookings), hint: `${all ? Math.round((direct.bookings / all) * 100) : 0}% · taken by staff, by phone or in person` },
          { label: 'Booked online', value: $(online.total, cur), hint: 'Their booking total' },
          { label: 'Booked direct', value: $(direct.total, cur), hint: 'Their booking total' },
        ]}
      />
      <Section title="Booking sources" sub={`${SOURCE_GROUPS[/** @type {keyof typeof SOURCE_GROUPS} */ (group)] ?? 'Sources'}${bucket ? `, by ${bucket}` : ''} — where bookings came from, and what they’re worth`} onExport={exportIt} bodyClassName="p-0">
        <div className="px-[25px] pt-[22px] pb-6 max-[600px]:px-4">
          {controls}
          {bucket ? (
            <ColumnChart
              label={`Bookings by ${bucket} and source`}
              categories={buckets.map((b) => ({ key: b, label: b, short: bucketShort(b) }))}
              series={series.map((name, i) => ({ key: name, label: name, color: colors[i], values: buckets.map((b) => rows.filter((r) => String(r.bucket ?? '') === b && labelOf(r) === name).reduce((n, r) => n + Number(r.total_cents ?? 0), 0)) }))}
              format={(v) => $(v, cur)}
              axis={axis$}
              empty="No bookings in these dates."
            />
          ) : (
            <SegmentedBar
              label="Online against direct"
              parts={[
                { key: 'online', label: 'Online', value: online.bookings, display: count(online.bookings, 'booking'), color: SERIES.blue },
                { key: 'direct', label: 'Direct', value: direct.bookings, display: count(direct.bookings, 'booking'), color: SERIES.orange },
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
              {rows.map((r, n) => (
                <tr key={`${r.bucket ?? ''}-${field(r, [group, 'channel', 'source', 'widget_id']) ?? n}`}>
                  {bucket && <Td className="whitespace-nowrap">{r.bucket}</Td>}
                  <Td className="font-medium">
                    {labelOf(r)}
                    {group !== 'channel' && field(r, ['channel']) && <CellSub>{field(r, ['channel']) === 'online' ? 'Online' : 'Direct'}</CellSub>}
                  </Td>
                  {figures(r).map((v, i) => (
                    <Td key={`n${i}`} align="right" className="tabular-nums">
                      {num(v)}
                    </Td>
                  ))}
                  <Td align="right" className="tabular-nums">
                    {pct(field(r, ['percent_of_bookings', 'percent']))}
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
        <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">Online is a guest booking themselves, on the website or through a booking widget; direct is everything staff took. Processing fees are negative. Each widget is named from its own record.</p>
      </Section>
    </>
  )
}
