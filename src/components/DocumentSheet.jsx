import { cx } from '../lib/cx'

/**
 * A document as the guest sees it (PRD Screen 31 "tenant letterhead"): the
 * company's letterhead, the title and version, the sections, and — for a
 * signed copy — the signature block. The same sheet renders a template
 * preview, a signed copy and the dock tablet's signing screen, so what staff
 * preview is what guests sign. Prints on plain paper.
 *
 * @param {{
 *   letterhead: { legalName: string, address: string, phone: string, email: string, website: string, footer: string },
 *   title: string,
 *   version: string,
 *   sections: { heading: string, body: string }[],
 *   compact?: boolean,
 *   children?: import('react').ReactNode,
 *   className?: string,
 * }} props
 */
export function DocumentSheet({ letterhead, title, version, sections, compact = false, children, className }) {
  return (
    <article className={cx('rounded-[20px] border border-line bg-white text-ink print:rounded-none print:border-0', compact ? 'px-5 py-4' : 'px-9 py-8 max-[600px]:px-5 max-[600px]:py-6 print:p-0', className)}>
      <header className={cx('flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink', compact ? 'pb-2' : 'pb-4')}>
        <div>
          <p className={cx('font-display font-semibold tracking-[-0.3px]', compact ? 'text-sm' : 'text-[17px]')}>{letterhead.legalName}</p>
          {!compact && <p className="mt-0.5 text-xs text-muted print:text-black">{letterhead.address}</p>}
        </div>
        {!compact && (
          <p className="text-right text-xs text-muted print:text-black">
            {letterhead.phone} · {letterhead.email}
            <br />
            {letterhead.website}
          </p>
        )}
      </header>
      <h1 className={cx('font-display font-medium tracking-[-0.5px]', compact ? 'mt-3 text-base' : 'mt-6 text-[24px] print:text-[18px]')}>
        {title} <span className="text-sm font-normal text-muted print:text-black">{version}</span>
      </h1>
      <ol className={cx('grid', compact ? 'mt-2 gap-2 text-[13px]' : 'mt-4 gap-4 text-sm print:text-[11px]')}>
        {sections.map((x, i) => (
          <li key={i}>
            <h2 className="font-semibold">
              {i + 1}. {x.heading}
            </h2>
            <p className="mt-1 leading-relaxed whitespace-pre-line text-ink-soft print:text-black">{x.body}</p>
          </li>
        ))}
      </ol>
      {children}
      {!compact && <footer className="mt-8 border-t border-line pt-3 text-[11px] text-muted print:border-black print:text-black">{letterhead.footer}</footer>}
    </article>
  )
}
