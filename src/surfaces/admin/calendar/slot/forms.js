import { lookup } from '../../../../domain/bookings'
import { parseAmount } from '../../../../domain/money'

/**
 * Offerings a departure can be added for on this yacht: active, of a
 * published experience — and, for a charter window, private.
 *
 * @param {import('../../../../api/store').WorkspaceState} s
 * @param {string} yachtId
 * @param {'one_time' | 'charter_window'} kind
 */
export function offeringsFor(s, yachtId, kind) {
  return lookup(s).offeringList.filter(
    (o) =>
      o.yachtId === yachtId &&
      o.status === 'active' &&
      o.experience.status === 'published' &&
      (kind === 'one_time' || o.experience.mode === 'exclusive'),
  )
}

/** Blank means "use the offering's". @param {string} text */
export const parseCapacity = (text) => (text.trim() === '' ? null : Number(text))

/**
 * A typed price in cents, null for "use the offering's rate" — or undefined
 * when what was typed isn't an amount.
 *
 * @param {string} text
 */
export function parsePrice(text) {
  if (text.trim() === '') return null
  return parseAmount(text) ?? undefined
}

/** "17:45" plus 120 minutes → "19:45", clamped to the same day. @param {string} time @param {number} minutes */
export function clockPlus(time, minutes) {
  const [h, m] = time.split(':').map(Number)
  const total = Math.min(23 * 60 + 45, h * 60 + m + minutes)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
