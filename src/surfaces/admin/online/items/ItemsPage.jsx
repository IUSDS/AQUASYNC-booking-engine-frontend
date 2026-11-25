import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Input, Select } from '../../../../ui/Field'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { canStore, waitingOn } from '../../../../api/source'
import { itemsOf } from '../../../../domain/embeds'
import { ITEMS_READ_ONLY, onlinePermissions } from '../permissions'
import { OnlineTabs } from '../OnlineTabs'
import { ItemCard } from './ItemCard'
import { EditItemDialog, NewItemDialog } from './ItemDialogs'

/**
 * Items (the FareHarbor "items" screen): everything guests can book online —
 * one item for each yacht and the experience it runs, which is to say each
 * offering — as cards, searchable and narrowed by yacht. An item's words
 * are edited here; its price, length and guest limit stay the offering's.
 */
export function ItemsPage() {
  const state = useWorkspace()
  const toast = useToast()
  // A yacht can be named in the link (`/items?yacht=serenity`); after that the filters are this screen's own.
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const [yachtId, setYachtId] = useState(() => params.get('yacht') ?? '')
  const [dialog, setDialog] = useState(/** @type {{ kind: 'new', copyFrom: string | null } | { kind: 'edit', id: string } | null} */ (null))
  const perms = onlinePermissions(state.session.role)
  const wait = waitingOn(state, ['offerings', 'yachts', 'tourTypes'])

  const items = useMemo(() => itemsOf(state), [state])
  const yachts = [...new Map(items.map((i) => [i.offering.yachtId, i.offering.yacht])).values()]
  const shown = items.filter((i) => {
    if (yachtId && i.offering.yachtId !== yachtId) return false
    const q = query.trim().toLowerCase()
    return !q || [i.title, i.yachtName, i.experienceName, ...i.tags].join(' ').toLowerCase().includes(q)
  })

  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }

  return (
    <>
      <PageHeader
        eyebrow="Bookable inventory"
        title="Items"
        sub="Everything guests can book online — one item for each yacht and the experience it runs. Price, length and guest limit come from the offering, so a website never shows a price checkout won’t charge."
        actions={
          perms.editItems &&
          !wait && (
            <Button variant="primary" onClick={() => setDialog({ kind: 'new', copyFrom: null })}>
              <Icon name="plus" size={16} />
              New item
            </Button>
          )
        }
      />

      <OnlineTabs items={wait ? undefined : items.length} flows={canStore('bookingFlows') ? state.bookingFlows.length : undefined} className="mb-6" />

      {wait ? (
        <ModuleLoad state={wait.state} error={wait.error} label={wait.label} />
      ) : (
        <>
          {!perms.editItems && <Notice className="mb-5">{ITEMS_READ_ONLY}</Notice>}

          <Panel className="flex flex-wrap items-center gap-3 px-4 py-3.5 max-[600px]:flex-col max-[600px]:items-stretch">
            <div className="w-[300px] max-[600px]:w-full">
              <Input type="search" value={query} placeholder="Search items, yachts, charters…" aria-label="Search items" onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="w-[280px] max-[600px]:w-full">
              <Select value={yachtId} aria-label="Filter by yacht" onChange={(e) => setYachtId(e.target.value)}>
                <option value="">All yachts</option>
                {yachts.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} · {y.subtitle}
                  </option>
                ))}
              </Select>
            </div>
            <p className="ml-auto text-[13px] text-muted max-[600px]:ml-0" aria-live="polite">
              Showing <strong className="font-semibold text-ink">{shown.length}</strong> of {items.length} item{items.length === 1 ? '' : 's'}
            </p>
          </Panel>

          {shown.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(340px,100%),1fr))] gap-5">
              {shown.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  canEdit={perms.editItems}
                  onEdit={() => setDialog({ kind: 'edit', id: item.id })}
                  onCopy={() => setDialog({ kind: 'new', copyFrom: item.id })}
                />
              ))}
            </div>
          ) : (
            <Panel>
              <EmptyState
                icon="grid"
                title={items.length ? 'No items match' : 'No items yet'}
                action={
                  items.length ? (
                    <Button
                      onClick={() => {
                        setQuery('')
                        setYachtId('')
                      }}
                    >
                      Clear the search
                    </Button>
                  ) : perms.editItems ? (
                    <Button onClick={() => setDialog({ kind: 'new', copyFrom: null })}>New item</Button>
                  ) : undefined
                }
              >
                {items.length ? 'Try another word, or show every yacht.' : 'Pair a yacht with a tour type to make the first thing guests can book online.'}
              </EmptyState>
            </Panel>
          )}
        </>
      )}

      {dialog?.kind === 'edit' && <EditItemDialog state={state} itemId={dialog.id} canEdit={perms.editItems} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'new' && <NewItemDialog state={state} copyFrom={dialog.copyFrom} onClose={() => setDialog(null)} onDone={done} />}
    </>
  )
}
