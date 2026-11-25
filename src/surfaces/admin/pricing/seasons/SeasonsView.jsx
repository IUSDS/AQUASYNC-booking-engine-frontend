import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel, PanelHead } from '../../../../ui/Panel'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Notice } from '../../../../ui/Notice'
import { EmptyState } from '../../../../ui/EmptyState'
import { Tabs } from '../../../../ui/Tabs'
import { Table, Td, Th, CellSub } from '../../../../ui/Table'
import { DeleteDialog } from '../../../../ui/DeleteDialog'
import { useToast } from '../../../../hooks/useToast'
import { cardLabel, rangeLabel, SEASON_LAYERS, SEASON_TONES, seasonsOn } from '../../../../domain/rates'
import { seasonRows } from '../../../../domain/pricingViews'
import { formatDate } from '../../../../domain/time'
import { deleteSeason, setSeasonArchived } from '../../../../api/seasons'
import { canStore } from '../../../../api/source'
import { StatusBadge } from '../../../../components/StatusBadge'
import { YearTimeline } from './YearTimeline'
import { SeasonDialog } from './SeasonDialog'
import { cx } from '../../../../lib/cx'

/**
 * Seasons (PRD §11.3 Screen 14): the year's named stretches on a timeline,
 * with the cards that price by each — so moving the start of high season is
 * one edit, and its reach is visible before it's made.
 *
 * Connected, seasons are layered by priority — the higher wins where two
 * cover a day — and archived, or deleted while nothing prices by them.
 *
 * @param {{ state: import('../../../../api/store').WorkspaceState }} props
 */
export function SeasonsView({ state }) {
  const toast = useToast()
  const today = state.workspace.today
  const thisYear = Number(today.slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const [dialog, setDialog] = useState(/** @type {{ kind: 'edit', id: string | null } | { kind: 'delete', id: string } | null} */ (null))
  const [busy, setBusy] = useState(false)
  // Archived ones last: they price nothing.
  const rows = useMemo(() => seasonRows(state).sort((a, b) => Number(a.season.status === 'archived') - Number(b.season.status === 'archived')), [state])
  const layered = canStore('seasonDetails')
  const now = seasonsOn(state.seasons, today)
  const years = [thisYear, thisYear + 1]
  /** @param {string} id @param {boolean} archived */
  const archive = async (id, archived) => {
    setBusy(true)
    const result = await setSeasonArchived(id, archived)
    setBusy(false)
    const name = state.seasons.find((x) => x.id === id)?.name ?? 'The season'
    toast(result.ok ? `${name} ${archived ? 'archived' : 'restored'}` : result.error)
  }
  const editing = dialog?.kind === 'edit' ? (dialog.id ? state.seasons.find((x) => x.id === dialog.id) ?? null : null) : null
  const deleting = dialog?.kind === 'delete' ? rows.find((r) => r.season.id === dialog.id) : null
  // Connected, a season a rate card still prices by can't be archived either: its rules there would then match every date.
  const canArchive = Boolean(deleting) && deleting?.season.status !== 'archived' && (layered || !deleting?.usage.length)

  return (
    <>
      <Notice
        className="mb-6"
        title={
          now.base
            ? `Today is in ${now.base.name}${now.overlays.length ? ` and ${now.overlays.map((x) => x.name).join(', ')}` : ''}`
            : !layered && now.overlays.length
              ? `Today is in ${now.overlays.map((x) => x.name).join(', ')}`
              : layered
                ? 'Today isn’t in a base season'
                : 'Today isn’t in a season'
        }
        action={
          <Button size="small" variant="primary" onClick={() => setDialog({ kind: 'edit', id: null })}>
            <Icon name="plus" size={15} />
            Add season
          </Button>
        }
      >
        {layered
          ? 'Base seasons never overlap each other; holidays and species seasons sit on top and win where both apply.'
          : 'Where two seasons cover the same day, the higher priority wins; two at the same priority can’t overlap.'}{' '}
        A rate-card rule that names a season only applies on its dates.
      </Notice>

      <Panel>
        <PanelHead
          title="The year"
          sub="Select a stretch to edit it."
          action={<Tabs label="Year" items={years.map((y) => ({ key: String(y), label: String(y) }))} value={String(year)} onChange={(k) => setYear(Number(k))} />}
        />
        <YearTimeline seasons={state.seasons} year={year} today={today} baseLabel={layered ? 'Base seasons' : 'Priority 0'} onOpen={(id) => setDialog({ kind: 'edit', id })} />
      </Panel>

      <Panel>
        <PanelHead title="Seasons" sub={`${rows.length} named · used by the rate cards beside each`} />
        {rows.length ? (
          <Table label="Seasons">
            <thead>
              <tr>
                <Th>Season</Th>
                <Th>Dates</Th>
                <Th>Used by</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ season: x, usage }) => {
                const tone = SEASON_TONES[/** @type {keyof typeof SEASON_TONES} */ (x.tone)] ?? SEASON_TONES.sky
                const upcoming = x.ranges.filter((r) => r.to >= today)
                return (
                  <tr key={x.id} className="hover:bg-row-hover/70">
                    <Td className="min-w-[200px]">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden="true" className={cx('size-3 shrink-0 rounded-full', tone.bar)} />
                        <span className="font-medium">{x.name}</span>
                      </span>
                      <CellSub>
                        {layered ? SEASON_LAYERS[x.layer].label : `Priority ${x.priority ?? 0}`}
                        {x.code ? ` · ${x.code}` : ''}
                        {x.note ? ` · ${x.note}` : ''}
                      </CellSub>
                      {x.status === 'archived' && <StatusBadge status="Archived" className="mt-1.5" />}
                    </Td>
                    <Td className="min-w-[220px]">
                      {upcoming.length ? upcoming.slice(0, 3).map((r) => <span key={r.from} className="block whitespace-nowrap">{rangeLabel(r)}</span>) : 'No dates ahead'}
                      {upcoming.length > 3 && <CellSub>and {upcoming.length - 3} more</CellSub>}
                      {x.ranges.length > upcoming.length && <CellSub>{x.ranges.length - upcoming.length} past</CellSub>}
                    </Td>
                    <Td className="min-w-[200px]">
                      {usage.length ? (
                        usage.map((u) => (
                          <Link key={u.card.id} to={`/pricing/rate-cards/${u.card.id}`} className="block hover:text-accent hover:underline">
                            {cardLabel(u.card)}
                            <span className="text-xs text-muted"> · {u.entries.map((e) => e.label).join(', ')}</span>
                          </Link>
                        ))
                      ) : (
                        <span className="text-muted">No rate card yet</span>
                      )}
                    </Td>
                    <Td align="right" className="whitespace-nowrap">
                      <span className="inline-flex gap-1.5">
                        <Button size="small" onClick={() => setDialog({ kind: 'edit', id: x.id })}>
                          Edit
                        </Button>
                        {!layered && (
                          <Button size="small" disabled={busy} onClick={() => archive(x.id, x.status !== 'archived')}>
                            {x.status === 'archived' ? 'Restore' : 'Archive'}
                          </Button>
                        )}
                        <Button size="small" onClick={() => setDialog({ kind: 'delete', id: x.id })}>
                          Delete
                        </Button>
                      </span>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon="calendar" title="No seasons yet" action={<Button onClick={() => setDialog({ kind: 'edit', id: null })}>Add season</Button>}>
            Name the stretches of your year once — high, shoulder, low, holidays — and every rate card can price by them.
          </EmptyState>
        )}
      </Panel>

      {dialog?.kind === 'edit' && (
        <SeasonDialog
          state={state}
          season={editing}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null)
            toast(message)
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          title={`Delete ${deleting.season.name}?`}
          description={deleting.usage.length ? 'It’s in use, so it can’t be deleted yet.' : 'No rate card prices by it.'}
          confirmLabel="Delete season"
          blocked={
            deleting.usage.length
              ? `${deleting.usage.map((u) => cardLabel(u.card)).join(', ')} price${deleting.usage.length === 1 ? 's' : ''} by it. Remove those rules — ${layered ? 'in a new version for a published card' : 'in a new draft for a published card'} — first${canArchive ? ', or archive it instead.' : '.'}`
              : null
          }
          onConfirm={() => deleteSeason(deleting.season.id)}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null)
            toast(`${deleting.season.name} deleted`)
          }}
          instead={
            canArchive
              ? {
                  label: 'Archive it instead',
                  run: () => setSeasonArchived(deleting.season.id, true),
                  done: () => {
                    setDialog(null)
                    toast(`${deleting.season.name} archived`)
                  },
                }
              : null
          }
        >
          <p className="text-[13px] text-ink-soft">
            Its dates ({deleting.season.ranges.map(rangeLabel).join(', ')}) stop being a season. Last changed {formatDate(deleting.season.updatedAt, state.workspace.timezone, 'medium')}.
            {!layered && ' If a fleet runs on it or a quote was priced by it, the booking service keeps it — archive it then.'}
          </p>
        </DeleteDialog>
      )}
    </>
  )
}
