import { useNavigate } from 'react-router-dom'
import { Card, CardHeader } from '../../../../ui/Card'
import { RoundLink } from '../../../../ui/RoundLink'
import { formatMoney } from '../../../../domain/money'

/**
 * Today's booked revenue, with the split by hull underneath.
 *
 * The bars are buttons, not decoration — each one is a route into that yacht's
 * numbers. The tallest hull is highlighted so the eye lands on the earner.
 *
 * @param {{
 *   total: import('../../../../domain/money').Money,
 *   byYacht: { name: string, revenue: import('../../../../domain/money').Money, height: number }[],
 * }} props
 */
export function BookedRevenueCard({ total, byYacht }) {
  const navigate = useNavigate()
  const peak = Math.max(...byYacht.map((y) => y.height))

  return (
    <Card enter={1}>
      <CardHeader
        title="Booked revenue"
        action={<RoundLink to="/reports" label="View revenue reports" />}
      />

      <div className="mt-0.5 mb-2.5 flex items-center gap-[13px]">
        <strong className="font-display text-[31px] font-normal tracking-[-1px] max-[600px]:text-[38px]">
          {formatMoney(total)}
        </strong>
        <small className="max-w-16 text-[11px] leading-normal text-[#78849a]">
          Today’s
          <br />
          departures
        </small>
      </div>

      <div
        className="mt-2 flex h-[142px] items-end justify-around gap-[11px] max-[600px]:h-40 min-[1500px]:h-[168px]"
        role="group"
        aria-label="Booked revenue by yacht"
      >
        {byYacht.map((yacht) => (
          <div
            key={yacht.name}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-[9px]"
          >
            <small className="text-[10px] whitespace-nowrap text-[#485e7c] max-[600px]:text-xs">
              {formatMoney(yacht.revenue)}
            </small>
            <button
              onClick={() => navigate('/reports')}
              style={{ height: yacht.height }}
              aria-label={`${yacht.name} booked revenue ${formatMoney(yacht.revenue)}`}
              className={
                'w-2.5 min-h-1.5 rounded-[10px] transition-opacity hover:opacity-80 ' +
                (yacht.height === peak ? 'bg-data-bar' : 'bg-deep-bar')
              }
            />
            <label className="max-w-full truncate text-[10px] text-[#738197] max-[600px]:text-xs">
              {yacht.name}
            </label>
          </div>
        ))}
      </div>
    </Card>
  )
}
