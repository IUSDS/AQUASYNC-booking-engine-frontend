import { cx } from '../lib/cx'

/**
 * The icon set is a map of SVG path data rendered inline.
 *
 * No icon library, no font, no sprite request: each icon is a few hundred bytes
 * of path data that ships with the component that uses it and inherits
 * `currentColor`. Stroke presets live in the base layer of styles/index.css.
 */
const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  calendar: 'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
  book: 'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4',
  ship: 'M3 14l9-4 9 4-3 5H6z M7 12V6h10v6 M10 6V3h4v3 M3 21q3-3 6 0q3-3 6 0q3-3 6 0',
  users:
    'M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3 M9 10a4 4 0 1 0 0-8a4 4 0 0 0 0 8 M17 3a4 4 0 0 1 0 7 M22 21v-3a4 4 0 0 0-3-4',
  money: 'M3 5h18v14H3z M3 9h18 M7 15h3',
  check: 'M5 12l4 4L19 6',
  bell: 'M18 8a6 6 0 0 0-12 0v6l-2 3h16l-2-3z M10 21h4',
  arrow: 'M5 12h14 M14 7l5 5-5 5',
  plus: 'M12 5v14 M5 12h14',
  clock: 'M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20 M12 6v6l4 2',
  warning: 'M12 3L2 21h20z M12 9v5 M12 17v1',
  close: 'M6 6l12 12 M6 18L18 6',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',
  settings:
    'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8 M10 2h4l1 3 3 1 3 3-1 3 1 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 1-3-1-3 3-3 3-1z',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8 M4 21a8 8 0 0 1 16 0',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  image: 'M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 6 M15 9h.01',
  upload: 'M12 20V8 M7 13l5-5 5 5 M4 4h16',
  chevronLeft: 'M15 18l-6-6 6-6',
  chevronRight: 'M9 18l6-6-6-6',
  sun: 'M12 16a4 4 0 1 0 0-8a4 4 0 0 0 0 8 M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4',
  repeat: 'M17 2l4 4-4 4 M3 11V9a3 3 0 0 1 3-3h15 M7 22l-4-4 4-4 M21 13v2a3 3 0 0 1-3 3H3',
  code: 'M16 18l6-6-6-6 M8 6l-6 6 6 6',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  pencil: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  drag: 'M9 5h.01 M9 12h.01 M9 19h.01 M15 5h.01 M15 12h.01 M15 19h.01',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14L21 3',
  qr: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h-3z M18 18h3v3h-3z M14 20h2 M20 14v2',
  chat: 'M4 4h16v12H10l-5 4v-4H4z M8 9h8 M8 12h5',
  trash: 'M3 6h18 M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6 M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M10 11v6 M14 11v6',
}

/** @typedef {keyof typeof paths} IconName */

/**
 * @param {{ name: IconName, size?: number, className?: string }} props
 */
export function Icon({ name, size = 19, className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={cx('shrink-0', className)}
    >
      <path d={paths[name] ?? paths.grid} />
    </svg>
  )
}
