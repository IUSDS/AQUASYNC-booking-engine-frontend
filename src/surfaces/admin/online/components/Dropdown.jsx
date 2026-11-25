import { useEffect, useId, useRef } from 'react'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { cx } from '../../../../lib/cx'

/**
 * A button that opens a panel under it — the flow builder's "Add" and "Book
 * buttons & embeds" menus. The panel closes on Escape and on a press outside
 * it; focus goes back to the button. On a phone it's a sheet along the bottom.
 *
 * @param {{
 *   label: import('react').ReactNode,
 *   icon?: import('../../../../ui/Icon').IconName,
 *   open: boolean,
 *   onOpenChange: (open: boolean) => void,
 *   align?: 'left' | 'right',
 *   width?: string,
 *   title: string,
 *   disabled?: boolean,
 *   children: import('react').ReactNode,
 * }} props
 */
export function Dropdown({ label, icon, open, onOpenChange, align = 'left', width = 'w-[360px]', title, disabled = false, children }) {
  const wrap = useRef(/** @type {HTMLDivElement | null} */ (null))
  const id = useId()

  useEffect(() => {
    if (!open) return
    // A press that lands on an open dropdown list belongs to the panel's own select (see ui/Modal.jsx).
    const listOpen = () => CSS.supports('selector(:open)') && Boolean(wrap.current?.querySelector('select:open'))
    const press = (/** @type {PointerEvent} */ e) => {
      if (wrap.current && !wrap.current.contains(/** @type {Node} */ (e.target)) && !listOpen()) onOpenChange(false)
    }
    const key = (/** @type {KeyboardEvent} */ e) => {
      if (e.key !== 'Escape') return
      onOpenChange(false)
      wrap.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', press)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', press)
      document.removeEventListener('keydown', key)
    }
  }, [open, onOpenChange])

  return (
    <div ref={wrap} className="relative">
      <Button aria-expanded={open} aria-controls={id} disabled={disabled} onClick={() => onOpenChange(!open)}>
        {icon && <Icon name={icon} size={16} />}
        {label}
        <Icon name="chevronRight" size={14} className={cx('transition-transform', open ? '-rotate-90' : 'rotate-90')} />
      </Button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={title}
          className={cx(
            'absolute top-[calc(100%+8px)] z-30 max-h-[min(78svh,720px)] overflow-y-auto rounded-[20px] border border-line bg-white p-5 text-ink shadow-[0_24px_60px_#1726383a]',
            // On a phone it's a sheet along the bottom of the screen.
            'max-[600px]:fixed max-[600px]:top-auto max-[600px]:right-3 max-[600px]:bottom-3 max-[600px]:left-3 max-[600px]:w-auto max-[600px]:max-h-[78svh]',
            align === 'right' ? 'right-0' : 'left-0',
            width,
          )}
        >
          {children}
        </div>
      )}
    </div>
  )
}
