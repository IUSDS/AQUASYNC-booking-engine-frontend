import { useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { exportCustomerData } from '../../../api/customers'
import { PRIVACY_CHANNELS, PRIVACY_DUE_DAYS, PRIVACY_KINDS, dueLabel, isErased } from '../../../domain/customers'
import { formatCalendarDate } from '../../../domain/time'
import { DeclineDialog, EraseDialog, PrivacyRequestDialog } from './CustomerDialogs'

/**
 * Privacy (PRD Screen 30 "privacy actions", SDD §13.6): requests to erase or
 * export, each due a month from receipt — and the two actions that answer
 * them. Erasure previews exactly what goes, what stays and why before
 * anything happens.
 *
 * @param {{
 *   customer: import('../../../api/store').WorkspaceState['customers'][number],
 *   perms: import('./permissions').CustomerPermissions,
 *   state: import('../../../api/store').WorkspaceState,
 * }} props
 */
export function PrivacyTab({ customer: c, perms, state }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {null | { kind: 'log' } | { kind: 'erase' } | { kind: 'decline', requestId: string }} */ (null))
  const today = state.workspace.today
  const requests = [...c.privacyRequests].sort((a, b) => b.receivedOn.localeCompare(a.receivedOn))
  const done = (/** @type {string} */ m) => {
    setDialog(null)
    toast(m)
  }

  const exportData = () => {
    const result = exportCustomerData(c.id)
    if (!result.ok) return toast(result.error)
    const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = /** @type {string} */ (result.filename)
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast('Data export downloaded — send it to them securely')
  }

  return (
    <>
      <Panel>
        <PanelHead
          title="Privacy requests"
          sub={`A request to erase or export is due ${PRIVACY_DUE_DAYS} days from when it arrived, however it arrived.`}
          action={
            perms.logRequest && (
              <Button size="small" onClick={() => setDialog({ kind: 'log' })}>
                <Icon name="plus" size={14} />
                Log a request
              </Button>
            )
          }
        />
        {requests.length ? (
          <Table label="Privacy requests">
            <thead>
              <tr>
                <Th>Request</Th>
                <Th>Received</Th>
                <Th>Status</Th>
                <Th>Outcome</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <span className="font-medium">{PRIVACY_KINDS[/** @type {keyof typeof PRIVACY_KINDS} */ (r.kind)]?.label ?? r.kind}</span>
                    {r.note && <span className="mt-1 block max-w-md text-xs text-muted">{r.note}</span>}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {formatCalendarDate(r.receivedOn, 'medium')}
                    <span className="mt-1 block text-xs text-muted">
                      {PRIVACY_CHANNELS[/** @type {keyof typeof PRIVACY_CHANNELS} */ (r.via)] ?? r.via} · logged by {r.loggedBy}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <StatusBadge status={r.status === 'open' ? (r.dueOn < today ? 'Overdue' : 'Request open') : r.status === 'declined' ? 'Declined' : 'Completed'} />
                    {r.status === 'open' && <span className="mt-1 block text-xs text-muted">{dueLabel(r, today)}</span>}
                  </Td>
                  <Td className="text-[13px] text-ink-soft">{r.outcome ? `${r.outcome}${r.closedBy ? ` · ${r.closedBy}` : ''}` : '—'}</Td>
                  <Td align="right">
                    {r.status === 'open' && perms.privacy && (
                      <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'decline', requestId: r.id })}>
                        Decline
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <PanelBody>
            <p className="text-sm text-muted">No requests. If {c.name.split(' ')[0]} asks for their data or to be forgotten, log it here the day it arrives.</p>
          </PanelBody>
        )}
      </Panel>

      {!isErased(c) && (
        <div className="grid grid-cols-2 gap-5 max-[900px]:grid-cols-1">
          <Panel className="mb-0 p-6">
            <h2 className="text-[15px] font-semibold">Send them their data</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              Everything we hold: their details, consents, notes, requests and each booking’s record of them, as one file. Closes an open export request.
            </p>
            {perms.privacy ? (
              <Button className="mt-4" onClick={exportData}>
                <Icon name="download" size={16} />
                Export their data
              </Button>
            ) : (
              <p className="mt-4 text-xs text-muted">The owner sends exports.</p>
            )}
          </Panel>
          <Panel className="mb-0 p-6">
            <h2 className="text-[15px] font-semibold">Erase them</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              Removes their details and pseudonymises their bookings. Amounts, dates and payments stay for the legal retention period. This can’t be undone.
            </p>
            {perms.privacy ? (
              <Button className="mt-4" variant="danger" onClick={() => setDialog({ kind: 'erase' })}>
                <Icon name="warning" size={16} />
                Review erasure…
              </Button>
            ) : (
              <p className="mt-4 text-xs text-muted">Only the owner can erase a customer.</p>
            )}
          </Panel>
        </div>
      )}
      {isErased(c) && <Notice>This record has been erased. Requests stay listed without their notes, as proof they were answered.</Notice>}

      {dialog?.kind === 'log' && <PrivacyRequestDialog customer={c} today={today} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'erase' && <EraseDialog customer={c} state={state} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'decline' && <DeclineDialog customer={c} requestId={dialog.requestId} onClose={() => setDialog(null)} onDone={done} />}
    </>
  )
}
