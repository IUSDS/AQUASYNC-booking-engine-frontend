import { createContext, useContext, useEffect } from 'react'
import { useToast } from '../../../../hooks/useToast'
import { bookingPath, isPlainClick } from '../../../../hooks/useBookingQuickView'
import { CONNECTED } from '../../../../api/source'
import { formatDateTime } from '../../../../domain/time'

/** What a booking needs loaded before it can be shown, connected. */
export const BOOKING_MODULES = ['bookings', 'quotes', 'customers', 'yachts', 'offerings', 'tourTypes', 'crew', 'crewRules']

/**
 * The booking a link names — by its reference, or by the booking service's id
 * (a departure on the calendar links a booking by the service's id).
 *
 * @param {import('../../../../api/store').WorkspaceState} state
 * @param {string} id
 */
export function findBooking(state, id) {
  return state.bookings.find((b) => b.id === id || b.api?.id === id) ?? null
}

/**
 * The words a booking is headed with, wherever it is opened: whose trip it
 * is, what and when, and its reference and channel above.
 *
 * @param {import('../../../../api/store').WorkspaceState['bookings'][number]} booking
 * @param {import('../../../../domain/bookings').BookingView} view
 */
export function bookingHeading(booking, view) {
  return {
    eyebrow: `${booking.id} · ${view.channelLabel}`,
    title: view.customer?.name ?? booking.contact?.name ?? booking.id,
    sub: `${view.experience?.name} on ${view.yacht?.name} · ${formatDateTime(booking.starts_at, booking.timezone)}`,
  }
}

/**
 * Connected, a booking is read again in full when it's opened — its price
 * lines and timeline aren't in the list. On its page and in the quick view
 * alike.
 *
 * @param {import('../../../../api/store').WorkspaceState['bookings'][number] | null} booking
 */
export function useBookingHydration(booking) {
  const toast = useToast()
  const apiId = booking?.api?.id ?? null
  const isQuoteRecord = booking?.status === 'quote'
  useEffect(() => {
    if (!CONNECTED || !apiId) return
    const read = import('../../../../api/bookingRecords').then((m) => (isQuoteRecord ? m.hydrateQuote(apiId) : m.hydrateBooking(apiId)))
    read.then((r) => {
      if (!r.ok) toast(`Some of this booking didn’t load: ${r.error}`)
    })
  }, [apiId, isQuoteRecord, toast])
}

/**
 * How a link to one of the booking's own tabs behaves. On the booking's page
 * (no provider) it goes to the tab's address; in the quick view the provider
 * switches the tab in place.
 *
 * @type {import('react').Context<((path: string) => void) | null>}
 */
export const TabSwitch = createContext(/** @type {((path: string) => void) | null} */ (null))

/**
 * Props for a link to one of this booking's tabs — "Assign crew" in an alert,
 * a check on the overview. Always a real link, so it can still be opened in a
 * new tab; in the quick view a plain click just switches the tab.
 *
 * @param {string} bookingId
 */
export function useTabLink(bookingId) {
  const select = useContext(TabSwitch)
  return (/** @type {string} */ path) => ({
    to: bookingPath(bookingId, path),
    onClick: select
      ? (/** @type {import('react').MouseEvent} */ event) => {
          if (!isPlainClick(event)) return
          event.preventDefault()
          select(path)
        }
      : undefined,
  })
}
