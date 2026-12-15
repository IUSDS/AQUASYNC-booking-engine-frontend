import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { ChoiceCards, Field, Input, Select } from '../../../ui/Field'
import { useToast } from '../../../hooks/useToast'
import { saveBranding } from '../../../api/settings'
import { CONNECTED } from '../../../api/source'
import { BUTTON_STYLES, FONTS, contrast, isHex, platformHost, textOn } from '../../../domain/settings'

/**
 * Branding (Screen 34): the logo, colours, font, corners and button style the
 * booking site and widget wear — the tenant layer over the platform theme
 * (PRD §20) — with a live preview of the widget and a contrast check, so the
 * brand colour never makes a button unreadable.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function BrandingView({ state }) {
  const toast = useToast()
  const [b, setB] = useState(state.workspace.branding)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const set = (/** @type {Partial<typeof b>} */ patch) => {
    setB({ ...b, ...patch })
    setError(null)
  }
  const primaryOk = isHex(b.primary)
  const ratio = primaryOk ? contrast(b.primary, textOn(b.primary)) : 0
  const dirty = JSON.stringify(b) !== JSON.stringify(state.workspace.branding)

  /** @param {import('react').ChangeEvent<HTMLInputElement>} e */
  const upload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/svg+xml', 'image/jpeg', 'image/webp'].includes(file.type)) return setError('Use a PNG, SVG, JPEG or WebP image.')
    if (file.size > 200 * 1024) return setError('That logo is too large. Use an image under 200 KB.')
    const reader = new FileReader()
    reader.onload = () => set({ logoImage: String(reader.result) })
    reader.readAsDataURL(file)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 max-[1100px]:grid-cols-1">
      <Panel className="mb-0">
        <PanelHead title="Look" sub="Applies to the booking site, the widget, My Trips and emails. The console keeps its own look." />
        <PanelBody className="grid gap-4">
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <Field label="Logo" hint="PNG, SVG, JPEG or WebP, under 200 KB. Until there’s one, the initials show.">
              <Input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" onChange={upload} />
            </Field>
            {b.logoImage && (
              <Button size="small" onClick={() => set({ logoImage: null })}>
                Remove logo
              </Button>
            )}
          </div>
          <Field label="Initials" hint="Up to four letters.">
            <Input value={b.logoText} maxLength={4} onChange={(e) => set({ logoText: e.target.value.toUpperCase() })} />
          </Field>
          <div className="grid grid-cols-3 gap-3 max-[600px]:grid-cols-1">
            {/** @type {const} */ ([
              ['primary', 'Brand colour'],
              ['accent', 'Accent'],
              ['surface', 'Background'],
            ]).map(([k, label]) => (
              <Field key={k} label={label} error={isHex(b[k]) ? null : 'A colour like #1f4fbf'}>
                <div className="flex items-center gap-2">
                  <input type="color" aria-label={`${label} picker`} value={isHex(b[k]) && b[k].length === 7 ? b[k] : '#000000'} onChange={(e) => set({ [k]: e.target.value })} className="h-[44px] w-12 shrink-0 cursor-pointer rounded-lg border border-field-line bg-white p-1" />
                  <Input value={b[k]} onChange={(e) => set({ [k]: e.target.value })} className="font-mono" aria-label={label} />
                </div>
              </Field>
            ))}
          </div>
          {primaryOk && (
            <Notice tone={ratio >= 4.5 ? 'success' : 'warning'}>
              Button text on {b.primary}: {ratio}:1, in {textOn(b.primary) === '#ffffff' ? 'white' : 'near-black'}. {ratio >= 4.5 ? 'Meets WCAG AA for text.' : 'Only meets WCAG for large text — a deeper or lighter shade reads better.'}
            </Notice>
          )}
          <Field label="Font">
            <Select value={b.font} onChange={(e) => set({ font: e.target.value })}>
              {Object.entries(FONTS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Corner radius · ${b.radius} px`}>
            <input type="range" min={0} max={28} value={b.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="w-full accent-accent" />
          </Field>
          <ChoiceCards legend="Buttons" name="button-style" value={b.buttonStyle} onChange={(v) => set({ buttonStyle: v })} columns={3} options={Object.entries(BUTTON_STYLES).map(([value, label]) => ({ value, label }))} />
          {error && <Notice tone="critical">{error}</Notice>}
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={!dirty}
              onClick={() => {
                const r = saveBranding(b)
                if (!r.ok) return setError(r.error)
                toast('Branding saved · the booking site uses it now')
              }}
            >
              Save branding
            </Button>
            <Button disabled={!dirty} onClick={() => setB(state.workspace.branding)}>
              Undo changes
            </Button>
          </div>
        </PanelBody>
      </Panel>

      <div className="sticky top-4 grid gap-2">
        <p className="text-[13px] text-muted">Live preview · {platformHost(state)}</p>
        <WidgetPreview branding={b} company={state.workspace.company} holdMinutes={state.workspace.scheduling.holdMinutes} taxIncluded={state.workspace.taxDisplay === 'inclusive'} />
        {/* The older widget's code. Connected, each widget has its own, on Book buttons & embeds. */}
        {!CONNECTED && <EmbedCode host={platformHost(state)} />}
      </div>
    </div>
  )
}

/**
 * The widget's embed code (PRD §21 "widget embed code issued"): one script
 * tag, inline or as a button — and the real widget, to try it.
 *
 * @param {{ host: string }} props
 */
function EmbedCode({ host }) {
  const src = `https://${host}/embed.js`
  return (
    <section aria-labelledby="embed-code" className="mt-3 rounded-[22px] bg-white/80 p-5">
      <h3 id="embed-code" className="text-sm font-semibold">
        Put the widget on your website
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">Paste one line where it should appear. It keeps your site’s styles out and grows to fit.</p>
      <p className="mt-3 text-xs font-medium text-ink-soft">Inline</p>
      <code className="mt-1 block rounded-xl bg-[#f1f5fa] px-3 py-2 font-mono text-[11px] break-all text-ink-soft">{`<script src="${src}" async></script>`}</code>
      <p className="mt-3 text-xs font-medium text-ink-soft">As a button</p>
      <code className="mt-1 block rounded-xl bg-[#f1f5fa] px-3 py-2 font-mono text-[11px] break-all text-ink-soft">{`<script src="${src}" data-mode="button" data-label="Book a trip" async></script>`}</code>
      <p className="mt-3 text-xs text-muted">Add data-experience or data-yacht to open on one trip.</p>
      <Button as={Link} to="/book" size="small" className="mt-3">
        Open the booking widget
      </Button>
    </section>
  )
}

/**
 * The booking widget in the chosen look — a preview, so nothing in it books.
 *
 * @param {{ branding: import('../../../api/store').WorkspaceState['workspace']['branding'], company: string, holdMinutes: number, taxIncluded: boolean }} props
 */
function WidgetPreview({ branding: b, company, holdMinutes, taxIncluded }) {
  const ok = isHex(b.primary) && isHex(b.accent) && isHex(b.surface)
  const primary = ok ? b.primary : '#1f4fbf'
  const surface = ok ? b.surface : '#ffffff'
  const ink = textOn(surface)
  const btn = b.buttonStyle === 'pill' ? 999 : b.buttonStyle === 'rounded' ? Math.max(6, b.radius / 2) : 0
  const font = b.font === 'Georgia' ? 'Georgia, serif' : `'${b.font}', system-ui, sans-serif`
  return (
    <section aria-label="Widget preview" className="overflow-hidden border border-line shadow-[0_18px_44px_#1726381f]" style={{ background: surface, color: ink, borderRadius: b.radius + 6, fontFamily: font }}>
      <header className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: `1px solid ${ink}1f` }}>
        {b.logoImage ? (
          <img src={b.logoImage} alt={`${company} logo`} className="h-9 w-auto max-w-[140px] object-contain" />
        ) : (
          <span className="grid size-9 place-items-center text-sm font-bold" style={{ background: primary, color: textOn(primary), borderRadius: Math.min(b.radius, 18) }}>
            {b.logoText || '—'}
          </span>
        )}
        <span className="text-[15px] font-semibold">{company}</span>
      </header>
      <div className="grid gap-4 px-5 py-5">
        <div>
          <p className="text-xs font-semibold tracking-[1px] uppercase" style={{ color: ok ? b.accent : undefined }}>
            Sunset cruise · 2 hours
          </p>
          <p className="mt-1 text-[20px] font-semibold">Choose your evening</p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-[13px]">
          {['Fri 12', 'Sat 13', 'Sun 14'].map((d, i) => (
            <span key={d} className="px-3 py-2.5 text-center" style={{ borderRadius: b.radius, border: `1.5px solid ${i === 1 ? primary : `${ink}26`}`, fontWeight: i === 1 ? 600 : 400 }}>
              {d}
              <span className="block text-[11px] opacity-70">{i === 0 ? '2 left' : '5:30 PM'}</span>
            </span>
          ))}
        </div>
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="opacity-75">4 guests · Wanderlust</span>
          <span className="text-[17px] font-semibold">{taxIncluded ? '$1,431 incl. tax' : '$1,350 + tax'}</span>
        </div>
        <button type="button" tabIndex={-1} className="py-3 text-sm font-semibold" style={{ background: primary, color: textOn(primary), borderRadius: btn }}>
          Hold these seats
        </button>
        <p className="text-center text-[11px] opacity-60">Held for {holdMinutes} minutes while you pay</p>
      </div>
    </section>
  )
}
