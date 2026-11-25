import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'
import { Panel } from '../../../../ui/Panel'
import { EmptyState } from '../../../../ui/EmptyState'
import { TextLink } from '../../../../ui/TextLink'
import { useWorkspace } from '../../../../hooks/useWorkspace'
import { useClock } from '../../../../hooks/useClock'
import { actorName } from '../../../../api/audit'
import { manifestFor } from '../../../../domain/daySheet'
import { kindOf } from '../../../../domain/crew'
import { DOCUMENT_STATE } from '../../../../domain/status'
import { formatCalendarDate, formatDate, formatDateTime, formatTime, localDate, zoneLabel } from '../../../../domain/time'
import { GUEST_TYPES, describeParty } from '../../bookings/detail/words'
import { dockPermissions } from '../permissions'

/** The licence a captain sails under, named on the manifest. */
const LICENCES = ['uscg_master', 'uscg_oupv']

/**
 * Passenger manifest (PRD §11.3 Screen 29): who is aboard, in a clean layout
 * that prints to one document — trip, hull, crew, every guest with their
 * details and answers, emergency contacts, signature status, equipment.
 *
 * It covers the whole departure: on a shared trip, every party aboard. Before
 * check-in it lists who's booked; after, who actually boarded.
 */
export function ManifestPage() {
  const { bookingId = '' } = useParams()
  const state = useWorkspace()
  const now = useClock(60000)
  const m = manifestFor(state, bookingId)
  const perms = dockPermissions(state.session.role)

  if (!m || !perms.manifest) {
    return (
      <Panel className="mt-2">
        <EmptyState icon="book" title="No manifest" action={<TextLink to="/day-sheet">Back to the day sheet</TextLink>}>
          This booking isn’t sailing — it may be a quote, cancelled or rebooked.
        </EmptyState>
      </Panel>
    )
  }

  const d = m.departure
  const tz = d.timezone
  const date = localDate(d.starts_at, tz)
  const crewAboard = m.crew.length
  const refs = m.parties.map((p) => p.booking.id).join(', ')
  const notes = d.experience?.safetyNotes?.trim()

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={`/day-sheet${date === state.workspace.today ? '' : `?date=${date}`}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
          <span aria-hidden="true">‹</span> Day sheet
        </Link>
        <Button variant="primary" size="large" onClick={() => window.print()}>
          <Icon name="download" size={16} />
          Print manifest
        </Button>
      </div>

      <article className="mx-auto max-w-[1020px] rounded-[24px] border border-white/60 bg-white px-10 py-9 text-ink shadow-[0_18px_44px_#1726381a] max-[600px]:px-5 max-[600px]:py-6 print:max-w-none print:rounded-none print:border-0 print:p-0 print:text-[11px] print:text-black print:shadow-none">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[1.6px] text-muted uppercase print:text-black">{state.workspace.company} · Passenger manifest</p>
            <h1 className="mt-1.5 font-display text-[28px] leading-tight font-medium tracking-[-0.8px] print:text-[20px]">
              {d.yacht?.name ?? 'A removed yacht'} · {d.experience?.name ?? 'Trip'}
            </h1>
          </div>
          <p className="text-right text-sm print:text-[11px]">
            <span className="font-semibold">{formatCalendarDate(date, 'long')}</span>
            <br />
            {formatTime(d.starts_at, tz)}–{formatTime(d.ends_at, tz)} {zoneLabel(d.starts_at, tz)}
          </p>
        </header>

        <dl className="mt-5 grid grid-cols-4 gap-5 text-sm max-[760px]:grid-cols-2 print:text-[11px]">
          <Fact label="Departure point">{d.yacht?.marina ?? '—'}</Fact>
          <Fact label="Hull">
            {d.yacht?.name ?? '—'}
            {d.yacht?.registration && <span className="block text-xs text-muted print:text-black">Reg. {d.yacht.registration}</span>}
            {d.yacht?.hullId && <span className="block text-xs text-muted print:text-black">HIN {d.yacht.hullId}</span>}
          </Fact>
          <Fact label={m.present === null ? 'Guests booked' : 'Guests aboard'}>{m.present ?? m.guests}</Fact>
          <Fact label="Souls on board">
            {(m.present ?? m.guests) + crewAboard}
            <span className="block text-xs text-muted print:text-black">
              {m.present ?? m.guests} guest{(m.present ?? m.guests) === 1 ? '' : 's'} + {crewAboard} crew
            </span>
          </Fact>
        </dl>

        <Section title="Crew">
          {m.crew.length ? (
            <Grid
              head={['Role', 'Name', 'Phone', 'Licence']}
              rows={m.crew.map((c) => {
                const licence = c.person?.certificates.find((x) => LICENCES.includes(x.kind))
                return [c.role, c.person?.name ?? '—', c.person?.phone ?? '—', licence ? `${kindOf(licence.kind).label} · ${licence.number}` : '—']
              })}
            />
          ) : (
            <p className="text-sm text-status-warning-fg print:text-black">No crew confirmed for this departure.</p>
          )}
        </Section>

        {m.parties.map((p) => {
          const b = p.booking
          const answers = m.perBooking.filter((q) => b.answers[q.id])
          return (
            <Section
              key={b.id}
              title={`${p.customer?.name ?? b.id} · ${b.id}`}
              sub={`${describeParty(b.party)}${p.customer?.phone ? ` · lead guest ${p.customer.phone}` : ''} · ${
                p.agreement
                  ? p.agreement.status === 'signed'
                    ? `charter agreement signed by ${p.agreement.signedBy ?? 'the lead guest'}${p.agreement.signedAt ? ` ${formatDate(p.agreement.signedAt, tz, 'medium')}` : ''}`
                    : 'charter agreement NOT signed'
                  : 'no charter agreement'
              }`}
            >
              <Grid
                head={['#', 'Guest', 'Type', ...m.perGuest.map((q) => q.label), 'Waiver', 'Aboard']}
                rows={p.guests.map((g, i) => [
                  String(i + 1),
                  g.name ?? 'Details not given',
                  GUEST_TYPES[/** @type {keyof typeof GUEST_TYPES} */ (g.type)],
                  ...m.perGuest.map((q) => g.answers[q.id] || '—'),
                  b.waiversRequired === false ? 'Not required' : DOCUMENT_STATE[/** @type {keyof typeof DOCUMENT_STATE} */ (g.waiver)],
                  g.present === null ? '☐' : g.present ? '✓ Aboard' : 'Not here',
                ])}
              />
              <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3 text-sm max-[600px]:grid-cols-1 print:text-[11px]">
                {answers.map((q) => (
                  <Fact key={q.id} label={q.label}>
                    {b.answers[q.id]}
                  </Fact>
                ))}
                {m.perBooking.some((q) => q.id === 'emergency') && !b.answers.emergency && <Fact label="Emergency contact">Not given — ask the lead guest before boarding</Fact>}
                {b.notes && <Fact label="Notes">{b.notes}</Fact>}
                {(p.addons.length > 0 || p.equipment.length > 0) && (
                  <Fact label="Add-ons & equipment">
                    {[...p.addons.map((a) => `${a.name}${a.quantity > 1 ? ` × ${a.quantity}` : ''}`), ...p.equipment.map((e) => `${e.name} × ${e.quantity}`)].join(' · ')}
                  </Fact>
                )}
              </dl>
            </Section>
          )
        })}

        {notes && (
          <Section title="Safety notes">
            <p className="text-sm leading-relaxed print:text-[11px]">{notes}</p>
          </Section>
        )}

        <footer className="mt-8 flex flex-wrap justify-between gap-3 border-t border-line pt-3 text-[11px] text-muted print:border-black print:text-black">
          <span>
            Printed {formatDateTime(now, state.workspace.timezone, 'medium')} by {actorName(state)} · {refs}
          </span>
          <span>Contains guests’ personal details — keep it with the boat and shred it after the trip.</span>
        </footer>
      </article>
    </>
  )
}

/** @param {{ title: string, sub?: string, children: import('react').ReactNode }} props */
function Section({ title, sub, children }) {
  return (
    <section className="mt-7 break-inside-avoid print:mt-5">
      <h2 className="text-[15px] font-semibold print:text-[12px]">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted print:text-black">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** @param {{ head: string[], rows: string[][] }} props */
function Grid({ head, rows }) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full border-collapse text-left text-sm print:text-[11px]">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="border-b border-ink px-2.5 py-2 text-[11px] font-semibold tracking-[0.5px] text-muted uppercase first:pl-0 print:px-1.5 print:text-black">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="break-inside-avoid">
              {r.map((cell, j) => (
                <td key={j} className="border-b border-line px-2.5 py-2 align-top first:pl-0 print:border-[#999] print:px-1.5">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** @param {{ label: string, children: import('react').ReactNode }} props */
function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold tracking-[0.6px] text-muted uppercase print:text-black">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  )
}
