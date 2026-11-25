import { useState } from 'react'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Modal } from '../../../ui/Modal'
import { Field, Input, Select } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useToast } from '../../../hooks/useToast'
import { inviteStaff, resendInvite, setStaffStatus, updateStaff } from '../../../api/settings'
import { scopeLabel } from '../../../domain/settings'
import { formatDateTime } from '../../../domain/time'
import { choosable } from '../../../domain/fleetSetup'

const ROLES = ['Owner admin', 'Ops', 'Finance', 'Dock']
const ROLE_WORDS = {
  'Owner admin': 'Everything, including pricing, integrations and settings.',
  Ops: 'Bookings, calendar, fleet, catalog, crew, customers and documents.',
  Finance: 'Payments, refunds, reconciliation and reports.',
  Dock: 'The day sheet and check-in only.',
}

/**
 * Staff & roles (Screen 34): who can sign in, with which role and which
 * fleets — an Ops lead for one marina sees only that marina's yachts and
 * trips — and whether they've set up MFA, which an owner must.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState }} props
 */
export function StaffView({ state }) {
  const toast = useToast()
  const [dialog, setDialog] = useState(/** @type {null | { kind: 'invite' } | { kind: 'edit', id: string }} */ (null))
  const tz = state.workspace.timezone
  // Settings are the owner's, and an owner sees every fleet.
  const fleets = state.fleets
  const owners = state.staff.filter((u) => u.role === 'Owner admin' && u.status === 'active')
  const unprotected = owners.filter((u) => !u.mfa)
  const target = dialog?.kind === 'edit' ? state.staff.find((u) => u.id === dialog.id) : null

  return (
    <>
      {unprotected.length > 0 && (
        <Notice tone="critical" className="mb-5" title="An owner without MFA">
          {unprotected.map((u) => u.name).join(', ')} can sign in with a password alone. MFA is mandatory for owners — they’re asked to set it up at their next sign-in.
        </Notice>
      )}
      <Panel>
        <PanelHead
          title="Staff"
          sub="A role decides what someone can do; fleets decide what they see."
          action={
            <Button variant="primary" size="small" onClick={() => setDialog({ kind: 'invite' })}>
              <Icon name="plus" size={14} />
              Invite someone
            </Button>
          }
        />
        <Table label="Staff">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Sees</Th>
              <Th>Sign-in</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {state.staff.map((u) => (
              <tr key={u.id}>
                <Td>
                  <span className="font-medium">{u.name}</span>
                  {u.id === state.session.userId && <span className="ml-1.5 text-xs text-muted">(you)</span>}
                  <CellSub>{u.email}</CellSub>
                </Td>
                <Td>{u.role}</Td>
                <Td>{scopeLabel(u, fleets)}</Td>
                <Td>
                  <span className="flex flex-wrap gap-1">
                    <StatusBadge status={u.status === 'invited' ? 'Invited' : u.status === 'deactivated' ? 'Deactivated' : u.mfa ? 'MFA on' : 'MFA off'} />
                  </span>
                  <CellSub>
                    {u.status === 'invited' && u.invitedAt
                      ? `Invited ${formatDateTime(u.invitedAt, tz, 'medium')} by ${u.invitedBy}`
                      : u.lastActiveAt
                        ? `Last active ${formatDateTime(u.lastActiveAt, tz, 'medium')}`
                        : '—'}
                  </CellSub>
                </Td>
                <Td align="right">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {u.status === 'invited' && (
                      <Button
                        size="small"
                        onClick={() => {
                          const r = resendInvite(u.id)
                          toast(r.ok ? `Invitation re-sent to ${u.email}` : r.error)
                        }}
                      >
                        Resend invite
                      </Button>
                    )}
                    {u.status !== 'deactivated' && (
                      <Button size="small" onClick={() => setDialog({ kind: 'edit', id: u.id })}>
                        Change access
                      </Button>
                    )}
                    {u.id !== state.session.userId && (
                      <Button
                        size="small"
                        variant={u.status === 'deactivated' ? 'default' : 'danger'}
                        onClick={() => {
                          const r = setStaffStatus(u.id, u.status === 'deactivated' ? 'active' : 'deactivated')
                          toast(r.ok ? (u.status === 'deactivated' ? `${u.name} can sign in again` : `${u.name} can no longer sign in`) : r.error)
                        }}
                      >
                        {u.status === 'deactivated' ? 'Turn back on' : 'Turn off'}
                      </Button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      {dialog && (
        <AccessDialog
          person={target ?? null}
          fleets={choosable(fleets, target?.fleetIds ?? null)}
          onClose={() => setDialog(null)}
          onDone={(m) => {
            setDialog(null)
            toast(m)
          }}
        />
      )}
    </>
  )
}

/**
 * Invite someone, or change what they can do and see.
 *
 * @param {{
 *   person: import('../../../api/store').WorkspaceState['staff'][number] | null,
 *   fleets: { id: string, name: string }[],
 *   onClose: () => void,
 *   onDone: (m: string) => void,
 * }} props
 */
function AccessDialog({ person, fleets, onClose, onDone }) {
  const [name, setName] = useState(person?.name ?? '')
  const [email, setEmail] = useState(person?.email ?? '')
  const [role, setRole] = useState(person?.role ?? 'Ops')
  const [scope, setScope] = useState(person?.fleetIds ?? ['*'])
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const every = scope.includes('*')

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const r = person ? updateStaff(person.id, { role, fleetIds: scope }) : inviteStaff({ name, email, role, fleetIds: scope })
    if (!r.ok) return setError(r.error)
    onDone(person ? `${person.name}’s access changed` : `Invitation sent to ${email.trim().toLowerCase()} · the link works for 7 days`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={person ? `${person.name}’s access` : 'Invite someone'}
      description={person ? person.email : 'They get an email to set a password, and MFA if they’re an owner.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="access-dialog">
            {person ? 'Save access' : 'Send invitation'}
          </Button>
        </>
      }
    >
      <form id="access-dialog" onSubmit={submit} noValidate className="grid gap-4">
        {!person && (
          <>
            <Field label="Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Work email" required>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Role" hint={ROLE_WORDS[/** @type {keyof typeof ROLE_WORDS} */ (role)]}>
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-medium text-ink-soft">Fleets they see</legend>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input type="radio" name="scope" checked={every} onChange={() => setScope(['*'])} className="size-4 accent-accent" />
            Every fleet, including new ones
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input type="radio" name="scope" checked={!every} onChange={() => setScope([fleets[0]?.id ?? ''])} className="size-4 accent-accent" disabled={role === 'Owner admin'} />
            Only some
          </label>
          {!every && (
            <div className="ml-6 grid gap-1.5">
              {fleets.map((f) => (
                <label key={f.id} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input type="checkbox" checked={scope.includes(f.id)} onChange={(e) => setScope(e.target.checked ? [...scope, f.id] : scope.filter((x) => x !== f.id))} className="size-4 accent-accent" />
                  {f.name}
                </label>
              ))}
            </div>
          )}
          {role === 'Owner admin' && <p className="text-xs text-muted">An owner sees every fleet.</p>}
        </fieldset>
        {error && <Notice tone="critical">{error}</Notice>}
      </form>
    </Modal>
  )
}
