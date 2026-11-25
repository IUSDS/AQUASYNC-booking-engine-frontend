import { useEffect, useId, useState } from 'react'
import { cx } from '../lib/cx'
import { SERIES } from './chartColors'

/**
 * Charts for reports, drawn in plain HTML so text stays crisp at any width
 * and a phone gets the same chart, narrower.
 *
 * The rules they follow (the dataviz method): thin marks capped at 24 px
 * with a 4 px rounded data end and a square baseline; hairline, recessive
 * gridlines; a legend whenever there are two or more series and none for
 * one; text in ink, never in a series colour; a tooltip on hover and on
 * keyboard focus that lists every series at that point; and every chart
 * carries its numbers in a "View chart data" table, so a tooltip never
 * gates a value.
 *
 * Colours come from chartColors.js.
 */

/**
 * @typedef {{ key: string, label: string, color: string, values: number[] }} Series
 * @typedef {{ key: string, label: string, short?: string }} Category
 */

/**
 * The rendered width of an element, kept up to date — so a chart can thin
 * its axis labels to the room it actually has. A callback ref, so it starts
 * watching whenever the element appears (a chart that was empty gets data).
 *
 * @returns {[(el: HTMLDivElement | null) => void, number]}
 */
function useWidth() {
  const [el, setEl] = useState(/** @type {HTMLDivElement | null} */ (null))
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    watch.observe(el)
    return () => watch.disconnect()
  }, [el])
  return [setEl, width]
}

/** A round number to step an axis by, about a quarter of the span. @param {number} span */
function niceStep(span) {
  if (span <= 0) return 1
  const raw = span / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = raw / p
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p
}

/** @param {{ items: { label: string, color: string }[], className?: string }} props */
export function Legend({ items, className }) {
  return (
    <ul className={cx('flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-soft', className)}>
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  )
}

/**
 * The numbers behind a chart, as a table — the chart's accessible twin.
 *
 * @param {{ caption: string, head: string[], rows: (string | number)[][], className?: string }} props
 */
export function ChartData({ caption, head, rows, className }) {
  return (
    <details className={cx('group mt-3 text-[13px]', className)}>
      <summary className="w-fit cursor-pointer rounded-md py-1 text-ink-soft select-none hover:text-accent">View chart data</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-line">
        <table className="w-full text-left text-xs tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-[#f4f7fb] text-head">
            <tr>
              {head.map((h, i) => (
                <th key={h} scope="col" className={cx('px-3 py-2 font-medium', i > 0 && 'text-right')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((v, j) =>
                  j === 0 ? (
                    <th key={j} scope="row" className="px-3 py-1.5 font-normal text-ink-soft">
                      {v}
                    </th>
                  ) : (
                    <td key={j} className="px-3 py-1.5 text-right">
                      {v}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

/**
 * Columns per category, one per series, growing up from zero — or down, for
 * a negative value (a refund), so money in and money out share one baseline.
 *
 * @param {{
 *   label: string,
 *   categories: Category[],
 *   series: Series[],
 *   format: (v: number) => string,
 *   axis?: (v: number) => string,
 *   height?: number,
 *   empty?: string,
 *   className?: string,
 * }} props
 */
export function ColumnChart({ label, categories, series, format, axis = format, height = 210, empty = 'Nothing to chart in these dates.', className }) {
  const [hover, setHover] = useState(/** @type {number | null} */ (null))
  const id = useId()
  const all = series.flatMap((s) => s.values)
  const top = Math.max(0, ...all)
  const bottom = Math.min(0, ...all)
  const step = niceStep(top - bottom || 1)
  const max = Math.max(step, Math.ceil(top / step) * step)
  const min = bottom < 0 ? Math.floor(bottom / step) * step : 0
  const span = max - min
  const ticks = []
  for (let t = min; t <= max + step / 2; t += step) ticks.push(Math.round(t * 1000) / 1000)
  const pct = (/** @type {number} */ v) => ((v - min) / span) * 100
  const zero = pct(0)
  const n = categories.length
  const [plot, width] = useWidth()
  // About 6.5 px a character at 11 px, plus a gap: as many labels as fit, evenly spaced.
  const longest = Math.max(1, ...categories.map((c) => (c.short ?? c.label).length))
  const fit = width ? Math.max(1, Math.floor(width / ((longest + 2) * 6.5))) : n
  const every = Math.max(1, Math.ceil(n / fit))
  const nothing = !n || all.every((v) => v === 0)
  const describe = (/** @type {number} */ i) => `${categories[i].label}: ${series.map((s) => `${s.label} ${format(s.values[i] ?? 0)}`).join(', ')}`

  return (
    <figure className={cx('min-w-0', className)}>
      {series.length > 1 && <Legend className="mb-4" items={series} />}
      {nothing ? (
        <p className="grid place-items-center rounded-2xl bg-[#f4f7fb] px-4 text-center text-[13px] text-muted" style={{ height }}>
          {empty}
        </p>
      ) : (
        <>
          <div className="flex" style={{ height }}>
            <div aria-hidden="true" className="relative w-14 shrink-0 text-[11px] text-muted tabular-nums max-[600px]:w-11">
              {ticks.map((t) => (
                <span key={t} className="absolute right-2.5 translate-y-1/2 leading-none" style={{ bottom: `${pct(t)}%` }}>
                  {axis(t)}
                </span>
              ))}
            </div>
            <div ref={plot} role="img" aria-label={`${label}. ${categories.length} points; the exact values are in the chart data table.`} className="relative min-w-0 flex-1">
              {ticks.map((t) => (
                <span key={t} aria-hidden="true" className={cx('absolute inset-x-0 h-px', t === 0 ? 'bg-hairline' : 'bg-line/70')} style={{ bottom: `${pct(t)}%` }} />
              ))}
              <div className="absolute inset-0 flex">
                {categories.map((c, i) => (
                  <div
                    key={c.key}
                    tabIndex={0}
                    aria-label={describe(i)}
                    aria-describedby={hover === i ? id : undefined}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover((h) => (h === i ? null : h))}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover((h) => (h === i ? null : h))}
                    className={cx('relative flex min-w-0 flex-1 justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent/40', hover === i && 'bg-accent-wash/60')}
                  >
                    {/* The band's leftover is air: bars take at most 70% of it, and never more than 24 px each. */}
                    <span className="flex h-full w-[70%] justify-center gap-[2px]">
                      {series.map((s) => {
                        const v = s.values[i] ?? 0
                        const h = Math.abs(pct(v) - zero)
                        return (
                          <span key={s.key} className="relative h-full max-w-6 min-w-[2px] flex-1">
                            {v !== 0 && (
                              <span
                                className={cx('absolute inset-x-0', v > 0 ? 'rounded-t-[4px]' : 'rounded-b-[4px]')}
                                style={v > 0 ? { bottom: `${zero}%`, height: `max(${h}%, 2px)`, background: s.color } : { top: `${100 - zero}%`, height: `max(${h}%, 2px)`, background: s.color }}
                              />
                            )}
                          </span>
                        )
                      })}
                    </span>
                  </div>
                ))}
              </div>
              {hover !== null && (
                <div
                  id={id}
                  role="tooltip"
                  className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-xl border border-line bg-white px-3 py-2.5 text-xs shadow-[0_8px_24px_-10px_rgba(24,37,56,0.35)]"
                  style={{
                    left: `${((hover + 0.5) / n) * 100}%`,
                    transform: hover < n * 0.25 ? 'translateX(-10%)' : hover > n * 0.75 ? 'translateX(-90%)' : 'translateX(-50%)',
                  }}
                >
                  <p className="mb-1.5 text-muted">{categories[hover].label}</p>
                  {series.map((s) => (
                    <p key={s.key} className="flex items-center justify-between gap-4">
                      <span className="flex items-center gap-1.5 text-ink-soft">
                        <span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                        {s.label}
                      </span>
                      <strong className="font-semibold text-ink tabular-nums">{format(s.values[hover] ?? 0)}</strong>
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div aria-hidden="true" className="mt-2 flex pl-14 text-[11px] text-muted max-[600px]:pl-11">
            {categories.map((c, i) => (
              <span key={c.key} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
                {i % every === 0 ? (c.short ?? c.label) : ''}
              </span>
            ))}
          </div>
        </>
      )}
      <ChartData caption={label} head={['', ...series.map((s) => s.label)]} rows={categories.map((c, i) => [c.label, ...series.map((s) => format(s.values[i] ?? 0))])} />
    </figure>
  )
}

/**
 * Ranked horizontal bars, one series, each value printed at its bar's tip.
 *
 * @param {{
 *   label: string,
 *   rows: { key: string, label: import('react').ReactNode, text: string, sub?: import('react').ReactNode, lead?: import('react').ReactNode, value: number, display: string }[],
 *   color?: string,
 *   empty?: string,
 *   valueHead?: string,
 *   className?: string,
 * }} props
 */
export function BarList({ label, rows, color = SERIES.blue, empty = 'Nothing in these dates.', valueHead = 'Value', className }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  if (!rows.length) return <p className={cx('rounded-2xl bg-[#f4f7fb] px-4 py-8 text-center text-[13px] text-muted', className)}>{empty}</p>
  return (
    <figure className={cx('min-w-0', className)}>
      <ul aria-label={label} className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.key} aria-label={`${r.text}: ${r.display}`} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
            {r.lead}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[13px] font-medium text-ink">{r.label}</span>
                <span className="shrink-0 text-[13px] font-semibold text-ink tabular-nums">{r.display}</span>
              </div>
              {r.sub && <div className="mt-0.5 text-xs text-muted">{r.sub}</div>}
              <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-ring-track">
                <span className="block h-full rounded-full" style={{ width: max > 0 && r.value > 0 ? `max(${(r.value / max) * 100}%, 4px)` : '0', background: color }} />
              </span>
            </div>
          </li>
        ))}
      </ul>
      <ChartData caption={label} head={['', valueHead]} rows={rows.map((r) => [r.text, r.display])} />
    </figure>
  )
}

/**
 * One whole split into its parts — a tall bar, each part its own block with
 * its share inside when it fits, and a legend naming them in order.
 *
 * @param {{
 *   label: string,
 *   parts: { key: string, label: string, value: number, display: string, color: string }[],
 *   className?: string,
 * }} props
 */
export function SegmentedBar({ label, parts, className }) {
  const total = parts.reduce((n, p) => n + Math.max(0, p.value), 0)
  const share = (/** @type {number} */ v) => (total ? Math.round((v / total) * 100) : 0)
  const name = `${label}: ${parts.map((p) => `${p.label} ${p.display} (${share(p.value)}%)`).join(', ')}`
  return (
    <figure className={cx('min-w-0', className)}>
      {total > 0 ? (
        <div role="img" aria-label={name} className="flex h-7 gap-[2px]">
          {parts
            .filter((p) => p.value > 0)
            .map((p) => (
              <span key={p.key} title={`${p.label}: ${p.display} (${share(p.value)}%)`} className="flex min-w-[3px] items-center overflow-visible rounded-[4px] px-2 text-[11px] font-semibold text-white" style={{ flexGrow: p.value, flexBasis: 0, background: p.color }}>
                {share(p.value) >= 14 ? `${share(p.value)}%` : ''}
              </span>
            ))}
        </div>
      ) : (
        <div role="img" aria-label={`${label}: nothing yet`} className="h-7 rounded-[4px] bg-ring-track" />
      )}
      <ul className="mt-3.5 grid gap-2 text-[13px]">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-ink-soft">
              <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: p.color }} />
              {p.label}
            </span>
            <span className="font-semibold text-ink tabular-nums">{p.display}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

/**
 * A thin meter — how much of a whole is done (paid against booked). The
 * track is a paler step of the fill's own blue.
 *
 * @param {{ value: number, max: number, label: string, className?: string }} props
 */
export function Meter({ value, max, label, className }) {
  const p = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <span role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.max(max, 0)} aria-valuenow={Math.max(0, Math.min(value, max))} className={cx('block h-1.5 overflow-hidden rounded-full bg-[#dbe5fb]', className)}>
      <span className="block h-full rounded-full" style={{ width: `${p}%`, background: SERIES.blue }} />
    </span>
  )
}
