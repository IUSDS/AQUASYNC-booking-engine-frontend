import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { cx } from '../lib/cx'

/**
 * The circular arrow affordance in a card's top-right corner. The arrow sits at
 * -40° so it reads as "go there" rather than "next".
 *
 * `label` is required: the control has no text, so it is the only thing a
 * screen reader gets.
 *
 * @param {{ to: string, label: string, className?: string }} props
 */
export function RoundLink({ to, label, className }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={cx(
        'grid size-9 shrink-0 place-items-center rounded-full bg-white transition-colors hover:bg-accent-wash',
        className,
      )}
    >
      <Icon name="arrow" size={18} className="-rotate-40" />
    </Link>
  )
}
