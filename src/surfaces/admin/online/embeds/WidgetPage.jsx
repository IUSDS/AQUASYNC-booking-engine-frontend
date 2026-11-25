import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Modal } from '../../../../ui/Modal'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { FormPanel } from '../../../../ui/FormPanel'
import { StatusBadge } from '../../../../components/StatusBadge'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { waitingOn } from '../../../../api/source'
import { createWidget, deleteWidget, disableWidget, onSale, publishWidget, saveWidget } from '../../../../api/widgets'
import { flowItemIds } from '../../../../domain/embeds'
import { WIDGET_STATUS, WIDGET_TYPES } from '../../../../domain/widgets'
import { WIDGETS_READ_ONLY, onlinePermissions } from '../permissions'
import { EmbedCode } from './EmbedCode'
import { WidgetForm } from './WidgetForm'
import { WidgetPreview } from './WidgetPreview'
import { WidgetStats } from './WidgetStats'
import { fromDraft, toDraft } from './widgetDraft'

/**
 * One booking widget — `/embeds/new`, or `/embeds/{id}`: its setup, its
 * code for the website, and a live preview. A new widget is a draft; publish
 * puts it live wherever its code is, disable takes it off them all at once,
 * and only a widget that isn't live can be deleted. `/embeds/new?flow=…`
 * starts one with a booking flow's items, in the flow's order.
 */
export function WidgetPage() {
  const { widgetId = 'new' } = useParams()
  const [params] = useSearchParams()
  const state = useWorkspace()
  const wait = waitingOn(state, ['widgets', 'offerings', 'yachts', 'tourTypes', 'fleetSetup'])

  if (wait) {
    return (
      <>
        <Back />
        <ModuleLoad state={wait.state} error={wait.error} label={wait.label} />
      </>
    )
  }
  const widget = widgetId === 'new' ? null : (state.widgets.find((w) => w.id === widgetId) ?? null)
  if (widgetId !== 'new' && !widget) {
    return (
      <>
        <Back />
        <Panel className="mt-4">
          <EmptyState icon="code" title="This widget doesn’t exist" action={<Button as={Link} to="/embeds">Go to widgets</Button>}>
            It may have been deleted.
          </EmptyState>
        </Panel>
      </>
    )
  }
  const flow = params.get('flow') ? state.bookingFlows.find((f) => f.id === params.get('flow')) : null
  const seed = flow ? { name: `${flow.name} widget`, offeringIds: flowItemIds(state.bookingFlows, flow.id).filter((id) => state.offerings.some((o) => o.id === id)) } : {}
  return <WidgetEditor key={widget ? `${widget.id}:${widget.updatedAt}` : 'new'} state={state} widget={widget} seed={seed} />
}

function Back() {
  return (
    <Link to="/embeds" className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-accent">
      <Icon name="chevronLeft" size={15} />
      Book buttons & embeds
    </Link>
  )
}

/** What the status actions do, and what they say first. */
const CONFIRM = {
  disable: { title: 'Switch this widget off?', body: 'Every website with its code stops showing it at once. Nothing is deleted — publish it again to bring it back.', verb: 'Disable widget' },
  delete: { title: 'Delete this widget?', body: 'It’s gone for good, with any carts guests had started on it. Code for it on a website shows nothing.', verb: 'Delete widget' },
}

/**
 * @param {{ state: import('../../../../api/store').WorkspaceState, widget: import('../../../../domain/widgets').Widget | null, seed: { name?: string, offeringIds?: string[] } }} props
 */
function WidgetEditor({ state, widget, seed }) {
  const toast = useToast()
  const navigate = useNavigate()
  const perms = onlinePermissions(state.session.role)
  const workspace = { branding: state.workspace.branding, company: state.workspace.company }
  const [draft, setDraft] = useState(() => toDraft(widget, workspace, seed))
  const [busy, setBusy] = useState(/** @type {string | null} */ (null))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [saveError, setSaveError] = useState(/** @type {string | null} */ (null))
  const [confirm, setConfirm] = useState(/** @type {'disable' | 'delete' | null} */ (null))
  const dirty = !widget || JSON.stringify(fromDraft(draft)) !== JSON.stringify(fromDraft(toDraft(widget, workspace)))
  const nothingOnSale = Boolean(widget) && !onSale(state, fromDraft(draft).offeringIds)

  const save = async () => {
    setBusy('save')
    setSaveError(null)
    const input = fromDraft(draft)
    const r = widget ? await saveWidget(widget.id, input) : await createWidget(input)
    setBusy(null)
    if (!r.ok) return setSaveError(r.error)
    if (widget) return toast('Widget saved — it shows on your website at once')
    toast('Widget created as a draft — publish it when it’s ready')
    navigate(`/embeds/${/** @type {{ id: string }} */ (r).id}`, { replace: true })
  }

  /** @param {'publish' | 'disable' | 'delete'} action */
  const act = async (action) => {
    if (!widget) return
    setBusy(action)
    setError(null)
    const r = action === 'publish' ? await publishWidget(widget.id) : action === 'disable' ? await disableWidget(widget.id) : await deleteWidget(widget.id)
    setBusy(null)
    setConfirm(null)
    if (!r.ok) return setError(r.error)
    if (action === 'delete') {
      toast(`${widget.name} deleted`)
      return navigate('/embeds', { replace: true })
    }
    toast(action === 'publish' ? 'Published — the widget is live wherever its code is' : 'Disabled — it no longer shows on any website')
  }

  return (
    <>
      <Back />
      <header className="mt-3 mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line-soft pb-5">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="font-display text-[clamp(28px,2.6vw,36px)] leading-[1.15] font-[450] tracking-[-1.2px]">{widget?.name || draft.name.trim() || 'New widget'}</h1>
          {widget && <StatusBadge status={WIDGET_STATUS[widget.status]} />}
          {widget && <span className="text-[13px] text-muted">{WIDGET_TYPES[widget.type]?.label}</span>}
        </div>
        {widget && (
          <div className="flex flex-wrap items-center gap-2.5">
            {widget.status === 'published' && (
              <Button as="a" href={`/book/${widget.publicKey}`} target="_blank" rel="noreferrer">
                <Icon name="external" size={15} />
                Open live widget
              </Button>
            )}
            {perms.editWidgets && widget.status !== 'published' && (
              <Button onClick={() => setConfirm('delete')} disabled={Boolean(busy)}>
                <Icon name="trash" size={15} />
                Delete
              </Button>
            )}
            {perms.editWidgets && widget.status === 'published' && (
              <Button onClick={() => setConfirm('disable')} disabled={Boolean(busy)}>
                Disable
              </Button>
            )}
            {perms.editWidgets && widget.status !== 'published' && (
              <Button variant="primary" onClick={() => act('publish')} disabled={Boolean(busy) || dirty} title={dirty ? 'Save your changes first' : undefined}>
                {busy === 'publish' ? 'Publishing…' : widget.status === 'disabled' ? 'Publish again' : 'Publish'}
              </Button>
            )}
          </div>
        )}
      </header>

      {error && !busy && confirm === null && (
        <Notice tone="critical" className="mb-5">
          {error}
        </Notice>
      )}
      {nothingOnSale && (
        <Notice tone="warning" className="mb-5">
          None of this widget’s items can be booked online right now, so it would show nothing. {widget?.status === 'published' ? 'A published widget can’t be saved like this — choose items on sale, or disable it first.' : 'It can’t be published until one is on sale.'}
        </Notice>
      )}

      <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(320px,1fr)] items-start gap-6 max-[1100px]:grid-cols-1">
        <FormPanel
          title="Setup"
          sub={widget ? `Public key ${widget.publicKey}` : 'A new widget starts as a draft — nothing shows on a website until it’s published.'}
          canEdit={perms.editWidgets}
          readOnlyNote={WIDGETS_READ_ONLY}
          dirty={dirty}
          error={saveError}
          saveLabel={widget ? 'Save changes' : 'Create widget'}
          busy={busy === 'save'}
          onSave={save}
          onDiscard={() => (widget ? setDraft(toDraft(widget, workspace)) : navigate('/embeds'))}
        >
          <WidgetForm state={state} draft={draft} setDraft={setDraft} />
        </FormPanel>

        <div className="grid gap-5 min-[1101px]:sticky min-[1101px]:top-4">
          <Panel className="mb-0">
            <PanelHead title="Code for your website" sub="Paste it once. It carries only the public key, so it never needs changing." />
            <PanelBody>{widget ? <EmbedCode state={state} widget={widget} /> : <p className="text-[13px] text-muted">Create the widget to get its code.</p>}</PanelBody>
          </Panel>
          {widget && widget.status !== 'draft' && <WidgetStats widget={widget} />}
        </div>
      </div>

      {widget && (
        <Panel className="mt-6">
          <PanelHead title="Preview" sub="The widget as guests get it, as last saved — real departures and live prices. Nothing is booked from here." />
          <PanelBody>
            <WidgetPreview widget={widget} />
          </PanelBody>
        </Panel>
      )}

      {confirm && widget && (
        <Modal
          open
          onClose={() => setConfirm(null)}
          title={CONFIRM[confirm].title}
          description={widget.name}
          footer={
            <>
              <Button onClick={() => setConfirm(null)}>Cancel</Button>
              <Button variant="destructive" disabled={Boolean(busy)} onClick={() => act(confirm)}>
                {busy ? 'One moment…' : CONFIRM[confirm].verb}
              </Button>
            </>
          }
        >
          <p className="text-sm leading-relaxed text-ink-soft">{CONFIRM[confirm].body}</p>
          {error && (
            <Notice tone="critical" className="mt-4">
              {error}
            </Notice>
          )}
        </Modal>
      )}
    </>
  )
}
