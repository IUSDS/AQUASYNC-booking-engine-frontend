import { useEffect, useRef } from 'react'
import { Icon } from './Icon'
import { cx } from '../lib/cx'

const WIDTHS = {
  default: 'w-[min(520px,calc(100vw-32px))]',
  wide: 'w-[min(720px,calc(100vw-32px))]',
  xwide: 'w-[min(980px,calc(100vw-32px))]',
}

/**
 * Whether a dropdown in the dialog has its list open. The app draws its own
 * lists (styles/index.css, "Dropdowns"), and the press that dismisses one
 * still clicks whatever is underneath — unlike the platform list, which
 * swallowed it. Browsers without `:open` draw the platform list.
 *
 * @param {HTMLElement | null} root
 */
const hasOpenList = (root) => CSS.supports('selector(:open)') && Boolean(root?.querySelector('select:open'))

/**
 * Modal built on the native `<dialog>` element.
 *
 * `showModal()` gives focus trapping, inert background, Escape-to-close and the
 * top layer for free — all of which a JS implementation would have to ship code
 * for. Added here: closing on a backdrop click, an optional description under
 * the title, and a footer that stays pinned while a long body scrolls.
 *
 * Use it for actions with consequences (PRD §14.6, §19) — the body should say
 * what will happen before the footer's button does it.
 *
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   title: string,
 *   description?: import('react').ReactNode,
 *   footer?: import('react').ReactNode,
 *   size?: keyof typeof WIDTHS,
 *   children?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function Modal({ open, onClose, title, description, footer, size = 'default', children, className }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null))
  const listOpenAtPress = useRef(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  if (!open) return null

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onPointerDown={() => {
        listOpenAtPress.current = hasOpenList(ref.current)
      }}
      onClick={(event) => {
        // A click that lands on the dialog element itself is a backdrop click:
        // the content sits in a child, so it never reaches this handler. A
        // press that only dismissed an open dropdown list is not one.
        if (event.target === ref.current && !listOpenAtPress.current) onClose()
      }}
      className={cx(
        'm-auto max-h-[min(88svh,900px)] overflow-hidden rounded-[25px] border-0 p-0 text-ink shadow-[0_35px_110px_#17263850] backdrop:bg-[#17263866] open:flex open:flex-col',
        WIDTHS[size],
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 px-7 pt-[25px] pb-4 max-[600px]:px-5">
        <div>
          <h2 className="font-display text-[19px] font-[550] tracking-[-0.45px]">{title}</h2>
          {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-1 -mr-2 grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-accent-wash"
        >
          <Icon name="close" size={17} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-2 pb-[26px] max-[600px]:px-5">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-[#f8fafd] px-7 py-4 max-[600px]:px-5 max-[600px]:[&>*]:flex-1">
          {footer}
        </div>
      )}
    </dialog>
  )
}
