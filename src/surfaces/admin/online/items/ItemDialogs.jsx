import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../../../ui/Modal'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { DetailList } from '../../../../ui/DetailList'
import { Field, Input, Select, Textarea } from '../../../../ui/Field'
import { StatusBadge } from '../../../../components/StatusBadge'
import { YachtPhoto } from '../../../../components/YachtPhoto'
import { createOffering, discardOffering, saveOffering } from '../../../../api/catalog'
import { getState } from '../../../../api/store'
import { canStore } from '../../../../api/source'
import { lookup } from '../../../../domain/bookings'
import { eligibility } from '../../../../domain/catalog'
import { flowsWithItem, fromLabel, itemById } from '../../../../domain/embeds'
import { listJoin } from '../../../../lib/text'
import { offeringDraft, offeringInput } from '../../catalog/offerings/detail/forms'

/**
 * @typedef {import('../../../../api/store').WorkspaceState} State
 * @typedef {State['offerings'][number]} OfferingRecord
 */

/**
 * Save an item's words — its offering's headline and description — leaving
 * every other setting of the offering as it is.
 *
 * @param {OfferingRecord} record
 * @param {{ title: string, description: string }} words
 */
const saveWords = (record, { title, description }) => saveOffering(record.id, { ...offeringInput(offeringDraft(record)), headline: title, description })

/**
 * An item's details. The title and description are the offering's own
 * headline and description; the price, length and guest limit come down the
 * offering chain and are changed where they're set, so they show here with
 * where they came from rather than as fields.
 *
 * A draft nothing was sold on can be deleted (it's taken out of every flow);
 * anything else is retired on its offering, where the bookings it touches
 * are shown first.
 *
 * @param {{ state: State, itemId: string, canEdit: boolean, onClose: () => void, onDone: (message: string) => void }} props
 */
export function EditItemDialog({ state, itemId, canEdit, onClose, onDone }) {
  const item = itemById(state, itemId)
  const record = state.offerings.find((o) => o.id === itemId)
  const [title, setTitle] = useState(record?.headline ?? '')
  const [description, setDescription] = useState(record?.description ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [deleting, setDeleting] = useState(false)
  if (!item || !record) return null

  const o = item.offering
  const words = canStore('offeringExtras')
  const dirty = title.trim() !== record.headline || (words && description.trim() !== record.description)
  const inFlows = canStore('bookingFlows') ? flowsWithItem(state.bookingFlows, itemId) : []
  const deletable = record.status === 'draft'
  const priceSource = !item.from ? 'Set by the rate cards in force' : o.price.source === 'offering' ? 'This offering’s own rate' : `${o.experience.name}’s default rate`

  const save = async () => {
    setBusy(true)
    const r = await saveWords(record, { title, description: words ? description : record.description })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onDone('Item updated')
  }

  const remove = async () => {
    setBusy(true)
    const r = await discardOffering(itemId)
    setBusy(false)
    if (!r.ok) {
      setDeleting(false)
      return setError(r.error)
    }
    const flows = r.flows ?? []
    onDone(flows.length ? `Item deleted · taken out of ${listJoin(flows)}` : 'Item deleted')
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title={canEdit ? 'Edit item' : item.title}
      description={
        <span className="inline-flex flex-wrap items-center gap-2">
          <StatusBadge status={item.status} />
          {item.online ? 'Bookable online' : `Not bookable online · ${item.offline}`}
        </span>
      }
      footer={
        canEdit ? (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!dirty || busy} onClick={save}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      <div className="grid gap-5">
        {error && <Notice tone="critical">{error}</Notice>}
        <Field label="Title" hint={`What guests see on cards and in the popup. Leave it blank to use “${o.name}”.`}>
          <Input value={title} placeholder={o.name} maxLength={255} disabled={!canEdit} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Yacht" hint="An item’s yacht and tour type don’t change — make a new item instead.">
            <Input value={`${o.yacht.name} · ${o.yacht.subtitle}`} disabled readOnly />
          </Field>
          <Field label="Tour type">
            <Input value={o.experience.name} disabled readOnly />
          </Field>
        </div>

        <div className="rounded-[18px] border border-line bg-[#f8fafd] p-4">
          <div className="flex gap-4 max-[600px]:flex-col">
            <div className="h-[92px] w-[138px] shrink-0 overflow-hidden rounded-[12px] bg-[#dfe8f4]">
              <YachtPhoto photo={item.photo} sizes="138px" alt="" />
            </div>
            <DetailList
              columns={3}
              className="flex-1 gap-y-3"
              items={[
                { label: 'Price', value: fromLabel(item), hint: priceSource },
                { label: 'Length', value: item.length, hint: `From ${o.experience.name}` },
                { label: 'Guest limit', value: `${item.guests} guests`, hint: o.capacity.source === 'offering' ? 'Set on this offering' : `${o.experience.name}’s default, within ${o.yacht.name}’s limit` },
              ]}
            />
          </div>
          <p className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            Price, guest limit, photos and the season are set on the offering — so a website never shows a price checkout won’t charge.
            <Link to={`/offerings/${itemId}`} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              Open offering <Icon name="arrow" size={13} />
            </Link>
          </p>
        </div>

        {words && (
          <Field label="Description" hint={o.experience.description ? `Leave it blank to use ${o.experience.name}’s description.` : 'A sentence or two for guests.'}>
            <Textarea value={description} rows={3} placeholder={o.experience.description} disabled={!canEdit} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        )}

        {canStore('bookingFlows') && (
          <p className="text-[13px] text-muted">
            {inFlows.length ? (
              <>
                In {inFlows.length === 1 ? 'one booking flow' : `${inFlows.length} booking flows`}:{' '}
                {inFlows.map((f, i) => (
                  <span key={f.id}>
                    {i > 0 && ', '}
                    <Link to={`/flows/${f.id}`} className="text-accent hover:underline">
                      {f.name}
                    </Link>
                  </span>
                ))}
              </>
            ) : (
              'Not in any booking flow yet — add it from a flow’s builder.'
            )}
          </p>
        )}

        {canEdit &&
          (deletable ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#f3cfcc] bg-status-critical-bg/60 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-status-critical-fg">{deleting ? `Delete ${item.title}?` : 'Delete this item'}</p>
                <p className="mt-0.5 text-xs text-status-critical-fg/85">
                  {deleting ? 'This removes the draft offering for good.' : 'Removes this draft offering and takes it out of any flows.'}
                </p>
              </div>
              {deleting ? (
                <span className="flex gap-2">
                  <Button size="small" onClick={() => setDeleting(false)}>
                    Keep it
                  </Button>
                  <Button size="small" variant="destructive" disabled={busy} onClick={remove}>
                    {busy ? 'Deleting…' : 'Delete item'}
                  </Button>
                </span>
              ) : (
                <Button size="small" variant="danger" onClick={() => setDeleting(true)}>
                  <Icon name="trash" size={14} />
                  Delete item
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-line px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold">Stop selling this item</p>
                <p className="mt-0.5 text-xs text-muted">
                  Pause or retire its offering. Bookings already made are kept; the offering page shows what it touches first.
                </p>
              </div>
              <Button size="small" as={Link} to={`/offerings/${itemId}`}>
                Open offering
              </Button>
            </div>
          ))}
      </div>
    </Modal>
  )
}

/**
 * A new item — a yacht paired with a tour type, as a draft offering — from
 * scratch or copied from another item's words. It goes on sale when its
 * offering is activated, which needs a price.
 *
 * @param {{ state: State, copyFrom: string | null, onClose: () => void, onDone: (message: string) => void }} props
 */
export function NewItemDialog({ state, copyFrom, onClose, onDone }) {
  const l = lookup(state)
  const yachts = l.yachtList.filter((y) => y.status !== 'retired')
  const experiences = [...l.experiences.values()].filter((x) => x.status !== 'retired').sort((a, b) => a.name.localeCompare(b.name))
  const items = state.offerings.filter((o) => o.status !== 'retired').map((o) => itemById(state, o.id)).filter((i) => i !== null)
  const words = canStore('offeringExtras')

  const taken = (/** @type {string} */ yachtId, /** @type {string} */ experienceId) => state.offerings.some((o) => o.yachtId === yachtId && o.experienceId === experienceId)
  /** A yacht that can take this tour type as a new item — the given one if it can. */
  const yachtFor = (/** @type {string} */ experienceId, /** @type {string} */ prefer = '') => {
    const x = l.experiences.get(experienceId)
    const free = yachts.filter((y) => x && !taken(y.id, x.id) && eligibility(y, x).ok)
    return free.find((y) => y.id === prefer)?.id || free[0]?.id || prefer || yachts[0]?.id || ''
  }
  /** @param {string} id */
  const fromItem = (id) => {
    const src = itemById(state, id)
    const experienceId = src?.offering.experienceId ?? experiences[0]?.id ?? ''
    return { experienceId, yachtId: yachtFor(experienceId, src?.offering.yachtId), title: src?.offering.headline ?? '', description: src?.offering.description ?? '' }
  }

  const [template, setTemplate] = useState(copyFrom ?? '')
  const [draft, setDraft] = useState(() => (copyFrom ? fromItem(copyFrom) : { experienceId: experiences[0]?.id ?? '', yachtId: yachtFor(experiences[0]?.id ?? ''), title: '', description: '' }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(/** @type {string | null} */ (null))

  const yacht = l.yachts.get(draft.yachtId)
  const x = l.experiences.get(draft.experienceId)
  const fit = yacht && x ? eligibility(yacht, x) : null
  const problem = !yacht || !x ? 'Choose a yacht and a tour type.' : taken(yacht.id, x.id) ? `${yacht.name} already has ${x.name} — edit that item instead.` : fit && !fit.ok ? `${fit.text} for ${x.name}.` : null

  const create = async () => {
    if (problem || !yacht || !x) return
    setBusy(true)
    const made = await createOffering(yacht.id, x.id)
    if (!made.ok) {
      setBusy(false)
      return setError(made.error)
    }
    const name = draft.title.trim() || `${x.name} on ${yacht.name}`
    const record = getState().offerings.find((o) => o.id === made.id)
    if (record && (draft.title.trim() || (words && draft.description.trim()))) {
      const saved = await saveWords(record, { title: draft.title, description: words ? draft.description : record.description })
      if (!saved.ok) {
        setBusy(false)
        return onDone(`${x.name} on ${yacht.name} was created as a draft, but its title wasn’t saved: ${saved.error}`)
      }
    }
    setBusy(false)
    onDone(`${name} created as a draft — activate its offering to sell it online`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      title="New item"
      description="Build a new bookable item from scratch, or copy an existing item’s words."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={Boolean(problem) || busy} onClick={create}>
            {busy ? 'Creating…' : 'Create item'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        {error && <Notice tone="critical">{error}</Notice>}
        <Field label="Start from">
          <Select
            value={template}
            onChange={(e) => {
              setTemplate(e.target.value)
              setError(null)
              if (e.target.value) setDraft(fromItem(e.target.value))
            }}
          >
            <option value="">Build from scratch</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                Copy from: {i.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
          <Field label="Tour type" required>
            <Select
              value={draft.experienceId}
              onChange={(e) => {
                const experienceId = e.target.value
                setDraft((d) => ({ ...d, experienceId, yachtId: yachtFor(experienceId, d.yachtId) }))
              }}
            >
              {experiences.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {e.status === 'draft' ? ' (draft)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Yacht" required error={problem ?? undefined}>
            <Select value={draft.yachtId} onChange={(e) => setDraft((d) => ({ ...d, yachtId: e.target.value }))}>
              {yachts.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name} · {y.subtitle}
                  {x && taken(y.id, x.id) ? ' — already an item' : x && !eligibility(y, x).ok ? ' — not eligible' : ''}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Title" hint={yacht && x ? `Leave it blank to use “${x.name} on ${yacht.name}”.` : undefined}>
          <Input value={draft.title} maxLength={255} placeholder={yacht && x ? `${x.name} on ${yacht.name}` : ''} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
        </Field>
        {words && (
          <Field label="Description" hint={x?.description ? `Leave it blank to use ${x.name}’s description.` : undefined}>
            <Textarea value={draft.description} rows={3} placeholder={x?.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
          </Field>
        )}
        <Notice>
          A new item starts as a draft offering. Its price, guest limit and crew are set on the offering — activate it there to put it on sale online.
        </Notice>
      </div>
    </Modal>
  )
}
