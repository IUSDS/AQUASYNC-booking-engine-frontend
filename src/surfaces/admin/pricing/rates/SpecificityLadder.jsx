import { SPECIFICITY, apiPricing } from '../../../../domain/rates'
import { cx } from '../../../../lib/cx'

/**
 * "Most specific wins", drawn (PRD Screen 15). The rungs read top to bottom:
 * a rule that names a variant beats one that names a season, and so on. When
 * `entries` is given each rung counts this card's rules that use it, and
 * `winner` marks the rung that decided a price.
 *
 * @param {{
 *   entries?: import('../../../../domain/rates').RateEntry[],
 *   winner?: import('../../../../domain/rates').RateEntry | null,
 *   layout?: 'row' | 'column',
 *   className?: string,
 * }} props
 */
export function SpecificityLadder({ entries, winner = null, layout = 'column', className }) {
  const uses = (/** @type {string} */ key) =>
    entries?.filter((e) => (key === 'variant' ? e.variantId : key === 'season' ? e.seasonId : key === 'days' ? e.days : key === 'lead' ? e.lead : e.party)).length ?? 0
  const top = winner ? SPECIFICITY.find((r) => (r.key === 'variant' ? winner.variantId : r.key === 'season' ? winner.seasonId : r.key === 'days' ? winner.days : r.key === 'lead' ? winner.lead : winner.party))?.key : null

  if (layout === 'row') {
    return (
      <ol className={cx('flex flex-wrap items-center gap-1.5 text-xs', className)} aria-label="Most specific wins, from most to least specific">
        {SPECIFICITY.map((r, i) => (
          <li key={r.key} className="flex items-center gap-1.5">
            <span className="rounded-full bg-white/80 px-2.5 py-1 font-medium text-ink-soft ring-1 ring-line-soft">{r.label}</span>
            {i < SPECIFICITY.length - 1 && <span aria-hidden="true" className="text-faint">›</span>}
          </li>
        ))}
        <li className="text-muted">› {apiPricing() ? 'no price' : 'the base rate'}</li>
      </ol>
    )
  }

  return (
    <div className={className}>
      <ol className="grid gap-1.5" aria-label="Most specific wins, from most to least specific">
        {SPECIFICITY.map((r, i) => {
          const n = uses(r.key)
          return (
            <li
              key={r.key}
              className={cx(
                'flex items-center gap-3 rounded-xl px-3 py-2 text-[13px]',
                top === r.key ? 'bg-accent text-white' : 'bg-white/70 ring-1 ring-line-soft',
              )}
              style={{ marginLeft: `${i * 10}px` }}
            >
              <span className={cx('grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold', top === r.key ? 'bg-white/20' : 'bg-accent-wash text-accent')}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{r.label}</span>
                <span className={cx('block text-xs', top === r.key ? 'text-white/80' : 'text-muted')}>{r.example}</span>
              </span>
              {entries && <span className={cx('text-xs tabular-nums', top === r.key ? 'text-white/90' : 'text-muted')}>{n ? `${n} rule${n === 1 ? '' : 's'}` : '—'}</span>}
            </li>
          )
        })}
        <li className="ml-[50px] rounded-xl border border-dashed border-hairline px-3 py-2 text-[13px] text-muted">
          {apiPricing() ? 'Nothing matches → no price, so it can’t be booked' : 'Nothing matches → the offering’s base rate'}
        </li>
      </ol>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        {apiPricing()
          ? 'When several rules match a booking, the one higher up wins. Between two rules on the same steps, the one whose season has the higher priority wins.'
          : 'When several rules match a departure, the one higher up wins. Between two rules on the same step, the narrower one wins — a holiday beats high season, “Saturday” beats “weekends”.'}
      </p>
    </div>
  )
}
