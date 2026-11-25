import { useState } from 'react'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { EmptyState } from '../../../ui/EmptyState'
import { Skeleton } from '../../../ui/Skeleton'
import { Notice } from '../../../ui/Notice'
import { Select } from '../../../ui/Field'
import { cx } from '../../../lib/cx'
import { useReportFilters } from './filterContext'
import { currenciesIn, needsCurrency, num } from './format'
import { PAGE_SIZES } from './views'

/**
 * A report's loading, failing and answered states. A window holding two
 * currencies isn't a failure to show: the service never adds them, so it
 * asks which one, and the reader picks.
 *
 * @template T
 * @param {{
 *   report: { data: T | null, loading: boolean, stale: boolean, error: string | null, failure?: import('../../../api/http').HttpFailure | null, retry: () => void },
 *   label: string,
 *   children: (data: T) => import('react').ReactNode,
 * }} props
 */
export function ReportState({ report, label, children }) {
  if (report.failure && needsCurrency(report.failure)) return <CurrencyPrompt failure={report.failure} label={label} />
  if (report.error && !report.data) {
    return (
      <Panel>
        <EmptyState icon="warning" title={`${label} didn’t load`} action={<Button onClick={report.retry}>Try again</Button>}>
          {report.error}
        </EmptyState>
      </Panel>
    )
  }
  if (!report.data) {
    return (
      <Panel>
        <div aria-busy="true" aria-label={`Loading ${label.toLowerCase()}`} className="grid gap-4 px-6 py-6">
          {['58%', '44%', '66%'].map((w) => (
            <Skeleton key={w} className="h-4" width={w} />
          ))}
        </div>
      </Panel>
    )
  }
  return (
    <div aria-busy={report.loading || undefined} className={cx('transition-opacity', report.stale && 'opacity-55')}>
      {report.error && (
        <p role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-status-critical-bg px-4 py-3 text-[13px] text-status-critical-fg">
          <Icon name="warning" size={15} />
          {report.error}
          <Button size="small" onClick={report.retry}>
            Try again
          </Button>
        </p>
      )}
      {children(report.data)}
    </div>
  )
}

/** @param {{ failure: import('../../../api/http').HttpFailure, label: string }} props */
function CurrencyPrompt({ failure, label }) {
  const { update } = useReportFilters()
  return (
    <Panel>
      <div className="grid gap-4 px-6 py-6 max-[600px]:px-4">
        <Notice tone="warning" title={`${label}: choose a currency`}>
          These dates hold amounts in more than one currency, and a report never adds two currencies together. Pick the one to see — you can change it under More filters.
        </Notice>
        <div role="group" aria-label="Currencies" className="flex flex-wrap gap-2">
          {currenciesIn(failure).map((c) => (
            <Button key={c} onClick={() => update({ currency: c })}>
              Show {c.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
    </Panel>
  )
}

/**
 * Pages through a long table. The service sends a page of rows
 * (`pagination`: `limit`, `offset`, `total`) while its summary — the tiles
 * and the totals row — always covers every row. Nothing shows while every
 * row fits on one page.
 *
 * @param {{
 *   label: string,
 *   pagination: Record<string, any> | null | undefined,
 *   shown: number,
 *   paging: import('./views').Paging,
 *   onChange: (patch: Record<string, string>) => void,
 * }} props
 */
export function Pager({ label, pagination, shown, paging, onChange }) {
  const total = Number(pagination?.total ?? pagination?.count ?? shown)
  const offset = Number(pagination?.offset ?? paging.query.offset)
  const limit = Number(pagination?.limit ?? paging.rows)
  if (total <= limit && offset === 0) return null
  const at = (/** @type {string} */ k) => `${paging.prefix}${k}`
  const sizes = PAGE_SIZES.includes(paging.rows) ? PAGE_SIZES : [...PAGE_SIZES, paging.rows].sort((a, b) => a - b)
  const page = Math.floor(offset / Math.max(1, limit)) + 1
  return (
    <nav aria-label={`${label} pages`} className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft/60 px-[25px] py-4 text-[13px] text-ink-soft max-[600px]:px-4">
      <p>
        {shown ? `Rows ${num(offset + 1)}–${num(offset + shown)} of ${num(total)}` : `No rows on this page · ${num(total)} in all`} · totals cover all {num(total)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-muted">
          Rows per page
          <Select className="w-auto py-[7px]" value={String(paging.rows)} onChange={(e) => onChange({ [at('rows')]: e.target.value === '100' ? '' : e.target.value, [at('page')]: '' })}>
            {sizes.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </label>
        <Button size="small" disabled={page <= 1} onClick={() => onChange({ [at('page')]: page - 1 > 1 ? String(page - 1) : '' })}>
          Previous
        </Button>
        <Button size="small" disabled={offset + shown >= total} onClick={() => onChange({ [at('page')]: String(page + 1) })}>
          Next
        </Button>
      </div>
    </nav>
  )
}

/**
 * The tab's four headline figures. The first is the one the tab is about,
 * filled deep blue.
 *
 * @param {{ items: { label: string, value: import('react').ReactNode, hint?: import('react').ReactNode }[] }} props
 */
export function Tiles({ items }) {
  return (
    <dl aria-label="Headline figures" className="mb-5 grid grid-cols-4 gap-[18px] max-[1100px]:grid-cols-2 max-[600px]:grid-cols-1">
      {items.map((t, i) => (
        <div
          key={t.label}
          className={cx(
            'flex min-h-[170px] min-w-0 flex-col rounded-panel border px-6 py-6 max-[600px]:min-h-0',
            i === 0 ? 'border-transparent bg-linear-to-br from-[#1d3c74] to-[#2763b5] text-white' : 'border-white/60 bg-white/80',
          )}
        >
          <dt className={cx('text-[13px]', i === 0 ? 'text-white/85' : 'text-muted')}>{t.label}</dt>
          <dd className="mt-4 font-display text-[38px] leading-none font-normal tracking-[-1.2px] max-[600px]:text-[30px]">{t.value}</dd>
          {t.hint && <dd className={cx('mt-3.5 text-[13px] leading-relaxed', i === 0 ? 'text-white/80' : 'text-muted')}>{t.hint}</dd>}
        </div>
      ))}
    </dl>
  )
}

/**
 * The line under the filters: the window the service actually used, what it
 * counts by, and how many records are in it.
 *
 * @param {{ children: import('react').ReactNode, onReset?: () => void }} props
 */
export function ScopeLine({ children, onReset }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13px] text-ink-soft">{children}</p>
      {onReset && (
        <Button size="small" onClick={onReset}>
          Reset filters
        </Button>
      )}
    </div>
  )
}

/**
 * @param {{
 *   title: string,
 *   sub?: import('react').ReactNode,
 *   onExport?: () => void,
 *   exportLabel?: string,
 *   action?: import('react').ReactNode,
 *   children: import('react').ReactNode,
 *   className?: string,
 *   bodyClassName?: string,
 * }} props
 */
export function Section({ title, sub, onExport, exportLabel = 'CSV', action, children, className, bodyClassName }) {
  return (
    <Panel className={cx('mb-0', className)}>
      <PanelHead
        title={title}
        sub={sub}
        action={
          (action || onExport) && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {action}
              {onExport && (
                <Button size="small" onClick={onExport} aria-label={`Export ${title} as CSV`}>
                  <Icon name="download" size={14} />
                  {exportLabel}
                </Button>
              )}
            </div>
          )
        }
      />
      <div className={cx('px-[25px] py-[22px] max-[600px]:px-4', bodyClassName)}>{children}</div>
    </Panel>
  )
}

/**
 * A tick list of columns, built from the service's own `/columns` answer so
 * a column it gains grows a checkbox here without a release. At least one
 * stays ticked.
 *
 * @param {{
 *   label: string,
 *   columns: { value: string, label: string }[],
 *   selected: string[],
 *   onChange: (next: string[]) => void,
 * }} props
 */
export function ColumnPicker({ label, columns, selected, onChange }) {
  // The selection lives in the URL, which the router updates in a transition:
  // show a tick at once, and follow the URL again as soon as it catches up.
  const key = selected.join(',')
  const [mine, setMine] = useState(/** @type {{ key: string, picked: string[] | null }} */ ({ key, picked: null }))
  if (mine.key !== key) setMine({ key, picked: null })
  const shown = mine.key === key && mine.picked ? mine.picked : selected
  const pick = (/** @type {string[]} */ next) => {
    setMine({ key, picked: next })
    onChange(next)
  }
  return (
    <details className="group self-start rounded-2xl border border-line bg-white/70 px-4 py-3">
      <summary className="cursor-pointer text-[13px] font-medium text-ink-soft select-none">
        {label} <span className="font-normal text-muted">({shown.length} of {columns.length} selected)</span>
      </summary>
      <fieldset className="mt-3 grid grid-cols-3 gap-x-5 gap-y-2 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
        <legend className="sr-only">{label}</legend>
        {columns.map((c) => {
          const on = shown.includes(c.value)
          return (
            <label key={c.value} className="flex items-center gap-2 text-[13px] text-ink-soft">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={on}
                disabled={on && shown.length === 1}
                onChange={(e) => pick(e.target.checked ? columns.map((x) => x.value).filter((v) => v === c.value || shown.includes(v)) : shown.filter((v) => v !== c.value))}
              />
              {c.label}
            </label>
          )
        })}
      </fieldset>
    </details>
  )
}

/**
 * The prototype's pill buttons for picking a sub-report.
 *
 * @param {{ label: string, items: { key: string, label: string }[], value: string, onChange: (key: string) => void }} props
 */
export function Pills({ label, items, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((i) => (
        <button
          key={i.key}
          type="button"
          aria-pressed={value === i.key}
          onClick={() => onChange(i.key)}
          className={cx(
            'rounded-[14px] px-4 py-2.5 text-[13px] font-medium transition-colors',
            value === i.key ? 'bg-deep text-white' : 'bg-[#eef2f8] text-ink-soft hover:bg-accent-wash hover:text-tab-selected-fg',
          )}
        >
          {i.label}
        </button>
      ))}
    </div>
  )
}
