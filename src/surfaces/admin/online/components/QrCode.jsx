import { useMemo } from 'react'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { qrCode, qrPath } from '../../../../lib/qr'
import { slug } from '../../../../lib/ids'
import { useCopy } from './useCopy'

const QUIET = 4

/**
 * A scannable QR code for a booking link — for brochures, marina signage and
 * the dock — with the link to copy and the code to download as an SVG,
 * which prints sharp at any size.
 *
 * @param {{ url: string, name: string, note?: string, compact?: boolean }} props
 */
export function QrCode({ url, name, note, compact = false }) {
  const copy = useCopy()
  const qr = useMemo(() => qrCode(url), [url])
  if (!qr) return <p className="text-[13px] text-status-critical-fg">This link is too long for a QR code. Point it at a flow instead.</p>
  const box = qr.size + QUIET * 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}" shape-rendering="crispEdges"><rect width="${box}" height="${box}" fill="#fff"/><path d="${qrPath(qr.modules, QUIET)}" fill="#14243a"/></svg>`

  const download = () => {
    const href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const a = document.createElement('a')
    a.href = href
    a.download = `booking-qr-${slug(name)}.svg`
    a.click()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  }

  return (
    <div className="flex flex-col items-center gap-3.5 rounded-[18px] border border-line bg-white px-5 py-5">
      <svg
        role="img"
        aria-label={`QR code for ${url}`}
        viewBox={`0 0 ${box} ${box}`}
        shapeRendering="crispEdges"
        // The icon set strokes every svg (styles/index.css); a stroke here would fill the gaps between modules.
        style={{ stroke: 'none' }}
        className={compact ? 'size-[150px]' : 'size-[184px]'}
      >
        <rect width={box} height={box} fill="#fff" />
        <path d={qrPath(qr.modules, QUIET)} fill="#14243a" />
      </svg>
      <p className="max-w-full font-mono text-[11px] break-all text-muted">{url}</p>
      {note && <p className="max-w-sm text-center text-xs leading-relaxed text-muted">{note}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="primary" size="small" onClick={() => copy(url, 'Link copied')}>
          <Icon name="copy" size={14} />
          Copy link
        </Button>
        <Button size="small" onClick={download}>
          <Icon name="download" size={14} />
          Download SVG
        </Button>
      </div>
    </div>
  )
}
