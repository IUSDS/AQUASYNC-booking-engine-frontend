import { Link, useSearchParams } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Notice } from '../../../../ui/Notice'
import { Tabs } from '../../../../ui/Tabs'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { certificateRows } from '../../../../domain/crewViews'
import { NEVER } from '../../../../domain/crew'
import { formatCalendarDate } from '../../../../domain/time'
import { canStore } from '../../../../api/source'
import { cx } from '../../../../lib/cx'
import { liveParams } from '../../../../lib/url'
import { BookingLink } from '../../../../components/BookingLink'

const FILTERS = [
  { key: 'attention', label: 'Needs attention', test: (/** @type {string} */ k) => k !== 'valid' },
  { key: 'all', label: 'All certificates', test: () => true },
]

/**
 * The certificate tracker (PRD §11.3 Screen 24): every licence on the roster
 * by expiry, with the 60 / 30 / 7-day warnings — and the consequence spelled
 * out, because an expired certificate isn't a report: it takes the person
 * off every trip after that date on its own.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
export function CertificatesView({ state }) {
  const [params, setParams] = useSearchParams()
  const filter = FILTERS.find((f) => f.key === params.get('show')) ?? FILTERS[0]
  const all = certificateRows(state)
  const rows = all.filter((r) => filter.test(r.status.key))
  const expired = all.filter((r) => r.status.key === 'expired')

  return (
    <>
      <Notice className="mb-5" tone={expired.length ? 'warning' : 'info'} title="Expired means ineligible — automatically">
        A certificate a role needs that expires before a trip’s date takes the person off that trip’s candidates. Anyone already on such a trip shows as a conflict on the board. Warnings start 60, 30 and 7 days out.
      </Notice>
      <div className="mb-4">
        <Tabs
          label="Show"
          value={filter.key}
          onChange={(k) => {
            setParams(
              () => {
                const next = liveParams()
                if (k === 'attention') next.delete('show')
                else next.set('show', k)
                return next
              },
              { replace: true },
            )
          }}
          items={FILTERS.map((f) => ({ key: f.key, label: f.label, count: f.key === 'attention' ? all.filter((r) => r.status.key !== 'valid').length : undefined }))}
        />
      </div>
      <Panel>
        <PanelHead title="Certificate tracker" sub="Soonest to expire first." />
        {rows.length ? (
          <Table label="Certificates">
            <thead>
              <tr>
                <Th>Crew</Th>
                <Th>Certificate</Th>
                <Th>Expires</Th>
                <Th>Status</Th>
                <Th>What it affects</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ person, cert, kind, status, affected }) => (
                <tr key={`${person.id}-${cert.id}`} className="hover:bg-row-hover/70">
                  <Td className="min-w-[160px]">
                    <Link to={`/crew/people/${person.id}`} className="font-medium hover:text-accent hover:underline">
                      {person.name}
                    </Link>
                    <CellSub>{person.roles.join(' · ')}</CellSub>
                  </Td>
                  <Td className="min-w-[200px]">
                    {kind.label}
                    {canStore('certificateNumbers') && (
                      <CellSub>
                        {cert.number} · {cert.issuer}
                      </CellSub>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span className={cx(status.key === 'expired' && 'text-status-critical-fg', (status.key === 'd7' || status.key === 'd30') && 'text-status-warning-fg')}>
                      {cert.expiresOn === NEVER ? 'No expiry' : formatCalendarDate(cert.expiresOn, 'medium')}
                    </span>
                    <CellSub>{status.label}</CellSub>
                  </Td>
                  <Td>
                    <StatusBadge status={status.badge} />
                  </Td>
                  <Td className="min-w-[220px]">
                    {affected.length ? (
                      <span className="text-status-critical-fg">
                        Can’t crew{' '}
                        {affected.map((b, i) => (
                          <span key={b.id}>
                            {i > 0 && ', '}
                            <BookingLink bookingId={b.id} tab="crew" className="font-medium underline-offset-2 hover:underline">
                              {b.id}
                            </BookingLink>
                          </span>
                        ))}{' '}
                        — replace them, or renew it first
                      </span>
                    ) : status.key === 'expired' ? (
                      <span className="text-muted">Off every trip that needs it until renewed</span>
                    ) : (
                      <span className="text-muted">{status.key === 'valid' ? '—' : 'No trips booked after it lapses'}</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-[25px] pb-6 text-[13px] text-muted">Nothing expires in the next 60 days.</p>
        )}
      </Panel>
    </>
  )
}
