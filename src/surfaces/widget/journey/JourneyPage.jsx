import { useEffect, useMemo, useRef } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { brandVars, originAllowed } from '../../../domain/widgets'
import { useRemote, widgetApi } from './widgetApi'
import { Journey } from './Journey'
import { Loading } from './ui'

/**
 * A booking widget's page, `/book/{public key}` — what `embed.js` frames on
 * the operator's website, and a page of its own from a link or a QR code.
 *
 * It reads the widget (`GET /v2/public/widgets/{key}`), wears the operator's
 * branding, and — framed (`?embed=1`) — drops its own header and tells the
 * host page how tall it is, so the frame never scrolls inside their site.
 *
 * The widget's allowed websites are honoured here too: framed by a site
 * that isn't on the list, it says so instead of showing. The API serves the
 * list as `frame_ancestors` for the hosting to send as a header, which is
 * what really stops it; this check is for the browsers that don't.
 */
export function JourneyPage() {
  const { publicKey = '' } = useParams()
  const [params] = useSearchParams()
  const embed = params.get('embed') === '1'
  // The console previewing a widget not yet live — the sample workspace only.
  const preview = params.get('preview') === '1'
  const api = useMemo(() => widgetApi(publicKey, { drafts: preview }), [publicKey, preview])
  const config = useRemote(`config:${publicKey}`, () => api.config())
  const c = config.data

  const parent = framedBy()
  const blocked = Boolean(c && parent && parent !== window.location.origin && !originAllowed(parent, c.embedding?.allowed_origins ?? []))

  // One view for the widget's statistics, each time a guest opens it — not the console's preview.
  useEffect(() => {
    if (!c || blocked || preview || counted.has(publicKey)) return
    counted.add(publicKey)
    void api.event('view')
  }, [c, blocked, preview, publicKey, api])

  // And one journey, the first time they pick something.
  const start = () => {
    if (preview || started.has(publicKey)) return
    started.add(publicKey)
    void api.event('journey_started')
  }

  return (
    <JourneyFrame embed={embed} config={c}>
      {config.loading ? (
        <Loading label="Opening the booking widget…" />
      ) : !c ? (
        <Unavailable>This booking widget isn’t available right now.{config.error?.code === 'NOT_FOUND' ? '' : ` ${config.error?.error ?? ''}`}</Unavailable>
      ) : blocked ? (
        <Unavailable>This booking widget can’t be shown on this website.</Unavailable>
      ) : (
        <Journey api={api} config={c} embedded={embed} onStart={start} />
      )}
    </JourneyFrame>
  )
}

/** Widgets already counted as viewed in this page load: a re-render, or development's second effect, isn't another guest. */
const counted = new Set()
/** Widgets a guest has started booking through in this page load. */
const started = new Set()

/** The origin of the page framing this one, if it is framed. */
function framedBy() {
  if (window.parent === window) return null
  const list = window.location.ancestorOrigins
  if (list && list.length) return list[0]
  try {
    return document.referrer ? new URL(document.referrer).origin : null
  } catch {
    return null
  }
}

/** @param {{ children: import('react').ReactNode }} props */
function Unavailable({ children }) {
  return <p className="mx-auto mt-10 max-w-md rounded-card bg-white/90 px-6 py-12 text-center text-sm text-muted">{children}</p>
}

/**
 * The widget's frame: the operator's colours, font and corners on everything
 * inside; their name or logo above it when it's a page of its own.
 *
 * @param {{ embed: boolean, config: any, children: import('react').ReactNode }} props
 */
export function JourneyFrame({ embed, config, children }) {
  const root = useRef(/** @type {HTMLDivElement | null} */ (null))
  const b = config?.branding ?? {}
  const name = b.brand_name || config?.name || ''

  useEffect(() => {
    if (!embed || window.parent === window || !root.current) return
    const post = () => window.parent.postMessage({ type: 'aquasync:widget-height', height: Math.ceil(root.current?.getBoundingClientRect().height ?? 0) }, '*')
    const observer = new ResizeObserver(post)
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [embed])

  // Framed on the operator's page, the widget sits on their page — or on the background its branding sets — not on the console's.
  const backdrop = embed ? b.background_color || 'transparent' : null
  useEffect(() => {
    if (!backdrop) return
    // index.html paints <html> before the stylesheet arrives, and the stylesheet paints <body>: both give way.
    const els = [document.documentElement, document.body]
    const before = els.map((el) => el.style.background)
    for (const el of els) el.style.background = backdrop
    return () => els.forEach((el, i) => (el.style.background = before[i]))
  }, [backdrop])

  if (embed) {
    return (
      <div ref={root} className="px-3 py-4 text-ink" style={brandVars(b)}>
        <main>{children}</main>
        <p className="mt-6 text-center text-[11px] text-muted">{name ? `${name} · ` : ''}Powered by AquaSync</p>
      </div>
    )
  }
  return (
    <div ref={root} className="min-h-svh text-ink" style={{ background: b.background_color || '#eef2f7', ...brandVars(b) }}>
      <header className="mx-auto flex max-w-[1180px] items-center gap-3 px-6 pt-6 pb-2 max-[600px]:px-4">
        {b.logo_url ? <img src={b.logo_url} alt={name} className="h-10 w-auto max-w-[200px] object-contain" /> : <span className="font-display text-[22px] font-[600] tracking-[-0.6px]">{name}</span>}
      </header>
      <main className="mx-auto max-w-[1180px] px-6 pt-4 pb-12 max-[600px]:px-4">{children}</main>
      <footer className="mx-auto max-w-[1180px] px-6 pb-8 text-[11px] text-muted max-[600px]:px-4">{name ? `${name} · ` : ''}Powered by AquaSync</footer>
    </div>
  )
}
