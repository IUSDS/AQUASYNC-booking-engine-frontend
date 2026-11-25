import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th } from '../../../../ui/Table'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { moveFlow } from '../../../../api/flows'
import { flowItemIds, itemsOf } from '../../../../domain/embeds'
import { cx } from '../../../../lib/cx'
import { FLOWS_READ_ONLY, onlinePermissions } from '../permissions'
import { OnlineTabs } from '../OnlineTabs'
import { NewFlowDialog } from './FlowDialogs'

/**
 * Booking flows (the FareHarbor "flows" list): how items are grouped for
 * guests online. The flow on top is the default — what the booking page
 * shows when a link names no flow — so reordering is how the default
 * changes: drag a row, or use its arrows.
 */
export function FlowsPage() {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const perms = onlinePermissions(state.session.role)
  const [creating, setCreating] = useState(false)
  const [drag, setDrag] = useState(/** @type {number | null} */ (null))
  const [over, setOver] = useState(/** @type {number | null} */ (null))
  const flows = state.bookingFlows
  const online = new Set(itemsOf(state).filter((i) => i.online).map((i) => i.id))

  const move = (/** @type {number} */ from, /** @type {number} */ to) => {
    const r = moveFlow(from, to)
    if (!r.ok) return toast(r.error)
    toast(r.defaultChanged ? `Default flow is now ${r.defaultName}` : 'Flow moved')
  }

  return (
    <>
      <PageHeader
        eyebrow="Online booking configuration"
        title="Booking flows"
        sub="Group and organize items for online booking. A flow can hold items, other flows as pages of their own, and links to your website."
        actions={
          perms.editFlows && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />
              New flow
            </Button>
          )
        }
      />

      <OnlineTabs items={itemsOf(state).length} flows={flows.length} className="mb-6" />

      <Notice
        className="mb-5"
        action={
          flows[0] && (
            <span className="text-[13px] font-medium text-ink">
              Default: <strong className="font-semibold">{flows[0].name}</strong>
            </span>
          )
        }
      >
        {perms.editFlows
          ? 'The flow on top is the default — what your booking page shows when a link names no flow. To change it, drag a flow to the top or use the arrows.'
          : `${FLOWS_READ_ONLY} The flow on top is the default.`}
      </Notice>

      <Panel>
        {flows.length ? (
          <Table label="Booking flows">
            <thead>
              <tr>
                <Th className="w-[92px]">
                  <span className="sr-only">Order</span>
                </Th>
                <Th className="w-[130px]">ID</Th>
                <Th>Name</Th>
                <Th className="w-[120px]"># Blocks</Th>
                <Th className="w-[150px]">Bookable items</Th>
                <Th align="right" className="w-[70px]">
                  <span className="sr-only">Edit</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {flows.map((f, i) => {
                const reach = flowItemIds(flows, f.id).filter((id) => online.has(id)).length
                return (
                  <tr
                    key={f.id}
                    draggable={perms.editFlows}
                    onDragStart={(e) => {
                      setDrag(i)
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', f.id)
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
                    className={cx('hover:bg-row-hover/70', drag === i && 'opacity-40', over === i && drag !== i && 'shadow-[inset_0_2px_0_var(--color-accent)]')}
                  >
                    <Td className="whitespace-nowrap">
                      {perms.editFlows ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="cursor-grab px-1 text-faint active:cursor-grabbing" title="Drag to reorder" aria-hidden="true">
                            <Icon name="drag" size={17} />
                          </span>
                          <span className="inline-flex flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={i === 0}
                              aria-label={`Move ${f.name} up`}
                              onClick={() => move(i, i - 1)}
                              className="grid h-4 w-6 place-items-center rounded border border-line bg-white text-muted hover:bg-accent-wash disabled:invisible"
                            >
                              <Icon name="chevronRight" size={11} className="-rotate-90" />
                            </button>
                            <button
                              type="button"
                              disabled={i === flows.length - 1}
                              aria-label={`Move ${f.name} down`}
                              onClick={() => move(i, i + 1)}
                              className="grid h-4 w-6 place-items-center rounded border border-line bg-white text-muted hover:bg-accent-wash disabled:invisible"
                            >
                              <Icon name="chevronRight" size={11} className="rotate-90" />
                            </button>
                          </span>
                        </span>
                      ) : (
                        <span className="pl-1 text-xs text-muted tabular-nums">{i + 1}</span>
                      )}
                    </Td>
                    <Td>
                      <Link to={`/flows/${f.id}`} className="text-accent tabular-nums underline-offset-2 hover:underline">
                        {f.id}
                      </Link>
                    </Td>
                    <Td className="min-w-[220px]">
                      <span className="flex items-center gap-2.5">
                        {i === 0 && <span className="rounded-md bg-deep px-2 py-0.5 text-[10.5px] font-semibold tracking-[0.6px] text-white uppercase">Default</span>}
                        <Link to={`/flows/${f.id}`} className="font-medium hover:text-accent">
                          {f.name}
                        </Link>
                      </span>
                    </Td>
                    <Td className="text-muted tabular-nums">{f.blocks.length}</Td>
                    <Td className="text-muted tabular-nums">{reach}</Td>
                    <Td align="right">
                      <Button size="small" onClick={() => navigate(`/flows/${f.id}`)} aria-label={`${perms.editFlows ? 'Edit' : 'Open'} ${f.name}`}>
                        <Icon name={perms.editFlows ? 'pencil' : 'arrow'} size={14} />
                      </Button>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="code" title="No booking flows yet" action={perms.editFlows ? <Button onClick={() => setCreating(true)}>New flow</Button> : undefined}>
            A flow groups the items guests see online — start with one for everything, then make smaller ones for a yacht, a trip length or a place.
          </EmptyState>
        )}
      </Panel>

      {creating && (
        <NewFlowDialog
          onClose={() => setCreating(false)}
          onCreated={(id, name) => {
            setCreating(false)
            toast(`${name} created — add its items`)
            navigate(`/flows/${id}`)
          }}
        />
      )}
    </>
  )
}
