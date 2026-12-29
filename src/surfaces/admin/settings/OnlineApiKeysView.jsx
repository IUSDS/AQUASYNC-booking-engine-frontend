import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { EmptyState } from '../../../ui/EmptyState'
import { Notice } from '../../../ui/Notice'
import { Modal } from '../../../ui/Modal'
import { Checkbox, Field, Input, Select } from '../../../ui/Field'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { ShownOnceDialog } from '../../../components/ShownOnceDialog'
import { useToast } from '../../../hooks/useToast'
import { GRACE, KEY_SCOPES, makeApiKey, readApiKeys, revokeKey, rotateKey } from '../../../api/apiKeys'
import { formatDateTime } from '../../../domain/time'
import { useReport } from '../reports/useReport'

/** @typedef {import('../../../api/apiKeys').ApiKey} ApiKey */

const STATUS = { active: 'Active', revoked: 'Revoked', expired: 'Expired' }

/**
 * API keys when the console is connected: the booking service's own. A key
 * lets another system manage webhooks; it opens nothing else.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function OnlineApiKeysView({ state }) {
  const toast = useToast()
  const tz = state.workspace.timezone
  const { data, error, failure, retry } = useReport(readApiKeys, {})
  const keys = /** @type {ApiKey[] | null} */ (data)
  const [dialog, setDialog] = useState(/** @type {null | { kind: 'new' } | { kind: 'revoke' | 'rotate', key: ApiKey } | { kind: 'shown', value: string }} */ (null))
  const show = (/** @type {string} */ value) => {
    setDialog({ kind: 'shown', value })
    retry()
  }

  return (
    <>
      <Panel>
        <PanelHead
          title="API keys"
          sub="For another system that manages this company’s webhooks. A key opens nothing else."
          action={
            <Button variant="primary" size="small" onClick={() => setDialog({ kind: 'new' })} disabled={!keys}>
              <Icon name="plus" size={14} />
              New key
            </Button>
          }
        />
        {error ? (
          <EmptyState icon="warning" title="The keys couldn’t be read" action={<Button onClick={retry}>Try again</Button>}>
            {failure?.status === 404 ? 'API keys aren’t turned on in the booking service.' : error}
          </EmptyState>
        ) : !keys ? (
          <p className="px-6 py-8 text-[13px] text-muted">Reading the keys…</p>
        ) : keys.length ? (
          <Table label="API keys">
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Key</Th>
                <Th>Can</Th>
                <Th>Last used</Th>
                <Th>State</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} className={k.status === 'active' ? undefined : 'opacity-60'}>
                  <Td>
                    <span className="font-medium">{k.name}</span>
                    <CellSub>
                      Made {formatDateTime(k.createdAt, tz, 'medium')}
                      {k.createdBy && ` by ${k.createdBy}`}
                    </CellSub>
                  </Td>
                  <Td className="font-mono text-[12.5px]">{k.prefix}…</Td>
                  <Td>{k.scopes.map((s) => KEY_SCOPES[/** @type {keyof typeof KEY_SCOPES} */ (s)] ?? s).join(', ')}</Td>
                  <Td className="text-[13px]">{k.lastUsedAt ? formatDateTime(k.lastUsedAt, tz, 'medium') : 'Never'}</Td>
                  <Td>
                    <StatusBadge status={STATUS[k.status] ?? k.status} />
                    {k.status === 'active' && k.expiresAt && <CellSub>Until {formatDateTime(k.expiresAt, tz, 'medium')}</CellSub>}
                  </Td>
                  <Td align="right">
                    {k.status === 'active' && (
                      <span className="inline-flex gap-1.5">
                        {!k.replaced && (
                          <Button size="small" onClick={() => setDialog({ kind: 'rotate', key: k })}>
                            Replace
                          </Button>
                        )}
                        <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'revoke', key: k })}>
                          Revoke
                        </Button>
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="code" title="No API keys yet">
            The console needs one of its own before it can show webhooks.
          </EmptyState>
        )}
      </Panel>
      <p className="text-[13px] text-muted">
        Webhooks and what was sent to them are in{' '}
        <Link to="/integrations" className="font-medium text-accent hover:underline">
          Integrations
        </Link>
        .
      </p>

      {dialog?.kind === 'new' && <NewKeyDialog today={state.workspace.today} onClose={() => setDialog(null)} onDone={show} />}
      {dialog?.kind === 'rotate' && <RotateDialog apiKey={dialog.key} onClose={() => setDialog(null)} onDone={show} />}
      {dialog?.kind === 'revoke' && (
        <ReasonDialog
          title={`Revoke “${dialog.key.name}”?`}
          notice="Anything using this key stops working at once. It can’t be turned back on."
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Revoke key"
          confirmVariant="destructive"
          onConfirm={() => revokeKey(dialog.key.id)}
          onClose={() => setDialog(null)}
          onDone={() => {
            toast(`“${dialog.key.name}” revoked`)
            setDialog(null)
            retry()
          }}
        />
      )}
      {dialog?.kind === 'shown' && (
        <ShownOnceDialog
          title="Your new API key"
          label="API key"
          value={dialog.value}
          description="Copy it now. It won’t be shown again. If it’s lost, revoke it and make another."
          onClose={() => setDialog(null)}
        />
      )}
    </>
  )
}

/** @param {{ today: string, onClose: () => void, onDone: (key: string) => void }} props */
function NewKeyDialog({ today, onClose, onDone }) {
  const [name, setName] = useState('')
  const [write, setWrite] = useState(true)
  const [expiresOn, setExpiresOn] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const r = await makeApiKey({ name, write, expiresOn })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onDone(r.key)
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="New API key"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="new-key" disabled={busy}>
            {busy ? 'Making it…' : 'Make the key'}
          </Button>
        </>
      }
    >
      <form id="new-key" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="What will use it?" required>
          <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. This console" autoComplete="off" />
        </Field>
        <Checkbox label="Can add and remove webhooks" description="Off, it can only list them and what was sent." checked={write} onChange={(e) => setWrite(e.target.checked)} />
        <Field label="Last day it works" hint="Leave blank for no end date.">
          <Input type="date" min={today} value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/** @param {{ apiKey: ApiKey, onClose: () => void, onDone: (key: string) => void }} props */
function RotateDialog({ apiKey, onClose, onDone }) {
  const [grace, setGrace] = useState('1440')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const r = await rotateKey(apiKey.id, Number(grace))
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onDone(r.key)
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`Replace “${apiKey.name}”?`}
      description="Makes a new key that can do the same. Put it where the old one is used."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="rotate-key" disabled={busy}>
            {busy ? 'Making it…' : 'Make the new key'}
          </Button>
        </>
      }
    >
      <form id="rotate-key" onSubmit={submit} className="grid gap-4">
        <Field label="The old key" required>
          <Select value={grace} onChange={(e) => setGrace(e.target.value)}>
            {GRACE.map((g) => (
              <option key={g.minutes} value={g.minutes}>
                {g.label}
              </option>
            ))}
          </Select>
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
