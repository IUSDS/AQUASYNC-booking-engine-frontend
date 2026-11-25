import { Card, CardHeader } from '../../../../ui/Card'
import { RoundLink } from '../../../../ui/RoundLink'
import { Icon } from '../../../../ui/Icon'

const RADIUS = 76
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * How many of today's trips are cleared for check-in — crew assigned, documents
 * signed, balance settled (PRD §11.3 Screen 28).
 *
 * The ring is `role="img"` with the figure in its label: a screen reader gets
 * the percentage without having to interpret two overlapping circles, and the
 * caption underneath states it in counts as well, so the value never depends on
 * reading the arc.
 *
 * @param {{ percent: number, ready: number, total: number }} props
 */
export function DepartureReadinessCard({ percent, ready, total }) {
  return (
    <Card enter={2}>
      <CardHeader
        title="Departure readiness"
        action={<RoundLink to="/day-sheet" label="Open departure readiness" />}
      />

      <div
        role="img"
        aria-label={`${percent}% of today’s departures are ready for check-in`}
        className="relative mx-auto mt-[3px] mb-2 grid h-[183px] max-w-[183px] place-items-center min-[1500px]:h-[204px] min-[1500px]:max-w-[204px]"
      >
        <svg viewBox="0 0 180 180" className="absolute size-full -rotate-90 stroke-none">
          <circle cx="90" cy="90" r={RADIUS} fill="none" stroke="#e5ebf4" strokeWidth="9" />
          <circle
            cx="90"
            cy="90"
            r={RADIUS}
            fill="none"
            stroke="#6595ef"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${(CIRCUMFERENCE * percent) / 100} ${CIRCUMFERENCE}`}
          />
        </svg>

        <div className="text-center">
          <strong className="font-display text-[39px] font-normal tracking-[-1px]">
            {percent}%
          </strong>
          <small className="mt-1 block text-xs text-[#748198]">Ready for check-in</small>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-[#728096]">
        <span>
          {ready} of {total} trips ready
        </span>
        <Icon name="check" size={16} />
      </div>
    </Card>
  )
}
