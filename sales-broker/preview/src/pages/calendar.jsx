import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { ChoiceCards, Field, Select, Textarea } from '../../../../src/ui/Field'
import { Icon } from '../../../../src/ui/Icon'
import { Modal } from '../../../../src/ui/Modal'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel } from '../../../../src/ui/Panel'
import { cx } from '../../../../src/lib/cx'
import { cancelAppointment, recordOutcome } from '../lib/actions'
import { usePreview } from '../lib/context'
import { TURNAROUND, contactOf, openDeadlines, staffOf, yachtOf } from '../lib/rules'
import { HOLIDAYS, addDays, addMins, clock, dateOf, dayLong, dayShort, dowOf, hourOf, monthName, weekday } from '../lib/time'
import { Switcher } from '../parts'
import { BookAppointment } from './book'
import { Compare } from '../compare'

const FROM = 8
const TO = 20
const ROW = 46

export function Calendar() {
  const { db } = usePreview()
  const [view, setView] = useState('week')
  const [day, setDay] = useState(dateOf(db.now))
  const [yacht, setYacht] = useState('')
  const [booking, setBooking] = useState(false)
  const [openId, setOpenId] = useState('')
  const monday = addDays(day, -((dowOf(day) + 6) % 7))
  const month = `${day.slice(0, 7)}-01`
  const days = view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : Array.from({ length: 42 }, (_, i) => addDays(addDays(month, -((dowOf(month) + 6) % 7)), i))
  const ok = (x) => !yacht || x === yacht
  const visits = db.appointments.filter((a) => a.status !== 'cancelled' && ok(a.listing))
  const trips = db.charters.filter((c) => ok(c.listing))
  const dates = openDeadlines(db).filter((d) => ok(d.sale.listing))
  const step = (n) => setDay(view === 'week' ? addDays(day, 7 * n) : addDays(month, n > 0 ? 32 : -1))
  const short = (d) => `${d.name.replace('Buyer’s decision due', 'Decision').replace(' due', '').replace('Survey and sea trial done by', 'Survey by')}: ${yachtOf(db, d.sale.listing).name}`
  const open = db.appointments.find((a) => a.id === openId)

  return (
    <>
      <PageHeader title={<>Calendar<Compare id="clash" /></>} sub="Showings, sea trials and contract dates, with charters shown so nobody books over them." actions={<Button variant="primary" onClick={() => setBooking(true)}>Book a showing</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1"><Button size="small" aria-label="Earlier" onClick={() => step(-1)}><Icon name="chevronLeft" size={16} /></Button><Button size="small" onClick={() => setDay(dateOf(db.now))}>Today</Button><Button size="small" aria-label="Later" onClick={() => step(1)}><Icon name="chevronRight" size={16} /></Button></div>
        <h2 className="font-display text-xl font-[500] tracking-[-0.5px]">{view === 'week' ? `${dayShort(days[0])} to ${dayShort(days[6])}` : monthName(month)}</h2>
        <div className="ml-auto flex flex-wrap items-center gap-3"><Select aria-label="Yacht" className="w-48!" value={yacht} onChange={(e) => setYacht(e.target.value)}><option value="">All yachts</option>{db.listings.filter((l) => ['live', 'contract'].includes(l.status)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select><Switcher label="View" value={view} onChange={setView} options={[['week', 'Week'], ['month', 'Month']]} /></div>
      </div>
      <Panel>
        <div className="thin-scroll overflow-x-auto" tabIndex={0} role="region" aria-label="Calendar">
          {view === 'week' ? (
            <div className="min-w-[980px]">
              <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-line">
                <span />
                {days.map((d) => (
                  <div key={d} className={cx('min-h-[92px] border-l border-line px-2 py-2.5', d === dateOf(db.now) && 'bg-accent-wash/60')}>
                    <p className="text-[13px] text-muted">{weekday(d)} <span className={cx('font-medium', d === dateOf(db.now) ? 'text-accent-strong' : 'text-ink')}>{Number(d.slice(8))}</span></p>
                    {HOLIDAYS[d] && <p className="mt-1 text-xs leading-snug text-muted">{HOLIDAYS[d]}</p>}
                    {dates.filter((x) => dateOf(x.due) === d).map((x) => <Link key={x.sale.id + x.id} to={`/sales/${x.sale.id}`} className="mt-1 block rounded-lg bg-status-warning-bg px-2 py-1 text-xs leading-snug font-medium text-status-warning-fg hover:underline">{short(x)}</Link>)}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]">
                <div className="relative" style={{ height: (TO - FROM) * ROW }}>{Array.from({ length: TO - FROM - 1 }, (_, i) => <span key={i} className="absolute right-2 -translate-y-1/2 text-xs text-muted" style={{ top: (i + 1) * ROW }}>{((FROM + i) % 12) + 1} {FROM + i + 1 < 12 ? 'am' : 'pm'}</span>)}</div>
                {days.map((d) => (
                  <div key={d} className={cx('relative border-l border-line', d === dateOf(db.now) && 'bg-accent-wash/30')} style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${ROW - 1}px, #e1e7ef ${ROW - 1}px, #e1e7ef ${ROW}px)` }}>
                    {trips.filter((c) => dateOf(c.at) === d).map((c) => (
                      <div key={c.id} className="absolute inset-x-1" style={{ top: (hourOf(c.at) - FROM) * ROW, height: (Math.min(TO, hourOf(c.end) + TURNAROUND / 60) - hourOf(c.at)) * ROW }}>
                        <div className="blocked-hatch rounded-lg border border-[#d9c7a0] px-2 py-1.5 text-xs leading-snug text-[#6b4c14]" style={{ height: (hourOf(c.end) - hourOf(c.at)) * ROW }}><strong className="font-semibold">{yachtOf(db, c.listing).name}</strong><br />Charter until {clock(c.end)}</div>
                        <p className="px-2 pt-1 text-xs text-muted">Turnaround</p>
                      </div>
                    ))}
                    {visits.filter((a) => dateOf(a.at) === d).map((a) => {
                      const aside = trips.some((c) => dateOf(c.at) === d && a.at < addMins(c.end, TURNAROUND) && addMins(a.at, a.mins) > c.at)
                      return <button key={a.id} type="button" onClick={() => setOpenId(a.id)} className={cx('absolute overflow-hidden rounded-lg px-2 py-1 text-left text-xs leading-snug', aside ? 'right-1 left-1/2' : 'inset-x-1', a.status === 'booked' ? 'bg-accent text-white' : 'bg-[#d9e4f7] text-ink-soft')} style={{ top: (hourOf(a.at) - FROM) * ROW + 1, height: Math.max(38, (a.mins / 60) * ROW - 2) }}><strong className="block truncate font-semibold">{yachtOf(db, a.listing).name}</strong><span className="block truncate">{a.kind}, {clock(a.at)}</span></button>
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid min-w-[900px] grid-cols-7">
              {days.map((d) => {
                const items = [...dates.filter((x) => dateOf(x.due) === d).map((x) => ({ k: x.sale.id + x.id, t: short(x), c: 'bg-status-warning-bg text-status-warning-fg' })), ...visits.filter((a) => dateOf(a.at) === d).map((a) => ({ k: a.id, id: a.id, t: `${clock(a.at)} ${yachtOf(db, a.listing).name}`, c: 'bg-accent-wash text-accent-strong' })), ...trips.filter((c) => dateOf(c.at) === d).map((c) => ({ k: c.id, t: `Charter, ${yachtOf(db, c.listing).name}`, c: 'blocked-hatch text-[#6b4c14]' }))]
                return (
                  <div key={d} className={cx('min-h-[112px] border-r border-b border-line p-2', d.slice(0, 7) !== month.slice(0, 7) && 'bg-[#eef2f7]/60', d === dateOf(db.now) && 'bg-accent-wash/50')}>
                    <button type="button" onClick={() => { setDay(d); setView('week') }} className="mb-1 rounded px-1 text-[13px] text-ink-soft hover:underline" aria-label={`Open the week of ${dayLong(d)}`}>{weekday(d)} {Number(d.slice(8))}</button>
                    {items.map((i) => (i.id ? <button type="button" key={i.k} onClick={() => setOpenId(i.id)} className={cx('mb-1 block w-full truncate rounded-md px-1.5 py-1 text-left text-xs', i.c)}>{i.t}</button> : <p key={i.k} className={cx('mb-1 truncate rounded-md px-1.5 py-1 text-xs', i.c)}>{i.t}</p>))}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Panel>
      <BookAppointment key={String(booking)} open={booking} onClose={() => setBooking(false)} />
      {open && <Visit key={open.id} a={open} onClose={() => setOpenId('')} />}
    </>
  )
}

function Visit({ a, onClose }) {
  const { db, act } = usePreview()
  const [f, setF] = useState({ status: 'attended', interest: 'Strong', note: a.note ?? '' })
  const y = yachtOf(db, a.listing)
  const done = a.status !== 'booked'
  return (
    <Modal open onClose={onClose} title={`${a.kind} on ${y.name}`} description={`${dayLong(a.at)}, ${clock(a.at)} to ${clock(addMins(a.at, a.mins))}. ${a.place}`} footer={!done && <><Button variant="danger" onClick={() => { act(cancelAppointment(a.id)); onClose() }}>Cancel it</Button><Button variant="primary" onClick={() => { act(recordOutcome(a.id, f.status, f.interest, f.note)); onClose() }}>Save outcome</Button></>}>
      <p className="mb-5">With <Link className="font-medium text-accent-strong hover:underline" to={`/buyers/${a.buyer}`}>{contactOf(db, a.buyer).name}</Link>, shown by {staffOf(db, a.broker).name}.</p>
      {done ? <p className="text-ink-soft">{a.status === 'attended' ? `Attended. Interest: ${a.interest.toLowerCase()}. ` : 'The buyer didn’t come. '}{a.note}</p> : (
        <div className="grid gap-4"><ChoiceCards legend="How did it go?" name="status" columns={2} value={f.status} onChange={(status) => setF({ ...f, status })} options={[{ value: 'attended', label: 'They came', description: 'Adds the buyer to the shown register' }, { value: 'no-show', label: 'They didn’t come' }]} />{f.status === 'attended' && <Field label="Interest"><Select value={f.interest} onChange={(e) => setF({ ...f, interest: e.target.value })}><option>Strong</option><option>Some</option><option>Little</option></Select></Field>}<Field label="What they said"><Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div>
      )}
    </Modal>
  )
}
