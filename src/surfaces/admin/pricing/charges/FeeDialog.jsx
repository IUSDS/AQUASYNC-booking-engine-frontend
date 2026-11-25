import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, ChoiceCards, Field, Input, MoneyInput, Select, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { money, parseAmount, toAmountInput } from '../../../../domain/money'
import { FEE_LINES, FEE_MODES, FEE_PER, TAX_TREATMENTS, feeValue } from '../../../../domain/charges'
import { saveFee, saveTax } from '../../../../api/charges'
import { CONNECTED, canStore } from '../../../../api/source'
import { ScopePicker } from './ScopePicker'

/**
 * Add or edit a fee rule (PRD Screen 16): fixed or a percentage; per booking,
 * person or hour; taxable or not; where it applies, and between which dates;
 * and whether it shows as a surcharge or a fee.
 *
 * Connected, a fee names one tour type or offering, keeps its scope and its
 * calculation once it's made, and has no surcharge line, trip-mode limit or
 * note (`canStore('chargeDetails')`).
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   fee: import('../../../../domain/charges').FeeRule | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function FeeDialog({ state, fee, onClose, onDone }) {
  const [f, setF] = useState(() => ({
    name: fee?.name ?? '',
    line: fee?.line ?? 'fee',
    calc: fee?.calc ?? 'fixed',
    percent: fee?.percent ? String(fee.percent) : '',
    amount: fee?.amount ? toAmountInput(fee.amount) : '',
    per: fee?.per ?? 'booking',
    taxable: fee?.taxable ?? true,
    scope: fee?.scope ?? /** @type {import('../../../../domain/charges').RuleScope} */ ({ kind: 'company' }),
    mode: fee?.mode ?? 'any',
    validFrom: fee?.validFrom ?? '',
    validTo: fee?.validTo ?? '',
    note: fee?.note ?? '',
  }))
  const [openedAt] = useState(fee?.updatedAt ?? null)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const details = canStore('chargeDetails')
  const set = (/** @type {Partial<typeof f>} */ patch) => {
    setF({ ...f, ...patch })
    setError(null)
  }
  const input = {
    ...f,
    line: /** @type {'surcharge'|'fee'} */ (f.line),
    calc: /** @type {'percent'|'fixed'} */ (f.calc),
    per: /** @type {'booking'|'person'|'hour'} */ (f.calc === 'percent' ? 'booking' : f.per),
    mode: /** @type {'any'|'exclusive'|'shared'} */ (f.mode),
    percent: f.percent.trim() ? Number(f.percent) : null,
    amount: f.amount.trim() ? money(parseAmount(f.amount) ?? -1) : null,
    validFrom: f.validFrom || null,
    validTo: f.validTo || null,
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveFee(fee?.id ?? null, input, openedAt)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(fee ? `${f.name.trim()} saved` : `${f.name.trim()} added`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={fee ? `Edit ${fee.name}` : 'Add a fee'}
      description="Applies to new prices from the moment it’s saved. Bookings already made keep their lines."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="fee" disabled={busy}>
            {fee ? 'Save fee' : 'Add fee'}
          </Button>
        </>
      }
    >
      <form id="fee" onSubmit={submit} className="grid gap-5">
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Name" required hint="As it reads on the price breakdown.">
            <Input value={f.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          {details && (
            <Field label="Shows as">
              <Select value={f.line} onChange={(e) => set({ line: /** @type {'surcharge'|'fee'} */ (e.target.value) })}>
                {Object.entries(FEE_LINES).map(([value, l]) => (
                  <option key={value} value={value}>
                    {l.label} — {l.description.split('.')[0].toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        {fee && CONNECTED ? (
          <p className="text-[13px] text-muted">
            {f.calc === 'percent' ? 'A percentage' : 'A fixed amount'} — a fee can’t switch between the two once it’s made.
          </p>
        ) : (
          <ChoiceCards
            legend="Amount"
            name="calc"
            columns={2}
            value={f.calc}
            onChange={(calc) => set({ calc: /** @type {'percent'|'fixed'} */ (calc) })}
            options={[
              { value: 'fixed', label: 'A fixed amount', description: 'Per booking, per guest or per hour on the water.' },
              { value: 'percent', label: 'A percentage', description: 'Of everything listed above it — the charter, add-ons and surcharges.' },
            ]}
          />
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {f.calc === 'percent' ? (
            <Field label="Percent" required>
              <Input type="number" inputMode="decimal" min={0} step="0.1" value={f.percent} onChange={(e) => set({ percent: e.target.value })} />
            </Field>
          ) : (
            <>
              <Field label="Amount" required>
                <MoneyInput value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
              </Field>
              <Field label="Charged">
                <Select value={f.per} onChange={(e) => set({ per: /** @type {'booking'|'person'|'hour'} */ (e.target.value) })}>
                  {Object.entries(FEE_PER).map(([value, p]) => (
                    <option key={value} value={value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
          )}
        </div>
        <Checkbox label="Taxable" description="Sales tax is worked out on it, where a tax applies to fees." checked={f.taxable} onChange={(e) => set({ taxable: e.target.checked })} />
        <ScopePicker
          state={state}
          value={f.scope}
          onChange={(scope) => set({ scope })}
          single={!details}
          locked={fee && CONNECTED ? 'A fee’s scope can’t change once it’s made — pause it and add another.' : null}
        />
        {details && (
          <Field label="Trips">
            <Select value={f.mode} onChange={(e) => set({ mode: /** @type {'any'|'exclusive'|'shared'} */ (e.target.value) })}>
              {Object.entries(FEE_MODES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <DateWindow from={f.validFrom} to={f.validTo} onChange={(patch) => set(patch)} what="departures" />
        {details && (
          <Field label="Note for staff">
            <Textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        )}
        <p className="text-xs text-muted">
          Reads as <span className="font-medium text-ink-soft">{f.name.trim() || 'This fee'} · {input.calc === 'percent' ? (input.percent ? `${input.percent}%` : '—') : input.amount && input.amount.amount_cents > 0 ? feeValue(input) : '—'}</span>
        </p>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * Add or edit a tax rule (PRD Screen 16): rate and jurisdiction, added on
 * top or already in the prices, what it applies to, whether it's charged on
 * the taxes before it, where it applies and between which dates.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   tax: import('../../../../domain/charges').TaxRule | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function TaxDialog({ state, tax, onClose, onDone }) {
  const [f, setF] = useState(() => ({
    name: tax?.name ?? '',
    jurisdiction: tax?.jurisdiction ?? '',
    percent: tax ? String(tax.percent) : '',
    treatment: tax?.treatment ?? 'additive',
    appliesTo: { charter: true, addons: true, fees: true, gratuity: false, ...tax?.appliesTo },
    compound: tax?.compound ?? false,
    scope: tax?.scope ?? /** @type {import('../../../../domain/charges').RuleScope} */ ({ kind: 'company' }),
    validFrom: tax?.validFrom ?? '',
    validTo: tax?.validTo ?? '',
  }))
  const [openedAt] = useState(tax?.updatedAt ?? null)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const set = (/** @type {Partial<typeof f>} */ patch) => {
    setF({ ...f, ...patch })
    setError(null)
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveTax(
      tax?.id ?? null,
      { ...f, treatment: /** @type {'additive'|'inclusive'} */ (f.treatment), percent: Number(f.percent), validFrom: f.validFrom || null, validTo: f.validTo || null },
      openedAt,
    )
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(tax ? `${f.name.trim()} saved` : `${f.name.trim()} added`)
  }
  const on = (/** @type {'charter'|'addons'|'fees'|'gratuity'} */ k, /** @type {boolean} */ v) => set({ appliesTo: { ...f.appliesTo, [k]: v } })

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={tax ? `Edit ${tax.name}` : 'Add a tax'}
      description="Applies to new prices from the moment it’s saved. Taxes are worked out after discounts."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="tax" disabled={busy}>
            {tax ? 'Save tax' : 'Add tax'}
          </Button>
        </>
      }
    >
      <form id="tax" onSubmit={submit} className="grid gap-5">
        <div className="grid grid-cols-3 gap-4 max-[700px]:grid-cols-1">
          <Field label="Name" required>
            <Input value={f.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Jurisdiction" hint="Optional — the authority that levies it.">
            <Input value={f.jurisdiction} placeholder="State of Florida" onChange={(e) => set({ jurisdiction: e.target.value })} />
          </Field>
          <Field label="Rate · percent" required>
            <Input type="number" inputMode="decimal" min={0} step="0.01" value={f.percent} onChange={(e) => set({ percent: e.target.value })} />
          </Field>
        </div>
        <ChoiceCards
          legend="In prices"
          name="treatment"
          columns={2}
          value={f.treatment}
          onChange={(treatment) => set({ treatment: /** @type {'additive'|'inclusive'} */ (treatment) })}
          options={Object.entries(TAX_TREATMENTS).map(([value, t]) => ({ value, label: t.label, description: t.description }))}
        />
        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">Applies to</legend>
          <div className="grid grid-cols-2 gap-2.5 max-[700px]:grid-cols-1">
            <Checkbox label="The charter" description="Base rate, rate-card rules, custom lines — after discounts." checked={f.appliesTo.charter} onChange={(e) => on('charter', e.target.checked)} />
            <Checkbox label="Add-ons" description="Picnics, paddleboards, photographers." checked={f.appliesTo.addons} onChange={(e) => on('addons', e.target.checked)} />
            <Checkbox label="Taxable fees" description="Fees and surcharges marked taxable." checked={f.appliesTo.fees} onChange={(e) => on('fees', e.target.checked)} />
            <Checkbox label="Crew gratuity" description="Where the jurisdiction taxes tips added to the bill." checked={Boolean(f.appliesTo.gratuity)} onChange={(e) => on('gratuity', e.target.checked)} />
          </div>
        </fieldset>
        <Checkbox
          label="Compound — charged on the taxes before it too"
          description="Rare. Leave off unless the jurisdiction taxes the tax."
          checked={f.compound}
          onChange={(e) => set({ compound: e.target.checked })}
        />
        <ScopePicker
          state={state}
          value={f.scope}
          onChange={(scope) => set({ scope })}
          single
          kinds={['company', 'experience', 'offering']}
          locked={tax && CONNECTED ? 'A tax’s scope can’t change once it’s made — pause it and add another.' : null}
        />
        <DateWindow from={f.validFrom} to={f.validTo} onChange={(patch) => set(patch)} what="departures" />
        {!CONNECTED && <p className="text-xs text-muted">Sample assumptions for this workspace only — confirm rates and what they apply to with your accountant.</p>}
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * The dates a fee or tax is charged on — either end optional.
 *
 * @param {{ from: string, to: string, onChange: (patch: { validFrom?: string, validTo?: string }) => void, what: string }} props
 */
function DateWindow({ from, to, onChange, what }) {
  return (
    <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
      <Field label="From" hint={`Blank: ${what} on any date.`}>
        <Input type="date" value={from} onChange={(e) => onChange({ validFrom: e.target.value })} />
      </Field>
      <Field label="Until" hint="Blank: until it’s paused.">
        <Input type="date" value={to} min={from || undefined} onChange={(e) => onChange({ validTo: e.target.value })} />
      </Field>
    </div>
  )
}
