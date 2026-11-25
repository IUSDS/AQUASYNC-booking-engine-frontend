import { cx } from '../lib/cx'

const VARIANTS = {
  default:
    'bg-white/75 border border-[#d8e1ee] text-ink hover:bg-accent-wash',
  primary:
    'bg-accent border border-accent text-white hover:bg-accent-strong hover:border-accent-strong',
  danger: 'bg-white/75 border border-[#d8e1ee] text-[#b94c45] hover:bg-accent-wash',
  /** The confirm button of an irreversible action — cancel, no-show. */
  destructive:
    'bg-status-critical-fg border border-status-critical-fg text-white hover:bg-[#8f3632] hover:border-[#8f3632]',
}

const SIZES = {
  default: 'px-[18px] py-[11px] text-[13px]',
  small: 'px-[11px] py-[7px] text-xs',
  /** Dock Mode: 44 px tall at least, for a thumb on a tablet with a queue waiting (PRD §5.5). */
  large: 'min-h-11 px-5 py-3 text-sm',
}

/**
 * The console's pill button.
 *
 * @param {{
 *   variant?: keyof typeof VARIANTS,
 *   size?: keyof typeof SIZES,
 *   as?: 'button' | 'a',
 *   className?: string,
 *   children?: import('react').ReactNode,
 * } & Record<string, any>} props
 */
export function Button({
  variant = 'default',
  size = 'default',
  as: Tag = 'button',
  className,
  children,
  ...rest
}) {
  return (
    <Tag
      {...(Tag === 'button' ? { type: rest.type ?? 'button' } : null)}
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-btn font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
    >
      {children}
    </Tag>
  )
}
