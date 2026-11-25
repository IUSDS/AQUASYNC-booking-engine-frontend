import { YachtPhoto } from '../../../../components/YachtPhoto'
import { formatMoney } from '../../../../domain/money'
import { cx } from '../../../../lib/cx'

/**
 * An item as a guest sees it on a flow page or an embedded grid: the photo
 * with its experience, the title, the from-price and length, and "Select
 * date". Rendered inside a `brandStyle` wrapper, so it wears the operator's
 * colours, not the console's.
 *
 * Without `details` (an embed set not to show descriptions and images) it's
 * the words and the button only.
 *
 * @param {{ item: import('../../../../domain/embeds').Item, onSelect: () => void, sizes?: string, compact?: boolean, details?: boolean }} props
 */
export function ItemTile({ item, onSelect, sizes = '(max-width: 700px) 92vw, 300px', compact = false, details = true }) {
  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[18px] border border-[#e3e9f2] bg-white shadow-[0_2px_8px_#1a2b4410] transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_#1a2b441c]">
      {details && (
        <div className={cx('relative overflow-hidden bg-[#dfe8f4]', compact ? 'aspect-[16/9]' : 'aspect-[3/2]')}>
          <YachtPhoto photo={item.photo} sizes={sizes} alt="" className="transition-transform duration-500 group-hover:scale-[1.03]" />
          <span className="absolute top-2.5 left-2.5 rounded-md bg-[#0f1c2fc4] px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">{item.experienceName}</span>
        </div>
      )}
      <div className={cx('flex flex-1 flex-col', compact ? 'p-3.5' : 'p-[18px]')}>
        <h3 className={cx('leading-snug font-semibold text-ink', compact ? 'text-sm' : 'text-[15.5px]')}>{item.title}</h3>
        <p className={cx('mt-1.5 text-[13px] leading-relaxed text-muted', compact ? 'mb-3' : 'mb-4')}>
          {item.from ? (
            <>
              From <strong className="font-semibold text-ink">{formatMoney(item.from)}</strong> ·{' '}
            </>
          ) : null}
          {item.headline}
        </p>
        <div className={cx('mt-auto border-t border-[#eef2f7]', compact ? 'pt-3' : 'pt-3.5')}>
          <button
            type="button"
            onClick={onSelect}
            className="w-full rounded-btn bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent/40"
          >
            Select date
          </button>
        </div>
      </div>
    </article>
  )
}
