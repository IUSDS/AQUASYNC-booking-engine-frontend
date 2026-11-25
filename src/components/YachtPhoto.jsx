import { cx } from '../lib/cx'
import { useApiFile } from '../hooks/useApiFile'

/**
 * A yacht photo.
 *
 * Library photos ship as AVIF with a WebP fallback at 400 and 800 px, so the
 * browser picks the smallest file that is sharp at the box's real width —
 * pass `sizes` that matches the CSS. A photo previewed from disk has only its
 * local URL and renders as a plain image. One the booking service holds
 * (`src`) is fetched with the company's header, which a bare `<img src>` can't
 * send, and holds its box while it loads.
 *
 * With no photo at all it draws a quiet placeholder with the yacht icon, so a
 * draft without media still holds its layout.
 *
 * `large` adds a 1600 px file, for the few places a photo fills a panel much
 * taller than a 3:2 frame (the booking widget's scene) — there `object-cover`
 * would otherwise stretch the 800. Everywhere else the two sizes are enough,
 * and a retina card shouldn't fetch a hero-sized file.
 *
 * @param {{
 *   photo: { file: string | null, url: string | null, src?: string | null, alt: string } | null,
 *   sizes: string,
 *   alt?: string,
 *   eager?: boolean,
 *   large?: boolean,
 *   className?: string,
 * }} props
 */
export function YachtPhoto({ photo, sizes, alt, eager = false, large = false, className }) {
  const base = cx('block size-full object-cover', className)
  if (!photo) {
    return (
      <div className={cx('grid size-full place-items-center bg-linear-to-br from-[#e3ecf8] to-[#cfdcee] text-[#8aa0bd]', className)}>
        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M3 14l9-4 9 4-3 5H6z M7 12V6h10v6 M10 6V3h4v3 M3 21q3-3 6 0q3-3 6 0q3-3 6 0" />
        </svg>
        <span className="sr-only">{alt ?? 'No photo yet'}</span>
      </div>
    )
  }
  const loading = eager ? 'eager' : 'lazy'
  if (photo.src && !photo.url) return <ApiPhoto src={photo.src} alt={alt ?? photo.alt} className={base} />
  if (!photo.file) {
    return <img src={photo.url ?? ''} alt={alt ?? photo.alt} loading={loading} decoding="async" className={base} />
  }
  const widths = large ? [400, 800, 1600] : [400, 800]
  const set = (/** @type {string} */ ext) => widths.map((w) => `/media/${photo.file}-${w}.${ext} ${w}w`).join(', ')
  return (
    <picture>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      <img
        src={`/media/${photo.file}-800.webp`}
        srcSet={set('webp')}
        sizes={sizes}
        width={800}
        height={533}
        alt={alt ?? photo.alt}
        loading={loading}
        decoding="async"
        className={base}
      />
    </picture>
  )
}

/** A photo the booking service holds, loaded with the tenant header. @param {{ src: string, alt: string, className: string }} props */
function ApiPhoto({ src, alt, className }) {
  const url = useApiFile(src)
  if (!url) {
    return (
      <span aria-busy="true" className={cx(className, 'animate-pulse bg-[#dfe8f4]')}>
        <span className="sr-only">{alt}</span>
      </span>
    )
  }
  return <img src={url} alt={alt} decoding="async" className={className} />
}
