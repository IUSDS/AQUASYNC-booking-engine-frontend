import { Link } from 'react-router-dom'
import { Panel } from '../ui/Panel'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { CONNECTED } from '../api/source'

/**
 * Connected, a section that works on bookings but isn't connected to the
 * booking service yet — the day sheet, payments, the crew app, My Trips —
 * says so instead of showing real bookings with actions that would only
 * change this screen. On the sample workspace it's the section itself.
 * integration/PENDING.md lists what each is waiting for.
 *
 * @param {{ section: string, why: string, back?: { to: string, label: string } | null, page?: boolean, children: import('react').ReactNode }} props
 */
export function NotConnectedYet({ section, why, back = { to: '/bookings', label: 'Go to bookings' }, page = false, children }) {
  if (!CONNECTED) return children
  const notice = (
    <Panel className={page ? 'mx-auto mt-16 max-w-xl' : 'mt-2'}>
      <EmptyState
        icon="warning"
        title={`${section} isn’t connected to the booking service yet`}
        action={
          back ? (
            <Button as={Link} to={back.to}>
              {back.label}
            </Button>
          ) : undefined
        }
      >
        {why}
      </EmptyState>
    </Panel>
  )
  return page ? <div className="min-h-svh bg-page px-4">{notice}</div> : notice
}
