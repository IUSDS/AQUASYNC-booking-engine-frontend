import { Icon } from '../ui/Icon'
import { useClock } from '../hooks/useClock'
import { formatTime } from '../domain/time'
import { cx } from '../lib/cx'

/**
 * A checkout hold, counting down (PRD §7.3 — "hold (countdown)"). The seats
 * come back on their own when it runs out; this says how long that is.
 *
 * Minutes, not seconds: staff read it to decide whether to wait for the
 * customer, and a ticking clock on a calendar is noise.
 *
 * @param {{ expiresAt: string, timeZone: string, className?: string }} props
 */
export function HoldCountdown({ expiresAt, timeZone, className }) {
  const now = useClock(15000)
  const minutes = Math.ceil((new Date(expiresAt).getTime() - new Date(now).getTime()) / 60000)
  const until = formatTime(expiresAt, timeZone)

  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full bg-status-active-bg px-2.5 py-1 text-[11px] font-medium text-status-active-fg tabular-nums',
        className,
      )}
    >
      <Icon name="clock" size={12} />
      <time dateTime={expiresAt}>
        {minutes > 1 ? `${minutes} min left` : minutes === 1 ? 'Under a minute left' : 'Releasing now'}
      </time>
      <span className="sr-only">, held until {until}</span>
    </span>
  )
}
