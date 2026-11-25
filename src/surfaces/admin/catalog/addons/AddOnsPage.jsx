import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Tabs } from '../../../../ui/Tabs'
import { Modal } from '../../../../ui/Modal'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { ADDON_STATUS, addonDeleteProblem, addonPriceLabel, categoryLabel, nextAddonStatuses, noticeWords } from '../../../../domain/addons'
import { formatDuration } from '../../../../domain/time'
import { deleteAddOn, setAddOnStatus } from '../../../../api/addons'
import { DeleteDraftDialog } from '../DeleteDraftDialog'
import { loadState } from '../../../../api/source'
import { listJoin } from '../../../../lib/text'
import { catalogPermissions } from '../permissions'
import { CatalogTabs } from '../CatalogTabs'
import { AddOnDialog } from './AddOnDialog'

/**
 * @typedef {import('../../../../api/store').WorkspaceState} State
 * @typedef {State['addons'][number]} Addon
 */

const VIEWS = [
  { key: 'all', label: 'All', test: (/** @type {Addon} */ a) => a.status !== 'archived' },
  { key: 'active', label: 'On sale', test: (/** @type {Addon} */ a) => a.status === 'active' },
  { key: 'draft', label: 'Drafts', test: (/** @type {Addon} */ a) => a.status === 'draft' },
  { key: 'retired', label: 'Retired', test: (/** @type {Addon} */ a) => a.status === 'retired' },
  { key: 'archived', label: 'Archived', test: (/** @type {Addon} */ a) => a.status === 'archived' },
]

/** What each move is called, and what it does. */
const MOVES = {
  active: { verb: 'Activate', done: 'is on sale', effect: 'On sale on every experience that offers it.' },
  retired: { verb: 'Retire', done: 'is retired', effect: 'Stops selling everywhere. The experiences that offer it keep it, so activating it again puts it back.' },
  archived: { verb: 'Archive', done: 'is archived', effect: 'Out of every list. Bookings that bought it keep it.' },
  draft: { verb: 'Back to draft', done: 'is a draft', effect: 'Not on sale until it’s activated.' },
}

/**
 * The add-on catalog (SDD §5.9): extras defined once — a paddleboard
 * package, a photographer, an extra hour — and offered on the experiences
 * they suit, each on its own terms there (the experience's Experience tab).
 *
 * Each row says what an add-on costs and how that multiplies out, what one
 * booking may buy, the notice it needs, the resource it takes and where it's
 * offered — so taking one off sale shows its reach first.
 */
export function AddOnsPage() {
  const state = useWorkspace()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState(/** @type {{ kind: 'edit', id: string | null } | { kind: 'status', id: string, status: keyof typeof ADDON_STATUS } | { kind: 'delete', id: string } | null} */ (null))
  const [busy, setBusy] = useState(false)
  const perms = catalogPermissions(state.session.role)
  const load = loadState(state, 'addOns')

  const view = VIEWS.find((v) => v.key === params.get('view')) ?? VIEWS[0]
  const sorted = [...state.addons].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name))
  const shown = sorted.filter(view.test)
  const offeredOn = (/** @type {string} */ id) => state.experiences.filter((x) => x.addons.some((l) => l.addonId === id))
  const editing = dialog?.kind === 'edit' && dialog.id ? (state.addons.find((a) => a.id === dialog.id) ?? null) : null
  const moving = dialog?.kind === 'status' ? state.addons.find((a) => a.id === dialog.id) : null
  const removing = dialog?.kind === 'delete' ? state.addons.find((a) => a.id === dialog.id) : null

  /** @param {Addon} addon @param {keyof typeof ADDON_STATUS} status */
  const move = async (addon, status) => {
    setBusy(true)
    const result = await setAddOnStatus(addon.id, status)
    setBusy(false)
    if (!result.ok) return toast(result.error)
    setDialog(null)
    const done = `${addon.name} ${MOVES[status].done}`
    toast(result.warning ? `${done} · ${result.warning}` : done)
  }

  return (
    <>
      <PageHeader
        eyebrow="Fleet & team"
        title="Add-ons"
        sub="Extras defined once and offered on the experiences they suit — each experience sets its own terms for them. A new add-on is a draft until it’s activated."
        actions={
          perms.create &&
          load === 'ready' && (
            <Button variant="primary" onClick={() => setDialog({ kind: 'edit', id: null })}>
              <Icon name="plus" size={16} />
              New add-on
            </Button>
          )
        }
      />

      <CatalogTabs
        experiences={state.experiences.filter((x) => x.status !== 'retired').length}
        addons={state.addons.filter((a) => a.status !== 'archived').length}
        offerings={state.offerings.filter((o) => o.status !== 'retired').length}
        className="mb-6"
      />

      {load !== 'ready' ? (
        <ModuleLoad state={load} error={state.sync.addOns?.error} label="Add-ons" />
      ) : (
        <>
          <Tabs
            label="Show"
            className="mb-6"
            value={view.key}
            onChange={(key) => setParams(key === 'all' ? {} : { view: key }, { replace: true })}
            items={VIEWS.map((v) => ({ key: v.key, label: v.label, count: state.addons.filter(v.test).length }))}
          />

          <Panel>
            {shown.length ? (
              <Table label="Add-ons">
                <thead>
                  <tr>
                    <Th>Add-on</Th>
                    <Th>Price</Th>
                    <Th>Per booking</Th>
                    <Th>Notice</Th>
                    <Th>Resource</Th>
                    <Th>Offered on</Th>
                    <Th>Status</Th>
                    <Th align="right">
                      <span className="sr-only">Actions</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((a) => {
                    const resource = a.resourceId ? state.resources.find((r) => r.id === a.resourceId) : null
                    const on = offeredOn(a.id)
                    return (
                      <tr key={a.id} className="hover:bg-row-hover/70">
                        <Td className="min-w-[220px]">
                          <span className="font-medium">{a.name}</span>
                          <CellSub>{[categoryLabel(a.category), a.description].filter(Boolean).join(' · ')}</CellSub>
                        </Td>
                        <Td className="whitespace-nowrap">
                          {addonPriceLabel(a)}
                          {!a.taxable && <CellSub>Not taxed</CellSub>}
                        </Td>
                        <Td className="whitespace-nowrap tabular-nums">
                          {a.maxQuantity === null ? `${a.minQuantity} or more` : a.minQuantity === a.maxQuantity ? a.maxQuantity : `${a.minQuantity}–${a.maxQuantity}`}
                          {a.extendsMinutes > 0 && <CellSub>Adds {formatDuration(a.extendsMinutes)}</CellSub>}
                        </Td>
                        <Td className="whitespace-nowrap">{a.leadMinutes ? noticeWords(a.leadMinutes).replace(/’$/, '') : <span className="text-muted">None</span>}</Td>
                        <Td className="min-w-[130px]">
                          {resource ? (
                            <>
                              {resource.name}
                              {(a.unitsPer ?? 1) > 1 && <CellSub>{a.unitsPer} each</CellSub>}
                            </>
                          ) : (
                            <span className="text-muted">None</span>
                          )}
                        </Td>
                        <Td className="min-w-[180px]">
                          {on.length ? (
                            on.map((x, i) => (
                              <span key={x.id}>
                                {i > 0 && ', '}
                                <Link to={`/experiences/${x.id}/experience`} className="hover:text-accent hover:underline">
                                  {x.name}
                                </Link>
                              </span>
                            ))
                          ) : (
                            <span className="text-muted">Not offered yet</span>
                          )}
                        </Td>
                        <Td>
                          <StatusBadge status={ADDON_STATUS[/** @type {keyof typeof ADDON_STATUS} */ (a.status)]} />
                        </Td>
                        <Td align="right" className="whitespace-nowrap">
                          {perms.edit && (
                            <span className="inline-flex gap-1.5">
                              <Button size="small" onClick={() => setDialog({ kind: 'edit', id: a.id })} aria-label={`Edit ${a.name}`}>
                                Edit
                              </Button>
                              {nextAddonStatuses(a.status).map((status) => (
                                <Button
                                  key={status}
                                  size="small"
                                  aria-label={`${MOVES[/** @type {keyof typeof MOVES} */ (status)].verb} ${a.name}`}
                                  onClick={() => setDialog({ kind: 'status', id: a.id, status: /** @type {keyof typeof ADDON_STATUS} */ (status) })}
                                >
                                  {MOVES[/** @type {keyof typeof MOVES} */ (status)].verb}
                                </Button>
                              ))}
                              {a.status === 'draft' && (
                                <Button size="small" variant="danger" aria-label={`Delete ${a.name}`} onClick={() => setDialog({ kind: 'delete', id: a.id })}>
                                  Delete
                                </Button>
                              )}
                            </span>
                          )}
                        </Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState
                icon="grid"
                title={view.key === 'all' ? 'No add-ons yet' : `No ${view.label.toLowerCase()} add-ons`}
                action={
                  view.key === 'all' && perms.create ? (
                    <Button onClick={() => setDialog({ kind: 'edit', id: null })}>New add-on</Button>
                  ) : view.key !== 'all' ? (
                    <Button onClick={() => setParams({}, { replace: true })}>Show all</Button>
                  ) : undefined
                }
              >
                {view.key === 'all' ? 'Add the extras you sell — water toys, catering, a photographer, extra time — then offer them on the experiences they suit.' : 'Try another view.'}
              </EmptyState>
            )}
          </Panel>
        </>
      )}

      {dialog?.kind === 'edit' && (
        <AddOnDialog
          state={state}
          addon={editing}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null)
            toast(message)
          }}
        />
      )}
      {dialog?.kind === 'delete' && removing && (
        <DeleteDraftDialog
          title={`Delete ${removing.name}?`}
          description="A draft add-on"
          problem={addonDeleteProblem(state, removing.id)}
          confirmLabel="Delete add-on"
          onDelete={() => deleteAddOn(removing.id)}
          instead={nextAddonStatuses(removing.status).includes('archived') ? { label: 'Archive it instead', onClick: () => setDialog({ kind: 'status', id: removing.id, status: 'archived' }) } : null}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            setDialog(null)
            toast(`${removing.name} deleted`)
          }}
        >
          <p>No experience has offered it and no quote chose it, so nothing is lost.</p>
          <p>This can’t be undone.</p>
        </DeleteDraftDialog>
      )}
      {dialog?.kind === 'status' && moving && (
        <Modal
          open
          onClose={() => setDialog(null)}
          title={`${MOVES[dialog.status].verb} ${moving.name}?`}
          description={
            <span className="inline-flex items-center gap-2">
              Currently <StatusBadge status={ADDON_STATUS[/** @type {keyof typeof ADDON_STATUS} */ (moving.status)]} />
            </span>
          }
          footer={
            <>
              <Button onClick={() => setDialog(null)}>Cancel</Button>
              <Button variant={dialog.status === 'active' ? 'primary' : 'danger'} disabled={busy} onClick={() => move(moving, dialog.status)}>
                {busy ? 'Saving…' : MOVES[dialog.status].verb}
              </Button>
            </>
          }
        >
          <Notice tone={dialog.status === 'active' ? 'info' : 'warning'}>
            {MOVES[dialog.status].effect}
            {dialog.status !== 'active' && moving.status === 'active' && offeredOn(moving.id).length > 0 && (
              <> {listJoin(offeredOn(moving.id).map((x) => x.name))} stop{offeredOn(moving.id).length === 1 ? 's' : ''} offering it.</>
            )}
          </Notice>
        </Modal>
      )}
    </>
  )
}
