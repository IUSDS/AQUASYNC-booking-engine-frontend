import { Navigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Tabs } from '../../../ui/Tabs'
import { AuditTimeline } from '../../../components/AuditTimeline'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { CompanyView } from './CompanyView'
import { BrandingView } from './BrandingView'
import { DomainView } from './DomainView'
import { EmailView } from './EmailView'
import { StaffView } from './StaffView'
import { ApiKeysView } from './ApiKeysView'
import { PlanView } from './PlanView'
import { OnlineApiKeysView } from './OnlineApiKeysView'
import { Notice } from '../../../ui/Notice'
import { CONNECTED } from '../../../api/source'

const ALL_VIEWS = [
  { path: '', label: 'Company', Component: CompanyView },
  { path: 'branding', label: 'Branding', Component: BrandingView },
  { path: 'domain', label: 'Domain', Component: DomainView },
  { path: 'email', label: 'Email & letterhead', Component: EmailView },
  { path: 'staff', label: 'Staff & roles', Component: StaffView },
  { path: 'api-keys', label: 'API keys', Component: CONNECTED ? OnlineApiKeysView : ApiKeysView, live: true },
  { path: 'plan', label: 'Plan & modules', Component: PlanView },
  { path: 'history', label: 'History', Component: HistoryView },
]

/** Connected, nothing changes these settings from here, so there's no history of it. */
const VIEWS = ALL_VIEWS.filter((v) => !CONNECTED || v.path !== 'history')

/**
 * Settings & branding (PRD §11.3 Screen 34, owner): the company's settings,
 * how its booking site looks and where it lives, who emails come from, who
 * can sign in and what they see, its API keys, and the plan's modules.
 *
 * Connected, only the API keys are the booking service's. It has no endpoints
 * for the rest, so they show what the console is using and can't be changed.
 */
export function SettingsPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/settings" replace />
  const View = current.Component
  const invited = state.staff.filter((u) => u.status === 'invited').length
  const pendingDomain = state.workspace.domains.custom && state.workspace.domains.custom.status !== 'active'

  return (
    <>
      <PageHeader eyebrow="Workspace" title="Settings" sub="The choices everything else reads. Changes apply from now on — bookings already made keep what they were sold with." />
      <Tabs
        label="Settings sections"
        className="mb-6"
        items={VIEWS.map((v) => ({
          key: v.path || 'company',
          label: v.label,
          to: `/settings${v.path ? `/${v.path}` : ''}`,
          end: true,
          count: v.path === 'staff' ? invited || undefined : undefined,
          note: v.path === 'domain' && pendingDomain ? 'domain not live yet' : undefined,
        }))}
      />
      {CONNECTED && !current.live ? (
        <>
          <Notice className="mb-5" title="These can’t be changed here yet">
            The booking service has nowhere to keep them, so a change made here would be lost. They show what this console uses.
          </Notice>
          <fieldset disabled className="m-0 min-w-0 border-0 p-0">
            <legend className="sr-only">{current.label}, read only</legend>
            <View state={state} />
          </fieldset>
        </>
      ) : (
        <View state={state} />
      )}
    </>
  )
}

/** @param {{ state: import('../../../api/store').WorkspaceState }} props */
function HistoryView({ state }) {
  return (
    <Panel>
      <PanelHead title="History" sub="Every change to the company’s settings, with who made it." />
      <PanelBody>
        <AuditTimeline events={state.settingsAudit} timeZone={state.workspace.timezone} />
      </PanelBody>
    </Panel>
  )
}
