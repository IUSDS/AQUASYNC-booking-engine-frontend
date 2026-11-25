import { useClock } from '../../../hooks/useClock'
import { actorName } from '../../../api/audit'
import { formatMoney } from '../../../domain/money'
import { formatCalendarDate, formatDateTime, formatTime } from '../../../domain/time'

/**
 * The day sheet as it prints (PRD §11.3 Screen 27 "Print view"): one table,
 * black on white, every departure and party on it — for the clipboard on the
 * dock and the captain's pocket. Hidden on screen.
 *
 * @param {{
 *   state: import('../../../api/store').WorkspaceState,
 *   date: string,
 *   departures: import('../../../domain/daySheet').Departure[],
 *   zone: string,
 * }} props
 */
export function PrintDaySheet({ state, date, departures, zone }) {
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
              {['Time', 'Yacht · tour', 'Crew', 'Party', 'Guests', 'Balance', 'Documents', 'Hold', 'Status'].map((h) => (
                <th key={h} scope="col" className={`${cell} border-black font-semibold`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {departures.flatMap((d) =>
              d.parties.map((p, i) => (
                <tr key={p.booking.id} className="break-inside-avoid">
                  <td className={cell}>{i === 0 ? `${formatTime(d.starts_at, d.timezone)}–${formatTime(d.ends_at, d.timezone)}` : ''}</td>
                  <td className={cell}>{i === 0 ? `${d.yacht?.name ?? '—'} · ${d.experience?.name ?? '—'}` : ''}</td>
                  <td className={cell}>{i === 0 ? d.crew.map((c) => `${c.role}: ${c.person?.name ?? 'UNASSIGNED'}`).join('; ') || '—' : ''}</td>
                  <td className={cell}>
                    {p.customer?.name ?? '—'}
                    <br />
                    {p.booking.id}
                  </td>
                  <td className={`${cell} tabular-nums`}>{p.booking.checkIn ? `${p.booking.checkIn.arrived.length} / ${p.booking.guests.length}` : p.booking.guests.length}</td>
                  <td className={`${cell} tabular-nums`}>{p.picture.owed.amount_cents > 0 && p.booking.status === 'confirmed' ? `${formatMoney(p.picture.owed, { cents: true })} DUE` : 'Settled'}</td>
                  <td className={cell}>{p.picture.docs.complete ? 'All signed' : !p.picture.docs.agreementSigned ? 'Agreement unsigned' : `${p.picture.unsigned.length} waiver${p.picture.unsigned.length === 1 ? '' : 's'} unsigned`}</td>
                  <td className={cell}>{p.picture.holdAmount ? (p.booking.damageHold ? 'Authorized' : `${formatMoney(p.picture.holdAmount)} needed`) : '—'}</td>
                  <td className={cell}>{p.state.label}</td>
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
