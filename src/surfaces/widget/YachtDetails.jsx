import { useState } from 'react'
import { Modal } from '../../ui/Modal'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { YachtPhoto } from '../../components/YachtPhoto'
import { FUEL_POLICIES } from '../../domain/yachts'
import { cx } from '../../lib/cx'

/**
 * Everything a guest might want to know about the boat before booking it —
 * the photos, what it's like aboard, what's on it and the house rules —
 * without leaving checkout. Closing it keeps every choice made so far.
 *
 * Stock photography says so on every photo: it isn't the yacht.
 *
 * @param {{
 *   yacht: ReturnType<typeof import('../../domain/yachts').resolveYacht>,
 *   amenityNames: Map<string, string>,
 *   open: boolean,
 *   onClose: () => void,
 * }} props
 */
export function YachtDetails({ yacht, amenityNames, open, onClose }) {
  const [index, setIndex] = useState(0)
  const photos = [...yacht.media].sort((a, b) => Number(b.hero) - Number(a.hero))
  const photo = photos[Math.min(index, photos.length - 1)] ?? null
  const step = (/** @type {number} */ by) => setIndex((i) => (i + by + photos.length) % photos.length)
  const sp = yacht.specs

  const facts = /** @type {[string, string][]} */ (
    [
      ['Yacht', yacht.category || ''],
      ['Guests', yacht.capacity ? `Up to ${yacht.capacity}` : 'Ask us'],
      ['Home marina', yacht.marina],
      ['Length', sp.lengthFt ? `${sp.lengthFt} ft` : ''],
      ['Cabins', sp.cabins ? String(sp.cabins) : ''],
      ['Bathrooms', sp.heads ? String(sp.heads) : ''],
      ['Builder', yacht.model],
    ].filter(([, v]) => v)
  )
  const rules = /** @type {[string, string][]} */ (
    [
      ['Fuel', sp.fuelPolicy ? FUEL_POLICIES[/** @type {keyof typeof FUEL_POLICIES} */ (sp.fuelPolicy)] ?? '' : ''],
      ['Pets', sp.petsAllowed ? 'Welcome aboard' : 'Not aboard, please'],
      ['Smoking', sp.smokingAllowed ? 'On deck only' : 'Not aboard'],
      ['Shoes', sp.shoesPolicy],
      ['Accessibility', sp.accessibility],
    ].filter(([, v]) => v)
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={yacht.name}
      description={[yacht.subtitle, yacht.marina].filter(Boolean).join(' · ')}
      size="xwide"
      footer={
        <>
          <span className="mr-auto text-[13px] text-muted max-[600px]:hidden">Your choices are kept.</span>
          <Button variant="primary" onClick={onClose}>
            Back to booking
          </Button>
        </>
      }
    >
      <div
        className="grid grid-cols-[1.1fr_1fr] gap-7 max-[760px]:grid-cols-1 max-[760px]:gap-5"
        onKeyDown={(e) => {
          if (photos.length < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
          e.preventDefault()
          step(e.key === 'ArrowLeft' ? -1 : 1)
        }}
      >
        <section aria-label="Photos">
          <div className="relative overflow-hidden rounded-[20px] bg-[#edf3fa]">
            <div className="aspect-[3/2]">
              {photo ? <YachtPhoto photo={photo} sizes="(max-width: 760px) 92vw, 520px" alt={photo.alt || photo.caption || yacht.name} eager /> : <YachtPhoto photo={null} sizes="1px" />}
            </div>
            {photos.length > 1 && (
              <>
                <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className="absolute top-1/2 left-3 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-[#d5e1ef] bg-white text-accent shadow-sm">
                  <Icon name="chevronLeft" size={20} />
                </button>
                <button type="button" onClick={() => step(1)} aria-label="Next photo" className="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-[#d5e1ef] bg-white text-accent shadow-sm">
                  <Icon name="chevronRight" size={20} />
                </button>
              </>
            )}
          </div>
          <p aria-live="polite" className="mt-2 min-h-[38px] text-xs leading-relaxed text-muted">
            {photo
              ? `${index + 1} / ${photos.length} · ${photo.caption || 'Photo'}${photo.file ? ' — representative photography, not this yacht.' : ''}`
              : 'No photos of this yacht yet.'}
          </p>
          {photos.length > 1 && (
            <ul className="flex gap-2 overflow-x-auto p-1">
              {photos.map((p, i) => (
                <li key={p.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Photo ${i + 1}: ${p.caption || yacht.name}`}
                    aria-pressed={i === index}
                    className={cx('block h-[60px] w-[84px] overflow-hidden rounded-xl border-2 p-[3px]', i === index ? 'border-accent' : 'border-transparent bg-[#edf3fa]')}
                  >
                    <span className="block size-full overflow-hidden rounded-lg">
                      <YachtPhoto photo={p} sizes="84px" alt="" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label={`About ${yacht.name}`}>
          <h3 className="font-display text-[21px] font-medium tracking-[-0.4px]">About {yacht.name}</h3>
          <p className="mt-3 text-sm leading-[1.7] whitespace-pre-line text-ink-soft">
            {sp.description || `A ${(yacht.category || 'yacht').toLowerCase()} based at ${yacht.marina || 'our marina'}. Ask us anything you’d like to know before you book.`}
          </p>
          {facts.length > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-4 rounded-[18px] bg-[#f3f7fd] p-[18px] text-sm">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="mt-1 font-semibold [overflow-wrap:anywhere]">{v}</dd>
                </div>
              ))}
            </dl>
          )}

          <details open className="mt-4 border-t border-line py-4">
            <summary className="cursor-pointer text-base font-semibold">Features & amenities</summary>
            {yacht.amenities.length ? (
              <ul className="mt-3 grid gap-2 pl-5 text-sm leading-relaxed text-ink-soft [list-style:disc]">
                {yacht.amenities.map((a) => (
                  <li key={a.amenityId}>
                    <strong className="font-medium text-ink">{amenityNames.get(a.amenityId) ?? a.amenityId}</strong>
                    {a.quantity ? ` · ${a.quantity}` : ''}
                    {a.note && <span className="block text-xs text-muted">{a.note}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">We haven’t listed what’s aboard yet — ask us about anything you can’t do without.</p>
            )}
          </details>

          <details open className="border-t border-line py-4">
            <summary className="cursor-pointer text-base font-semibold">Guest guidelines</summary>
            {sp.guidelines && <p className="mt-3 text-sm leading-[1.7] whitespace-pre-line text-ink-soft">{sp.guidelines}</p>}
            <dl className="mt-3 grid gap-3 text-sm">
              {rules.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="mt-0.5 leading-relaxed">{v}</dd>
                </div>
              ))}
            </dl>
          </details>
        </section>
      </div>
    </Modal>
  )
}
