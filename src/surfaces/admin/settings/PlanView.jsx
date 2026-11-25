import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { setModule } from '../../../api/settings'
import { MODULES, moduleOn } from '../../../domain/settings'
import { formatMoney } from '../../../domain/money'
import { formatCalendarDate } from '../../../domain/time'

/**
 * Plan & modules (Screen 34): the company's AquaSync plan and invoices — its
 * own subscription, never mixed with customer money — and the modules the
 * plan includes, each of which can be switched off. A module that's off
 * leaves the navigation and the flow; nothing it recorded is lost.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function PlanView({ state }) {
  const toast = useToast()
  const p = state.workspace.plan
  const seats = state.staff.filter((u) => u.status !== 'deactivated').length

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-start gap-5 max-[1000px]:grid-cols-1">
        <Panel className="mb-0 p-6">
          <p className="text-xs text-muted">Plan</p>
          <p className="mt-1 font-display text-[28px] leading-none">{p.name}</p>
          <p className="mt-2 text-sm">
            {formatMoney(p.price)} a {p.interval} · renews {formatCalendarDate(p.renewsOn, 'medium')}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            {seats} of {p.seats} staff seats in use · paid by {p.card}
          </p>
          <p className="mt-4 text-xs text-muted">Your subscription is billed separately from the payments your customers make.</p>
        </Panel>
        <Panel className="mb-0">
          <PanelHead title="Invoices" />
          <Table label="Invoices">
            <thead>
              <tr>
                <Th>Period</Th>
                <Th>Paid</Th>
                <Th align="right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {state.invoices.map((i) => (
                <tr key={i.id}>
                  <Td>
                    {i.period}
                    <CellSub>{i.id}</CellSub>
                  </Td>
                  <Td>
                    <StatusBadge status="Paid" />
                    <CellSub>{formatCalendarDate(i.paidOn, 'medium')}</CellSub>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {formatMoney(i.amount, { cents: true })}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      </div>

      <Panel className="mb-0">
        <PanelHead title="Modules" sub="Switching one off hides its screens and steps. Nothing it recorded is deleted — switch it back on and it’s all there." />
        <PanelBody className="grid gap-3">
          {Object.entries(MODULES).map(([key, m]) => {
            const on = m.onPlan && moduleOn(state.workspace, key)
            return (
              <div key={key} className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-row-hover px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{m.label}</p>
                  <p className="text-xs text-muted">{m.what}</p>
                </div>
                {m.onPlan ? (
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                    <input
                      type="checkbox"
                      role="switch"
                      aria-checked={on}
                      aria-label={m.label}
                      checked={on}
                      onChange={(e) => {
                        const r = setModule(key, e.target.checked)
                        toast(r.ok ? `${m.label} ${e.target.checked ? 'on' : 'off'}` : r.error)
                      }}
                      className="size-5 accent-accent"
                    />
                    {on ? 'On' : 'Off'}
                  </label>
                ) : (
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <StatusBadge status="Not on plan" />
                    Available on Scale
                  </span>
                )}
              </div>
            )
          })}
        </PanelBody>
      </Panel>
    </div>
  )
}
