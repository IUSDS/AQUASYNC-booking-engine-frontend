import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { Tabs } from '../../../ui/Tabs'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Field, Select } from '../../../ui/Field'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { calendarYachts } from '../../../domain/calendar'
import { choosable } from '../../../domain/fleetSetup'
import { setTemplateStatus } from '../../../api/calendar'
import { canStore, loadState } from '../../../api/source'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { calendarPermissions } from './permissions'
import { useCalendarParams } from './useCalendarParams'
import { TimelineView } from './views/TimelineView'
import { WeekView } from './views/WeekView'
import { MonthView } from './views/MonthView'
import { OpenSlotsView } from './views/OpenSlotsView'
import { TemplatesView } from './views/TemplatesView'
import { SlotDialog } from './slot/SlotDialog'
import { NewSlotDialog } from './slot/NewSlotDialog'
import { DayOptionsDialog } from './slot/DayOptionsDialog'
import { MaintenanceDialogs } from '../fleet/maintenance/MaintenanceDialogs'
import { fleetPermissions } from '../fleet/permissions'

const VIEWS = [
  { path: '', label: 'Timeline' },
  { path: 'week', label: 'Week' },
  { path: 'month', label: 'Month' },
  { path: 'open', label: 'Open slots' },
  { path: 'templates', label: 'Schedules' },
]

/**
 * @typedef {{ kind: 'new', slotKind: 'one_time' | 'charter_window', yachtId?: string, date?: string, time?: string }
 *   | { kind: 'pause', template: import('../../../api/store').WorkspaceState['scheduleTemplates'][number] }
 *   | { kind: 'here', yachtId?: string, date: string, time?: string, blocksOnly?: boolean }
 *   | { kind: 'fleet', dialog: NonNullable<import('../fleet/maintenance/MaintenanceDialogs').FleetDialog> }
 *   | null} DialogState
 */

/**
 * Calendar (PRD §11.3 Screens 10–13): the one place for both what is booked
 * and what is still for sale — the v2.1 design note forbids a separate
 * availability screen.
 *
 * Five views of the same schedule. The timeline answers "what is each hull
 * doing today", the week and month "where are the gaps", open slots "what can
 * I sell", and schedules "where do departures come from". The fleet, yacht
 * and experience filters and the date carry from view to view, all in the
 * URL.
 *
 * Clicking into a yacht's day lists what can be done with it there and then —
 * add a departure, book it, or block the hull for maintenance or a blackout —
 * and a blocked day offers to change or lift its block. A booking opens over
 * the calendar (the booking quick view), so the operator keeps their place.
 */
export function CalendarPage() {
  const { view = '' } = useParams()
  const state = useWorkspace()
  const toast = useToast()
  const perms = calendarPermissions(state.session.role)
  // Blocking a hull is Fleet's permission — the same people, the same dialogs.
  const canBlock = fleetPermissions(state.session.role).maintain
  const today = state.workspace.today
  const p = useCalendarParams(today)
  const [dialog, setDialog] = useState(/** @type {DialogState} */ (null))

  const current = VIEWS.find((v) => v.path === view)
  if (!current) return <Navigate to="/calendar" replace />

  const yachts = calendarYachts(state, { fleet: p.fleet, yacht: p.yacht })
  const fleetYachts = calendarYachts(state, { fleet: p.fleet })
  const experiences = state.experiences.filter((x) => x.status !== 'retired')
  const templateNames = new Map(state.scheduleTemplates.map((t) => [t.id, t.name]))
  const filtered = [p.fleet, p.yacht, p.experience].filter(Boolean).length

  const openSlot = (/** @type {string} */ slotId) => p.update({ slot: slotId })
  const toDate = (/** @type {string} */ date) => p.update({ date: date === today ? null : date })
  const dayHref = (/** @type {string} */ date) => {
    const next = new URLSearchParams(p.carried.slice(1))
    if (date === today) next.delete('date')
    else next.set('date', date)
    const s = next.toString()
    return `/calendar${s ? `?${s}` : ''}`
  }
  const create = (/** @type {{ yachtId?: string, date?: string, time?: string }} */ at) => setDialog({ kind: 'new', slotKind: 'one_time', ...at })
  const here = (/** @type {{ yachtId: string, date: string, time?: string }} */ at) => setDialog({ kind: 'here', ...at })
  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }
  // Connected, the calendar waits for what it draws: departures, the hulls and trips they sell, and what blocks them.
  const needs = /** @type {const} */ (
    view === 'templates'
      ? [['schedules', 'Schedules'], ['departures', 'Departures'], ['offerings', 'Offerings']]
      : [['departures', 'Departures'], ['offerings', 'Offerings'], ['yachts', 'Yachts'], ['tourTypes', 'Tour types'], ['maintenance', 'Maintenance & blackouts']]
  )
  const loads = needs.map(([module, label]) => ({ module, label, state: loadState(state, module) }))
  const waiting = loads.find((l) => l.state === 'error') ?? loads.find((l) => l.state === 'loading')

  return (
    <>
      <PageHeader
        eyebrow="Daily operations"
        title="Calendar"
        sub="Every departure on every hull — what’s booked, what’s still for sale, and what can’t sail. Times are each marina’s local time."
        actions={
          (perms.schedule || canBlock) && (
            <>
              {canBlock && (
                <Button onClick={() => setDialog({ kind: 'here', yachtId: p.yacht || undefined, date: p.date < today ? today : p.date, blocksOnly: true })}>
                  <Icon name="wrench" size={16} />
                  Block dates
                </Button>
              )}
              {perms.schedule && canStore('charterWindows') && (
                <Button onClick={() => setDialog({ kind: 'new', slotKind: 'charter_window', yachtId: p.yacht || undefined, date: p.date })}>
                  <Icon name="calendar" size={16} />
                  Charter window
                </Button>
              )}
              {perms.schedule && (
                <Button variant="primary" onClick={() => create({ yachtId: p.yacht || undefined, date: p.date })}>
                  <Icon name="plus" size={16} />
                  Add departure
                </Button>
              )}
            </>
          )
        }
      />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <Tabs
          label="Calendar views"
          items={VIEWS.map((v) => ({
            key: v.path || 'timeline',
            label: v.label,
            to: `/calendar${v.path ? `/${v.path}` : ''}${p.carried}`,
            end: true,
          }))}
        />
        <div className="flex flex-wrap items-end gap-3 max-[600px]:w-full">
          <Field label="Fleet" className="w-[170px] max-[600px]:w-full">
            <Select value={p.fleet} onChange={(e) => p.update({ fleet: e.target.value, yacht: null })}>
              <option value="">All fleets</option>
              {choosable(state.fleets, p.fleet).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Yacht" className="w-[170px] max-[600px]:w-full">
            <Select value={p.yacht} onChange={(e) => p.update({ yacht: e.target.value })}>
              <option value="">All yachts</option>
              {fleetYachts.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Experience" className="w-[200px] max-[600px]:w-full">
            <Select value={p.experience} onChange={(e) => p.update({ experience: e.target.value })}>
              <option value="">All experiences</option>
              {experiences.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
          {filtered > 0 && (
            <button type="button" onClick={() => p.update({ fleet: null, yacht: null, experience: null })} className="mb-3 text-xs font-semibold text-accent hover:underline">
              Clear filters
            </button>
          )}
        </div>
      </div>

      {waiting && <ModuleLoad state={/** @type {'loading' | 'error'} */ (waiting.state)} error={state.sync[waiting.module]?.error} label={waiting.label} />}

      {!waiting && view === '' && (
        <TimelineView
          state={state}
          yachts={yachts}
          date={p.date}
          experienceId={p.experience}
          canSchedule={perms.schedule}
          canBlock={canBlock}
          onOpenSlot={openSlot}
          onHere={here}
          onDate={toDate}
        />
      )}
      {!waiting && view === 'week' && (
        <WeekView
          state={state}
          yachts={yachts}
          date={p.date}
          experienceId={p.experience}
          canSchedule={perms.schedule}
          canBlock={canBlock}
          dayHref={dayHref}
          onOpenSlot={openSlot}
          onHere={here}
          onDate={toDate}
        />
      )}
      {!waiting && view === 'month' && <MonthView state={state} yachts={yachts} date={p.date} experienceId={p.experience} dayHref={dayHref} onDate={toDate} />}
      {!waiting && view === 'open' && (
        <OpenSlotsView
          state={state}
          yachts={yachts}
          date={p.date}
          experienceId={p.experience}
          days={p.days}
          show={/** @type {'bookable'|'all'} */ (p.show)}
          templateNames={templateNames}
          onParams={p.update}
          onOpenSlot={openSlot}
        />
      )}
      {!waiting && view === 'templates' && (
        <TemplatesView
          state={state}
          yachtIds={yachts.map((y) => y.id)}
          experienceId={p.experience}
          canSchedule={perms.schedule}
          onPause={(template) => setDialog({ kind: 'pause', template })}
          onResume={async (template) => {
            const result = await setTemplateStatus(template.id, { status: 'active', reason: '' })
            if (!result.ok) return toast(result.error)
            const added = 'plan' in result && result.plan ? result.plan.create.length : 'built' in result && result.built ? result.built.created : 0
            toast(`${template.name} resumed · ${added} departure${added === 1 ? '' : 's'} added${'warning' in result && result.warning ? ` · ${result.warning}` : ''}`)
          }}
        />
      )}

      {view !== 'templates' && (
        <p className="mb-5 text-xs text-muted">
          Click into a yacht’s day to add a departure there or block it for maintenance or a blackout — every window and blackout is also listed in{' '}
          <Link to="/fleet/maintenance" className="font-semibold text-accent hover:underline">
            Fleet · Maintenance & blackouts
          </Link>
          . Nothing on the calendar cancels a booking — a closed or blocked departure turns into a task for a person.
        </p>
      )}

      {p.slot && (
        <SlotDialog
          state={state}
          slotId={p.slot}
          perms={perms}
          canBlock={canBlock}
          templateNames={templateNames}
          onClose={() => p.update({ slot: null })}
          onDone={(message) => {
            p.update({ slot: null })
            toast(message)
          }}
        />
      )}
      {dialog?.kind === 'new' && (
        <NewSlotDialog
          state={state}
          initial={{ kind: dialog.slotKind, yachtId: dialog.yachtId, date: dialog.date, time: dialog.time }}
          canPrice={perms.price}
          onClose={() => setDialog(null)}
          onDone={(message, date) => {
            setDialog(null)
            toast(message)
            // Land on the day it was added, so the new departure is in view.
            if (view === '' || view === 'week') toDate(date)
          }}
        />
      )}
      {dialog?.kind === 'here' && (
        <DayOptionsDialog
          state={state}
          yacht={dialog.yachtId ? (calendarYachts(state, {}).find((y) => y.id === dialog.yachtId) ?? null) : null}
          date={dialog.date}
          time={dialog.time}
          canSchedule={perms.schedule && !dialog.blocksOnly}
          canBlock={canBlock}
          bookable={!dialog.blocksOnly}
          onClose={() => setDialog(null)}
          onChoose={(choice) =>
            setDialog(choice.kind === 'new' ? { kind: 'new', slotKind: choice.slotKind, yachtId: dialog.yachtId, date: dialog.date, time: dialog.time } : { kind: 'fleet', dialog: choice.dialog })
          }
        />
      )}
      {dialog?.kind === 'fleet' && <MaintenanceDialogs state={state} dialog={dialog.dialog} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'pause' && (
        <ReasonDialog
          title={`Pause ${dialog.template.name}?`}
          notice="No new departures are added while it’s paused. Every departure it already made stays on sale — close them one by one if they shouldn’t."
          label="Why pause it?"
          askReason={canStore('scheduleHistory')}
          confirmLabel="Pause schedule"
          onConfirm={(reason) => setTemplateStatus(dialog.template.id, { status: 'paused', reason })}
          onClose={() => setDialog(null)}
          onDone={() => {
            toast(`${dialog.template.name} paused`)
            setDialog(null)
          }}
        />
      )}
    </>
  )
}
