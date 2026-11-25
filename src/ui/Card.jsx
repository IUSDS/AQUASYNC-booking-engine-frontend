import { cx } from '../lib/cx'

/**
 * The dashboard's translucent tile. Everything in the card grid is one of
 * these; only the padding and the inner content change.
 *
 * `enter` staggers a rise-in on first paint (1–3). Leave it off for anything
 * that could be the LCP element.
 *
 * @param {{
 *   as?: 'article' | 'section' | 'div',
 *   enter?: 1 | 2 | 3,
 *   className?: string,
 *   children?: import('react').ReactNode,
 * }} props
 */
export function Card({ as: Tag = 'article', enter, className, children }) {
  return (
    <Tag
      className={cx(
        'relative min-w-0 overflow-hidden rounded-card bg-white/81 p-6',
        enter && `card-enter card-enter-${enter}`,
        className,
      )}
    >
      {children}
    </Tag>
  )
}

/**
 * Title row of a card: heading on the left, an affordance on the right.
 *
 * @param {{
 *   title: string,
 *   action?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function CardHeader({ title, action, className }) {
  return (
    <div className={cx('mb-[15px] flex items-center justify-between gap-2.5', className)}>
      <h2 className="font-display text-[19px] font-[550] tracking-[-0.45px]">{title}</h2>
      {action}
    </div>
  )
}
