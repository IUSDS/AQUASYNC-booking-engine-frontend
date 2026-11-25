import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { Field, Input, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { useClock } from '../../../hooks/useClock'
import { replayDeliveries, rotateSecret, sendTestEvent, setWebhookStatus } from '../../../api/webhooks'
import { API_VERSION, EVENT_TYPES, MAX_ATTEMPTS, RETRY_MINUTES, deliveryLabel, owedDead, webhookBody, webhookHealth } from '../../../domain/events'
import { formatDateTime } from '../../../domain/time'
import { liveParams } from '../../../lib/url'
import { DeleteWebhookDialog, SecretDialog, WebhookFormDialog } from './WebhookDialogs'
import { DeliveryDialog } from './DeliveryDialog'

const VIEWS = [
  { path: '', label: 'Webhooks' },
  { path: 'deliveries', label: 'Delivery log' },
  { path: 'events', label: 'Event catalog' },
]

/**
 * Integrations (PRD §11.3 Screen 32, owner): webhook subscriptions with their
 * signing secrets, the delivery log — every attempt, what was sent and what
 * came back, with retry and one-click replay — and the event catalog other
 * systems build against.
 */
export function IntegrationsPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const now = useClock(15000)
  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/integrations" replace />
  const since = new Date(Date.parse(now) - 7 * 86400000).toISOString()
  const recent = state.webhookDeliveries.filter((d) => d.createdAt >= since)
  const ok = recent.filter((d) => d.status === 'succeeded').length
  const dead = owedDead(state).length
  const retrying = state.webhookDeliveries.filter((d) => d.status === 'retrying').length

  return (
    <>
      <PageHeader eyebrow="Workspace" title="Integrations" sub="Other systems hear what happens here the moment it does: each event is signed, retried with backoff if the endpoint is down, and kept for replay." />
      <StatStrip
        items={[
          { label: 'Endpoints', value: state.webhooks.length, hint: `${state.webhooks.filter((w) => w.status === 'active').length} on · ${state.webhooks.filter((w) => w.status === 'paused').length} paused` },
          { label: 'Delivered · 7 days', value: recent.length ? `${Math.round((ok / recent.length) * 100)}%` : '—', hint: `${ok} of ${recent.length} deliveries` },
          { label: 'Retrying', value: retrying, hint: retrying ? 'Backing off, will try again' : 'Nothing waiting', tone: retrying ? 'alert' : 'default' },
          { label: 'Dead-lettered', value: dead, hint: dead ? 'Out of attempts — replay when fixed' : 'None', tone: dead ? 'alert' : 'default' },
        ]}
      />
      <Tabs
        label="Integrations sections"
        className="mb-6"
        items={VIEWS.map((v) => ({ key: v.path || 'webhooks', label: v.label, to: `/integrations${v.path ? `/${v.path}` : ''}`, end: true, count: v.path === 'deliveries' ? dead + retrying || undefined : undefined }))}
      />
      {view === '' && <WebhooksView state={state} now={now} />}
      {view === 'deliveries' && <DeliveriesView state={state} />}
      {view === 'events' && <CatalogView state={state} />}
    </>
  )
}

/**
 * @param {{ state: import('../../../api/store').WorkspaceState, now: string }} props
 */
function WebhooksView({ state, now }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {null | { kind: 'add' } | { kind: 'edit' | 'pause' | 'delete', id: string } | { kind: 'secret', secret: string, title: string }} */ (null))
  const tz = state.workspace.timezone
  const done = (/** @type {string} */ m, /** @type {string | undefined} */ secret) => {
    toast(m)
    setDialog(secret ? { kind: 'secret', secret, title: 'Your signing secret' } : null)
  }
  const target = dialog && 'id' in dialog ? state.webhooks.find((w) => w.id === dialog.id) : null

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button variant="primary" onClick={() => setDialog({ kind: 'add' })}>
          <Icon name="plus" size={16} />
          Add endpoint
        </Button>
      </div>
      {state.webhooks.length ? (
        <div className="grid gap-4">
          {state.webhooks.map((w) => {
            const h = webhookHealth(state, w.id, now)
            const last = h.last?.attempts.at(-1)
            return (
              <Panel key={w.id} className="mb-0 p-6 max-[600px]:p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-[18px] font-medium tracking-[-0.3px]">{w.description}</span>
                      <StatusBadge status={w.status === 'active' ? 'Active' : 'Paused'} />
                      {w.status === 'active' && <StatusBadge status={h.label} />}
                    </p>
                    <p className="mt-1 font-mono text-[12.5px] break-all text-ink-soft">{w.url}</p>
                    <p className="mt-2 text-[13px] text-muted">
                      {w.events.includes('*') ? 'Every event' : w.events.join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="small"
                      onClick={() => {
                        const r = sendTestEvent(w.id)
                        toast(r.ok ? (r.delivered ? `Test delivered · HTTP ${r.code}` : `Test refused · HTTP ${r.code || 'no answer'}`) : r.error)
                      }}
                    >
                      Send test event
                    </Button>
                    <Button size="small" onClick={() => setDialog({ kind: 'edit', id: w.id })}>
                      Edit
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        const r = rotateSecret(w.id)
                        if (!r.ok) return toast(r.error)
                        setDialog({ kind: 'secret', secret: /** @type {string} */ (r.secret), title: 'New signing secret' })
                      }}
                    >
                      Rotate secret
                    </Button>
                    {w.status === 'active' ? (
                      <Button size="small" onClick={() => setDialog({ kind: 'pause', id: w.id })}>
                        Pause
                      </Button>
                    ) : (
                      <Button
                        size="small"
                        variant="primary"
                        onClick={() => {
                          const r = setWebhookStatus(w.id, { status: 'active', reason: '' })
                          toast(r.ok ? 'Turned back on' : r.error)
                        }}
                      >
                        Turn on
                      </Button>
                    )}
                    <Button size="small" variant="danger" onClick={() => setDialog({ kind: 'delete', id: w.id })}>
                      Delete
                    </Button>
                  </div>
                </div>
                <dl className="mt-5 grid grid-cols-4 gap-4 border-t border-line pt-4 text-[13px] max-[900px]:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted">Last delivery</dt>
                    <dd className="mt-0.5">{last ? `${formatDateTime(last.at, tz, 'medium')} · ${last.code || 'no answer'}` : 'None yet'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Last 7 days</dt>
                    <dd className="mt-0.5">{h.rate === null ? 'Nothing sent' : `${h.rate}% of ${h.recent} delivered`}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Signing secret</dt>
                    <dd className="mt-0.5 font-mono">{w.secretHint}</dd>
                    {w.previousSecretUntil && w.previousSecretUntil > now && <CellSub>Old secret also accepted until {formatDateTime(w.previousSecretUntil, tz, 'medium')}</CellSub>}
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Since</dt>
                    <dd className="mt-0.5">
                      {formatDateTime(w.createdAt, tz, 'medium')} · {w.createdBy}
                    </dd>
                  </div>
                </dl>
                {w.status === 'paused' && <Notice className="mt-4">Paused {w.pausedAt ? formatDateTime(w.pausedAt, tz, 'medium') : ''} — “{w.pausedReason}”. Events while it’s paused aren’t queued for it.</Notice>}
                {(h.dead > 0 || h.retrying > 0) && (
                  <Notice
                    tone="critical"
                    className="mt-4"
                    title={`${h.dead ? `${h.dead} dead-lettered` : ''}${h.dead && h.retrying ? ' · ' : ''}${h.retrying ? `${h.retrying} retrying` : ''}`}
                    action={
                      <Link to={`/integrations/deliveries?webhook=${w.id}&status=${h.dead ? 'dead' : 'retrying'}`} className="text-[13px] font-semibold underline">
                        See them
                      </Link>
                    }
                  >
                    The endpoint last answered {last?.code || 'nothing'}{last?.body ? `: ${last.body.slice(0, 140)}` : ''}
                  </Notice>
                )}
              </Panel>
            )
          })}
        </div>
      ) : (
        <Panel>
          <EmptyState icon="grid" title="No endpoints yet" action={<Button onClick={() => setDialog({ kind: 'add' })}>Add endpoint</Button>}>
            Add one to send bookings, payments and trip-day events to your accounting, CRM or chat.
          </EmptyState>
        </Panel>
      )}

      {dialog?.kind === 'add' && <WebhookFormDialog onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'edit' && target && <WebhookFormDialog webhook={target} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'secret' && <SecretDialog secret={dialog.secret} title={dialog.title} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && target && (
        <DeleteWebhookDialog webhook={target} waiting={state.webhookDeliveries.filter((d) => d.webhookId === target.id && (d.status === 'pending' || d.status === 'retrying')).length} onClose={() => setDialog(null)} onDone={done} />
      )}
      {dialog?.kind === 'pause' && target && (
        <ReasonDialog
          title="Pause this endpoint?"
          description={target.url}
          notice="Nothing is sent or queued for it while it’s paused. Turn it back on and it picks up with the next event."
          label="Why?"
          confirmLabel="Pause"
          onConfirm={(reason) => setWebhookStatus(target.id, { status: 'paused', reason })}
          onClose={() => setDialog(null)}
          onDone={() => done('Paused')}
        />
      )}
    </>
  )
}

/** @param {{ state: import('../../../api/store').WorkspaceState }} props */
function DeliveriesView({ state }) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const tz = state.workspace.timezone
  const f = { webhook: params.get('webhook') ?? '', status: params.get('status') ?? '', type: params.get('type') ?? '', q: params.get('q') ?? '' }
  /** @param {Record<string, string>} patch */
  const update = (patch) => {
    const next = liveParams()
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }
  const events = new Map(state.events.map((e) => [e.id, e]))
  const hooks = new Map(state.webhooks.map((w) => [w.id, w]))
  const q = f.q.trim().toLowerCase()
  const rows = [...state.webhookDeliveries]
    .filter((d) => {
      const e = events.get(d.eventId)
      if (f.webhook && d.webhookId !== f.webhook) return false
      if (f.status && d.status !== f.status) return false
      if (f.type && e?.type !== f.type) return false
      return !q || `${e?.id ?? ''} ${e?.subject ?? ''} ${e?.type ?? ''}`.toLowerCase().includes(q)
    })
    .sort((a, b) => (b.attempts.at(-1)?.at ?? b.createdAt).localeCompare(a.attempts.at(-1)?.at ?? a.createdAt))
  const open = state.webhookDeliveries.find((d) => d.id === params.get('delivery'))
  const owed = new Set(owedDead(state).map((d) => d.id))
  const replayable = rows.filter((d) => owed.has(d.id))

  return (
    <Panel>
      <div className="flex flex-col gap-4 px-6 pt-6 pb-5 max-[600px]:px-4">
        <p className="text-[13px] text-muted">Every delivery, newest first — open one to see exactly what was sent, and what came back each time.</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            label="Delivery status"
            value={f.status}
            onChange={(k) => update({ status: k })}
            items={[
              { key: '', label: 'All' },
              { key: 'succeeded', label: 'Delivered' },
              { key: 'retrying', label: 'Retrying', count: state.webhookDeliveries.filter((d) => d.status === 'retrying').length || undefined },
              { key: 'dead', label: 'Dead-lettered', count: owed.size || undefined },
            ]}
          />
          {replayable.length > 0 && (
            <Button
              variant="primary"
              onClick={() => {
                const r = replayDeliveries(replayable.map((d) => d.id))
                toast(r.ok ? `Replayed ${replayable.length} · ${r.delivered} delivered${r.failed ? ` · ${r.failed} still refused` : ''}` : r.error)
              }}
            >
              <Icon name="repeat" size={15} />
              Replay {replayable.length} dead-lettered
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Search" className="min-w-[220px] flex-[2] max-[600px]:min-w-full">
            <Input type="search" value={f.q} onChange={(e) => update({ q: e.target.value })} placeholder="Event id or booking" />
          </Field>
          <Field label="Endpoint" className="min-w-[200px] flex-1">
            <Select value={f.webhook} onChange={(e) => update({ webhook: e.target.value })}>
              <option value="">Any endpoint</option>
              {state.webhooks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.description}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Event" className="min-w-[200px] flex-1">
            <Select value={f.type} onChange={(e) => update({ type: e.target.value })}>
              <option value="">Any event</option>
              {Object.keys(EVENT_TYPES).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
              <option value="TEST_EVENT">TEST_EVENT</option>
            </Select>
          </Field>
        </div>
      </div>
      {rows.length ? (
        <Table label="Deliveries">
          <thead>
            <tr>
              <Th>Last attempt</Th>
              <Th>Event</Th>
              <Th>Endpoint</Th>
              <Th>Status</Th>
              <Th>Response</Th>
              <Th>
                <span className="sr-only">Inspect</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const e = events.get(d.eventId)
              const last = d.attempts.at(-1)
              return (
                <tr key={d.id}>
                  <Td className="whitespace-nowrap">
                    {last ? formatDateTime(last.at, tz, 'medium') : 'Waiting'}
                    <CellSub>
                      Attempt {d.attempts.length} of {d.test ? 1 : MAX_ATTEMPTS}
                      {d.replayOf ? ' · replay' : ''}
                    </CellSub>
                  </Td>
                  <Td>
                    <span className="font-mono text-[12.5px]">{e?.type}</span>
                    <CellSub>
                      {e?.id} · {e?.subject}
                    </CellSub>
                  </Td>
                  <Td>{hooks.get(d.webhookId)?.description ?? <span className="text-muted">Deleted endpoint</span>}</Td>
                  <Td>
                    <StatusBadge status={deliveryLabel(d)} />
                    {d.status === 'retrying' && d.nextAttemptAt && <CellSub>Next {formatDateTime(d.nextAttemptAt, tz, 'medium')}</CellSub>}
                    {d.status === 'dead' && !owed.has(d.id) && hooks.has(d.webhookId) && <CellSub>Replayed and delivered since</CellSub>}
                  </Td>
                  <Td className="font-mono text-[12.5px]">{last ? `${last.code || '—'} · ${last.ms} ms` : '—'}</Td>
                  <Td align="right">
                    <Button size="small" onClick={() => update({ delivery: d.id })}>
                      Inspect
                    </Button>
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="grid" title="No deliveries match">
          Try another filter.
        </EmptyState>
      )}
      {open && <DeliveryDialog delivery={open} state={state} onClose={() => update({ delivery: '' })} />}
    </Panel>
  )
}

/** @param {{ state: import('../../../api/store').WorkspaceState }} props */
function CatalogView({ state }) {
  const groups = [...new Set(Object.values(EVENT_TYPES).map((e) => e.group))]
  const latest = (/** @type {string} */ type) => [...state.events].reverse().find((e) => e.type === type)
  const subscribers = (/** @type {string} */ type) => state.webhooks.filter((w) => w.events.includes('*') || w.events.includes(type)).map((w) => w.description.split(' — ')[0])
  const [openType, setOpenType] = useState(/** @type {string | null} */ ('BOOKING_CONFIRMED'))

  return (
    <>
      <Panel>
        <PanelHead title="How deliveries work" sub={`Payload version ${API_VERSION}. Every event carries a stable id and a full snapshot, so a consumer never has to call back.`} />
        <PanelBody className="grid gap-3 text-[13px] leading-relaxed text-ink-soft">
          <p>
            Each event is a <code className="font-mono">POST</code> of JSON to your endpoint with <code className="font-mono">X-Event-Id</code>, <code className="font-mono">X-Api-Version</code> and{' '}
            <code className="font-mono">X-Signature: t=…,v1=…</code> — an HMAC-SHA256 of <code className="font-mono">{'{t}.{body}'}</code> with the endpoint’s secret. Verify it, and reject anything older than five minutes.
          </p>
          <p>
            Answer with any 2xx within 10 seconds. Otherwise it’s retried after {RETRY_MINUTES.map((m) => (m < 60 ? `${m} min` : `${m / 60} h`)).join(', ')} — {MAX_ATTEMPTS} attempts in all — then dead-lettered for replay. Events can arrive more than once and out of order: use the event id to
            ignore repeats.
          </p>
          <p>Events are written in the same transaction as the change they describe. Booking events carry the booking as it is after the change.</p>
        </PanelBody>
      </Panel>
      {groups.map((g) => (
        <Panel key={g}>
          <PanelHead title={g} />
          <ul className="grid">
            {Object.entries(EVENT_TYPES)
              .filter(([, e]) => e.group === g)
              .map(([type, e]) => {
                const sample = latest(type)
                const subs = subscribers(type)
                const expanded = openType === type
                return (
                  <li key={type} className="border-t border-line px-6 py-4 first:border-t-0 max-[600px]:px-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[13px] font-semibold">{type}</p>
                        <p className="mt-1 text-[13px] text-ink-soft">{e.when}</p>
                        <p className="mt-1 text-xs text-muted">{subs.length ? `Sent to ${subs.join(', ')}` : 'No endpoint subscribes to it'}</p>
                      </div>
                      <Button size="small" onClick={() => setOpenType(expanded ? null : type)} aria-expanded={expanded}>
                        {expanded ? 'Hide payload' : 'Example payload'}
                      </Button>
                    </div>
                    {expanded && (
                      <pre className="mt-3 max-h-[360px] overflow-auto rounded-[14px] bg-deep px-4 py-3 font-mono text-[11.5px] leading-relaxed text-[#dfe7f5]">
                        {sample ? webhookBody(sample, state.workspace.company) : JSON.stringify({ id: 'ev_…', event: type, occurred_at: '…', api_version: API_VERSION, company: state.workspace.company, data: { '…': '…' } }, null, 2)}
                      </pre>
                    )}
                  </li>
                )
              })}
          </ul>
        </Panel>
      ))}
    </>
  )
}
