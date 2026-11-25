import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { removeBlock } from '../../../../api/flows'
import { blockView } from '../../../../domain/embeds'
import { listJoin } from '../../../../lib/text'
import { cx } from '../../../../lib/cx'
import { brandStyle } from '../../../portal/usePortal'
import { FLOWS_READ_ONLY, onlinePermissions } from '../permissions'
import { BookingPopup } from '../components/BookingPopup'
import { Dropdown } from '../components/Dropdown'
import { FlowPageView } from '../components/FlowPageView'
import { AddBlockMenu } from './AddBlockMenu'
import { FlowSettingsDialog, ReorderBlocksDialog } from './FlowDialogs'

/**
 * The flow builder (the FareHarbor flow page): the flow's blocks — add,
 * remove, reorder — its page settings, and under them the flow exactly as
 * guests see it, live. Pressing a card in the preview opens the booking
 * popup on the workspace's real departures. A flow becomes something for a
 * website through a widget: "Make a widget" starts one with its items.
 */
export function FlowPage() {
  const { flowId = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const perms = onlinePermissions(state.session.role)
  const [menu, setMenu] = useState(/** @type {'add' | null} */ (null))
  const [dialog, setDialog] = useState(/** @type {'settings' | 'reorder' | null} */ (null))
  const [popup, setPopup] = useState(/** @type {import('../components/BookingPopup').PopupPage | null} */ (null))
  const flow = state.bookingFlows.find((f) => f.id === flowId)

  if (!flow) {
    return (
      <Panel className="mt-4">
        <EmptyState icon="code" title="This flow doesn’t exist" action={<Button as={Link} to="/flows">Go to booking flows</Button>}>
          It may have been deleted.
        </EmptyState>
      </Panel>
    )
  }

  const cards = flow.blocks.map((b) => blockView(state, b))
  const hidden = cards.flatMap((c) => (c.kind === 'item' && !c.item.online ? [c.item] : []))
  const isDefault = state.bookingFlows[0]?.id === flow.id

  const remove = (/** @type {string} */ blockId) => {
    const r = removeBlock(flow.id, blockId)
    toast(r.ok ? 'Block removed' : r.error)
  }

  return (
    <>
      <Link to="/flows" className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-accent">
        <Icon name="chevronLeft" size={15} />
        Booking flows
      </Link>

      <header className="mt-3 flex flex-wrap items-center justify-between gap-4 border-b border-line-soft pb-5">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="font-display text-[clamp(28px,2.6vw,36px)] leading-[1.15] font-[450] tracking-[-1.2px]">{flow.name}</h1>
          {isDefault && <span className="rounded-md bg-deep px-2 py-0.5 text-[10.5px] font-semibold tracking-[0.6px] text-white uppercase">Default</span>}
          {perms.editFlows && (
            <Button size="small" onClick={() => setDialog('settings')}>
              <Icon name="pencil" size={14} />
              Settings
            </Button>
          )}
        </div>
        {perms.editWidgets && (
          <Button as={Link} to={`/embeds/new?flow=${flow.id}`}>
            <Icon name="code" size={16} />
            Make a widget from this flow
          </Button>
        )}
      </header>

      {perms.editFlows ? (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Dropdown label="Add" icon="plus" title={`Add to ${flow.name}`} open={menu === 'add'} onOpenChange={(open) => setMenu(open ? 'add' : null)}>
            <AddBlockMenu
              key={flow.blocks.length}
              state={state}
              flow={flow}
              onDone={(message) => {
                setMenu(null)
                toast(message)
              }}
            />
          </Dropdown>
          <Button disabled={flow.blocks.length < 2} onClick={() => setDialog('reorder')}>
            <Icon name="drag" size={16} />
            Reorder blocks
          </Button>
        </div>
      ) : (
        <Notice className="mt-4">{FLOWS_READ_ONLY}</Notice>
      )}

      <Panel className="mt-5 mb-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <p className="text-[13px] font-semibold">
          {flow.blocks.length ? `${flow.blocks.length} block${flow.blocks.length === 1 ? '' : 's'} in this flow` : 'No blocks yet — add items, a flow or a link.'}
        </p>
        {flow.blocks.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Blocks">
            {cards.map((c) => {
              const offline = c.kind === 'item' && !c.item.online
              return (
                <li
                  key={c.block.id}
                  title={offline && c.kind === 'item' ? `Hidden from guests — ${c.item.offline}` : undefined}
                  className={cx(
                    'inline-flex max-w-[280px] items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs',
                    offline ? 'border-[#ecd9b3] bg-status-warning-bg text-status-warning-fg' : 'border-hairline bg-white/85 text-ink',
                    c.kind === 'missing' && 'text-muted italic',
                  )}
                >
                  {c.kind === 'flow' && <Icon name="code" size={12} />}
                  {c.kind === 'link' && <Icon name="link" size={12} />}
                  {offline && <Icon name="warning" size={12} />}
                  <span className="truncate font-medium">{c.kind === 'item' ? c.item.title : c.label}</span>
                  {perms.editFlows && (
                    <button type="button" onClick={() => remove(c.block.id)} aria-label={`Remove ${c.label}`} className="-mr-1 grid size-5 place-items-center rounded-full text-faint hover:bg-status-critical-bg hover:text-status-critical-fg">
                      <Icon name="close" size={11} />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      {hidden.length > 0 && (
        <Notice tone="warning" className="mb-5">
          {hidden.length === 1 ? '1 item in this flow is' : `${hidden.length} items in this flow are`} hidden from guests until they can be booked online:{' '}
          {listJoin(hidden.map((i) => `${i.title} (${i.offline})`))}.
        </Notice>
      )}

      <section aria-label="Live customer preview" style={brandStyle(state.workspace.branding)} className="rounded-panel border border-white/60 bg-white p-7 shadow-[0_4px_20px_#17263810] max-[600px]:p-5">
        <FlowPageView
          key={flow.id}
          state={state}
          flow={flow}
          inline
          eyebrow="Live customer preview"
          heading={state.workspace.company}
          onItem={(itemId, date) => setPopup({ kind: 'item', itemId, date })}
          onFlow={(id) => setPopup({ kind: 'flow', flowId: id })}
        />
      </section>

      {popup && <BookingPopup key={JSON.stringify(popup)} start={popup} onClose={() => setPopup(null)} />}
      {dialog === 'settings' && (
        <FlowSettingsDialog
          state={state}
          flow={flow}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            toast('Page settings saved')
          }}
          onDeleted={(message) => {
            setDialog(null)
            toast(message)
            navigate('/flows', { replace: true })
          }}
        />
      )}
      {dialog === 'reorder' && <ReorderBlocksDialog state={state} flow={flow} onClose={() => setDialog(null)} onError={toast} />}
    </>
  )
}
