import { Modal } from '../../../../ui/Modal'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { formatDateTime } from '../../../../domain/time'

/**
 * The notification outbox: every email the platform has written for guests —
 * confirmations, sign-in links, quotes, payment receipts — newest first. The
 * sample workspace has no email service, so none of it has been sent; this is
 * what would have gone.
 *
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   mailbox: { id: string, at: string, to: string, subject: string, text: string }[],
 *   timeZone: string,
 * }} props
 */
export function OutboxDialog({ open, onClose, mailbox, timeZone }) {
  return (
    <Modal open={open} onClose={onClose} title="Notification outbox" size="wide">
      <Notice>Queued messages aren’t sent — connect the company’s email service before delivery.</Notice>
      {mailbox.length === 0 ? (
        <EmptyState icon="bell" title="Nothing queued yet.">
          Confirmations, sign-in links and quotes appear here as guests book.
        </EmptyState>
      ) : (
        <Table label="Queued messages" className="mt-4">
          <thead>
            <tr>
              <Th>Message</Th>
              <Th>Queued</Th>
            </tr>
          </thead>
          <tbody>
            {mailbox.map((m) => (
              <tr key={m.id}>
                <Td>
                  {m.subject}
                  <CellSub>To {m.to}</CellSub>
                </Td>
                <Td className="whitespace-nowrap">{formatDateTime(m.at, timeZone)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Modal>
  )
}
