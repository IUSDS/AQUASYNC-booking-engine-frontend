import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../ui/Icon'
import { newIdempotencyKey } from '../../../api/http'
import { useRemote } from './widgetApi'
import { cash } from './format'
import { readOrder, readSession, writeSession } from './order'
import { CategoriesStep, DetailsStep, OfferingsStep, RegionsStep } from './Discover'
import { DateStep, OptionsStep } from './BookSteps'
import { CartStep, CheckoutStep, CustomerStep } from './CartSteps'
import { AccessLinkForm, OrderSummary } from './OrderSteps'

/**
 * A booking widget, as a guest goes through it (Booking Engine Phases 1–3
 * and the checkout's Step 2):
 *
 *   region → kind of trip → yacht → its page → day and departure → extras,
 *   priced live → cart → who's booking → checkout, checked → request to
 *   book → the order
 *
 * A Calendar widget skips the yacht's page and goes to the dates. A step
 * with one choice skips itself, and Back returns to where the guest came
 * from. The cart's token is kept in this tab's session storage, as the API
 * advises — it's the only way back into the cart.
 *
 * Asking to book places the order: every trip is booked on hold in one go,
 * or none is, and nothing is charged — the team confirms each trip and
 * arranges payment. The order's own token, shown once, opens the guest's
 * order page (`/book/{key}/order`); the cart's token is then let go.
 *
 * @typedef {import('../../../api/widgetPublic').WidgetApi} WidgetApi
 * @typedef {{ step: 'regions' }
 *   | { step: 'categories', region: { id: string, name: string } }
 *   | { step: 'offerings', region: { id: string, name: string } | null, category: { key: string, label: string } | null }
 *   | { step: 'details' | 'date', offeringId: string }
 *   | { step: 'options', offeringId: string, departure: any, editing?: string, start?: { addOns?: Record<string, number>, pickupId?: string, code?: string } }
 *   | { step: 'cart' | 'customer' | 'checkout' | 'order' }} View
 */

/**
 * A failure whose retry is the same request, so it keeps the same key: it may
 * have got there (no answer, a 5xx, BUSY), or it was turned away for now (a
 * 429). Anything else asks the guest to change something first.
 *
 * @param {any} r
 */
const mayHaveLanded = (r) => ['NETWORK_ERROR', 'TIMEOUT', 'SERVER_ERROR', 'BUSY', 'RATE_LIMITED'].includes(r.code) || r.status === 0 || r.status >= 500

const readToken = readSession
const writeToken = writeSession

/** A cart that is gone — lapsed, or never this widget's. @param {any} r */
const cartGone = (r) => !r.ok && (r.code === 'CART_EXPIRED' || r.code === 'CART_TOKEN_REQUIRED' || (r.status === 404 && /cart/i.test(r.error)))

/**
 * @param {{ api: WidgetApi, config: any, page?: boolean, embedded?: boolean }} props `page`: the journey is the whole page (scroll it to the top on a new step); otherwise it sits inside another screen (the console's preview).
 */
export function Journey({ api, config, page = true, embedded = false }) {
  const s = config.settings
  const calendarFirst = config.widget_type === 'calendar'
  const [stack, setStack] = useState(/** @type {View[]} */ ([{ step: 'regions' }]))
  const view = stack[stack.length - 1]
  const [party, setParty] = useState({ adults: 2, children: 0 })
  const tokenKey = `aquasync:cart:${api.key}`
  const [token, setToken] = useState(() => readToken(tokenKey))
  const [cart, setCart] = useState(/** @type {any} */ (null))
  const [busy, setBusy] = useState(/** @type {string | null} */ (null))
  const [failure, setFailure] = useState(/** @type {any} */ (null))
  const [message, setMessage] = useState(/** @type {string | null} */ (null))
  const [accepted, setAccepted] = useState(() => /** @type {Set<string>} */ (new Set()))
  const [order, setOrder] = useState(/** @type {import('./order').Order | null} */ (null))
  const orderTokenKey = `aquasync:order:${api.key}`
  // One key per press of "Request to book", kept for its retries, so a retry can never book twice.
  const orderKey = useRef(/** @type {string | null} */ (null))
  const top = useRef(/** @type {HTMLDivElement | null} */ (null))

  /** @param {View} v */
  const go = (v) => {
    setFailure(null)
    setMessage(null)
    setStack((st) => [...st, v])
  }
  /** @param {View} v */
  const replace = (v) => setStack((st) => [...st.slice(0, -1), v])
  const back =
    stack.length > 1
      ? () => {
          setFailure(null)
          setStack((st) => st.slice(0, -1))
        }
      : null

  const forget = () => {
    writeToken(tokenKey, null)
    setToken(null)
    setCart(null)
  }

  // The cart this tab started earlier, if it's still there — or the order it became.
  useRemote(token ? `cart:${token}` : null, () => api.getCart(/** @type {string} */ (token)), async (r) => {
    if (r.ok && r.data?.status && r.data.status !== 'open') {
      const placed = await api.cartOrder(/** @type {string} */ (token))
      if (placed.ok) {
        setOrder(readOrder(placed.data))
        setStack([{ step: 'order' }])
      } else forget()
    } else if (r.ok) setCart(r.data)
    else if (cartGone(r)) forget()
  })

  const checkout = useRemote(view.step === 'checkout' && token ? `checkout:${token}` : null, () => api.checkout(/** @type {string} */ (token)))

  // A new step starts at its top — and, embedded, the host page brings the frame into view.
  useEffect(() => {
    if (page) window.scrollTo({ top: 0 })
    else if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: 'start', behavior: 'smooth' })
    if (embedded && window.parent !== window) window.parent.postMessage({ type: 'aquasync:widget-step' }, '*')
  }, [stack.length, view.step, page, embedded])

  /** Keep the cart the API sent back, and a new cart's token. @param {any} data */
  const keepCart = (data) => {
    if (data.cart_token) {
      writeToken(tokenKey, data.cart_token)
      setToken(data.cart_token)
    }
    setCart(data)
  }

  /** Put a priced booking in the cart — or in place of the one being changed. @param {any} quote @param {string | undefined} editing */
  const addQuote = async (quote, editing) => {
    setBusy('add')
    setFailure(null)
    let r = token ? (editing ? await api.replaceItem(token, editing, quote.quote_id) : await api.addItem(token, quote.quote_id)) : await api.createCart(quote.quote_id)
    if (token && cartGone(r)) {
      forget()
      r = await api.createCart(quote.quote_id)
    }
    // The same departure is already there: the guest has changed their mind about it, so it takes this quote.
    if (!r.ok && r.code === 'ALREADY_IN_CART' && r.problem?.item_id && token) {
      r = await api.replaceItem(token, r.problem.item_id, quote.quote_id)
      if (r.ok) setMessage('That departure was already in your cart — it’s updated with these choices.')
    }
    setBusy(null)
    if (!r.ok) return setFailure(r)
    keepCart(r.data)
    setStack((st) => [...st, { step: 'cart' }])
  }

  /** Open a cart item to change it — its guests, extras, pickup and code as chosen. @param {any} item */
  const change = (item) => {
    setParty({ adults: item.guests.adults ?? item.guests.party_size, children: item.guests.children ?? 0 })
    go({
      step: 'options',
      offeringId: item.offering.offering_id,
      departure: item.departure,
      editing: item.item_id,
      start: { addOns: Object.fromEntries((item.add_ons ?? []).map((/** @type {any} */ a) => [a.add_on_id, a.quantity])), pickupId: item.pickup?.id ?? '', code: item.quote?.discount_code ?? '' },
    })
  }

  /** @param {any} item */
  const remove = async (item) => {
    if (!token) return
    setBusy(item.item_id)
    const r = await api.removeItem(token, item.item_id)
    setBusy(null)
    if (cartGone(r)) return forget()
    if (!r.ok) return setFailure(r)
    keepCart(r.data)
    if (view.step === 'checkout') checkout.reload()
  }

  /** What a checkout problem's button does. @param {any} problem @param {any} item */
  const solve = async (problem, item) => {
    if (problem.action === 'remove') return remove(item)
    if (problem.action === 'change') return change(item)
    if (!token) return
    setBusy(item.item_id)
    setMessage(null)
    const r = await api.refreshItem(token, item.item_id)
    setBusy(null)
    if (!r.ok) return setFailure(r)
    keepCart(r.data)
    const f = r.data.refreshed
    setMessage(f?.changed ? `The price is now ${cash(f.new_total_cents, r.data.totals.currency)} (it was ${cash(f.previous_total_cents, r.data.totals.currency)}).` : 'The price is unchanged — it’s good for another week.')
    checkout.reload()
  }

  /**
   * Ask to book: every trip held on hold in one go, or none. A refusal that
   * says the cart needs attention shows the checkout again.
   *
   * @param {string[]} agreements The ones the guest ticked.
   */
  const placeOrder = async (agreements) => {
    if (!token) return
    setBusy('order')
    setFailure(null)
    setMessage(null)
    orderKey.current ??= newIdempotencyKey()
    const r = await api.placeOrder(token, agreements, orderKey.current)
    setBusy(null)
    if (!r.ok) {
      if (!mayHaveLanded(r)) orderKey.current = null
      if (cartGone(r)) return forget()
      if (r.code === 'CART_NOT_READY' || r.code === 'CART_CHANGED') {
        setMessage(r.code === 'CART_CHANGED' ? 'Your cart changed while you were booking. Check it again, then book.' : 'Something in your cart needs attention first.')
        checkout.reload()
        return
      }
      return setFailure(r)
    }
    orderKey.current = null
    const placed = readOrder(r.data)
    setOrder(placed)
    if (placed.token) {
      writeToken(orderTokenKey, placed.token)
      writeToken(tokenKey, null)
      setToken(null)
      setCart(null)
    }
    setAccepted(new Set())
    setStack([{ step: 'order' }])
  }

  // A booked cart can't change: another trip starts a new one.
  const startOver = () => {
    forget()
    setOrder(null)
    setStack([{ step: 'regions' }])
  }

  /** @param {string} id */
  const toggle = (id) =>
    setAccepted((had) => {
      const next = new Set(had)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  /** @param {import('../../../api/widgetPublic').CustomerDetails} details */
  const saveCustomer = async (details) => {
    if (!token) return
    setBusy('customer')
    setFailure(null)
    const r = await api.setCustomer(token, details)
    setBusy(null)
    if (cartGone(r)) return forget()
    if (!r.ok) return setFailure(r)
    if (r.data?.items) keepCart(r.data)
    else setCart((/** @type {any} */ c) => ({ ...c, customer: r.data }))
    go({ step: 'checkout' })
  }

  const items = cart?.items?.length ?? 0

  return (
    <div ref={top} className="min-w-0 scroll-mt-4">
      {items > 0 && view.step !== 'cart' && view.step !== 'checkout' && view.step !== 'order' && (
        <div className="mb-4 flex justify-end">
          <button type="button" onClick={() => go({ step: 'cart' })} className="inline-flex items-center gap-2 rounded-btn border border-[#d8e1ee] bg-white px-4 py-2 text-[13px] font-semibold shadow-[0_4px_14px_#1a2b4412] hover:bg-accent-wash">
            <Icon name="book" size={15} />
            Cart · {items} trip{items === 1 ? '' : 's'}
          </button>
        </div>
      )}

      {view.step === 'regions' && <RegionsStep api={api} defaultRegionId={s.default_region_id} onPick={(region, auto) => (auto ? replace : go)({ step: 'categories', region })} />}
      {view.step === 'categories' && (
        <CategoriesStep key={view.region.id} api={api} region={view.region} onBack={back} onPick={(category, auto) => (auto ? replace : go)({ step: 'offerings', region: view.region, category })} />
      )}
      {view.step === 'offerings' && (
        <OfferingsStep
          key={`${view.region?.id}:${view.category?.key}`}
          api={api}
          region={view.region}
          category={view.category}
          columns={s.columns}
          calendarFirst={calendarFirst}
          onBack={back}
          onPick={(offeringId) => go({ step: calendarFirst ? 'date' : 'details', offeringId })}
          onOnly={(offeringId) => replace({ step: 'date', offeringId })}
        />
      )}
      {view.step === 'details' && <DetailsStep key={view.offeringId} api={api} offeringId={view.offeringId} onBack={back} onBook={() => go({ step: 'date', offeringId: view.offeringId })} />}
      {view.step === 'date' && (
        <DateStep
          key={view.offeringId}
          api={api}
          offeringId={view.offeringId}
          party={party}
          setParty={setParty}
          allowChildren={s.allow_children !== false}
          childAgeLimit={s.allow_children === false ? null : (s.child_age_limit ?? null)}
          onBack={back}
          onPick={(departure) => go({ step: 'options', offeringId: view.offeringId, departure })}
        />
      )}
      {view.step === 'options' && (
        <OptionsStep
          key={`${view.offeringId}:${view.departure.departure_id}:${view.editing ?? ''}`}
          api={api}
          offeringId={view.offeringId}
          departure={view.departure}
          party={party}
          setParty={setParty}
          allowChildren={s.allow_children !== false}
          start={view.start ?? null}
          changing={Boolean(view.editing)}
          busy={busy === 'add'}
          failure={failure}
          onBack={back}
          onDone={(quote) => addQuote(quote, view.editing)}
        />
      )}
      {view.step === 'cart' && (
        <>
          {message && (
            <p role="status" className="mb-4 rounded-2xl bg-status-default-bg px-4 py-3 text-[13px] text-status-default-fg">
              {message}
            </p>
          )}
          <CartStep cart={cart} busy={busy} error={failure} onChange={change} onRemove={remove} onMore={() => go({ ...stack[0] })} onContinue={() => go({ step: 'customer' })} onBack={back} />
        </>
      )}
      {view.step === 'customer' && <CustomerStep cart={cart} busy={busy === 'customer'} error={failure} onSave={saveCustomer} onBack={back} />}
      {view.step === 'checkout' && (
        <CheckoutStep
          checkout={checkout}
          busy={busy}
          message={message}
          error={failure}
          accepted={accepted}
          onToggle={toggle}
          // The console's preview (not a page of its own) stops here: asking to book would book for real.
          onOrder={page ? placeOrder : null}
          onProblem={solve}
          onEditDetails={() => go({ step: 'customer' })}
          onMore={() => go({ ...stack[0] })}
          onBack={back}
        />
      )}
      {view.step === 'order' && order && (
        <OrderSummary order={order} onAnother={startOver}>
          {order.token ? (
            <p className="rounded-card border border-[#e3e9f2] bg-white p-4 text-[13px]">
              <span className="font-semibold">Your order page.</span> Keep its link: it’s how you come back to this order. Don’t share it.{' '}
              <Link to={`/book/${encodeURIComponent(api.key)}/order?token=${encodeURIComponent(order.token)}${embedded ? '&embed=1' : ''}`} className="font-medium text-accent hover:underline">
                Open your order page
              </Link>
            </p>
          ) : (
            <section className="rounded-card border border-[#e3e9f2] bg-white p-4 text-[13px]" aria-labelledby="link-heading">
              <h2 id="link-heading" className="font-semibold">
                Need your order page?
              </h2>
              <p className="mt-1 mb-3 text-muted">We can email you a private link to it.</p>
              <AccessLinkForm api={api} reference={order.reference ?? ''} />
            </section>
          )}
        </OrderSummary>
      )}
    </div>
  )
}
