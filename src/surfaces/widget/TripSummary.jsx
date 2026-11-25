import { YachtPhoto } from '../../components/YachtPhoto'
import { PriceBreakdown } from '../../components/PriceBreakdown'
import { Icon } from '../../ui/Icon'
import { formatMoney } from '../../domain/money'
import { formatCalendarDate, formatDateTime } from '../../domain/time'
import { partyWords } from './checkout'

/**
 * The trip so far, beside every checkout step: the yacht (a click from its
 * photos and details), when, who, and the price line by line with what's due
 * today — so nothing at payment is a surprise. On the price review step the
 * lines are the step itself, so this keeps to the total.
 *
 * @param {{
 *   view: import('./checkout').CheckoutView,
 *   party: import('./checkout').Party,
 *   onExplore: () => void,
 *   lines?: boolean,
 * }} props
 */
export function TripSummary({ view: v, party, onExplore, lines = true }) {
  const { yacht, experience, price, dueNow, schedule } = v
  if (!yacht || !experience) return null
  const count = yacht.media.length
  const later = schedule.slice(1)

  return (
    <aside aria-label="Your trip" className="sticky top-4 grid gap-4 rounded-card bg-white/80 p-5 max-[1000px]:static">
      <div>
        <button type="button" onClick={onExplore} className="group relative block aspect-[3/2] w-full overflow-hidden rounded-[22px] bg-[#e8eff9]">
          <YachtPhoto photo={yacht.hero} sizes="(max-width: 1000px) 92vw, 300px" alt="" className="transition-transform duration-500 group-hover:scale-[1.03]" />
          <span className="absolute bottom-3.5 left-3.5 rounded-full bg-[#122b4de8] px-3 py-2 text-xs text-white">
            {count ? `${count} photo${count === 1 ? '' : 's'} · ` : ''}Explore the yacht
          </span>
          <span className="sr-only">Photos and details of {yacht.name}</span>
        </button>
        <button type="button" onClick={onExplore} className="mt-3 flex w-full items-center justify-between rounded-btn border border-[#d8e1ee] bg-white px-[18px] py-[11px] text-[13px] font-medium hover:bg-accent-wash">
          Yacht photos & details
          <Icon name="arrow" size={16} />
        </button>
        <p className="mt-2 text-center text-xs text-muted">Description, features and guest guidelines</p>
      </div>

      <div>
        {yacht.marina && <p className="text-[11px] font-medium tracking-[0.12em] text-muted uppercase">{yacht.marina}</p>}
        <h2 className="mt-1.5 font-display text-[28px] font-medium tracking-[-1px]">{yacht.name}</h2>
        <dl className="mt-2 grid gap-1 text-sm text-ink-soft">
          <div>
            <dt className="sr-only">Experience</dt>
            <dd>{experience.name}</dd>
          </div>
          {v.startsAt && v.departure && (
            <div>
              <dt className="sr-only">Departs</dt>
              <dd>{formatDateTime(v.startsAt, yacht.timezone)}</dd>
            </div>
          )}
          <div>
            <dt className="sr-only">Party</dt>
            <dd>{partyWords(party)}</dd>
          </div>
        </dl>
      </div>

      {price && lines && <PriceBreakdown lines={price.lines} total={price.total} />}
      {price && !lines && (
        <p className="flex items-baseline justify-between border-t border-line pt-3">
          <span className="font-display text-[15px] font-semibold">Total</span>
          <span className="font-display text-[22px] font-medium tabular-nums">{formatMoney(price.total, { cents: true })}</span>
        </p>
      )}
      {!price && <p className="text-[13px] text-muted">Choose a departure to see the price.</p>}

      {dueNow && (
        <div>
          <p className="flex items-center justify-between gap-3 rounded-2xl bg-deep px-4 py-3.5 text-sm text-white">
            <span>{schedule.length > 1 ? 'Deposit due today' : 'Due today'}</span>
            <strong className="font-semibold tabular-nums">{formatMoney(dueNow.amount, { cents: true })}</strong>
          </p>
          {later.length > 0 && (
            <p className="mt-2.5 text-xs leading-relaxed text-muted">
              Then {later.map((l) => `${formatMoney(l.amount, { cents: true })} by ${formatCalendarDate(l.due_date, 'medium')}`).join(', then ')}. We’ll remind you, and you can pay in My Trips.
            </p>
          )}
        </div>
      )}
    </aside>
  )
}
