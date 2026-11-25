import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../../components/StatusBadge'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { TextLink } from '../../../../ui/TextLink'
import { Icon } from '../../../../ui/Icon'
import { YACHT_STATUS } from '../../../../domain/status'

/**
 * The fleet as photographs — each yacht with its status and home marina, a
 * click from its profile. It sits above the card grid, in the first screen,
 * so its photos load at once rather than lazily.
 *
 * @param {{ yachts: ReturnType<typeof import('../../../../domain/bookings').allYachts> }} props
 */
export function FleetInView({ yachts }) {
  if (!yachts.length) return null
  const stock = yachts.some((y) => !y.hero || y.hero.file)

  return (
    <section aria-labelledby="fleet-in-view" className="mb-[26px]">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="fleet-in-view" className="font-display text-[21px] font-[550] tracking-[-0.5px] max-[600px]:text-lg">
          Your fleet, in view
        </h2>
        <TextLink to="/fleet">Manage fleet</TextLink>
      </div>

      <ul className="grid grid-cols-4 gap-3.5 max-[1100px]:grid-cols-2 max-[600px]:gap-2.5 max-[359px]:grid-cols-1">
        {yachts.map((y) => (
          <li key={y.id} className="min-w-0">
            <Link
              to={`/fleet/${y.id}`}
              className="group block overflow-hidden rounded-[24px] border border-white/50 bg-white/78 transition-shadow hover:shadow-[0_8px_24px_#25467519]"
            >
              <div className="relative aspect-[1.9] overflow-hidden bg-[#d9e4f3] max-[1100px]:aspect-[2.2] max-[600px]:aspect-[1.45]">
                <YachtPhoto
                  photo={y.hero}
                  sizes="(max-width: 359px) 100vw, (max-width: 1100px) 50vw, 25vw"
                  alt=""
                  eager
                  className="transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <StatusBadge status={YACHT_STATUS[y.status]} className="absolute top-3 left-3 shadow-[0_2px_8px_#0f203514] max-[600px]:top-2 max-[600px]:left-2" />
              </div>
              <div className="flex items-center justify-between gap-2.5 px-[17px] py-[15px] max-[600px]:p-3">
                <span className="min-w-0">
                  <strong className="block text-base font-medium [overflow-wrap:anywhere] max-[600px]:text-[15px]">{y.name}</strong>
                  <small className="mt-1 block text-xs text-muted [overflow-wrap:anywhere]">{y.marina.split(',')[0] || 'No home marina set'}</small>
                </span>
                <span aria-hidden="true" className="grid size-[30px] shrink-0 place-items-center rounded-full bg-[#edf3ff] text-accent max-[600px]:hidden">
                  <Icon name="arrow" size={16} />
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {stock && <p className="mt-2.5 text-[11px] leading-normal text-muted">Representative photography stands in where a yacht’s own photos haven’t been added.</p>}
    </section>
  )
}
