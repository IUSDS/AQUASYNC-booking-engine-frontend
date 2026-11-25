import { cx } from '../lib/cx'
import { initialsOf } from '../lib/text'

const SIZES = {
  small: 'size-8 text-[11px]',
  default: 'size-[37px] text-xs',
  large: 'size-[43px] text-[13px]',
}

/**
 * @param {{
 *   name?: string,
 *   initials?: string,
 *   size?: keyof typeof SIZES,
 *   tone?: 'light' | 'dark',
 *   className?: string,
 * }} props
 */
export function Avatar({ name, initials, size = 'default', tone = 'light', className }) {
  const text = initials ?? (name ? initialsOf(name) : '?')
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid shrink-0 place-items-center rounded-full font-semibold',
        tone === 'dark' ? 'bg-[#273f68] text-white' : 'bg-[#e6edfc] text-[#3761a2]',
        SIZES[size],
        className,
      )}
    >
      {text}
    </span>
  )
}
