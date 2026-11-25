import { useState } from 'react'
import { Icon } from '../../../ui/Icon'
import { cx } from '../../../lib/cx'
import { useRemote } from './widgetApi'
import { cash, fromPrice } from './format'
import { Action, ChoiceCard, Loading, Photo, Problem, StepHead } from './ui'

/**
 * The first half of a widget (Phase 1): where, what kind of day, which yacht,
 * and that yacht's page. A step with one choice moves on by itself — a
 * widget for one region never asks for it.
 *
 * @typedef {import('../../../api/widgetPublic').WidgetApi} WidgetApi
 */

/**
 * Step 1: the regions with something to book.
 *
 * @param {{ api: WidgetApi, defaultRegionId: string | null, onPick: (region: { id: string, name: string }, auto: boolean) => void }} props
 */
export function RegionsStep({ api, defaultRegionId, onPick }) {
  const regions = useRemote('regions', () => api.regions(), (r) => {
    if (!r.ok) return
    const list = r.data.regions ?? []
    const chosen = list.find((/** @type {any} */ x) => x.id === defaultRegionId) ?? (list.length === 1 ? list[0] : null)
    if (chosen) onPick({ id: chosen.id, name: chosen.name }, true)
  })
  if (regions.loading) return <Loading />
  if (regions.error) return <Problem error={regions.error} onRetry={regions.reload} />
  const list = regions.data?.regions ?? []
  return (
    <>
      <StepHead title="Where would you like to sail?" sub="Choose a region to see what you can book there." />
      {list.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-4">
          {list.map((/** @type {any} */ r) => (
            <ChoiceCard
              key={r.id}
              image={r.image}
              title={r.name}
              sub={`${r.offering_count} trip${r.offering_count === 1 ? '' : 's'} · ${r.category_count} kind${r.category_count === 1 ? '' : 's'} of day`}
              onClick={() => onPick({ id: r.id, name: r.name }, false)}
            />
          ))}
        </div>
      ) : (
        <Nothing />
      )}
    </>
  )
}

/**
 * Step 2: the kinds of trip on offer in the region.
 *
 * @param {{ api: WidgetApi, region: { id: string, name: string }, onBack: (() => void) | null, onPick: (category: { key: string, label: string }, auto: boolean) => void }} props
 */
export function CategoriesStep({ api, region, onBack, onPick }) {
  const categories = useRemote(`categories:${region.id}`, () => api.categories(region.id), (r) => {
    if (r.ok && r.data.categories?.length === 1) onPick({ key: r.data.categories[0].key, label: r.data.categories[0].label }, true)
  })
  if (categories.loading) return <Loading />
  if (categories.error) return <Problem error={categories.error} onRetry={categories.reload} />
  const list = categories.data?.categories ?? []
  return (
    <>
      <StepHead title={`What kind of day in ${region.name}?`} sub="Pick the kind of trip — you’ll see every yacht that runs it." onBack={onBack} />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(240px,100%),1fr))] gap-4">
        {list.map((/** @type {any} */ c) => (
          <ChoiceCard key={c.key} image={c.image} title={c.label} sub={`${c.offering_count} trip${c.offering_count === 1 ? '' : 's'}`} onClick={() => onPick({ key: c.key, label: c.label }, false)} />
        ))}
      </div>
    </>
  )
}

const PAGE = 24

/**
 * Step 3: the yachts that run it, as cards — picture, title, a line about
 * it, length, guests and the price it starts from.
 *
 * @param {{
 *   api: WidgetApi,
 *   region: { id: string, name: string } | null,
 *   category: { key: string, label: string } | null,
 *   columns: number,
 *   calendarFirst: boolean,
 *   onBack: (() => void) | null,
 *   onPick: (offeringId: string) => void,
 *   onOnly: (offeringId: string) => void,
 * }} props
 */
export function OfferingsStep({ api, region, category, columns, calendarFirst, onBack, onPick, onOnly }) {
  const [shown, setShown] = useState(PAGE)
  const query = { regionId: region?.id ?? null, category: category?.key ?? null }
  // One read of up to the API's most (100); the rest of a long list shows a page at a time.
  const offerings = useRemote(`offerings:${query.regionId}:${query.category}`, () => api.offerings({ ...query, limit: 100, offset: 0 }), (r) => {
    if (r.ok && calendarFirst && r.data.total === 1) onOnly(r.data.offerings[0].offering_id)
  })
  if (offerings.loading) return <Loading />
  if (offerings.error) return <Problem error={offerings.error} onRetry={offerings.reload} />
  const all = offerings.data?.offerings ?? []
  const list = all.slice(0, shown)
  const total = offerings.data?.total ?? 0
  return (
    <>
      <StepHead
        title={category ? category.label : 'Choose your trip'}
        sub={region ? `${total} trip${total === 1 ? '' : 's'} from ${region.name}.` : `${total} trip${total === 1 ? '' : 's'} to choose from.`}
        onBack={onBack}
      />
      {list.length ? (
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${columns >= 4 ? 220 : columns === 3 ? 260 : 320}px, 100%), 1fr))` }}>
          {list.map((/** @type {any} */ o) => (
            <ChoiceCard
              key={o.offering_id}
              image={o.image}
              title={o.title}
              sub={o.subtitle}
              label={`${calendarFirst ? 'Check dates for' : 'See'} ${o.title} on ${o.subtitle}`}
              onClick={() => onPick(o.offering_id)}
              meta={
                <span className="flex flex-wrap items-end justify-between gap-2">
                  <span className="text-muted">
                    {o.duration_label} · up to {o.capacity.max_party_size} guests
                  </span>
                  {fromPrice(o.starting_price) && <span className="font-semibold text-ink">{fromPrice(o.starting_price)}</span>}
                </span>
              }
            >
              {o.description && <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-ink-soft">{o.description}</p>}
              <span className="mt-2 inline-flex w-fit rounded-full bg-accent-wash px-2.5 py-1 text-[11px] font-medium text-accent-strong">{o.category.label}</span>
            </ChoiceCard>
          ))}
        </div>
      ) : (
        <Nothing />
      )}
      {all.length > list.length && (
        <div className="mt-6 text-center">
          <Action kind="quiet" onClick={() => setShown((n) => n + PAGE)}>
            Show more trips
          </Action>
        </div>
      )}
    </>
  )
}

/**
 * Step 4: one yacht's page — the photos, what the day is, how long and for
 * how many, where to meet, the yacht itself and the extras on offer.
 *
 * @param {{ api: WidgetApi, offeringId: string, onBack: (() => void) | null, onBook: () => void }} props
 */
export function DetailsStep({ api, offeringId, onBack, onBook }) {
  const offering = useRemote(`offering:${offeringId}`, () => api.offering(offeringId))
  const [photo, setPhoto] = useState(0)
  if (offering.loading) return <Loading />
  if (offering.error) return <Problem error={offering.error} onRetry={offering.reload} />
  const o = offering.data
  const gallery = o.gallery ?? []
  const shownPhoto = gallery[photo] ?? o.cover ?? null
  const spec = o.yacht?.specifications ?? {}
  const facts = [
    ['Length', o.durations?.length > 1 ? o.durations.map((/** @type {any} */ d) => d.duration_label).join(' or ') : o.duration_label],
    ['Guests', o.capacity.min_party_size > 1 ? `${o.capacity.min_party_size} to ${o.capacity.max_party_size}` : `Up to ${o.capacity.max_party_size}`],
    ['The yacht', o.charter_mode === 'shared' ? 'Shared with other guests' : 'Yours alone'],
    ['Meet at', o.meeting_point?.name],
  ].filter(([, v]) => v)
  const specLine = [spec.length_ft && `${spec.length_ft} ft`, [spec.builder, spec.model].filter(Boolean).join(' '), spec.year_built && `built ${spec.year_built}`, spec.cabins && `${spec.cabins} cabins`, spec.heads && `${spec.heads} heads`].filter(Boolean).join(' · ')

  return (
    <>
      <StepHead title={o.title} sub={[o.subtitle, o.category?.label].filter(Boolean).join(' · ')} onBack={onBack} />
      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(280px,0.9fr)] gap-6 max-[860px]:grid-cols-1">
        <div className="min-w-0">
          <div className="overflow-hidden rounded-card bg-[#dfe8f4]">
            <Photo image={shownPhoto ? { url: shownPhoto.url, alt_text: shownPhoto.alt_text } : null} className="aspect-[3/2] w-full" eager />
          </div>
          {gallery.length > 1 && (
            <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Photos">
              {gallery.map((/** @type {any} */ g, /** @type {number} */ i) => (
                <button key={g.id} type="button" aria-pressed={i === photo} aria-label={g.alt_text || `Photo ${i + 1}`} onClick={() => setPhoto(i)} className={cx('h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2', i === photo ? 'border-accent' : 'border-transparent opacity-80 hover:opacity-100')}>
                  <Photo image={{ url: g.url, alt_text: '' }} className="size-full" />
                </button>
              ))}
            </div>
          )}
          {o.description && <p className="mt-5 text-[15px] leading-relaxed text-ink-soft">{o.description}</p>}

          <section className="mt-6" aria-labelledby="yacht-heading">
            <h2 id="yacht-heading" className="text-[15px] font-semibold">
              {o.yacht?.name}
              {o.yacht?.category && <span className="font-normal text-muted"> · {o.yacht.category}</span>}
            </h2>
            {specLine && <p className="mt-1 text-[13px] text-muted">{specLine}</p>}
            {o.yacht?.amenities?.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="On board">
                {o.yacht.amenities.map((/** @type {any} */ a) => (
                  <li key={a.name} className="rounded-full bg-[#eef3f9] px-2.5 py-1 text-xs text-ink-soft">
                    {a.quantity ? `${a.quantity} × ` : ''}
                    {a.name}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {o.add_ons?.length > 0 && (
            <section className="mt-6" aria-labelledby="extras-heading">
              <h2 id="extras-heading" className="text-[15px] font-semibold">
                Extras you can add
              </h2>
              <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-white">
                {o.add_ons.map((/** @type {any} */ a) => (
                  <li key={a.add_on_id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">{a.name}</span>
                      {a.is_required && <span className="ml-2 text-xs text-muted">Included</span>}
                      {a.description && <span className="block text-xs text-muted">{a.description}</span>}
                    </span>
                    <span className="shrink-0 text-muted">
                      {cash(a.price_cents, a.currency)}
                      {a.per_guest ? ' per guest' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="h-fit rounded-card border border-[#e3e9f2] bg-white p-5 shadow-[0_18px_50px_#2846701a] min-[861px]:sticky min-[861px]:top-4">
          {fromPrice(o.starting_price) && (
            <p className="text-sm text-muted">
              <span className="block font-display text-[26px] font-[600] tracking-[-0.6px] text-ink">{cash(o.starting_price.amount_cents, o.starting_price.currency)}</span>
              per {o.starting_price.per}, before taxes, fees and extras
            </p>
          )}
          <dl className="mt-4 grid gap-2.5 text-sm">
            {facts.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {o.pickup_locations?.length > 0 && (
            <p className="mt-3 text-xs text-muted">
              Pickup from {o.pickup_locations.length} point{o.pickup_locations.length === 1 ? '' : 's'}, chosen when you book.
            </p>
          )}
          {o.season?.starts_on && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
              <Icon name="calendar" size={13} />
              Runs {o.season.starts_on} to {o.season.ends_on}
            </p>
          )}
          <Action className="mt-5 w-full" onClick={onBook} arrow>
            Check availability
          </Action>
        </aside>
      </div>
    </>
  )
}

function Nothing() {
  return <p className="rounded-card bg-white/80 px-6 py-14 text-center text-sm text-muted">Nothing can be booked here right now — please check back soon.</p>
}
