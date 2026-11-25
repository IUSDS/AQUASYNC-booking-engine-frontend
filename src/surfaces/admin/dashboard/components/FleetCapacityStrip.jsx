/**
 * How today's departures are covered: staffed, awaiting a captain, and the
 * fleet capacity still free. The segments are proportional, so an operator
 * reads the shape before the numbers.
 *
 * The hatched third segment is deliberately not a solid fill — it is capacity
 * that exists, not work that is booked.
 *
 * @param {{
 *   staffed: number,
 *   unstaffed: number,
 *   yachtsInService: number,
 *   yachtsTotal: number,
 * }} props
 */
export function FleetCapacityStrip({ staffed, unstaffed, yachtsInService, yachtsTotal }) {
  return (
    <div>
      <div className="mb-[11px] grid grid-cols-3 gap-2 text-[13px] text-[#596779] max-[600px]:text-[11px]">
        <span>Crew assigned</span>
        <span>Assignment pending</span>
        <span>Yachts in service</span>
      </div>

      <div className="flex h-[43px] gap-[5px] max-[600px]:h-[34px]">
        <div
          className="flex min-w-[60px] items-center justify-center rounded-[30px] bg-deep-strip text-xs text-white"
          style={{ flex: Math.max(1, staffed) }}
        >
          {staffed} trips
        </div>
        <div
          className="flex min-w-[60px] items-center justify-center rounded-[30px] bg-data-blue text-xs text-[#102c59]"
          style={{ flex: Math.max(1, unstaffed) }}
        >
          {unstaffed} trip{unstaffed === 1 ? '' : 's'}
        </div>
        <div
          className="capacity-hatch flex min-w-[60px] flex-[3] items-center justify-center rounded-[30px] border border-[#ccd7e7] text-xs text-[#64758e]"
          aria-label={`${yachtsInService} of ${yachtsTotal} yachts in service`}
        >
          {yachtsInService} of {yachtsTotal}
        </div>
      </div>
    </div>
  )
}
