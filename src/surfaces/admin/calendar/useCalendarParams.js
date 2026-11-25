import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { liveParams } from '../../../lib/url'

/** Filters that carry from view to view; the rest belong to one view. */
const CARRIED = ['date', 'fleet', 'yacht', 'experience']

const isDate = (/** @type {string | null} */ d) => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d))

/**
 * The calendar's place and filters, held in the URL: the date it is looking
 * at, the fleet / yacht / experience it is narrowed to (PRD Screen 10), the
 * departure open in the editor, and the open-slots range.
 *
 * So "Azure, the week of Sep 14" is a link a colleague can open, the
 * dashboard's week strip can land on a day, and the back button returns to
 * the view that was left.
 *
 * @param {string} today
 */
export function useCalendarParams(today) {
  const [params, setParams] = useSearchParams()

  const value = useMemo(() => {
    const date = params.get('date')
    const days = Number(params.get('days'))
    return {
      date: isDate(date) ? /** @type {string} */ (date) : today,
      fleet: params.get('fleet') ?? '',
      yacht: params.get('yacht') ?? '',
      experience: params.get('experience') ?? '',
      slot: params.get('slot') ?? '',
      days: [7, 14, 30, 60].includes(days) ? days : 14,
      show: params.get('show') === 'all' ? 'all' : 'bookable',
    }
  }, [params, today])

  const update = useCallback(
    (/** @type {Record<string, string | null | undefined>} */ patch) => {
      setParams(
        () => {
          const next = liveParams()
          for (const [key, v] of Object.entries(patch)) {
            if (v) next.set(key, v)
            else next.delete(key)
          }
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  /** The query string another calendar view should open with — same place, same filters. */
  const carried = useMemo(() => {
    const next = new URLSearchParams()
    for (const key of CARRIED) {
      const v = params.get(key)
      if (v) next.set(key, v)
    }
    const s = next.toString()
    return s ? `?${s}` : ''
  }, [params])

  return { ...value, update, carried }
}
