import { useEffect, useId, useRef } from 'react'
import { Icon } from './Icon'
import { pushModal } from './modalStack'
import { cx } from '../lib/cx'

const SIZES = {
  default: 'w-[min(520px,calc(100vw-32px))] max-h-[min(88svh,900px)]',
  wide: 'w-[min(720px,calc(100vw-32px))] max-h-[min(88svh,900px)]',
  xwide: 'w-[min(980px,calc(100vw-32px))] max-h-[min(88svh,900px)]',
  /**
   * A whole record over the page — a booking opened from a table or the
   * calendar. It sits on the shell's tinted surface, as a page does, so the
   * page's translucent panels and tabs keep their edges. A sheet on a phone.
   */
  full: 'app-shell-surface w-[min(1200px,calc(100vw-32px))] max-h-[min(94svh,1100px)] max-[600px]:h-svh max-[600px]:max-h-none max-[600px]:w-screen max-[600px]:max-w-none max-[600px]:rounded-none',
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
 * for. Added here: closing on a backdrop click, an optional eyebrow above the
 * title and description under it (both read out as the dialog's name and
 * description), actions beside the close button, and a footer that stays
 * pinned while a long body scrolls.
 *
 * Dialogs stack: one opened from inside another sits on top of it, and closing
 * it leaves the one underneath open. React hands a `<dialog>`'s close event to
 * every dialog it is rendered inside, so this one only answers its own.
 *
 * Use it for actions with consequences (PRD §14.6, §19) — the body should say
 * what will happen before the footer's button does it.
 *
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   title: import('react').ReactNode,
 *   eyebrow?: import('react').ReactNode,
 *   description?: import('react').ReactNode,
 *   actions?: import('react').ReactNode,
 *   footer?: import('react').ReactNode,
 *   size?: keyof typeof SIZES,
 *   children?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function Modal({ open, onClose, title, eyebrow, description, actions, footer, size = 'default', children, className }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null))
  const listOpenAtPress = useRef(false)
  const id = useId()

  // Closed, the component renders nothing, so there is no element left to close.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog || !open) return
    if (!dialog.open) dialog.showModal()
    return pushModal(dialog)
  }, [open])

  if (!open) return null

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onClose={(event) => {
        // A dialog opened inside this one closing is not this one closing.
        if (event.target === event.currentTarget) onClose()
      }}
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
        'modal-surface m-auto overflow-hidden rounded-[25px] border-0 p-0 text-ink shadow-[0_35px_110px_#17263850] backdrop:bg-[#17263866] open:flex open:flex-col',
        SIZES[size],
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 px-7 pt-[25px] pb-4 max-[600px]:px-5">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-xs font-medium text-muted">{eyebrow}</p>}
          <h2 id={`${id}-title`} className="font-display text-[19px] font-[550] tracking-[-0.45px] [overflow-wrap:anywhere]">
            {title}
          </h2>
          {description && (
            <p id={`${id}-description`} className="mt-1 text-[13px] text-muted">
              {description}
            </p>
          )}
        </div>
        <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-1.5">
          {actions}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-accent-wash"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-7 pt-2 pb-[26px] max-[600px]:px-5">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-[#f8fafd] px-7 py-4 max-[600px]:px-5 max-[600px]:[&>*]:flex-1">
          {footer}
        </div>
      )}
    </dialog>
  )
}
