import { useState } from 'react'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { EmptyState } from '../../../ui/EmptyState'
import { Field, Input, MoneyInput, Textarea } from '../../../ui/Field'
import { YachtThumb } from '../../../components/YachtThumb'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { CONNECTED } from '../../../api/source'
import { lookup } from '../../../domain/bookings'
import { formatMoney, money, toAmountInput } from '../../../domain/money'
import { departuresFor, matchFleet } from '../../../domain/sales'
import { localTime } from '../../../domain/time'
import { cx } from '../../../lib/cx'
import { tripPrice } from './tripPrice'

/** @typedef {import('../../../domain/sales').Enquiry} Enquiry */
/** @typedef {import('./ProposalBuilderPage').DraftOption} DraftOption */

/**
 * Choose a yacht for the shortlist: the fleet's trips, best match for the
 * brief first, or one from another operator by name.
 *
 * @param {{ e: Enquiry, taken: (string | null)[], onPick: (offeringId: string | null) => void }} props
 */
export function YachtPicker({ e, taken, onPick }) {
  const state = useWorkspace()
  const [q, setQ] = useState('')
  const words = q.trim().toLowerCase()
  const found = matchFleet(state, e, { all: true }).filter((m) => !words || m.offering.name.toLowerCase().includes(words) || m.offering.yacht.marina?.toLowerCase().includes(words))
  return (
    <Panel>
      <PanelHead
        title="Add a yacht"
        sub={e.guests ? `Trips with room for ${e.guests}, best match first.` : 'Best match for what they asked first.'}
        action={
          <Button size="small" onClick={() => onPick(null)}>
            Not in your fleet
          </Button>
        }
      />
      <div className="px-[25px] pt-5 pb-3 max-[600px]:px-5">
        <Field label="Search your fleet">
          <Input type="search" value={q} onChange={(x) => setQ(x.target.value)} placeholder="Yacht, trip or marina" />
        </Field>
      </div>
      {found.length ? (
        <ul>
          {found.slice(0, 30).map(({ offering: o, fits, checks, price }) => (
            <li key={o.id} className="border-t border-line-soft/50">
              <button type="button" onClick={() => onPick(o.id)} className="flex w-full items-center gap-4 px-[25px] py-3.5 text-left transition-colors hover:bg-row-hover max-[600px]:px-5">
                <YachtThumb yacht={lookup(state).yachts.get(o.yachtId)} className="size-14" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{o.yacht.name}</span>
                  <span className="block text-xs text-muted">
                    {o.experience.name}
                    {taken.includes(o.id) ? ' · Already on the shortlist' : ''}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed">
                    <span className="text-status-default-fg">{fits.join(' · ')}</span>
                    {checks.length > 0 && <span className="text-status-warning-fg">{fits.length ? ' · ' : ''}{checks.join(' · ')}</span>}
                  </span>
                </span>
                {price && !CONNECTED && <span className="text-sm tabular-nums">{formatMoney(price)}</span>}
                <Icon name="plus" size={16} className="text-accent" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="ship" title="No yacht matches">
          Try another name, or add one from outside your fleet.
        </EmptyState>
      )}
    </Panel>
  )
}

/**
 * One yacht on the shortlist. Picking an open departure fills the time and
 * asks the booking engine for its price; both can be typed over.
 *
 * @param {{ e: Enquiry, option: DraftOption, first: boolean, last: boolean, onChange: (patch: Partial<DraftOption>) => void, onMove: (by: number) => void, onRemove: () => void }} props
 */
export function YachtEditor({ e, option: o, first, last, onChange, onMove, onRemove }) {
  const state = useWorkspace()
  const [pricing, setPricing] = useState(false)
  const [said, setSaid] = useState(/** @type {{ text: string, bad: boolean } | null} */ (null))
  const slots = o.offering_id && o.trip_date ? departuresFor(state, o.offering_id, o.trip_date) : []

  /** @param {string} time */
  const price = async (time) => {
    if (!o.offering_id || !o.trip_date || !time) return
    setPricing(true)
    setSaid(null)
    const r = await tripPrice({ offeringId: o.offering_id, date: o.trip_date, time, guests: e.guests ?? 2, customerId: e.customer_id })
    setPricing(false)
    if (!r.ok) return setSaid({ text: r.error, bad: true })
    onChange({ price: toAmountInput(money(r.cents)) })
    setSaid({ text: `The booking engine’s price for ${e.guests ?? 2} guests, with fees and taxes.`, bad: false })
  }
  /** @param {keyof DraftOption} key */
  const bind = (key) => ({ value: o[key] ?? '', onChange: (/** @type {import('react').ChangeEvent<any>} */ x) => onChange({ [key]: x.target.value }) })

  return (
    <Panel>
      <PanelHead
        title={o.yacht_name || 'A yacht from outside your fleet'}
        sub={o.offering_id ? 'From your fleet. Its photo is shown to the client.' : 'Shown by name, without a photo.'}
        action={
          <span className="flex shrink-0 gap-1">
            <IconButton label="Move up" icon="chevronLeft" turn disabled={first} onClick={() => onMove(-1)} />
            <IconButton label="Move down" icon="chevronRight" turn disabled={last} onClick={() => onMove(1)} />
            <IconButton label="Remove from the shortlist" icon="trash" onClick={onRemove} />
          </span>
        }
      />
      <PanelBody className="grid gap-4">
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          {!o.offering_id && (
            <Field label="Yacht" required>
              <Input {...bind('yacht_name')} maxLength={160} />
            </Field>
          )}
          <Field label="Trip">
            <Input {...bind('trip_name')} maxLength={160} />
          </Field>
          <Field label="Date">
            <Input type="date" min={state.workspace.today} {...bind('trip_date')} />
          </Field>
        </div>
        {o.offering_id && o.trip_date && (
          <div>
            <p className="mb-2 text-[13px] font-medium text-ink-soft">Open departures that day</p>
            {slots.length ? (
              <div className="flex flex-wrap gap-2">
                {slots.map((v) => {
                  const time = localTime(v.slot.starts_at, v.slot.timezone)
                  return (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={o.trip_time === time}
                      onClick={() => {
                        onChange({ trip_time: time, duration: String(v.minutes / 60) })
                        void price(time)
                      }}
                      className={cx('rounded-full border px-3.5 py-2 text-[13px] font-medium', o.trip_time === time ? 'border-accent bg-accent-wash text-tab-selected-fg' : 'border-field-line bg-white/80 hover:bg-white')}
                    >
                      {v.timeLabel}
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="text-[13px] text-status-warning-fg">None on the calendar. Check the yacht is free before you offer it.</p>
            )}
          </div>
        )}
        <div className="grid grid-cols-3 gap-4 max-[600px]:grid-cols-1">
          <Field label="Boards at">
            <Input type="time" {...bind('trip_time')} />
          </Field>
          <Field label="Hours">
            <Input inputMode="decimal" {...bind('duration')} maxLength={6} />
          </Field>
          <Field label="Room for">
            <Input inputMode="numeric" {...bind('max_guests')} maxLength={4} />
          </Field>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Price" required className="w-[220px] max-[600px]:w-full">
            <MoneyInput
              currency={e.currency.toUpperCase()}
              value={o.price}
              onChange={(x) => {
                setSaid(null)
                onChange({ price: x.target.value })
              }}
            />
          </Field>
          {o.offering_id && (
            <Button disabled={pricing || !o.trip_date || !o.trip_time} onClick={() => price(o.trip_time)}>
              {pricing ? 'Pricing…' : 'Use booking engine price'}
            </Button>
          )}
        </div>
        {said && (
          <p role="status" className={cx('-mt-2 text-xs', said.bad ? 'text-status-critical-fg' : 'text-muted')}>
            {said.text}
          </p>
        )}
        <Field label="Why this yacht" hint="The client reads this.">
          <Textarea {...bind('client_note')} maxLength={2000} />
        </Field>
        <Field label="Included" hint="One per line.">
          <Textarea {...bind('includes')} placeholder={'Captain and mate\nFuel'} />
        </Field>
        <Field label="Private note" hint="Only your team sees this.">
          <Textarea rows={2} {...bind('private_note')} maxLength={2000} />
        </Field>
      </PanelBody>
    </Panel>
  )
}

/** @param {{ label: string, icon: import('../../../ui/Icon').IconName, turn?: boolean, disabled?: boolean, onClick: () => void }} props */
function IconButton({ label, icon, turn = false, disabled = false, onClick }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-accent-wash disabled:opacity-35">
      <Icon name={icon} size={16} className={turn ? 'rotate-90' : undefined} />
    </button>
  )
}
