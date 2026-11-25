import { Link, useNavigate } from 'react-router-dom'
import { Modal } from '../../../ui/Modal'
import { Avatar } from '../../../ui/Avatar'
import { Field, Select } from '../../../ui/Field'
import { Notice } from '../../../ui/Notice'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { setPreviewRole, setPreviewUser, signOutStaff } from '../../../api/session'
import { Button } from '../../../ui/Button'
import { scopeLabel } from '../../../domain/scope'
import { homeFor } from './navigation'

const ROLES = /** @type {const} */ (['Owner admin', 'Ops', 'Finance', 'Dock'])

/**
 * The profile sheet: who is signed in, and a role preview so the permission
 * trimming can be seen — Ops without pricing, Finance with only money, Dock
 * with only the day sheet (PRD §21.4).
 *
 * @param {{ open: boolean, onClose: () => void }} props
 */
export function ProfileMenu({ open, onClose }) {
  const state = useWorkspace()
  const navigate = useNavigate()
  const user = state.staff.find((u) => u.id === state.session.userId)

  return (
    <Modal open={open} onClose={onClose} title="Your workspace">
      <div className="flex items-center gap-3">
        <Avatar name={user?.name} size="large" tone="dark" />
        <div>
          <p className="text-sm font-medium">{user?.name}</p>
          <p className="text-xs text-muted">
            {state.workspace.company} · {state.session.role}
            {user && !(user.fleetIds ?? ['*']).includes('*') ? ` · ${scopeLabel(user, state.fleets)} only` : ''}
          </p>
        </div>
      </div>

      <Field label="Preview the console as" className="mt-6" hint="Changes what this screen shows so each role’s view can be checked.">
        <Select
          value={state.session.role}
          onChange={(event) => {
            const role = /** @type {(typeof ROLES)[number]} */ (event.target.value)
            setPreviewRole(role)
            onClose()
            navigate(homeFor(role, state.workspace.modules))
          }}
        >
          {ROLES.map((role) => (
            <option key={role}>{role}</option>
          ))}
        </Select>
      </Field>

      <Field label="Or as a person" className="mt-4" hint="Their role, and only the fleets they’re scoped to.">
        <Select
          value={state.session.userId}
          onChange={(event) => {
            const person = state.staff.find((u) => u.id === event.target.value)
            if (!person) return
            setPreviewUser(person.id)
            onClose()
            navigate(homeFor(/** @type {(typeof ROLES)[number]} */ (person.role), state.workspace.modules))
          }}
        >
          {state.staff
            .filter((u) => u.status === 'active')
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {u.role} · {scopeLabel(u, state.fleets)}
              </option>
            ))}
        </Select>
      </Field>

      <Notice className="mt-4">
        A preview is not a sign-in. Roles are enforced by the server in production.
      </Notice>

      <section aria-label="The other apps" className="mt-6 border-t border-line pt-4">
        <p className="text-sm font-medium">The other apps on this workspace</p>
        <p className="mt-0.5 text-xs text-muted">Sign in as a crew member or a customer, or book as a guest would — the sample data is shared.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/crew-app" onClick={onClose} className="rounded-btn border border-[#d8e1ee] bg-white/75 px-[18px] py-[11px] text-[13px] font-medium hover:bg-accent-wash">
            Crew app
          </Link>
          <Link to="/my-trips" onClick={onClose} className="rounded-btn border border-[#d8e1ee] bg-white/75 px-[18px] py-[11px] text-[13px] font-medium hover:bg-accent-wash">
            My Trips
          </Link>
          <Link to="/book" onClick={onClose} className="rounded-btn border border-[#d8e1ee] bg-white/75 px-[18px] py-[11px] text-[13px] font-medium hover:bg-accent-wash">
            Booking widget
          </Link>
        </div>
      </section>

      <div className="mt-6 border-t border-line pt-4">
        <Button
          variant="danger"
          onClick={() => {
            onClose()
            signOutStaff()
          }}
        >
          Sign out
        </Button>
      </div>
    </Modal>
  )
}
