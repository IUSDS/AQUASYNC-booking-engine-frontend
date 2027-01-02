import { useState } from 'react'
import { Button } from '../../../../src/ui/Button'
import { Field, Input, Select } from '../../../../src/ui/Field'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { bookAppointment } from '../lib/actions'
import { usePreview } from '../lib/context'
import { clashes, contactOf, yachtOf } from '../lib/rules'
import { clock, dateOf, dayLong } from '../lib/time'

/** Book a showing, and check the yacht is free for it: charters, turnaround and other visits. */
export function BookAppointment({ open, onClose, listing = 'solenne', buyer = 'kapoor' }) {
  const { db, act } = usePreview()
  const [f, setF] = useState({ kind: 'Showing', listing, buyer, day: '2027-01-14', time: listing === 'solenne' ? '15:00' : '10:00', mins: 60 })
  const set = (k) => (e) => setF({ ...f, [k]: k === 'mins' ? Number(e.target.value) : e.target.value })
  const at = `${f.day}T${f.time}`
  const y = yachtOf(db, f.listing)
  const valid = Boolean(f.day && f.time)
  const hits = valid ? clashes(db, f.listing, at, f.mins) : []
  let free = hits.map((h) => h.free).sort().at(-1) ?? ''
  for (let i = 0; free && i < 6; i += 1) {
    const again = clashes(db, f.listing, free, f.mins)
    if (!again.length) break
    free = again.map((h) => h.free).sort().at(-1) ?? free
  }
  const past = valid && at < db.now
  return (
    <Modal open={open} onClose={onClose} title="Book a showing" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid || past || hits.length > 0} onClick={() => { act(bookAppointment({ kind: f.kind, listing: f.listing, buyer: f.buyer, at, mins: f.mins, place: y.place.split(',')[0] })); onClose() }}>Book {f.kind.toLowerCase()}</Button></>}>
      <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
        <Field label="Yacht"><Select value={f.listing} onChange={set('listing')}>{db.listings.filter((l) => ['live', 'contract'].includes(l.status)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
        <Field label="Buyer"><Select value={f.buyer} onChange={set('buyer')}>{db.buyers.map((b) => <option key={b.id} value={b.id}>{contactOf(db, b.contact).name}</option>)}</Select></Field>
        <Field label="Kind"><Select value={f.kind} onChange={set('kind')}><option>Showing</option><option>Sea trial</option><option>Survey</option></Select></Field>
        <Field label="Length"><Select value={f.mins} onChange={set('mins')}><option value={30}>30 minutes</option><option value={60}>1 hour</option><option value={90}>1 hour 30 minutes</option><option value={120}>2 hours</option><option value={240}>4 hours</option></Select></Field>
        <Field label="Day"><Input type="date" value={f.day} onChange={set('day')} /></Field>
        <Field label="Time"><Input type="time" step={900} value={f.time} onChange={set('time')} /></Field>
      </div>
      <div className="mt-5" aria-live="polite">
        {past ? <Notice tone="warning">That time has already passed.</Notice> : hits.length ? (
          <Notice tone="warning" title={`${y.name} is busy then`} action={<Button size="small" onClick={() => setF({ ...f, day: dateOf(free), time: free.slice(11) })}>Use {clock(free)}{dateOf(free) !== f.day ? ` on ${dayLong(free)}` : ''}</Button>}>
            {hits.map((h) => <p key={h.text}>{h.text}</p>)}
          </Notice>
        ) : valid && <Notice tone="success">{y.name} is free on {dayLong(at)} at {clock(at)}. {y.charters ? 'No charter can be booked over it once you save.' : ''}</Notice>}
      </div>
    </Modal>
  )
}
