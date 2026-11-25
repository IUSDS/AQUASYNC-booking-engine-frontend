import { cx } from '../lib/cx'

/**
 * A placeholder bar that holds a shape while content loads (PRD §14.1 —
 * never a blank screen).
 *
 * @param {{ className?: string, width?: string }} props
 */
export function Skeleton({ className, width }) {
  return (
    <span
      aria-hidden="true"
      style={width ? { width } : undefined}
      className={cx('block animate-pulse rounded-lg bg-[#dfe6f0]', className)}
    />
  )
}

const ROWS = ['62%', '48%', '70%', '44%', '56%']

/**
 * The shape of an inner page — header, tabs, a panel of rows — shown while a
 * section's code is fetched.
 */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mt-2 mb-7">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="mt-4 h-9 w-72 max-w-full" />
        <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="mb-6 h-11 w-[420px] max-w-full rounded-pill" />
      <div className="rounded-panel bg-white/60 p-6">
        {ROWS.map((width) => (
          <div key={width} className="flex items-center gap-6 border-b border-line/60 py-4 last:border-0">
            <Skeleton className="h-4 w-20 shrink-0" />
            <Skeleton className="h-4" width={width} />
          </div>
        ))}
      </div>
    </div>
  )
}
