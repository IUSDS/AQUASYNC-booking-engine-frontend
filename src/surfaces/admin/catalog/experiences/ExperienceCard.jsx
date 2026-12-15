import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../../components/StatusBadge'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { Icon } from '../../../../ui/Icon'
import { EXPERIENCE_STATUS } from '../../../../domain/status'
import { MODES, durationLabel, priceLabel } from '../../../../domain/experiences'
import { familyLabel } from '../../../../domain/families'
import { listJoin } from '../../../../lib/text'
import { cx } from '../../../../lib/cx'
import { canStore } from '../../../../api/source'

/**
 * One tour type on the experiences list (PRD §11.3 Screen 6): status, charter
 * mode, length, default rate — and where it actually sells, because an
 * experience that runs on no yacht sells nothing.
 *
 * The whole card is the link, so there is one tab stop per experience.
 *
 * @param {{ card: ReturnType<typeof import('../../../../domain/catalog').experienceCard> }} props
 */
export function ExperienceCard({ card }) {
  const { experience: x, selling, offerings, readiness } = card
  const mode = MODES[/** @type {keyof typeof MODES} */ (x.mode)]
  const passed = readiness ? readiness.checks.length - readiness.missing : 0

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-card bg-white/81 transition-shadow focus-within:ring-3 focus-within:ring-accent/25 hover:shadow-[0_18px_40px_#28446b17]">
      <div className="relative m-3 mb-0 aspect-[2/1] overflow-hidden rounded-[18px] bg-[#dfe8f4]">
        <YachtPhoto
          photo={card.hero}
          sizes="(max-width: 700px) calc(100vw - 56px), (max-width: 1250px) 46vw, 440px"
          alt=""
          className={cx('transition-transform duration-500 group-hover:scale-[1.03]', x.status !== 'published' && 'saturate-50')}
        />
        <StatusBadge status={EXPERIENCE_STATUS[/** @type {keyof typeof EXPERIENCE_STATUS} */ (x.status)]} className="absolute top-3 left-3 shadow-[0_2px_8px_#0f203514]" />
        {!x.onlineBooking && (
          <StatusBadge status="Quote only" className="absolute top-3 right-3 shadow-[0_2px_8px_#0f203514]" />
        )}
      </div>

      <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
        <p className="text-[11px] font-semibold tracking-[1.2px] text-[#687d9b] uppercase">{familyLabel(x.family)}</p>
        <h3 className="mt-1 font-display text-[20px] font-[550] tracking-[-0.45px]">
          <Link to={`/experiences/${x.id}`} className="outline-none after:absolute after:inset-0 after:content-['']">
            {x.name}
          </Link>
        </h3>
        {x.summary && <p className="mt-1 text-[13px] leading-relaxed text-muted">{x.summary}</p>}

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
          <Fact label="Length" value={`${durationLabel(x)}${x.variants.length ? ` · ${x.variants.length} variants` : ''}`} />
          <Fact label="Mode" value={mode?.label ?? x.mode} />
          {canStore('tourTypePricing') ? (
            <Fact label="Default rate" value={priceLabel(x.defaultPrice, x)} />
          ) : (
            <Fact label="Booking window" value={`${x.bookingWindowDays} days`} />
          )}
          {canStore('defaultCapacity') && <Fact label="Default capacity" value={`${x.defaultCapacity} guests`} />}
        </dl>

        {readiness && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-soft">Ready to publish</span>
              <span className="text-muted tabular-nums">
                {passed} of {readiness.checks.length} checks
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#e3eaf4]" aria-hidden="true">
              <div className="h-full rounded-full bg-accent" style={{ width: `${(passed / readiness.checks.length) * 100}%` }} />
            </div>
          </div>
        )}

        <ul className="mt-4 grid gap-1.5 border-t border-line-soft/70 pt-3.5 text-xs">
          <li className={cx('flex items-center gap-2', selling.length ? 'text-muted' : 'font-medium text-status-warning-fg')}>
            <Icon name="ship" size={14} className="shrink-0" />
            <span className="min-w-0 truncate">
              {selling.length
                ? `On sale on ${listJoin(selling.map((o) => o.yacht.name))}`
                : offerings.length
                  ? `Not on sale yet · ${offerings.length} offering${offerings.length === 1 ? '' : 's'} set up`
                  : 'Not offered on any yacht yet'}
            </span>
          </li>
          {card.upcoming > 0 && (
            <li className="flex items-center gap-2 text-muted">
              <Icon name="calendar" size={14} className="shrink-0" />
              {card.upcoming} upcoming booking{card.upcoming === 1 ? '' : 's'}
            </li>
          )}
        </ul>

        <span className="mt-auto flex items-center gap-1.5 pt-4 text-xs font-semibold text-accent" aria-hidden="true">
          Configure experience
          <Icon name="arrow" size={14} className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  )
}

/** @param {{ label: string, value: string }} props */
function Fact({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="mt-0.5 truncate font-medium text-ink">{value}</dd>
    </div>
  )
}
