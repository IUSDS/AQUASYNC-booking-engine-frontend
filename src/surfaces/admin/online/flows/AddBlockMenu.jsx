import { useState } from 'react'
import { Button } from '../../../../ui/Button'
import { Field, Input, Select } from '../../../../ui/Field'
import { addFlowBlock, addItemBlocks, addLinkBlock } from '../../../../api/flows'
import { fromLabel, itemsOf, nestableFlows } from '../../../../domain/embeds'
import { cx } from '../../../../lib/cx'

const TYPES = { items: 'Items', flow: 'Flow page', link: 'External link' }

/**
 * The flow builder's "Add" menu: items (each its own block — one already in
 * the flow is ticked and can't be added twice), another flow as a page
 * (only those that can't lead back here), or a link to the operator's site.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState, flow: import('../../../../domain/embeds').BookingFlow, onDone: (message: string) => void }} props
 */
export function AddBlockMenu({ state, flow, onDone }) {
  const [type, setType] = useState(/** @type {keyof typeof TYPES} */ ('items'))
  const [picked, setPicked] = useState(/** @type {string[]} */ ([]))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const nestable = nestableFlows(state.bookingFlows, flow.id)
  const [nested, setNested] = useState(nestable[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const present = new Set(flow.blocks.flatMap((b) => (b.type === 'item' ? [b.itemId] : [])))
  // What can still be added first; what's already in the flow after, ticked.
  const items = itemsOf(state).sort((a, b) => Number(present.has(a.id)) - Number(present.has(b.id)))

  const add = () => {
    if (type === 'items') {
      const r = addItemBlocks(flow.id, picked)
      if (!r.ok) return setError(r.error)
      return onDone(`${r.added} item${r.added === 1 ? '' : 's'} added to ${flow.name}`)
    }
    if (type === 'flow') {
      const r = addFlowBlock(flow.id, nested)
      if (!r.ok) return setError(r.error)
      return onDone(`${state.bookingFlows.find((f) => f.id === nested)?.name ?? 'Flow'} added as a page`)
    }
    const r = addLinkBlock(flow.id, { title, url })
    if (!r.ok) return setError(r.error)
    onDone(`Link added to ${flow.name}`)
  }

  return (
    <div className="grid gap-3.5">
      <Field label="Block type">
        <Select
          value={type}
          onChange={(e) => {
            setType(/** @type {keyof typeof TYPES} */ (e.target.value))
            setError(null)
          }}
        >
          {Object.entries(TYPES).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </Field>

      {type === 'items' && (
        <fieldset>
          <legend className="sr-only">Items to add</legend>
          <ul className="grid max-h-[300px] gap-1.5 overflow-y-auto rounded-[14px] border border-line bg-[#f6f8fc] p-2">
            {items.map((i) => {
              const inFlow = present.has(i.id)
              return (
                <li key={i.id}>
                  <label
                    className={cx(
                      'flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-line bg-white px-2.5 py-2 text-[13px] transition-colors hover:bg-row-hover',
                      inFlow && 'cursor-default opacity-60',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0 accent-accent"
                      checked={inFlow || picked.includes(i.id)}
                      disabled={inFlow}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, i.id] : p.filter((x) => x !== i.id)))}
                    />
                    <span className="min-w-0">
                      <span className="block leading-snug font-medium">{i.title}</span>
                      <span className="block text-[11.5px] text-muted">
                        {inFlow ? 'Already in this flow' : `${fromLabel(i)} · ${i.yachtName}`}
                        {!inFlow && !i.online && <span className="text-status-warning-fg"> · not bookable online</span>}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </fieldset>
      )}

      {type === 'flow' &&
        (nestable.length ? (
          <Field label="Flow to open as a page" hint="Flows that already lead back here aren’t offered — guests would go round in a circle.">
            <Select value={nested} onChange={(e) => setNested(e.target.value)}>
              {nestable.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} (#{f.id})
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className="text-[13px] text-muted">Every other flow is already in this one or leads back to it.</p>
        ))}

      {type === 'link' && (
        <>
          <Field label="Title" hint="What guests see on the card.">
            <Input value={title} maxLength={80} placeholder="e.g. Private event inquiries" onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Web address">
            <Input type="url" value={url} placeholder="https://kokomoyachts.example/events" onChange={(e) => setUrl(e.target.value)} />
          </Field>
        </>
      )}

      {error && <p className="text-xs font-medium text-status-critical-fg">{error}</p>}
      <Button
        variant="primary"
        className="w-full"
        disabled={(type === 'items' && !picked.length) || (type === 'flow' && !nestable.length)}
        onClick={add}
      >
        {type === 'items' ? (picked.length > 1 ? `Add ${picked.length} items` : 'Add item') : type === 'flow' ? 'Add flow page' : 'Add link'}
      </Button>
    </div>
  )
}
