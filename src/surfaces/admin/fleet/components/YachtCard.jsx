import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../../components/StatusBadge'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { Icon } from '../../../../ui/Icon'
import { YACHT_STATUS } from '../../../../domain/status'
import { MAINTENANCE_KINDS, windowLabel } from '../../../../domain/yachts'
import { daysBetween, formatCalendarDate, relativeDay } from '../../../../domain/time'
import { cx } from '../../../../lib/cx'

const SIGNAL_TONE = {
  critical: 'text-status-critical-fg',
  warning: 'text-status-warning-fg',
  neutral: 'text-muted',
}

/**
 * One yacht on the fleet list (PRD §11.3 Screen 3): photo, name, category,
 * guest limit and status — then only the things that need someone's eye, in
 * order of urgency: what's blocking it today, bookings to re-accommodate,
 * certificates, what's coming up.
 *
 * The whole card is the link to the profile; nothing inside it is a second
 * target, so there is one tab stop per yacht.
 *
 * @param {{ card: ReturnType<typeof import('../../../../domain/fleet').yachtCard>, today: string }} props
 */
export function YachtCard({ card, today }) {
  const { yacht } = card
  /** @type {{ key: string, icon: import('../../../../ui/Icon').IconName, tone: keyof typeof SIGNAL_TONE, text: string }[]} */
  const signals = []

  if (card.blockedToday?.type === 'maintenance') {
    const w = card.blockedToday.record
    signals.push({ key: 'blocked', icon: 'wrench', tone: 'warning', text: `${MAINTENANCE_KINDS[w.kind]} until ${formatCalendarDate(w.to, 'short')}` })
  } else if (card.blockedToday?.type === 'blackout') {
    signals.push({ key: 'blocked', icon: 'calendar', tone: 'warning', text: `${card.blockedToday.record.name} — no sailing today` })
  }
  if (card.flagged) {
    signals.push({ key: 'flagged', icon: 'warning', tone: 'warning', text: `${card.flagged} booking${card.flagged === 1 ? '' : 's'} to re-accommodate` })
  }
  for (const w of card.warnings) {
    signals.push({ key: w.kind, icon: 'warning', tone: w.tone, text: w.text })
  }
  if (card.nextWindow && card.nextWindow !== card.blockedToday?.record) {
    signals.push({ key: 'window', icon: 'wrench', tone: 'neutral', text: `${MAINTENANCE_KINDS[card.nextWindow.kind]} ${windowLabel(card.nextWindow)}` })
  }
  if (card.nextDeparture && yacht.status === 'active') {
    const d = card.nextDeparture
    signals.push({ key: 'next', icon: 'calendar', tone: 'neutral', text: `Next trip ${daysBetween(today, d.date) <= 1 ? relativeDay(d.date, today) : d.dateLabel} · ${d.timeLabel}` })
  }

  const readiness = card.readiness
  const passed = readiness ? readiness.checks.length - readiness.missing : 0

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-card bg-white/81 transition-shadow focus-within:ring-3 focus-within:ring-accent/25 hover:shadow-[0_18px_40px_#28446b17]">
      <div className="relative m-3 mb-0 aspect-[2/1] overflow-hidden rounded-[18px] bg-[#dfe8f4]">
        <YachtPhoto
          photo={yacht.hero}
          sizes="(max-width: 700px) calc(100vw - 56px), (max-width: 1250px) 46vw, 440px"
          alt=""
          className={cx('transition-transform duration-500 group-hover:scale-[1.03]', yacht.status !== 'active' && 'saturate-50')}
        />
        <StatusBadge status={YACHT_STATUS[yacht.status]} className="absolute top-3 left-3 shadow-[0_2px_8px_#0f203514]" />
      </div>

      <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
        <h3 className="font-display text-[20px] font-[550] tracking-[-0.45px]">
          <Link to={`/fleet/${yacht.id}`} className="outline-none after:absolute after:inset-0 after:content-['']">
            {yacht.name}
          </Link>
        </h3>
        <p className="mt-1 text-[13px] text-muted">{yacht.subtitle}</p>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
          <Fact label="Guest limit" value={yacht.capacity ? `${yacht.capacity} guests` : 'Not set'} />
          <Fact label="Home marina" value={`${yacht.marina.split(',')[0]}${yacht.otherMarinaNames.length ? ` +${yacht.otherMarinaNames.length} more` : ''}`} />
          <Fact label="Offerings" value={card.offerings ? `${card.offerings} active` : 'None yet'} />
          <Fact label="Crew" value={card.crew} />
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

        {signals.length > 0 && (
          <ul className="mt-4 grid gap-1.5 border-t border-line-soft/70 pt-3.5 text-xs">
            {signals.slice(0, 4).map((s) => (
              <li key={s.key} className={cx('flex items-center gap-2', SIGNAL_TONE[s.tone], s.tone !== 'neutral' && 'font-medium')}>
                <Icon name={s.icon} size={14} className="shrink-0" />
                <span className="min-w-0 truncate">{s.text}</span>
              </li>
            ))}
          </ul>
        )}

        {/* The whole card is the link (the name's overlay); this is its big, plain target. */}
        <span className="mt-auto pt-5" aria-hidden="true">
          <span className="flex w-full items-center justify-center rounded-btn bg-accent-strong px-5 py-3.5 text-sm font-semibold text-white transition-colors group-hover:bg-accent">
            View / edit yacht
          </span>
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
