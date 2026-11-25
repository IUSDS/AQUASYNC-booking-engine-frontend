import { Icon } from './Icon'
import { cx } from '../lib/cx'

/**
 * What an empty list says instead of nothing (PRD §14.2): what is missing, and
 * what to do next.
 *
 * @param {{
 *   icon?: import('./Icon').IconName,
 *   title: string,
 *   children?: import('react').ReactNode,
 *   action?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function EmptyState({ icon = 'grid', title, children, action, className }) {
  return (
    <div className={cx('flex flex-col items-center gap-3 px-6 py-14 text-center', className)}>
      <span className="grid size-12 place-items-center rounded-full bg-accent-wash text-accent">
        <Icon name={icon} size={21} />
      </span>
      <h3 className="font-display text-[17px] font-[550] tracking-[-0.3px]">{title}</h3>
      {children && <p className="max-w-md text-[13px] leading-relaxed text-muted">{children}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}
