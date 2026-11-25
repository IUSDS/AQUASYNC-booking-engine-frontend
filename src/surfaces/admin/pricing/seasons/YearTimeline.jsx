import { SEASON_TONES, rangeLabel } from '../../../../domain/rates'
import { daysBetween } from '../../../../domain/time'
import { cx } from '../../../../lib/cx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Seasons on a year (PRD Screen 14 "on a year timeline"). Base seasons share
 * one track — they never overlap, so it reads as the year's shape; each
 * special period gets a track of its own above it. Gaps show as gaps: a date
 * in no season sells at the rules that don't name one. Archived seasons
 * price nothing, so they aren't drawn.
 *
 * @param {{
 *   seasons: import('../../../../domain/rates').Season[],
 *   year: number,
 *   today: string,
 *   onOpen?: (id: string) => void,
 *   baseLabel?: string,
 * }} props `baseLabel` names the shared bottom track.
 */
export function YearTimeline({ seasons, year, today, onOpen, baseLabel = 'Base seasons' }) {
  const start = `${year}-01-01`
  const end = `${year}-12-31`
  const total = daysBetween(start, end) + 1
  const at = (/** @type {string} */ date) => (daysBetween(start, date) / total) * 100
  const clip = (/** @type {import('../../../../domain/rates').DateRange} */ r) =>
    r.to < start || r.from > end ? null : { from: r.from < start ? start : r.from, to: r.to > end ? end : r.to, whole: r }
  const live = seasons.filter((x) => x.status !== 'archived')
  const tracks = [
    { key: 'base', label: baseLabel, seasons: live.filter((x) => x.layer === 'base') },
    ...live.filter((x) => x.layer === 'overlay').map((x) => ({ key: x.id, label: x.name, seasons: [x] })),
  ]
  const inYear = today.startsWith(String(year))

  return (
    <div className="overflow-x-auto [scrollbar-width:thin]">
      <div className="relative min-w-[720px] px-[25px] pt-2 pb-5 max-[600px]:px-4">
        <div className="ml-[130px] grid grid-cols-12 text-[11px] font-medium text-muted">
          {MONTHS.map((m) => (
            <span key={m} className="border-l border-line-soft/80 pb-1.5 pl-1.5">
              {m}
            </span>
          ))}
        </div>
        <div className="relative grid gap-2">
          {inYear && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 left-[130px] z-10">
              <div className="absolute -inset-y-1 w-px bg-status-critical-fg/70" style={{ left: `${at(today)}%` }}>
                <span className="absolute -bottom-5 -translate-x-1/2 rounded bg-status-critical-fg px-1 text-[10px] font-semibold text-white">Today</span>
              </div>
            </div>
          )}
          {tracks.map((t) => (
            <div key={t.key} className="flex items-center gap-2.5">
              <span className="w-[120px] shrink-0 truncate text-xs text-ink-soft">{t.label}</span>
              <div className="relative h-9 flex-1 rounded-lg bg-[#eef2f7]">
                {t.seasons.flatMap((x) =>
                  x.ranges
                    .map(clip)
                    .filter((r) => r !== null)
                    .map((r) => {
                      const tone = SEASON_TONES[/** @type {keyof typeof SEASON_TONES} */ (x.tone)] ?? SEASON_TONES.sky
                      const left = at(r.from)
                      const width = Math.max(0.6, ((daysBetween(r.from, r.to) + 1) / total) * 100)
                      return (
                        <button
                          key={`${x.id}-${r.whole.from}`}
                          type="button"
                          onClick={() => onOpen?.(x.id)}
                          title={`${x.name} · ${rangeLabel(r.whole)}`}
                          aria-label={`${x.name}, ${rangeLabel(r.whole)}`}
                          className={cx(
                            'absolute inset-y-1 overflow-hidden rounded-md px-1.5 text-left text-[11px] font-semibold whitespace-nowrap text-[#1d2b3f]/85 transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-accent',
                            tone.bar,
                          )}
                          style={{ left: `${left}%`, width: `${width}%` }}
                        >
                          {width > 7 ? x.name : ''}
                        </button>
                      )
                    }),
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
