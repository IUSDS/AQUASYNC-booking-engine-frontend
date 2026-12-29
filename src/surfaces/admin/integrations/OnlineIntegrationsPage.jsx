import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Modal } from '../../../ui/Modal'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { Field, Input, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { BookingLink } from '../../../components/BookingLink'
import { ShownOnceDialog } from '../../../components/ShownOnceDialog'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { DELIVERY_PAGE, DELIVERY_STATES, WEBHOOK_EVENTS, addWebhook, needsKey, readDeliveries, readWebhooks, removeWebhook, sendAgain } from '../../../api/liveWebhooks'
import { formatDateTime } from '../../../domain/time'
import { liveParams } from '../../../lib/url'
import { useReport } from '../reports/useReport'

/**
 * @typedef {import('../../../api/liveWebhooks').Webhook} Webhook
 * @typedef {import('../../../api/liveWebhooks').Delivery} Delivery
 */

const VIEWS = [
  { path: '', label: 'Webhooks' },
  { path: 'deliveries', label: 'Delivery log' },
  { path: 'events', label: 'Events' },
]

const EVENTS = Object.entries(WEBHOOK_EVENTS)
const isSent = (/** @type {{ sent?: boolean }} */ e) => e.sent !== false
const GROUPS = [...new Set(EVENTS.map(([, e]) => e.group))]

/**
 * Integrations when the console is connected: the booking service's webhooks
 * and what it sent them. The service has no way to edit or pause one, change
 * its secret or send a test, so a webhook is changed by adding another and
 * removing it.
 */
export function OnlineIntegrationsPage() {
  const { view = '' } = useParams()
  const { data, error, failure, retry } = useReport(readWebhooks, {})
  const hooks = /** @type {Webhook[] | null} */ (data)
  if (!VIEWS.some((v) => v.path === view)) return <Navigate to="/integrations" replace />

  return (
    <>
      <PageHeader eyebrow="Workspace" title="Integrations" sub="Other systems hear what happens here as it happens. Each message is signed, and sent again if the other end is down." />
      <Tabs
        label="Integrations sections"
        className="mb-6"
        items={VIEWS.map((v) => ({ key: v.path || 'webhooks', label: v.label, to: `/integrations${v.path ? `/${v.path}` : ''}`, end: true }))}
      />
      {view === 'events' ? (
        <EventsView />
      ) : needsKey(failure) ? (
        <KeyNeeded retry={retry} />
      ) : error ? (
        <Panel>
          <EmptyState icon="warning" title="The webhooks couldn’t be read" action={<Button onClick={retry}>Try again</Button>}>
            {error}
          </EmptyState>
        </Panel>
      ) : !hooks ? (
        <p className="text-[13px] text-muted">Reading the webhooks…</p>
      ) : view === 'deliveries' ? (
        <DeliveriesView hooks={hooks} />
      ) : (
        <WebhooksView hooks={hooks} reread={retry} />
      )}
    </>
  )
}

/** The console has no key for webhooks yet: how to give it one. @param {{ retry: () => void }} props */
function KeyNeeded({ retry }) {
  return (
    <Panel className="p-7 max-[600px]:p-4">
      <h2 className="font-display text-[20px] font-medium tracking-[-0.3px]">The console needs its own API key for webhooks</h2>
      <p className="mt-1 max-w-[62ch] text-sm text-muted">The booking service opens webhooks with a key you make, kept on the server that runs this console. Set it up once:</p>
      <ol className="mt-4 grid list-decimal gap-2 pl-5 text-sm">
        <li>
          Make a key that can add and remove webhooks in{' '}
          <Link to="/settings/api-keys" className="font-medium text-accent hover:underline">
            Settings, API keys
          </Link>
          , and copy it.
        </li>
        <li>
          Save it as <code className="font-mono text-[13px]">WEBHOOK_API_KEY</code> in the console’s hosting settings, marked sensitive. On your own machine, it goes in <code className="font-mono text-[13px]">.env.local</code>.
        </li>
        <li>Deploy again, or restart the console on your machine.</li>
      </ol>
      <Button className="mt-5" onClick={retry}>
        Check again
      </Button>
    </Panel>
  )
}

/** @param {{ hooks: Webhook[], reread: () => void }} props */
function WebhooksView({ hooks, reread }) {
  const toast = useToast()
  const { workspace } = useWorkspace()
  const [dialog, setDialog] = useState(/** @type {null | { kind: 'add' } | { kind: 'remove', hook: Webhook } | { kind: 'secret', secret: string }} */ (null))

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button variant="primary" onClick={() => setDialog({ kind: 'add' })}>
          <Icon name="plus" size={16} />
          Add webhook
        </Button>
      </div>
      {hooks.length ? (
        <div className="grid gap-4">
          {hooks.map((w) => (
            <Panel key={w.id} className="mb-0 p-6 max-[600px]:p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[18px] font-medium tracking-[-0.3px]">{w.description || 'Webhook'}</span>
                    <StatusBadge status={w.active ? 'Active' : 'Switched off'} />
                  </p>
                  <p className="mt-1 font-mono text-[12.5px] break-all text-ink-soft">{w.url}</p>
                  <p className="mt-2 font-mono text-[12px] text-muted">{w.events.join(' · ')}</p>
                  <p className="mt-2 text-xs text-muted">Added {formatDateTime(w.createdAt, workspace.timezone, 'medium')}</p>
                  {!w.active && <p className="mt-2 text-[13px] text-status-critical-fg">The booking service switched this off. Remove it and add it again to start sending.</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="small" as={Link} to={`/integrations/deliveries?webhook=${w.id}`}>
                    What was sent
                  </Button>
                  <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'remove', hook: w })}>
                    Remove
                  </Button>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel>
          <EmptyState icon="link" title="No webhooks yet">
            Add one to tell another system, such as your accounts or a mailing list, when a booking is made or paid.
          </EmptyState>
        </Panel>
      )}

      {dialog?.kind === 'add' && (
        <AddDialog
          onClose={() => setDialog(null)}
          onDone={(secret) => {
            setDialog({ kind: 'secret', secret })
            reread()
          }}
        />
      )}
      {dialog?.kind === 'remove' && (
        <ReasonDialog
          title="Remove this webhook?"
          description={dialog.hook.url}
          notice="Nothing more is sent to it, and its delivery log goes with it. Its signing secret can’t be used again."
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Remove webhook"
          confirmVariant="destructive"
          onConfirm={() => removeWebhook(dialog.hook.id)}
          onClose={() => setDialog(null)}
          onDone={() => {
            toast('Webhook removed')
            setDialog(null)
            reread()
          }}
        />
      )}
      {dialog?.kind === 'secret' && (
        <ShownOnceDialog
          title="The webhook’s signing secret"
          label="Signing secret"
          value={dialog.secret}
          description="Copy it into the other system now. It won’t be shown again. If it’s lost, remove the webhook and add it again."
          onClose={() => setDialog(null)}
        >
          <Notice>
            To check a message came from here, compute the HMAC-SHA256 of <code className="font-mono">{'{t}.{body}'}</code> with this secret and compare it with <code className="font-mono">v1</code> in the <code className="font-mono">X-AquaSync-Signature</code> header. Refuse one whose
            time, <code className="font-mono">t</code>, is far from your clock.
          </Notice>
        </ShownOnceDialog>
      )}
    </>
  )
}

/** @param {{ onClose: () => void, onDone: (secret: string) => void }} props */
function AddDialog({ onClose, onDone }) {
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  const [events, setEvents] = useState(['BOOKING_CONFIRMED', 'BOOKING_CANCELLED'])
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const choices = EVENTS.filter(([, e]) => isSent(e))

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const r = await addWebhook({ url, description, events })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onDone(r.secret)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title="Add a webhook"
      description="The booking service posts each event you choose to this address, from the next one on."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="add-webhook" disabled={busy}>
            {busy ? 'Adding…' : 'Add webhook'}
          </Button>
        </>
      }
    >
      <form id="add-webhook" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Address" hint="Starts with https://, on a public site." required>
          <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" autoComplete="off" spellCheck={false} className="font-mono text-[13px]" />
        </Field>
        <Field label="What it’s for">
          <Input value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Accounting sync" />
        </Field>
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-[13px] font-medium text-ink-soft">Events</legend>
          <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
            {GROUPS.map((g) => (
              <div key={g}>
                <p className="mb-1.5 text-xs font-semibold text-muted">{g}</p>
                <div className="grid gap-1.5">
                  {choices
                    .filter(([, e]) => e.group === g)
                    .map(([k]) => (
                      <label key={k} className="flex cursor-pointer items-center gap-2 font-mono text-[12px]">
                        <input
                          type="checkbox"
                          checked={events.includes(k)}
                          onChange={(e) => {
                            setEvents(e.target.checked ? [...events, k] : events.filter((x) => x !== k))
                            setError(null)
                          }}
                          className="size-4 accent-accent"
                        />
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

/** What was sent to one webhook, newest first. @param {{ hooks: Webhook[] }} props */
function DeliveriesView({ hooks }) {
  const toast = useToast()
  const state = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [busy, setBusy] = useState('')
  const hook = hooks.find((w) => w.id === params.get('webhook')) ?? hooks[0] ?? null
  const f = { state: params.get('state') ?? '', event: params.get('event') ?? '' }
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const { data, error, retry } = useReport(readDeliveries, hook ? { webhookId: hook.id, ...f, offset: (page - 1) * DELIVERY_PAGE } : null)
  const rows = /** @type {Delivery[] | null} */ (/** @type {any} */ (data)?.rows ?? null)
  const more = Boolean(/** @type {any} */ (data)?.more)
  const tz = state.workspace.timezone
  const bookings = new Map(state.bookings.map((b) => [b.api?.id, b.id]))

  /** @param {Record<string, string>} patch */
  const update = (patch) => {
    const next = liveParams()
    if (!('page' in patch)) next.delete('page')
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  if (!hook) {
    return (
      <Panel>
        <EmptyState icon="link" title="Nothing has been sent">
          Add a webhook first. What it’s sent appears here.
        </EmptyState>
      </Panel>
    )
  }

  const again = async (/** @type {Delivery} */ d) => {
    setBusy(d.id)
    const r = await sendAgain(hook.id, d.id)
    setBusy('')
    toast(r.ok ? 'Queued to send again' : r.error)
    if (r.ok) retry()
  }

  return (
    <Panel>
      <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-5 max-[600px]:px-4">
        <Field label="Webhook" className="min-w-[240px] flex-[2]">
          <Select value={hook.id} onChange={(e) => update({ webhook: e.target.value })}>
            {hooks.map((w) => (
              <option key={w.id} value={w.id}>
                {w.description || w.url}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="State" className="min-w-[150px] flex-1">
          <Select value={f.state} onChange={(e) => update({ state: e.target.value })}>
            <option value="">Any state</option>
            {Object.entries(DELIVERY_STATES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Event" className="min-w-[200px] flex-1">
          <Select value={f.event} onChange={(e) => update({ event: e.target.value })}>
            <option value="">Any event</option>
            {hook.events.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </Field>
        <Button onClick={retry}>
          <Icon name="repeat" size={16} />
          Refresh
        </Button>
      </div>
      {error ? (
        <EmptyState icon="warning" title="The log couldn’t be read" action={<Button onClick={retry}>Try again</Button>}>
          {error}
        </EmptyState>
      ) : !rows ? (
        <p className="px-6 py-8 text-[13px] text-muted">Reading the log…</p>
      ) : rows.length ? (
        <Table label="Deliveries">
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Event</Th>
              <Th>State</Th>
              <Th>Tries</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <Td className="whitespace-nowrap">{formatDateTime(d.at, tz, 'medium')}</Td>
                <Td>
                  <span className="font-mono text-[12.5px]">{d.event}</span>
                  {bookings.has(d.about.id) && (
                    <CellSub>
                      <BookingLink bookingId={/** @type {string} */ (bookings.get(d.about.id))} className="text-accent hover:underline">
                        {bookings.get(d.about.id)}
                      </BookingLink>
                    </CellSub>
                  )}
                </Td>
                <Td>
                  <StatusBadge status={DELIVERY_STATES[d.state] ?? d.state} />
                  {d.state !== 'delivered' && d.error && <CellSub>{d.error}</CellSub>}
                  {d.state === 'failed' && d.nextAt && <CellSub>Next try {formatDateTime(d.nextAt, tz, 'medium')}</CellSub>}
                </Td>
                <Td className="tabular-nums">{d.attempts}</Td>
                <Td align="right">
                  {hook.active && d.state !== 'pending' && d.state !== 'delivering' && (
                    <Button size="small" disabled={busy === d.id} onClick={() => again(d)}>
                      {busy === d.id ? 'Queuing…' : 'Send again'}
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="link" title="Nothing here">
          {f.state || f.event ? 'No deliveries match.' : 'Nothing has happened since this webhook was added.'}
        </EmptyState>
      )}
      {(page > 1 || more) && (
        <div className="flex items-center justify-between gap-3 border-t border-line-soft/70 px-6 py-4 text-[13px]">
          <Button size="small" disabled={page === 1} onClick={() => update({ page: page > 2 ? String(page - 1) : '' })}>
            Newer
          </Button>
          <span className="text-muted">Page {page}</span>
          <Button size="small" disabled={!more} onClick={() => update({ page: String(page + 1) })}>
            More
          </Button>
        </div>
      )}
    </Panel>
  )
}

function EventsView() {
  return (
    <Panel>
      <PanelHead title="Events" sub="What the booking service can tell another system about." />
      <Table label="Events">
        <thead>
          <tr>
            <Th>Event</Th>
            <Th>Sent when</Th>
          </tr>
        </thead>
        <tbody>
          {EVENTS.map(([k, e]) => (
            <tr key={k}>
              <Td className="font-mono text-[12.5px]">{k}</Td>
              <Td>
                {e.when}
                {!isSent(e) && <CellSub>Not sent yet</CellSub>}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}
