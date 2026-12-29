import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { EmptyState } from '../../../ui/EmptyState'
import { readCustomerPayments } from '../../../api/livePayments'
import { LedgerTable } from '../payments/LedgerTable'
import { useReport } from '../reports/useReport'

/**
 * What a customer has paid, across their bookings, from the booking service's
 * ledger. Connected only: the sample workspace has each booking's own.
 *
 * @param {{ customerId: string, first: string, state: import('../../../api/store').WorkspaceState }} props
 */
export function PaymentsTab({ customerId, first, state }) {
  const { data, error, retry } = useReport(readCustomerPayments, { customerId })
  const rows = /** @type {any} */ (data)?.rows ?? []
  return (
    <Panel>
      <PanelHead title="Payments" sub={`Everything ${first} has paid, newest first. Record or refund one from its booking.`} />
      {error ? (
        <EmptyState icon="warning" title="The payments couldn’t be read" action={<Button onClick={retry}>Try again</Button>}>
          {error}
        </EmptyState>
      ) : !data ? (
        <p className="px-6 py-8 text-[13px] text-muted">Reading the payments…</p>
      ) : rows.length ? (
        <LedgerTable rows={rows} state={state} customer={false} />
      ) : (
        <EmptyState icon="money" title="No payments yet">
          Payments recorded on their bookings appear here.
        </EmptyState>
      )}
    </Panel>
  )
}
