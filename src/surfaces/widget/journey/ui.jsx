import { Icon } from '../../../ui/Icon'
import { cx } from '../../../lib/cx'

/**
 * The journey's small parts: a photo that holds its box, the loading and
 * error states, the step heading, a choice card, and the button every step
 * ends on. Money and dates are in ./format.js.
 */

/**
 * A photo by the address the API gives — public, so a plain image works.
 *
 * @param {{ image: { url: string, alt_text?: string | null } | null | undefined, className?: string, eager?: boolean }} props
 */
export function Photo({ image, className, eager = false }) {
  if (!image?.url) {
    return (
      <div className={cx('grid place-items-center bg-linear-to-br from-[#e3ecf8] to-[#cfdcee] text-[#8aa0bd]', className)}>
        <Icon name="ship" size={30} />
      </div>
    )
  }
  return <img src={image.url} alt={image.alt_text ?? ''} loading={eager ? 'eager' : 'lazy'} decoding="async" className={cx('object-cover', className)} />
}

/** @param {{ label?: string }} props */
export function Loading({ label = 'Loading…' }) {
  return (
    <div role="status" className="grid place-items-center gap-3 py-16 text-sm text-muted">
      <span className="size-8 animate-spin rounded-full border-3 border-accent/20 border-t-accent" aria-hidden="true" />
      {label}
    </div>
  )
}

/**
 * What went wrong, in the guest's words, and a way to try again.
 *
 * @param {{ error: { error: string } | null, onRetry?: () => void, className?: string }} props
 */
export function Problem({ error, onRetry, className }) {
  if (!error) return null
  return (
    <div role="alert" className={cx('flex flex-wrap items-start gap-3 rounded-2xl bg-status-critical-bg px-4 py-3 text-[13px] text-status-critical-fg', className)}>
      <Icon name="warning" size={16} className="mt-px" />
      <p className="min-w-0 flex-1">{error.error}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2">
          Try again
        </button>
      )}
    </div>
  )
}

/**
 * The step's main button, in the operator's colour.
 *
 * @param {{ children: import('react').ReactNode, onClick?: () => void, disabled?: boolean, busy?: boolean, kind?: 'primary' | 'quiet', type?: 'button' | 'submit', className?: string, arrow?: boolean }} props
 */
export function Action({ children, onClick, disabled = false, busy = false, kind = 'primary', type = 'button', className, arrow = false }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-btn px-5 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        kind === 'primary' ? 'bg-accent text-white hover:bg-accent-strong' : 'border border-[#d8e1ee] bg-white text-ink hover:bg-accent-wash',
        className,
      )}
    >
      {busy ? 'One moment…' : children}
      {arrow && !busy && <Icon name="arrow" size={16} />}
    </button>
  )
}

/**
 * A choice card — a region, a kind of trip, a yacht.
 *
 * @param {{ image: any, title: string, sub?: string, meta?: import('react').ReactNode, onClick: () => void, label?: string, children?: import('react').ReactNode }} props
 */
export function ChoiceCard({ image, title, sub, meta, onClick, label, children }) {
  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-card border border-[#e3e9f2] bg-white shadow-[0_2px_10px_#1a2b4410] transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_16px_34px_#1a2b4420]">
      <div className="relative aspect-[3/2] overflow-hidden bg-[#dfe8f4]">
        <Photo image={image} className="size-full transition-transform duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="font-display text-[17px] leading-snug font-[600] tracking-[-0.2px]">
          <button type="button" onClick={onClick} className="text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline" aria-label={label}>
            {title}
          </button>
        </h3>
        {sub && <p className="text-[13px] text-muted">{sub}</p>}
        {children}
        {meta && <div className="mt-auto pt-3 text-[13px]">{meta}</div>}
      </div>
    </article>
  )
}

/**
 * The step's heading, with the way back.
 *
 * @param {{ title: string, sub?: string, onBack?: (() => void) | null, backLabel?: string }} props
 */
export function StepHead({ title, sub, onBack, backLabel = 'Back' }) {
  return (
    <div className="mb-6">
      {onBack && (
        <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-accent">
          <Icon name="chevronLeft" size={15} />
          {backLabel}
        </button>
      )}
      <h1 className="font-display text-[clamp(24px,3vw,32px)] leading-tight font-[600] tracking-[-0.8px]">{title}</h1>
      {sub && <p className="mt-1.5 max-w-2xl text-sm text-muted">{sub}</p>}
    </div>
  )
}
