import { cx } from '../lib/cx'

const TONES = {
  create: 'bg-status-default-bg text-status-default-fg',
  update: 'bg-status-active-bg text-status-active-fg',
  keep: 'bg-status-neutral-bg text-status-neutral-fg',
  skip: 'bg-status-warning-bg text-status-warning-fg',
  close: 'bg-status-neutral-bg text-status-neutral-fg',
}

/**
 * A dry run, before anything is written (PRD §11.3 Screen 13 — "preview
 * before apply: exactly what would be created, modified, or in conflict").
 *
 * The counts sit on top so the consequence reads at a glance; each group
 * opens to the rows behind it, with the reason for every one that is kept or
 * skipped. Rate cards will preview the same way.
 *
 * @param {{
 *   groups: {
 *     key: string,
 *     label: string,
 *     tone: keyof typeof TONES,
 *     hint?: string,
 *     rows: { key: string, primary: import('react').ReactNode, secondary?: import('react').ReactNode }[],
 *   }[],
 *   className?: string,
 * }} props
 */
export function PreviewDiffPanel({ groups, className }) {
  return (
    <div className={cx('grid gap-3', className)}>
      <dl className="grid grid-cols-3 gap-2">
        {groups.map((g) => (
          <div key={g.key} className={cx('rounded-2xl px-3 py-2.5', TONES[g.tone], !g.rows.length && 'opacity-60')}>
            <dt className="text-[11px] leading-tight font-medium">{g.label}</dt>
            <dd className="mt-1 font-display text-[22px] leading-none tracking-[-0.5px] tabular-nums">{g.rows.length}</dd>
          </div>
        ))}
      </dl>
      {groups
        .filter((g) => g.rows.length)
        .map((g) => (
          <details key={g.key} className="group rounded-2xl border border-line bg-white/70">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[13px] font-medium text-ink [&::-webkit-details-marker]:hidden">
              <span>
                {g.rows.length} {g.label.toLowerCase()}
                {g.hint && <span className="mt-0.5 block text-xs font-normal text-muted">{g.hint}</span>}
              </span>
              <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">
                ⌄
              </span>
            </summary>
            <ul className="grid max-h-64 gap-1 overflow-y-auto border-t border-line px-4 py-3 text-[13px]">
              {g.rows.map((row) => (
                <li key={row.key} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-medium text-ink-soft tabular-nums">{row.primary}</span>
                  {row.secondary && <span className="text-xs text-muted">{row.secondary}</span>}
                </li>
              ))}
            </ul>
          </details>
        ))}
    </div>
  )
}
