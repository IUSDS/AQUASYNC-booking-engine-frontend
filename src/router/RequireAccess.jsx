import { Navigate } from 'react-router-dom'
import { useWorkspace } from '../hooks/useWorkspace'
import { canAccess, homeFor } from '../surfaces/admin/layout/navigation'
import { AccessDenied } from '../surfaces/admin/AccessDenied'

/**
 * Route guard. Denied sections are already hidden from the navigation; this is
 * what a direct link to one shows (PRD §14.4) — an explanation, never the page.
 *
 * The dashboard is special-cased: a role without it (Dock) is sent to its own
 * home rather than told it cannot see the landing page.
 *
 * @param {{ page: string, children: import('react').ReactNode }} props
 */
export function RequireAccess({ page, children }) {
  const { session, workspace } = useWorkspace()
  if (canAccess(session.role, page, workspace.modules)) return children
  if (page === 'dashboard') return <Navigate to={homeFor(session.role, workspace.modules)} replace />
  return <AccessDenied />
}
