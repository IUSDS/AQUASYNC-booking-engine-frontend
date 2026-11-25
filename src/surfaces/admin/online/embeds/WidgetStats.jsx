import { useEffect, useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Notice } from '../../../../ui/Notice'
import { CONNECTED } from '../../../../api/source'
import { statsFromApi, widgetStats } from '../../../../api/widgets'
import { formatMoney, money } from '../../../../domain/money'
import { formatCalendarDate } from '../../../../domain/time'
import { sampleWidgetStats } from '../../../widget/journey/sampleApi'

/**
 * How a widget is doing: views and journeys the widget counts itself, then
 * the quotes, carts, orders and bookings guests made through it, and what
 * those bookings are worth. Booked isn't money received — online payment
 * isn't built yet, so every widget booking starts unpaid.
 *
 * @param {{ widget: import('../../../../domain/widgets').Widget }} props
 */
export function WidgetStats({ widget }) {
  const [round, setRound] = useState(0)
  const [held, setHeld] = useState(/** @type {{ key: string, result: Awaited<ReturnType<typeof widgetStats>> } | null} */ (null))
  const key = `${widget.id}#${round}`

  useEffect(() => {
    const ac = new AbortController()
    const load = CONNECTED ? widgetStats(widget.id, ac.signal) : Promise.resolve({ ok: /** @type {const} */ (true), stats: statsFromApi(sampleWidgetStats(widget.publicKey)) })
    load.then((result) => {
      if (!ac.signal.aborted) setHeld({ key, result })
    })
    return () => ac.abort()
  }, [key, widget.id, widget.publicKey])

  const result = held?.key === key ? held.result : null
  const s = result?.ok ? result.stats : null
  const count = (/** @type {number | null} */ n) => (n === null ? '—' : n.toLocaleString())
  const tiles = s
    ? [
        { label: 'Views', value: count(s.views), hint: 'Times the widget was opened' },
        { label: 'Journeys', value: count(s.journeys), hint: s.journeys === null ? 'Not counted here' : 'Guests who started booking' },
        { label: 'Quotes', value: count(s.quotes), hint: 'Trips priced' },
        { label: 'Carts', value: count(s.carts), hint: 'Carts started' },
        { label: 'Orders', value: count(s.orders), hint: 'Requests to book' },
        { label: 'Bookings', value: count(s.bookings), hint: s.bookedCents === null ? 'Made on hold' : `${formatMoney(money(s.bookedCents, s.currency), { cents: s.bookedCents % 100 !== 0 })} booked` },
      ]
    : []

  return (
    <Panel className="mb-0">
      <PanelHead
        title="How it’s doing"
        sub={s?.from && s.to ? `${formatCalendarDate(s.from, 'medium')} – ${formatCalendarDate(s.to, 'medium')}` : 'Since it went live'}
        action={
          <Button size="small" onClick={() => setRound((n) => n + 1)} disabled={!result}>
            Refresh
          </Button>
        }
      />
      <PanelBody>
        {!result ? (
          <p className="text-[13px] text-muted">Counting…</p>
        ) : !result.ok ? (
          <Notice tone="critical">{result.error}</Notice>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-x-4 gap-y-4 max-[520px]:grid-cols-2">
              {tiles.map((t) => (
                <div key={t.label}>
                  <dt className="text-xs text-muted">{t.label}</dt>
                  <dd className="mt-0.5 font-display text-[22px] leading-none font-[500] tabular-nums">{t.value}</dd>
                  <dd className="mt-1 text-[11px] text-muted">{t.hint}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-muted">Booked is what those bookings are worth, not money received: widget bookings start on hold and unpaid until the team confirms them and takes payment.</p>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}
