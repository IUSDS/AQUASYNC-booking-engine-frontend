import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Checkbox, ChoiceCards, Field, Input, MoneyInput, Textarea } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { DayPicker } from '../../../../ui/DayPicker'
import { money, parseAmount, toAmountInput } from '../../../../domain/money'
import { discountConditions, discountValue } from '../../../../domain/charges'
import { saveDiscount } from '../../../../api/charges'
import { CONNECTED, canStore } from '../../../../api/source'
import { ScopePicker } from './ScopePicker'

/**
 * Add or edit a discount (PRD Screen 16): a code or automatic, a percentage
 * or an amount, when it can be used, on which departures, how many times, and
 * whether it combines with others.
 *
 * Connected, a discount is limited by dates, uses and tour types only
 * (`canStore('discountConditions')`); its first day is optional; and it keeps
 * its calculation once it's made, as a coded one keeps its code.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   discount: import('../../../../domain/charges').Discount | null,
 *   uses: number,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function DiscountDialog({ state, discount: d, uses, onClose, onDone }) {
  const today = state.workspace.today
  const [f, setF] = useState(() => ({
    how: d ? (d.code ? 'code' : 'automatic') : 'code',
    code: d?.code ?? '',
    name: d?.name ?? '',
    calc: d?.calc ?? 'percent',
    percent: d?.percent ? String(d.percent) : '10',
    amount: d?.amount ? toAmountInput(d.amount) : '',
    validFrom: d ? (d.validFrom ?? '') : today,
    validTo: d?.validTo ?? '',
    useDays: Boolean(d?.days),
    days: d?.days ?? [1, 2, 3, 4],
    minLeadDays: d?.minLeadDays ? String(d.minLeadDays) : '',
    usageLimit: d?.usageLimit ? String(d.usageLimit) : '',
    perCustomerLimit: d?.perCustomerLimit ? String(d.perCustomerLimit) : '',
    scope: d?.scope ?? /** @type {import('../../../../domain/charges').RuleScope} */ ({ kind: 'company' }),
    stacks: d?.stacks ?? false,
    note: d?.note ?? '',
  }))
  const [openedAt] = useState(d?.updatedAt ?? null)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const conditions = canStore('discountConditions')
  const set = (/** @type {Partial<typeof f>} */ patch) => {
    setF({ ...f, ...patch })
    setError(null)
  }
  const num = (/** @type {string} */ t) => (t.trim() === '' ? null : Number(t))
  const input = {
    code: f.how === 'code' ? f.code.trim().toUpperCase() : null,
    name: f.name,
    calc: /** @type {'percent'|'fixed'} */ (f.calc),
    percent: f.calc === 'percent' ? num(f.percent) : null,
    amount: f.calc === 'fixed' && f.amount.trim() ? money(parseAmount(f.amount) ?? -1) : null,
    validFrom: f.validFrom || null,
    validTo: f.validTo || null,
    days: f.useDays ? f.days : null,
    minLeadDays: num(f.minLeadDays),
    usageLimit: num(f.usageLimit),
    perCustomerLimit: num(f.perCustomerLimit),
    scope: f.scope,
    stacks: f.stacks,
    note: f.note,
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveDiscount(d?.id ?? null, input, openedAt)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(d ? `${input.code ?? f.name.trim()} saved` : `${input.code ?? f.name.trim()} created`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={d ? `Edit ${d.code ?? d.name}` : 'Create a discount'}
      description={d && uses ? `Used ${uses} time${uses === 1 ? '' : 's'}. Changes apply to the next booking that uses it.` : 'Applies to new prices once it’s saved.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="discount" disabled={busy}>
            {d ? 'Save discount' : 'Create discount'}
          </Button>
        </>
      }
    >
      <form id="discount" onSubmit={submit} className="grid gap-5">
        {d?.code && CONNECTED ? (
          <p className="text-[13px] text-muted">With a code — a coded discount can’t become automatic once it’s made.</p>
        ) : (
          <ChoiceCards
            legend="How it’s applied"
            name="how"
            columns={2}
            value={f.how}
            onChange={(how) => set({ how })}
            options={[
              { value: 'code', label: 'With a code', description: 'The customer or staff type it in at booking.' },
              { value: 'automatic', label: 'Automatically', description: 'Every booking that qualifies gets it, no code needed.' },
            ]}
          />
        )}
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {f.how === 'code' && (
            <Field label="Code" required hint="Letters, numbers and dashes.">
              <Input value={f.code} autoCapitalize="characters" onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
            </Field>
          )}
          <Field label="Name" required hint="Shown on the price breakdown.">
            <Input value={f.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-end gap-4 max-[600px]:grid-cols-1">
          {d && CONNECTED ? (
            <p className="text-[13px] text-muted">{f.calc === 'percent' ? 'A percentage' : 'An amount'} off the charter rate — it can’t switch once it’s made.</p>
          ) : (
            <ChoiceCards
              legend="Off the charter rate"
              name="calc"
              columns={2}
              value={f.calc}
              onChange={(calc) => set({ calc: /** @type {'percent'|'fixed'} */ (calc) })}
              options={[
                { value: 'percent', label: 'A percentage' },
                { value: 'fixed', label: 'An amount' },
              ]}
            />
          )}
          {f.calc === 'percent' ? (
            <Field label="Percent off" required>
              <Input type="number" inputMode="decimal" min={1} max={100} value={f.percent} onChange={(e) => set({ percent: e.target.value })} />
            </Field>
          ) : (
            <Field label="Amount off" required>
              <MoneyInput value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
            </Field>
          )}
        </div>
        <div className={conditions ? 'grid grid-cols-3 gap-4 max-[700px]:grid-cols-1' : 'grid grid-cols-2 gap-4 max-[600px]:grid-cols-1'}>
          <Field label="Usable from" required={conditions} hint={conditions ? 'The booking date.' : 'The booking date. Blank: from now.'}>
            <Input type="date" value={f.validFrom} onChange={(e) => set({ validFrom: e.target.value })} />
          </Field>
          <Field label="Until" hint="Blank: no end">
            <Input type="date" value={f.validTo} min={f.validFrom || undefined} onChange={(e) => set({ validTo: e.target.value })} />
          </Field>
          {conditions && (
            <Field label="Booked at least · days ahead" hint="Blank: any time">
              <Input type="number" inputMode="numeric" min={1} value={f.minLeadDays} onChange={(e) => set({ minLeadDays: e.target.value })} />
            </Field>
          )}
        </div>
        {conditions && <Checkbox label="Only for departures on certain days" checked={f.useDays} onChange={(e) => set({ useDays: e.target.checked })} />}
        {conditions && f.useDays && <DayPicker legend="Departure days" value={f.days} onChange={(days) => set({ days })} />}
        <ScopePicker state={state} value={f.scope} onChange={(scope) => set({ scope })} kinds={conditions ? undefined : ['company', 'experience']} />
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Total uses" hint="Blank: unlimited">
            <Input type="number" inputMode="numeric" min={1} value={f.usageLimit} onChange={(e) => set({ usageLimit: e.target.value })} />
          </Field>
          <Field label="Uses per customer" hint="Blank: unlimited">
            <Input type="number" inputMode="numeric" min={1} value={f.perCustomerLimit} onChange={(e) => set({ perCustomerLimit: e.target.value })} />
          </Field>
        </div>
        <Checkbox
          label="Combines with other discounts"
          description="Otherwise, when a booking qualifies for more than one, only the biggest saving applies."
          checked={f.stacks}
          onChange={(e) => set({ stacks: e.target.checked })}
        />
        {canStore('chargeHistory') && (
          <Field label="Note for staff">
            <Textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        )}
        <p className="text-xs text-muted">
          Reads as <span className="font-medium text-ink-soft">{input.code ?? (f.name.trim() || 'This discount')} · {discountValue(input)} · {discountConditions({ ...input, id: '', status: 'active', updatedAt: '', audit: [] })}</span>
        </p>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
