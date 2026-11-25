import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { liveParams } from '../../../lib/url'

const KEYS = ['q', 'queue', 'status', 'payment', 'yacht', 'experience', 'channel', 'from', 'to', 'flagged', 'sort', 'dir']

/** Filters beyond the always-visible row, used to decide whether "More filters" starts open. */
export const SECONDARY = ['yacht', 'experience', 'channel', 'from', 'to', 'flagged']

/**
 * The bookings list's filters, held in the URL.
 *
 * A filtered list is then something you can bookmark, send to a colleague, or
 * link to from a dashboard card ("Quotes expiring" → `/bookings?queue=quotes`),
 * and the back button returns to exactly the list you left (PRD §17 — "cards
 * deep-link to the filtered list they summarize").
 */
export function useBookingFilters() {
  const [params, setParams] = useSearchParams()

  const filters = useMemo(() => {
    /** @type {Record<string, string>} */
    const f = {}
    for (const key of KEYS) {
      const value = params.get(key)
      if (value) f[key] = value
    }
    return f
  }, [params])

  const update = useCallback(
    (/** @type {Record<string, string | null | undefined>} */ patch) => {
      setParams(
        () => {
          const next = liveParams()
          for (const [key, value] of Object.entries(patch)) {
            if (value) next.set(key, value)
            else next.delete(key)
          }
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  const reset = useCallback(() => {
    setParams(
      () => {
        const next = new URLSearchParams()
        const current = liveParams()
        // Reset clears what narrows the list, not how it is ordered.
        for (const key of ['sort', 'dir']) {
          const value = current.get(key)
          if (value) next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  }, [setParams])

  const activeCount = KEYS.filter((k) => !['sort', 'dir', 'queue'].includes(k) && filters[k]).length

  return { filters, update, reset, activeCount }
}
