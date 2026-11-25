import { NavLink } from 'react-router-dom'
import { cx } from '../lib/cx'

const TRACK =
  'glass flex w-fit max-w-full gap-1 overflow-x-auto rounded-pill p-1 [scrollbar-width:none]'

const ITEM =
  'flex shrink-0 items-center gap-2 rounded-[25px] px-[18px] py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors max-[600px]:px-3.5'

const IDLE = 'text-tab-idle hover:bg-white/70 hover:text-ink-soft'
const SELECTED = 'bg-tab-selected text-tab-selected-fg'

/**
 * Tabs as a pale capsule — the premium console's section switcher.
 *
 * Two modes, one look:
 *  - with `to` on each item they are links: the tab is part of the URL, so a
 *    view can be bookmarked, shared and reached with the back button;
 *  - with `value`/`onChange` they switch local state, e.g. a work queue.
 *
 * On a phone the capsule scrolls sideways rather than wrapping, so the current
 * tab never jumps to a second line.
 *
 * @param {{
 *   label: string,
 *   items: { key: string, label: string, to?: string, end?: boolean, count?: number, note?: string }[],
 *   value?: string,
 *   onChange?: (key: string) => void,
 *   className?: string,
 * }} props
 */
export function Tabs({ label, items, value, onChange, className }) {
  return (
    <nav aria-label={label} className={cx(TRACK, className)}>
      {items.map((item) =>
        item.to ? (
          <NavLink
            key={item.key}
            to={item.to}
            end={item.end}
            replace
            className={({ isActive }) => cx(ITEM, isActive ? SELECTED : IDLE)}
          >
            {item.label}
            <Count value={item.count} />
            <Note text={item.note} />
          </NavLink>
        ) : (
          <button
            key={item.key}
            type="button"
            aria-pressed={value === item.key}
            onClick={() => onChange?.(item.key)}
            className={cx(ITEM, value === item.key ? SELECTED : IDLE)}
          >
            {item.label}
            <Count value={item.count} />
            <Note text={item.note} />
          </button>
        ),
      )}
    </nav>
  )
}

/**
 * A dot that flags the tab — e.g. unsaved changes behind it. The words are
 * there for screen readers; the dot is for everyone else.
 *
 * @param {{ text?: string }} props
 */
function Note({ text }) {
  if (!text) return null
  return (
    <>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-status-warning-fg" />
      <span className="sr-only">({text})</span>
    </>
  )
}

/** @param {{ value?: number }} props */
function Count({ value }) {
  if (value === undefined) return null
  return (
    <span className="min-w-5 rounded-full bg-white/70 px-1.5 py-px text-center text-[11px] tabular-nums">
      {value}
    </span>
  )
}
