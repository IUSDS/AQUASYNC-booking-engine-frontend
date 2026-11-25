import { cx } from '../lib/cx'

/**
 * The opener every inner console page shares: a small eyebrow naming the part
 * of the workspace, the page title, one line of purpose, and the page's
 * actions on the right.
 *
 * It follows the dashboard's welcome bar — Manrope at a lighter weight with
 * tight tracking — one step smaller, because on an inner page the content, not
 * the greeting, is the point.
 *
 * @param {{
 *   eyebrow?: import('react').ReactNode,
 *   title: import('react').ReactNode,
 *   sub?: import('react').ReactNode,
 *   actions?: import('react').ReactNode,
 *   children?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function PageHeader({ eyebrow, title, sub, actions, children, className }) {
  return (
    <header
      className={cx(
        'mt-2 mb-7 flex items-end justify-between gap-6 max-[920px]:flex-col max-[920px]:items-start max-[600px]:mb-6 max-[600px]:gap-4',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-2.5 text-[11px] font-semibold tracking-[1.7px] text-[#687d9b] uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-[clamp(30px,3vw,40px)] leading-[1.15] font-[450] tracking-[-1.6px] max-[600px]:text-[28px] max-[600px]:tracking-[-1.1px]">
          {title}
        </h1>
        {sub && <p className="mt-2.5 max-w-3xl text-[14px] leading-relaxed text-muted">{sub}</p>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  )
}
