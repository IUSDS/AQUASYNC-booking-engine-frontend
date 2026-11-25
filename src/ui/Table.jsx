import { cx } from '../lib/cx'

/**
 * Table parts (PRD §18).
 *
 * The wrapper scrolls sideways on narrow screens and is a focusable, labelled
 * region, so keyboard users can scroll it too. Headers are small caps on a
 * faint band, rows lift on hover — the dashboard's bookings table, generalised.
 *
 * The wrapper is positioned so screen-reader-only labels inside the table
 * (absolutely positioned) stay inside its scroll area; otherwise they escape
 * it and widen the whole page on a phone.
 *
 * @param {{ label: string, className?: string, children: import('react').ReactNode }} props
 */
export function Table({ label, className, children }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cx('relative overflow-x-auto focus-visible:outline-offset-[-3px]', className)}>
      <table className="w-full border-collapse text-left">{children}</table>
    </div>
  )
}

const TH_BASE = 'bg-[#edf2f7]/50 text-[11px] font-[550] tracking-[0.8px] whitespace-nowrap text-head uppercase'
const TH_PAD = 'px-[23px] py-[15px] max-[600px]:px-4'

/**
 * @param {{ className?: string, children?: import('react').ReactNode, align?: 'left'|'right' }} props
 */
export function Th({ className, children, align = 'left' }) {
  return (
    <th scope="col" className={cx(TH_BASE, TH_PAD, align === 'right' && 'text-right', className)}>
      {children}
    </th>
  )
}

/**
 * A column header that sorts. Announces its direction through `aria-sort`, and
 * the arrow only appears on the active column so the header row stays quiet.
 *
 * @param {{
 *   label: string,
 *   sortKey: string,
 *   sort: { key: string, dir: 'asc'|'desc' },
 *   onSort: (key: string) => void,
 *   align?: 'left'|'right',
 * }} props
 */
export function SortTh({ label, sortKey, sort, onSort, align = 'left' }) {
  const active = sort.key === sortKey
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cx(TH_BASE, align === 'right' && 'text-right')}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cx(
          'inline-flex w-full items-center gap-1.5 px-[23px] py-[15px] uppercase transition-colors hover:text-ink max-[600px]:px-4',
          align === 'right' && 'justify-end',
          active && 'text-ink-soft',
        )}
      >
        {label}
        <span aria-hidden="true" className={cx('text-[10px]', !active && 'opacity-0')}>
          {sort.dir === 'asc' || !active ? '▲' : '▼'}
        </span>
      </button>
    </th>
  )
}

/**
 * @param {{ className?: string, children?: import('react').ReactNode, align?: 'left'|'right', colSpan?: number }} props
 */
export function Td({ className, children, align = 'left', colSpan }) {
  return (
    <td
      colSpan={colSpan}
      className={cx(
        'border-t border-[#e7ecf3] px-[23px] py-4 align-middle text-sm max-[600px]:px-4',
        align === 'right' && 'text-right',
        className,
      )}
    >
      {children}
    </td>
  )
}

/** The small second line inside a cell. @param {{ children?: import('react').ReactNode }} props */
export function CellSub({ children }) {
  return <small className="mt-1 block text-xs text-[#7b889a]">{children}</small>
}
