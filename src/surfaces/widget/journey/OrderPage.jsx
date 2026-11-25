import { useEffect, useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useRemote, widgetApi } from './widgetApi'
import { JourneyFrame } from './JourneyPage'
import { readOrder, readSession, writeSession } from './order'
import { AccessLinkForm, OrderSummary } from './OrderSteps'
import { Loading } from './ui'

/**
 * The guest's own order page, `/book/{public key}/order?token=…` — the link
 * the order's confirmation gives them, and the one the operator's email will
 * carry. The token is the only key to it (`X-Order-Token`): it's kept in this
 * tab and taken out of the address at once, so it isn't left in the history,
 * a screenshot or a referrer. A link that doesn't open an order offers a new
 * one by email, without saying whether the order exists.
 */
export function OrderPage() {
  const { publicKey = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const embed = params.get('embed') === '1'
  const api = useMemo(() => widgetApi(publicKey), [publicKey])
  const config = useRemote(`config:${publicKey}`, () => api.config())
  const storeKey = `aquasync:order:${publicKey}`
  // A link's token wins over the one this tab kept — it may be another order.
  const token = params.get('token') || readSession(storeKey)

  useEffect(() => {
    if (!params.has('token')) return
    writeSession(storeKey, params.get('token'))
    const next = new URLSearchParams(params)
    next.delete('token')
    setParams(next, { replace: true })
  }, [params, setParams, storeKey])

  const order = useRemote(token ? `order:${token}` : null, () => api.myOrder(/** @type {string} */ (token)))
  const data = order.data ? readOrder(order.data) : null

  return (
    <JourneyFrame embed={embed} config={config.data}>
      {order.loading || config.loading ? (
        <Loading label="Opening your order…" />
      ) : data ? (
        <OrderSummary order={data}>
          <p className="text-[13px]">
            <Link to={`/book/${encodeURIComponent(publicKey)}${embed ? '?embed=1' : ''}`} className="font-medium text-accent hover:underline">
              Book another trip
            </Link>
          </p>
        </OrderSummary>
      ) : (
        <section className="mx-auto mt-6 max-w-xl rounded-card bg-white/90 p-6 shadow-[0_18px_50px_#2846701a] max-[600px]:p-4" aria-labelledby="lost-heading">
          <h1 id="lost-heading" className="font-display text-[22px] font-[600] tracking-[-0.5px]">
            {token ? 'This link doesn’t open an order' : 'Find your order'}
          </h1>
          <p className="mt-1 mb-4 text-sm text-muted">{token ? 'It may have expired. ' : ''}Enter your order reference and the email you booked with, and we’ll send you a new link.</p>
          <AccessLinkForm api={api} />
        </section>
      )}
    </JourneyFrame>
  )
}
