import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { liveParams } from '../lib/url'

/**
 * A booking opened over the page it was clicked on — from the calendar, a
 * crew board, a report — instead of taking the operator away from it.
 *
 * Like the calendar's open departure (`?slot=`), it is held in the address:
 * `?booking=AQ-1054&bookingTab=payments`. So the back button closes it, a
 * reload keeps it open, and a colleague sent the link sees the same booking
 * over the same page. The booking's own page (`/bookings/AQ-1054`) is still
 * there for when the whole screen is wanted — the quick view links to it.
 */
export const QUICK_VIEW = 'booking'
export const QUICK_VIEW_TAB = 'bookingTab'

/**
 * A booking's own page, on one of its tabs.
 *
 * @param {string} id
 * @param {string} [tab] the tab's path — '' for the overview
 */
export function bookingPath(id, tab = '') {
  return `/bookings/${encodeURIComponent(id)}${tab ? `/${tab}` : ''}`
}

/**
 * A plain click — not one asking for a new tab or window, which should still
 * get the link's own page.
 *
 * @param {import('react').MouseEvent} event
 */
export function isPlainClick(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

/**
 * Open, switch and close the booking quick view.
 *
 * Opening it adds a history entry, so back closes it. Opening another booking
 * from inside it, or changing its tab, replaces that entry — closing it then
 * always returns to the page underneath, never to the booking before.
 */
export function useBookingQuickView() {
  const navigate = useNavigate()
  const location = useLocation()
  /** @type {Record<string, unknown> | null} */
  const state = location.state && typeof location.state === 'object' ? location.state : null
  const pushed = Boolean(state?.quickView)

  const write = useCallback(
    (/** @type {Record<string, string | null>} */ patch, /** @type {{ replace: boolean, state: unknown }} */ options) => {
      const next = liveParams()
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      const search = next.toString()
      // The address as it is now, like liveParams: while the next page's code loads, the router
      // keeps the last page on screen, and a link on it would otherwise resolve against that page.
      navigate({ pathname: window.location.pathname, search: search ? `?${search}` : '', hash: window.location.hash }, options)
    },
    [navigate],
  )

  const open = useCallback(
    (/** @type {string} */ id, /** @type {string} */ tab = '') => {
      const already = liveParams().has(QUICK_VIEW)
      write({ [QUICK_VIEW]: id, [QUICK_VIEW_TAB]: tab || null }, already ? { replace: true, state } : { replace: false, state: { ...state, quickView: true } })
    },
    [write, state],
  )

  const setTab = useCallback((/** @type {string} */ tab) => write({ [QUICK_VIEW_TAB]: tab || null }, { replace: true, state }), [write, state])

  const close = useCallback(() => {
    if (pushed) navigate(-1)
    else write({ [QUICK_VIEW]: null, [QUICK_VIEW_TAB]: null }, { replace: true, state })
  }, [pushed, navigate, write, state])

  return { open, setTab, close }
}
