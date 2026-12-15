import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Button } from '../../../ui/Button'
import { Notice } from '../../../ui/Notice'
import { Tabs } from '../../../ui/Tabs'
import { EmptyState } from '../../../ui/EmptyState'
import { Field, Input } from '../../../ui/Field'
import { CellSub, Table, Td, Th } from '../../../ui/Table'
import { StatusBadge } from '../../../components/StatusBadge'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { resendDocuments } from '../../../api/bookings'
import { setRequirement } from '../../../api/documents'
import { CONNECTED, loadState } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { NewDocumentDialog } from './NewDocumentDialog'
import { DOCUMENT_KINDS, SIGNED_VIA, draftVersion, publishedVersion, requirementsMatrix, signatureQueue, signedCopies } from '../../../domain/documents'
import { formatCalendarDate, formatDateTime, relativeDay } from '../../../domain/time'
import { liveParams } from '../../../lib/url'
import { documentPermissions } from './permissions'
import { BookingLink } from '../../../components/BookingLink'

const VIEWS = [
  { path: '', label: 'Templates' },
  { path: 'requirements', label: 'By tour type' },
  { path: 'signatures', label: 'Waiting to be signed' },
  { path: 'signed', label: 'Signed copies' },
]

/**
 * Documents (PRD §11.3 Screen 31): the charter agreement, guest waiver and
 * safety briefing on the company letterhead, versioned; which tour types ask
 * for which; who still has to sign before their trip; and every signed copy,
 * exactly as it was signed.
 */
export function DocumentsPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/documents" replace />
  const perms = documentPermissions(state.session.role)
  const queue = signatureQueue(state)
  const signed = signedCopies(state)
  const drafts = state.documentTemplates.filter((t) => draftVersion(t)).length
  const soon = queue.filter((x) => x.date <= state.workspace.today).length
  const loads = /** @type {const} */ ([['documents', 'Documents'], ['tourTypes', 'Tour types']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = view === '' || view === 'requirements' ? (loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')) : undefined

  return (
    <>
      <PageHeader
        eyebrow="Guest services"
        title="Documents"
        sub="Versioned templates on your letterhead. A booking keeps the version it was sold with, and a signed copy never changes."
      />
      <StatStrip
        items={[
          { label: 'Templates', value: state.documentTemplates.length, hint: drafts ? `${drafts} with an unpublished draft` : 'All published' },
          { label: 'Waiting to be signed', value: queue.length, hint: soon ? `${soon} sailing today — sign on the dock tablet` : 'Upcoming trips', tone: soon ? 'alert' : 'default' },
          { label: 'Signed copies', value: signed.length, hint: 'Agreements and waivers on record' },
          { label: 'Letterhead', value: state.workspace.letterhead.legalName, hint: state.workspace.letterhead.address },
        ]}
      />
      <Tabs
        label="Documents sections"
        className="mb-6"
        items={VIEWS.map((v) => ({ key: v.path || 'templates', label: v.label, to: `/documents${v.path ? `/${v.path}` : ''}`, end: true, count: v.path === 'signatures' ? queue.length || undefined : undefined }))}
      />
      {waiting ? (
        <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />
      ) : (
        <>
          {view === '' && <TemplatesView state={state} canWrite={perms.write} />}
          {view === 'requirements' && <RequirementsView state={state} canEdit={perms.requirements} />}
        </>
      )}
      {view === 'signatures' && <QueueView state={state} queue={queue} canResend={perms.resend} />}
      {view === 'signed' && <SignedView state={state} rows={signed} />}
    </>
  )
}

/** @param {{ state: import('../../../api/store').WorkspaceState, canWrite: boolean }} props */
function TemplatesView({ state, canWrite }) {
  const matrix = requirementsMatrix(state)
  const [creating, setCreating] = useState(false)
  return (
    <>
      <Notice
        className="mb-5"
        action={
          CONNECTED && canWrite ? (
            <Button size="small" variant="primary" onClick={() => setCreating(true)}>
              New document
            </Button>
          ) : undefined
        }
      >
        The wording here is a starting point. Have your own counsel review each document before you rely on it.
      </Notice>
      {creating && <NewDocumentDialog state={state} onClose={() => setCreating(false)} />}
      {!state.documentTemplates.length && (
        <Panel>
          <EmptyState icon="book" title="No documents yet">
            Write the charter agreement, the guest waiver and the safety briefing your trips need. A tour type asks for a document once it’s published.
          </EmptyState>
        </Panel>
      )}
      <div className="grid grid-cols-3 gap-4 max-[1100px]:grid-cols-1">
        {state.documentTemplates.map((t) => {
          const kind = /** @type {keyof typeof DOCUMENT_KINDS} */ (t.kind)
          const live = publishedVersion(t)
          const draft = draftVersion(t)
          const required = matrix.filter((m) => m.required[t.id]).length
          const upcoming = state.bookings.filter((b) => b.documentVersions?.[kind] && ['confirmed', 'checked_in'].includes(b.status)).length
          return (
            <Panel key={t.id} className="mb-0 flex flex-col p-6">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-[19px] font-medium tracking-[-0.3px]">{t.name}</h2>
                <span className="flex flex-wrap justify-end gap-1">
                  {live && <StatusBadge status="Published" />}
                  {draft && <StatusBadge status="Draft" />}
                </span>
              </div>
              <p className="mt-1.5 text-[13px] text-muted">
                {DOCUMENT_KINDS[kind].who}.{/** @type {any} */ (t).code ? ` Code ${/** @type {any} */ (t).code}.` : ''}
              </p>
              <dl className="mt-4 grid flex-1 gap-2 text-[13px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">In force</dt>
                  <dd className="font-medium">{live ? `${live.version} · since ${formatCalendarDate(live.publishedAt?.slice(0, 10) ?? '', 'medium')}` : 'Nothing published'}</dd>
                </div>
                {draft && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Draft</dt>
                    <dd className="text-right">{draft.changeNote || 'Unpublished changes'}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Asked for by</dt>
                  <dd>
                    {required} of {matrix.length} tour types
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Upcoming trips using it</dt>
                  <dd>{upcoming}</dd>
                </div>
              </dl>
              <Button as={Link} to={`/documents/templates/${t.id}`} className="mt-5 self-start">
                Open {t.name.toLowerCase()}
              </Button>
            </Panel>
          )
        })}
      </div>
    </>
  )
}

/** @param {{ state: import('../../../api/store').WorkspaceState, canEdit: boolean }} props */
function RequirementsView({ state, canEdit }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const rows = requirementsMatrix(state)
  // Connected, only a published document can be asked for — one with nothing in force isn't a column yet.
  const docs = state.documentTemplates.filter((t) => !CONNECTED || publishedVersion(t) || rows.some((r) => r.required[t.id]))
  return (
    <Panel>
      <PanelHead title="Which tour types ask for which documents" sub="Changes apply to bookings made from now on. A booking already made keeps the documents it was sold with." />
      <Table label="Document requirements">
        <thead>
          <tr>
            <Th>Tour type</Th>
            {docs.map((t) => (
              <Th key={t.id}>{t.name}</Th>
            ))}
            <Th align="right">Trips ahead</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.experience.id}>
              <Td>
                <Link to={`/experiences/${r.experience.id}/experience`} className="font-medium hover:text-accent hover:underline">
                  {r.experience.name}
                </Link>
                <CellSub>{r.experience.status === 'published' ? 'Published' : r.experience.status}</CellSub>
              </Td>
              {docs.map((t) => (
                <Td key={t.id}>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] has-disabled:cursor-default">
                    <input
                      type="checkbox"
                      checked={r.required[t.id]}
                      disabled={!canEdit || busy}
                      aria-label={`${t.name} for ${r.experience.name}`}
                      onChange={async (e) => {
                        const on = e.target.checked
                        setBusy(true)
                        const result = await setRequirement(r.experience.id, t.id, on)
                        setBusy(false)
                        toast(result.ok ? `${t.name} ${on ? 'now required' : 'no longer required'} for ${r.experience.name} · new bookings` : result.error)
                      }}
                      className="size-[18px] accent-accent"
                    />
                    {r.required[t.id] ? 'Required' : 'Not asked'}
                  </label>
                </Td>
              ))}
              <Td align="right" className="tabular-nums">
                {r.upcoming}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}

/**
 * @param {{ state: import('../../../api/store').WorkspaceState, queue: ReturnType<typeof signatureQueue>, canResend: boolean }} props
 */
function QueueView({ state, queue, canResend }) {
  const toast = useToast()
  const today = state.workspace.today
  if (!queue.length) {
    return (
      <Panel>
        <EmptyState icon="check" title="Everything is signed">
          Every trip ahead has its agreement and waivers.
        </EmptyState>
      </Panel>
    )
  }
  return (
    <Panel>
      <PanelHead title="Waiting to be signed" sub="Guests sign from the link in their confirmation email, in My Trips, or on the dock tablet at check-in. Departing soonest first." />
      <Table label="Waiting to be signed">
        <thead>
          <tr>
            <Th>Booking</Th>
            <Th>Departs</Th>
            <Th>Agreement</Th>
            <Th>Waivers</Th>
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {queue.map((x) => (
            <tr key={x.booking.id}>
              <Td>
                <BookingLink bookingId={x.booking.id} tab="documents" className="font-medium text-accent hover:underline">
                  {x.booking.id}
                </BookingLink>
                <CellSub>{x.contact?.name}</CellSub>
              </Td>
              <Td className="whitespace-nowrap">
                <span className="first-letter:uppercase">{relativeDay(x.date, today)}</span>
                <CellSub>{formatDateTime(x.booking.starts_at, x.booking.timezone)}</CellSub>
              </Td>
              <Td>{x.docs.agreementRequired ? <StatusBadge status={x.docs.agreementSigned ? 'Signed' : 'Awaiting signature'} /> : <span className="text-muted">Not asked</span>}</Td>
              <Td>
                {x.docs.waiversRequired ? (
                  <>
                    {x.docs.waiversSigned} of {x.docs.waiversTotal} signed
                    {x.docs.waiversSigned < x.docs.waiversTotal && <CellSub>{x.docs.waiversTotal - x.docs.waiversSigned} to go</CellSub>}
                  </>
                ) : (
                  <span className="text-muted">Not asked</span>
                )}
              </Td>
              <Td align="right">
                {CONNECTED ? (
                  <Button as={BookingLink} bookingId={x.booking.id} tab="documents" size="small">
                    Open
                  </Button>
                ) : x.date === today ? (
                  <Button as={Link} to={`/day-sheet/check-in/${x.booking.id}`} size="small">
                    Sign at check-in
                  </Button>
                ) : (
                  canResend && (
                    <Button
                      size="small"
                      onClick={() => {
                        const r = resendDocuments(x.booking.id)
                        toast(r.ok ? `Documents re-sent to ${x.contact?.email}` : r.error)
                      }}
                    >
                      Resend
                    </Button>
                  )
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}

/** @param {{ state: import('../../../api/store').WorkspaceState, rows: ReturnType<typeof signedCopies> }} props */
function SignedView({ state, rows }) {
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const shown = rows.filter((r) => !q || `${r.booking.id} ${r.signer} ${r.who}`.toLowerCase().includes(q))
  const tz = state.workspace.timezone
  return (
    <Panel>
      <div className="flex flex-wrap items-end justify-between gap-3 px-6 pt-6 pb-4 max-[600px]:px-4">
        <div>
          <h2 className="font-display text-[19px] font-medium tracking-[-0.3px]">Signed copies</h2>
          <p className="mt-1 text-[13px] text-muted">Each exactly as it was signed — the version, the text, and a fingerprint of it. Nothing here can be edited.</p>
        </div>
        <Field label="Find" className="w-[260px] max-[600px]:w-full">
          <Input
            type="search"
            value={params.get('q') ?? ''}
            placeholder="Booking or name"
            onChange={(e) => {
              const next = liveParams()
              if (e.target.value) next.set('q', e.target.value)
              else next.delete('q')
              setParams(next, { replace: true })
            }}
          />
        </Field>
      </div>
      {shown.length ? (
        <Table label="Signed copies">
          <thead>
            <tr>
              <Th>Signed</Th>
              <Th>Document</Th>
              <Th>Signed by</Th>
              <Th>Booking</Th>
              <Th>Fingerprint</Th>
              <Th>
                <span className="sr-only">Open</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.key}>
                <Td className="whitespace-nowrap">
                  {formatDateTime(r.signedAt, tz, 'medium')}
                  <CellSub>{SIGNED_VIA[/** @type {keyof typeof SIGNED_VIA} */ (r.via)] ?? r.via}</CellSub>
                </Td>
                <Td>
                  {'label' in r ? r.label : DOCUMENT_KINDS[r.kind].label}
                  <CellSub>{r.version}</CellSub>
                </Td>
                <Td>{r.signer}</Td>
                <Td>
                  <BookingLink bookingId={r.booking.id} tab="documents" className="font-medium text-accent hover:underline">
                    {r.booking.id}
                  </BookingLink>
                  <CellSub>{r.who}</CellSub>
                </Td>
                <Td className="font-mono text-xs text-ink-soft">{r.fingerprint ?? '—'}</Td>
                <Td align="right">
                  {'api' in r ? (
                    <Button as={BookingLink} bookingId={r.booking.id} tab="documents" size="small">
                      View copy
                    </Button>
                  ) : (
                    <Button as={Link} to={`/documents/signed/${r.booking.id}/${r.docKey}`} size="small">
                      View copy
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="book" title="No signed copies match">
          Try a booking reference or a name.
        </EmptyState>
      )}
    </Panel>
  )
}
