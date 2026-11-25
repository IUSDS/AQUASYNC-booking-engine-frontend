import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { ChoiceCards, Field, Input, Textarea } from '../../../../ui/Field'
import { canStore } from '../../../../api/source'
import { Notice } from '../../../../ui/Notice'
import { Icon } from '../../../../ui/Icon'
import { addDays } from '../../../../domain/time'
import { cardLabel, rangeDays, SEASON_LAYERS, SEASON_TONES, seasonProblem, seasonUsage } from '../../../../domain/rates'
import { saveSeason } from '../../../../api/seasons'
import { cx } from '../../../../lib/cx'

/**
 * Add or edit a season: its name, whether it's a base season or a special
 * period on top, its colour on the timeline, and its date ranges — one per
 * stretch of the year. Overlaps are refused as they're typed, in words.
 *
 * Moving a season's dates re-prices departures not yet booked on every card
 * that prices by it, so the dialog names those cards.
 *
 * Connected, a season is one range with a priority and an optional code —
 * the booking service keeps no colour or note.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   season: import('../../../../domain/rates').Season | null,
 *   onClose: () => void,
 *   onDone: (message: string) => void,
 * }} props
 */
export function SeasonDialog({ state, season, onClose, onDone }) {
  const year = Number(state.workspace.today.slice(0, 4)) + 1
  const [name, setName] = useState(season?.name ?? '')
  const [layer, setLayer] = useState(/** @type {'base'|'overlay'} */ (season?.layer ?? 'overlay'))
  const [tone, setTone] = useState(season?.tone ?? 'coral')
  const [ranges, setRanges] = useState(() => season?.ranges.map((r) => ({ ...r })) ?? [{ from: `${year}-01-01`, to: `${year}-01-07` }])
  const [note, setNote] = useState(season?.note ?? '')
  const [code, setCode] = useState(season?.code ?? '')
  const [priority, setPriority] = useState(String(season?.priority ?? 0))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const [openedAt] = useState(season?.updatedAt ?? null)
  const layered = canStore('seasonDetails')
  // Connected, the API layers by priority; the layer is read from it.
  const rank = layered ? null : priority.trim() === '' ? NaN : Number(priority)
  const kind = layered ? layer : (rank ?? 0) > 0 ? 'overlay' : 'base'

  const problem = seasonProblem(state.seasons, { id: season?.id ?? '__new__', name, code, layer: kind, priority: rank, status: season?.status ?? 'active', ranges })
  const usage = season ? seasonUsage(state.rateCards, season.id) : []
  const moved = season && JSON.stringify(season.ranges) !== JSON.stringify([...ranges].sort((a, b) => a.from.localeCompare(b.from)))

  const setRange = (/** @type {number} */ i, /** @type {Partial<{ from: string, to: string }>} */ patch) => {
    setRanges(ranges.map((r, j) => (j === i ? { ...r, ...patch } : r)))
    setError(null)
  }
  const addRange = () => {
    // The usual next range is the same stretch a year later.
    const last = [...ranges].sort((a, b) => a.from.localeCompare(b.from)).at(-1)
    const next = last ? { from: addDays(last.from, 365), to: addDays(last.to, 365) } : { from: `${year}-01-01`, to: `${year}-01-07` }
    setRanges([...ranges, next])
  }

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveSeason(season?.id ?? null, { name, code, layer: kind, priority: rank, tone, ranges, note }, openedAt)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone(season ? `${name.trim()} saved` : `${name.trim()} added`)
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      title={season ? `Edit ${season.name}` : 'Add a season'}
      description="Named dates the whole catalog shares. Rate-card rules price by them."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="season" disabled={Boolean(problem) || busy}>
            {season ? 'Save season' : 'Add season'}
          </Button>
        </>
      }
    >
      <form id="season" onSubmit={submit} className="grid gap-5">
        <Field label="Name" required hint="As operators say it — “Spring break”, “Snook season”.">
          <Input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
          />
        </Field>
        {layered ? (
          <ChoiceCards
            legend="Kind"
            name="layer"
            columns={2}
            value={layer}
            onChange={(v) => setLayer(/** @type {'base'|'overlay'} */ (v))}
            options={Object.entries(SEASON_LAYERS).map(([value, l]) => ({ value, label: l.label, description: l.description }))}
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
            <Field label="Priority" required hint="Where two seasons cover a day, the higher wins. 0 for a base season; holidays above it.">
              <Input
                type="number"
                inputMode="numeric"
                step={1}
                value={priority}
                onChange={(e) => {
                  setPriority(e.target.value)
                  setError(null)
                }}
              />
            </Field>
            <Field label="Code" hint="Optional — a short reference, unique to this season.">
              <Input
                value={code}
                maxLength={64}
                onChange={(e) => {
                  setCode(e.target.value)
                  setError(null)
                }}
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. SUMMER27"
              />
            </Field>
          </div>
        )}
        {layered && (
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2 text-[13px] font-medium text-ink-soft">Colour on the timeline</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(SEASON_TONES).map(([key, t]) => (
                <label key={key} className={cx('flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs', tone === key ? 'border-accent ring-2 ring-accent/15' : 'border-field-line bg-white/70')}>
                  <input type="radio" name="tone" value={key} checked={tone === key} onChange={() => setTone(key)} className="sr-only" />
                  <span aria-hidden="true" className={cx('size-3.5 rounded-full', t.bar)} />
                  {t.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="m-0 grid gap-2.5 border-0 p-0">
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">Dates</legend>
          {ranges.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 max-[600px]:grid-cols-[1fr_1fr]">
              <Field label="From">
                <Input type="date" value={r.from} onChange={(e) => setRange(i, { from: e.target.value })} />
              </Field>
              <Field label="To" hint={r.from && r.to && r.to >= r.from ? `${rangeDays(r)} days` : undefined}>
                <Input type="date" value={r.to} min={r.from} onChange={(e) => setRange(i, { to: e.target.value })} />
              </Field>
              {layered && (
                <Button size="small" className="mb-1" disabled={ranges.length === 1} onClick={() => setRanges(ranges.filter((_, j) => j !== i))} aria-label="Remove these dates">
                  Remove
                </Button>
              )}
            </div>
          ))}
          {layered && (
            <div>
              <Button size="small" onClick={addRange}>
                <Icon name="plus" size={14} />
                Add dates
              </Button>
            </div>
          )}
        </fieldset>

        {layered && (
          <Field label="Note" hint="Optional — what it’s for.">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}

        {moved && usage.length > 0 && (
          <Notice tone="warning" title="Moving these dates changes future prices">
            {usage.map((u) => cardLabel(u.card)).join(', ')} price{usage.length === 1 ? 's' : ''} by {season?.name}. Departures not yet booked follow the new dates; bookings already made keep their prices.
          </Notice>
        )}
        {(error ?? problem) && <Notice tone={error ? 'critical' : 'warning'}>{error ?? problem}</Notice>}
      </form>
    </Modal>
  )
}
