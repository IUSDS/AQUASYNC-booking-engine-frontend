import { Panel } from '../../ui/Panel'
import { EmptyState } from '../../ui/EmptyState'
import { TextLink } from '../../ui/TextLink'
import { useWorkspace } from '../../hooks/useWorkspace'
import { homeFor } from './layout/navigation'

/**
 * The permission state (PRD §14.4): say that access is missing and who can
 * change it, without revealing anything about what is behind the door.
 */
export function AccessDenied() {
  const { session, workspace } = useWorkspace()
  return (
    <Panel className="mt-2">
      <EmptyState
        icon="person"
        title="You don’t have access to this page"
        action={<TextLink to={homeFor(session.role, workspace.modules)}>Go to your workspace</TextLink>}
      >
        Your role ({session.role}) doesn’t include it. Contact your administrator if your work needs it.
      </EmptyState>
    </Panel>
  )
}
