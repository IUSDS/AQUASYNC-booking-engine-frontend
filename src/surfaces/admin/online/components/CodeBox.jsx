import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { cx } from '../../../../lib/cx'
import { useCopy } from './useCopy'

/**
 * Generated code to paste into a website: read-only, monospaced, selected
 * whole on focus, with a copy button under it.
 *
 * @param {{ code: string, label: string, rows?: number, copyLabel?: string, done?: string, compact?: boolean, className?: string }} props
 */
export function CodeBox({ code, label, rows = 4, copyLabel = 'Copy code', done = 'Code copied', compact = false, className }) {
  const copy = useCopy()
  return (
    <div className={cx('grid gap-3', className)}>
      <textarea
        readOnly
        value={code}
        rows={rows}
        aria-label={label}
        spellCheck={false}
        onFocus={(e) => e.currentTarget.select()}
        className={cx(
          'w-full resize-y rounded-xl border border-field-line bg-[#f6f8fc] px-3.5 py-3 font-mono leading-relaxed text-ink focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15',
          compact ? 'text-[11.5px]' : 'text-[12.5px]',
        )}
      />
      <Button variant="primary" size={compact ? 'small' : 'default'} className="justify-self-start" onClick={() => copy(code, done)}>
        <Icon name="copy" size={compact ? 14 : 16} />
        {copyLabel}
      </Button>
    </div>
  )
}
