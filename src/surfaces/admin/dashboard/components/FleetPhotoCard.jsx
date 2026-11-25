import { Card } from '../../../../ui/Card'
import { RoundLink } from '../../../../ui/RoundLink'

/**
 * The fleet photo tile.
 *
 * This is the page's LCP candidate, so it gets the performance budget:
 * AVIF first with a WebP fallback, two densities rather than three, an explicit
 * intrinsic size so nothing shifts, `fetchPriority="high"`, and no entrance
 * animation — fading it in from zero opacity would push LCP out by the length
 * of the animation for no design benefit.
 *
 * @param {{ yachtsReady: number }} props
 */
export function FleetPhotoCard({ yachtsReady }) {
  return (
    <Card className="min-h-[315px] bg-[#264560] p-0 min-[1500px]:min-h-[345px]">
      <picture>
        <source
          type="image/avif"
          srcSet="/media/fleet-hero-420.avif 420w, /media/fleet-hero-840.avif 840w"
          sizes={SIZES}
        />
        <img
          src="/media/fleet-hero-840.webp"
          srcSet="/media/fleet-hero-420.webp 420w, /media/fleet-hero-840.webp 840w"
          sizes={SIZES}
          width={840}
          height={730}
          alt="A sailing yacht under way on open blue water, seen from above"
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 size-full object-cover object-[50%_66%] saturate-65"
        />
      </picture>

      {/* Scrim: the caption sits on photography we do not control, so the
          gradient guarantees contrast rather than hoping for it. */}
      <div className="absolute inset-x-0 top-[35%] bottom-0 bg-linear-to-b from-transparent to-[#0c2035]/86" />

      <span className="absolute top-[22px] left-[23px] z-10 rounded-[20px] border border-white/30 bg-white/15 px-3 py-[7px] text-[11px] text-white backdrop-blur-md">
        Your fleet, at a glance
      </span>

      <RoundLink
        to="/fleet"
        label="Explore fleet"
        className="absolute top-5 right-5 z-20 bg-white/93"
      />

      <div className="absolute right-[22px] bottom-[23px] left-6 z-10 text-white">
        <h2 className="mb-[7px] font-display text-[26px] font-[550] tracking-[-0.45px] max-[600px]:text-[20px]">
          Made for the water.
        </h2>
        <p className="m-0 text-[13px] text-[#e3eaf3]">
          {yachtsReady} yachts ready for the next chapter.
        </p>
        <small className="mt-[13px] block text-[10px] text-[#c5d4e4]">
          Representative fleet imagery
        </small>
      </div>
    </Card>
  )
}

/** Card width across the grid's four breakpoints. */
const SIZES =
  '(max-width: 600px) calc(100vw - 32px), (max-width: 920px) calc((100vw - 84px) / 2), (max-width: 1250px) calc((100vw - 96px) / 3), 400px'
