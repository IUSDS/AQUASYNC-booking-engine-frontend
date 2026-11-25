import { createContext, useContext } from 'react'

/** @type {import('react').Context<((message: string) => void) | null>} */
export const ToastContext = createContext(/** @type {((message: string) => void) | null} */ (null))

/**
 * Show a short confirmation ("Payment recorded"). Toasts confirm what already
 * happened — anything the person must act on belongs in a notice or a dialog.
 */
export function useToast() {
  const show = useContext(ToastContext)
  if (!show) throw new Error('useToast must be used inside <ToastProvider>')
  return show
}
