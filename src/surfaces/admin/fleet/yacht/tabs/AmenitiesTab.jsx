import { Link } from 'react-router-dom'
import { Input } from '../../../../../ui/Field'
import { AMENITY_GROUPS, choosable, isArchived } from '../../../../../domain/fleetSetup'
import { canStore } from '../../../../../api/source'
import { cx } from '../../../../../lib/cx'

/**
 * Amenities (Screen 4): picked from the company's list (Fleet setup), so
 * "Bluetooth audio" is one thing across the fleet and the booking site can
 * filter on it. A picked amenity takes a note, and a quantity where it counts
 * something — "2 paddleboards".
 *
 * An amenity the company has archived stays on the yachts that already list
 * it, but isn't offered to the rest.
 *
 * @param {import('./types').TabProps<import('./types').YachtRecord['amenities']>} props
 */
export function AmenitiesTab({ state, record, draft, setDraft }) {
  const vocabulary = choosable(state.amenityVocabulary, record.amenities.map((a) => a.amenityId))
  const groups = [
    ...AMENITY_GROUPS.map((g) => ({ ...g, items: vocabulary.filter((a) => a.group === g.value) })),
    { value: '', label: canStore('amenityDetails') ? 'Other' : 'On board', items: vocabulary.filter((a) => !AMENITY_GROUPS.some((g) => g.value === a.group)) },
  ].filter((g) => g.items.length)
  const picked = new Map(draft.map((a) => [a.amenityId, a]))

  const toggle = (/** @type {string} */ id, /** @type {boolean} */ on) =>
    setDraft(on ? [...draft, { amenityId: id, quantity: null, note: '' }] : draft.filter((a) => a.amenityId !== id))
  const update = (/** @type {string} */ id, /** @type {Partial<typeof draft[number]>} */ patch) =>
    setDraft(draft.map((a) => (a.amenityId === id ? { ...a, ...patch } : a)))

  if (!vocabulary.length) {
    return (
      <p className="rounded-2xl bg-white/60 px-5 py-8 text-center text-sm text-muted">
        The company’s amenity list is empty.{' '}
        <Link to="/fleet/setup/amenities" className="font-medium text-accent hover:underline">
          Add amenities in Fleet setup
        </Link>{' '}
        — then pick what’s aboard here.
      </p>
    )
  }

  return (
    <>
      <p className="-mt-1 text-xs text-muted" aria-live="polite">
        {draft.length} of {vocabulary.length} listed. Customers can filter yachts by these on the booking site.
      </p>
      {groups.map((group) => (
        <fieldset key={group.value} className="m-0 min-w-0 border-0 p-0">
          <legend className="text-[13px] font-semibold tracking-[0.3px] text-ink-soft">{group.label}</legend>
          <ul className="mt-3 grid grid-cols-2 gap-2.5 max-[900px]:grid-cols-1">
            {group.items.map((a) => {
              const item = picked.get(a.id)
              return (
                <li
                  key={a.id}
                  className={cx(
                    'rounded-xl border px-3.5 py-3 transition-colors',
                    item ? 'border-accent/40 bg-accent-wash/50' : 'border-field-line bg-white/70',
                  )}
                >
                  <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-ink-soft">
                    <input
                      type="checkbox"
                      checked={Boolean(item)}
                      onChange={(e) => toggle(a.id, e.target.checked)}
                      className="size-[18px] shrink-0 accent-accent"
                    />
                    {a.name}
                    {isArchived(a) && <span className="text-xs font-normal text-muted">· archived</span>}
                  </label>
                  {item && (
                    <div className="mt-2.5 grid grid-cols-[76px_minmax(0,1fr)] gap-2 pl-[30px]">
                      <Input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        aria-label={`${a.name} quantity`}
                        value={item.quantity ?? ''}
                        placeholder="Qty"
                        onChange={(e) => update(a.id, { quantity: e.target.value === '' ? null : Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
                        className="py-2"
                      />
                      <Input
                        aria-label={`${a.name} note`}
                        value={item.note}
                        onChange={(e) => update(a.id, { note: e.target.value })}
                        placeholder="Note for customers (optional)"
                        maxLength={255}
                        className="py-2"
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </fieldset>
      ))}
    </>
  )
}
