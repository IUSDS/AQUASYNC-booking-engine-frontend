import { useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../../../api/reports'
import { CONNECTED } from '../../../api/source'
import { PRESET_LABELS } from '../../../domain/reports'
import { Button } from '../../../ui/Button'
import { EmptyState } from '../../../ui/EmptyState'
import { Field, Input } from '../../../ui/Field'
import { Modal } from '../../../ui/Modal'
import { Panel, PanelHead } from '../../../ui/Panel'
import { Table, Td, Th, CellSub } from '../../../ui/Table'
import { formatCalendarDate } from '../../../domain/time'
import { listOf, rangeText } from './format'
import { ReportState } from './parts'
import { useReport } from './useReport'
import { consoleLink, savedViewName } from './views'

/**
 * Saved reports: a name, a report and the parameters it was asked with.
 * Connected, the booking service keeps them for the whole company
 * (`/v2/admin/reports/saved`); on the sample workspace this browser does.
 * Each opens in the console view that shows its report, with its dates and
 * choices, reading the records as they are that day — it keeps the
 * question, not the answer.
 *
 * @typedef {import('../../../api/reports').SavedReport} SavedReport
 */
export function SavedTab() {
  const report = useReport(api.savedReports, {})
  return (
    <ReportState report={report} label="Saved reports">
      {(data) => <SavedList list={listOf(data, ['saved_reports', 'reports', 'items', 'saved', 'results'])} retry={report.retry} />}
    </ReportState>
  )
}

/** "This year", "Sep 1 – Sep 30, 2026", "All dates". @param {Record<string, any>} p */
function datesText(p) {
  const from = p?.from ?? p?.start_date
  const to = p?.to ?? p?.end_date
  if (from && to) return rangeText(String(from), String(to))
  if (p?.period && p.period in PRESET_LABELS) return PRESET_LABELS[/** @type {keyof typeof PRESET_LABELS} */ (p.period)]
  return 'Its usual dates'
}

/** @param {{ list: SavedReport[], retry: () => void }} props */
function SavedList({ list, retry }) {
  const [removing, setRemoving] = useState(/** @type {SavedReport | null} */ (null))
  const [renaming, setRenaming] = useState(/** @type {SavedReport | null} */ (null))
  return (
    <Panel>
      <PanelHead title="Your saved reports" sub={`Each opens with today’s records — it keeps the question, not the answer. ${CONNECTED ? 'Shared with everyone in your company.' : 'Kept in this browser.'}`} />
      {list.length ? (
        <Table label="Saved reports">
          <thead>
            <tr>
              <Th>Report</Th>
              <Th>Dates</Th>
              <Th>Saved</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {list.map((v) => {
              const link = consoleLink(v)
              const what = savedViewName(v)
              const at = String(v.updated_at || v.created_at || '')
              return (
                <tr key={v.id}>
                  <Td>
                    {link ? (
                      <Link to={link} className="font-medium text-accent hover:underline">
                        {v.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{v.name}</span>
                    )}
                    <CellSub>{what.tab ? `${what.view} · ${what.tab}` : `${what.view} — not shown in the console yet`}</CellSub>
                  </Td>
                  <Td>{v.link ? 'As saved' : datesText(v.parameters ?? {})}</Td>
                  <Td>{/^\d{4}-\d{2}-\d{2}/.test(at) ? formatCalendarDate(at.slice(0, 10), 'medium') : '—'}</Td>
                  <Td align="right">
                    <div className="flex justify-end gap-2">
                      {link && (
                        <Link to={link} className="inline-flex items-center rounded-btn border border-[#d8e1ee] bg-white/75 px-[11px] py-[7px] text-xs font-medium hover:bg-accent-wash">
                          Open
                        </Link>
                      )}
                      {!v.link && (
                        <Button size="small" onClick={() => setRenaming(v)}>
                          Rename
                        </Button>
                      )}
                      <Button size="small" variant="danger" onClick={() => setRemoving(v)}>
                        Remove
                      </Button>
                    </div>
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="book" title="Your reports, ready to revisit">
          Choose a report, its dates and its columns, then select Save view. Saved reports open with the records as they are that day.
        </EmptyState>
      )}
      {removing && (
        <RemoveDialog
          saved={removing}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setRemoving(null)
            retry()
          }}
        />
      )}
      {renaming && (
        <RenameDialog
          saved={renaming}
          onClose={() => setRenaming(null)}
          onDone={() => {
            setRenaming(null)
            retry()
          }}
        />
      )}
    </Panel>
  )
}

/** @param {{ saved: SavedReport, onClose: () => void, onDone: () => void }} props */
function RemoveDialog({ saved, onClose, onDone }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      title="Remove saved report?"
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const r = await api.deleteSavedReport(saved.id)
              setBusy(false)
              // Already gone is what was asked for.
              if (!r.ok && r.status !== 404) return setError(r.error)
              onDone()
            }}
          >
            Remove
          </Button>
        </>
      }
    >
      <p className="text-[14px] text-ink-soft">
        Remove “{saved.name}” from your saved reports{CONNECTED ? ' for everyone in your company' : ''}? Nothing else changes — bookings and their records stay as they are.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-xs font-medium text-status-critical-fg">
          {error}
        </p>
      )}
    </Modal>
  )
}

/** @param {{ saved: SavedReport, onClose: () => void, onDone: () => void }} props */
function RenameDialog({ saved, onClose, onDone }) {
  const [name, setName] = useState(saved.name)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const n = name.trim().slice(0, 80)
    if (!n) return setError('Name the report.')
    setBusy(true)
    const r = await api.updateSavedReport(saved.id, { name: n })
    setBusy(false)
    if (!r.ok) return setError(r.fields?.name ?? r.error)
    onDone()
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Rename saved report"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            Save name
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Field label="Report name" error={error || null}>
          <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
      </form>
    </Modal>
  )
}
