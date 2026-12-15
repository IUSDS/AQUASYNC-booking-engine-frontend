import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { FormPanel } from '../../../../ui/FormPanel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { EmptyState } from '../../../../ui/EmptyState'
import { TextLink } from '../../../../ui/TextLink'
import { Field, Input, Select, Textarea } from '../../../../ui/Field'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { StaleNotice } from '../../../../ui/StaleNotice'
import { StatusBadge } from '../../../../components/StatusBadge'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { crewCommitments, crewEligibility, lookup, tripFor } from '../../../../domain/bookings'
import { EMPLOYMENT, NEVER, awayLabel, awayOn, certificateStatus, kindOf, priorityLabel, roleProblem, rolesLabel } from '../../../../domain/crew'
import { CREW_ROLES } from '../../../../domain/yachts'
import { ASSIGNMENT_STATE } from '../../../../domain/status'
import { formatCalendarDate, formatDateTime, formatTime, localDate } from '../../../../domain/time'
import {
  attachCrewCertificateFile,
  crewCertificateFileUrl,
  deleteCrewMember,
  loadCrewCertificateFiles,
  removeCertificate,
  removeCrewCertificateFile,
  removeUnavailability,
  saveCrewMember,
  saveQualifications,
  setCrewStatus,
} from '../../../../api/crew'
import { actorName } from '../../../../api/audit'
import { CONNECTED, canStore, loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { crewPermissions } from '../permissions'
import { CertificateDialog, TimeOffDialog } from './TimeOffDialog'
import { cx } from '../../../../lib/cx'
import { BookingLink } from '../../../../components/BookingLink'

/**
 * A crew member (PRD §11.3 Screen 24): who they are and how they're
 * employed, the certificates that decide what they can crew, the yachts
 * they're checked out on with their rank on each, their time away, and every
 * trip they're on — each re-checked, so a lapsed certificate or new time off
 * shows against the trip it breaks.
 *
 * A certificate can carry its file (a scan, a CV), viewed, replaced or
 * removed here. Time away can be changed as well as removed. Someone entered
 * by mistake — never put on a trip — can be deleted.
 */
export function CrewMemberPage() {
  const { crewId = 'new' } = useParams()
  const state = useWorkspace()
  // The editor starts from the person as loaded, with the yachts they're checked out on.
  const loads = /** @type {const} */ ([['crew', 'Crew'], ['yachts', 'Yachts']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')
  if (waiting) return <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />
  return <CrewMemberEditor key={crewId} crewId={crewId} />
}

/** @param {import('../../../../api/store').WorkspaceState['crew'][number] | null} c */
const detailsOf = (c) => ({
  name: c?.name ?? '',
  email: c?.email ?? '',
  phone: c?.phone ?? '',
  roles: c?.roles ?? ['Captain'],
  employment: c?.employment ?? 'staff',
  maxDailyHours: String(c?.maxDailyHours ?? 12),
  notes: c?.notes ?? '',
})

/** @param {{ crewId: string }} props */
function CrewMemberEditor({ crewId }) {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const perms = crewPermissions(state.session.role)
  const person = crewId === 'new' ? null : (state.crew.find((c) => c.id === crewId) ?? null)
  const [base, setBase] = useState(() => ({ at: person?.updatedAt ?? null, values: detailsOf(person) }))
  const [draft, setDraft] = useState(base.values)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [saving, setSaving] = useState(false)
  // Connected, a crew member keeps no history and no reasons.
  const history = canStore('crewHistory')
  const [dialog, setDialog] = useState(
    /** @type {{ kind: 'cert', certId: string | null } | { kind: 'removeCert', certId: string } | { kind: 'away', awayId?: string } | { kind: 'status' } | { kind: 'delete' } | null} */ (null),
  )

  if (crewId !== 'new' && !person) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="users" title="Nobody here" action={<TextLink to="/crew/roster">Back to the roster</TextLink>}>
          They may have been removed, or the link is from another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(base.values)
  const stale = Boolean(person && base.at && person.updatedAt !== base.at)
  const lastChange = person?.audit.filter((e) => base.at && e.at > base.at).at(-1)
  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
  }
  const save = async () => {
    setSaving(true)
    const result = await saveCrewMember(person?.id ?? null, { ...draft, maxDailyHours: Number(draft.maxDailyHours) }, base.at)
    setSaving(false)
    if (!result.ok) return setError(result.error)
    toast(person ? 'Details saved' : `${draft.name.trim()} added to the roster`)
    if (!person) return navigate(`/crew/people/${result.id}`, { replace: true })
    setBase({ at: result.updatedAt ?? null, values: draft })
  }
  const done = (/** @type {string} */ m) => {
    setDialog(null)
    toast(m)
  }

  const today = state.workspace.today
  const commitments = person
    ? crewCommitments(state, person.id)
        .filter(({ booking }) => booking.ends_at > state.workspace.now)
        .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
    : []
  const away = person ? state.crewUnavailability.filter((u) => u.crewId === person.id && u.to >= today).sort((a, b) => a.from.localeCompare(b.from)) : []
  const blocked = person ? person.roles.map((r) => roleProblem(person, r, { date: today, guests: 1 })).filter(Boolean) : []
  const awayNow = person ? awayOn(state.crewUnavailability, person.id, today) : null
  // Ever put on a trip, released and declined offers included — that's history, so they're taken off the roster rather than deleted.
  const everCrewed = person ? state.bookings.some((b) => b.assignments.some((a) => a.crewId === person.id)) : false

  return (
    <>
      <Link to="/crew/roster" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Crew roster
      </Link>
      <PageHeader
        className="mt-4"
        eyebrow={person ? `Crew · ${EMPLOYMENT[/** @type {keyof typeof EMPLOYMENT} */ (person.employment)]}` : 'Crew'}
        title={person?.name ?? 'Add a crew member'}
        sub={person ? `${rolesLabel(person)} · up to ${person.maxDailyHours} h a day · ${person.email}` : 'Their details first — then certificates and the yachts they’re checked out on.'}
        actions={
          person &&
          perms.roster && (
            <>
              {!everCrewed && (
                <Button variant="danger" onClick={() => setDialog({ kind: 'delete' })}>
                  Delete
                </Button>
              )}
              <Button onClick={() => setDialog({ kind: 'status' })}>{person.status === 'active' ? 'Take off the roster' : 'Put back on the roster'}</Button>
              <Button variant="primary" onClick={() => setDialog({ kind: 'away' })}>
                <Icon name="calendar" size={16} />
                Record time away
              </Button>
            </>
          )
        }
      >
        {person && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            <StatusBadge status={person.status !== 'active' ? 'Inactive' : blocked.length === person.roles.length ? 'Not eligible' : awayNow ? 'Away' : 'Active'} />
            {awayNow && <StatusBadge status={awayLabel(awayNow)} />}
          </div>
        )}
      </PageHeader>

      {stale && (
        <StaleNotice
          className="mb-5"
          thing="crew member"
          change={lastChange ? { actor: lastChange.actor, when: formatDateTime(lastChange.at, state.workspace.timezone, 'medium') } : null}
          you={actorName(state)}
          dirty={dirty}
          onLoad={() => {
            const values = detailsOf(person)
            setBase({ at: person?.updatedAt ?? null, values })
            setDraft(values)
          }}
        />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          <FormPanel
            title="Details"
            sub="How the crew app reaches them, what they work as, and their daily limit — the board won’t give anyone more."
            canEdit={perms.roster}
            readOnlyNote="Only an owner or operations staff change crew records."
            dirty={dirty && !stale}
            error={error}
            saveLabel={person ? 'Save details' : 'Add to roster'}
            busy={saving}
            onSave={save}
            onDiscard={() => setDraft(base.values)}
          >
            <div className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-1">
              <Field label="Name" required>
                <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="Email" required hint="They sign in to the crew app with it.">
                <Input type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
              </Field>
              <Field label="Phone">
                <Input type="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
              </Field>
            </div>
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 text-[13px] font-medium text-ink-soft">Works as</legend>
              <div className="flex flex-wrap gap-2">
                {CREW_ROLES.map((r) => {
                  const on = draft.roles.includes(r)
                  return (
                    <label key={r} className={cx('flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[13px]', on ? 'border-accent/40 bg-accent-wash/60' : 'border-field-line bg-white text-muted')}>
                      <input type="checkbox" checked={on} onChange={(e) => set({ roles: e.target.checked ? [...draft.roles, r] : draft.roles.filter((x) => x !== r) })} className="size-3.5 accent-accent" />
                      {r}
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <div className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-1">
              <Field label="Employment">
                <Select value={draft.employment} onChange={(e) => set({ employment: e.target.value })}>
                  {Object.entries(EMPLOYMENT).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Daily limit · hours" required hint="Trip time a day, all trips together.">
                <Input type="number" inputMode="numeric" min={4} max={16} value={draft.maxDailyHours} onChange={(e) => set({ maxDailyHours: e.target.value })} />
              </Field>
            </div>
            <Field label="Notes for staff">
              <Textarea rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </FormPanel>

          {person && (
            <CertificatesPanel
              person={person}
              today={today}
              canEdit={perms.roster}
              onAdd={() => setDialog({ kind: 'cert', certId: null })}
              onRenew={(certId) => setDialog({ kind: 'cert', certId })}
              onRemove={(certId) => setDialog({ kind: 'removeCert', certId })}
              onMessage={toast}
            />
          )}
          {person && <QualificationsPanel key={JSON.stringify(person.qualifications)} state={state} person={person} canEdit={perms.roster} onSaved={toast} />}

          {person && (
            <Panel>
              <PanelHead title="Trips" sub="Every trip they’re proposed for, offered or on — re-checked against today’s certificates and time away." />
              {commitments.length ? (
                <ul className="divide-y divide-line-soft/70">
                  {commitments.map(({ booking: b, assignment: a }) => {
                    const check = crewEligibility(state, person, tripFor(b, a.role))
                    return (
                      <li key={`${b.id}-${a.id}`} className="flex flex-wrap items-center justify-between gap-3 px-[25px] py-3.5 max-[600px]:px-4">
                        <span className="min-w-0">
                          <BookingLink bookingId={b.id} tab="crew" className="font-medium hover:text-accent hover:underline">
                            {formatCalendarDate(localDate(b.starts_at, b.timezone), 'weekday')} · {formatTime(b.starts_at, b.timezone)}
                          </BookingLink>
                          <span className="block text-xs text-muted">
                            {a.role} · {lookup(state).yachts.get(b.yachtId)?.name} · {b.id} · {b.guests.length} guests
                          </span>
                          {!check.ok && <span className="block text-xs font-medium text-status-critical-fg">Conflict: {check.problems[0]}</span>}
                        </span>
                        <StatusBadge status={ASSIGNMENT_STATE[/** @type {keyof typeof ASSIGNMENT_STATE} */ (a.state)]} />
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="px-[25px] pb-6 text-[13px] text-muted">Not on any upcoming trip.</p>
              )}
            </Panel>
          )}
        </div>

        {person && (
          <aside className="grid gap-5">
            <Panel className="mb-0">
              <PanelHead title="Time away" />
              {away.length ? (
                <ul className="divide-y divide-line-soft/70 text-[13px]">
                  {away.map((u) => (
                    <li key={u.id} className="flex items-start justify-between gap-3 px-[25px] py-3 max-[600px]:px-4">
                      <span>
                        {awayLabel(u)}
                        {u.note && <span className="block text-xs text-muted">{u.note}</span>}
                      </span>
                      {perms.roster && (
                        <span className="flex shrink-0 gap-1.5">
                          <Button size="small" onClick={() => setDialog({ kind: 'away', awayId: u.id })} aria-label={`Change ${awayLabel(u)}`}>
                            Edit
                          </Button>
                          <Button
                            size="small"
                            onClick={async () => {
                              const r = await removeUnavailability(u.id)
                              toast(r.ok ? 'Time away removed' : r.error)
                            }}
                          >
                            Remove
                          </Button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <PanelBody className="text-[13px] text-muted">Nothing booked off.</PanelBody>
              )}
            </Panel>
            {history && (
              <Panel className="mb-0">
                <PanelHead title="History" />
                <PanelBody>
                  <AuditTimeline events={person.audit} timeZone={state.workspace.timezone} />
                </PanelBody>
              </Panel>
            )}
          </aside>
        )}
      </div>

      {person && dialog?.kind === 'cert' && (
        <CertificateDialog
          person={person}
          cert={dialog.certId ? (person.certificates.find((c) => c.id === dialog.certId) ?? null) : null}
          today={today}
          kinds={/** @type {any} */ (state).crewCertificateKinds ?? []}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
      {person && dialog?.kind === 'removeCert' && (
        <ReasonDialog
          title="Remove this certificate?"
          notice={`Use this for a certificate added in error — it goes for good${/** @type {any} */ (person.certificates.find((c) => c.id === dialog.certId))?.file ? ', with its file' : ''}. Any trip that needed it stays assigned and shows a conflict.`}
          tone="warning"
          label="Why is it removed?"
          askReason={history}
          confirmLabel="Remove certificate"
          confirmVariant="destructive"
          onConfirm={(reason) => removeCertificate(person.id, dialog.certId, { reason })}
          onClose={() => setDialog(null)}
          onDone={() => done('Certificate removed')}
        />
      )}
      {person && dialog?.kind === 'away' && (
        <TimeOffDialog state={state} crewId={person.id} away={dialog.awayId ? (state.crewUnavailability.find((u) => u.id === dialog.awayId) ?? null) : null} onClose={() => setDialog(null)} onDone={done} />
      )}
      {person && dialog?.kind === 'delete' && (
        <DeleteDialog
          title={`Delete ${person.name}?`}
          description={rolesLabel(person)}
          confirmLabel="Delete crew member"
          onConfirm={() => deleteCrewMember(person.id)}
          onClose={() => setDialog(null)}
          onDone={() => {
            toast(`${person.name} deleted`)
            navigate('/crew/roster')
          }}
          instead={
            person.status === 'active'
              ? {
                  label: 'Take them off the roster instead',
                  run: () => ({ ok: true }),
                  done: () => setDialog({ kind: 'status' }),
                }
              : null
          }
        >
          <p className="text-[13px] text-ink-soft">
            For someone entered by mistake, or twice. Their certificates{person.certificates.length ? ` (${person.certificates.length})` : ''}, files, yachts and time away go with them. Anyone who has crewed a trip is taken off the roster instead, so the record stays.
          </p>
        </DeleteDialog>
      )}
      {person && dialog?.kind === 'status' && (
        <ReasonDialog
          title={person.status === 'active' ? `Take ${person.name} off the roster?` : `Put ${person.name} back on the roster?`}
          notice={person.status === 'active' ? 'They stop appearing as a candidate for any trip. Their history stays. Anyone still on trips has to be replaced first.' : 'They appear as a candidate again wherever they’re qualified and certified.'}
          tone={person.status === 'active' ? 'warning' : 'info'}
          label={person.status === 'active' ? 'Why?' : 'Note (optional)'}
          askReason={history}
          confirmLabel={person.status === 'active' ? 'Take off roster' : 'Put back on roster'}
          onConfirm={(reason) => setCrewStatus(person.id, { status: person.status === 'active' ? 'inactive' : 'active', reason })}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            const said = person.status === 'active' ? `${person.name} is off the roster` : `${person.name} is back on the roster`
            done('warning' in r && r.warning ? `${said} · ${r.warning}` : said)
          }}
        />
      )}
    </>
  )
}

/** "1.2 MB". @param {number} bytes */
const size = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/**
 * @param {{
 *   person: import('../../../../api/store').WorkspaceState['crew'][number],
 *   today: string,
 *   canEdit: boolean,
 *   onAdd: () => void,
 *   onRenew: (certId: string) => void,
 *   onRemove: (certId: string) => void,
 *   onMessage: (message: string) => void,
 * }} props
 */
function CertificatesPanel({ person, today, canEdit, onAdd, onRenew, onRemove, onMessage }) {
  const certs = [...person.certificates].sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))
  const [busy, setBusy] = useState(/** @type {string | null} */ (null))
  const [target, setTarget] = useState(/** @type {string | null} */ (null))
  const fileInput = useRef(/** @type {HTMLInputElement | null} */ (null))

  // Connected, the roster doesn't say which certificates have a file; ask when the page opens.
  useEffect(() => {
    loadCrewCertificateFiles(person.id)
  }, [person.id, person.certificates.length])

  /** @param {string} certId */
  const pick = (certId) => {
    setTarget(certId)
    fileInput.current?.click()
  }
  /** @param {import('react').ChangeEvent<HTMLInputElement>} event */
  const attach = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !target) return
    const had = Boolean(/** @type {any} */ (person.certificates.find((c) => c.id === target))?.file)
    setBusy(target)
    const result = await attachCrewCertificateFile(person.id, target, file)
    setBusy(null)
    onMessage(result.ok ? `File ${had ? 'replaced' : 'attached'}` : result.error)
  }
  /** @param {string} certId @param {string} label */
  const removeFile = async (certId, label) => {
    setBusy(certId)
    const result = await removeCrewCertificateFile(person.id, certId)
    setBusy(null)
    onMessage(result.ok ? `${label} file removed — the certificate stays on file` : result.error)
  }
  /** Opened before the fetch, so the browser treats it as the click's window. @param {any} cert */
  const view = async (cert) => {
    const tab = window.open('', '_blank')
    const result = await crewCertificateFileUrl(cert)
    if (!result.ok) {
      tab?.close()
      return onMessage(result.error)
    }
    if (tab) tab.location.href = result.url
    else window.location.assign(result.url)
    if (result.revoke) setTimeout(() => URL.revokeObjectURL(result.url), 60000)
  }
  const missing = person.roles.map((r) => ({ role: r, problem: roleProblem(person, r, { date: today, guests: 1 }) })).filter((x) => x.problem)
  return (
    <Panel>
      <PanelHead
        title="Certificates"
        sub="What each role needs on the trip date: a captain’s licence and first aid; STCW for mates and deckhands."
        action={
          canEdit && (
            <Button size="small" variant="primary" onClick={onAdd}>
              <Icon name="plus" size={15} />
              Add certificate
            </Button>
          )
        }
      />
      {missing.map((m) => (
        <p key={m.role} className="mx-[25px] mb-3 rounded-xl bg-status-critical-bg/60 px-3.5 py-2.5 text-[13px] text-status-critical-fg max-[600px]:mx-4">
          Can’t work as a {m.role.toLowerCase()} today — {m.problem?.charAt(0).toLowerCase()}
          {m.problem?.slice(1)}.
        </p>
      ))}
      {certs.length ? (
        <ul className="divide-y divide-line-soft/70">
          {certs.map((c) => {
            const st = certificateStatus(c, today)
            // On the sample workspace a certificate without a file simply has none; connected, undefined means not asked yet.
            const file = /** @type {any} */ (c).file ?? (CONNECTED ? undefined : null)
            const label = kindOf(c.kind).label
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-[25px] py-3.5 max-[600px]:px-4">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{label}</span>
                  <span className="block text-xs text-muted">
                    {canStore('certificateNumbers') && `${c.number || 'No number'} · ${c.issuer || 'Issuer not recorded'} · `}
                    {c.issuedOn ? `issued ${formatCalendarDate(c.issuedOn, 'medium')}` : 'issue date not recorded'}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    {file === undefined ? (
                      <span className="text-muted">Checking for a file…</span>
                    ) : file ? (
                      <>
                        <Icon name="book" size={13} className="text-muted" />
                        <span className="max-w-[220px] truncate">{file.name}</span>
                        <span className="text-muted">· {size(file.size)}</span>
                        <button type="button" className="font-medium text-accent hover:underline" onClick={() => view(c)} aria-label={`View the ${label} file`}>
                          View
                        </button>
                        {canEdit && (
                          <>
                            <button type="button" className="font-medium text-accent hover:underline disabled:opacity-50" disabled={busy === c.id} onClick={() => pick(c.id)} aria-label={`Replace the ${label} file`}>
                              Replace
                            </button>
                            <button type="button" className="font-medium text-status-critical-fg hover:underline disabled:opacity-50" disabled={busy === c.id} onClick={() => removeFile(c.id, label)} aria-label={`Remove the ${label} file`}>
                              Remove file
                            </button>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="text-muted">No file</span>
                        {canEdit && (
                          <button type="button" className="font-medium text-accent hover:underline disabled:opacity-50" disabled={busy === c.id} onClick={() => pick(c.id)} aria-label={`Attach a file to the ${label}`}>
                            Attach a file
                          </button>
                        )}
                      </>
                    )}
                    {busy === c.id && <span className="text-muted">Saving…</span>}
                  </span>
                </span>
                <span className="text-right text-[13px]">
                  <StatusBadge status={st.badge} />
                  <span className={cx('mt-1 block text-xs', st.key === 'expired' ? 'text-status-critical-fg' : st.key === 'valid' ? 'text-muted' : 'text-status-warning-fg')}>{st.label}</span>
                </span>
                {canEdit && (
                  <span className="flex gap-1.5">
                    <Button size="small" onClick={() => onRenew(c.id)}>
                      {c.expiresOn === NEVER ? 'Edit' : 'Renew'}
                    </Button>
                    <Button size="small" onClick={() => onRemove(c.id)}>
                      Remove
                    </Button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <PanelBody className="text-[13px] text-muted">No certificates on file — they can’t be assigned to a role that needs one.</PanelBody>
      )}
      <input ref={fileInput} type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={attach} tabIndex={-1} aria-hidden="true" />
    </Panel>
  )
}

/**
 * Where they're checked out, and their rank on each yacht.
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   person: import('../../../../api/store').WorkspaceState['crew'][number],
 *   canEdit: boolean,
 *   onSaved: (message: string) => void,
 * }} props
 */
function QualificationsPanel({ state, person, canEdit, onSaved }) {
  const yachts = lookup(state).yachtList.filter((y) => y.status !== 'retired')
  const [rows, setRows] = useState(() => yachts.map((y) => ({ yachtId: y.id, on: person.qualifications.some((q) => q.yachtId === y.id), priority: String(person.qualifications.find((q) => q.yachtId === y.id)?.priority ?? 2) })))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const initial = JSON.stringify(yachts.map((y) => ({ yachtId: y.id, on: person.qualifications.some((q) => q.yachtId === y.id), priority: String(person.qualifications.find((q) => q.yachtId === y.id)?.priority ?? 2) })))
  const dirty = JSON.stringify(rows) !== initial
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const result = await saveQualifications(person.id, rows.filter((r) => r.on).map((r) => ({ yachtId: r.yachtId, priority: Number(r.priority) })))
    setBusy(false)
    if (!result.ok) return setError(result.error)
    setError(null)
    onSaved('Qualifications saved')
  }
  return (
    <FormPanel
      title="Yachts"
      sub="Checked out means they know the boat. Rank 1 is the regular crew the board suggests first."
      canEdit={canEdit}
      dirty={dirty}
      error={error}
      saveLabel="Save qualifications"
      busy={busy}
      onSave={save}
      onDiscard={() => setRows(JSON.parse(initial))}
    >
      <ul className="grid gap-2">
        {rows.map((r, i) => {
          const yacht = yachts.find((y) => y.id === r.yachtId)
          return (
            <li key={r.yachtId} className={cx('flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-2.5', r.on ? 'border-accent/30 bg-accent-wash/30' : 'border-field-line bg-white/70')}>
              <label className="flex min-w-[200px] flex-1 cursor-pointer items-center gap-2.5 text-[13px]">
                <input type="checkbox" checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} className="size-4 accent-accent" />
                <span className="font-medium">{yacht?.name}</span>
                <span className="text-xs text-muted">{yacht?.model}</span>
              </label>
              {r.on && (
                <span className="w-[180px]">
                  <Select aria-label={`Rank on ${yacht?.name}`} value={r.priority} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, priority: e.target.value } : x)))} className="py-2">
                    {[1, 2, 3, 4, 5].map((p) => (
                      <option key={p} value={String(p)}>
                        {p} · {priorityLabel(p)}
                      </option>
                    ))}
                  </Select>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </FormPanel>
  )
}
