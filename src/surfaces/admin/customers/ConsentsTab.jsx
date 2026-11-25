import { useState } from 'react'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { CONSENT_KINDS, CONSENT_SOURCES, consentLabel, consentNow } from '../../../domain/customers'
import { formatDateTime } from '../../../domain/time'
import { ConsentDialog } from './CustomerDialogs'

/**
 * Consents (SDD §3.11): what they've agreed to hear from us, as a history.
 * The latest record per kind holds; every earlier one stays, with when, how
 * and who — it's the evidence if anyone asks.
 *
 * @param {{
 *   customer: import('../../../api/store').WorkspaceState['customers'][number],
 *   perms: import('./permissions').CustomerPermissions,
 *   state: import('../../../api/store').WorkspaceState,
 * }} props
 */
export function ConsentsTab({ customer: c, perms, state }) {
  const toast = useToast()
  const [kind, setKind] = useState(/** @type {keyof typeof CONSENT_KINDS | null} */ (null))
  const tz = state.workspace.timezone
  const history = [...c.consents].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <>
      <div className="mb-5 grid grid-cols-3 gap-4 max-[1000px]:grid-cols-1">
        {Object.entries(CONSENT_KINDS).map(([k, meta]) => {
          const key = /** @type {keyof typeof CONSENT_KINDS} */ (k)
          const now = consentNow(c, key)
          return (
            <Panel key={k} className="mb-0 flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[15px] font-semibold">{meta.label}</h2>
                <StatusBadge status={consentLabel(c, key)} />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{meta.hint}</p>
              <p className="mt-3 flex-1 text-[13px] text-ink-soft">
                {now
                  ? `${now.granted ? 'Agreed' : 'Said no'} ${CONSENT_SOURCES[/** @type {keyof typeof CONSENT_SOURCES} */ (now.source)]?.toLowerCase() ?? now.source} · ${formatDateTime(now.at, tz, 'medium')}`
                  : 'Never asked. Nothing is sent until they say yes.'}
              </p>
              {perms.consent && (
                <Button size="small" className="mt-4 self-start" onClick={() => setKind(key)}>
                  {now?.granted ? 'Record they opted out' : 'Record a change'}
                </Button>
              )}
            </Panel>
          )
        })}
      </div>

      <Panel>
        <PanelHead title="Consent history" sub="Every grant and withdrawal, newest first. Nothing here is ever edited." />
        {history.length ? (
          <Table label="Consent history">
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Consent</Th>
                <Th>Change</Th>
                <Th>How</Th>
                <Th>Recorded by</Th>
              </tr>
            </thead>
            <tbody>
              {history.map((r) => (
                <tr key={r.id}>
                  <Td className="whitespace-nowrap">{formatDateTime(r.at, tz, 'medium')}</Td>
                  <Td>{CONSENT_KINDS[/** @type {keyof typeof CONSENT_KINDS} */ (r.kind)]?.label ?? r.kind}</Td>
                  <Td>
                    <StatusBadge status={r.granted ? 'Opted in' : 'Opted out'} />
                  </Td>
                  <Td>
                    {CONSENT_SOURCES[/** @type {keyof typeof CONSENT_SOURCES} */ (r.source)] ?? r.source}
                    {r.note && <span className="mt-1 block text-xs text-muted">“{r.note}”</span>}
                  </Td>
                  <Td>{r.by}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-6 pb-6 text-sm text-muted">Nothing recorded yet.</p>
        )}
      </Panel>

      {kind && (
        <ConsentDialog
          customer={c}
          kind={kind}
          onClose={() => setKind(null)}
          onDone={(m) => {
            setKind(null)
            toast(m)
          }}
        />
      )}
    </>
  )
}
