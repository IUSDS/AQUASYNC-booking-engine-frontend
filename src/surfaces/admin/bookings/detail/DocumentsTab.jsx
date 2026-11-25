import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { DOCUMENT_STATE } from '../../../../domain/status'
import { documentStatus, isLive } from '../../../../domain/bookings'
import { formatDateTime } from '../../../../domain/time'
import { useToast } from '../../../../hooks/useToast'
import { resendDocuments } from '../../../../api/bookings'

/**
 * Documents tab (PRD §11.3 Screen 20): the charter agreement and the guest
 * waivers, with who signed and when. A signed copy is immutable — it can be
 * read and downloaded, never edited.
 *
 * @param {import('./types').TabProps} props
 */
export function DocumentsTab({ booking, view, perms }) {
  const toast = useToast()
  const docs = documentStatus(booking)
  const tz = booking.timezone
  const canResend = perms.operate && isLive(booking) && !docs.complete

  return (
    <Panel>
      <PanelHead
        title="Documents"
        sub={docs.complete ? 'Everything is signed.' : 'Guests sign from the link in their confirmation email.'}
        action={
          canResend ? (
            <Button
              size="small"
              onClick={() => {
                const r = resendDocuments(booking.id)
                toast(r.ok ? `Documents re-sent to ${booking.contact?.email ?? view.customer?.email}` : r.error)
              }}
            >
              Resend to guests
            </Button>
          ) : undefined
        }
      />
      <Table label="Documents">
        <thead>
          <tr>
            <Th>Document</Th>
            <Th>Signed by</Th>
            <Th>Status</Th>
            <Th>Signed</Th>
          </tr>
        </thead>
        <tbody>
          {booking.documents.map((d) => (
            <tr key={d.id}>
              <Td>
                <span className="font-medium">{d.name}</span>
                <CellSub>{d.version} · one per booking</CellSub>
                <Link to={`/documents/signed/${booking.id}/agreement`} className="mt-1 inline-block text-xs font-semibold text-accent hover:underline">
                  {d.status === 'signed' ? 'View signed copy' : 'View the text'}
                </Link>
              </Td>
              <Td>{d.signedBy}</Td>
              <Td>
                <StatusBadge status={DOCUMENT_STATE[/** @type {keyof typeof DOCUMENT_STATE} */ (d.status)]} />
              </Td>
              <Td className="whitespace-nowrap text-ink-soft">
                {d.signedAt ? (
                  <>
                    {formatDateTime(d.signedAt, tz, 'medium')}
                    <CellSub>Immutable signed copy</CellSub>
                  </>
                ) : (
                  '—'
                )}
              </Td>
            </tr>
          ))}
          {docs.waiversRequired ? (
            <tr>
              <Td>
                <span className="font-medium">Guest waiver</span>
                <CellSub>{booking.documentVersions?.waiver ?? 'v1.4'} · one per guest</CellSub>
                {docs.waiversSigned > 0 && (
                  <Link to={`/documents/signed?q=${booking.id}`} className="mt-1 inline-block text-xs font-semibold text-accent hover:underline">
                    Each guest’s signed copy
                  </Link>
                )}
              </Td>
              <Td>
                {docs.waiversSigned} of {docs.waiversTotal} guests
              </Td>
              <Td>
                <StatusBadge status={docs.waiversSigned === docs.waiversTotal ? 'Signed' : 'Awaiting signature'} />
              </Td>
              <Td className="text-ink-soft">
                {docs.waiversSigned === docs.waiversTotal ? 'All guests' : `${docs.waiversTotal - docs.waiversSigned} outstanding`}
                <CellSub>See Guests &amp; answers for each guest</CellSub>
              </Td>
            </tr>
          ) : (
            <tr>
              <Td colSpan={4} className="text-[13px] text-muted">
                {view.experience?.name} didn’t require guest waivers when this was booked.
              </Td>
            </tr>
          )}
          {booking.documentVersions?.briefing && (
            <tr>
              <Td>
                <span className="font-medium">Safety briefing</span>
                <CellSub>{booking.documentVersions.briefing} · sent to every guest</CellSub>
              </Td>
              <Td className="text-ink-soft">Read by the captain at boarding</Td>
              <Td>
                <StatusBadge status="Sent" />
              </Td>
              <Td className="text-ink-soft">With the confirmation</Td>
            </tr>
          )}
        </tbody>
      </Table>
    </Panel>
  )
}
