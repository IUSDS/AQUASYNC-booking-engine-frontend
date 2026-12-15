import { useState } from 'react'
import { Notice } from '../../../../ui/Notice'
import { Select } from '../../../../ui/Field'
import { bookingHost } from '../../../../domain/embeds'
import { EMBED_FORMATS, embedCode } from '../../../../domain/widgets'
import { CONNECTED } from '../../../../api/source'
import { cx } from '../../../../lib/cx'
import { CodeBox } from '../components/CodeBox'
import { QrCode } from '../components/QrCode'

/** What each format is for, under the code. */
const NOTES = {
  js: 'Paste it where the widget should appear. It reads the widget each time the page loads — its type, label and height — so a change you save here shows on your website at once.',
  html: 'A plain frame (or, for a book button, a plain link) that works without the script. A frame keeps the height you set; the script version sizes itself.',
  link: 'For an email, a social post or your website’s menu. It opens the booking page on its own.',
  wp: 'For WordPress, with the AquaSync booking plugin installed (coming soon). Until then, paste the JavaScript into a Custom HTML block.',
  qr: '',
}

/**
 * A widget's code, in each format. The code carries only the public key, so
 * it never changes: the widget can be edited, disabled and published again
 * without anyone touching their website.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, widget: import('../../../../domain/widgets').Widget }} props
 */
export function EmbedCode({ state, widget }) {
  const [format, setFormat] = useState(/** @type {keyof typeof EMBED_FORMATS} */ ('js'))
  // Connected, guests' pages are served from this console's own address (/book and /embed.js).
  const live = CONNECTED ? window.location.origin : `https://${bookingHost(state)}`
  // Developing locally, the code can point at this dev server, to try it on a test page.
  const [origin, setOrigin] = useState(live)
  const code = embedCode(format, { origin, widget, company: state.workspace.company })

  return (
    <div className="grid gap-4">
      {widget.status !== 'published' && (
        <Notice tone="warning">{widget.status === 'draft' ? 'A draft shows nothing on a website — publish it and this code goes live.' : 'This widget is switched off: pages with this code show nothing until it’s published again.'}</Notice>
      )}
      {import.meta.env.DEV && !CONNECTED && (
        <label className="grid gap-1.5 text-[13px] font-medium text-ink-soft">
          Code for
          <Select value={origin} onChange={(e) => setOrigin(e.target.value)}>
            <option value={live}>Your booking site · {live.replace('https://', '')}</option>
            <option value={window.location.origin}>This dev server · {window.location.host}</option>
          </Select>
        </label>
      )}
      <div role="radiogroup" aria-label="Code format" className="flex flex-wrap gap-2">
        {Object.entries(EMBED_FORMATS).map(([k, text]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={format === k}
            onClick={() => setFormat(/** @type {keyof typeof EMBED_FORMATS} */ (k))}
            className={cx('rounded-[10px] border px-3 py-1.5 text-[12.5px] font-semibold transition-colors', format === k ? 'border-deep bg-deep text-white' : 'border-line bg-[#f6f8fc] text-muted hover:text-ink')}
          >
            {text}
          </button>
        ))}
      </div>
      {format === 'qr' ? (
        <QrCode url={code} name={widget.name} note="Scan or download it for brochures, marina signage and the dock." />
      ) : (
        <>
          <CodeBox code={code} label={`${EMBED_FORMATS[format]} code for ${widget.name}`} rows={{ js: 4, html: 6, link: 2, wp: 2, qr: 2 }[format]} />
          <p className="text-xs leading-relaxed text-muted">{NOTES[format]}</p>
        </>
      )}
    </div>
  )
}
