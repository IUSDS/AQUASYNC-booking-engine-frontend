import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { Tabs } from '../../../../ui/Tabs'
import { EmptyState } from '../../../../ui/EmptyState'
import { CellSub, Table, Td, Th } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { canStore, waitingOn } from '../../../../api/source'
import { onSale } from '../../../../api/widgets'
import { itemsOf } from '../../../../domain/embeds'
import { WIDGET_STATUS, WIDGET_TYPES } from '../../../../domain/widgets'
import { formatDate } from '../../../../domain/time'
import { WIDGETS_READ_ONLY, onlinePermissions } from '../permissions'
import { OnlineTabs } from '../OnlineTabs'
import { RegionPhotos } from './RegionPhotos'

/**
 * Book buttons & embeds: the booking widgets on the operator's website —
 * a book button, a grid of trips or a calendar, each in their colours and
 * showing everything on sale or a chosen few. A widget's code carries only
 * its public key, so it's pasted once; what's set up here shows on the site
 * at once. Beside them, the photo each region shows on a widget's first step.
 */
export function EmbedsPage() {
  const state = useWorkspace()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const perms = onlinePermissions(state.session.role)
  const view = params.get('view') === 'regions' ? 'regions' : 'widgets'
  const wait = waitingOn(state, view === 'regions' ? ['fleetSetup'] : ['widgets', 'offerings', 'yachts', 'tourTypes'])
  const widgets = state.widgets
  const zone = state.workspace.timezone

  return (
    <>
      <PageHeader
        eyebrow="Website integration"
        title="Book buttons & embeds"
        sub="Booking widgets for your own website — a book button, a grid of your trips or a calendar, in your colours. Guests book without leaving your site, and a change you make here shows there at once."
        actions={
          perms.editWidgets &&
          !wait &&
          view === 'widgets' && (
            <Button variant="primary" as={Link} to="/embeds/new">
              <Icon name="plus" size={16} />
              New widget
            </Button>
          )
        }
      />

      <OnlineTabs items={itemsOf(state).length} flows={canStore('bookingFlows') ? state.bookingFlows.length : undefined} className="mb-4" />
      <Tabs
        label="Show"
        className="mb-6"
        value={view}
        onChange={(key) => setParams(key === 'widgets' ? {} : { view: key }, { replace: true })}
        items={[
          { key: 'widgets', label: 'Widgets', count: widgets.length },
          { key: 'regions', label: 'Region photos' },
        ]}
      />

      {wait ? (
        <ModuleLoad state={wait.state} error={wait.error} label={wait.label} />
      ) : view === 'regions' ? (
        <RegionPhotos state={state} canEdit={perms.editWidgets} />
      ) : (
        <>
          {!perms.editWidgets && <Notice className="mb-5">{WIDGETS_READ_ONLY}</Notice>}
          <Panel>
            {widgets.length ? (
              <Table label="Widgets">
                <thead>
                  <tr>
                    <Th>Widget</Th>
                    <Th>Shows</Th>
                    <Th>Status</Th>
                    <Th>Public key</Th>
                    <Th>Updated</Th>
                    <Th align="right">
                      <span className="sr-only">Open</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {widgets.map((w) => {
                    const live = onSale(state, w.offeringIds)
                    return (
                      <tr key={w.id} className="cursor-pointer hover:bg-row-hover/70" onClick={() => navigate(`/embeds/${w.id}`)}>
                        <Td className="min-w-[220px]">
                          <span className="flex items-center gap-3">
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-wash text-accent" aria-hidden="true">
                              <Icon name={WIDGET_TYPES[w.type]?.icon ?? 'grid'} size={16} />
                            </span>
                            <span>
                              <Link to={`/embeds/${w.id}`} className="font-medium hover:text-accent" onClick={(e) => e.stopPropagation()}>
                                {w.name}
                              </Link>
                              <CellSub>{WIDGET_TYPES[w.type]?.label ?? w.type}</CellSub>
                            </span>
                          </span>
                        </Td>
                        <Td className="whitespace-nowrap">
                          {w.offeringIds.length ? `${w.offeringIds.length} chosen item${w.offeringIds.length === 1 ? '' : 's'}` : 'Everything on sale'}
                          <CellSub>{live ? `${live} on sale now` : <span className="text-status-warning-fg">Nothing on sale</span>}</CellSub>
                        </Td>
                        <Td>
                          <StatusBadge status={WIDGET_STATUS[w.status] ?? w.status} />
                        </Td>
                        <Td className="font-mono text-xs text-muted">{w.publicKey}</Td>
                        <Td className="whitespace-nowrap text-muted">{formatDate(w.updatedAt, zone, 'medium')}</Td>
                        <Td align="right">
                          <Button size="small" as={Link} to={`/embeds/${w.id}`} onClick={(/** @type {MouseEvent} */ e) => e.stopPropagation()} aria-label={`${perms.editWidgets ? 'Edit' : 'Open'} ${w.name}`}>
                            {perms.editWidgets ? 'Edit' : 'Open'}
                          </Button>
                        </Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState
                icon="code"
                title="No widgets yet"
                action={
                  perms.editWidgets ? (
                    <Button as={Link} to="/embeds/new">
                      New widget
                    </Button>
                  ) : undefined
                }
              >
                A widget puts your trips on your own website — a book button, a grid of trips or a calendar. Set one up, publish it, and paste its code once.
              </EmptyState>
            )}
          </Panel>
        </>
      )}
    </>
  )
}
