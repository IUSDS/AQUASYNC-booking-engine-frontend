import { cx } from '../lib/cx'

/**
 * A full-width section container — heavier than a Card, used for lists and
 * tables that run the width of the page.
 *
 * `overflow: clip` rather than `hidden`: it rounds the corners without making
 * the panel a scroll container, so a sticky save bar inside it still sticks.
 *
 * @param {{
 *   as?: 'section' | 'div',
 *   className?: string,
 *   children?: import('react').ReactNode,
 * }} props
 */
export function Panel({ as: Tag = 'section', className, children }) {
  return (
    <Tag
      className={cx(
        'mb-5 overflow-clip rounded-panel border border-white/50 bg-white/78',
        className,
      )}
    >
      {children}
    </Tag>
  )
}

/**
 * Panel title block: heading and supporting line on the left, an action on the
 * right.
 *
 * @param {{
 *   title: import('react').ReactNode,
 *   sub?: import('react').ReactNode,
 *   action?: import('react').ReactNode,
 *   divider?: boolean,
 *   className?: string,
 * }} props
 */
export function PanelHead({ title, sub, action, divider = true, className }) {
  return (
    <div
      className={cx(
        'flex items-start justify-between gap-2.5 px-[25px] py-[23px] sm:items-center',
        divider && 'border-b border-line-soft/50',
        className,
      )}
    >
      <div>
        <h2 className="font-display text-[19px] font-[550] tracking-[-0.45px]">{title}</h2>
        {sub && <p className="mt-[5px] text-xs text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

/**
 * @param {{ className?: string, children?: import('react').ReactNode }} props
 */
export function PanelBody({ className, children }) {
  return <div className={cx('p-[25px]', className)}>{children}</div>
}
