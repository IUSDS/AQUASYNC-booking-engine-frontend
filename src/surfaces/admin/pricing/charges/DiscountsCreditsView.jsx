import { useMemo, useState } from 'react'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { EmptyState } from '../../../../ui/EmptyState'
import { StatStrip } from '../../../../ui/StatStrip'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { StatusBadge } from '../../../../components/StatusBadge'
import { useToast } from '../../../../hooks/useToast'
import { formatMoney } from '../../../../domain/money'
import { addDays, formatCalendarDate } from '../../../../domain/time'
import { CREDIT_KINDS, discountConditions, discountValue, scopeLabel } from '../../../../domain/charges'
import { creditRows, discountRows, offeringNames } from '../../../../domain/pricingViews'
import { deleteRule, setRuleStatus } from '../../../../api/charges'
import { canStore } from '../../../../api/source'
import { DiscountDialog } from './DiscountDialog'
import { CreditDialog, IssueCreditDialog } from './CreditDialogs'
import { BookingLink } from '../../../../components/BookingLink'

/**
 * Discounts & credits (PRD §11.3 Screen 16): promotions with how often
 * they've been used against their limits, and every credit note and gift
 * certificate with what's left on it.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
export function DiscountsCreditsView({ state }) {
  const toast = useToast()
  const today = state.workspace.today
  const [dialog, setDialog] = useState(
    /** @type {{ kind: 'discount', id: string | null } | { kind: 'pause' | 'delete', id: string, name: string } | { kind: 'credit', id: string } | { kind: 'issue' } | null} */ (null),
  )
  const discounts = useMemo(() => discountRows(state), [state])
  const credits = useMemo(() => creditRows(state), [state])
  const names = { experiences: state.experiences, offeringNames: offeringNames(state) }
  const outstanding = credits.filter((c) => c.state === 'Unredeemed' || c.state === 'Partly used')
  const owed = outstanding.reduce((n, c) => n + c.balance.amount_cents, 0)
  const expiringSoon = outstanding.filter((c) => c.credit.expiresOn && c.credit.expiresOn <= addDays(today, 60))
  const inspecting = dialog?.kind === 'credit' ? state.credits.find((c) => c.id === dialog.id) : null
  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }

  return (
    <>
      <StatStrip
        items={[
          { label: 'Active discounts', value: discounts.filter((d) => d.discount.status === 'active').length, hint: `${discounts.filter((d) => !d.discount.code).length} automatic` },
          { label: 'Redeemed', value: discounts.reduce((n, d) => n + d.uses, 0), hint: 'Bookings that used a discount' },
          { label: 'Credit outstanding', value: formatMoney({ amount_cents: owed, currency: 'usd' }), hint: `${outstanding.length} credit${outstanding.length === 1 ? '' : 's'} with a balance` },
          { label: 'Expiring in 60 days', value: expiringSoon.length, hint: expiringSoon.map((c) => c.credit.code).join(', ') || 'None', tone: expiringSoon.length ? 'alert' : 'default' },
        ]}
      />

      <Panel>
        <PanelHead
          title="Discounts"
          sub="Taken off the charter rate, before tax. A discount that doesn’t combine applies alone — the biggest saving wins."
          action={
            <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'discount', id: null })}>
              <Icon name="plus" size={15} />
              Create discount
            </Button>
          }
        />
        {discounts.length ? (
          <Table label="Discounts">
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Value</Th>
                <Th>When</Th>
                <Th>Used</Th>
                <Th>Status</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {discounts.map(({ discount: d, uses }) => (
                <tr key={d.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[180px]">
                    <span className="font-mono text-[13px] font-medium">{d.code ?? 'Automatic'}</span>
                    <CellSub>{d.name}</CellSub>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {discountValue(d)}
                    <CellSub>{d.stacks ? 'Combines' : 'Doesn’t combine'}</CellSub>
                  </Td>
                  <Td className="min-w-[220px]">
                    {discountConditions(d)}
                    <CellSub>{scopeLabel(names, d.scope)}</CellSub>
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {uses}
                    {d.usageLimit ? ` of ${d.usageLimit}` : ''}
                    <CellSub>{d.perCustomerLimit ? `${d.perCustomerLimit} per customer` : 'No per-customer limit'}</CellSub>
                  </Td>
                  <Td>
                    <StatusBadge status={d.validTo && d.validTo < today ? 'Ended' : d.status === 'active' ? 'Active' : 'Paused'} />
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <span className="inline-flex gap-1.5">
                      <Button size="small" onClick={() => setDialog({ kind: 'discount', id: d.id })}>
                        Edit
                      </Button>
                      {d.status === 'active' ? (
                        <Button size="small" onClick={() => setDialog({ kind: 'pause', id: d.id, name: d.code ?? d.name })}>
                          Pause
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          onClick={async () => {
                            const result = await setRuleStatus('discounts', d.id, { status: 'active', reason: '' })
                            toast(result.ok ? `${d.code ?? d.name} resumed` : result.error)
                          }}
                        >
                          Resume
                        </Button>
                      )}
                      <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'delete', id: d.id, name: d.code ?? d.name })} aria-label={`Delete ${d.code ?? d.name}`}>
                        Delete
                      </Button>
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="money" title="No discounts">
            Create a code for a partner or a promotion, or an automatic saving for early bookings.
          </EmptyState>
        )}
      </Panel>

      <Panel>
        <PanelHead
          title="Credit notes & gift certificates"
          sub="Applied after discounts and tax, before the deposit is worked out."
          action={
            <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'issue' })}>
              <Icon name="plus" size={15} />
              Issue credit
            </Button>
          }
        />
        {credits.length ? (
          <Table label="Credits">
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Holder</Th>
                <Th align="right">Balance</Th>
                <Th>Expires</Th>
                <Th>State</Th>
                <Th align="right">
                  <span className="sr-only">Inspect</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {credits.map(({ credit: c, balance, state: s, customer }) => (
                <tr key={c.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[160px]">
                    <span className="font-mono text-[13px] font-medium">{c.code}</span>
                    <CellSub>{CREDIT_KINDS[c.kind].label}</CellSub>
                  </Td>
                  <Td className="min-w-[180px]">
                    {customer ? (
                      <span className="font-medium">{customer.name}</span>
                    ) : (
                      <span>{c.holder}</span>
                    )}
                    <CellSub>
                      {c.sourceBookingId ? (
                        <>
                          From{' '}
                          <BookingLink bookingId={c.sourceBookingId} className="hover:text-accent hover:underline">
                            {c.sourceBookingId}
                          </BookingLink>
                        </>
                      ) : (
                        c.reason
                      )}
                    </CellSub>
                  </Td>
                  <Td align="right" className="whitespace-nowrap tabular-nums">
                    {formatMoney(balance, { cents: true })}
                    <CellSub>of {formatMoney(c.amount, { cents: true })}</CellSub>
                  </Td>
                  <Td className="whitespace-nowrap">{c.expiresOn ? formatCalendarDate(c.expiresOn, 'medium') : 'Never'}</Td>
                  <Td>
                    <StatusBadge status={s} />
                  </Td>
                  <Td align="right">
                    <Button size="small" onClick={() => setDialog({ kind: 'credit', id: c.id })}>
                      Inspect
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="money" title="No credits">
            Credit notes come from weather cancellations or goodwill; gift certificates are bought or given.
          </EmptyState>
        )}
      </Panel>

      {dialog?.kind === 'discount' && (
        <DiscountDialog
          state={state}
          discount={state.discounts.find((d) => d.id === dialog.id) ?? null}
          uses={discounts.find((d) => d.discount.id === dialog.id)?.uses ?? 0}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
      {dialog?.kind === 'pause' && (
        <ReasonDialog
          title={`Pause ${dialog.name}?`}
          notice="No new booking gets it until it’s resumed. Bookings that already used it keep their discount."
          label="Why is it paused?"
          confirmLabel="Pause"
          askReason={canStore('chargeHistory')}
          onConfirm={(reason) => setRuleStatus('discounts', dialog.id, { status: 'paused', reason })}
          onClose={() => setDialog(null)}
          onDone={() => done(`${dialog.name} paused`)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDialog
          title={`Delete ${dialog.name}?`}
          confirmLabel="Delete discount"
          onConfirm={() => deleteRule('discounts', dialog.id)}
          onClose={() => setDialog(null)}
          onDone={() => done(`${dialog.name} deleted`)}
          instead={state.discounts.find((d) => d.id === dialog.id)?.status === 'active' ? { label: 'Pause it instead', run: () => ({ ok: true }), done: () => setDialog({ ...dialog, kind: 'pause' }) } : null}
        >
          <p className="text-[13px] text-ink-soft">
            For a discount added by mistake — it goes for good. Once a booking or quote it could apply to has been taken since it was made, it can’t be deleted: pause it instead, and bookings that used it keep their discount.
          </p>
        </DeleteDialog>
      )}
      {dialog?.kind === 'issue' && <IssueCreditDialog state={state} onClose={() => setDialog(null)} onDone={done} />}
      {inspecting && <CreditDialog state={state} credit={inspecting} onClose={() => setDialog(null)} onDone={done} />}
    </>
  )
}

