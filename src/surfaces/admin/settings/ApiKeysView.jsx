import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Modal } from '../../../ui/Modal'
import { Field, Input } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { createApiKey, revokeApiKey } from '../../../api/settings'
import { formatDateTime } from '../../../domain/time'

/**
 * API keys (Screen 34): keys for the company's own integrations, each shown
 * once when it's made — only its first characters are kept — and revocable
 * at once. Webhooks, the other direction, live in Integrations.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function ApiKeysView({ state }) {
  const toast = useToast()
  const [creating, setCreating] = useState(false)
  const [shown, setShown] = useState(/** @type {string | null} */ (null))
  const tz = state.workspace.timezone
  const keys = [...state.apiKeys].sort((a, b) => Number(Boolean(a.revokedAt)) - Number(Boolean(b.revokedAt)) || b.createdAt.localeCompare(a.createdAt))

  return (
    <>
      <Panel>
        <PanelHead
          title="API keys"
          sub="For your own systems calling AquaSync. To have AquaSync call yours, use webhooks in Integrations."
          action={
            <Button variant="primary" size="small" onClick={() => setCreating(true)}>
              <Icon name="plus" size={14} />
              New key
            </Button>
          }
        />
        <Table label="API keys">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Key</Th>
              <Th>Can</Th>
              <Th>Last used</Th>
              <Th>
                <span className="sr-only">Revoke</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id} className={k.revokedAt ? 'opacity-60' : undefined}>
                <Td>
                  <span className="font-medium">{k.name}</span>
                  <CellSub>
                    Made {formatDateTime(k.createdAt, tz, 'medium')} by {k.createdBy}
                  </CellSub>
                </Td>
                <Td className="font-mono text-[12.5px]">{k.prefix}…</Td>
                <Td>{k.scopes.includes('write') ? 'Read and write' : 'Read only'}</Td>
                <Td className="text-[13px]">{k.lastUsedAt ? formatDateTime(k.lastUsedAt, tz, 'medium') : 'Never'}</Td>
                <Td align="right">
                  {k.revokedAt ? (
                    <StatusBadge status="Revoked" />
                  ) : (
                    <Button
                      size="small"
                      variant="danger"
                      onClick={() => {
                        const r = revokeApiKey(k.id)
                        toast(r.ok ? `“${k.name}” revoked — anything using it stops now` : r.error)
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
      <p className="text-[13px] text-muted">
        Webhook endpoints and their signing secrets are in{' '}
        <Link to="/integrations" className="font-medium text-accent hover:underline">
          Integrations
        </Link>
        .
      </p>

      {creating && (
        <NewKeyDialog
          onClose={() => setCreating(false)}
          onDone={(key) => {
            setCreating(false)
            setShown(key)
          }}
        />
      )}
      {shown && (
        <Modal open onClose={() => setShown(null)} title="Your new API key" description="Copy it now. It won’t be shown again — if it’s lost, revoke it and make another." footer={<Button variant="primary" onClick={() => setShown(null)}>I’ve saved it</Button>}>
          <code className="block rounded-[14px] bg-deep px-4 py-3.5 font-mono text-[13px] break-all text-white" aria-label="API key">
            {shown}
          </code>
        </Modal>
      )}
    </>
  )
}

/** @param {{ onClose: () => void, onDone: (key: string) => void }} props */
function NewKeyDialog({ onClose, onDone }) {
  const [name, setName] = useState('')
  const [write, setWrite] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = createApiKey({ name, scopes: write ? ['read', 'write'] : ['read'] })
    if (!r.ok) return setError(r.error)
    onDone(/** @type {string} */ (r.key))
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="New API key"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="new-key">
            Make the key
          </Button>
        </>
      }
    >
      <form id="new-key" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="What uses it" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Website availability feed" />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-field-line bg-white/70 px-3.5 py-3 text-sm">
          <input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} className="mt-0.5 size-[18px] accent-accent" />
          <span>
            <span className="block font-medium">Can also make and change bookings</span>
            <span className="block text-xs text-muted">Leave off for anything that only reads availability or prices.</span>
          </span>
        </label>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
