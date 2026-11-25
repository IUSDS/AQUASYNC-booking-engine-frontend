import { useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Field, Input } from '../../../ui/Field'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { addCustomDomain, checkCustomDomain, removeCustomDomain, setSubdomain } from '../../../api/settings'
import { DOMAIN_STATES, platformHost } from '../../../domain/settings'
import { formatDateTime } from '../../../domain/time'
import { cx } from '../../../lib/cx'

/**
 * Domain (Screen 34): the booking site's platform address, and a custom
 * domain of the company's own — added, waiting for DNS, verified, live —
 * with exactly the record to add and what the last check found.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function DomainView({ state }) {
  const toast = useToast()
  const d = state.workspace.domains
  const tz = state.workspace.timezone
  const [sub, setSub] = useState(d.subdomain)
  const [host, setHost] = useState('')
  const [error, setError] = useState(/** @type {{ where: string, text: string } | null} */ (null))
  const custom = d.custom
  const target = platformHost(state)
  const step = custom ? DOMAIN_STATES[/** @type {keyof typeof DOMAIN_STATES} */ (custom.status)].step : 0

  return (
    <div className="grid gap-5">
      <Panel className="mb-0">
        <PanelHead title="Platform address" sub="Always works, even with a custom domain." />
        <PanelBody className="grid gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Subdomain" className="min-w-[240px] flex-1">
              <div className="flex items-center gap-2">
                <Input value={sub} onChange={(e) => setSub(e.target.value.toLowerCase())} className="font-mono" aria-label="Subdomain" />
                <span className="shrink-0 font-mono text-sm text-muted">.aquasync.app</span>
              </div>
            </Field>
            <Button
              disabled={sub === d.subdomain}
              onClick={() => {
                const r = setSubdomain(sub)
                if (!r.ok) return setError({ where: 'sub', text: r.error })
                setError(null)
                toast(`Now at ${sub}.aquasync.app`)
              }}
            >
              Change address
            </Button>
          </div>
          {error?.where === 'sub' && <Notice tone="critical">{error.text}</Notice>}
          <p className="text-xs text-muted">The old address redirects for 30 days after a change, so links in emails already sent keep working.</p>
        </PanelBody>
      </Panel>

      <Panel className="mb-0">
        <PanelHead title="Custom domain" sub="Serve the booking site from an address of your own, like book.yourcompany.com." />
        <PanelBody className="grid gap-4">
          {custom ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[15px] font-medium">{custom.host}</span>
                  <StatusBadge status={DOMAIN_STATES[/** @type {keyof typeof DOMAIN_STATES} */ (custom.status)].label} />
                </p>
                <div className="flex gap-2">
                  {custom.status !== 'active' && (
                    <Button
                      variant="primary"
                      onClick={() => {
                        const r = checkCustomDomain()
                        if (!r.ok) return toast(r.error)
                        toast(r.status === 'verifying' ? 'Record found · issuing the certificate' : 'Not yet — see what the check found')
                      }}
                    >
                      Check DNS now
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    onClick={() => {
                      const r = removeCustomDomain()
                      toast(r.ok ? 'Custom domain removed' : r.error)
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
              <ol className="grid grid-cols-3 gap-2 text-[13px] max-[700px]:grid-cols-1" aria-label="Domain setup">
                {['Add the DNS record', 'Certificate issued', 'Live'].map((label, i) => (
                  <li key={label} className={cx('rounded-[14px] px-4 py-3', step > i + 1 || custom.status === 'active' ? 'bg-status-default-bg text-status-default-fg' : step === i + 1 ? 'bg-status-warning-bg text-status-warning-fg' : 'bg-row-hover text-muted')}>
                    <span className="font-semibold">{i + 1}.</span> {label}
                    {step > i + 1 || custom.status === 'active' ? <span className="sr-only"> — done</span> : null}
                  </li>
                ))}
              </ol>
              {custom.status !== 'active' && (
                <div className="grid gap-2">
                  <p className="text-[13px]">At your DNS provider, add this record:</p>
                  <table className="w-full max-w-xl text-left font-mono text-[13px]">
                    <thead className="text-xs text-muted">
                      <tr>
                        <th className="pb-1 font-normal">Type</th>
                        <th className="pb-1 font-normal">Name</th>
                        <th className="pb-1 font-normal">Points to</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="py-1">CNAME</td>
                        <td className="py-1">{custom.host}</td>
                        <td className="py-1">{target}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[13px] text-muted">
                Added {formatDateTime(custom.addedAt, tz, 'medium')}
                {custom.checkedAt && ` · last checked ${formatDateTime(custom.checkedAt, tz, 'medium')}`}
                {custom.issuedAt && ` · certificate issued ${formatDateTime(custom.issuedAt, tz, 'medium')}`}
              </p>
              {custom.lastError && custom.status !== 'active' && <Notice tone={custom.status === 'failed' ? 'critical' : 'warning'}>{custom.lastError}</Notice>}
              {custom.status === 'verifying' && <Notice>The record is right. The certificate is being issued — this takes a moment.</Notice>}
              {custom.status === 'active' && <Notice tone="success">The booking site is live at https://{custom.host}, with its own certificate. {target} still works too.</Notice>}
            </>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Domain" className="min-w-[280px] flex-1">
                <Input value={host} onChange={(e) => setHost(e.target.value)} placeholder="book.yourcompany.com" className="font-mono" />
              </Field>
              <Button
                variant="primary"
                onClick={() => {
                  const r = addCustomDomain(host)
                  if (!r.ok) return setError({ where: 'host', text: r.error })
                  setError(null)
                  setHost('')
                  toast('Domain added — now add the DNS record')
                }}
              >
                Add domain
              </Button>
            </div>
          )}
          {error?.where === 'host' && <Notice tone="critical">{error.text}</Notice>}
        </PanelBody>
      </Panel>
    </div>
  )
}
