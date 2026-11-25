import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { cx } from '../lib/cx'

/**
 * Inline "go to the full list" link. Carries a trailing arrow by default.
 *
 * @param {{
 *   to: string,
 *   children: import('react').ReactNode,
 *   arrow?: boolean,
 *   className?: string,
 * }} props
 */
export function TextLink({ to, children, arrow = true, className }) {
  return (
    <Link
      to={to}
      className={cx(
        'inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline',
        className,
      )}
    >
      {children}
      {arrow && <Icon name="arrow" size={14} />}
    </Link>
  )
}
