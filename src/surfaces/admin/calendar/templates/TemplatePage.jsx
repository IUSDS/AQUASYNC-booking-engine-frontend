import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../../ui/PageHeader'
import { Panel, PanelBody, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { EmptyState } from '../../../../ui/EmptyState'
import { TextLink } from '../../../../ui/TextLink'
import { Checkbox, ChoiceCards, Field, Input, Select } from '../../../../ui/Field'
import { Notice } from '../../../../ui/Notice'
import { ReasonDialog } from '../../../../ui/ReasonDialog'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { StaleNotice } from '../../../../ui/StaleNotice'
import { actorName } from '../../../../api/audit'
import { StatusBadge } from '../../../../components/StatusBadge'
import { PreviewDiffPanel } from '../../../../components/PreviewDiffPanel'
import { AuditTimeline } from '../../../../components/AuditTimeline'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useToast } from '../../../../hooks/useToast'
import { lookup } from '../../../../domain/bookings'
import { CLOCK, departureSamples, previewGeneration, templateProblem, templateView } from '../../../../domain/calendar'
import { MODES, startBandLabel } from '../../../../domain/experiences'
import { seasonLabel } from '../../../../domain/offerings'
import { TEMPLATE_STATUS, WEEKDAYS, departureCoordinates, recurrenceLabel } from '../../../../domain/slots'
import { addDays, formatCalendarDate, formatClock, formatDateTime, formatDuration, formatTime } from '../../../../domain/time'
import { tripMinutes } from '../../../../domain/experiences'
import { buildSchedule, deleteTemplate, previewSchedule, saveTemplate, setTemplateStatus } from '../../../../api/calendar'
import { CONNECTED, canStore, loadState } from '../../../../api/source'
import { ModuleLoad } from '../../../../components/ModuleLoad'
import { calendarPermissions } from '../permissions'
import { CapacityField } from '../slot/SlotFields'
import { blankTemplate, sampleDates, templateDraft, templateOfferings } from './forms'
import { cx } from '../../../../lib/cx'

/**
 * The schedule template builder (PRD §11.3 Screen 13, §13.4).
 *
 * The form says what the schedule sells and when; the panel beside it is the
 * dry run — exactly what applying would create, change, close, leave alone
 * and skip, each with its reason — and nothing is written until it's applied.
 * That preview is what makes schedule editing safe for staff who aren't
 * technical (Screen 13 design note).
 *
 * A new schedule can leave more than once a day — one schedule per start,
 * made together — and can be saved paused. One that never ran can be
 * deleted. Connected, a saved schedule is edited on the booking service,
 * which builds the departures itself: an edit changes what it builds from
 * then on, never the departures already on the calendar.
 */
export function TemplatePage() {
  const { templateId = 'new' } = useParams()
  const state = useWorkspace()
  // The form starts from what's loaded, so it waits for it when connected.
  const loads = /** @type {const} */ ([['schedules', 'Schedules'], ['offerings', 'Offerings'], ['departures', 'Departures'], ['yachts', 'Yachts'], ['tourTypes', 'Tour types']]).map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')
  if (waiting) return <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />
  return <TemplateEditor key={templateId} templateId={templateId} />
}

/** @param {{ templateId: string }} props */
function TemplateEditor({ templateId }) {
  const state = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const perms = calendarPermissions(state.session.role)
  const isNew = templateId === 'new'
  const template = isNew ? null : (state.scheduleTemplates.find((t) => t.id === templateId) ?? null)
  // "Start a new schedule from this one" — connected, the way a schedule is changed.
  const copyOf = isNew ? (state.scheduleTemplates.find((t) => t.id === params.get('from')) ?? null) : null
  const [draft, setDraft] = useState(() =>
    template
      ? templateDraft(template)
      : copyOf
        ? { ...templateDraft(copyOf), name: `${copyOf.name} (new)`, status: /** @type {'active'} */ ('active'), validFrom: addDays(state.workspace.today, 1) }
        : blankTemplate(state, params.get('offering')),
  )
  // The version the editor opened, so a save by someone else since shows up
  // as "changed after you opened it" instead of being overwritten (PRD §23.3).
  const [base, setBase] = useState(() => (template ? { at: template.updatedAt, values: templateDraft(template) } : null))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [pausing, setPausing] = useState(/** @type {'paused' | 'archived' | null} */ (null))
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  // Connected: what the booking service says building now would do.
  const [dryRun, setDryRun] = useState(/** @type {Extract<Awaited<ReturnType<typeof previewSchedule>>, { ok: true }> | null} */ (null))

  if (!isNew && !template) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="repeat" title="No schedule here" action={<TextLink to="/calendar/templates">All schedules</TextLink>}>
          The link may be from another workspace.
        </EmptyState>
      </Panel>
    )
  }

  const set = (/** @type {Partial<typeof draft>} */ patch) => {
    setDraft((d) => ({ ...d, ...patch }))
    setError(null)
    setDryRun(null)
  }
  const offerings = templateOfferings(state)
  const offering = lookup(state).resolvedOfferings.get(draft.offeringId) ?? null
  const experience = offering?.experience ?? null
  const variant = experience?.variants.find((v) => v.id === draft.variantId) ?? null
  const canEdit = perms.schedule
  // Connected, a saved schedule is the booking service's: it builds the departures, and an edit changes only what it builds next.
  const onApi = Boolean(template) && CONNECTED
  const moreTimes = draft.moreTimes ?? []
  const problem = templateProblem(state, draft, { serviceRule: CONNECTED })
  const previewable =
    offering &&
    draft.days.length > 0 &&
    (draft.anchor === 'sunset' ? Number.isInteger(draft.offsetMinutes) && Boolean(departureCoordinates(offering)) : [draft.time ?? '', ...moreTimes].every((t) => CLOCK.test(t)))
  const plan = previewable && !onApi ? mergedPlan(state, draft, template?.id ?? null) : null
  // Nothing built and no run logged: a schedule made by mistake can still go.
  const neverRan = Boolean(template) && !state.slots.some((sl) => sl.templateId === template?.id) && !state.generationRuns.some((r) => r.templateId === template?.id)
  const dirty = !template || JSON.stringify(base?.values) !== JSON.stringify(draft)
  const stale = Boolean(template && base && template.updatedAt !== base.at)
  const lastChange = stale && template && base ? (template.audit.filter((e) => e.at > base.at).at(-1) ?? null) : null
  const loadLatest = () => {
    if (!template) return
    setBase({ at: template.updatedAt, values: templateDraft(template) })
    setDraft(templateDraft(template))
    setError(null)
  }
  /** Our own pause or resume from this page moves the version on without making it stale. */
  const adopt = (/** @type {'active' | 'paused' | 'archived'} */ status, /** @type {string | undefined} */ at) => {
    if (!at) return
    setBase((b) => (b ? { at, values: { ...b.values, status } } : b))
    setDraft((d) => ({ ...d, status }))
  }
  const changes = plan ? plan.create.length + plan.update.length + plan.close.length : 0
  const samples = offering && previewable ? departureSamples(offering, draft, sampleDates(draft, state.workspace.today)) : []
  const view = template ? templateView(state, template) : null
  const tz = offering?.yacht.timezone ?? state.workspace.timezone

  const apply = async () => {
    setBusy(true)
    const result = await saveTemplate(template?.id ?? null, draft, base?.at ?? null)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    if ('edited' in result && result.edited) {
      toast(`${draft.name.trim()} saved · departures already built stay as they are`)
      setBase({ at: result.updatedAt ?? '', values: draft })
      return
    }
    if ('schedules' in result && result.schedules) {
      const extra = 'added' in result && typeof result.added === 'number' ? ` · ${result.added} departures added` : 'built' in result && result.built ? ` · ${builtLabel(result.built)}` : ''
      toast(`${result.schedules} schedules created${draft.status === 'paused' ? ', paused' : extra}${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`)
      return navigate('/calendar/templates')
    }
    if (isNew && draft.status === 'paused') {
      toast(`${draft.name.trim()} saved paused · nothing is built until it’s resumed`)
      return navigate('/calendar/templates')
    }
    if ('plan' in result && result.plan) {
      const p = result.plan
      toast(
        `${draft.name.trim()} ${isNew ? 'created' : 'saved'} · ${p.create.length} added${p.update.length ? `, ${p.update.length} changed` : ''}${p.close.length ? `, ${p.close.length} closed` : ''}${p.keep.length ? `, ${p.keep.length} kept` : ''}`,
      )
    } else {
      toast(`${draft.name.trim()} created${'built' in result && result.built ? ` · ${builtLabel(result.built)}` : ''}${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`)
    }
    navigate('/calendar/templates')
  }
  const build = async () => {
    if (!template) return
    setBusy(true)
    const result = await buildSchedule(template.id)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    setDryRun(null)
    toast(`${template.name} · ${result.built ? builtLabel(result.built) : 'built'}`)
  }
  const check = async () => {
    if (!template) return
    setBusy(true)
    const result = await previewSchedule(template.id)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    setError(null)
    setDryRun(result)
  }
  const resume = async () => {
    if (!template) return
    setBusy(true)
    const result = await setTemplateStatus(template.id, { status: 'active', reason: '' })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    adopt('active', 'updatedAt' in result ? result.updatedAt : undefined)
    toast(`${template.name} resumed${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`)
  }

  const applyLabel = isNew
    ? moreTimes.length
      ? `Create ${moreTimes.length + 1} schedules${draft.status === 'paused' ? ' · paused' : plan?.create.length ? ` · ${plan.create.length} departures` : ''}`
      : draft.status === 'paused'
        ? 'Save schedule paused'
        : `Create schedule${plan?.create.length ? ` · ${plan.create.length} departures` : ''}`
    : dirty
      ? `Apply changes${changes ? ` · ${changes} departure${changes === 1 ? '' : 's'}` : ''}`
      : plan?.create.length
        ? `Build ahead · ${plan.create.length} new`
        : 'Up to date'

  /** @param {string} date @param {string} [time] */
  const when = (date, time) => `${formatCalendarDate(date, 'weekday')}${time ? ` · ${formatClock(time)}` : ''}`

  return (
    <>
      <Link to="/calendar/templates" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <span aria-hidden="true">‹</span> Schedules
      </Link>
      <PageHeader
        className="mt-4"
        eyebrow="Calendar · schedule"
        title={isNew ? 'New schedule' : (template?.name ?? '')}
        sub={
          offering
            ? `${offering.name}${draft.days.length ? ` · ${recurrenceLabel(draft)}` : ''}`
            : 'A weekly pattern of departures for one offering, built ahead automatically.'
        }
        actions={
          template &&
          canEdit && (
            <>
              {neverRan && (
                <Button variant="danger" onClick={() => setDeleting(true)}>
                  Delete schedule
                </Button>
              )}
              {onApi && (
                <Button as={Link} to={`/calendar/templates/new?from=${template.id}`}>
                  Start a new one from this
                </Button>
              )}
              {onApi && template.status !== 'archived' && <Button onClick={() => setPausing('archived')}>Archive</Button>}
              <Button disabled={busy} onClick={() => (template.status === 'active' ? setPausing('paused') : resume())}>
                {template.status === 'active' ? 'Pause schedule' : 'Resume schedule'}
              </Button>
            </>
          )
        }
      >
        {template && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            <StatusBadge status={TEMPLATE_STATUS[/** @type {keyof typeof TEMPLATE_STATUS} */ (template.status)]} />
          </div>
        )}
      </PageHeader>

      {stale && canEdit && (
        <StaleNotice
          thing="schedule"
          className="mb-5"
          change={lastChange && { actor: lastChange.actor, when: formatDateTime(lastChange.at, tz, 'medium') }}
          you={actorName(state)}
          dirty={dirty}
          onLoad={loadLatest}
        />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-5 max-[1100px]:grid-cols-1">
        <fieldset disabled={!canEdit} className="m-0 grid min-w-0 gap-5 border-0 p-0">
          <Panel className="mb-0">
            <PanelHead title="What it sells" />
            <PanelBody className="grid gap-4 max-[600px]:px-4">
              <Field label="Schedule name" required hint="What staff see on the calendar and in the log.">
                <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Weekend sunsets" autoComplete="off" />
              </Field>
              <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
                <Field
                  label="Offering"
                  required
                  hint={
                    offering
                      ? `${MODES[/** @type {keyof typeof MODES} */ (offering.experience.mode)].long}${offering.selling ? '' : ' · not on sale right now, so nothing is added until it is'}`
                      : undefined
                  }
                >
                  <Select
                    value={draft.offeringId}
                    disabled={!isNew}
                    onChange={(e) => {
                      const next = offerings.find((o) => o.id === e.target.value)
                      set({ offeringId: e.target.value, variantId: next?.experience.variants[0]?.id ?? null, capacity: null })
                    }}
                  >
                    {[...new Set(offerings.map((o) => o.yacht.name))].map((yachtName) => (
                      <optgroup key={yachtName} label={yachtName}>
                        {offerings
                          .filter((o) => o.yacht.name === yachtName)
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.experience.name}
                              {o.selling ? '' : ` · ${o.status === 'active' ? 'not selling' : o.status}`}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
                {experience && experience.variants.length > 0 && (
                  <Field label="Runs as" required hint={onApi ? 'A schedule keeps its variant.' : variant && startBandLabel(variant) ? `Starts ${startBandLabel(variant)}` : undefined}>
                    <Select value={draft.variantId ?? ''} disabled={onApi} onChange={(e) => set({ variantId: e.target.value })}>
                      {experience.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </div>
              {!isNew && <p className="text-xs text-muted">A schedule stays with its offering. To sell something else, start a new schedule.</p>}
            </PanelBody>
          </Panel>

          <Panel className="mb-0">
            <PanelHead title="When it leaves" sub={`Local time at ${offering?.departurePoint.value ?? 'the marina'}.`} />
            <PanelBody className="grid gap-5 max-[600px]:px-4">
              <fieldset>
                <legend className="mb-2 text-[13px] font-medium text-ink-soft">
                  Days of the week<span className="ml-1 text-status-critical-fg" aria-hidden="true">*</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((d) => {
                    const on = draft.days.includes(d.value)
                    return (
                      <button
                        key={d.value}
                        type="button"
                        aria-pressed={on}
                        aria-label={d.long}
                        onClick={() => set({ days: on ? draft.days.filter((x) => x !== d.value) : [...draft.days, d.value] })}
                        className={cx(
                          'min-w-[58px] rounded-xl border px-3 py-2.5 text-[13px] font-medium transition-colors',
                          on ? 'border-accent bg-accent text-white' : 'border-field-line bg-white/80 text-ink-soft hover:border-hairline hover:bg-white',
                        )}
                      >
                        {d.short}
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              <fieldset disabled={onApi} className="m-0 min-w-0 border-0 p-0">
                <ChoiceCards
                  legend="It leaves"
                  name="anchor"
                  columns={2}
                  value={draft.anchor}
                  onChange={(v) => set({ anchor: /** @type {'fixed'|'sunset'} */ (v), moreTimes: v === 'fixed' ? moreTimes : [] })}
                  options={[
                    { value: 'fixed', label: 'At a set time', description: isNew ? 'The same time on every date — or several times a day.' : 'The same time on every date.' },
                    {
                      value: 'sunset',
                      label: 'Before sunset',
                      description: 'Worked out from each evening’s sunset at the marina, so it drifts with the season.',
                    },
                  ]}
                />
                {onApi && <p className="mt-2 text-xs text-muted">A saved schedule keeps how its start is set. Start a new one from it to switch.</p>}
              </fieldset>

              {draft.anchor === 'fixed' ? (
                <div className="grid gap-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label={moreTimes.length ? 'Departure times' : 'Departure time'} required className="w-[200px]" hint={moreTimes.length ? undefined : '00:00 is midnight.'}>
                      <Input type="time" step={900} value={draft.time ?? ''} aria-label={moreTimes.length ? 'Departure time 1' : undefined} onChange={(e) => set({ time: e.target.value })} />
                    </Field>
                    {moreTimes.map((t, i) => (
                      <span key={i} className="flex items-end gap-1.5">
                        <Input
                          type="time"
                          step={900}
                          value={t}
                          className="w-[150px]"
                          aria-label={`Departure time ${i + 2}`}
                          onChange={(e) => set({ moreTimes: moreTimes.map((x, j) => (j === i ? e.target.value : x)) })}
                        />
                        <Button size="small" aria-label={`Remove departure time ${i + 2}`} onClick={() => set({ moreTimes: moreTimes.filter((_, j) => j !== i) })}>
                          <Icon name="close" size={14} />
                        </Button>
                      </span>
                    ))}
                  </div>
                  {isNew && (
                    <div className="flex flex-wrap items-center gap-3">
                      <Button size="small" onClick={() => set({ moreTimes: [...moreTimes, ''] })}>
                        <Icon name="plus" size={14} />
                        Add another departure time
                      </Button>
                      <span className="text-xs text-muted">
                        {moreTimes.length
                          ? `Each time becomes its own schedule — “${draft.name.trim() || 'Name'} ${[draft.time, ...moreTimes].filter(Boolean).sort()[0] ?? '10:00'}” and so on — made together. They need the trip plus turnaround between them.`
                          : 'For a yacht that sails more than once a day.'}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <Field
                  label="Minutes before sunset"
                  required
                  className="max-w-[240px]"
                  hint={
                    CONNECTED && experience
                      ? `At least ${formatDuration(tripMinutes(experience, draft.variantId))} — the trip is back by sunset.`
                      : 'Rounded down to the quarter hour.'
                  }
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={360}
                    step={5}
                    value={draft.offsetMinutes ?? ''}
                    onChange={(e) => set({ offsetMinutes: e.target.value === '' ? null : Number(e.target.value) })}
                  />
                </Field>
              )}

              {samples.length > 0 && (
                <div className="rounded-2xl bg-[#f6f8fb] p-4">
                  <p className="text-[13px] font-medium text-ink-soft">
                    {draft.anchor === 'sunset' ? 'How it drifts' : 'What that looks like'}
                  </p>
                  <ul className="mt-2 grid gap-1.5 text-[13px]">
                    {samples.map((x) => (
                      <li key={x.date} className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <span className="text-ink-soft">{formatCalendarDate(x.date, 'weekday')}</span>
                        <span className="text-muted tabular-nums">
                          {x.departs ? (
                            <>
                              {x.sunset && (
                                <>
                                  <Icon name="sun" size={13} className="mr-1 inline text-[#c7881f]" />
                                  sunset {x.sunset} ·{' '}
                                </>
                              )}
                              departs <strong className="font-semibold text-ink">{x.departs}</strong>, back {x.returns} {x.zone}
                            </>
                          ) : (
                            'Can’t be worked out'
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </PanelBody>
          </Panel>

          <Panel className="mb-0">
            <PanelHead title="Seats and dates" />
            <PanelBody className="grid gap-5 max-[600px]:px-4">
              {offering && (
                <div className="max-w-[420px]">
                  <CapacityField
                    offering={offering}
                    value={draft.capacity === null ? '' : String(draft.capacity)}
                    onChange={(v) => set({ capacity: v.trim() === '' ? null : Number(v) })}
                  />
                </div>
              )}
              <div className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-1">
                <Field label="First date" required>
                  <Input type="date" value={draft.validFrom} onChange={(e) => set({ validFrom: e.target.value })} />
                </Field>
                <Field label="Last date" hint="Blank to run until changed.">
                  <Input type="date" value={draft.validTo ?? ''} min={draft.validFrom} onChange={(e) => set({ validTo: e.target.value || null })} />
                </Field>
                <Field label="Build ahead · days" required hint={`Up to ${state.workspace.scheduling.maxHorizonDays}.`}>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={state.workspace.scheduling.maxHorizonDays}
                    value={draft.horizonDays}
                    onChange={(e) => set({ horizonDays: Number(e.target.value) })}
                  />
                </Field>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                {offering?.season ? `Only dates inside ${offering.name}’s season (${seasonLabel(offering.season)}) are built. ` : ''}
                {canStore('charterWindows')
                  ? 'A wedding or corporate charter further out than this is added by hand as a charter window.'
                  : 'A departure further out than this is added by hand.'}
              </p>
              {isNew && (
                <Checkbox
                  label="Save it paused"
                  description="Nothing is built until it’s resumed — set next season up early, or check it over first. A paused schedule that never ran can still be deleted."
                  checked={draft.status === 'paused'}
                  onChange={(e) => set({ status: e.target.checked ? 'paused' : 'active' })}
                />
              )}
            </PanelBody>
          </Panel>

          {template && view && (
            <Panel className="mb-0">
              <PanelHead
                title="History"
                sub={`${view.upcoming} open departures ahead · ${view.sold} sold${view.through ? ` · built through ${formatCalendarDate(view.through, 'medium')}` : ''}`}
              />
              <PanelBody className="grid gap-6 max-[600px]:px-4">
                {canStore('scheduleHistory') && (
                  <AuditTimeline
                    events={[{ id: `${template.id}-created`, at: template.createdAt, actor: template.createdBy, action: 'Created' }, ...template.audit]}
                    timeZone={tz}
                  />
                )}
                {!canStore('scheduleHistory') && !view.runs.length && <p className="text-[13px] text-muted">No runs yet.</p>}
                {view.runs.length > 0 && (
                  <div>
                    <h3 className="text-[13px] font-semibold text-ink-soft">Recent runs</h3>
                    <ul className="mt-2 grid gap-1.5 text-[13px]">
                      {view.runs.slice(0, 5).map((r) => (
                        <li key={r.id} className="flex flex-wrap justify-between gap-x-4 rounded-lg bg-[#f6f8fb] px-3 py-2">
                          <span className="text-ink-soft">{formatDateTime(r.at, tz, 'medium')}</span>
                          <span className="text-muted">
                            {r.created} added{r.updated ? ` · ${r.updated} changed` : ''}
                            {r.closed ? ` · ${r.closed} closed` : ''}
                            {r.skipped ? ` · ${r.skipped} skipped` : ''}
                          </span>
                          {r.notes.length > 0 && <span className="basis-full text-xs text-muted">{r.notes.join(' ')}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </PanelBody>
            </Panel>
          )}
        </fieldset>

        <aside className="sticky top-6 max-[1100px]:static" aria-label="What applying does">
          {onApi && template ? (
            <Panel className="mb-0">
              <PanelHead title="Built by the booking service" sub="It adds this schedule’s departures every night, out to the days ahead set here." />
              <PanelBody className="grid gap-4 max-[600px]:px-4">
                <p className="text-[13px] text-ink-soft">
                  {template.status === 'active'
                    ? view?.through
                      ? `Departures on the calendar through ${formatCalendarDate(view.through, 'medium')}.`
                      : 'No departures on the calendar yet.'
                    : `It’s ${TEMPLATE_STATUS[/** @type {keyof typeof TEMPLATE_STATUS} */ (template.status)].toLowerCase()}, so nothing new is added. Every departure it made stays as it is.`}
                </p>
                {dirty ? (
                  <Notice tone="warning" title="Only what it builds next changes">
                    Saving changes the schedule for departures built from now on. The {view?.upcoming ?? 0} it already built stay as they are — close or delete any that shouldn’t run.
                  </Notice>
                ) : (
                  <p className="text-xs leading-relaxed text-muted">
                    Change the days, time, seats or dates here. Departures already on the calendar stay as they are. To change its variant, or switch between a set time and sunset, start a new one from this.
                  </p>
                )}
                {problem && dirty && <Notice tone="warning">{problem}</Notice>}
                {error && <Notice tone="critical">{error}</Notice>}
                {canEdit && dirty && (
                  <Button variant="primary" className="w-full" onClick={apply} disabled={Boolean(problem) || stale || busy}>
                    {busy ? 'Saving…' : 'Save changes'}
                  </Button>
                )}
                {dryRun && !dirty && <DryRun run={dryRun} timeZone={tz} />}
                {canEdit && !dirty && template.status === 'active' && (
                  <>
                    {!dryRun && (
                      <Button className="w-full" onClick={check} disabled={busy}>
                        {busy ? 'Working…' : 'See what it would build'}
                      </Button>
                    )}
                    <Button variant="primary" className="w-full" onClick={build} disabled={busy}>
                      {busy ? 'Working…' : 'Build departures now'}
                    </Button>
                  </>
                )}
              </PanelBody>
            </Panel>
          ) : (
            <Panel className="mb-0">
              <PanelHead
                title="Preview"
                sub={plan ? `${formatCalendarDate(plan.from, 'medium')} to ${formatCalendarDate(plan.to, 'medium')}` : 'Pick the days and a start to see what it builds.'}
              />
              <PanelBody className="grid gap-4 max-[600px]:px-4">
                {plan && (
                  <>
                    {plan.suppressed && (
                      <Notice tone="warning" title="Nothing new is added yet">
                        {plan.suppressed.reason} {plan.suppressed.count} departure{plan.suppressed.count === 1 ? '' : 's'} will be built once that changes.
                      </Notice>
                    )}
                    <PreviewDiffPanel
                      groups={[
                        {
                          key: 'create',
                          label: 'New departures',
                          tone: 'create',
                          rows: plan.create.map((r) => ({ key: `${r.date}-${r.time ?? ''}`, primary: when(r.date, r.time) })),
                        },
                        {
                          key: 'update',
                          label: 'Changed',
                          tone: 'update',
                          hint: 'Unsold departures moved to the new pattern.',
                          rows: plan.update.map((r) => ({ key: r.date, primary: formatCalendarDate(r.date, 'weekday'), secondary: (r.changes ?? []).join(' · ') })),
                        },
                        {
                          key: 'close',
                          label: 'Closed',
                          tone: 'close',
                          hint: 'No longer in the pattern and nothing sold — closed, not deleted.',
                          rows: plan.close.map((r) => ({ key: r.date, primary: formatCalendarDate(r.date, 'weekday'), secondary: r.reason })),
                        },
                        {
                          key: 'keep',
                          label: 'Left as they are',
                          tone: 'keep',
                          hint: 'Bookings or holds on them — a schedule never changes those.',
                          rows: plan.keep.map((r) => ({
                            key: r.date,
                            primary: r.slot ? `${formatCalendarDate(r.date, 'weekday')} · ${formatTime(r.slot.starts_at, r.slot.timezone)}` : formatCalendarDate(r.date, 'weekday'),
                            secondary: r.reason,
                          })),
                        },
                        {
                          key: 'skip',
                          label: 'Skipped',
                          tone: 'skip',
                          hint: 'The hull is blocked or already out then.',
                          rows: plan.skip.map((r) => ({ key: `${r.date}-${r.time ?? ''}`, primary: when(r.date, r.time), secondary: r.reason })),
                        },
                      ]}
                    />
                    <p className="text-xs leading-relaxed text-muted">
                      {plan.unchanged ? `${plan.unchanged} departure${plan.unchanged === 1 ? '' : 's'} already match. ` : ''}
                      {plan.outOfSeason ? `${plan.outOfSeason} date${plan.outOfSeason === 1 ? '' : 's'} fall outside the operating season and aren’t built. ` : ''}
                      {CONNECTED
                        ? 'The booking service works out the dates itself when it’s created, and skips any the yacht is already out or blocked on.'
                        : 'Nothing is written until you apply, and the run goes in the generation log.'}
                    </p>
                  </>
                )}
                {problem && dirty && <Notice tone="warning">{problem}</Notice>}
                {error && <Notice tone="critical">{error}</Notice>}
                {canEdit && (
                  <Button variant="primary" className="w-full" onClick={apply} disabled={Boolean(problem) || stale || busy || (!dirty && !plan?.create.length)}>
                    {applyLabel}
                  </Button>
                )}
                {!canEdit && <p className="text-xs text-muted">Only owners and operations staff change schedules.</p>}
              </PanelBody>
            </Panel>
          )}
        </aside>
      </div>

      {deleting && template && (
        <DeleteDialog
          title={`Delete ${template.name}?`}
          description={offering?.name}
          confirmLabel="Delete schedule"
          onConfirm={() => deleteTemplate(template.id)}
          onClose={() => setDeleting(false)}
          onDone={() => {
            toast(`${template.name} deleted`)
            navigate('/calendar/templates')
          }}
          instead={
            template.status === 'active'
              ? {
                  label: 'Pause it instead',
                  run: () => setTemplateStatus(template.id, { status: 'paused', reason: 'Not needed — it couldn’t be deleted.' }),
                  done: () => {
                    setDeleting(false)
                    toast(`${template.name} paused`)
                  },
                }
              : null
          }
        >
          <p className="text-[13px] text-ink-soft">It has never built a departure, so nothing on the calendar changes. This can’t be undone — to stop it for now, pause it instead.</p>
        </DeleteDialog>
      )}
      {pausing && template && (
        <ReasonDialog
          title={`${pausing === 'archived' ? 'Archive' : 'Pause'} ${template.name}?`}
          description={offering?.name}
          notice={
            pausing === 'archived'
              ? 'It stops adding departures for good and moves out of the way. Every departure it already made stays on sale — close them one by one if they shouldn’t.'
              : 'No new departures are added while it’s paused. Every departure it already made stays on sale — close them one by one if they shouldn’t.'
          }
          label="Why pause it?"
          askReason={canStore('scheduleHistory')}
          confirmLabel={pausing === 'archived' ? 'Archive schedule' : 'Pause schedule'}
          onConfirm={async (reason) => {
            const result = await setTemplateStatus(template.id, { status: pausing, reason })
            if (result.ok) adopt(pausing, 'updatedAt' in result ? result.updatedAt : undefined)
            return result
          }}
          onClose={() => setPausing(null)}
          onDone={() => {
            setPausing(null)
            toast(`${template.name} ${pausing === 'archived' ? 'archived' : 'paused'}`)
          }}
        />
      )}
    </>
  )
}

/**
 * The dry run for a new schedule that leaves several times a day: one plan
 * per start, shown together. The times were checked for spacing, so one
 * start's departures don't stand in another's way.
 *
 * @param {import('../../../../api/store').WorkspaceState} state
 * @param {import('../../../../domain/calendar').TemplateDraft} draft
 * @param {string | null} templateId
 */
function mergedPlan(state, draft, templateId) {
  const more = draft.moreTimes ?? []
  if (!more.length) return previewGeneration(state, draft, templateId)
  const plans = [draft.time ?? '', ...more].sort().map((time) => previewGeneration(state, { ...draft, time, moreTimes: [] }, templateId))
  return {
    ...plans[0],
    create: plans.flatMap((p) => p.create),
    update: plans.flatMap((p) => p.update),
    close: plans.flatMap((p) => p.close),
    keep: plans.flatMap((p) => p.keep),
    skip: plans.flatMap((p) => p.skip),
    unchanged: plans.reduce((n, p) => n + (p.unchanged ?? 0), 0),
    outOfSeason: plans.reduce((n, p) => n + (p.outOfSeason ?? 0), 0),
  }
}

/**
 * What a build made of the dates it looked at, in words.
 *
 * @param {{ created: number, skipped: number, conflicted: number, blocked: number }} b
 */
function builtLabel(b) {
  const parts = [
    `${b.created} departure${b.created === 1 ? '' : 's'} added`,
    b.skipped ? `${b.skipped} already there` : null,
    b.conflicted ? `${b.conflicted} skipped — the yacht is already out` : null,
    b.blocked ? `${b.blocked} blocked or out of season` : null,
  ]
  return parts.filter(Boolean).join(' · ')
}

const OUTCOMES = /** @type {const} */ ([
  ['created', 'New departures'],
  ['skipped', 'Already there'],
  ['conflicted', 'Skipped: the yacht is already out'],
  ['blocked', 'Blocked or out of season'],
])

/**
 * What the booking service says building now would do, before it's done.
 *
 * @param {{ run: { from: string, to: string, items: { date: string, startsAt: string | null, outcome: string, reason: string }[] }, timeZone: string }} props
 */
function DryRun({ run, timeZone }) {
  const groups = OUTCOMES.map(([key, label]) => ({ key, label, rows: run.items.filter((i) => i.outcome === key) })).filter((g) => g.rows.length)
  return (
    <div className="grid gap-3 text-[13px]" aria-live="polite">
      <p className="font-medium">
        {formatCalendarDate(run.from, 'medium')} to {formatCalendarDate(run.to, 'medium')}
      </p>
      {groups.length ? (
        groups.map((g) => (
          <details key={g.key} open={g.key === 'created' && g.rows.length <= 10}>
            <summary className="cursor-pointer">
              {g.label} · {g.rows.length}
            </summary>
            <ul className="mt-1.5 grid max-h-[220px] gap-1 overflow-y-auto pl-4 text-ink-soft">
              {g.rows.map((i, n) => (
                <li key={`${i.date}-${n}`}>
                  {formatCalendarDate(i.date, 'weekday')}
                  {i.startsAt && ` · ${formatTime(i.startsAt, timeZone)}`}
                  {i.reason && g.key !== 'created' && <span className="text-muted"> · {i.reason}</span>}
                </li>
              ))}
            </ul>
          </details>
        ))
      ) : (
        <p className="text-muted">There’s nothing to build in these dates.</p>
      )}
    </div>
  )
}
