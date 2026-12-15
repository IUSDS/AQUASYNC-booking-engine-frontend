import { useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Tabs } from '../../../ui/Tabs'
import { Modal } from '../../../ui/Modal'
import { Field, Input, Select } from '../../../ui/Field'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { CONNECTED } from '../../../api/source'
import * as api from '../../../api/reports'
import { lookup } from '../../../domain/bookings'
import { BASES, BOOKING_STATUSES, DATE_ON, FAMILIES, PRESET_LABELS, SOURCES, resolveRange, serviceToday, windowFor } from '../../../domain/reports'
import { liveParams } from '../../../lib/url'
import { QUICK_VIEW, QUICK_VIEW_TAB } from '../../../hooks/useBookingQuickView'
import { PrimaryExport, exportSlot } from './primaryExport'
import { ReportFilters } from './filterContext'
import { PAGE_KEYS, SHARED, TABS, fallbackOf, filtersOf, viewOf } from './views'
import { OverviewTab } from './OverviewTab'
import { PerformanceTab } from './PerformanceTab'
import { OperationsTab } from './OperationsTab'
import { CustomersTab } from './CustomersTab'
import { AccountingTab } from './AccountingTab'
import { CustomTab } from './CustomTab'
import { SavedTab } from './SavedTab'

/**
 * Reports & insights — the booking service's report center
 * (`/v2/admin/reports/*`): an overview; performance by day, month, item,
 * seller and customer; the operations reports; customers and marketing;
 * accounting, payouts included; a report built from the service's own
 * columns; and saved reports, which the service keeps for the company.
 *
 * Every filter lives in the URL, so a report is a link: the date range
 * (`range`, or `from`/`to`), what bookings are counted by (`basis`), the
 * common filters (`yacht`, `status`, `source`, `user`, `currency`), which
 * report a tab shows (`report`) and that report's own choices. The reports
 * speak four preset lists between them (domain/reports.js), and a preset a
 * report doesn't know is sent as the dates it stands for.
 */

const CURRENCIES = ['usd', 'eur', 'gbp', 'cad', 'aud', 'mxn']

export function ReportsPage() {
  const { view: tabPath = '' } = useParams()
  const tab = TABS.find((t) => t.path === tabPath)
  const state = useWorkspace()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [slot] = useState(exportSlot)
  const [saving, setSaving] = useState(false)
  if (!tab) return <Navigate to="/reports" replace />

  const view = viewOf(tabPath, params.get('report'))
  const today = CONNECTED ? serviceToday() : state.workspace.today
  const filters = filtersOf(params)

  /** @param {Record<string, string>} patch */
  const update = (patch) => {
    const next = liveParams()
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    // A new filter or report starts again at the first page.
    if (Object.keys(patch).some((k) => !PAGE_KEYS.includes(k))) for (const k of PAGE_KEYS) if (!(k in patch)) next.delete(k)
    setParams(next, { replace: true })
  }
  const reset = () => update(Object.fromEntries(SHARED.map((k) => [k, ''])))
  const shared = new URLSearchParams([...params.entries()].filter(([k]) => SHARED.includes(k))).toString()
  // The report's own choices — not a booking opened over it, which mustn't reset a half-edited filter.
  const own = new URLSearchParams([...params.entries()].filter(([k]) => k !== QUICK_VIEW && k !== QUICK_VIEW_TAB)).toString()
  const company = state.workspace.company
  const currency = filters.currency ? filters.currency.toUpperCase() : CONNECTED ? '' : 'USD'

  return (
    <PrimaryExport.Provider value={slot}>
      <ReportFilters.Provider value={{ update }}>
        <PageHeader eyebrow="Finance" title="Reports & insights" sub="A clear view of your bookings and business." />

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-muted">
            {company} · {CONNECTED ? 'Live from the booking service' : 'Sample workspace'}
            {currency ? ` · ${currency}` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {view.family && <Button onClick={() => setSaving(true)}>Save view</Button>}
            <Button onClick={() => window.print()}>Print</Button>
            {view.family && (
              <Button
                variant="primary"
                onClick={() => {
                  if (!slot.run()) toast('Nothing to export yet — the report is still loading.')
                }}
              >
                <Icon name="download" size={15} />
                Export CSV
              </Button>
            )}
          </div>
        </div>

        <Tabs
          label="Report categories"
          className="mb-5"
          items={TABS.map((t) => ({
            key: t.path || 'overview',
            label: t.label,
            // A tab's own choices don't carry to another; the dates and filters do.
            to: `/reports${t.path ? `/${t.path}` : ''}${shared ? `?${shared}` : ''}`,
            end: true,
          }))}
        />

        {view.family && <FilterCard key={own} view={view} filters={filters} today={today} update={update} />}

        {tabPath === '' && <OverviewTab filters={filters} today={today} reset={reset} />}
        {tabPath === 'performance' && <PerformanceTab filters={filters} today={today} reset={reset} update={update} params={params} />}
        {tabPath === 'operations' && <OperationsTab filters={filters} today={today} reset={reset} update={update} params={params} />}
        {tabPath === 'customers' && <CustomersTab filters={filters} today={today} reset={reset} update={update} params={params} />}
        {tabPath === 'accounting' && <AccountingTab filters={filters} today={today} reset={reset} update={update} params={params} />}
        {tabPath === 'custom' && <CustomTab filters={filters} today={today} reset={reset} update={update} params={params} />}
        {tabPath === 'saved' && <SavedTab />}

        {view.family && <Definitions />}

        <SaveViewDialog
          open={saving}
          onClose={() => setSaving(false)}
          target={slot.target}
          onSaved={(name) => {
            setSaving(false)
            toast(`Saved “${name}”. Find it under Saved reports.`)
          }}
        />
      </ReportFilters.Provider>
    </PrimaryExport.Provider>
  )
}

/**
 * Quick range applies at once; the dates, what bookings are counted by and
 * the other filters apply with "Apply filters", so typing a date doesn't
 * read the report at every keystroke.
 *
 * @param {{
 *   view: import('./views').View,
 *   filters: import('./views').Filters,
 *   today: string,
 *   update: (patch: Record<string, string>) => void,
 * }} props
 */
function FilterCard({ view, filters, today, update }) {
  const state = useWorkspace()
  const [error, setError] = useState('')
  const family = /** @type {keyof typeof FAMILIES} */ (view.family)
  const w = windowFor(family, filters, today, fallbackOf(view))
  const preset = 'period' in w ? w.period : 'custom'
  const dates = 'period' in w ? resolveRange(/** @type {keyof typeof PRESET_LABELS} */ (w.period), today) : w
  const more = view.filters === 'all'
  const currencyOnly = view.filters === 'currency' && Boolean(filters.currency)
  const extras = Boolean(filters.yacht || filters.status.length || filters.source || filters.user || filters.currency)
  const yachts = lookup(state).yachtList.filter((y) => y.status !== 'draft')
  const currencies = filters.currency && !CURRENCIES.includes(filters.currency) ? [...CURRENCIES, filters.currency] : CURRENCIES
  const basisWords = view.report === 'bookings' || view.report === 'overview' || view.report.endsWith('-by-item') ? BASES : { created: DATE_ON.created, departure: DATE_ON.availability }
  const currencyField = (
    <Field label="Currency" className="min-w-[150px] flex-1">
      <Select name="currency" defaultValue={filters.currency}>
        <option value="">The one in use</option>
        {currencies.map((c) => (
          <option key={c} value={c}>
            {c.toUpperCase()}
          </option>
        ))}
      </Select>
    </Field>
  )
  return (
    <Panel className="mb-4">
      <form
        aria-label="Report filters"
        className="flex flex-wrap items-end gap-4 px-6 py-5 max-[600px]:px-4"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const from = String(data.get('from') ?? '')
          const to = String(data.get('to') ?? '')
          if ((from && !to) || (to && !from)) return setError('Choose both dates, or a quick range.')
          if (from && to && from > to) return setError('The end date must be on or after the start date.')
          setError('')
          const sameAsPreset = dates && from === dates.from && to === dates.to
          update({
            ...(from && to && !sameAsPreset ? { range: 'custom', from, to } : {}),
            ...(view.basis ? { basis: data.get('basis') === 'departure' ? 'departure' : '' } : {}),
            ...(more
              ? {
                  yacht: String(data.get('yacht') ?? ''),
                  status: data.getAll('status').map(String).join(','),
                  source: String(data.get('source') ?? ''),
                  user: String(data.get('user') ?? ''),
                }
              : {}),
            ...(more || currencyOnly ? { currency: String(data.get('currency') ?? '') } : {}),
          })
        }}
      >
        <Field label="Quick range" className="min-w-[180px] flex-[1.2]">
          <Select value={preset} onChange={(e) => update(e.target.value === 'custom' ? { range: 'custom', from: dates?.from ?? today, to: dates?.to ?? today } : { range: e.target.value, from: '', to: '' })}>
            {FAMILIES[family].presets.map((p) => (
              <option key={p} value={p}>
                {PRESET_LABELS[p]}
              </option>
            ))}
            <option value="custom">Custom range</option>
          </Select>
        </Field>
        <Field label="From" className="min-w-[150px] flex-1">
          <Input type="date" name="from" defaultValue={dates?.from ?? ''} />
        </Field>
        <Field label="To" className="min-w-[150px] flex-1">
          <Input type="date" name="to" defaultValue={dates?.to ?? ''} />
        </Field>
        {view.basis && (
          <Field label="Count bookings by" className="min-w-[170px] flex-1">
            <Select name="basis" defaultValue={filters.basis}>
              {Object.entries(basisWords).map(([k, v]) => (
                <option key={k} value={k === 'availability' ? 'departure' : k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {currencyOnly && currencyField}
        <Button variant="primary" type="submit">
          Apply filters
        </Button>
        {more && (
          <details className="basis-full rounded-2xl border border-line bg-white/60 px-4 py-3" open={extras || undefined}>
            <summary className="cursor-pointer text-[13px] font-medium text-ink-soft select-none">
              More filters
              {extras && <span className="font-normal text-muted"> · {[filters.yacht && 'yacht', filters.status.length && 'status', filters.source && 'source', filters.user && 'staff member', filters.currency && 'currency'].filter(Boolean).join(', ')} chosen</span>}
            </summary>
            <div className="mt-3 flex flex-wrap items-end gap-4">
              <Field label="Yacht" className="min-w-[170px] flex-1">
                <Select name="yacht" defaultValue={filters.yacht}>
                  <option value="">Every yacht</option>
                  {yachts.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Booked through" className="min-w-[170px] flex-1">
                <Select name="source" defaultValue={filters.source}>
                  <option value="">Anywhere</option>
                  {Object.entries(SOURCES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Booked by" className="min-w-[170px] flex-1">
                <Select name="user" defaultValue={filters.user}>
                  <option value="">Anyone</option>
                  {state.staff.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {currencyField}
              <fieldset className="basis-full">
                <legend className="mb-2 text-[13px] font-medium text-ink-soft">Booking status</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {Object.entries(BOOKING_STATUSES).map(([k, v]) => (
                    <label key={k} className="flex items-center gap-2 text-[13px] text-ink-soft">
                      <input type="checkbox" name="status" value={k} defaultChecked={filters.status.includes(k)} className="size-4 accent-accent" />
                      {v}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">None ticked: each report’s own rule for cancelled bookings applies. Ticking statuses counts just those.</p>
              </fieldset>
            </div>
          </details>
        )}
        {error && (
          <p role="alert" className="basis-full text-xs font-medium text-status-critical-fg">
            {error}
          </p>
        )}
      </form>
    </Panel>
  )
}

/**
 * Name the report and keep it. Connected, the booking service keeps it for
 * the whole company — the report and the parameters it was asked with;
 * on the sample workspace this browser keeps it.
 *
 * @param {{ open: boolean, onClose: () => void, target: () => import('./primaryExport').SaveTarget | null, onSaved: (name: string) => void }} props
 */
function SaveViewDialog({ open, onClose, target, onSaved }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const n = name.trim().slice(0, 80)
    if (!n) return setError('Name the report.')
    const t = target()
    if (!t) return setError('The report is still loading. Try again in a moment.')
    setBusy(true)
    const r = await api.saveReport({ name: n, report: t.report, params: t.params })
    setBusy(false)
    if (!r.ok) return setError(r.fields?.name ?? r.error)
    setName('')
    setError('')
    onSaved(n)
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save this report"
      description={CONNECTED ? 'Keeps this report, its dates and its choices for everyone in your company, under Saved reports.' : 'Keeps this report, its dates and its choices under Saved reports, in this browser.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save report'}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Field label="Report name" error={error || null}>
          <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Monthly sales, this year" autoFocus />
        </Field>
      </form>
    </Modal>
  )
}

function Definitions() {
  return (
    <details className="mt-6 rounded-panel border border-white/50 bg-white/55 px-6 py-4 text-[13px] text-ink-soft">
      <summary className="cursor-pointer font-medium select-none">Metric definitions and data coverage</summary>
      <div className="mt-3 grid max-w-4xl gap-2 leading-relaxed text-muted">
        <p>
          <strong className="font-medium text-ink-soft">Booked</strong> is the price on bookings that weren’t cancelled. <strong className="font-medium text-ink-soft">Paid</strong> is always payments less refunds, read from the payment ledger — never a figure stored on the booking. <strong className="font-medium text-ink-soft">Outstanding</strong> is what bookings still owe.
        </p>
        <p>
          A booking has two dates: when it was taken (<em>booking date</em>) and when it sails (<em>trip date</em>). Reports count on the one you choose where they offer the choice; sales count on the day money moved. Each report has one rule for cancelled bookings — most leave them out, sales include their refunds — and ticking booking statuses under More filters overrides it. Each table says which applied.
        </p>
        <p>Refunds and processing fees are shown as negatives so every total is a sum. No payment provider is connected yet, so processing fees read $0 and payouts are typed in from the provider’s statements. Crew pay has nowhere to be recorded yet, so the crew lists show who sailed but not what they were paid.</p>
        <p>Who made a booking: a staff member, by their console account; online, when a guest booked through the website or a booking widget; or not recorded. Online is never counted under a staff member. Customer types are worked out from bookings and records — the booking service records no customer type.</p>
        <p>Dates are calendar days in the company’s time zone and a range includes both ends. The overview, unsigned documents and payment reconciliation still count days in UTC. A report never adds two currencies: if your dates hold more than one, it asks which to show.</p>
      </div>
    </details>
  )
}
