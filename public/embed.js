/*
 * AquaSync booking widget — the drop-in for an operator's own website.
 *
 *   A widget:  <script src="https://YOUR-HOST/embed.js" data-widget="wgt_…" async></script>
 *
 * The script reads the published widget from the Booking Engine
 * (GET /v2/public/widgets/{key}, open to any website) and draws what it is:
 * a Book Button opens the booking popup; an Item Grid or a Calendar sits on
 * the page. Its label, colours and height are the widget's, so a change made
 * in the console shows on every site without new code.
 *
 * The older code still works:
 *   Inline:  <script src="https://YOUR-HOST/embed.js" async></script>
 *   Button:  <script src="https://YOUR-HOST/embed.js" data-mode="button" data-label="Book a trip" async></script>
 * with data-experience="half-day" and data-yacht="serenity" opening on one trip, and data-color
 * setting the launch button's colour.
 *
 * The launcher lives in a shadow root, so the host page's CSS can't reach it (safe on WordPress);
 * the booking runs in a frame from this origin, which grows to fit what it shows.
 */
(() => {
  const script = document.currentScript
  if (!script) return
  const origin = new URL(script.src).origin
  const d = script.dataset
  const hex = (/** @type {unknown} */ v) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null)

  const host = document.createElement('div')
  script.after(host)
  const root = host.attachShadow({ mode: 'open' })

  /** @type {HTMLIFrameElement | null} */
  let frame = null

  // Only the frame this script made, from its own origin, may resize it or move the page.
  window.addEventListener('message', (e) => {
    if (!frame || e.origin !== origin || e.source !== frame.contentWindow) return
    if (e.data?.type === 'aquasync:widget-height' && e.data.height > 0) frame.style.height = `${e.data.height}px`
    if (e.data?.type === 'aquasync:widget-step') {
      const box = frame.closest('dialog')
      if (box) box.scrollTop = 0
      else if (frame.getBoundingClientRect().top < 0) frame.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }
  })

  /**
   * Draw the widget: a launch button that opens the booking in a popup, or
   * the booking itself on the page.
   *
   * @param {{ src: string, title: string, button: null | { label: string, color: string, radius: string, outline: boolean }, height: number }} o
   */
  const draw = ({ src, title, button, height }) => {
    const style = document.createElement('style')
    const color = button?.color ?? '#1f4fbf'
    style.textContent = `:host{display:block}
.launch{background:${button?.outline ? 'transparent' : color};color:${button?.outline ? color : '#fff'};border:${button?.outline ? `2px solid ${color}` : '0'};border-radius:${button?.radius ?? '999px'};padding:15px 26px;font:600 16px/1 system-ui,sans-serif;cursor:pointer}
.launch:focus-visible,.close:focus-visible{outline:3px solid #4b85ed;outline-offset:3px}
iframe{display:block;width:100%;height:${height}px;border:0;background:transparent}
dialog{width:min(1180px,96vw);max-height:94vh;border:0;border-radius:24px;padding:0;background:#edf0f3}
dialog::backdrop{background:rgba(7,37,59,.6)}
.bar{position:sticky;top:0;z-index:1;display:flex;justify-content:flex-end;padding:10px}
.close{background:#fff;border:1px solid #d8e1ee;border-radius:999px;padding:9px 16px;font:500 14px system-ui,sans-serif;cursor:pointer}`
    root.append(style)

    const makeFrame = () => {
      const f = document.createElement('iframe')
      f.src = src
      f.title = title
      f.allow = 'payment'
      return f
    }

    if (!button) {
      frame = makeFrame()
      frame.loading = 'lazy'
      root.append(frame)
      return
    }
    const launch = document.createElement('button')
    launch.className = 'launch'
    launch.type = 'button'
    launch.textContent = button.label
    const dialog = document.createElement('dialog')
    dialog.setAttribute('aria-label', title)
    const bar = document.createElement('div')
    bar.className = 'bar'
    const close = document.createElement('button')
    close.className = 'close'
    close.type = 'button'
    close.textContent = 'Close'
    close.onclick = () => dialog.close()
    bar.append(close)
    dialog.append(bar)
    launch.onclick = () => {
      if (!frame) {
        frame = makeFrame()
        dialog.append(frame)
      }
      dialog.showModal()
    }
    root.append(launch, dialog)
  }

  if (d.widget) {
    const key = d.widget
    if (!/^wgt_[A-Za-z0-9_-]{16,44}$/.test(key)) return console.warn('AquaSync: data-widget is not a widget key.')
    const src = `${origin}/book/${key}?embed=1`
    fetch(`${origin}/v2/public/widgets/${key}`, { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((w) => {
        const s = w.settings || {}
        const b = w.branding || {}
        const title = d.title || `Book with ${b.brand_name || w.name || 'us'}`
        const radius = b.button_style === 'pill' ? '999px' : typeof b.corner_radius === 'number' ? `${b.corner_radius}px` : '999px'
        draw({
          src,
          title,
          button: w.widget_type === 'book_button' ? { label: s.button_label || 'Book now', color: hex(b.primary_color) ?? '#1f4fbf', radius, outline: b.button_style === 'outline' } : null,
          height: Number(s.embed_height) || 720,
        })
      })
      // Unpublished, switched off or not reachable: show the booking page inline, which says so to the guest.
      .catch(() => draw({ src, title: d.title || 'Book a trip', button: null, height: 720 }))
    return
  }

  const query = new URLSearchParams({ embed: '1' })
  if (d.experience) query.set('experience', d.experience)
  if (d.yacht) query.set('yacht', d.yacht)
  draw({
    src: `${origin}/book?${query}`,
    title: d.title || 'Book a trip',
    button: d.mode === 'button' ? { label: d.label || 'Book a trip', color: hex(d.color) ?? '#1f4fbf', radius: '999px', outline: false } : null,
    height: 760,
  })
})()
