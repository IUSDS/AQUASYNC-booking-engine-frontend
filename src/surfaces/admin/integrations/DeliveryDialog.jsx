import { Modal } from '../../../ui/Modal'
import { Button } from '../../../ui/Button'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { replayDeliveries, retryNow } from '../../../api/webhooks'
import { MAX_ATTEMPTS, deliveryLabel, webhookBody } from '../../../domain/events'
import { formatDateTime } from '../../../domain/time'

/**
 * Payload inspection (Screen 32): the exact request — headers, signature,
 * body — every attempt with what came back, and the way to retry or replay.
 *
 * @param {{
 *   delivery: import('../../../api/store').WorkspaceState['webhookDeliveries'][number],
 *   state: import('../../../api/store').WorkspaceState,
 *   onClose: () => void,
 * }} props
 */
export function DeliveryDialog({ delivery: d, state, onClose }) {
  const toast = useToast()
  const tz = state.workspace.timezone
  const event = state.events.find((e) => e.id === d.eventId)
  const webhook = state.webhooks.find((w) => w.id === d.webhookId)
  const last = d.attempts.at(-1)
  const body = event ? webhookBody(event, state.workspace.company) : ''

  return (
    <Modal
      open
      onClose={onClose}
      size="xwide"
      title={`${event?.type ?? 'Event'} → ${webhook?.description ?? 'a deleted endpoint'}`}
      description={`${event?.id ?? ''} · ${event?.subject ?? ''} · ${d.attempts.length} attempt${d.attempts.length === 1 ? '' : 's'}${d.replayOf ? ` · replay of ${d.replayOf}` : ''}`}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          {(d.status === 'retrying' || d.status === 'pending') && (
            <Button
              onClick={() => {
                const r = retryNow(d.id)
                toast(r.ok ? (r.delivered ? 'Delivered' : `Still failing · HTTP ${r.code}`) : r.error)
              }}
            >
              Try now
            </Button>
          )}
          {webhook && d.status !== 'pending' && (
            <Button
              variant="primary"
              onClick={() => {
                const r = replayDeliveries([d.id])
                toast(r.ok ? (r.delivered ? 'Replayed · delivered' : 'Replayed · the endpoint still refused it') : r.error)
              }}
            >
              Replay
            </Button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5 max-[900px]:grid-cols-1">
        <section className="min-w-0">
          <h3 className="text-[13px] font-semibold">Request</h3>
          <pre className="mt-2 overflow-x-auto rounded-[14px] bg-deep px-4 py-3 font-mono text-[11.5px] leading-relaxed text-[#dfe7f5]">
            {[
              `POST ${last?.url ?? webhook?.url ?? ''}`,
              'Content-Type: application/json',
              `X-Event-Id: ${event?.id ?? ''}`,
              `X-Api-Version: ${event?.apiVersion ?? ''}`,
              `X-Signature: ${last?.signature ?? '(signed when sent)'}`,
              '',
              body,
            ].join('\n')}
          </pre>
        </section>
        <section className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold">Attempts</h3>
            <StatusBadge status={deliveryLabel(d)} />
          </div>
          {d.attempts.length ? (
            <ol className="mt-2 grid gap-2">
              {d.attempts.map((a, i) => (
                <li key={i} className="rounded-[14px] bg-row-hover px-3.5 py-2.5 text-[13px]">
                  <p className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium">
                      {i + 1}. {formatDateTime(a.at, tz, 'medium')}
                    </span>
                    <span className={a.code >= 200 && a.code < 300 ? 'font-mono text-status-default-fg' : 'font-mono font-semibold text-status-critical-fg'}>
                      {a.code || 'No answer'} · {a.ms} ms
                    </span>
                  </p>
                  {a.body && <p className="mt-1 font-mono text-[11.5px] break-all text-ink-soft">{a.body}</p>}
                  {a.url && webhook && a.url !== webhook.url && <p className="mt-1 text-xs text-muted">Sent to {a.url} — the address has changed since.</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-[13px] text-muted">Not sent yet — it goes out within seconds.</p>
          )}
          <p className="mt-3 text-xs text-muted">
            {d.status === 'retrying' && d.nextAttemptAt
              ? `Next attempt ${formatDateTime(d.nextAttemptAt, tz, 'medium')} · attempt ${d.attempts.length + 1} of ${MAX_ATTEMPTS}.`
              : d.status === 'dead'
                ? `Gave up after ${d.attempts.length} attempts. Replay it once the endpoint is fixed.`
                : d.status === 'succeeded'
                  ? 'Delivered.'
                  : ''}
          </p>
        </section>
      </div>
    </Modal>
  )
}
