/** Money is whole cents everywhere, as in the API. */
export const $ = (/** @type {number} */ dollars) => Math.round(dollars * 100)
export const usd = (/** @type {number} */ cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })
export const usdShort = (/** @type {number} */ cents) => {
  const n = cents / 100
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`
  if (Math.abs(n) >= 1000) return `$${Math.round(n / 1000)}K`
  return usd(cents)
}
export const parseUsd = (/** @type {string} */ s) => Math.round(Number(String(s).replace(/[^0-9.]/g, '')) * 100) || 0

/**
 * Split a commission: between firms, then referral, then the house and its
 * brokers. Works in cents; the leftover cent stays with the house, so the
 * lines always add up to the total.
 *
 * @param {number} price
 * @param {{ rate: number, otherFirm?: { name: string, share: number } | null, referral?: { name: string, amount: number } | null, house: number, brokers: { id: string, share: number }[] }} c
 */
export function splitCommission(price, c) {
  const total = Math.round((price * c.rate) / 100)
  const other = c.otherFirm ? Math.round((total * c.otherFirm.share) / 100) : 0
  const ours = total - other
  const referral = c.referral?.amount ?? 0
  const pool = ours - referral
  const forBrokers = Math.round((pool * (100 - c.house)) / 100)
  const brokers = c.brokers.map((b) => ({ id: b.id, share: b.share, amount: Math.floor((forBrokers * b.share) / 100) }))
  const house = pool - brokers.reduce((n, b) => n + b.amount, 0)
  return { total, other, ours, referral, pool, house, brokers, shares: c.brokers.reduce((n, b) => n + b.share, 0) }
}
