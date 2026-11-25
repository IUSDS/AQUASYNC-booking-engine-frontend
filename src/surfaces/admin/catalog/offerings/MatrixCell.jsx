import { Link } from 'react-router-dom'
import { Icon } from '../../../../ui/Icon'
import { formatMoney } from '../../../../domain/money'
import { apiPricing } from '../../../../domain/rates'
import { cx } from '../../../../lib/cx'

const FRAME = 'flex min-h-[74px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl border px-3 py-2.5 text-center text-[13px] transition'

const KIND = {
  active: 'border-accent/35 bg-accent-wash/70 text-tab-selected-fg hover:border-accent/60 hover:bg-accent-wash',
  draft: 'border-dashed border-accent/40 bg-white text-ink-soft hover:border-accent/60 hover:bg-accent-wash/40',
  paused: 'border-line bg-[#f1f4f8] text-muted hover:bg-[#e9eef5]',
  retired: 'border-line bg-[#f1f4f8] text-faint hover:bg-[#e9eef5]',
}

const LABEL = { active: 'Active', draft: 'Draft', paused: 'Paused', retired: 'Retired' }

/**
 * One yacht × experience cell of the offering matrix (PRD §11.3 Screen 8).
 *
 * Every state says what it is in words, not just colour. An empty cell means
 * "not sellable" and, for the owner, offers to create the draft right there;
 * a blocked cell explains itself inline. A cell with an offering opens it.
 *
 * @param {{
 *   cell: ReturnType<typeof import('../../../../domain/catalog').pairState>,
 *   yachtName: string,
 *   experienceName: string,
 *   canCreate: boolean,
 *   onCreate: () => void,
 * }} props
 */
export function MatrixCell({ cell, yachtName, experienceName, canCreate, onCreate }) {
  if (cell.kind === 'none') {
    if (cell.blocked) {
      return (
        <div className={cx(FRAME, 'border-line bg-[#f3f5f8] text-muted')}>
          <span className="flex items-center gap-1.5 font-medium">
            <Icon name="close" size={12} />
            Not eligible
          </span>
          <span className="text-[11px] leading-snug">{cell.blocked}</span>
        </div>
      )
    }
    if (canCreate && cell.creatable) {
      return (
        <button
          type="button"
          onClick={onCreate}
          aria-label={`Offer ${experienceName} on ${yachtName}`}
          className={cx(FRAME, 'group border-dashed border-hairline bg-white/60 text-muted hover:border-accent/50 hover:bg-white hover:text-accent')}
        >
          <span>Not offered</span>
          <span className="flex items-center gap-1 text-[11px] font-semibold opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
            <Icon name="plus" size={12} />
            Offer it
          </span>
        </button>
      )
    }
    return <div className={cx(FRAME, 'border-dashed border-hairline bg-white/40 text-faint')}>Not offered</div>
  }

  const o = /** @type {NonNullable<typeof cell.offering>} */ (cell.offering)
  const checksLeft = cell.readiness ? cell.readiness.missing : 0
  return (
    <Link to={`/offerings/${o.id}`} aria-label={`${o.name}: ${LABEL[cell.kind]}${cell.note ? `, not selling — ${cell.note}` : ''}`} className={cx(FRAME, KIND[cell.kind])}>
      <span className="font-semibold">{LABEL[cell.kind]}</span>
      <span className="text-[11px] tabular-nums opacity-85">
        {cell.kind === 'draft'
          ? checksLeft
            ? `${checksLeft} check${checksLeft === 1 ? '' : 's'} to go`
            : 'Ready to activate'
          : apiPricing()
            ? `${o.capacity.value} guests`
            : `${o.price.amount ? formatMoney(o.price.amount) : 'No rate'} · ${o.capacity.value} guests`}
      </span>
      {cell.note && (
        <span className="mt-0.5 flex items-start gap-1 text-left text-[11px] leading-snug font-medium text-status-warning-fg">
          <Icon name="warning" size={11} className="mt-px shrink-0" />
          {cell.note}
        </span>
      )}
    </Link>
  )
}
