import { useMemo, useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { CONNECTED } from '../../../../api/source'
import { brandVars } from '../../../../domain/widgets'
import { cx } from '../../../../lib/cx'
import { Journey } from '../../../widget/journey/Journey'
import { useRemote, widgetApi } from '../../../widget/journey/widgetApi'
import { Loading, Problem } from '../../../widget/journey/ui'

/**
 * A widget as guests get it, inside the console: the real journey — real
 * departures, live prices, a cart — in the operator's colours. A Book
 * button shows its button, which opens the journey the way `embed.js` does.
 *
 * It shows the widget as saved. Connected, only a published widget can be
 * previewed — the public API answers nothing else; the sample workspace
 * previews drafts too. A cart made here is a real cart (connected: in the
 * booking service, for a day), but nothing is ever held or booked.
 *
 * @param {{ widget: import('../../../../domain/widgets').Widget }} props
 */
export function WidgetPreview({ widget }) {
  const canPreview = !CONNECTED || widget.status === 'published'
  const api = useMemo(() => widgetApi(widget.publicKey, { drafts: true }), [widget.publicKey])
  const config = useRemote(canPreview ? `preview:${widget.publicKey}:${widget.updatedAt}:${widget.status}` : null, () => api.config())
  const [open, setOpen] = useState(false)

  if (!canPreview) {
    return <p className="rounded-[18px] border border-dashed border-[#cdd8e6] bg-[#f6f8fc] px-5 py-10 text-center text-[13px] text-muted">Publish the widget to preview it — the booking service shows nothing else to guests.</p>
  }
  if (config.loading) return <Loading label="Opening the preview…" />
  if (config.error) return <Problem error={config.error} onRetry={config.reload} />
  const c = config.data
  const style = /** @type {import('react').CSSProperties} */ ({ ...brandVars(c.branding), background: c.branding.background_color || '#f4f7fb' })

  if (c.widget_type === 'book_button') {
    const outline = c.branding.button_style === 'outline'
    return (
      <>
        <div style={style} className="grid min-h-[180px] place-items-center rounded-[18px] border border-dashed border-[#cdd8e6] p-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cx('rounded-btn px-6 py-3 text-[15px] font-semibold transition-transform hover:-translate-y-px', outline ? 'border-2 border-accent bg-transparent text-accent' : 'bg-accent text-white')}
          >
            {c.settings.button_label}
          </button>
        </div>
        <Modal open={open} onClose={() => setOpen(false)} title={c.name} size="xwide">
          <div style={style} className="-mx-7 -mb-[26px] px-6 py-6 max-[600px]:-mx-5 max-[600px]:px-4">
            <Journey key={widget.updatedAt} api={api} config={c} page={false} />
          </div>
        </Modal>
      </>
    )
  }
  return (
    <div style={style} className="rounded-[18px] border border-dashed border-[#cdd8e6] p-5 max-[600px]:p-3">
      <Journey key={widget.updatedAt} api={api} config={c} page={false} />
    </div>
  )
}
