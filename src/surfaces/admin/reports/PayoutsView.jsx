import { useState } from 'react'
import * as api from '../../../api/reports'
import { CONNECTED } from '../../../api/source'
import { PAYOUT_STATUSES, PROVIDERS } from '../../../domain/reports'
import { parseAmount } from '../../../domain/money'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { Button } from '../../../ui/Button'
import { Field, Input, MoneyInput, Select, Textarea } from '../../../ui/Field'
import { Modal } from '../../../ui/Modal'
import { Notice } from '../../../ui/Notice'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { $, count, csv$, dateTimeOf, field, fileName, listOf, num, rangeText, statusWord, zoneNote } from './format'
import { Pager, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { pagingOf, reportQuery } from './views'
import { formatCalendarDate } from '../../../domain/time'

/**
 * Payouts (`GET /payouts`): the money a payment provider actually paid out,
 * beside what the ledger says its payments, refunds and fees come to, and
 * the difference. Only payouts on record are reported, each with the
 * provider's own payout id; payments and refunds no payout covers are shown
 * as unsettled.
 *
 * No payment provider is connected, so nothing arrives on its own: staff
 * record each payout from the provider's statement (`POST /v2/admin/payouts`)
 * and void one entered in error (`POST /v2/admin/payouts/{id}/void`). The
 * booking filters don't apply here.
 *
 * In the URL: `provider`, `pstatus` (voided), `pgroup` (day | month), `page`.
 *
 * @param {import('./PerformanceTab').TabProps & { pills: import('react').ReactNode }} props
 */
export function PayoutsView({ filters, today, reset, update, params, pills }) {
  const toast = useToast()
  const paging = pagingOf(params)
  const provider = params.get('provider') ?? ''
  const status = params.get('pstatus') === 'voided' ? 'voided' : ''
  const group = params.get('pgroup') === 'day' || params.get('pgroup') === 'month' ? /** @type {string} */ (params.get('pgroup')) : ''
  const base = { ...reportQuery('payouts', filters, today, 'currency'), ...(provider ? { provider } : {}), ...(status ? { status } : {}), ...(group ? { group_by: group } : {}) }
  const report = useReport(api.payouts, { ...base, ...paging.query })
  usePrimaryReport('payouts', base)
  const [recording, setRecording] = useState(false)
  const [voiding, setVoiding] = useState(/** @type {any} */ (null))
  const [viewing, setViewing] = useState(/** @type {string | null} */ (null))
  const data = /** @type {any} */ (report.data)
  const controls = (
    <div className="mb-5 flex flex-wrap items-end gap-4">
      <Field label="Provider" className="min-w-[170px] flex-1">
        <Select value={provider} onChange={(e) => update({ provider: e.target.value })}>
          <option value="">Every provider</option>
          {Object.entries(PROVIDERS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Payouts" className="min-w-[160px] flex-1">
        <Select value={status} onChange={(e) => update({ pstatus: e.target.value })}>
          <option value="">{PAYOUT_STATUSES.recorded}</option>
          <option value="voided">{PAYOUT_STATUSES.voided}</option>
        </Select>
      </Field>
      <Field label="Show" className="min-w-[160px] flex-1">
        <Select value={group} onChange={(e) => update({ pgroup: e.target.value })}>
          <option value="">Each payout</option>
          <option value="day">By day</option>
          <option value="month">By month</option>
        </Select>
      </Field>
      <Button variant="primary" onClick={() => setRecording(true)}>
        Record a payout
      </Button>
    </div>
  )
  return (
    <>
      {pills}
      <Notice tone="info" title="Payouts are typed in from your provider’s statements" className="mb-5">
        No payment provider is connected to the booking service yet, so payouts don’t arrive by themselves. Record each one here from the provider’s payout report, with the payout ID the provider gave it — the console never makes one up. The ledger then shows what each payout covered and how far it differs.
      </Notice>
      <ReportState report={report} label="Payouts">
        {(d) => <Payouts data={d} query={base} paging={paging} grouped={Boolean(group)} controls={controls} update={update} reset={reset} onView={setViewing} onVoid={setVoiding} />}
      </ReportState>
      {recording && (
        <RecordPayout
          unsettled={unsettledOf(data)}
          currency={data?.currency ?? 'usd'}
          today={today}
          onClose={() => setRecording(false)}
          onRecorded={(p) => {
            setRecording(false)
            report.retry()
            toast(`Payout ${field(p, ['provider_payout_id']) ?? ''} recorded.`)
          }}
        />
      )}
      {voiding && (
        <VoidPayout
          payout={voiding}
          onClose={() => setVoiding(null)}
          onVoided={() => {
            setVoiding(null)
            report.retry()
            toast('Payout voided. Its payments are unsettled again.')
          }}
        />
      )}
      {viewing && <PayoutDialog id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

/**
 * A payout row's figures, read defensively.
 *
 * @param {any} p
 */
function figures(p) {
  const net = Number(field(p, ['net_payout_cents', 'amount_cents', 'payout_amount_cents']) ?? 0)
  const computed = Number(field(p, ['computed_net_cents', 'ledger_net_cents', 'expected_net_cents']) ?? 0)
  return {
    id: String(field(p, ['payout_id', 'id']) ?? ''),
    provider: String(field(p, ['provider']) ?? ''),
    reference: String(field(p, ['provider_payout_id', 'provider_reference', 'external_id']) ?? ''),
    date: field(p, ['payout_date', 'paid_at', 'arrival_date', 'arrived_on']) ?? null,
    status: String(field(p, ['status']) ?? 'recorded'),
    payments: Number(field(p, ['gross_payment_cents', 'gross_payments_cents']) ?? 0),
    refunds: -Math.abs(Number(field(p, ['gross_refund_cents', 'refunds_cents']) ?? 0)),
    tax: Number(field(p, ['tax_paid_cents', 'tax_cents']) ?? 0),
    fees: -Math.abs(Number(field(p, ['processing_fees_cents', 'fees_cents']) ?? 0)),
    computed,
    net,
    difference: Number(field(p, ['difference_cents']) ?? net - computed),
  }
}

/** "Sep 4, 2026" for a YYYY-MM-DD, or a timestamp's date. @param {unknown} v @param {string} tz */
const dayText = (v, tz) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatCalendarDate(v, 'medium') : v ? dateTimeOf(String(v), tz) : '—')

/**
 * The payments and refunds no payout covers yet, as one list.
 *
 * @param {any} data
 * @returns {any[]}
 */
function unsettledOf(data) {
  const u = data?.unsettled
  if (!u) return []
  if (Array.isArray(u)) return u
  const items = listOf(u, ['items', 'transactions', 'payments'])
  const refunds = Array.isArray(u.refunds) && items !== u.refunds ? u.refunds.map((/** @type {any} */ r) => ({ kind: 'refund', ...r })) : []
  return [...items, ...refunds]
}

/** Whether a ledger row is a refund. @param {any} x */
const isRefund = (x) => (x.kind ?? x.type) === 'refund' || Boolean(x.refund_id) || Number(x.amount_cents) < 0

/** A ledger row's id. @param {any} x */
const itemId = (x) => String(field(x, ['refund_id', 'payment_id', 'id', 'ledger_id']) ?? '')

/**
 * @param {{ data: any, query: Record<string, unknown>, paging: import('./views').Paging, grouped: boolean, controls: import('react').ReactNode, update: (patch: Record<string, string>) => void, reset: () => void, onView: (id: string) => void, onVoid: (p: any) => void }} props
 */
function Payouts({ data, query, paging, grouped, controls, update, reset, onView, onVoid }) {
  const state = useWorkspace()
  const exporter = useExport()
  const tz = data.timezone ?? state.workspace.timezone
  const cur = data.currency
  const rows = listOf(data, ['payouts', 'rows'])
  const buckets = grouped ? listOf(data, [String(data.group_by ?? query.group_by), 'buckets', 'groups']) : []
  const s = data.summary ?? {}
  // A summary without money in it: the rows on this page are all there is to add up.
  const total = ['net_payout_cents', 'amount_cents', 'computed_net_cents', 'gross_payment_cents'].some((k) => k in s)
    ? figures(s)
    : rows.map(figures).reduce((a, f) => ({ ...a, payments: a.payments + f.payments, refunds: a.refunds + f.refunds, tax: a.tax + f.tax, fees: a.fees + f.fees, computed: a.computed + f.computed, net: a.net + f.net, difference: a.difference + f.difference }), figures({}))
  const open = unsettledOf(data)
  const openNet = Number(field(s, ['unsettled_net_cents']) ?? field(data.unsettled ?? {}, ['net_cents']) ?? open.reduce((n, x) => n + Number(x.amount_cents ?? 0) + Number(x.processing_fee_cents ?? 0), 0))
  const voided = (data.status ?? query.status) === 'voided'
  const head = ['Payout date', 'Provider', 'Payout ID', 'Status', 'Payments', 'Refunds', 'Tax paid', 'Fees', 'Ledger net', 'Net payout', 'Difference']
  const exportIt = () =>
    exporter(api.payouts, query, fileName('payouts', data.from, data.to), () => [
      head,
      ...rows.map((p) => {
        const f = figures(p)
        return [String(f.date ?? ''), PROVIDERS[/** @type {keyof typeof PROVIDERS} */ (f.provider)] ?? f.provider, f.reference, f.status, csv$(f.payments), csv$(f.refunds), csv$(f.tax), csv$(f.fees), csv$(f.computed), csv$(f.net), csv$(f.difference)]
      }),
      ['Total', '', '', '', csv$(total.payments), csv$(total.refunds), csv$(total.tax), csv$(total.fees), csv$(total.computed), csv$(total.net), csv$(total.difference)],
    ])
  usePrimaryExport(exportIt)
  const money = (/** @type {ReturnType<typeof figures>} */ f, /** @type {boolean} */ strong) =>
    [f.payments, f.refunds, f.tax, f.fees, f.computed, f.net].map((v, i) => (
      <Td key={i} align="right" className={`whitespace-nowrap tabular-nums ${strong || i === 5 ? 'font-semibold' : ''}`}>
        {$(v, cur, true)}
      </Td>
    ))
  const diff = (/** @type {number} */ v) => (
    <Td align="right" className={`whitespace-nowrap tabular-nums ${v ? 'font-semibold text-status-warning-fg' : 'text-muted'}`}>
      {v ? $(v, cur, true) : 'None'}
    </Td>
  )
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · by payout date{zoneNote(data)} · <strong className="font-semibold">{count(field(s, ['payout_count', 'count']) ?? rows.length, voided ? 'voided payout' : 'payout')}</strong>
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Paid out', value: $(total.net, cur), hint: `${count(field(s, ['payout_count', 'count']) ?? rows.length, 'payout')} on record` },
          { label: 'Ledger says', value: $(total.computed, cur), hint: `${$(total.payments, cur)} in · ${$(Math.abs(total.refunds), cur)} refunded · ${$(Math.abs(total.fees), cur)} fees` },
          { label: 'Difference', value: $(total.difference, cur), hint: 'Paid out less the ledger — often fees the ledger doesn’t know' },
          { label: 'Not in a payout yet', value: $(openNet, cur), hint: `${count(field(s, ['unsettled_count']) ?? open.length, 'payment or refund', 'payments and refunds')} in these dates` },
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <Section title={grouped ? `Payouts by ${data.group_by ?? query.group_by}` : 'Payouts'} sub="What each payout covered on the ledger, beside what the provider actually paid" onExport={exportIt} bodyClassName="p-0">
          <div className="px-[25px] pt-[22px] max-[600px]:px-4">{controls}</div>
          {grouped ? (
            buckets.length ? (
              <Table label="Payouts by period">
                <thead>
                  <tr>
                    {[data.group_by === 'day' ? 'Day' : 'Month', 'Payouts', 'Payments', 'Refunds', 'Tax paid', 'Fees', 'Ledger net', 'Net payout', 'Difference'].map((h, i) => (
                      <Th key={h} align={i ? 'right' : 'left'}>
                        {h}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {buckets.map((b, i) => {
                    const f = figures(b)
                    return (
                      <tr key={String(b.bucket ?? i)}>
                        <Td className="whitespace-nowrap">{b.label ?? b.bucket}</Td>
                        <Td align="right" className="tabular-nums">
                          {num(field(b, ['payout_count', 'count']))}
                        </Td>
                        {money(f, false)}
                        {diff(f.difference)}
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            ) : (
              <p className="px-[25px] pb-8 text-center text-[13px] text-muted">No payouts on record in these dates.</p>
            )
          ) : rows.length ? (
            <Table label="Payouts">
              <thead>
                <tr>
                  <Th>Payout</Th>
                  <Th align="right">Payments</Th>
                  <Th align="right">Refunds</Th>
                  <Th align="right">Tax paid</Th>
                  <Th align="right">Fees</Th>
                  <Th align="right">Ledger net</Th>
                  <Th align="right">Net payout</Th>
                  <Th align="right">Difference</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-[#f4f7fc]">
                  <Td className="font-semibold">Totals</Td>
                  {money(total, true)}
                  {diff(total.difference)}
                  <Td />
                </tr>
                {rows.map((p, i) => {
                  const f = figures(p)
                  return (
                    <tr key={f.id || i}>
                      <Td className="min-w-[190px]">
                        <span className="font-medium">{dayText(f.date, tz)}</span>
                        <CellSub>
                          {PROVIDERS[/** @type {keyof typeof PROVIDERS} */ (f.provider)] ?? (f.provider || 'Provider')} · {f.reference || 'No payout ID'}
                        </CellSub>
                        {f.status !== 'recorded' && <StatusBadge status={statusWord(f.status)} className="mt-1.5" />}
                      </Td>
                      {money(f, false)}
                      {diff(f.difference)}
                      <Td align="right">
                        <div className="flex justify-end gap-2">
                          <Button size="small" onClick={() => onView(f.id)} disabled={!f.id}>
                            View
                          </Button>
                          {f.status === 'recorded' && (
                            <Button size="small" variant="danger" onClick={() => onVoid(p)} disabled={!f.id}>
                              Void
                            </Button>
                          )}
                        </div>
                      </Td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          ) : (
            <p className="px-[25px] pb-8 text-center text-[13px] text-muted">{voided ? 'No voided payouts in these dates.' : 'No payouts on record in these dates. Record one from your provider’s statement.'}</p>
          )}
          {!grouped && <Pager label="Payouts" pagination={data.pagination} shown={rows.length} paging={paging} onChange={update} />}
          <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
            Ledger net is what the payout’s payments, refunds and fees come to in the booking service; net payout is what the provider’s statement says it paid; the difference is the second less the first. Refunds and fees are negative. A payment can be in one payout at most. Voiding a payout keeps it on record and frees its payments for another.
          </p>
        </Section>

        <Section title="Not in a payout yet" sub="Payments and refunds in these dates that no recorded payout covers — cash and transfers included" bodyClassName="p-0">
          {open.length ? (
            <Table label="Unsettled payments">
              <thead>
                <tr>
                  <Th>Booking</Th>
                  <Th>When</Th>
                  <Th>What</Th>
                  <Th align="right">Amount</Th>
                  <Th align="right">Fee</Th>
                </tr>
              </thead>
              <tbody>
                {open.map((x, i) => (
                  <tr key={itemId(x) || i}>
                    <Td>
                      <span className="font-medium">{field(x, ['reference', 'booking_reference', 'booking_id']) ?? '—'}</span>
                      {x.customer_name && <CellSub>{x.customer_name}</CellSub>}
                    </Td>
                    <Td className="whitespace-nowrap">{dateTimeOf(field(x, ['at', 'received_at', 'refunded_at', 'created_at']), tz)}</Td>
                    <Td>
                      {isRefund(x) ? 'Refund' : `Payment${x.method ? ` · ${statusWord(x.method)}` : ''}`}
                      {x.provider_reference && <CellSub>{x.provider_reference}</CellSub>}
                    </Td>
                    <Td align="right" className="whitespace-nowrap tabular-nums">
                      {$(isRefund(x) ? -Math.abs(Number(x.amount_cents ?? 0)) : x.amount_cents, x.currency ?? cur, true)}
                    </Td>
                    <Td align="right" className="whitespace-nowrap tabular-nums">
                      {$(-Math.abs(Number(x.processing_fee_cents ?? 0)), x.currency ?? cur, true)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="px-[25px] py-8 text-center text-[13px] text-muted">Every payment and refund in these dates is in a payout.</p>
          )}
        </Section>
      </div>
    </>
  )
}

/** Where a 422 can point, and the form field that answers it. */
const FIELD_OF = {
  provider: 'provider',
  provider_payout_id: 'reference',
  provider_reference: 'reference',
  payout_id: 'reference',
  external_id: 'reference',
  reference: 'reference',
  payout_date: 'date',
  paid_at: 'date',
  arrival_date: 'date',
  arrived_on: 'date',
  date: 'date',
  amount_cents: 'amount',
  net_payout_cents: 'amount',
  net_cents: 'amount',
  amount: 'amount',
  currency: 'currency',
  payment_ids: 'items',
  refund_ids: 'items',
  items: 'items',
  payments: 'items',
  note: 'note',
  notes: 'note',
}

/**
 * The refusal's per-field messages, on the form's fields — and the ones
 * naming a field the form doesn't have, listed apart, so a body the service
 * reads differently is plain to see.
 *
 * @param {Record<string, string> | undefined} fields
 */
function placeErrors(fields) {
  /** @type {Record<string, string>} */
  const mine = {}
  /** @type {string[]} */
  const other = []
  for (const [k, msg] of Object.entries(fields ?? {})) {
    const at = FIELD_OF[/** @type {keyof typeof FIELD_OF} */ (k.split('.')[0])]
    if (at && !mine[at]) mine[at] = msg
    else if (!at) other.push(`${k.replaceAll('_', ' ').replaceAll('.', ' ')}: ${String(msg).replace(/^./, (c) => c.toLowerCase())}`)
  }
  return { mine, other }
}

/**
 * Record a payout from a provider's statement: the provider, the payout id
 * the provider gave it, its date and amount, and which payments and refunds
 * it covers (from those no payout covers yet).
 *
 * @param {{ unsettled: any[], currency: string, today: string, onClose: () => void, onRecorded: (p: any) => void }} props
 */
function RecordPayout({ unsettled, currency, today, onClose, onRecorded }) {
  const [form, setForm] = useState({ provider: 'stripe', reference: '', date: today, amount: '', currency: currency || 'usd', note: '' })
  const [picked, setPicked] = useState(/** @type {string[]} */ ([]))
  const [errors, setErrors] = useState(/** @type {Record<string, string>} */ ({}))
  const [other, setOther] = useState(/** @type {string[]} */ ([]))
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const chosen = unsettled.filter((x) => picked.includes(itemId(x)))
  const ledgerNet = chosen.reduce((n, x) => n + (isRefund(x) ? -Math.abs(Number(x.amount_cents ?? 0)) : Number(x.amount_cents ?? 0)) - Math.abs(Number(x.processing_fee_cents ?? 0)), 0)
  const amount = parseAmount(form.amount)
  const set = (/** @type {Partial<typeof form>} */ patch) => setForm({ ...form, ...patch })
  const save = async () => {
    /** @type {Record<string, string>} */
    const local = {}
    if (!form.reference.trim()) local.reference = 'Enter the payout ID from the provider’s statement.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) local.date = 'Choose the day the payout arrived.'
    if (amount === null) local.amount = 'Enter the amount paid out, like 1,250.00.'
    setErrors(local)
    setOther([])
    setProblem('')
    if (Object.keys(local).length) return
    setBusy(true)
    const r = await api.recordPayout({
      provider: form.provider,
      provider_payout_id: form.reference.trim(),
      payout_date: form.date,
      amount_cents: amount,
      currency: form.currency.toLowerCase(),
      payment_ids: chosen.filter((x) => !isRefund(x)).map(itemId),
      refund_ids: chosen.filter(isRefund).map(itemId),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    })
    setBusy(false)
    if (r.ok) return onRecorded(r.data)
    const placed = placeErrors(r.fields)
    setErrors(placed.mine)
    setOther(placed.other)
    setProblem(Object.keys(placed.mine).length && !placed.other.length ? '' : r.error)
  }
  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title="Record a payout"
      description="Type it in from your payment provider’s payout statement. Nothing is sent to the provider."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? 'Recording…' : 'Record payout'}
          </Button>
        </>
      }
    >
      <form
        aria-label="Payout"
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {(problem || other.length > 0) && (
          <Notice tone="critical" title="The booking service didn’t record it">
            {problem && <p>{problem}</p>}
            {other.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {other.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            )}
          </Notice>
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Provider" required error={errors.provider ?? null}>
            <Select value={form.provider} onChange={(e) => set({ provider: e.target.value })}>
              {Object.entries(PROVIDERS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Payout ID" required hint="As the provider’s statement shows it, like po_1Q2b3C." error={errors.reference ?? null}>
            <Input value={form.reference} maxLength={128} onChange={(e) => set({ reference: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Payout date" required error={errors.date ?? null}>
            <Input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="Amount paid out" required hint="What landed in the bank, after the provider’s fees." error={errors.amount ?? null}>
            <MoneyInput currency={form.currency.toUpperCase()} value={form.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Currency" error={errors.currency ?? null}>
            <Select value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
              {[...new Set([form.currency, 'usd', 'eur', 'gbp', 'cad', 'aud', 'mxn'])].map((c) => (
                <option key={c} value={c}>
                  {c.toUpperCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note" error={errors.note ?? null}>
            <Input value={form.note} maxLength={255} onChange={(e) => set({ note: e.target.value })} placeholder="Optional" />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">What it covers</legend>
          {errors.items && <p className="mb-2 text-xs font-medium text-status-critical-fg">{errors.items}</p>}
          {unsettled.length ? (
            <>
              <label className="mb-2 flex items-center gap-2 text-[13px] text-ink-soft">
                <input type="checkbox" className="size-4 accent-accent" checked={picked.length === unsettled.length} onChange={(e) => setPicked(e.target.checked ? unsettled.map(itemId) : [])} />
                Every payment and refund listed ({num(unsettled.length)})
              </label>
              <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-2xl border border-line">
                {unsettled.map((x) => (
                  <li key={itemId(x)}>
                    <label className="flex items-center gap-3 px-3.5 py-2.5 text-[13px]">
                      <input type="checkbox" className="size-4 accent-accent" checked={picked.includes(itemId(x))} onChange={(e) => setPicked(e.target.checked ? [...picked, itemId(x)] : picked.filter((id) => id !== itemId(x)))} />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{field(x, ['reference', 'booking_reference', 'booking_id']) ?? 'A booking'}</span>
                        <span className="text-muted">
                          {' '}
                          · {isRefund(x) ? 'refund' : 'payment'} · {String(field(x, ['at', 'received_at', 'refunded_at']) ?? '').slice(0, 10)}
                          {x.provider_reference ? ` · ${x.provider_reference}` : ''}
                        </span>
                      </span>
                      <span className="tabular-nums">{$(isRefund(x) ? -Math.abs(Number(x.amount_cents ?? 0)) : x.amount_cents, x.currency ?? currency, true)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">
                {chosen.length ? `${count(chosen.length, 'item')} chosen · the ledger makes it ${$(ledgerNet, currency, true)}${amount !== null ? `, ${amount - ledgerNet ? `${$(amount - ledgerNet, currency, true)} from what was paid out` : 'the same as what was paid out'}` : ''}.` : 'Choose what the statement says this payout covered. A payment can be in one payout at most.'}
              </p>
            </>
          ) : (
            <p className="text-[13px] text-muted">No payment in the dates chosen is waiting for a payout. Change the dates on the report to find older ones, or record the payout without them.</p>
          )}
        </fieldset>
        {!CONNECTED && <p className="text-xs text-muted">On the sample workspace the payout is kept until the page reloads.</p>}
      </form>
    </Modal>
  )
}

/** @param {{ payout: any, onClose: () => void, onVoided: () => void }} props */
function VoidPayout({ payout, onClose, onVoided }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const f = figures(payout)
  const go = async () => {
    if (!reason.trim()) return setError('Say why it’s being voided — the reason stays on record.')
    setBusy(true)
    const r = await api.voidPayout(f.id, reason.trim())
    setBusy(false)
    if (!r.ok) return setError(r.fields?.reason ?? r.error)
    onVoided()
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Void this payout?"
      description={`${PROVIDERS[/** @type {keyof typeof PROVIDERS} */ (f.provider)] ?? f.provider} payout ${f.reference}`}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button variant="destructive" onClick={go} disabled={busy}>
            {busy ? 'Voiding…' : 'Void payout'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 text-[14px] text-ink-soft">
        <p>For a payout entered in error. It stays on record, marked voided, and the payments it covered can go into another payout. Nothing is sent to the provider.</p>
        <Field label="Why" required error={error || null}>
          <Textarea value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder="Typed the wrong payout ID" />
        </Field>
      </div>
    </Modal>
  )
}

/** @param {string} id @param {{ signal?: AbortSignal }} o */
const readPayout = (id, o) => api.payout(id, o)

/** @param {{ id: string, onClose: () => void }} props */
function PayoutDialog({ id, onClose }) {
  const report = useReport(readPayout, id)
  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title="Payout"
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <ReportState report={report} label="The payout">
        {(data) => <PayoutDetail data={data} />}
      </ReportState>
    </Modal>
  )
}

/** @param {{ data: any }} props */
function PayoutDetail({ data }) {
  const state = useWorkspace()
  const tz = state.workspace.timezone
  const p = data?.payout ?? data
  const f = figures(p)
  const cur = p.currency ?? null
  const items = listOf(data, ['items', 'transactions', 'payout_items'])
  const by = field(p, ['created_by', 'recorded_by'])
  return (
    <div className="grid gap-5 text-[13px]">
      <p className="text-ink-soft">
        {PROVIDERS[/** @type {keyof typeof PROVIDERS} */ (f.provider)] ?? f.provider} · payout {f.reference} · {dayText(f.date, tz)} · <StatusBadge status={statusWord(f.status)} />
      </p>
      {f.status === 'voided' && (
        <p className="rounded-xl bg-status-critical-bg px-4 py-3 text-status-critical-fg">
          Voided {p.voided_at ? dateTimeOf(p.voided_at, tz) : ''}
          {p.void_reason ? ` — ${p.void_reason}` : ''}
        </p>
      )}
      <dl className="grid grid-cols-4 gap-4 max-[600px]:grid-cols-2">
        {[
          ['Paid out', $(f.net, cur, true)],
          ['Ledger net', $(f.computed, cur, true)],
          ['Difference', $(f.difference, cur, true)],
          ['Fees on the ledger', $(f.fees, cur, true)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-[#f4f7fc] px-4 py-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-1 text-[17px] font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {(p.note || by || p.created_at) && (
        <p className="text-ink-soft">
          {p.note ? `${p.note} ` : ''}
          <span className="text-muted">
            Recorded{by ? ` by ${state.staff.find((u) => u.id === by)?.name ?? by}` : ''}
            {p.created_at ? ` · ${dateTimeOf(p.created_at, tz)}` : ''}
          </span>
        </p>
      )}
      <section>
        <h3 className="mb-2 font-display text-[15px] font-[550]">What it covers</h3>
        {items.length ? (
          <ul className="divide-y divide-line">
            {items.map((x, i) => (
              <li key={itemId(x) || i} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium">{field(x, ['reference', 'booking_reference', 'booking_id']) ?? 'A booking'}</span>
                  <span className="text-muted">
                    {' '}
                    · {isRefund(x) ? 'refund' : 'payment'} · {dateTimeOf(field(x, ['at', 'received_at', 'refunded_at']), tz)}
                  </span>
                </span>
                <span className="tabular-nums">{$(isRefund(x) ? -Math.abs(Number(x.amount_cents ?? 0)) : x.amount_cents, cur, true)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">No payments or refunds are attached to it.</p>
        )}
      </section>
    </div>
  )
}
