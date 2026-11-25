import { cx } from '../lib/cx'

/**
 * A row of headline figures above a list — the section's state before its
 * rows. Values use the dashboard's display numerals.
 *
 * @param {{
 *   items: { label: string, value: import('react').ReactNode, hint?: import('react').ReactNode, tone?: 'default'|'alert' }[],
 *   className?: string,
 * }} props
 */
export function StatStrip({ items, className }) {
  return (
    <dl
      className={cx(
        'mb-6 grid grid-cols-4 overflow-hidden rounded-panel border border-white/60 bg-white/55 max-[920px]:grid-cols-2',
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="min-w-0 border-r border-line-soft/70 px-6 py-5 last:border-r-0 max-[920px]:border-b max-[920px]:nth-2:border-r-0 max-[920px]:nth-[n+3]:border-b-0 max-[600px]:px-4 max-[600px]:py-4"
        >
          <dt className="text-xs text-muted">{item.label}</dt>
          <dd
            className={cx(
              'mt-2 font-display text-[28px] leading-none font-normal tracking-[-1px] tabular-nums max-[600px]:text-[24px]',
              item.tone === 'alert' && 'text-status-critical-fg',
            )}
          >
            {item.value}
          </dd>
          {item.hint && <dd className="mt-2 text-xs text-muted">{item.hint}</dd>}
        </div>
      ))}
    </dl>
  )
}
