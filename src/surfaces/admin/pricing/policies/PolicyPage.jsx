import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { TextLink } from '../../../../ui/TextLink'
import { Field, Input, Textarea } from '../../../../ui/Field'
import { StaleNotice } from '../../../../ui/StaleNotice'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { Icon } from '../../../../ui/Icon'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { formatMoney, money } from '../../../../domain/money'
import { addDays, formatCalendarDate, formatDate, formatDateTime } from '../../../../domain/time'
import {
  POLICY_KINDS,
  bookingsOnPolicy,
  describeCancellation,
  describeDeposit,
  describeRebooking,
  describeWeather,
  nextVersion,
  policyProblem,
  refundPreview,
  tierWarning,
  weatherFromTreatment,
} from '../../../../domain/policy'
import { paymentSchedule } from '../../../../domain/pricing'
import { policyReach } from '../../../../domain/pricingViews'
import { deletePolicy, savePolicy, setPolicyArchived } from '../../../../api/policies'
import { CONNECTED, canStore, loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { StatusBadge } from '../../../../components/StatusBadge'
import { actorName } from '../../../../api/audit'
import { BLANK, policyDraft, policyInput } from './forms'
import { CancellationFields, DepositFields, WeatherFields } from './PolicyFields'
import { cx } from '../../../../lib/cx'

const FIELDS = { cancellation: CancellationFields, deposit: DepositFields, weather: WeatherFields }

/**
 * A policy in the library (PRD §11.3 Screen 17): the editor beside a live
 * plain-language preview — what the customer will read — and worked examples
 * on a real-sized booking. Publishing makes a new version; the editor says,
 * before the button, that only future bookings take it.
 *
 * Connected, saving goes to the booking service, which numbers a
 * cancellation policy's versions itself and keeps no history or notes; there
 * is no weather library — each cancellation policy carries its weather terms.
 */
export function PolicyPage() {
  const { kind = '', policyId = 'new' } = useParams()
  const state = useWorkspace()
  if (!(kind in POLICY_KINDS) || (kind === 'weather' && !canStore('weatherPolicies'))) return <Navigate to="/pricing/policies" replace />
  const load = loadState(state, 'policies')
  if (load !== 'ready') return <ModuleLoad state={load} error={state.sync.policies?.error} label="Policies" />
  return <PolicyEditor key={`${kind}/${policyId}`} kind={/** @type {keyof typeof POLICY_KINDS} */ (kind)} policyId={policyId} />
}

/** @param {{ kind: keyof typeof POLICY_KINDS, policyId: string }} props */
function PolicyEditor({ kind, policyId }) {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const list = /** @type {any[]} */ (state[/** @type {'cancellationPolicies'} */ (POLICY_KINDS[kind].collection)])
  const policy = policyId === 'new' ? null : (list.find((p) => p.id === policyId) ?? null)
  const [base, setBase] = useState(() => ({ at: policy?.publishedAt ?? null, values: policyDraft(kind, policy ?? BLANK[kind]) }))
  const [draft, setDraft] = useState(base.values)
  const [note, setNote] = useState('')
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(/** @type {'save' | 'archive' | null} */ (null))
  const [deleting, setDeleting] = useState(false)
  const versioned = canStore('policyHistory')

  if (policyId !== 'new' && !policy) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="book" title="No policy here" action={<TextLink to="/pricing/policies">Back to the policy library</TextLink>}>
          The link may be from another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const input = policyInput(kind, draft)
  const problem = policyProblem(kind, input)
  const dirty = JSON.stringify(draft) !== JSON.stringify(base.values)
  const stale = Boolean(policy && policy.publishedAt !== base.at)
  const lastChange = policy?.audit.filter((/** @type {{ at: string }} */ e) => base.at && e.at > base.at).at(-1)
  const agreed = policy ? bookingsOnPolicy(state, kind, policy.id) : []
  const reach = policy ? policyReach(state, kind, policy.id) : { experiences: [], offerings: [] }
  const version = policy ? nextVersion(policy.version) : '1.0'
  // Connected, a cancellation policy's next version is the API's next number, and only a new ladder makes one.
  const ladderChanged = kind === 'cancellation' && policy && JSON.stringify(input.tiers) !== JSON.stringify(policyInput(kind, base.values).tiers)
  const saveLabel = versioned
    ? `Publish v${version}`
    : !policy
      ? 'Create policy'
      : ladderChanged && policy.version
        ? `Save as v${Number(policy.version) + 1}`
        : 'Save policy'
  const Fields = FIELDS[kind]
  const set = (/** @type {object} */ patch) => {
    setDraft({ ...draft, ...patch })
    setError(null)
  }
  const loadLatest = () => {
    if (!policy) return
    const values = policyDraft(kind, policy)
    setBase({ at: policy.publishedAt, values })
    setDraft(values)
    setError(null)
  }
  const publish = async () => {
    setBusy('save')
    const result = await savePolicy(kind, policy?.id ?? null, input, { note, openedAt: base.at })
    setBusy(null)
    if (!result.ok) return setError(result.error)
    toast(result.version ? `${input.name.trim()} v${result.version} ${versioned ? 'published' : 'saved'}` : `${input.name.trim()} saved`)
    if (!policy) return navigate(`/pricing/policies/${kind}/${result.id}`, { replace: true })
    setBase({ at: result.publishedAt ?? null, values: draft })
    setNote('')
  }
  const archive = async () => {
    if (!policy) return
    const archiving = policy.status !== 'archived'
    setBusy('archive')
    const result = await setPolicyArchived(kind, policy.id, archiving)
    setBusy(null)
    if (!result.ok) return setError(result.error)
    toast(`${policy.name} ${archiving ? 'archived' : 'restored'}`)
  }

  return (
    <>
      <Link to={`/pricing/policies?kind=${kind}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Policy library
      </Link>

      <PageHeader
        className="mt-4"
        eyebrow={`${POLICY_KINDS[kind].label} policy`}
        title={policy ? policy.name : `New ${POLICY_KINDS[kind].label.toLowerCase()} policy`}
        sub={
          policy
            ? versioned
              ? `Version ${policy.version} · published ${formatDate(policy.publishedAt, state.workspace.timezone, 'medium')} by ${policy.publishedBy}`
              : `${policy.version ? `Version ${policy.version} · ` : ''}saved ${formatDate(policy.publishedAt, state.workspace.timezone, 'medium')}`
            : versioned
              ? 'Published as version 1.0. Tour types and offerings can then choose it.'
              : 'Tour types can choose it once it’s saved.'
        }
      >
        {policy?.status === 'archived' && (
          <div className="mt-4">
            <StatusBadge status="Archived" />
          </div>
        )}
      </PageHeader>

      {stale && (
        <StaleNotice
          className="mb-5"
          thing="policy"
          change={lastChange ? { actor: lastChange.actor, when: formatDateTime(lastChange.at, state.workspace.timezone, 'medium') } : null}
          you={actorName(state)}
          dirty={dirty}
          onLoad={loadLatest}
        />
      )}

      <Notice tone="warning" className="mb-5" title="Changes affect future bookings only">
        {policy
          ? agreed.length
            ? `${agreed.length} upcoming booking${agreed.length === 1 ? '' : 's'} agreed to this policy and keep${agreed.length === 1 ? 's' : ''} ${agreed.length === 1 ? 'its' : 'their'} copy — v${[...new Set(agreed.map((b) => /** @type {any} */ (b.terms)[kind].version))].join(', v')}. Their refunds are always worked out from that copy.`
            : 'No upcoming booking has agreed to it yet. Bookings confirmed after you publish take the new version.'
          : 'Bookings confirmed under it keep the version they agreed to, whatever is published later.'}
      </Notice>

      <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5 max-[1100px]:grid-cols-1">
        <div className="min-w-0">
          <Panel>
            <PanelHead title="Terms" sub={POLICY_KINDS[kind].label === 'Weather' ? 'Applies when we cancel for weather. Customer cancellations follow the cancellation policy.' : undefined} />
            <PanelBody className="grid gap-5 max-[600px]:px-4">
              <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
                <Field label="Name" required hint="Staff choose it by name on tour types and offerings.">
                  <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} />
                </Field>
                {versioned && (
                  <Field label="What it’s for" hint="Optional — one line for staff.">
                    <Input value={draft.summary} onChange={(e) => set({ summary: e.target.value })} />
                  </Field>
                )}
              </div>
              <Fields draft={draft} set={set} typeLocked={Boolean(policy)} />
            </PanelBody>
            <div className={cx('grid gap-3 border-t border-line-soft/70 bg-[#f8fafd]/95 px-[25px] py-4 max-[600px]:px-4', (dirty || error) && 'sticky bottom-0 z-10 backdrop-blur')}>
              {versioned && policy && dirty && (
                <Field label="What changed, and why" required hint={`Kept with v${policy.version} in the history.`}>
                  <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
              )}
              {error && <Notice tone="critical">{error}</Notice>}
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <p className="mr-auto text-xs text-muted" aria-live="polite">
                  {problem && dirty
                    ? problem
                    : !versioned
                      ? dirty
                        ? ladderChanged
                          ? 'A new ladder makes a new version on the booking service.'
                          : 'Saves to the booking service.'
                        : policy
                          ? 'Saved'
                          : 'Fill in the terms to save'
                      : dirty
                        ? `Publishing makes version ${version}`
                        : policy
                          ? `Version ${policy.version} is current`
                          : 'Fill in the terms to publish'}
                </p>
                {dirty && (
                  <Button
                    onClick={() => {
                      setDraft(base.values)
                      setError(null)
                    }}
                  >
                    Discard
                  </Button>
                )}
                <Button variant="primary" disabled={!dirty || Boolean(problem) || stale || busy !== null} onClick={publish}>
                  {busy === 'save' ? 'Saving…' : saveLabel}
                </Button>
              </div>
            </div>
          </Panel>

          {policy && (
            <Panel>
              <PanelHead title="Where it’s used" sub="Tour types pick one of each kind; offerings can pick their own cancellation and deposit terms." />
              <PanelBody className="grid grid-cols-2 gap-5 text-[13px] max-[700px]:grid-cols-1 max-[600px]:px-4">
                <div>
                  <p className="mb-1.5 text-xs text-muted">Tour types</p>
                  {reach.experiences.length ? (
                    reach.experiences.map((x) => (
                      <Link key={x.id} to={`/experiences/${x.id}${kind === 'weather' ? '/governance' : ''}`} className="block py-0.5 font-medium hover:text-accent hover:underline">
                        {x.name}
                      </Link>
                    ))
                  ) : (
                    <p className="text-muted">None</p>
                  )}
                </div>
                {kind !== 'weather' && (
                  <div>
                    <p className="mb-1.5 text-xs text-muted">Offerings with it as their own</p>
                    {reach.offerings.length ? (
                      reach.offerings.map((o) => (
                        <Link key={o.id} to={`/offerings/${o.id}`} className="block py-0.5 font-medium hover:text-accent hover:underline">
                          {o.name}
                        </Link>
                      ))
                    ) : (
                      <p className="text-muted">None</p>
                    )}
                  </div>
                )}
              </PanelBody>
            </Panel>
          )}
        </div>

        <aside className="grid gap-5">
          <Panel className="mb-0">
            <PanelHead title="What the customer reads" sub="Exactly as the booking page and confirmation email will put it." />
            <PanelBody>
              {problem ? <p className="text-[13px] text-muted">{problem}</p> : <Preview kind={kind} input={input} today={state.workspace.today} />}
            </PanelBody>
          </Panel>
          {policy && (
            <Panel className="mb-0">
              <PanelHead title={policy.status === 'archived' ? 'Archived' : 'Archive'} />
              <PanelBody className="grid gap-3 text-[13px]">
                <p className="text-muted">
                  {policy.status === 'archived'
                    ? 'It stays on whatever already sells under it, but can’t be chosen for anything new. Restore it to offer it again.'
                    : 'Archived, it stays on whatever already sells under it — and on every booking that agreed to it — but can’t be chosen for anything new.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="small" variant={policy.status === 'archived' ? 'default' : 'danger'} disabled={busy !== null} onClick={archive}>
                    {busy === 'archive' ? 'Saving…' : policy.status === 'archived' ? 'Restore policy' : 'Archive policy'}
                  </Button>
                  {!(CONNECTED && kind === 'weather') && (
                    <Button size="small" variant="danger" disabled={busy !== null} onClick={() => setDeleting(true)}>
                      Delete policy
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted">Delete is for a policy made by mistake — one nothing sells under and no booking agreed to.</p>
              </PanelBody>
            </Panel>
          )}
          {policy && versioned && (
            <Panel className="mb-0">
              <PanelHead title="Versions" />
              <PanelBody className="grid gap-3 text-[13px]">
                <div>
                  <p className="font-medium">
                    v{policy.version} <span className="font-normal text-muted">· current</span>
                  </p>
                  <p className="text-xs text-muted">
                    {formatDate(policy.publishedAt, state.workspace.timezone, 'medium')} · {policy.publishedBy}
                  </p>
                </div>
                {policy.history.map((/** @type {any} */ h) => (
                  <div key={h.version}>
                    <p className="font-medium">v{h.version}</p>
                    <p className="text-xs text-muted">
                      {formatDate(h.publishedAt, state.workspace.timezone, 'medium')} · {h.publishedBy}
                    </p>
                    {h.note && <p className="mt-1 text-xs text-ink-soft italic">Replaced because: {h.note}</p>}
                  </div>
                ))}
              </PanelBody>
            </Panel>
          )}
          {policy && versioned && (
            <Panel className="mb-0">
              <PanelHead title="History" />
              <PanelBody>
                <AuditTimeline events={policy.audit} timeZone={state.workspace.timezone} />
              </PanelBody>
            </Panel>
          )}
        </aside>
      </div>
      {deleting && policy && (
        <DeleteDialog
          title={`Delete ${policy.name}?`}
          confirmLabel="Delete policy"
          onConfirm={() => deletePolicy(kind, policy.id)}
          onClose={() => setDeleting(false)}
          onDone={() => {
            toast(`${policy.name} deleted`)
            navigate(`/pricing/policies?kind=${kind}`)
          }}
          instead={
            policy.status !== 'archived'
              ? {
                  label: 'Archive it instead',
                  run: () => setPolicyArchived(kind, policy.id, true),
                  done: () => {
                    setDeleting(false)
                    toast(`${policy.name} archived`)
                  },
                }
              : null
          }
        >
          <p className="text-[13px] text-ink-soft">
            For a policy made by mistake — it goes for good{kind === 'cancellation' ? ', with its refund tiers' : ''}. If anything sells under it, or a booking agreed to it, it can’t be deleted: archive it instead.
          </p>
        </DeleteDialog>
      )}
    </>
  )
}

/**
 * The plain-language preview, with a worked example on a $2,000 booking.
 *
 * @param {{ kind: keyof typeof POLICY_KINDS, input: any, today: string }} props
 */
function Preview({ kind, input, today }) {
  const total = money(200000)
  if (kind === 'cancellation') {
    const warning = tierWarning(input.tiers)
    const terms = { cancellation: input, deposit: { type: 'full', refundable: true } }
    const samples = [...new Set([...input.tiers.map((/** @type {{ minHours: number }} */ t) => t.minHours), 0])]
      .sort((a, b) => b - a)
      .map((h) => (h === 0 ? 2 : h + 24))
    return (
      <div className="grid gap-4 text-[13px] leading-relaxed">
        <ul className="grid gap-1.5">
          {[...describeCancellation(input), ...(canStore('rebookTerms') ? [describeRebooking(input)] : []), ...(canStore('weatherPolicies') ? [] : [describeWeather(weatherFromTreatment(input))])].map((line) => (
            <li key={line} className="flex gap-2 text-ink-soft">
              <Icon name="check" size={15} className="mt-0.5 shrink-0 text-accent" />
              {line}
            </li>
          ))}
        </ul>
        {warning && <Notice tone="warning">{warning}</Notice>}
        <div className="rounded-xl bg-[#f6f8fb] p-3.5">
          <p className="mb-2 text-xs text-muted">A {formatMoney(total)} booking, paid in full, cancelled by the customer</p>
          <ul className="grid gap-1">
            {samples.map((hours) => {
              const r = refundPreview({ terms: /** @type {any} */ (terms), paid: total, hoursBefore: hours, initiator: 'customer' })
              return (
                <li key={hours} className="flex justify-between gap-3 text-xs">
                  <span className="text-ink-soft">{hours >= 72 ? `${Math.round(hours / 24)} days before` : `${hours} hours before`}</span>
                  <span className="font-medium tabular-nums">{formatMoney(r.amount)} back</span>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    )
  }
  if (kind === 'deposit') {
    const far = paymentSchedule({ total, deposit: input, bookedOn: today, departureDate: addDays(today, 120) })
    const near = paymentSchedule({ total, deposit: input, bookedOn: today, departureDate: addDays(today, 10) })
    return (
      <div className="grid gap-4 text-[13px] leading-relaxed">
        <p className="flex gap-2 text-ink-soft">
          <Icon name="money" size={15} className="mt-0.5 shrink-0 text-accent" />
          {describeDeposit(input)}
        </p>
        {[
          { label: `A ${formatMoney(total)} trip 120 days away`, lines: far },
          { label: `The same trip booked 10 days before`, lines: near },
        ].map((ex) => (
          <div key={ex.label} className="rounded-xl bg-[#f6f8fb] p-3.5">
            <p className="mb-2 text-xs text-muted">{ex.label}</p>
            <ul className="grid gap-1">
              {ex.lines.map((l) => (
                <li key={l.id} className="flex justify-between gap-3 text-xs">
                  <span className="text-ink-soft">
                    {l.label} · {l.due_date === today ? 'today' : formatCalendarDate(l.due_date, 'medium')}
                  </span>
                  <span className="font-medium tabular-nums">{formatMoney(l.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    )
  }
  return (
    <p className="rounded-xl bg-[#e4efff] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#2d5a92]">
      <strong className="font-semibold">Weather: </strong>
      {describeWeather(input)}
    </p>
  )
}
