import { DEDUCTIONS } from '../domain/pricing'
import { formatMoney } from '../domain/money'
import { formatCalendarDate } from '../domain/time'
import { cx } from '../lib/cx'

/**
 * The one price breakdown (PRD §8.2 Screen 5, §28).
 *
 * Quote, checkout, portal, receipt and refund preview all render this component
 * — do not fork it per surface. Lines arrive already in the PRD's fixed order
 * from `domain/pricing`; this only draws them. Discounts and credits show a
 * minus sign in words as well as colour, a tax already in the prices reads
 * "incl." and isn't added again, and every amount is to the cent: this is the
 * figure the customer agreed to.
 *
 * `split` adds the "due now / due later" block under the total, so the
 * customer is never surprised by the second payment.
 *
 * @param {{
 *   lines: import('../domain/pricing').PriceLine[],
 *   total: import('../domain/money').Money,
 *   split?: { label: string, due_date: string, amount: import('../domain/money').Money }[],
 *   caption?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function PriceBreakdown({ lines, total, split, caption, className }) {
  return (
    <div className={className}>
      <dl className="text-sm">
        {lines.map((line, i) => {
          // A deduction, or a rule that lowers the rate ("Last-minute seats −15%").
          const minus = DEDUCTIONS.has(line.kind) || line.amount.amount_cents < 0
          const amount = { ...line.amount, amount_cents: Math.abs(line.amount.amount_cents) }
          return (
            <div
              key={`${line.kind}-${i}`}
              className="flex items-baseline justify-between gap-4 border-b border-dashed border-hairline/70 py-2.5"
            >
              <dt className="min-w-0">
                <span className={cx(line.kind === 'base' ? 'font-medium text-ink' : 'text-ink-soft')}>
                  {line.label}
                </span>
                {line.detail && <span className="mt-0.5 block text-xs text-muted">{line.detail}</span>}
                {line.reason && <span className="mt-0.5 block text-xs text-muted italic">Reason: {line.reason}</span>}
              </dt>
              <dd className={cx('shrink-0 tabular-nums', line.included ? 'text-muted' : minus ? 'text-[#2f7a55]' : 'text-ink')}>
                {line.included ? (
                  <>
                    <span className="text-xs">incl. </span>
                    {formatMoney(amount, { cents: true })}
                  </>
                ) : (
                  <>
                    {minus && <span className="sr-only">minus </span>}
                    {minus ? '−' : ''}
                    {formatMoney(amount, { cents: true })}
                  </>
                )}
              </dd>
            </div>
          )
        })}
        <div className="flex items-baseline justify-between gap-4 pt-3.5">
          <dt className="font-display text-[15px] font-semibold">Total</dt>
          <dd className="font-display text-[22px] font-medium tracking-[-0.5px] tabular-nums">
            {formatMoney(total, { cents: true })}
          </dd>
        </div>
      </dl>

      {split && split.length > 0 && (
        <div className="mt-4 grid gap-2 rounded-2xl bg-notice p-4">
          {split.map((part, i) => (
            <div key={part.label} className="flex items-baseline justify-between gap-4 text-[13px]">
              <span className={i === 0 ? 'font-semibold text-ink' : 'text-notice-fg'}>
                {part.label}
                <span className="font-normal text-muted"> · {i === 0 ? 'due' : 'due by'} {formatCalendarDate(part.due_date, 'medium')}</span>
              </span>
              <span className={cx('tabular-nums', i === 0 ? 'font-semibold text-ink' : 'text-notice-fg')}>
                {formatMoney(part.amount, { cents: true })}
              </span>
            </div>
          ))}
        </div>
      )}

      {caption && <p className="mt-3 text-xs leading-relaxed text-muted">{caption}</p>}
    </div>
  )
}
