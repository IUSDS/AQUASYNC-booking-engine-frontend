import { Icon } from '../ui/Icon'
import { formatMoney, money } from '../domain/money'
import { formatCalendarDate, formatClock, formatDuration } from '../domain/time'
import { cx } from '../lib/cx'

/**
 * A proposal as the client reads it — on their private page, and in the
 * builder's preview, so staff check exactly what will be seen. It's given the
 * client's view only, which has no private notes to leak.
 *
 * @typedef {{
 *   id: string, yacht_name: string, trip_name: string | null, trip_date: string | null, trip_time: string | null, duration_minutes: number | null,
 *   max_guests: number | null, price_cents: number | null, includes: string[], note: string | null, has_photo: boolean,
 * }} ClientOption
 * @typedef {{
 *   title: string, intro: string | null, terms: string | null, status: string, expired: boolean, currency: string, valid_until: string | null,
 *   itinerary: { time: string | null, title: string, detail: string | null }[], client_name: string, guests: number | null,
 *   contact: { name: string | null, email: string | null, phone: string | null }, approved_option_id: string | null, options: ClientOption[],
 * }} ClientProposal
 *
 * @param {{
 *   proposal: ClientProposal,
 *   photo: (option: ClientOption) => import('react').ReactNode,
 *   action?: (option: ClientOption) => import('react').ReactNode,
 *   children?: import('react').ReactNode,
 * }} props `action`: the button under each yacht. `children`: what follows the title — how it was answered.
 */
export function ProposalDocument({ proposal: p, photo, action, children }) {
  const { contact } = p
  const many = p.options.length > 1
  const timed = p.itinerary.some((x) => x.time)
  return (
    <article className="mx-auto max-w-[980px] text-ink">
      <header className="pt-4 pb-8 max-[600px]:pb-6">
        <p className="text-sm text-muted">
          For {p.client_name}
          {p.guests ? `, party of ${p.guests}` : ''}
        </p>
        <h1 className="mt-2 font-display text-[clamp(30px,5vw,50px)] leading-[1.1] font-[500] tracking-[-0.035em] text-balance">{p.title}</h1>
        {children}
        {p.intro && <p className="mt-5 max-w-[62ch] text-[16px] leading-[1.65] whitespace-pre-line text-ink-soft">{p.intro}</p>}
      </header>

      <section aria-label="Yachts" className="grid gap-5">
        {p.options.map((o) => {
          const chosen = p.approved_option_id === o.id
          const facts = [
            o.trip_date && { label: 'Date', value: formatCalendarDate(o.trip_date, 'weekday') },
            o.trip_time && { label: 'Boards', value: formatClock(o.trip_time) },
            o.duration_minutes && { label: 'On the water', value: formatDuration(o.duration_minutes) },
            o.max_guests && { label: 'Room for', value: `${o.max_guests} guests` },
          ].filter((x) => x !== null && typeof x === 'object')
          return (
            <section
              key={o.id}
              aria-label={o.yacht_name}
              className={cx(
                'grid overflow-hidden rounded-card bg-white max-[760px]:grid-cols-1',
                o.has_photo && 'grid-cols-[minmax(0,5fr)_minmax(0,6fr)]',
                chosen && 'ring-3 ring-accent',
                p.approved_option_id && !chosen && 'opacity-60',
              )}
            >
              {o.has_photo && <div className="relative min-h-[300px] bg-[#d9e4f3] max-[760px]:aspect-[3/2] max-[760px]:min-h-0">{photo(o)}</div>}
              <div className="flex flex-col p-7 max-[600px]:p-5">
                {chosen && (
                  <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-accent">
                    <Icon name="check" size={15} />
                    The yacht you chose
                  </p>
                )}
                <h2 className="font-display text-[26px] leading-tight font-[550] tracking-[-0.7px]">{o.yacht_name || 'Unnamed yacht'}</h2>
                {o.trip_name && <p className="mt-1 text-sm text-muted">{o.trip_name}</p>}
                {o.note && <p className="mt-4 text-[15px] leading-relaxed whitespace-pre-line text-ink-soft">{o.note}</p>}
                {facts.length > 0 && (
                  <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4">
                    {facts.map((f) => (
                      <div key={f.label}>
                        <dt className="text-xs text-muted">{f.label}</dt>
                        <dd className="mt-0.5 text-sm font-medium">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {o.includes.length > 0 && (
                  <ul aria-label="Included" className="mt-4 grid gap-1.5 text-sm text-ink-soft">
                    {o.includes.map((x) => (
                      <li key={x} className="flex gap-2">
                        <Icon name="check" size={14} className="mt-[3px] shrink-0 text-accent" />
                        {x}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-6">
                  <p className="font-display text-[26px] leading-none font-[550] tracking-[-0.8px] tabular-nums">{o.price_cents === null ? 'Price to set' : formatMoney(money(o.price_cents, p.currency), { cents: o.price_cents % 100 !== 0 })}</p>
                  {action?.(o)}
                </div>
              </div>
            </section>
          )
        })}
      </section>

      {p.itinerary.length > 0 && (
        <section className="mt-10" aria-labelledby="proposal-day">
          <h2 id="proposal-day" className="font-display text-[22px] font-[550] tracking-[-0.5px]">
            How the day goes
          </h2>
          <ol className="mt-4 rounded-card bg-white px-7 py-2 max-[600px]:px-5">
            {p.itinerary.map((x, i) => (
              <li key={i} className={cx('grid gap-4 border-b border-line py-4 last:border-0', timed && 'grid-cols-[110px_minmax(0,1fr)] max-[600px]:grid-cols-[80px_minmax(0,1fr)]')}>
                {timed && <span className="text-sm text-muted tabular-nums">{x.time}</span>}
                <div>
                  <h3 className="text-[15px] font-medium">{x.title}</h3>
                  {x.detail && <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-muted">{x.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {(p.terms || p.valid_until || contact.name || contact.email || contact.phone) && (
        <footer className="mt-10 grid grid-cols-2 gap-8 border-t border-hairline pt-7 pb-4 text-sm leading-relaxed max-[760px]:grid-cols-1">
          <div>
            {p.valid_until && p.status === 'sent' && !p.expired && (
              <p className="mb-3 font-medium">
                {many ? 'These prices are' : 'This price is'} good until {formatCalendarDate(p.valid_until, 'long')}.
              </p>
            )}
            {p.terms && <p className="whitespace-pre-line text-muted">{p.terms}</p>}
          </div>
          {(contact.name || contact.email || contact.phone) && (
            <div>
              <h2 className="font-medium">Questions?{contact.name ? ` Ask ${contact.name}.` : ''}</h2>
              {contact.email && (
                <a href={`mailto:${contact.email}`} className="mt-1 block w-fit text-accent hover:underline">
                  {contact.email}
                </a>
              )}
              {contact.phone && (
                <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="mt-1 block w-fit text-accent hover:underline">
                  {contact.phone}
                </a>
              )}
            </div>
          )}
        </footer>
      )}
    </article>
  )
}
