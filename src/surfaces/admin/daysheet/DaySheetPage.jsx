import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Panel } from '../../../ui/Panel'
import { EmptyState } from '../../../ui/EmptyState'
import { Select } from '../../../ui/Field'
import { DateNav } from '../../../components/DateNav'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { useToast } from '../../../hooks/useToast'
import { allYachts } from '../../../domain/bookings'
import { daySummary, departuresOn, formatSeconds, holdsToSettle } from '../../../domain/daySheet'
import { formatMoney, money } from '../../../domain/money'
import { addDays, formatCalendarDate, relativeDay, zoneLabel, zonedInstant } from '../../../domain/time'
import { dockPermissions } from './permissions'
import { useSunlight } from './useSunlight'
import { DepartureCard } from './DepartureCard'
import { PartyLookup } from './PartyLookup'
import { PrintDaySheet } from './PrintDaySheet'
import { DepartDialog, NoShowDialog, ReturnDialog, SettleHoldDialog } from './DockDialogs'
import { Notice } from '../../../ui/Notice'
import { liveParams } from '../../../lib/url'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Day sheet — Dock Mode (PRD §11.3 Screen 27, §13.7): the dockmaster's one
 * screen for the day. Every departure in time order, with its hull, tour,
 * crew and parties, and for each party exactly what stands between them and
 * the boat — then check in, see the boat off and bring it back.
 *
 * Tablet-first: large targets, nothing that needs a hover, and a sunlight
 * mode for glare. The date and yacht filter live in the URL, so a printed
 * sheet and a bookmarked one show the same day.
 */
export function DaySheetPage() {
  const state = useWorkspace()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [sun, setSun] = useSunlight()
  const [dialog, setDialog] = useState(/** @type {null | { kind: 'depart' | 'return', key: string } | { kind: 'noshow' | 'settle', bookingId: string }} */ (null))

  const today = state.workspace.today
  const date = DATE.test(params.get('date') ?? '') ? /** @type {string} */ (params.get('date')) : today
  const yachtId = params.get('yacht') ?? ''
  const perms = dockPermissions(state.session.role)
  const departures = departuresOn(state, date, { yachtId })
  const summary = daySummary(departures)
  const zone = zoneLabel(zonedInstant(date, '12:00', state.workspace.timezone), state.workspace.timezone)
  const yachts = allYachts(state).filter((y) => y.status !== 'retired' && y.status !== 'draft')

  /** @param {Record<string, string>} patch */
  const go = (patch) => {
    setParams(
      () => {
        const next = liveParams()
        for (const [k, v] of Object.entries(patch)) {
          if (!v || (k === 'date' && v === today)) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  }

  const done = (/** @type {string} */ message) => {
    setDialog(null)
    toast(message)
  }
  const current = dialog && 'key' in dialog ? departures.find((d) => d.key === dialog.key) : null
  const noShow = dialog?.kind === 'noshow' ? departures.flatMap((d) => d.parties).find((p) => p.booking.id === dialog.bookingId) : null
  const unsettled = perms.sail ? holdsToSettle(state) : []
  const settling = dialog?.kind === 'settle' ? unsettled.find((x) => x.booking.id === dialog.bookingId) : null

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          eyebrow="Daily operations · Dock mode"
          title="Day sheet"
          sub={`${formatCalendarDate(date, 'long')} — every departure, who’s sailing, and what still stands between each party and the boat. Times in ${zone}.`}
          actions={
            <>
              <Button aria-pressed={sun} onClick={() => setSun(!sun)} size="large" variant={sun ? 'primary' : 'default'}>
                <Icon name="sun" size={16} />
                Sunlight mode {sun ? 'on' : 'off'}
              </Button>
              <Button onClick={() => window.print()} size="large">
                <Icon name="download" size={16} />
                Print day sheet
              </Button>
            </>
          }
        />

        <div className="mb-5 flex flex-wrap items-end gap-3">
          <DateNav
            large
            unit="day"
            date={date}
            isCurrent={date === today}
            onStep={(n) => go({ date: addDays(date, n) })}
            onToday={() => go({ date: today })}
            onDate={(d) => DATE.test(d) && go({ date: d })}
          />
          {date !== today && <span className="self-center text-[13px] font-medium text-muted first-letter:uppercase">{relativeDay(date, today)}</span>}
          <label className="w-[210px] max-[600px]:w-full">
            <span className="sr-only">Yacht</span>
            <Select value={yachtId} onChange={(e) => go({ yacht: e.target.value })} className="h-[52px]">
              <option value="">All yachts</option>
              {yachts.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </Select>
          </label>
          {perms.checkIn && <PartyLookup state={state} date={date} onShowDay={(d) => go({ date: d, yacht: '' })} />}
        </div>

        {unsettled.length > 0 && (
          <Notice tone="warning" title={`${unsettled.length} damage hold${unsettled.length === 1 ? '' : 's'} waiting to be settled`} className="mb-5">
            <ul className="mt-1 grid gap-2">
              {unsettled.map((x) => (
                <li key={x.booking.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    <span className="font-semibold">{x.customer?.name ?? 'Guest'}</span> · {x.booking.id} · {x.yacht?.name} · {relativeDay(x.date, today)} — {formatMoney(x.hold.amount)} held
                    {x.hold.report && <span className="block text-[12.5px]">{x.hold.report.by}: “{x.hold.report.note}”</span>}
                  </span>
                  <Button size="large" onClick={() => setDialog({ kind: 'settle', bookingId: x.booking.id })}>
                    Settle hold
                  </Button>
                </li>
              ))}
            </ul>
          </Notice>
        )}

        <StatStrip
          items={[
            { label: 'Departures', value: summary.departures, hint: `${summary.guests} guest${summary.guests === 1 ? '' : 's'} booked` },
            {
              label: 'Blocked',
              value: summary.blocked.length,
              hint: summary.blocked[0]
                ? `${summary.ready} of ${summary.parties} ready · ${summary.blocked[0].customer?.name ?? summary.blocked[0].booking.id}: ${summary.blocked[0].state.label.toLowerCase()}`
                : summary.parties
                  ? `${summary.ready} of ${summary.parties} ready · nothing outstanding`
                  : 'Nobody sailing',
              tone: summary.blocked.length ? 'alert' : 'default',
            },
            {
              label: 'Checked in',
              value: summary.aboard,
              hint: summary.medianSeconds !== null ? `Median check-in ${formatSeconds(summary.medianSeconds)}` : 'No check-ins yet',
            },
            {
              label: 'Owed at the dock',
              value: formatMoney(money(summary.owed)),
              hint: summary.owed ? 'Taken before anyone boards' : 'Every balance settled',
              tone: summary.owed ? 'alert' : 'default',
            },
          ]}
        />

        {departures.length ? (
          <ol className="grid gap-4" aria-label={`Departures on ${formatCalendarDate(date, 'long')}`}>
            {departures.map((d) => (
              <li key={d.key}>
                <DepartureCard
                  departure={d}
                  state={state}
                  perms={perms}
                  onDepart={() => setDialog({ kind: 'depart', key: d.key })}
                  onReturn={() => setDialog({ kind: 'return', key: d.key })}
                  onNoShow={(bookingId) => setDialog({ kind: 'noshow', bookingId })}
                />
              </li>
            ))}
          </ol>
        ) : (
          <Panel className="dock-surface">
            <EmptyState icon="ship" title={yachtId ? 'Nothing sailing on this yacht' : 'No departures'}>
              {yachtId ? 'Choose “All yachts” to see the rest of the day.' : `Nothing is booked to sail ${date === today ? 'today' : `on ${formatCalendarDate(date, 'long')}`}.`}
            </EmptyState>
          </Panel>
        )}
      </div>

      <PrintDaySheet state={state} date={date} departures={departures} zone={zone} />

      {dialog?.kind === 'depart' && current && <DepartDialog departure={current} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'return' && current && <ReturnDialog departure={current} onClose={() => setDialog(null)} onDone={done} />}
      {noShow && <NoShowDialog party={noShow} onClose={() => setDialog(null)} onDone={done} />}
      {settling && <SettleHoldDialog item={settling} onClose={() => setDialog(null)} onDone={done} />}
    </>
  )
}
