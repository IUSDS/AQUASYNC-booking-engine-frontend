import { useState } from 'react'
import * as api from '../../../api/reports'
import { CONNECTED } from '../../../api/source'
import { PAYOUT_STATUSES, PROVIDERS } from '../../../domain/reports'
import { parseAmount } from '../../../domain/money'
import { addDays, formatCalendarDate, localDate, zonedInstant } from '../../../domain/time'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { Button } from '../../../ui/Button'
import { Field, Input, MoneyInput, Select } from '../../../ui/Field'
import { Modal } from '../../../ui/Modal'
import { Notice } from '../../../ui/Notice'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { $, count, csv$, dateTimeOf, fileName, num, rangeText, statusWord, zoneNote } from './format'
import { Pager, ReportState, ScopeLine, Section, Tiles } from './parts'
import { usePrimaryExport, usePrimaryReport } from './primaryExport'
import { useExport } from './exporting'
import { useReport } from './useReport'
import { pagingOf, reportQuery } from './views'

/**
 * Payouts (`GET /payouts`): the money a payment provider actually paid out,
 * beside what the ledger says its payments, refunds and fees come to, and
 * the difference. Only payouts on record are reported, each with the
 * provider's own payout id; what no payout covers is given as totals.
 *
 * No payment provider is connected, so nothing arrives on its own: staff
 * record each payout from the provider's statement (`POST /v2/admin/payouts`)
 * and void one entered in error (`POST /v2/admin/payouts/{id}/void`), which
 * takes it off the report. The booking filters don't apply here.
 *
 * In the URL: `provider`, `pstatus` (paid | pending | failed), `pgroup` (day |
 * month), `page`.
 *
 * @param {import('./PerformanceTab').TabProps & { pills: import('react').ReactNode }} props
 */
export function PayoutsView({ filters, today, reset, update, params, pills }) {
  const state = useWorkspace()
  const toast = useToast()
  const paging = pagingOf(params)
  const provider = params.get('provider') ?? ''
  const status = (params.get('pstatus') ?? '') in PAYOUT_STATUSES ? /** @type {string} */ (params.get('pstatus')) : ''
  const group = params.get('pgroup') === 'day' || params.get('pgroup') === 'month' ? /** @type {string} */ (params.get('pgroup')) : ''
  const base = { ...reportQuery('payouts', filters, today, 'currency'), ...(provider ? { provider } : {}), ...(status ? { status } : {}), ...(group ? { group_by: group } : {}) }
  const report = useReport(api.payouts, { ...base, ...paging.query })
  usePrimaryReport('payouts', base)
  const [recording, setRecording] = useState(false)
  const [voiding, setVoiding] = useState(/** @type {any} */ (null))
  const [viewing, setViewing] = useState(/** @type {string | null} */ (null))
  const data = /** @type {any} */ (report.data)
  const tz = data?.timezone ?? state.workspace.timezone
  // False until the booking service's database has been given the payout tables.
  const kept = data?.payout_records_available !== false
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
      <Field label="Status" className="min-w-[160px] flex-1">
        <Select value={status} onChange={(e) => update({ pstatus: e.target.value })}>
          <option value="">Every status</option>
          {Object.entries(PAYOUT_STATUSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Show" className="min-w-[160px] flex-1">
        <Select value={group} onChange={(e) => update({ pgroup: e.target.value })}>
          <option value="">Each payout</option>
          <option value="day">By day</option>
          <option value="month">By month</option>
        </Select>
      </Field>
      {kept && (
        <Button variant="primary" onClick={() => setRecording(true)}>
          Record a payout
        </Button>
      )}
    </div>
  )
  return (
    <>
      {pills}
      {kept ? (
        <Notice tone="info" title="Payouts are typed in from your provider’s statements" className="mb-5">
          No payment provider is connected to the booking service yet, so payouts don’t arrive by themselves. Record each one here from the provider’s payout report, with the payout ID the provider gave it — the console never makes one up. The ledger then shows what each payout covered and how far it differs.
        </Notice>
      ) : (
        <Notice tone="warning" title="Payouts can’t be recorded yet" className="mb-5">
          The booking service isn’t set up to keep payouts. Until it is, this report shows only what has been taken and refunded.
        </Notice>
      )}
      <ReportState report={report} label="Payouts">
        {(d) => <Payouts data={d} query={base} paging={paging} controls={controls} update={update} reset={reset} onView={setViewing} onVoid={setVoiding} />}
      </ReportState>
      {recording && (
        <RecordPayout
          currency={data?.currency ?? 'usd'}
          tz={tz}
          today={today}
          onClose={() => setRecording(false)}
          onRecorded={(p) => {
            setRecording(false)
            report.retry()
            toast(`Payout ${p?.provider_payout_id ?? ''} recorded.`)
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
      {viewing && <PayoutDialog id={viewing} tz={tz} onClose={() => setViewing(null)} />}
    </>
  )
}

/** @param {string | null | undefined} p */
const providerName = (p) => PROVIDERS[/** @type {keyof typeof PROVIDERS} */ (p ?? '')] ?? (p ? statusWord(p) : 'Provider')

/** @param {string} s */
const payoutStatus = (s) => PAYOUT_STATUSES[/** @type {keyof typeof PAYOUT_STATUSES} */ (s)] ?? statusWord(s)

/** The day a payout was made, on the company's calendar. @param {any} p */
const payoutDay = (p) => (p.payout_date_local ? formatCalendarDate(String(p.payout_date_local).slice(0, 10), 'medium') : '—')

/**
 * The booking a payment or refund is on, by the reference staff know it by.
 * The service sends only the booking's own id, which the console keeps beside
 * the reference once its bookings have loaded.
 *
 * @param {import('../../../api/store').WorkspaceState} state
 * @param {{ booking_id: string }} x
 */
const bookingOf = (state, x) => state.bookings.find((b) => b.id === x.booking_id || /** @type {any} */ (b).api?.id === x.booking_id)?.id ?? 'A booking'

/** The figures a payout, a day or month of them, and the totals all carry, in the order they're shown. Refunds and fees are negative. */
const FIGURES = /** @type {const} */ ([
  ['gross_payment_cents', 'Payments'],
  ['refund_cents', 'Refunds'],
  ['tax_paid_cents', 'Tax paid'],
  ['processing_fees_cents', 'Fees'],
  ['computed_net_cents', 'Ledger net'],
  ['net_payout_cents', 'Net payout'],
  ['difference_cents', 'Difference'],
])

/** A row's figures. @param {{ row: any, currency: string | null, strong?: boolean }} props */
function FigureCells({ row, currency, strong = false }) {
  return FIGURES.map(([k]) => {
    const v = row[k] ?? 0
    if (k === 'difference_cents') {
      return (
        <Td key={k} align="right" className={`whitespace-nowrap tabular-nums ${v ? 'font-semibold text-status-warning-fg' : 'text-muted'}`}>
          {v ? $(v, currency, true) : 'None'}
        </Td>
      )
    }
    return (
      <Td key={k} align="right" className={`whitespace-nowrap tabular-nums ${strong || k === 'net_payout_cents' ? 'font-semibold' : ''}`}>
        {$(v, currency, true)}
      </Td>
    )
  })
}

const FigureHeads = () =>
  FIGURES.map(([k, h]) => (
    <Th key={k} align="right">
      {h}
    </Th>
  ))

/**
 * @param {{ data: any, query: Record<string, unknown>, paging: import('./views').Paging, controls: import('react').ReactNode, update: (patch: Record<string, string>) => void, reset: () => void, onView: (id: string) => void, onVoid: (p: any) => void }} props
 */
function Payouts({ data, query, paging, controls, update, reset, onView, onVoid }) {
  const exporter = useExport()
  const cur = data.currency
  const grouped = data.group_by === 'day' || data.group_by === 'month'
  // Each payout or, by day or month, each period — the service sends both under this name.
  const rows = /** @type {any[]} */ (data.payouts ?? [])
  const s = data.summary ?? {}
  const open = data.unsettled ?? {}
  const openCount = (open.payment_count ?? 0) + (open.refund_count ?? 0)
  const kept = data.payout_records_available !== false
  // The service counts only paid payouts in the net and the difference, and every payout in the rest.
  const paid = s.by_status?.paid?.count ?? s.payout_count ?? 0
  const waiting = (s.payout_count ?? 0) - paid
  const figures = (/** @type {any} */ r) => FIGURES.map(([k]) => csv$(r[k]))
  const heads = FIGURES.map(([, h]) => h)
  const exportIt = () =>
    exporter(api.payouts, query, fileName('payouts', data.from, data.to), () =>
      grouped
        ? [['Period', 'Payouts', ...heads], ...rows.map((b) => [b.label, b.payout_count, ...figures(b)]), ['Total', s.payout_count, ...figures(s)]]
        : [['Payout date', 'Provider', 'Payout ID', 'Status', ...heads], ...rows.map((p) => [String(p.payout_date_local ?? '').slice(0, 10), providerName(p.provider), p.payout_id, payoutStatus(p.status), ...figures(p)]), ['Total', '', '', '', ...figures(s)]],
    )
  usePrimaryExport(exportIt)
  return (
    <>
      <ScopeLine onReset={reset}>
        {rangeText(data.from, data.to)} · by payout date{zoneNote(data)} · <strong className="font-semibold">{count(s.payout_count, 'payout')}</strong>
      </ScopeLine>
      <Tiles
        items={[
          { label: 'Paid out', value: $(s.net_payout_cents, cur), hint: waiting ? `${num(paid)} of ${count(s.payout_count, 'payout')} on record` : `${count(s.payout_count, 'payout')} on record` },
          { label: 'Ledger says', value: $(s.computed_net_cents, cur), hint: `${$(s.gross_payment_cents, cur)} in · ${$(Math.abs(s.refund_cents ?? 0), cur)} refunded · ${$(Math.abs(s.processing_fees_cents ?? 0), cur)} fees` },
          { label: 'Difference', value: $(s.difference_cents, cur), hint: 'Paid out less the ledger — often fees the ledger doesn’t know' },
          { label: 'Not in a payout yet', value: $(open.net_cents, cur), hint: `${count(open.payment_count, 'payment')}${open.refund_count ? ` and ${count(open.refund_count, 'refund')}` : ''} in these dates` },
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <Section title={grouped ? `Payouts by ${data.group_by}` : 'Payouts'} sub="What each payout covered on the ledger, beside what the provider actually paid" onExport={exportIt} bodyClassName="p-0">
          <div className="px-[25px] pt-[22px] max-[600px]:px-4">{controls}</div>
          {!rows.length ? (
            <p className="px-[25px] pb-8 text-center text-[13px] text-muted">No payouts on record in these dates.{kept ? ' Record one from your provider’s statement.' : ''}</p>
          ) : grouped ? (
            <Table label="Payouts by period">
              <thead>
                <tr>
                  <Th>{data.group_by === 'day' ? 'Day' : 'Month'}</Th>
                  <Th align="right">Payouts</Th>
                  <FigureHeads />
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.bucket}>
                    <Td className="whitespace-nowrap">{b.label}</Td>
                    <Td align="right" className="tabular-nums">
                      {num(b.payout_count)}
                    </Td>
                    <FigureCells row={b} currency={cur} />
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <Table label="Payouts">
              <thead>
                <tr>
                  <Th>Payout</Th>
                  <FigureHeads />
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-[#f4f7fc]">
                  <Td className="font-semibold">Totals</Td>
                  <FigureCells row={s} currency={cur} strong />
                  <Td />
                </tr>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <Td className="min-w-[190px]">
                      <span className="font-medium">{payoutDay(p)}</span>
                      <CellSub>
                        {providerName(p.provider)} · {p.payout_id}
                      </CellSub>
                      {!p.has_items && <CellSub>No payments chosen</CellSub>}
                      {p.status !== 'paid' && <StatusBadge status={payoutStatus(p.status)} className="mt-1.5" />}
                    </Td>
                    <FigureCells row={p} currency={cur} />
                    <Td align="right">
                      <div className="flex justify-end gap-2">
                        <Button size="small" onClick={() => onView(p.id)}>
                          View
                        </Button>
                        <Button size="small" variant="danger" onClick={() => onVoid(p)}>
                          Void
                        </Button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Pager label="Payouts" pagination={data.pagination} shown={rows.length} paging={paging} onChange={update} />
          <p className="px-[25px] py-4 text-xs leading-relaxed text-muted max-[600px]:px-4">
            Ledger net is what the payout’s payments, refunds and fees come to in the booking service; net payout is what the provider’s statement says it paid; the difference is the second less the first. Refunds and fees are negative. A payment can be in one payout at most. Voiding a payout takes it off this report and frees its payments for another.{waiting > 0 ? ' The totals count only paid payouts in net payout and the difference, so a pending or failed one leaves them out of step with ledger net.' : ''}
          </p>
        </Section>

        <Section title="Not in a payout yet" sub="Payments and refunds in these dates that no recorded payout covers — cash and transfers included">
          {openCount ? (
            <dl aria-label="Unsettled totals" className="grid grid-cols-4 gap-3 max-[900px]:grid-cols-2">
              {[
                [count(open.payment_count, 'payment'), open.gross_payment_cents],
                [count(open.refund_count, 'refund'), open.refund_cents],
                ['Fees', open.processing_fees_cents],
                ['Net', open.net_cents],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-2xl bg-[#f4f7fc] px-3.5 py-3">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="mt-1 text-[15px] font-semibold tabular-nums">{$(Number(v ?? 0), cur, true)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-center text-[13px] text-muted">{kept ? 'Every payment and refund in these dates is in a payout.' : 'No payment or refund in these dates.'}</p>
          )}
        </Section>
      </div>
    </>
  )
}

/** Where a refusal can point, and the form field that answers it. */
const FIELD_OF = { provider: 'provider', provider_payout_id: 'reference', payout_date: 'date', amount_cents: 'amount', currency: 'currency', payment_ids: 'items', note: 'note' }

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

/** How far back the payments offered for a payout go. Providers pay out within days of taking a card. */
const DAYS_BACK = 14

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Record a payout from a provider's statement: the provider, the payout id
 * the provider gave it, its date and amount, and which payments it covers.
 *
 * The service has no list of what isn't in a payout yet, so the payments
 * offered are every one it took in the two weeks up to the payout
 * (`GET /v2/payments`). One that's in a payout already is refused on saving,
 * by id, and marked here. It has no list of refunds at all.
 *
 * @param {{ currency: string, tz: string, today: string, onClose: () => void, onRecorded: (p: any) => void }} props
 */
function RecordPayout({ currency, tz, today, onClose, onRecorded }) {
  const state = useWorkspace()
  const [form, setForm] = useState({ provider: 'stripe', reference: '', date: today, amount: '', currency: currency || 'usd', note: '' })
  const [picked, setPicked] = useState(/** @type {string[]} */ ([]))
  const [taken, setTaken] = useState(/** @type {string[]} */ ([]))
  const [errors, setErrors] = useState(/** @type {Record<string, string>} */ ({}))
  const [other, setOther] = useState(/** @type {string[]} */ ([]))
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const dated = DATE.test(form.date)
  const listed = useReport(api.paymentsIn, dated ? { date_from: zonedInstant(addDays(form.date, -DAYS_BACK), '00:00', tz), date_to: zonedInstant(addDays(form.date, 1), '00:00', tz) } : null)
  const found = /** @type {any[]} */ (/** @type {any} */ (listed.data)?.payments ?? [])
  // A payout is in one currency, and so is everything in it.
  const payments = found.filter((x) => String(x.currency).toLowerCase() === form.currency)
  const chosen = payments.filter((x) => picked.includes(x.id) && !taken.includes(x.id))
  const ledgerNet = chosen.reduce((n, x) => n + Number(x.amount_cents ?? 0) - Number(x.processing_fee_cents ?? 0), 0)
  const amount = parseAmount(form.amount)
  const gap = amount === null ? 0 : amount - ledgerNet
  const set = (/** @type {Partial<typeof form>} */ patch) => setForm({ ...form, ...patch })
  const save = async () => {
    /** @type {Record<string, string>} */
    const local = {}
    if (!form.reference.trim()) local.reference = 'Enter the payout ID from the provider’s statement.'
    if (!dated) local.date = 'Choose the day the payout arrived.'
    if (amount === null) local.amount = 'Enter the amount paid out, like 1,250.00.'
    setErrors(local)
    setOther([])
    setProblem('')
    if (Object.keys(local).length || amount === null) return
    setBusy(true)
    const r = await api.recordPayout({
      provider: form.provider,
      provider_payout_id: form.reference.trim(),
      // The service wants an instant. Midday keeps it on the day typed in.
      payout_date: zonedInstant(form.date, '12:00', tz),
      amount_cents: amount,
      currency: form.currency,
      payment_ids: chosen.map((x) => x.id),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    })
    setBusy(false)
    if (r.ok) return onRecorded(r.data)
    if (r.code === 'PAYOUT_CONFLICT') {
      const items = /** @type {{ id: string }[]} */ (r.problem?.items ?? [])
      if (!items.length) return setErrors({ reference: 'This payout ID is on record already. A voided payout keeps its ID too.' })
      setTaken([...taken, ...items.map((x) => x.id)])
      return setErrors({ items: `${items.length === 1 ? 'One payment you chose is' : `${items.length} payments you chose are`} in another payout, and no longer ticked. Check the rest, then record it again.` })
    }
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
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">Payments it covers</legend>
          {errors.items && (
            <p role="alert" className="mb-2 text-xs font-medium text-status-critical-fg">
              {errors.items}
            </p>
          )}
          {listed.error ? (
            <p className="text-[13px] text-muted">The payments didn’t load. {listed.error} You can record the payout without choosing any.</p>
          ) : listed.loading && !listed.data ? (
            <p className="text-[13px] text-muted">Loading payments…</p>
          ) : payments.length ? (
            <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-2xl border border-line">
              {payments.map((x) => {
                const gone = taken.includes(x.id)
                return (
                  <li key={x.id}>
                    <label className={`flex items-center gap-3 px-3.5 py-2.5 text-[13px] ${gone ? 'text-muted' : ''}`}>
                      <input type="checkbox" className="size-4 accent-accent" disabled={gone} checked={!gone && picked.includes(x.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, x.id] : picked.filter((id) => id !== x.id))} />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{bookingOf(state, x)}</span>
                        <span className="text-muted">
                          {' '}
                          · {dateTimeOf(x.received_at, tz)} · {statusWord(x.method ?? 'payment')}
                          {x.reference ? ` · ${x.reference}` : ''}
                          {gone ? ' · in another payout' : ''}
                        </span>
                      </span>
                      <span className="tabular-nums">{$(x.amount_cents, x.currency, true)}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">No payment came in during the two weeks up to the payout date. You can record the payout without any.</p>
          )}
          {chosen.length > 0 && (
            <p className="mt-2 text-xs text-ink-soft">
              {count(chosen.length, 'payment')} chosen · the ledger makes it {$(ledgerNet, form.currency, true)}
              {amount === null ? '' : gap ? `, ${$(gap, form.currency, true)} from what was paid out` : ', the same as what was paid out'}.
            </p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted">
            These are the payments from the two weeks up to the payout date{found.length >= api.PAYMENTS_LISTED ? ` (the latest ${num(api.PAYMENTS_LISTED)})` : ''}. The booking service doesn’t say which are in a payout already, but refuses those when you record this one. Refunds can’t be chosen here, so one the provider took off shows as a difference. If you choose no payments, the whole amount does.
          </p>
        </fieldset>
        {!CONNECTED && <p className="text-xs text-muted">On the sample workspace the payout is kept until the page reloads.</p>}
      </form>
    </Modal>
  )
}

/** @param {{ payout: any, onClose: () => void, onVoided: () => void }} props */
function VoidPayout({ payout, onClose, onVoided }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    const r = await api.voidPayout(payout.id)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onVoided()
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Void this payout?"
      description={`${providerName(payout.provider)} payout ${payout.payout_id}`}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button variant="destructive" onClick={go} disabled={busy}>
            {busy ? 'Voiding…' : 'Void payout'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 text-[14px] text-ink-soft">
        <p>For a payout entered in error. It comes off this report, and the payments it covered can go into another payout. Nothing is sent to the provider.</p>
        <p>The booking service keeps the payout ID, so {payout.payout_id} can’t be recorded again afterwards. Voiding can’t be undone.</p>
        {error && (
          <p role="alert" className="text-xs font-medium text-status-critical-fg">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}

/** @param {string} id @param {{ signal?: AbortSignal }} o */
const readPayout = (id, o) => api.payout(id, o)

/** @param {{ id: string, tz: string, onClose: () => void }} props */
function PayoutDialog({ id, tz, onClose }) {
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
        {(data) => <PayoutDetail data={data} tz={tz} />}
      </ReportState>
    </Modal>
  )
}

/**
 * One payout and what it covers. The service sends the payments and refunds
 * but not what they come to, so that is added up here: both lists' amounts
 * and fees are positive, and fees always come off.
 *
 * @param {{ data: any, tz: string }} props
 */
function PayoutDetail({ data: p, tz }) {
  const state = useWorkspace()
  const cur = p.currency ?? null
  const pays = /** @type {any[]} */ (p.payments ?? [])
  const backs = /** @type {any[]} */ (p.refunds ?? [])
  const sum = (/** @type {any[]} */ xs, /** @type {string} */ k) => xs.reduce((n, x) => n + Number(x[k] ?? 0), 0)
  const fees = -(sum(pays, 'processing_fee_cents') + sum(backs, 'processing_fee_cents'))
  const ledgerNet = sum(pays, 'amount_cents') - sum(backs, 'amount_cents') + fees
  const items = [...pays.map((x) => ({ ...x, back: false })), ...backs.map((x) => ({ ...x, back: true }))]
  return (
    <div className="grid gap-5 text-[13px]">
      <p className="text-ink-soft">
        {providerName(p.provider)} · payout {p.provider_payout_id} · {p.payout_date ? formatCalendarDate(localDate(p.payout_date, tz), 'medium') : '—'} · <StatusBadge status={payoutStatus(p.status)} />
      </p>
      <dl className="grid grid-cols-4 gap-4 max-[600px]:grid-cols-2">
        {[
          ['Paid out', p.amount_cents],
          ['Ledger net', ledgerNet],
          ['Difference', p.amount_cents - ledgerNet],
          ['Fees on the ledger', fees],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-[#f4f7fc] px-4 py-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-1 text-[17px] font-semibold tabular-nums">{$(v, cur, true)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-ink-soft">
        {p.note ? `${p.note} ` : ''}
        <span className="text-muted">
          Recorded{p.recorded_by ? ` by ${state.staff.find((u) => u.id === p.recorded_by)?.name ?? p.recorded_by}` : ''}
          {p.created_at ? ` · ${dateTimeOf(p.created_at, tz)}` : ''}
        </span>
      </p>
      <section>
        <h3 className="mb-2 font-display text-[15px] font-[550]">What it covers</h3>
        {items.length ? (
          <ul className="divide-y divide-line">
            {items.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium">{bookingOf(state, x)}</span>
                  <span className="text-muted">
                    {' '}
                    · {x.back ? 'refund' : 'payment'} · {dateTimeOf(x.at, tz)}
                  </span>
                </span>
                <span className="tabular-nums">{$(x.back ? -x.amount_cents : x.amount_cents, cur, true)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">No payments were chosen for it, so the whole amount shows as a difference.</p>
        )}
      </section>
    </div>
  )
}
