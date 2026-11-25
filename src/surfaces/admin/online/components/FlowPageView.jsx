import { useMemo, useState } from 'react'
import { Icon } from '../../../../ui/Icon'
import { blockView, flowItemIds, itemById } from '../../../../domain/embeds'
import { formatCalendarDate } from '../../../../domain/time'
import { cx } from '../../../../lib/cx'
import { departuresOn } from '../../../widget/checkout'
import { ItemTile } from './ItemTile'

/**
 * A booking flow's page as guests see it: its banner, then its blocks in
 * order — the items they can book, flows that open as pages of their own,
 * links out to the operator's site. An item guests can't book online isn't
 * shown. With the flow's calendar on, a date narrows it to the trips that
 * leave that day.
 *
 * The flow builder's live preview and the booking popup both draw this, so
 * the two can't disagree. Render it inside a `brandStyle` wrapper.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   flow: import('../../../../domain/embeds').BookingFlow,
 *   eyebrow: string,
 *   heading: string,
 *   details?: boolean,
 *   startDate?: string,
 *   inline?: boolean,
 *   onItem: (itemId: string, date: string | null) => void,
 *   onFlow: (flowId: string) => void,
 * }} props
 */
export function FlowPageView({ state, flow, eyebrow, heading, details = true, startDate = '', inline = false, onItem, onFlow }) {
  const [date, setDate] = useState(startDate)
  const today = state.workspace.today
  const cards = useMemo(() => flow.blocks.map((b) => blockView(state, b)), [state, flow])
  // A flow page that would open on nothing bookable isn't offered.
  const leadsSomewhere = (/** @type {string} */ id) => flowItemIds(state.bookingFlows, id).some((itemId) => itemById(state, itemId)?.online)
  const shown = cards.filter((c) => c.kind === 'link' || (c.kind === 'flow' && leadsSomewhere(c.flow.id)) || (c.kind === 'item' && c.item.online))
  const onDate = date ? shown.filter((c) => c.kind === 'item' && departuresOn(state, { offeringId: c.item.id, date, guests: 1 }).some((d) => d.ok)) : shown

  return (
    <>
      <div className={cx('flex flex-wrap items-end justify-between gap-4 border-b border-line', inline ? 'pb-5' : 'bg-[#f7f9fc] px-6 pt-6 pr-16 pb-5')}>
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[1.2px] text-accent uppercase">{eyebrow}</p>
          <h2 className="mt-1.5 font-display text-[22px] font-[600] tracking-[-0.4px]">{heading}</h2>
        </div>
        {flow.includeCalendar && (
          <label className="flex items-stretch overflow-hidden rounded-[12px] border border-[#cfd9e6] bg-white shadow-[0_1px_3px_#0f1c2f0d]">
            <span className="sr-only">Search by date</span>
            <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 text-sm text-ink outline-none" />
            <span className="grid place-items-center bg-accent px-3 text-white" aria-hidden="true">
              <Icon name="calendar" size={16} />
            </span>
          </label>
        )}
      </div>

      <div className={cx(inline ? 'pt-6' : 'min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-7')}>
        {flow.banner && <p className="mb-4 rounded-[12px] bg-accent-wash px-4 py-3 text-[13px] font-medium text-accent-strong">{flow.banner}</p>}
        {date && (
          <p className="mb-4 flex flex-wrap items-center gap-2 text-[13px] text-muted" aria-live="polite">
            {onDate.length
              ? `${onDate.length} trip${onDate.length === 1 ? '' : 's'} leave${onDate.length === 1 ? 's' : ''} on ${formatCalendarDate(date, 'long')}.`
              : `Nothing leaves on ${formatCalendarDate(date, 'long')} — try another day.`}
            <button type="button" className="font-medium text-accent hover:underline" onClick={() => setDate('')}>
              Show everything
            </button>
          </p>
        )}
        {onDate.length ? (
          <div className={cx('grid', inline ? 'grid-cols-[repeat(auto-fill,minmax(min(270px,100%),1fr))] gap-5' : 'grid-cols-[repeat(auto-fill,minmax(min(230px,100%),1fr))] gap-4')}>
            {onDate.map((c) =>
              c.kind === 'item' ? (
                <ItemTile
                  key={c.block.id}
                  item={c.item}
                  details={details}
                  compact={!inline}
                  sizes={inline ? '(max-width: 700px) 90vw, 320px' : '(max-width: 700px) 90vw, 270px'}
                  onSelect={() => onItem(c.item.id, date || null)}
                />
              ) : c.kind === 'flow' ? (
                <button
                  key={c.block.id}
                  type="button"
                  onClick={() => onFlow(c.flow.id)}
                  className="flex min-h-[150px] flex-col justify-between rounded-[18px] border border-[#e3e9f2] bg-linear-to-br from-white to-accent-wash/70 p-4 text-left transition-shadow hover:shadow-[0_14px_30px_#1a2b441c]"
                >
                  <span>
                    <span className="text-[11px] font-semibold tracking-[1px] text-muted uppercase">More trips</span>
                    <span className="mt-1 block text-[15.5px] font-semibold text-ink">{c.flow.name}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-accent">
                    See the trips <Icon name="arrow" size={14} />
                  </span>
                </button>
              ) : c.kind === 'link' ? (
                <a
                  key={c.block.id}
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[150px] flex-col justify-between rounded-[18px] border border-dashed border-[#cfd9e6] bg-white p-4 transition-shadow hover:shadow-[0_14px_30px_#1a2b441c]"
                >
                  <span>
                    <span className="text-[11px] font-semibold tracking-[1px] break-all text-muted uppercase">{new URL(c.url).host}</span>
                    <span className="mt-1 block text-[15.5px] font-semibold text-ink">{c.title}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-accent">
                    Open <Icon name="external" size={14} />
                  </span>
                </a>
              ) : null,
            )}
          </div>
        ) : (
          !date && <p className="py-10 text-center text-sm text-muted">Nothing in this flow can be booked online yet.</p>
        )}
      </div>
    </>
  )
}
