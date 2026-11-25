import { useCallback, useEffect, useRef, useState } from 'react'
import { ToastContext } from '../hooks/useToast'
import { Icon } from './Icon'

/**
 * Hosts the console's toast. One at a time — a newer confirmation replaces the
 * older one rather than stacking — and it lives in a polite live region, so a
 * screen reader hears it without losing its place.
 *
 * @param {{ children: import('react').ReactNode }} props
 */
export function ToastProvider({ children }) {
  const [message, setMessage] = useState(/** @type {string | null} */ (null))
  const timer = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined))

  const show = useCallback((/** @type {string} */ text) => {
    clearTimeout(timer.current)
    setMessage(text)
    timer.current = setTimeout(() => setMessage(null), 4200)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="toast-host pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
      >
        {message && (
          <p className="pointer-events-auto flex items-center gap-2.5 rounded-pill bg-deep px-5 py-3 text-[13px] text-white shadow-[0_18px_40px_#17263840]">
            <Icon name="check" size={16} className="text-[#9fc0fb]" />
            {message}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  )
}
