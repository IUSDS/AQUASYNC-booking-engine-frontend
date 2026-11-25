import { Link, Navigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Tabs } from '../../../ui/Tabs'
import { StatStrip } from '../../../ui/StatStrip'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { crewSummary } from '../../../domain/crewViews'
import { crewPermissions } from './permissions'
import { BoardView } from './board/BoardView'
import { RosterView } from './people/RosterView'
import { CertificatesView } from './people/CertificatesView'
import { AvailabilityView } from './people/AvailabilityView'
import { ResourcesView } from './resources/ResourcesView'
import { loadState } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'

const VIEWS = [
  { path: '', label: 'Assignment board', Component: BoardView },
  { path: 'roster', label: 'Crew roster', Component: RosterView },
  { path: 'certificates', label: 'Certificates', Component: CertificatesView },
  { path: 'availability', label: 'Availability', Component: AvailabilityView },
  { path: 'resources', label: 'Resources', Component: ResourcesView },
]

/**
 * Crew & resources (PRD §11.3 Screens 24–26): staff every departure with
 * eligible people and available equipment. The header says what needs a
 * person this week before any tab is opened.
 */
export function CrewPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  // Resources go with their module (Settings · Plan & modules).
  const views = state.workspace.modules?.resources === false ? VIEWS.filter((v) => v.path !== 'resources') : VIEWS
  const current = views.find((v) => v.path === view)
  if (!current) return <Navigate to="/crew" replace />
  const perms = crewPermissions(state.session.role)
  const summary = crewSummary(state)
  const View = current.Component
  // Resources wait for their own module; every other tab is the roster's.
  const loads = (view === 'resources' ? [] : /** @type {const} */ ([['crew', 'Crew'], ['yachts', 'Yachts']])).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')

  return (
    <>
      <PageHeader
        eyebrow="Fleet & team"
        title="Crew & resources"
        sub="Staff every departure with eligible people and available equipment. Nobody can be assigned to a trip they aren’t qualified, certified or free for."
        actions={
          perms.roster && (
            <Button as={Link} to="/crew/people/new" variant={view === 'roster' ? 'primary' : 'default'}>
              <Icon name="plus" size={16} />
              Add crew member
            </Button>
          )
        }
      />

      <StatStrip
        items={[
          { label: 'Active crew', value: summary.active, hint: summary.awayToday.length ? `${summary.awayToday.map((c) => c.name.split(' ')[0]).join(', ')} away today` : 'Nobody away today' },
          {
            label: 'Trips needing crew',
            value: summary.unstaffed.length,
            hint: summary.unstaffed.length ? 'In the next 7 days' : 'Every trip this week is staffed',
            tone: summary.unstaffed.some((t) => t.urgency === 'critical') ? 'alert' : 'default',
          },
          {
            label: 'Certificate issues',
            value: summary.certIssues.length,
            hint: summary.certIssues.length ? `${summary.certIssues.filter((c) => c.status.key === 'expired').length} expired · rest within 30 days` : 'All in date',
            tone: summary.certIssues.some((c) => c.status.key === 'expired') ? 'alert' : 'default',
          },
          {
            label: 'Resource clashes',
            value: summary.contentions.length,
            hint: summary.contentions[0] ? `${summary.contentions[0].resource.name}, ${summary.contentions[0].when.split(' from ')[0]}` : 'Nothing over-allocated',
            tone: summary.contentions.length ? 'alert' : 'default',
          },
        ]}
      />

      <Tabs
        label="Crew & resources sections"
        className="mb-6"
        items={views.map((v) => ({
          key: v.path || 'board',
          label: v.label,
          to: `/crew${v.path ? `/${v.path}` : ''}`,
          end: true,
          count: v.path === '' ? summary.unstaffed.length || undefined : v.path === 'certificates' ? summary.certIssues.length || undefined : v.path === 'resources' ? summary.contentions.length || undefined : undefined,
        }))}
      />
      {waiting ? (
        <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />
      ) : (
        <View state={state} perms={perms} />
      )}
    </>
  )
}
