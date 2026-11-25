import { useState } from 'react'
import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Field, Input } from '../../../ui/Field'
import { createWebhook, deleteWebhook, editWebhook } from '../../../api/webhooks'
import { EVENT_TYPES, urlProblem } from '../../../domain/events'

/**
 * @typedef {import('../../../api/store').WorkspaceState['webhooks'][number]} Webhook
 * @typedef {(message: string, secret?: string) => void} Done
 */

const GROUPS = [...new Set(Object.values(EVENT_TYPES).map((e) => e.group))]

/**
 * Add an endpoint, or change one. The address is checked as it's typed: HTTPS
 * to a public host only.
 *
 * @param {{ webhook?: Webhook | null, onClose: () => void, onDone: Done }} props
 */
export function WebhookFormDialog({ webhook = null, onClose, onDone }) {
  const [url, setUrl] = useState(webhook?.url ?? 'https://')
  const [description, setDescription] = useState(webhook?.description ?? '')
  const [events, setEvents] = useState(webhook?.events ?? ['BOOKING_CONFIRMED', 'BOOKING_CANCELLED'])
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const all = events.includes('*')
  const urlNote = url.length > 8 ? urlProblem(url) : null
  const toggle = (/** @type {string} */ k) => {
    setEvents(events.includes(k) ? events.filter((x) => x !== k) : [...events.filter((x) => x !== '*'), k])
    setError(null)
  }

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = webhook ? editWebhook(webhook.id, { url, description, events }) : createWebhook({ url, description, events })
    if (!r.ok) return setError(r.error)
    onDone(webhook ? 'Subscription saved' : 'Endpoint added', 'secret' in r ? r.secret : undefined)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={webhook ? 'Edit endpoint' : 'Add an endpoint'}
      description="AquaSync posts each event you choose to this address, signed with a secret only you and it know."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="webhook-dialog">
            {webhook ? 'Save' : 'Add endpoint'}
          </Button>
        </>
      }
    >
      <form id="webhook-dialog" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Endpoint address" error={urlNote} hint={urlNote ? undefined : 'HTTPS, to a public host. Redirects aren’t followed.'} required>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" spellCheck={false} className="font-mono text-[13px]" />
        </Field>
        <Field label="What it’s for" required>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Accounting sync" />
        </Field>
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-[13px] font-medium text-ink-soft">Events</legend>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input type="checkbox" checked={all} onChange={(e) => setEvents(e.target.checked ? ['*'] : [])} className="size-[18px] accent-accent" />
            Every event, including any added later
          </label>
          <div className="grid grid-cols-3 gap-4 max-[800px]:grid-cols-1">
            {GROUPS.map((g) => (
              <div key={g}>
                <p className="mb-1.5 text-xs font-semibold tracking-[0.4px] text-muted uppercase">{g}</p>
                <div className="grid gap-1.5">
                  {Object.entries(EVENT_TYPES)
                    .filter(([, e]) => e.group === g)
                    .map(([k]) => (
                      <label key={k} className="flex cursor-pointer items-center gap-2 font-mono text-[12px] has-disabled:cursor-default has-disabled:opacity-60">
                        <input type="checkbox" disabled={all} checked={all || events.includes(k)} onChange={() => toggle(k)} className="size-4 accent-accent" />
                        {k}
                      </label>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}

/**
 * The signing secret, shown this once (SDD §13.6 "shown once").
 *
 * @param {{ secret: string, title: string, onClose: () => void }} props
 */
export function SecretDialog({ secret, title, onClose }) {
  const [copied, setCopied] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description="Copy it into the receiving system now. It won’t be shown again — if it’s lost, rotate it."
      footer={
        <Button variant="primary" onClick={onClose}>
          I’ve saved it
        </Button>
      }
    >
      <div className="grid gap-3">
        <code className="block rounded-[14px] bg-deep px-4 py-3.5 font-mono text-[13px] break-all text-white" aria-label="Signing secret">
          {secret}
        </code>
        <Button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(secret)
              setCopied(true)
            } catch {
              setCopied(false)
            }
          }}
          className="self-start"
        >
          {copied ? 'Copied' : 'Copy secret'}
        </Button>
        <Notice>
          Verify each delivery: compute HMAC-SHA256 of <code className="font-mono">{'{t}.{body}'}</code> with this secret and compare it to <code className="font-mono">v1</code> in the <code className="font-mono">X-Signature</code> header. Reject anything older than five minutes.
        </Notice>
      </div>
    </Modal>
  )
}

/**
 * Delete a subscription, typing DELETE to confirm.
 *
 * @param {{ webhook: Webhook, waiting: number, onClose: () => void, onDone: Done }} props
 */
export function DeleteWebhookDialog({ webhook, waiting, onClose, onDone }) {
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = deleteWebhook(webhook.id, { confirm })
    if (!r.ok) return setError(r.error)
    onDone('Subscription deleted')
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Delete this endpoint?"
      description={webhook.url}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button variant="destructive" type="submit" form="delete-webhook">
            Delete
          </Button>
        </>
      }
    >
      <form id="delete-webhook" onSubmit={submit} noValidate className="grid gap-4">
        <Notice tone="warning">
          Nothing more is sent to it.{waiting ? ` ${waiting} deliver${waiting === 1 ? 'y' : 'ies'} still waiting won’t be sent.` : ''} Its delivery history stays in the log. To stop for a while instead, pause it.
        </Notice>
        <Field label="Type DELETE to confirm" required>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </Field>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
