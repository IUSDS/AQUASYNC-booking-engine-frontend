import { useState } from 'react'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Modal } from '../ui/Modal'
import { YachtPhoto } from './YachtPhoto'
import { photoProvenance } from '../domain/yachts'
import { canStore } from '../api/source'

/**
 * The yacht a page is about, at a glance: its hero photo, name, build and
 * home marina, and the way into its whole gallery. Shown on the yacht's
 * profile and on each booking, so staff see the boat, not just its name.
 *
 * @param {{ yacht: ReturnType<typeof import('../domain/yachts').resolveYacht>, className?: string }} props
 */
export function YachtPreview({ yacht, className }) {
  const [open, setOpen] = useState(false)
  const count = yacht.media.length

  return (
    <section aria-label={`${yacht.name} at a glance`} className={className}>
      <div className="flex items-center gap-5 overflow-hidden rounded-[24px] border border-white/60 bg-white/78 pr-5 max-[700px]:flex-wrap max-[700px]:gap-3 max-[700px]:p-0 max-[700px]:pb-4">
        <div className="h-[112px] w-[176px] shrink-0 max-[700px]:h-[168px] max-[700px]:w-full">
          <YachtPhoto photo={yacht.hero} sizes="(max-width: 700px) 100vw, 176px" alt={yacht.hero?.alt || ''} />
        </div>
        <div className="min-w-0 flex-1 max-[700px]:basis-full max-[700px]:px-4">
          <p className="font-display text-xl font-medium tracking-[-0.4px] [overflow-wrap:anywhere]">{yacht.name}</p>
          <p className="mt-1.5 text-[13px] text-muted">{[yacht.subtitle, yacht.marina].filter(Boolean).join(' · ') || 'Specification not stated yet'}</p>
          <p className="mt-1.5 text-[11px] text-muted-soft">{photoProvenance(yacht.hero)}</p>
        </div>
        <Button onClick={() => setOpen(true)} disabled={!count} className="max-[700px]:mx-4">
          <Icon name="image" size={16} />
          {count ? `View photos · ${count}` : 'No photos yet'}
        </Button>
      </div>
      <YachtGallery yacht={yacht} open={open} onClose={() => setOpen(false)} />
    </section>
  )
}

/**
 * Every photo of a yacht, in its display order, with captions. Stock
 * photography says so, so nobody mistakes it for the boat.
 *
 * @param {{ yacht: { name: string, media: import('./MediaEditor').Photo[] }, open: boolean, onClose: () => void }} props
 */
export function YachtGallery({ yacht, open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={`${yacht.name} · photos`} size="wide">
      <ul className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
        {yacht.media.map((m) => (
          <li key={m.id}>
            <figure>
              <div className="aspect-[3/2] overflow-hidden rounded-[14px]">
                <YachtPhoto photo={m} sizes="(max-width: 700px) 90vw, 330px" alt={m.alt || m.caption || yacht.name} />
              </div>
              {(m.caption || m.file || canStore('photoDetails')) && (
                <figcaption className="mt-2 text-xs leading-relaxed text-muted">
                  {m.caption || 'Untitled photo'}
                  {m.file && ' · Representative photography'}
                </figcaption>
              )}
            </figure>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
