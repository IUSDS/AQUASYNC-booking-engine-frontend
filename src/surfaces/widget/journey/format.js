import { formatMoney, money } from '../../../domain/money'
import { formatCalendarDate, formatClock } from '../../../domain/time'

/** `288911, 'usd'` → `$2,889.11`; whole dollars without cents. @param {number} cents @param {string | null | undefined} currency */
export const cash = (cents, currency) => formatMoney(money(cents, currency || 'usd'), { cents: cents % 100 !== 0 })

/**
 * "From $1,700 per charter" — the API's starting price: the base rate,
 * before taxes, fees and extras.
 *
 * @param {any} price
 */
export const fromPrice = (price) => (price ? `From ${cash(price.amount_cents, price.currency)} per ${price.per ?? 'charter'}` : null)

/** `2026-09-18`, `09:00` → `Fri, Sep 18 · 9:00 AM`. @param {{ date: string, time: string }} d */
export const when = (d) => `${formatCalendarDate(d.date, 'weekday')} · ${formatClock(d.time)}`

/** "2 adults, 1 child". @param {{ adults?: number, children?: number, party_size: number }} g */
export function guestWords(g) {
  if (g.adults === undefined) return `${g.party_size} guest${g.party_size === 1 ? '' : 's'}`
  const kids = g.children ? `, ${g.children} child${g.children === 1 ? '' : 'ren'}` : ''
  return `${g.adults} adult${g.adults === 1 ? '' : 's'}${kids}`
}
