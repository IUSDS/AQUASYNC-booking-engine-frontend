import { cx } from '../lib/cx'

/**
 * Label / value pairs laid out as a grid — a record's facts at a glance.
 *
 * @param {{
 *   items: { label: string, value: import('react').ReactNode, hint?: import('react').ReactNode }[],
 *   columns?: 2 | 3,
 *   className?: string,
 * }} props
 */
export function DetailList({ items, columns = 3, className }) {
  return (
    <dl
      className={cx(
        'grid gap-x-8 gap-y-5 max-[600px]:grid-cols-1',
        columns === 3 ? 'grid-cols-3 max-[1100px]:grid-cols-2' : 'grid-cols-2',
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-muted">{item.label}</dt>
          <dd className="mt-1 text-sm font-medium break-words text-ink">{item.value}</dd>
          {item.hint && <dd className="mt-0.5 text-xs text-muted">{item.hint}</dd>}
        </div>
      ))}
    </dl>
  )
}
