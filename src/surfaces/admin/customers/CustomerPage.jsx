import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Panel, PanelBody, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Notice } from '../../../ui/Notice'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { TextLink } from '../../../ui/TextLink'
import { Field, Textarea } from '../../../ui/Field'
import { StatusBadge } from '../../../components/StatusBadge'
import { BookingsTable } from '../../../components/BookingsTable'
import { AuditTimeline } from '../../../components/AuditTimeline'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { actorName } from '../../../api/audit'
import { addNote, deleteCustomer, readCustomer, removeNote, saveCustomerOnline, setCustomerArchived } from '../../../api/customers'
import { CONNECTED, canStore, waitingOn } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { bookingView } from '../../../domain/bookings'
import { CONSENT_SOURCES, LANGUAGES, RETENTION_YEARS, consentLabel, consentNow, customerSummary, isErased } from '../../../domain/customers'
import { formatMoney } from '../../../domain/money'
import { formatCalendarDate, formatDateTime, localDate, relativeDay } from '../../../domain/time'
import { customerPermissions } from './permissions'
import { CustomerDialog } from './CustomerDialog'
import { TagsDialog } from './CustomerDialogs'
import { ConsentsTab } from './ConsentsTab'
import { PrivacyTab } from './PrivacyTab'
import { PaymentsTab } from './PaymentsTab'

const TABS = [
  { path: '', label: 'Trips & quotes' },
  { path: 'payments', label: 'Payments' },
  { path: 'notes', label: 'Notes' },
  { path: 'consents', label: 'Consents' },
  { path: 'privacy', label: 'Privacy' },
  { path: 'history', label: 'History' },
]

/** What's left to show of an erased record. */
const ERASED_TABS = ['', 'history']

/**
 * Customer 360 (PRD §11.3 Screen 30, SDD §3.11): one person — their trips and
 * quotes, what they've agreed to hear from us, what the team knows about
 * them, and their privacy requests. Everything about them is derived from
 * their bookings except what only the record can hold: contact details,
 * tags, notes and consents.
 *
 * Connected, the booking service keeps contact details, a company name and
 * one set of notes; a customer it's done with is archived, or deleted if
 * nothing refers to them.
 */
export function CustomerPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['customers', 'bookings', 'quotes'])
  if (waiting) return <ModuleLoad {...waiting} />
  return <Customer />
}

function Customer() {
  const { customerId = '', tab = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState(/** @type {null | 'edit' | 'tags' | 'archive' | 'delete'} */ (null))
  const [reading, setReading] = useState(false)
  const c = state.customers.find((x) => x.id === customerId)
  const perms = customerPermissions(state.session.role)
  // Connected, the list they came from has no postal code, country or language: read the rest of the record.
  const known = !CONNECTED || !c || Boolean(/** @type {any} */ (c).detailed)
  useEffect(() => {
    if (!known) void readCustomer(customerId)
  }, [known, customerId])

  // Never open the form on a record that's only part read: saving it would write those fields as blank.
  const edit = async () => {
    if (!known) {
      setReading(true)
      const r = await readCustomer(customerId)
      setReading(false)
      if (!r.ok) return toast(r.error)
    }
    setDialog('edit')
  }

  if (!c) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="users" title="No such customer" action={<TextLink to="/customers">Back to customers</TextLink>}>
          The link may be from another workspace.
        </EmptyState>
      </Panel>
    )
  }
  const erased = isErased(c)
  const tabs = erased ? TABS.filter((t) => ERASED_TABS.includes(t.path)) : TABS.filter((t) => (t.path === 'consents' || t.path === 'history' ? canStore('customerProfile') : t.path === 'privacy' ? canStore('customerPrivacy') : t.path === 'payments' ? CONNECTED : true))
  if (!tabs.some((t) => t.path === tab)) return <Navigate to={`/customers/${c.id}`} replace />

  const today = state.workspace.today
  const x = customerSummary(state, c)
  const upcomingAhead = x.bookings.filter((b) => ['quote', 'held', 'pending_payment', 'confirmed'].includes(b.status) && b.starts_at > state.workspace.now).length
  const first = c.name.split(' ')[0]
  const marketing = consentNow(c, 'marketing_email')
  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }

  return (
    <>
      <Link to="/customers" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Customers
      </Link>
      <PageHeader
        className="mt-4"
        eyebrow={
          erased
            ? 'Customer · erased'
            : `Customer since ${formatCalendarDate(c.since, 'month')}${c.firstVia ? ` · ${c.firstVia.startsWith('added') ? c.firstVia : `first via ${c.firstVia}`}` : ''}`
        }
        title={c.name}
        sub={
          erased
            ? undefined
            : [
                c.email,
                c.phone,
                CONNECTED ? c.companyName : '',
                CONNECTED ? [/** @type {any} */ (c).postalCode, /** @type {any} */ (c).country].filter(Boolean).join(' ') : '',
                c.language && `Emails in ${LANGUAGES[/** @type {keyof typeof LANGUAGES} */ (c.language)] ?? c.language}`,
                CONNECTED && c.consents.some((x) => x.kind === 'marketing_email' && x.granted) ? 'Opted in to offers' : '',
              ]
                .filter(Boolean)
                .join(' · ')
        }
        actions={
          !erased && (
            <>
              {perms.edit && (
                <Button onClick={edit} disabled={reading}>
                  Edit details
                </Button>
              )}
              {perms.edit && CONNECTED && (
                <Button onClick={() => setDialog(c.archivedAt || x.bookings.length ? 'archive' : 'delete')}>{c.archivedAt ? 'Restore' : x.bookings.length ? 'Archive' : 'Delete'}</Button>
              )}
              {perms.book && !c.archivedAt && (
                <Button as={Link} to={`/bookings/new?customer=${c.id}`} variant="primary">
                  <Icon name="plus" size={16} />
                  New booking for {first}
                </Button>
              )}
            </>
          )
        }
      >
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <StatusBadge status={x.lifecycle} />
          {x.openRequests.length > 0 && <StatusBadge status="Request open" />}
          {CONNECTED && c.archivedAt && x.lifecycle !== 'Archived' && <StatusBadge status="Archived" />}
          {c.tags.map((t) => (
            <span key={t} className="rounded-full border border-accent/20 bg-accent-wash/60 px-2.5 py-1 text-[11px] font-medium text-tab-selected-fg">
              {t}
            </span>
          ))}
          {!erased && perms.edit && canStore('customerProfile') && (
            <button type="button" onClick={() => setDialog('tags')} className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-accent hover:bg-accent-wash">
              {c.tags.length ? 'Edit tags' : '+ Add tags'}
            </button>
          )}
        </div>
      </PageHeader>

      {erased && (
        <Notice title={`Erased ${formatDateTime(/** @type {string} */ (c.erasedAt), state.workspace.timezone, 'medium')}`} className="mb-5">
          Names, contact details, answers, notes and consents are gone. Their bookings keep the amounts, dates, payments and terms for statutory retention ({RETENTION_YEARS} years), under a pseudonym.
        </Notice>
      )}

      <StatStrip
        items={[
          { label: 'Trips sailed', value: x.sailed.length, hint: x.lastTrip ? `Last ${relativeDay(localDate(x.lastTrip.ends_at, x.lastTrip.timezone), today)}` : 'None yet' },
          {
            label: 'Upcoming',
            value: x.upcoming.length,
            hint: x.nextTrip ? `${x.nextTrip.id} · ${relativeDay(localDate(x.nextTrip.starts_at, x.nextTrip.timezone), today)}` : 'Nothing booked',
          },
          { label: 'Lifetime paid', value: formatMoney(x.lifetime), hint: `${x.booked.length} booking${x.booked.length === 1 ? '' : 's'}${x.cancelled.length ? ` · ${x.cancelled.length} cancelled` : ''}` },
          CONNECTED
            ? { label: 'Quotes', value: x.quotes.length, hint: x.openQuotes.length ? `${x.openQuotes.length} still open` : 'None open' }
            : {
                label: 'Marketing emails',
                value: erased ? '—' : consentLabel(c, 'marketing_email'),
                hint: marketing
                  ? `${CONSENT_SOURCES[/** @type {keyof typeof CONSENT_SOURCES} */ (marketing.source)] ?? marketing.source} · ${formatCalendarDate(localDate(marketing.at, state.workspace.timezone), 'medium')}`
                  : erased
                    ? 'Erased'
                    : 'Nothing sent until they say yes',
              },
        ]}
      />

      <Tabs
        label="Customer sections"
        className="mb-6"
        items={tabs.map((t) => ({
          key: t.path || 'trips',
          label: t.label,
          to: `/customers/${c.id}${t.path ? `/${t.path}` : ''}`,
          end: true,
          count: t.path === '' ? x.bookings.length || undefined : t.path === 'notes' ? c.notes.length || undefined : t.path === 'privacy' ? x.openRequests.length || undefined : undefined,
        }))}
      />

      {tab === '' && (
        <Panel>
          <PanelHead title="Trips & quotes" sub={erased ? 'Kept for the retention period, under a pseudonym.' : `Everything ${first} has booked or been quoted, newest first.`} />
          <BookingsTable
            rows={[...x.bookings].reverse().map((b) => bookingView(b, state))}
            today={today}
            label="Trips and quotes"
            empty={<EmptyState icon="book" title="Nothing booked yet">{perms.book ? 'Start a booking or a quote with “New booking”.' : undefined}</EmptyState>}
          />
        </Panel>
      )}
      {tab === 'payments' && <PaymentsTab customerId={c.id} first={first} state={state} />}
      {tab === 'notes' && (CONNECTED ? <ApiNotesTab customer={c} canEdit={perms.edit} /> : <NotesTab customer={c} canEdit={perms.edit} state={state} />)}
      {tab === 'consents' && <ConsentsTab customer={c} perms={perms} state={state} />}
      {tab === 'privacy' && <PrivacyTab customer={c} perms={perms} state={state} />}
      {tab === 'history' && (
        <Panel>
          <PanelHead title="History" sub="Every change to this record, with who made it." />
          <PanelBody>
            <AuditTimeline events={c.audit} timeZone={state.workspace.timezone} />
          </PanelBody>
        </Panel>
      )}

      {dialog === 'edit' && <CustomerDialog customer={c} upcoming={upcomingAhead} onClose={() => setDialog(null)} onDone={(m) => done(m)} />}
      {dialog === 'tags' && <TagsDialog customer={c} state={state} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === 'archive' && (
        <ReasonDialog
          title={c.archivedAt ? `Restore ${c.name}?` : `Archive ${c.name}?`}
          notice={
            c.archivedAt
              ? `${first} goes back on the customer list.`
              : `${first} leaves the customer list but keeps their trips and quotes. The booking service refuses while they have a trip on hold, confirmed or under way.`
          }
          label=""
          askReason={false}
          confirmLabel={c.archivedAt ? 'Restore' : 'Archive'}
          onConfirm={() => setCustomerArchived(c.id, !c.archivedAt)}
          onClose={() => setDialog(null)}
          onDone={() => done(c.archivedAt ? `${c.name} restored` : `${c.name} archived`)}
        />
      )}
      {dialog === 'delete' && (
        <ReasonDialog
          title={`Delete ${c.name}?`}
          notice={`${first} has no trips or quotes, so the record can go for good. It can’t be undone.`}
          tone="warning"
          label=""
          askReason={false}
          confirmLabel="Delete"
          confirmVariant="destructive"
          onConfirm={() => deleteCustomer(c.id)}
          onClose={() => setDialog(null)}
          onDone={() => {
            toast(`${c.name} deleted`)
            navigate('/customers')
          }}
        />
      )}
    </>
  )
}

/**
 * Internal notes — what the team should know next time. Never shown to the
 * customer.
 *
 * @param {{ customer: import('../../../api/store').WorkspaceState['customers'][number], canEdit: boolean, state: import('../../../api/store').WorkspaceState }} props
 */
function NotesTab({ customer: c, canEdit, state }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const me = actorName(state)

  /** @param {import('react').FormEvent} event */
  const submit = (event) => {
    event.preventDefault()
    const result = addNote(c.id, text)
    if (!result.ok) return setError(result.error)
    setText('')
    setError(null)
    toast('Note added')
  }

  return (
    <Panel>
      <PanelHead title="Notes" sub="For the team — never shown to the customer. Preferences, history, anything the next person on the phone should know." />
      <PanelBody className="grid gap-5">
        {canEdit && (
          <form onSubmit={submit} noValidate className="grid gap-3">
            <Field label="Add a note">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="e.g. Prefers morning departures; mild seasickness — offer a mid-ship seat" />
            </Field>
            {error && <Notice tone="critical">{error}</Notice>}
            <div>
              <Button type="submit" variant="primary">
                Add note
              </Button>
            </div>
          </form>
        )}
        {c.notes.length ? (
          <ul className="grid gap-3">
            {c.notes.map((n) => (
              <li key={n.id} className="rounded-[16px] bg-row-hover px-4 py-3.5">
                <p className="text-sm leading-relaxed whitespace-pre-line">{n.text}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  {n.by} · {formatDateTime(n.at, state.workspace.timezone, 'medium')}
                  {canEdit && (n.by === me || state.session.role === 'Owner admin') && (
                    <button
                      type="button"
                      className="font-semibold text-status-critical-fg hover:underline"
                      onClick={() => {
                        const result = removeNote(c.id, n.id)
                        toast(result.ok ? 'Note removed' : result.error)
                      }}
                    >
                      Remove
                    </button>
                  )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No notes yet.</p>
        )}
      </PanelBody>
    </Panel>
  )
}

/**
 * Connected, the booking service keeps one set of notes on a customer,
 * edited as a whole — never shown to the customer.
 *
 * @param {{ customer: import('../../../api/store').WorkspaceState['customers'][number], canEdit: boolean }} props
 */
function ApiNotesTab({ customer: c, canEdit }) {
  const toast = useToast()
  const [text, setText] = useState(c.apiNotes ?? '')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(false)
  const changed = text.trim() !== (c.apiNotes ?? '').trim()

  /** @param {import('react').FormEvent} event */
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await saveCustomerOnline(c.id, { name: c.name, email: c.email ?? '', phone: c.phone ?? '', notes: text })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    setError(null)
    toast('Notes saved')
  }

  return (
    <Panel>
      <PanelHead title="Notes" sub="For the team — never shown to the customer. Preferences, history, anything the next person on the phone should know." />
      <PanelBody>
        {canEdit ? (
          <form onSubmit={submit} noValidate className="grid gap-3">
            <Field label="Notes">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="e.g. Prefers morning departures; mild seasickness — offer a mid-ship seat" />
            </Field>
            {error && <Notice tone="critical">{error}</Notice>}
            <div>
              <Button type="submit" variant="primary" disabled={busy || !changed}>
                {busy ? 'Saving…' : 'Save notes'}
              </Button>
            </div>
          </form>
        ) : c.apiNotes ? (
          <p className="text-sm leading-relaxed whitespace-pre-line">{c.apiNotes}</p>
        ) : (
          <p className="text-sm text-muted">No notes yet.</p>
        )}
      </PanelBody>
    </Panel>
  )
}
