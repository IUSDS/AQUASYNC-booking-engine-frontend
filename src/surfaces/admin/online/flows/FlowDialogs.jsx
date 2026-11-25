import { useState } from 'react'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { Checkbox, Field, Input } from '../../../../ui/Field'
import { createFlow, deleteFlow, moveBlock, saveFlowSettings } from '../../../../api/flows'
import { blockView, flowsNesting } from '../../../../domain/embeds'
import { listJoin } from '../../../../lib/text'
import { cx } from '../../../../lib/cx'

/**
 * @typedef {import('../../../../api/store').WorkspaceState} State
 * @typedef {import('../../../../domain/embeds').BookingFlow} BookingFlow
 */

/**
 * A new flow: a name, and whether guests can search it by date. Items, flows
 * and links are added in the builder it opens on.
 *
 * @param {{ onClose: () => void, onCreated: (id: string, name: string) => void }} props
 */
export function NewFlowDialog({ onClose, onCreated }) {
  const [name, setName] = useState('')
  const [calendar, setCalendar] = useState(true)
  const [error, setError] = useState(/** @type {string | null} */ (null))

  const create = () => {
    const r = createFlow({ name, includeCalendar: calendar })
    if (!r.ok) return setError(r.error)
    onCreated(/** @type {string} */ (r.id), name.trim())
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New flow"
      description="Name the flow. You can add items, flows within it and links out afterwards."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={create}>
            Create flow
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          create()
        }}
      >
        <Field label="Name" required error={error ?? undefined} hint="Guests see it as the page’s title.">
          <Input value={name} autoFocus maxLength={80} placeholder="e.g. Sunset charters, Serenity only…" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Checkbox label="Include calendar" description="Guests can search the flow’s trips by date." checked={calendar} onChange={(e) => setCalendar(e.target.checked)} />
      </form>
    </Modal>
  )
}

/**
 * A flow's page settings — name, calendar, banner — and deleting it. A flow
 * opened as a page by others says which, before it goes.
 *
 * @param {{ state: State, flow: BookingFlow, onClose: () => void, onSaved: () => void, onDeleted: (message: string) => void }} props
 */
export function FlowSettingsDialog({ state, flow, onClose, onSaved, onDeleted }) {
  const [name, setName] = useState(flow.name)
  const [calendar, setCalendar] = useState(flow.includeCalendar)
  const [banner, setBanner] = useState(flow.banner)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [deleting, setDeleting] = useState(false)
  const nesting = flowsNesting(state.bookingFlows, flow.id)
  const isDefault = state.bookingFlows[0]?.id === flow.id
  const dirty = name.trim() !== flow.name || calendar !== flow.includeCalendar || banner.trim() !== flow.banner

  const save = () => {
    const r = saveFlowSettings(flow.id, { name, includeCalendar: calendar, banner })
    if (!r.ok) return setError(r.error)
    onSaved()
  }

  const remove = () => {
    const r = deleteFlow(flow.id)
    if (!r.ok) {
      setDeleting(false)
      return setError(r.error)
    }
    onDeleted(r.unlinked?.length ? `${flow.name} deleted · removed from ${listJoin(r.unlinked)}` : `${flow.name} deleted`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Page settings"
      description={`Flow #${flow.id}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!dirty} onClick={save}>
            Save settings
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {error && <Notice tone="critical">{error}</Notice>}
        <Field label="Flow name" required>
          <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Checkbox label="Include calendar" description="A date search over the flow’s trips." checked={calendar} onChange={(e) => setCalendar(e.target.checked)} />
        <Field label="Banner text" hint="One line over the items — optional.">
          <Input value={banner} maxLength={140} placeholder="e.g. Free champagne on every sunset cruise" onChange={(e) => setBanner(e.target.value)} />
        </Field>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#f3cfcc] bg-status-critical-bg/60 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-status-critical-fg">{deleting ? `Delete ${flow.name}?` : 'Delete this flow'}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-status-critical-fg/85">
              {[
                nesting.length ? `${listJoin(nesting.map((f) => f.name))} open${nesting.length === 1 ? 's' : ''} it as a page and will lose that block.` : null,
                isDefault ? 'It’s the default — the next flow down takes over.' : null,
                'Its items are kept.',
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          </div>
          {deleting ? (
            <span className="flex gap-2">
              <Button size="small" onClick={() => setDeleting(false)}>
                Keep it
              </Button>
              <Button size="small" variant="destructive" onClick={remove}>
                Delete flow
              </Button>
            </span>
          ) : (
            <Button size="small" variant="danger" onClick={() => setDeleting(true)}>
              <Icon name="trash" size={14} />
              Delete flow
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}

/**
 * Put a flow's blocks in the order guests should meet them: drag a row, or
 * move it up and down.
 *
 * @param {{ state: State, flow: BookingFlow, onClose: () => void, onError: (message: string) => void }} props
 */
export function ReorderBlocksDialog({ state, flow, onClose, onError }) {
  const [drag, setDrag] = useState(/** @type {number | null} */ (null))
  const [over, setOver] = useState(/** @type {number | null} */ (null))
  const move = (/** @type {number} */ from, /** @type {number} */ to) => {
    const r = moveBlock(flow.id, from, to)
    if (!r.ok) onError(r.error)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title="Reorder blocks"
      description="What guests see first comes first. Drag a block, or use the arrows."
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {flow.blocks.length ? (
        <ol className="grid gap-2">
          {flow.blocks.map((b, i) => {
            const v = blockView(state, b)
            return (
              <li
                key={b.id}
                draggable
                onDragStart={(e) => {
                  setDrag(i)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', b.id)
                }}
                onDragEnd={() => {
                  setDrag(null)
                  setOver(null)
                }}
                onDragOver={(e) => {
                  if (drag === null) return
                  e.preventDefault()
                  setOver(i)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (drag !== null && drag !== i) move(drag, i)
                  setDrag(null)
                  setOver(null)
                }}
                className={cx(
                  'flex items-center gap-3 rounded-[14px] border border-line bg-[#f8fafd] px-3 py-2.5',
                  drag === i && 'opacity-40',
                  over === i && drag !== i && 'border-accent ring-2 ring-accent/20',
                )}
              >
                <span className="cursor-grab text-faint active:cursor-grabbing" aria-hidden="true">
                  <Icon name="drag" size={18} />
                </span>
                <span className="w-16 shrink-0 text-xs text-muted">Block {i + 1}</span>
                <span className={cx('min-w-0 flex-1 truncate text-sm', v.kind === 'missing' && 'text-muted italic')}>{v.label}</span>
                <span className="flex gap-1">
                  <Button size="small" disabled={i === 0} aria-label={`Move ${v.label} up`} onClick={() => move(i, i - 1)}>
                    <Icon name="chevronRight" size={13} className="-rotate-90" />
                  </Button>
                  <Button size="small" disabled={i === flow.blocks.length - 1} aria-label={`Move ${v.label} down`} onClick={() => move(i, i + 1)}>
                    <Icon name="chevronRight" size={13} className="rotate-90" />
                  </Button>
                </span>
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="text-sm text-muted">No blocks yet — add items, a flow or a link first.</p>
      )}
    </Modal>
  )
}
