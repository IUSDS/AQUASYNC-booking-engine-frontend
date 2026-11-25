import { YachtPhoto } from '../../components/YachtPhoto'
import { Icon } from '../../ui/Icon'
import { BASIS, durationLabel } from '../../domain/experiences'
import { describeDeposit } from '../../domain/policy'
import { formatMoney } from '../../domain/money'
import { cx } from '../../lib/cx'
import { PartyPicker } from './parts'
import { partySize } from './checkout'

/**
 * What to book (PRD §8.2 Screen 2): the experience, the yacht and who's
 * coming. A yacht too small for the party stays on the list, saying so,
 * rather than vanishing. No technical vessel data here — that's one click
 * away in the yacht's details.
 *
 * @param {{
 *   catalog: ReturnType<typeof import('./checkout').onlineCatalog>,
 *   draft: import('./checkout').CheckoutDraft,
 *   onChange: (patch: Partial<import('./checkout').CheckoutDraft>) => void,
 *   onExplore: () => void,
 *   onContinue: () => void,
 *   error: string | null,
 * }} props
 */
export function Planner({ catalog, draft, onChange, onExplore, onContinue, error }) {
  const index = Math.max(0, catalog.findIndex((c) => c.experience.id === draft.experienceId))
  const entry = catalog[index]
  const x = entry.experience
  const chosen = entry.yachts.find((y) => y.yacht.id === draft.yachtId) ?? entry.yachts[0]
  const guests = partySize(draft.party)
  const scene = x.media.find((m) => m.hero) ?? x.media[0] ?? chosen.yacht.hero
  const most = Math.max(...entry.yachts.map((y) => y.offering.capacity.value))
  const basis = BASIS[/** @type {keyof typeof BASIS} */ (x.basis)]?.suffix.replace('per ', '') ?? 'charter'

  const pickExperience = (/** @type {string} */ id) => {
    const next = catalog.find((c) => c.experience.id === id)
    if (!next) return
    const keep = next.yachts.some((y) => y.yacht.id === draft.yachtId)
    onChange({ experienceId: id, yachtId: keep ? draft.yachtId : next.yachts[0].yacht.id, slotId: '', date: '' })
  }

  return (
    <>
      <div className="mx-auto mb-7 max-w-[720px] text-center">
        <p className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Your next great day</p>
        <h1 className="mt-3 font-display text-[44px] leading-[1.05] font-medium tracking-[-2px] max-[600px]:text-[32px] max-[600px]:tracking-[-1.2px]">
          A few details. A whole new feeling.
        </h1>
        <p className="mt-3 text-[15px] text-muted">Choose your trip and your yacht — we’ll show every departure that fits.</p>
      </div>

      <section className="mx-auto grid max-w-[1100px] grid-cols-[minmax(0,0.95fr)_minmax(0,1.1fr)] gap-1.5 rounded-[30px] bg-white p-1.5 shadow-[0_30px_80px_#2846702b] max-[900px]:grid-cols-1">
        <div className="relative isolate flex min-h-[520px] flex-col justify-end overflow-hidden rounded-[24px] bg-[#1d3a5c] p-8 pt-20 text-white max-[900px]:min-h-[380px] max-[600px]:min-h-[340px] max-[600px]:p-6 max-[600px]:pt-[72px]">
          <span className="absolute inset-0 -z-20">
            {/* The panel is far taller than 3:2, so the photo is drawn much wider than it — size for that. */}
            <YachtPhoto photo={scene} sizes="(max-width: 900px) 100vw, 1400px" alt="" eager large />
          </span>
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-[#0c2340f0] via-[#0c234060] to-transparent" />
          {chosen.yacht.regionName && (
            <span className="absolute top-6 left-6 rounded-full border border-white/45 bg-white/10 px-3.5 py-1.5 text-[10px] font-medium tracking-[0.14em] uppercase backdrop-blur-sm">
              {chosen.yacht.regionName}
            </span>
          )}
          <p className="text-[11px] tracking-[0.18em] text-white/80 uppercase">
            {String(index + 1).padStart(2, '0')} / Your experience
          </p>
          <h2 className="mt-3 font-display text-[38px] leading-[1.08] font-medium tracking-[-1.5px] max-[600px]:text-[30px]">{x.name}</h2>
          <p className="mt-3 max-w-[440px] text-[15px] leading-relaxed text-white/88 max-[600px]:line-clamp-4">{x.description || x.summary}</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-white/40 px-3 py-1.5">{durationLabel(x)} on the water</span>
            <span className="rounded-full border border-white/40 px-3 py-1.5">{x.mode === 'shared' ? 'Shared trip · per seat' : 'Private charter · the whole yacht'}</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col p-7 max-[600px]:p-5">
          <p className="text-xs font-medium tracking-[0.16em] text-muted uppercase">Let’s plan your trip</p>
          <h2 className="mt-3 font-display text-[24px] font-[550] tracking-[-0.5px]">What feels like you?</h2>

          <div role="radiogroup" aria-label="Experience" className="mt-4 grid grid-cols-2 gap-2">
            {catalog.map((c, i) => {
              const on = c.experience.id === x.id
              return (
                <button
                  key={c.experience.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pickExperience(c.experience.id)}
                  className={cx('rounded-2xl px-4 py-3 text-left transition-colors', on ? 'bg-deep text-white' : 'bg-[#f1f5fa] text-ink-soft hover:bg-accent-wash')}
                >
                  <span className={cx('block text-[10px] tabular-nums', on ? 'text-white/70' : 'text-faint')}>{String(i + 1).padStart(2, '0')}</span>
                  <span className="mt-1 block text-[13px] font-medium">{c.experience.name}</span>
                  <span className={cx('mt-0.5 block text-[11px]', on ? 'text-white/70' : 'text-muted')}>
                    {durationLabel(c.experience)} · {c.experience.mode === 'shared' ? 'per seat' : 'private'}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-6 flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold">Choose your yacht</h3>
            <span className="text-xs text-muted">
              {entry.yachts.length} {entry.yachts.length === 1 ? 'option' : 'options'}
            </span>
          </div>
          <div role="radiogroup" aria-label="Yacht" className="mt-2.5 grid gap-2">
            {entry.yachts.map(({ yacht, offering }) => {
              const on = yacht.id === chosen.yacht.id
              const fits = guests <= offering.capacity.value
              return (
                <button
                  key={yacht.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!fits}
                  onClick={() => onChange({ yachtId: yacht.id, slotId: '', date: '' })}
                  className={cx(
                    'flex items-center gap-3.5 rounded-2xl border p-2.5 pr-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                    on ? 'border-accent bg-accent-wash/60' : 'border-line bg-white hover:border-accent/50',
                  )}
                >
                  <span className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-xl">
                    <YachtPhoto photo={yacht.hero} sizes="52px" alt="" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{yacht.name}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {yacht.subtitle} · {fits ? `up to ${offering.capacity.value} guests` : `takes up to ${offering.capacity.value} — fewer than your party`}
                    </span>
                  </span>
                  <span aria-hidden="true" className={cx('grid size-5 shrink-0 place-items-center rounded-full border-2', on ? 'border-accent' : 'border-hairline')}>
                    {on && <span className="size-2 rounded-full bg-accent" />}
                  </span>
                </button>
              )
            })}
          </div>
          <button type="button" onClick={onExplore} className="mt-2.5 inline-flex items-start gap-1.5 self-start text-left text-[13px] font-medium text-accent hover:underline">
            <Icon name="image" size={15} className="mt-px" />
            {chosen.yacht.name}: photos, features and guest guidelines
          </button>

          <h3 className="mt-6 text-sm font-semibold">Who’s coming?</h3>
          <div className="mt-3">
            <PartyPicker party={draft.party} max={most} onChange={(party) => onChange({ party })} />
          </div>

          {error && (
            <p role="alert" className="mt-5 rounded-2xl bg-status-warning-bg px-4 py-3 text-[13px] text-status-warning-fg">
              {error}
            </p>
          )}

          <div className="mt-auto flex flex-wrap items-end justify-between gap-4 border-t border-line pt-5 max-[600px]:mt-6">
            <div>
              <p className="text-xs text-muted">From / {basis}</p>
              <p className="font-display text-[34px] leading-tight font-medium tracking-[-1px] tabular-nums">{chosen.offering.price.amount ? formatMoney(chosen.offering.price.amount) : '—'}</p>
              <p className="text-[11px] text-muted">Fees and tax shown before you pay</p>
            </div>
            <button
              type="button"
              onClick={onContinue}
              disabled={guests > chosen.offering.capacity.value}
              className="inline-flex items-center justify-center gap-2 rounded-btn bg-accent px-6 py-3.5 text-[15px] font-medium text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 max-[600px]:w-full"
            >
              Choose departure
              <Icon name="arrow" size={17} />
            </button>
          </div>
          {chosen.offering.terms.deposit.policy && <p className="mt-3 text-center text-xs text-muted">{describeDeposit(chosen.offering.terms.deposit.policy)}</p>}
        </div>
      </section>
    </>
  )
}
