import { useEffect, useRef, useState } from 'react'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { Icon } from '../../../../ui/Icon'
import { pushModal } from '../../../../ui/modalStack'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { priceTrip } from '../../../../api/bookings'
import { itemById } from '../../../../domain/embeds'
import { formatMoney } from '../../../../domain/money'
import { addDays, formatCalendarDate } from '../../../../domain/time'
import { cx } from '../../../../lib/cx'
import { brandStyle } from '../../../portal/usePortal'
import { departuresOn, firstOpenDate } from '../../../widget/checkout'
import { FlowPageView } from './FlowPageView'

/**
 * What a guest sees when they press a book button or a card on the
 * operator's website: the popup (PRD §8.2 Screen 1, the FareHarbor
 * lightbox). It reads the workspace's real departures through the booking
 * widget's own rules — `departuresOn` with `online`, the one price pipeline
 * — so the preview can't offer what checkout would refuse. "Book now" goes
 * on into the booking widget itself, in a new tab.
 *
 * A flow opens on its page of items (and the flows and links in it); an item
 * opens on its dates, party and departures. Nothing here books anything.
 *
 * @typedef {{ kind: 'flow', flowId: string, date?: string | null } | { kind: 'item', itemId: string, date?: string | null, slotId?: string | null }} PopupPage
 * @param {{ start: PopupPage, details?: boolean, onClose: () => void }} props
 */
export function BookingPopup({ start, details = true, onClose }) {
  const state = useWorkspace()
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null))
  const [stack, setStack] = useState(/** @type {PopupPage[]} */ ([start]))
  const page = stack[stack.length - 1]
  const back = stack.length > 1 ? stack[stack.length - 2] : null

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return pushModal(dialog)
  }, [])

  const backLabel = back?.kind === 'flow' ? state.bookingFlows.find((f) => f.id === back.flowId)?.name : null
  const flow = page.kind === 'flow' ? state.bookingFlows.find((f) => f.id === page.flowId) : null

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      aria-label="Booking popup preview"
      style={brandStyle(state.workspace.branding)}
      className="m-auto max-h-[min(92svh,960px)] w-[min(880px,calc(100vw-24px))] overflow-hidden rounded-[22px] border-0 p-0 text-ink shadow-[0_35px_110px_#17263866] backdrop:bg-[#0f1c2fb3] backdrop:backdrop-blur-[3px] open:flex open:flex-col"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-3.5 right-3.5 z-10 grid size-9 place-items-center rounded-full border border-[#d6deea] bg-white/95 text-muted transition-colors hover:bg-[#f1f5fa] hover:text-ink"
      >
        <Icon name="close" size={16} />
      </button>
      {back && (
        <button
          type="button"
          onClick={() => setStack((s) => s.slice(0, -1))}
          className="flex items-center gap-1.5 border-b border-line bg-white px-6 py-3 text-left text-[13px] font-medium text-accent hover:underline"
        >
          <Icon name="chevronLeft" size={15} />
          Back{backLabel ? ` to ${backLabel}` : ''}
        </button>
      )}
      {page.kind === 'flow' ? (
        flow ? (
          <FlowPageView
            key={page.flowId}
            state={state}
            flow={flow}
            eyebrow={`${state.workspace.company} · Booking popup preview`}
            heading={flow.name}
            details={details}
            startDate={page.date ?? ''}
            onItem={(itemId, date) => setStack((s) => [...s, { kind: 'item', itemId, date }])}
            onFlow={(flowId) => setStack((s) => [...s, { kind: 'flow', flowId }])}
          />
        ) : (
          <p className="p-8 text-sm text-muted">This flow has been deleted.</p>
        )
      ) : (
        <ItemView key={page.itemId} state={state} itemId={page.itemId} startDate={page.date ?? null} startSlot={page.slotId ?? null} details={details} />
      )}
    </dialog>
  )
}

/** The eyebrow over every popup page. @param {{ company: string }} props */
function Eyebrow({ company }) {
  return <p className="text-[11px] font-bold tracking-[1.2px] text-accent uppercase">{company} · Booking popup preview</p>
}

/**
 * One item: pick a day, the party, a departure — and see the total before
 * going on to book. Days and departures say why they can't be had, in the
 * guest's words.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, itemId: string, startDate: string | null, startSlot: string | null, details: boolean }} props
 */
function ItemView({ state, itemId, startDate, startSlot, details }) {
  const item = itemById(state, itemId)
  const today = state.workspace.today
  const o = item?.offering
  const least = o?.party.min ?? 1
  const most = Math.max(least, o?.party.max ?? 1)
  const [guests, setGuests] = useState(() => Math.min(Math.max(Math.min(4, most), least), most))
  // Where the calendar opens: the day asked for, else the first day a departure is open.
  const [opening] = useState(() => startDate ?? (o ? firstOpenDate(state, { offeringId: o.id, from: today, guests: least }) : null))
  const [date, setDate] = useState(opening ?? today)
  const [stripFrom, setStripFrom] = useState(opening ?? today)
  const [slotId, setSlotId] = useState(startSlot)

  if (!item || !o) return <p className="p-8 text-sm text-muted">This item no longer exists.</p>

  const days = Array.from({ length: 6 }, (_, i) => addDays(stripFrom, i)).map((d) => {
    const deps = departuresOn(state, { offeringId: o.id, date: d, guests })
    return { date: d, open: deps.filter((x) => x.ok).length, any: deps.length }
  })
  const departures = departuresOn(state, { offeringId: o.id, date, guests })
  const chosen = departures.find((d) => d.id === slotId && d.ok) ?? departures.find((d) => d.ok) ?? null
  const price = chosen ? priceTrip(state, { yachtId: o.yachtId, experienceId: o.experienceId, variantId: chosen.slot.variantId, startsAt: chosen.startsAt, guests }) : null
  const widget = `/book?${new URLSearchParams({ experience: o.experienceId, yacht: o.yachtId })}`

  return (
    <>
      <div className={cx('grid border-b border-line bg-[#f7f9fc]', details ? 'grid-cols-[200px_1fr] max-[640px]:grid-cols-1' : 'grid-cols-1')}>
        {details && (
          <div className="h-[150px] overflow-hidden bg-[#dfe8f4] max-[640px]:h-[130px]">
            <YachtPhoto photo={item.photo} sizes="(max-width: 640px) 100vw, 200px" alt="" />
          </div>
        )}
        <div className="flex min-w-0 flex-col justify-center px-6 py-5 pr-16">
          <Eyebrow company={state.workspace.company} />
          <h2 className="mt-1.5 font-display text-[20px] leading-snug font-[600] tracking-[-0.3px]">{item.title}</h2>
          <p className="mt-1 text-[13px] text-muted">
            {item.yachtName} · {item.length} · Up to {item.guests} guests
          </p>
          {details && item.description && <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{item.description}</p>}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!item.online && (
          <p className="mx-6 mt-5 rounded-[12px] bg-status-warning-bg px-4 py-3 text-[13px] text-status-warning-fg">
            Guests can’t book this online right now: {item.offline}. It’s hidden from flows and embeds until they can.
          </p>
        )}
        <div className="grid grid-cols-2 gap-7 px-6 py-6 max-[720px]:grid-cols-1">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-sm font-semibold">1. Select a date</h3>
              <span className="flex gap-1">
                <button
                  type="button"
                  aria-label="Earlier days"
                  disabled={stripFrom <= today}
                  onClick={() => setStripFrom((d) => (addDays(d, -6) < today ? today : addDays(d, -6)))}
                  className="grid size-8 place-items-center rounded-full text-muted hover:bg-[#eef3f9] disabled:opacity-35"
                >
                  <Icon name="chevronLeft" size={15} />
                </button>
                <button type="button" aria-label="Later days" onClick={() => setStripFrom((d) => addDays(d, 6))} className="grid size-8 place-items-center rounded-full text-muted hover:bg-[#eef3f9]">
                  <Icon name="chevronRight" size={15} />
                </button>
              </span>
            </div>
            <div role="radiogroup" aria-label="Dates" className="grid grid-cols-3 gap-2">
              {days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  role="radio"
                  aria-checked={d.date === date}
                  onClick={() => {
                    setDate(d.date)
                    setSlotId(null)
                  }}
                  className={cx(
                    'flex flex-col items-center rounded-[12px] border px-2 py-2 text-[13px] transition-colors',
                    d.date === date ? 'border-accent bg-accent text-white' : 'border-[#d6deea] bg-white hover:bg-[#f4f7fb]',
                  )}
                >
                  <span className="font-semibold">{formatCalendarDate(d.date, 'weekday').replace(/,.*/, '')} {Number(d.date.slice(8))}</span>
                  <span className={cx('text-[11px]', d.date === date ? 'text-white/85' : d.open ? 'text-accent' : 'text-faint')}>
                    {d.open ? `${d.open} open` : d.any ? 'Full' : 'No trips'}
                  </span>
                </button>
              ))}
            </div>

            <h3 className="mt-6 mb-2.5 text-sm font-semibold">2. Party size</h3>
            <div className="flex items-center gap-3 rounded-[12px] border border-[#e1e7ef] bg-[#f8fafc] px-3 py-2.5">
              <button
                type="button"
                aria-label="One fewer guest"
                disabled={guests <= least}
                onClick={() => setGuests((g) => Math.max(least, g - 1))}
                className="grid size-9 place-items-center rounded-full border border-[#d6deea] bg-white text-lg leading-none disabled:opacity-40"
              >
                −
              </button>
              <span className="min-w-[78px] text-center text-base font-semibold tabular-nums" aria-live="polite">
                {guests} guest{guests === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                aria-label="One more guest"
                disabled={guests >= most}
                onClick={() => setGuests((g) => Math.min(most, g + 1))}
                className="grid size-9 place-items-center rounded-full border border-[#d6deea] bg-white text-lg leading-none disabled:opacity-40"
              >
                +
              </button>
              <span className="ml-auto text-xs text-muted">Up to {most}</span>
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 text-sm font-semibold">3. Choose a departure</h3>
            {departures.length ? (
              <div role="radiogroup" aria-label="Departures" className="grid gap-2.5">
                {departures.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    role="radio"
                    aria-checked={chosen?.id === d.id}
                    disabled={!d.ok}
                    onClick={() => setSlotId(d.id)}
                    className={cx(
                      'flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed',
                      chosen?.id === d.id ? 'border-accent bg-accent-wash' : 'border-[#e1e7ef] bg-white hover:border-accent/50',
                      !d.ok && 'opacity-60',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        {d.timeLabel} – {d.endTimeLabel} <span className="font-normal text-muted">{d.zone}</span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">{d.ok ? (d.shared ? `${d.seatsLeft} seat${d.seatsLeft === 1 ? '' : 's'} left` : 'Private — the yacht is yours') : d.reason}</span>
                    </span>
                    {d.price && <span className="shrink-0 text-sm font-bold text-accent">{formatMoney(d.price)}</span>}
                  </button>
                ))}
              </div>
            ) : (
              <p className="rounded-[12px] border border-dashed border-[#d6deea] px-4 py-6 text-center text-[13px] text-muted">
                No departures on {formatCalendarDate(date, 'long')}.{opening ? '' : ' Nothing is open online in the next four months.'}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-[#f7f9fc] px-6 py-4">
        <div>
          <span className="block text-xs text-muted">Estimated total{chosen ? ` · ${guests} guest${guests === 1 ? '' : 's'}, before extras` : ''}</span>
          <strong className="text-[22px] tabular-nums">{price ? formatMoney(price.total) : '—'}</strong>
        </div>
        <a
          href={widget}
          target="_blank"
          rel="noreferrer"
          aria-disabled={!chosen}
          onClick={(e) => {
            if (!chosen) e.preventDefault()
          }}
          className={cx(
            'inline-flex items-center gap-2 rounded-btn bg-accent px-6 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-accent-strong',
            !chosen && 'pointer-events-none opacity-50',
          )}
        >
          Book now
          <Icon name="external" size={16} />
        </a>
      </div>
    </>
  )
}
