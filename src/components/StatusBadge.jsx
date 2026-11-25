import { TONE_CLASS, toneFor } from '../domain/status'
import { cx } from '../lib/cx'

/**
 * The one status badge (PRD §7.3, §28).
 *
 * Do not fork this per surface. The acceptance criteria require the same badge
 * in the console, the portal, the crew app, the dock tablet and email, and the
 * label always states the status in words so the tone is reinforcement rather
 * than the only signal.
 *
 * @param {{ status: string, className?: string }} props
 */
export function StatusBadge({ status, className }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-[20px] px-[11px] py-1.5 text-[11px] font-medium',
        TONE_CLASS[toneFor(status)],
        className,
      )}
    >
      {status}
    </span>
  )
}
