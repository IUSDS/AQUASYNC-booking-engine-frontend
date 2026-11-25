import { Icon } from './Icon'
import { cx } from '../lib/cx'

const TONES = {
  info: { box: 'bg-notice text-notice-fg', icon: 'clock' },
  success: { box: 'bg-status-default-bg text-status-default-fg', icon: 'check' },
  warning: { box: 'bg-status-warning-bg text-status-warning-fg', icon: 'warning' },
  critical: { box: 'bg-status-critical-bg text-status-critical-fg', icon: 'warning' },
}

/**
 * An inline message: context, a consequence, or something blocking.
 *
 * Tone is always paired with an icon and words, never colour alone. Critical
 * notices are announced to screen readers as alerts; the rest are ordinary
 * content.
 *
 * @param {{
 *   tone?: keyof typeof TONES,
 *   title?: import('react').ReactNode,
 *   children?: import('react').ReactNode,
 *   action?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function Notice({ tone = 'info', title, children, action, className }) {
  const t = TONES[tone]
  return (
    <div
      role={tone === 'critical' ? 'alert' : undefined}
      className={cx('flex items-start gap-3 rounded-[15px] px-4 py-3.5 text-[13px] leading-relaxed max-[600px]:flex-wrap', t.box, className)}
    >
      <Icon name={/** @type {any} */ (t.icon)} size={17} className="mt-px" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : undefined}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center max-[600px]:basis-full max-[600px]:pl-[29px]">{action}</div>}
    </div>
  )
}
