import { useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { StatusBadge } from '../../../../components/StatusBadge'
import { PriceBreakdown } from '../../../../components/PriceBreakdown'
import { useToast } from '../../../../hooks/useToast'
import { lookup } from '../../../../domain/bookings'
import { tripAddons, tripMinutes, variantFor } from '../../../../domain/experiences'
import { addDays, formatCalendarDate, weekdayOf } from '../../../../domain/time'
import { FEE_LINES, FEE_PER, TAX_TREATMENTS, feeValue, scopeLabel, windowLabel } from '../../../../domain/charges'
import { quoteTrip } from '../../../../domain/quote'
import { offeringNames } from '../../../../domain/pricingViews'
import { deleteRule, moveTax, setRuleStatus } from '../../../../api/charges'
import { canStore } from '../../../../api/source'
import { apiPricing } from '../../../../domain/rates'
import { FeeDialog, TaxDialog } from './FeeDialog'

/**
 * Fees & taxes (PRD §11.3 Screen 16). Two tables and a worked example: the
 * example prices a real trip with the rules as they stand, so a new fee or a
 * tax change is checked against a price before anyone pays it.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
export function FeesTaxesView({ state }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(
    /** @type {{ kind: 'fee' | 'tax', id: string | null } | { kind: 'pause' | 'delete', rule: 'feeRules' | 'taxRules', id: string, name: string } | null} */ (null),
  )
  const names = { experiences: state.experiences, offeringNames: offeringNames(state) }
  const taxes = [...state.taxRules].sort((a, b) => a.order - b.order)
  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }
  const resume = async (/** @type {'feeRules'|'taxRules'} */ rule, /** @type {string} */ id, /** @type {string} */ name) => {
    const result = await setRuleStatus(rule, id, { status: 'active', reason: '' })
    toast(result.ok ? `${name} resumed` : result.error)
  }
  const move = async (/** @type {string} */ id, /** @type {-1 | 1} */ step) => {
    const result = await moveTax(id, step)
    if (!result.ok) toast(result.error)
  }
  const details = canStore('chargeDetails')

  return (
    <>
      <Notice className="mb-6" title="Existing bookings keep their agreed snapshot">
        Fees and taxes apply to prices worked out from now on — quotes, checkouts, phone bookings. Every booking already made keeps the lines it was sold with.
      </Notice>

      <Panel>
        <PanelHead
          title="Fees & surcharges"
          sub="Surcharges are listed straight after add-ons; fees after them, before tax."
          action={
            <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'fee', id: null })}>
              <Icon name="plus" size={15} />
              Add fee
            </Button>
          }
        />
        {state.feeRules.length ? (
          <Table label="Fees">
            <thead>
              <tr>
                <Th>Rule</Th>
                <Th>Value</Th>
                <Th>Applies to</Th>
                <Th>Tax</Th>
                <Th>Status</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {state.feeRules.map((f) => (
                <tr key={f.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[200px]">
                    <span className="font-medium">{f.name}</span>
                    <CellSub>{[details && FEE_LINES[f.line].label, windowLabel(f), f.note].filter(Boolean).join(' · ')}</CellSub>
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {feeValue(f)}
                    <CellSub>{f.calc === 'percent' ? 'Of the lines above it' : FEE_PER[f.per].label}</CellSub>
                  </Td>
                  <Td className="min-w-[160px]">{scopeLabel(names, f.scope, f.mode)}</Td>
                  <Td>{f.taxable ? 'Taxable' : 'Not taxed'}</Td>
                  <Td>
                    <StatusBadge status={f.status === 'active' ? 'Active' : 'Paused'} />
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <span className="inline-flex gap-1.5">
                      <Button size="small" onClick={() => setDialog({ kind: 'fee', id: f.id })}>
                        Edit
                      </Button>
                      {f.status === 'active' ? (
                        <Button size="small" onClick={() => setDialog({ kind: 'pause', rule: 'feeRules', id: f.id, name: f.name })}>
                          Pause
                        </Button>
                      ) : (
                        <Button size="small" onClick={() => resume('feeRules', f.id, f.name)}>
                          Resume
                        </Button>
                      )}
                      <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'delete', rule: 'feeRules', id: f.id, name: f.name })} aria-label={`Delete ${f.name}`}>
                        Delete
                      </Button>
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="money" title="No fees">
            Add a service, fuel, dockage or cleaning fee — fixed or a percentage.
          </EmptyState>
        )}
      </Panel>

      <Panel>
        <PanelHead
          title="Taxes"
          sub="Worked out in this order, after discounts. Order only changes the result for a compound tax."
          action={
            <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'tax', id: null })}>
              <Icon name="plus" size={15} />
              Add tax
            </Button>
          }
        />
        {taxes.length ? (
          <Table label="Taxes">
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Tax</Th>
                <Th>Rate</Th>
                <Th>In prices</Th>
                <Th>Applies to</Th>
                <Th>Status</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {taxes.map((t, i) => (
                <tr key={t.id} className="hover:bg-row-hover/70">
                  <Td className="whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-4 tabular-nums">{i + 1}</span>
                      <Button size="small" disabled={i === 0} onClick={() => move(t.id, -1)} aria-label={`Move ${t.name} earlier`}>
                        ↑
                      </Button>
                      <Button size="small" disabled={i === taxes.length - 1} onClick={() => move(t.id, 1)} aria-label={`Move ${t.name} later`}>
                        ↓
                      </Button>
                    </span>
                  </Td>
                  <Td className="min-w-[180px]">
                    <span className="font-medium">{t.name}</span>
                    <CellSub>{[t.jurisdiction, t.scope && t.scope.kind !== 'company' ? scopeLabel(names, t.scope) : null, windowLabel(t)].filter(Boolean).join(' · ')}</CellSub>
                  </Td>
                  <Td className="tabular-nums">
                    {t.percent}%{t.compound && <CellSub>Compound</CellSub>}
                  </Td>
                  <Td>{TAX_TREATMENTS[t.treatment].label}</Td>
                  <Td className="min-w-[160px]">
                    {[t.appliesTo.charter && 'Charter', t.appliesTo.addons && 'Add-ons', t.appliesTo.fees && 'Taxable fees'].filter(Boolean).join(', ')}
                  </Td>
                  <Td>
                    <StatusBadge status={t.status === 'active' ? 'Active' : 'Paused'} />
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <span className="inline-flex gap-1.5">
                      <Button size="small" onClick={() => setDialog({ kind: 'tax', id: t.id })}>
                        Edit
                      </Button>
                      {t.status === 'active' ? (
                        <Button size="small" onClick={() => setDialog({ kind: 'pause', rule: 'taxRules', id: t.id, name: t.name })}>
                          Pause
                        </Button>
                      ) : (
                        <Button size="small" onClick={() => resume('taxRules', t.id, t.name)}>
                          Resume
                        </Button>
                      )}
                      <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'delete', rule: 'taxRules', id: t.id, name: t.name })} aria-label={`Delete ${t.name}`}>
                        Delete
                      </Button>
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="money" title="No taxes">
            Without a tax rule, prices are shown and charged without tax.
          </EmptyState>
        )}
        <p className="px-[25px] pb-5 text-xs text-muted max-[600px]:px-4">
          Demonstration tax assumptions only — not jurisdiction-specific tax advice. Confirm rates and what they apply to with your accountant.
        </p>
      </Panel>

      <WorkedExample state={state} />

      {dialog?.kind === 'fee' && <FeeDialog state={state} fee={state.feeRules.find((f) => f.id === dialog.id) ?? null} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'tax' && <TaxDialog state={state} tax={state.taxRules.find((t) => t.id === dialog.id) ?? null} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'pause' && (
        <ReasonDialog
          title={`Pause ${dialog.name}?`}
          notice="It stops applying to new prices straight away. Bookings already made keep it on their lines. You can resume it any time."
          label="Why is it paused?"
          confirmLabel="Pause"
          askReason={canStore('chargeHistory')}
          onConfirm={(reason) => setRuleStatus(dialog.rule, dialog.id, { status: 'paused', reason })}
          onClose={() => setDialog(null)}
          onDone={() => done(`${dialog.name} paused`)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDialog
          title={`Delete ${dialog.name}?`}
          confirmLabel={dialog.rule === 'taxRules' ? 'Delete tax' : 'Delete fee'}
          onConfirm={() => deleteRule(dialog.rule, dialog.id)}
          onClose={() => setDialog(null)}
          onDone={() => done(`${dialog.name} deleted`)}
          instead={
            /** @type {{ status: string }[]} */ (state[dialog.rule]).find((r) => /** @type {any} */ (r).id === dialog.id)?.status === 'active'
              ? { label: 'Pause it instead', run: () => ({ ok: true }), done: () => setDialog({ ...dialog, kind: 'pause' }) }
              : null
          }
        >
          <p className="text-[13px] text-ink-soft">
            For a {dialog.rule === 'taxRules' ? 'tax' : 'fee'} added by mistake — it goes for good. Once anything it reaches has been quoted or booked since it was made, it can’t be deleted: pause it instead, and bookings keep the lines they were sold with.
          </p>
        </DeleteDialog>
      )}
    </>
  )
}

/**
 * A private charter and a shared trip, priced next Tuesday with every fee
 * and tax as they stand — the rules made concrete.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
function WorkedExample({ state }) {
  const today = state.workspace.today
  const date = addDays(today, ((2 - weekdayOf(today) + 7) % 7) || 7)
  const l = lookup(state)
  const picks = [
    // Connected there's no base rate: the card in force prices it, or there's no price.
    l.offeringList.find((o) => o.status === 'active' && o.experience.mode === 'exclusive' && (apiPricing() || o.price.amount)),
    l.offeringList.find((o) => o.status === 'active' && o.experience.mode === 'shared' && (apiPricing() || o.price.amount)),
  ].filter((o) => o !== undefined)
  if (!picks.length) return null
  return (
    <Panel>
      <PanelHead title="Worked example" sub={`Priced for ${formatCalendarDate(date, 'weekday')}, booked today, with the rules above.`} />
      <PanelBody className="grid grid-cols-2 gap-5 max-[900px]:grid-cols-1 max-[600px]:px-4">
        {picks.map((o) => {
          const guests = o.experience.mode === 'shared' ? 4 : 6
          const variant = variantFor(o.experience, null)
          const q = quoteTrip(state, {
            offeringId: o.id,
            experience: o.experience,
            base: o.price.amount,
            variant,
            durationMinutes: tripMinutes(o.experience, variant?.id ?? null),
            date,
            bookedOn: today,
            guests,
            addons: tripAddons(state, o.experience, []).map((a) => ({ addon: a.addon, quantity: a.quantity })),
            today,
            discountIds: [],
          })
          return (
            <div key={o.id} className="rounded-2xl bg-[#f6f8fb] p-5">
              <p className="mb-2 text-xs font-semibold tracking-[1.2px] text-muted uppercase">
                {o.name} · {guests} guests
              </p>
              {q ? <PriceBreakdown lines={q.lines} total={q.total} /> : <p className="text-[13px] text-muted">No price.</p>}
            </div>
          )
        })}
      </PanelBody>
    </Panel>
  )
}
