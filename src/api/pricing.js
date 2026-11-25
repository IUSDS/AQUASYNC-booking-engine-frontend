import { commit, getState, newId } from './store'
import { entry, fail } from './audit'
import { formatMoney, money } from '../domain/money'
import { formatCalendarDate } from '../domain/time'
import { creditBalance } from '../domain/charges'
import { lookup } from '../domain/bookings'

/**
 * Pricing actions (PRD §11.3 Screens 14–17) — owner only. What's here is
 * what every pricing module shares, and credit notes and gift certificates;
 * seasons, rate cards, fees, taxes, discounts and the policy library have
 * modules of their own (api/seasons.js, rateCards.js, charges.js,
 * policies.js).
 *
 * Shaped like the endpoints that will replace them: validate, apply, answer
 * `{ ok }` or `{ ok: false, error }` with a sentence fit to show. Nothing here
 * touches a booking already made: bookings keep the price lines and terms
 * they were sold with, so every change below affects future sales only.
 *
 * Editors that open a record pass the `updatedAt` they opened; a save against
 * a record someone else has changed since is refused (PRD §23.3).
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 * @typedef {import('../domain/charges').Credit} Credit
 */

export const OWNER_ONLY = 'Only an owner admin can change pricing.'
export const STALE = 'Someone else changed this after you opened it. Load the latest before saving.'

/** @param {State} s */
export const isOwner = (s) => s.session.role === 'Owner admin'

const isDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)

/**
 * @template {{ id: string }} T
 * @param {keyof State} key
 * @param {string} id
 * @param {(record: T, s: State) => T} update
 */
function updateIn(key, id, update) {
  commit((s) => ({ ...s, [key]: /** @type {T[]} */ (/** @type {unknown} */ (s[key])).map((r) => (r.id === id ? update(r, s) : r)) }))
}

/* ---------------------------------------------------------------------------
   Credits (Screen 16)
--------------------------------------------------------------------------- */

/**
 * Issue a credit note to a customer, or a gift certificate to whoever holds
 * the code.
 *
 * @param {{ kind: Credit['kind'], customerId: string | null, holder: string, amount: import('../domain/money').Money, expiresOn: string | null, reason: string }} input
 * @returns {Result & { code?: string }}
 */
export function issueCredit(input) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  if (!(input.amount.amount_cents > 0)) return fail('Enter the credit amount.')
  if (input.kind === 'credit_note' && !input.customerId) return fail('Choose the customer the credit note is for.')
  if (input.expiresOn && (!isDate(input.expiresOn) || input.expiresOn <= s.workspace.today)) return fail('The expiry must be after today.')
  if (!input.reason.trim()) return fail('Say why it’s issued — it shows on the credit’s history.')
  const prefix = input.kind === 'gift_certificate' ? 'GC' : 'CR'
  let n = 5000 + s.credits.length
  let code = `${prefix}-${n}`
  while (s.credits.some((c) => c.code === code) || s.discounts.some((d) => d.code === code)) code = `${prefix}-${++n}`
  const customer = input.customerId ? lookup(s).customers.get(input.customerId) : null
  /** @type {Credit} */
  const credit = {
    id: newId('credit'),
    code,
    kind: input.kind,
    customerId: input.customerId,
    holder: customer?.name ?? (input.holder.trim() || 'Bearer'),
    amount: money(input.amount.amount_cents),
    issuedOn: s.workspace.today,
    expiresOn: input.expiresOn,
    reason: input.reason.trim(),
    sourceBookingId: null,
    status: 'active',
    redemptions: [],
    audit: [entry(s, `${input.kind === 'gift_certificate' ? 'Gift certificate' : 'Credit note'} issued · ${formatMoney(input.amount, { cents: true })}`, input.reason.trim())],
  }
  commit((st) => ({ ...st, credits: [...st.credits, credit] }))
  return { ok: true, id: credit.id, code }
}

/**
 * Void a credit's remaining balance. What was already redeemed stays on the
 * bookings that used it.
 *
 * @param {string} id
 * @param {{ reason: string }} input
 * @returns {Result}
 */
export function voidCredit(id, { reason }) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const credit = s.credits.find((c) => c.id === id)
  if (!credit) return fail('This credit no longer exists.')
  if (credit.status === 'void') return fail(`${credit.code} is already void.`)
  if (!reason.trim()) return fail('Say why it’s voided.')
  updateIn('credits', id, (c) => ({ ...c, status: 'void', audit: [...c.audit, entry(s, `Voided · ${formatMoney(creditBalance(c), { cents: true })} balance cancelled`, reason.trim())] }))
  return { ok: true }
}

/**
 * Extend a credit's expiry — goodwill, or a guest who couldn't travel.
 *
 * @param {string} id
 * @param {{ expiresOn: string, reason: string }} input
 * @returns {Result}
 */
export function extendCredit(id, { expiresOn, reason }) {
  const s = getState()
  if (!isOwner(s)) return fail(OWNER_ONLY)
  const credit = s.credits.find((c) => c.id === id)
  if (!credit) return fail('This credit no longer exists.')
  if (credit.status === 'void') return fail(`${credit.code} is void.`)
  if (!isDate(expiresOn) || expiresOn <= s.workspace.today || (credit.expiresOn && expiresOn <= credit.expiresOn)) return fail('Choose a later expiry date.')
  if (!reason.trim()) return fail('Say why the expiry moves.')
  updateIn('credits', id, (c) => ({ ...c, expiresOn, audit: [...c.audit, entry(s, `Expiry moved to ${formatCalendarDate(expiresOn, 'medium')}`, reason.trim())] }))
  return { ok: true }
}
