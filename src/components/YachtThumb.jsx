import { YachtPhoto } from './YachtPhoto'
import { cx } from '../lib/cx'

/**
 * A yacht's hero photo at thumbnail size, beside its name in a row — so a list
 * of trips reads at a glance by the boat. Decorative: the name next to it
 * already says which yacht it is. Give it a size with `className`.
 *
 * @param {{ yacht: { hero: import('./MediaEditor').Photo | null } | null | undefined, className?: string }} props
 */
export function YachtThumb({ yacht, className }) {
  return (
    <span aria-hidden="true" className={cx('block shrink-0 overflow-hidden rounded-[10px] bg-[#d9e4f3] [&_svg]:size-5', className)}>
      <YachtPhoto photo={yacht?.hero ?? null} sizes="64px" alt="" />
    </span>
  )
}
