import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { EmptyState } from '../../../../ui/EmptyState'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { StatusBadge } from '../../../../components/StatusBadge'
import { templateView } from '../../../../domain/calendar'
import { TEMPLATE_STATUS, recurrenceLabel } from '../../../../domain/slots'
import { formatCalendarDate, formatDateTime } from '../../../../domain/time'

const TRIGGERS = {
  nightly: 'Nightly run',
  created: 'Created',
  manual: 'Saved changes',
  resumed: 'Resumed',
}

/**
 * The schedules (PRD §11.3 Screen 13): each builds one offering's departures
 * on a weekly pattern, a set number of days ahead, and the generation log
 * says what every run did — so "why is there no slot on the 14th?" has an
 * answer (SDD §6.3).
 *
 * @param {{
 *   state: import('../../../../api/store').WorkspaceState,
 *   yachtIds: string[],
 *   experienceId: string,
 *   canSchedule: boolean,
 *   onPause: (template: import('../../../../api/store').WorkspaceState['scheduleTemplates'][number]) => void,
 *   onResume: (template: import('../../../../api/store').WorkspaceState['scheduleTemplates'][number]) => void,
 * }} props
 */
export function TemplatesView({ state, yachtIds, experienceId, canSchedule, onPause, onResume }) {
  const [allRuns, setAllRuns] = useState(false)
  const zone = state.workspace.timezone
  const rows = state.scheduleTemplates
    .map((t) => templateView(state, t))
    .filter((r) => r.offering && yachtIds.includes(r.offering.yachtId) && (!experienceId || r.offering.experienceId === experienceId))
    .sort((a, b) => (a.offering?.yacht.name ?? '').localeCompare(b.offering?.yacht.name ?? '') || a.template.name.localeCompare(b.template.name))
  const names = new Map(state.scheduleTemplates.map((t) => [t.id, t]))
  const shownIds = new Set(rows.map((r) => r.template.id))
  const runs = state.generationRuns.filter((r) => shownIds.has(r.templateId)).sort((a, b) => b.at.localeCompare(a.at))
  const visibleRuns = allRuns ? runs : runs.slice(0, 8)

  return (
    <>
      <Panel>
        <PanelHead
          title="Schedules"
          sub={`Each builds one offering’s departures on a weekly pattern, ${state.workspace.scheduling.horizonDays} days ahead by default. Changes are previewed before anything is written, and never touch a departure with bookings or holds.`}
          action={
            canSchedule && (
              <Button as={Link} to="/calendar/templates/new" variant="primary">
                <Icon name="plus" size={16} />
                New schedule
              </Button>
            )
          }
          className="max-[920px]:flex-col max-[920px]:items-start"
        />
        {rows.length ? (
          <Table label="Schedules">
            <thead>
              <tr>
                <Th>Schedule</Th>
                <Th>Pattern</Th>
                <Th>Seats</Th>
                <Th>Built through</Th>
                <Th>Status</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ template: t, offering, upcoming, sold, through, lastRun }) => (
                <tr key={t.id} className="hover:bg-row-hover/70">
                  <Td className="min-w-[220px]">
                    <Link to={`/calendar/templates/${t.id}`} className="font-medium hover:text-accent hover:underline">
                      {t.name}
                    </Link>
                    <CellSub>{offering?.name}</CellSub>
                  </Td>
                  <Td className="min-w-[200px]">
                    <span className="inline-flex items-center gap-1.5">
                      {t.anchor === 'sunset' && <Icon name="sun" size={14} className="text-[#c7881f]" />}
                      {recurrenceLabel(t)}
                    </span>
                    <CellSub>
                      {t.validTo
                        ? `${formatCalendarDate(t.validFrom, 'medium')} – ${formatCalendarDate(t.validTo, 'medium')}`
                        : `From ${formatCalendarDate(t.validFrom, 'medium')}`}
                      {offering?.season ? ' · in season only' : ''}
                    </CellSub>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {t.capacity ?? offering?.capacity.value}
                    <CellSub>{t.capacity === null ? 'From the offering' : 'Set on the schedule'}</CellSub>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {through ? formatCalendarDate(through, 'medium') : '—'}
                    <CellSub>
                      {upcoming} open · {sold} sold
                      {lastRun && lastRun.skipped > 0 && lastRun.created === 0 ? ' · last run added none' : ''}
                    </CellSub>
                  </Td>
                  <Td>
                    <StatusBadge status={TEMPLATE_STATUS[/** @type {keyof typeof TEMPLATE_STATUS} */ (t.status)]} />
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <span className="inline-flex gap-1.5">
                      <Button as={Link} to={`/calendar/templates/${t.id}`} size="small">
                        {canSchedule ? 'Edit' : 'View'}
                      </Button>
                      {canSchedule &&
                        (t.status === 'active' ? (
                          <Button size="small" onClick={() => onPause(t)}>
                            Pause
                          </Button>
                        ) : (
                          <Button size="small" onClick={() => onResume(t)}>
                            Resume
                          </Button>
                        ))}
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            icon="repeat"
            title="No schedules here"
            action={
              canSchedule ? (
                <Button as={Link} to="/calendar/templates/new">
                  New schedule
                </Button>
              ) : undefined
            }
          >
            A schedule puts an offering on sale on the same days every week — “Friday to Sunday, an hour and three quarters before sunset”.
          </EmptyState>
        )}
      </Panel>

      <Panel>
        <PanelHead
          title="Generation log"
          sub="Every run, nightly or saved by hand: what it added, changed, closed, left alone and skipped."
          action={
            runs.length > 8 && (
              <button type="button" onClick={() => setAllRuns((v) => !v)} className="text-xs font-semibold text-accent hover:underline" aria-expanded={allRuns}>
                {allRuns ? 'Show fewer' : `Show all ${runs.length}`}
              </button>
            )
          }
        />
        {runs.length ? (
          <Table label="Generation log">
            <thead>
              <tr>
                <Th>Run</Th>
                <Th>Schedule</Th>
                <Th>Result</Th>
                <Th>Notes</Th>
              </tr>
            </thead>
            <tbody>
              {visibleRuns.map((r) => (
                <tr key={r.id} className="hover:bg-row-hover/70">
                  <Td className="whitespace-nowrap">
                    {formatDateTime(r.at, zone, 'medium')}
                    <CellSub>
                      {TRIGGERS[/** @type {keyof typeof TRIGGERS} */ (r.trigger)] ?? r.trigger}
                      {r.actor !== 'Nightly schedule' ? ` · ${r.actor}` : ''}
                    </CellSub>
                  </Td>
                  <Td className="min-w-[180px]">
                    {names.get(r.templateId)?.name ?? 'Removed schedule'}
                    <CellSub>Through {formatCalendarDate(r.through, 'medium')}</CellSub>
                  </Td>
                  <Td className="min-w-[200px] text-[13px]">
                    {[
                      `${r.created} added`,
                      r.updated && `${r.updated} changed`,
                      r.closed && `${r.closed} closed`,
                      r.kept && `${r.kept} kept`,
                      r.skipped && `${r.skipped} skipped`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Td>
                  <Td className="min-w-[260px] text-[13px] text-ink-soft">{r.notes.length ? r.notes.join(' ') : <span className="text-muted">—</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-[25px] py-6 text-[13px] text-muted">No runs yet.</p>
        )}
      </Panel>
    </>
  )
}
