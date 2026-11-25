import { formatDateTime } from '../domain/time'

/**
 * The audit timeline (PRD §11.3 Screen 20, §23.6): every change to a record,
 * with who made it, when, and why — one narrative, newest first.
 *
 * Reasons are quoted in full. They are the part an operator reads months later
 * when a customer disputes a refund.
 *
 * @param {{
 *   events: { id: string, at: string, actor: string, action: string, reason?: string }[],
 *   timeZone: string,
 * }} props
 */
export function AuditTimeline({ events, timeZone }) {
  const ordered = [...events].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <ol className="relative">
      {ordered.map((event, i) => (
        <li key={event.id} className="relative flex gap-4 pb-5 last:pb-0">
          {i < ordered.length - 1 && (
            <span aria-hidden="true" className="absolute top-4 bottom-0 left-[5px] w-px bg-hairline" />
          )}
          <span
            aria-hidden="true"
            className={
              'relative z-10 mt-1.5 size-[11px] shrink-0 rounded-full ' +
              (i === 0 ? 'bg-accent ring-4 ring-accent-wash' : 'bg-[#b8c6da]')
            }
          />
          <div className="min-w-0">
            <p className="text-sm text-ink">{event.action}</p>
            {event.reason && (
              <p className="mt-1 rounded-lg bg-[#f3f6fa] px-3 py-2 text-[13px] leading-relaxed text-ink-soft">
                “{event.reason}”
              </p>
            )}
            <p className="mt-1 text-xs text-muted">
              {event.actor} · <time dateTime={event.at}>{formatDateTime(event.at, timeZone, 'medium')}</time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
