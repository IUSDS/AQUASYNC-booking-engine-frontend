import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../../ui/Modal'
import { Icon } from '../../../../ui/Icon'
import { StatusBadge } from '../../../../components/StatusBadge'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { YACHT_STATUS } from '../../../../domain/status'
import { COASTAL_PHOTO, LOCATION_PHOTOS } from '../../../../mocks/media'

/**
 * The home marinas, as places: a photograph of each with how many yachts are
 * kept there and how many are in service. Opening one lists its yachts.
 *
 * A marina's photo shows its city, not the operator's berth, and the credit
 * says whose it is. One with no photo shows open water, labelled as such.
 *
 * @param {{ locations: ReturnType<typeof import('../../../../domain/dashboard').fleetLocations> }} props
 */
export function LocationsBand({ locations }) {
  const [openId, setOpenId] = useState(/** @type {string | null} */ (null))
  if (!locations.length) return null
  const open = locations.find((l) => l.id === openId) ?? null

  return (
    <section aria-labelledby="fleet-locations" className="mt-6">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="fleet-locations" className="font-display text-[21px] font-[550] tracking-[-0.5px] max-[600px]:text-lg">
          Across your locations
        </h2>
        <span className="text-[13px] text-muted">
          {locations.length} home {locations.length === 1 ? 'marina' : 'marinas'}
        </span>
      </div>

      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-3.5">
        {locations.map((l) => {
          const photo = LOCATION_PHOTOS.find((p) => p.file === l.photo) ?? COASTAL_PHOTO
          return (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => setOpenId(l.id)}
                className="group relative isolate block min-h-[190px] w-full overflow-hidden rounded-[24px] bg-[#203d5e] p-6 text-left text-white max-[600px]:min-h-[170px] max-[600px]:p-5"
              >
                <span className="absolute inset-0 -z-20">
                  <YachtPhoto photo={{ file: photo.file, url: null, alt: '' }} sizes="(max-width: 600px) 100vw, 50vw" alt="" />
                </span>
                <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-[#102a48dd] to-[#102a4850] transition-colors group-hover:from-[#102a48e8] group-hover:to-[#102a4866]" />
                <span className="flex flex-col items-start gap-2 pr-11 [overflow-wrap:anywhere]">
                  <strong className="font-display text-2xl font-medium tracking-[-0.5px] max-[600px]:text-[22px]">{l.name}</strong>
                  <span className="text-[13px]">
                    {l.yachts.length} {l.yachts.length === 1 ? 'yacht' : 'yachts'} · {l.active} in service
                  </span>
                  <small className="mt-3 text-[10px] text-[#e1eafa]">
                    {photo === COASTAL_PHOTO ? photo.label : 'Photo'} · {photo.credit}
                  </small>
                </span>
                <span aria-hidden="true" className="absolute top-6 right-[22px] grid size-9 place-items-center rounded-full border border-white/40 bg-white/14">
                  <Icon name="arrow" size={18} />
                </span>
                <span className="sr-only">, show its yachts</span>
              </button>
            </li>
          )
        })}
      </ul>

      <Modal open={Boolean(open)} onClose={() => setOpenId(null)} title={open ? `${open.name} · yachts` : ''}>
        {open && (
          <ul className="grid gap-3">
            {open.yachts.map((y) => (
              <li key={y.id}>
                <Link to={`/fleet/${y.id}`} className="flex items-center gap-4 rounded-[18px] border border-[#dce6f4] p-3 transition-colors hover:bg-row-hover">
                  <span className="h-[76px] w-[100px] shrink-0 overflow-hidden rounded-xl max-[600px]:h-[68px] max-[600px]:w-[76px]">
                    <YachtPhoto photo={y.hero} sizes="100px" alt="" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block font-medium [overflow-wrap:anywhere]">{y.name}</strong>
                    <small className="mt-1 mb-2 block text-xs text-muted">{y.subtitle || 'Specification not stated yet'}</small>
                    <StatusBadge status={YACHT_STATUS[y.status]} />
                  </span>
                  <Icon name="arrow" size={20} className="shrink-0 text-accent" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </section>
  )
}
