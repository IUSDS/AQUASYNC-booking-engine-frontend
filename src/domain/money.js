/**
 * Money handling.
 *
 * The API never sends a float or a formatted string — money is always
 * `{ amount_cents, currency }` (SDD §8.1). Keeping that shape all the way into
 * the components means the mock layer and the real API are interchangeable, and
 * that no arithmetic ever happens in floating point.
 *
 * @typedef {{ amount_cents: number, currency: string }} Money
 */

/**
 * @param {number} amountCents
 * @param {string} [currency]
 * @returns {Money}
 */
export function money(amountCents, currency = 'usd') {
  return { amount_cents: amountCents, currency }
}

/** @type {Map<string, Intl.NumberFormat>} */
const formatters = new Map()

function formatterFor(currency, fractionDigits) {
  const key = `${currency}:${fractionDigits}`
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits,
    })
    formatters.set(key, f)
  }
  return f
}

/**
 * Render money for display. Whole dollars by default — the console shows
 * rounded figures in summaries; pass `cents: true` where the exact figure
 * matters, such as a payment line.
 *
 * @param {Money} value
 * @param {{ cents?: boolean }} [options]
 * @returns {string}
 */
export function formatMoney(value, { cents = false } = {}) {
  const digits = cents ? 2 : 0
  return formatterFor(value.currency, digits).format(value.amount_cents / 100)
}

/**
 * @param {Money} a
 * @param {Money} b
 * @returns {Money}
 */
export function subtractMoney(a, b) {
  return money(a.amount_cents - b.amount_cents, a.currency)
}

/**
 * @param {Money[]} values
 * @param {string} [currency] Used when the list is empty.
 * @returns {Money}
 */
export function sumMoney(values, currency = 'usd') {
  if (!values.length) return money(0, currency)
  return money(
    values.reduce((total, v) => total + v.amount_cents, 0),
    values[0].currency,
  )
}

/**
 * @param {Money} a
 * @param {Money} b
 * @returns {boolean}
 */
export function isAtLeast(a, b) {
  return a.amount_cents >= b.amount_cents
}

/**
 * A percentage of an amount, rounded to the cent. Rounding happens once, here,
 * so every screen that shows a 30% deposit shows the same cent.
 *
 * @param {Money} value
 * @param {number} percent
 * @returns {Money}
 */
export function percentOf(value, percent) {
  return money(Math.round((value.amount_cents * percent) / 100), value.currency)
}

/**
 * @param {Money} value
 * @returns {boolean}
 */
export function isZero(value) {
  return value.amount_cents === 0
}

/**
 * Parse what a person typed into a money input ("1,250.50") into cents.
 * Returns null for anything that is not a non-negative amount.
 *
 * @param {string} text
 * @returns {number | null}
 */
export function parseAmount(text) {
  const cleaned = String(text).replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  return Math.round(Number(cleaned) * 100)
}

/**
 * The value a money input starts with — plain digits, no symbol or separators.
 *
 * @param {Money} value
 */
export function toAmountInput(value) {
  const cents = value.amount_cents
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}
