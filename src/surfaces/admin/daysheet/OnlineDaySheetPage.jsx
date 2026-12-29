import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import { StatStrip } from '../../../ui/StatStrip'
import { Button } from '../../../ui/Button'
import { Icon } from '../../../ui/Icon'
import { Panel } from '../../../ui/Panel'
import { EmptyState } from '../../../ui/EmptyState'
import { Select } from '../../../ui/Field'
import { ReasonDialog } from '../../../ui/ReasonDialog'
import { BookingLink } from '../../../components/BookingLink'
import { DateNav } from '../../../components/DateNav'
import { ModuleLoad } from '../../../components/ModuleLoad'
import { StatusBadge } from '../../../components/StatusBadge'
import { useClock } from '../../../hooks/useClock'
import { useToast } from '../../../hooks/useToast'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { actorName } from '../../../api/audit'
import { readDaySheet, sailDeparture } from '../../../api/daySheet'
import { waitingOn } from '../../../api/source'
import { allYachts, lookup } from '../../../domain/bookings'
import { formatMoney } from '../../../domain/money'
import { addDays, formatCalendarDate, formatDateTime, formatTime, relativeDay, zoneLabel, zonedInstant } from '../../../domain/time'
import { liveParams } from '../../../lib/url'
import { cx } from '../../../lib/cx'
import { useReport } from '../reports/useReport'
import { dockPermissions } from './permissions'
import { useSunlight } from './useSunlight'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** @typedef {import('../../../api/daySheet').SheetDeparture} SheetDeparture */

const guestsWord = (/** @type {number} */ n) => `${n} guest${n === 1 ? '' : 's'}`

/**
 * The day sheet when the console is connected: the booking service's list of
 * the day's departures, each boat's parties, crew and money owed, and marking
 * it away and back. The service has no check-in, damage holds or manifest, so
 * the sample workspace's steps for those aren't here.
 */
export function OnlineDaySheetPage() {
  const state = useWorkspace()
  const waiting = waitingOn(state, ['yachts', 'tourTypes', 'bookings'])
  if (waiting) return <ModuleLoad {...waiting} />
  return <DaySheet />
}

function DaySheet() {
  const state = useWorkspace()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [sun, setSun] = useSunlight()
  const [dialog, setDialog] = useState(/** @type {null | { departure: SheetDeparture, to: 'in_progress' | 'completed' }} */ (null))

  const today = state.workspace.today
  const date = DATE.test(params.get('date') ?? '') ? /** @type {string} */ (params.get('date')) : today
  const yachtId = params.get('yacht') ?? ''
  const perms = dockPermissions(state.session.role)
  const { data, loading, stale, error, retry } = useReport(readDaySheet, { date, yachtId })
  // Another day's boats never stand under this day's heading while it's read.
  const sheet = /** @type {{ date: string, departures: SheetDeparture[] } | null} */ (data)
  const departures = sheet && sheet.date === date ? sheet.departures : null
  const parties = (departures ?? []).flatMap((d) => d.parties)
  const owing = (departures ?? []).filter((d) => d.balance.amount_cents > 0)
  const owed = owing.reduce((n, d) => n + d.balance.amount_cents, 0)
  const noon = zonedInstant(date, '12:00', state.workspace.timezone)
  const yachts = allYachts(state).filter((y) => y.status !== 'retired' && y.status !== 'draft')
  const l = lookup(state)
  const tripName = (/** @type {SheetDeparture} */ d) => `${l.experiences.get(d.experienceId)?.name ?? 'Trip'} on ${l.yachts.get(d.yachtId)?.name ?? 'a yacht'}`

  /** @param {Record<string, string>} patch */
  const go = (patch) => {
    const next = liveParams()
    for (const [k, v] of Object.entries(patch)) {
      if (!v || (k === 'date' && v === today)) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          eyebrow="Daily operations"
          title="Day sheet"
          sub={`${formatCalendarDate(date, 'long')}. Every departure, who’s sailing, their crew and what’s still owed.`}
          actions={
            <>
              <Button aria-pressed={sun} onClick={() => setSun(!sun)} size="large" variant={sun ? 'primary' : 'default'}>
                <Icon name="sun" size={16} />
                Sunlight mode {sun ? 'on' : 'off'}
              </Button>
              <Button onClick={() => window.print()} size="large" disabled={!departures}>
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
          <Button size="large" onClick={retry} disabled={loading}>
            <Icon name="repeat" size={16} />
            {loading ? 'Reading…' : 'Refresh'}
          </Button>
        </div>

        {departures && (
          <StatStrip
            items={[
              { label: 'Departures', value: departures.length, hint: `${parties.length} booking${parties.length === 1 ? '' : 's'}` },
              { label: 'Guests', value: parties.reduce((n, p) => n + p.guests, 0), hint: 'Booked to sail' },
              {
                label: 'Under way',
                value: departures.filter((d) => d.parties.some((p) => p.status === 'in_progress')).length,
                hint: `${departures.filter((d) => d.parties.length > 0 && d.parties.every((p) => p.status === 'completed')).length} back`,
              },
              {
                label: 'Still owed',
                value: formatMoney({ amount_cents: owed, currency: owing[0]?.balance.currency ?? 'usd' }),
                hint: owed ? 'Across the day’s bookings' : 'Every balance settled',
                tone: owed ? 'alert' : 'default',
              },
            ]}
          />
        )}

        {error ? (
          <Panel>
            <EmptyState icon="warning" title="The day sheet couldn’t be read" action={<Button onClick={retry}>Try again</Button>}>
              {error}
            </EmptyState>
          </Panel>
        ) : !departures ? (
          <ModuleLoad state="loading" label="Departures" />
        ) : departures.length ? (
          <ol className={cx('grid gap-4', stale && 'opacity-60')} aria-label={`Departures on ${formatCalendarDate(date, 'long')}`}>
            {departures.map((d) => (
              <li key={d.id}>
                <Departure departure={d} name={tripName(d)} perms={perms} canSail={perms.sail && date <= today} onSail={(to) => setDialog({ departure: d, to })} />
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

      {departures && <PrintSheet state={state} date={date} departures={departures} name={tripName} zone={zoneLabel(noon, state.workspace.timezone)} />}

      {dialog && (
        <ReasonDialog
          title={dialog.to === 'in_progress' ? 'Mark this boat departed?' : 'Mark this boat returned?'}
          description={`${formatTime(dialog.departure.startsAt, dialog.departure.timezone)} · ${tripName(dialog.departure)}`}
          notice={
            dialog.to === 'in_progress'
              ? 'Its confirmed bookings are recorded as under way. That can’t be undone. Bookings still on hold stay as they are.'
              : 'Its bookings are recorded as completed. A completed booking can’t be changed or cancelled afterwards.'
          }
          tone={dialog.to === 'in_progress' && dialog.departure.parties.some((p) => p.status === 'hold') ? 'warning' : 'info'}
          label=""
          askReason={false}
          confirmLabel={dialog.to === 'in_progress' ? 'Mark departed' : 'Mark returned'}
          onConfirm={async () => {
            const result = await sailDeparture(dialog.departure, dialog.to)
            // Some of its bookings may have gone through before one was refused.
            retry()
            return result
          }}
          onClose={() => setDialog(null)}
          onDone={() => {
            toast(`${tripName(dialog.departure)} marked ${dialog.to === 'in_progress' ? 'departed' : 'returned'}`)
            setDialog(null)
          }}
        />
      )}
    </>
  )
}

/**
 * One boat leaving: when, which trip, its crew, and a row for each party.
 *
 * @param {{ departure: SheetDeparture, name: string, perms: import('./permissions').DockPermissions, canSail: boolean, onSail: (to: 'in_progress' | 'completed') => void }} props
 */
function Departure({ departure: d, name, perms, canSail, onSail }) {
  const waiting = d.parties.some((p) => p.status === 'confirmed')
  const away = d.parties.some((p) => p.status === 'in_progress')
  return (
    <Panel className="dock-surface mb-0">
      <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-5 pb-4 max-[600px]:px-4">
        <div className="min-w-0">
          <h2 className="font-display text-[22px] font-medium tracking-[-0.4px]">
            {formatTime(d.startsAt, d.timezone)}–{formatTime(d.endsAt, d.timezone)} <span className="text-[13px] font-normal text-muted">{zoneLabel(d.startsAt, d.timezone)}</span>
          </h2>
          <p className="mt-1 text-[15px] font-medium">
            {name} · {guestsWord(d.guests)}
          </p>
          <p className="mt-1 text-[13px] text-ink-soft">
            {d.crew.length ? d.crew.map((c) => `${c.role}: ${c.name}${c.accepted ? '' : ' (hasn’t accepted)'}`).join(' · ') : <span className="text-status-critical-fg">No crew assigned</span>}
          </p>
        </div>
        {canSail && (waiting || away) && (
          <div className="flex flex-wrap gap-2">
            {waiting && (
              <Button size="large" variant="primary" onClick={() => onSail('in_progress')}>
                Mark departed
              </Button>
            )}
            {away && (
              <Button size="large" variant={waiting ? 'default' : 'primary'} onClick={() => onSail('completed')}>
                Mark returned
              </Button>
            )}
          </div>
        )}
      </div>
      <ul className="border-t border-line-soft/70" aria-label={`Parties on ${name}`}>
        {d.parties.map((p) => (
          <li key={p.uuid} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line-soft/70 px-6 py-4 last:border-b-0 max-[600px]:px-4">
            <div className="min-w-[180px] flex-1">
              <p className="text-[15px] font-medium">{p.name || 'Guest'}</p>
              <p className="mt-0.5 text-[13px] text-muted">
                {perms.openBooking ? (
                  <BookingLink bookingId={p.reference} className="font-medium text-accent hover:underline">
                    {p.reference}
                  </BookingLink>
                ) : (
                  p.reference
                )}{' '}
                · {guestsWord(p.guests)}
                {p.phone && (
                  <>
                    {' · '}
                    <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} className="hover:underline">
                      {p.phone}
                    </a>
                  </>
                )}
              </p>
              {p.notes && <p className="mt-1 text-[13px] whitespace-pre-line text-ink-soft">{p.notes}</p>}
            </div>
            <span className={cx('text-sm tabular-nums', p.balance.amount_cents > 0 ? 'font-semibold text-status-critical-fg' : 'text-muted')}>
              {p.balance.amount_cents > 0 ? `${formatMoney(p.balance, { cents: true })} owed` : 'Paid'}
            </span>
            <StatusBadge status={p.statusLabel} />
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/**
 * The sheet on paper: one table, black on white. Hidden on screen.
 *
 * @param {{ state: import('../../../api/store').WorkspaceState, date: string, departures: SheetDeparture[], name: (d: SheetDeparture) => string, zone: string }} props
 */
function PrintSheet({ state, date, departures, name, zone }) {
  const now = useClock(60000)
  const cell = 'border-b border-[#999] px-2 py-1.5 align-top text-left'
  return (
    <section className="hidden text-[11px] leading-snug text-black print:block">
      <header className="mb-4 flex items-end justify-between border-b-2 border-black pb-2">
        <div>
          <p className="text-[10px] tracking-[1px] uppercase">{state.workspace.company} · Day sheet</p>
          <h1 className="text-[20px] font-semibold">{formatCalendarDate(date, 'long')}</h1>
        </div>
        <p className="text-right text-[10px]">
          Times in {zone}
          <br />
          Printed {formatDateTime(now, state.workspace.timezone, 'medium')} by {actorName(state)}
        </p>
      </header>
      {departures.length ? (
        <table className="w-full border-collapse">
          <thead>
            <tr className="text-[10px] uppercase">
              {['Time', 'Trip', 'Crew', 'Party', 'Phone', 'Guests', 'Balance', 'Status', 'Notes'].map((h) => (
                <th key={h} scope="col" className={`${cell} border-black font-semibold`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {departures.flatMap((d) =>
              d.parties.map((p, i) => (
                <tr key={p.uuid} className="break-inside-avoid">
                  <td className={cell}>{i === 0 ? `${formatTime(d.startsAt, d.timezone)}–${formatTime(d.endsAt, d.timezone)}` : ''}</td>
                  <td className={cell}>{i === 0 ? name(d) : ''}</td>
                  <td className={cell}>{i === 0 ? d.crew.map((c) => `${c.role}: ${c.name}`).join('; ') || 'UNASSIGNED' : ''}</td>
                  <td className={cell}>
                    {p.name || 'Guest'}
                    <br />
                    {p.reference}
                  </td>
                  <td className={cell}>{p.phone}</td>
                  <td className={`${cell} tabular-nums`}>{p.guests}</td>
                  <td className={`${cell} tabular-nums`}>{p.balance.amount_cents > 0 ? `${formatMoney(p.balance, { cents: true })} DUE` : 'Paid'}</td>
                  <td className={cell}>{p.statusLabel}</td>
                  <td className={cell}>{p.notes}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      ) : (
        <p>No departures.</p>
      )}
    </section>
  )
}
