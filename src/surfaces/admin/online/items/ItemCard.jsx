import { StatusBadge } from '../../../../components/StatusBadge'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { fromLabel } from '../../../../domain/embeds'
import { cx } from '../../../../lib/cx'

/**
 * One item in the catalog: its photo and status, title, yacht and
 * experience, length and guest limit, where it sails — then the from-price,
 * with Edit and Copy. An item guests can't book online says why, so a card
 * that won't show on the website isn't a surprise.
 *
 * @param {{ item: import('../../../../domain/embeds').Item, canEdit: boolean, onEdit: () => void, onCopy: () => void }} props
 */
export function ItemCard({ item, canEdit, onEdit, onCopy }) {
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-card bg-white/81 transition-shadow hover:shadow-[0_18px_40px_#28446b17]">
      <div className="relative m-3 mb-0 aspect-[2/1] overflow-hidden rounded-[18px] bg-[#dfe8f4]">
        <YachtPhoto photo={item.photo} sizes="(max-width: 700px) calc(100vw - 56px), (max-width: 1250px) 46vw, 420px" alt="" className={cx(!item.online && 'saturate-50')} />
        <StatusBadge status={item.status} className="absolute top-3 left-3 shadow-[0_2px_8px_#0f203514]" />
      </div>

      <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
        <h3 className="font-display text-[17px] leading-snug font-[550] tracking-[-0.3px]">{item.title}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          <span className="font-medium text-ink-soft">{item.yachtName}</span> · {item.experienceName}
          <br />
          {item.length} · Up to {item.guests} guest{item.guests === 1 ? '' : 's'}
        </p>
        {item.tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tags">
            {item.tags.map((t) => (
              <li key={t} className="rounded-full bg-status-neutral-bg px-2.5 py-1 text-[11px] text-status-neutral-fg">
                {t}
              </li>
            ))}
          </ul>
        )}
        {!item.online && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-status-warning-fg">
            <Icon name="warning" size={14} className="mt-px" />
            Not bookable online · {item.offline}
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-[17px] font-semibold tracking-[-0.2px]">
              {fromLabel(item)}
              {item.from && <span className="ml-1 text-xs font-normal text-muted">{item.basis}</span>}
            </p>
            <span className="flex gap-1.5">
              <Button size="small" onClick={onEdit} aria-label={`${canEdit ? 'Edit' : 'View'} ${item.title}`}>
                <Icon name={canEdit ? 'pencil' : 'arrow'} size={14} />
                {canEdit ? 'Edit' : 'View'}
              </Button>
              {canEdit && (
                <Button size="small" onClick={onCopy} aria-label={`Copy ${item.title}`}>
                  <Icon name="copy" size={14} />
                  Copy
                </Button>
              )}
            </span>
          </div>
        </div>
      </div>
    </article>
  )
}
