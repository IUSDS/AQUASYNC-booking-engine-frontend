import { useState } from 'react'
import { Button } from '../../../../src/ui/Button'
import { ChoiceCards, Field, Input, MoneyInput, Select, Textarea } from '../../../../src/ui/Field'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { cx } from '../../../../src/lib/cx'
import { acceptOffer, addOffer, answerOffer } from '../lib/actions'
import { usePreview } from '../lib/context'
import { FORMS } from '../lib/data'
import { parseUsd, splitCommission, usd } from '../lib/money'
import { activeSaleFor, contactOf, planDates, yachtOf } from '../lib/rules'
import { addDays, clock, dateOf, dayLong, dayWd, stamp } from '../lib/time'
import { A, Tag } from '../parts'

const STATE = { countered: 'Countered', accepted: 'Accepted', declined: 'Declined', backup: 'Backup', open: 'Awaiting an answer' }

/** One buyer's whole exchange on one yacht, oldest first. Nothing in it can be edited. */
export function Exchange({ listing, buyer, showYacht = false }) {
  const { db, act } = usePreview()
  const [dialog, setDialog] = useState('')
  const rows = db.offers.filter((o) => o.listing === listing && o.buyer === buyer)
  const last = rows[rows.length - 1]
  const l = db.listings.find((x) => x.id === listing)
  const who = contactOf(db, buyer).name
  const taken = activeSaleFor(db, listing)
  const expired = last.status === 'open' && last.expires < db.now
  return (
    <section className="rounded-2xl border border-line bg-white/70 p-5 max-[600px]:p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-medium"><A to={`/buyers/${buyer}`}>{who}</A>{showYacht && <> on <A to={`/listings/${listing}/interest`}>{l.name}</A></>}</h3>
        <Tag>{expired ? 'Expired' : last.by === 'seller' && last.status === 'open' ? 'Waiting' : STATE[last.status]}</Tag>
      </header>
      <ol className="grid gap-2.5">
        {rows.map((o) => (
          <li key={o.id} className={cx('w-[min(420px,88%)] rounded-2xl px-4 py-3', o.by === 'buyer' ? 'rounded-bl-md bg-[#eef3fb]' : 'ml-auto rounded-br-md bg-deep text-white')}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3"><strong className="font-display text-lg font-[550] tabular-nums">{usd(o.amount)}</strong><span className={cx('text-xs', o.by === 'buyer' ? 'text-muted' : 'text-[#b9c8de]')}>{stamp(o.at)}</span></span>
            <span className={cx('mt-0.5 block text-[13px]', o.by === 'buyer' ? 'text-ink-soft' : 'text-[#dbe5f3]')}>{o.by === 'buyer' ? 'Offer' : 'Owner’s counter'}, {o.deposit}% deposit. Subject to {o.conditions.toLowerCase()}. {o.status === 'open' ? `Expires ${dayWd(o.expires)}, ${clock(o.expires)}.` : ''}</span>
          </li>
        ))}
      </ol>
      {(last.status === 'open' || last.status === 'backup') && (
        <footer className="mt-4 flex flex-wrap items-center gap-2.5">
          {taken ? (
            last.status === 'open' ? <Button onClick={() => act(answerOffer(last.id, 'backup'))}>Keep as a backup offer</Button> : <p className="text-[13px] text-muted">Held behind the sale to {contactOf(db, taken.buyer).name}. It can be accepted if that sale falls through.</p>
          ) : last.by === 'buyer' || last.status === 'backup' ? (
            <><Button variant="primary" disabled={expired} onClick={() => setDialog('accept')}>Accept {usd(last.amount)}</Button><Button onClick={() => setDialog('counter')}>Counter</Button><Button variant="danger" onClick={() => act(answerOffer(last.id, 'declined'))}>Decline</Button></>
          ) : <Button onClick={() => setDialog('reply')}>Record the buyer’s answer</Button>}
          {expired && <p className="text-[13px] text-status-critical-fg">Expired. Ask for a new offer before accepting.</p>}
        </footer>
      )}
      <Accept open={dialog === 'accept'} onClose={() => setDialog('')} offer={last} />
      <OfferForm key={dialog} open={dialog === 'counter' || dialog === 'reply'} onClose={() => setDialog('')} listing={listing} buyer={buyer} by={dialog === 'counter' ? 'seller' : 'buyer'} />
    </section>
  )
}

export function OfferForm({ open, onClose, listing = '', buyer = '', by = 'buyer' }) {
  const { db, act } = usePreview()
  const [f, setF] = useState({ listing, buyer, amount: '', deposit: 10, conditions: 'Survey and sea trial', day: addDays(dateOf(db.now), 3) })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const amount = parseUsd(f.amount)
  return (
    <Modal open={open} onClose={onClose} title={by === 'seller' ? 'Counter the offer' : 'Record an offer'} description="Once saved it can’t be edited. A change of terms is a new entry, so the exchange can always be read back." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!amount || !f.listing || !f.buyer || !f.day} onClick={() => { act(addOffer({ listing: f.listing, buyer: f.buyer, by, amount, deposit: Number(f.deposit), conditions: f.conditions, expires: `${f.day}T17:00` })); onClose() }}>{by === 'seller' ? 'Save counter-offer' : 'Save offer'}</Button></>}>
      <div className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1">
        {!listing && <Field label="Yacht" required><Select value={f.listing} onChange={set('listing')}><option value="">Choose a yacht</option>{db.listings.filter((l) => ['live', 'contract'].includes(l.status)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>}
        {!buyer && <Field label="Buyer" required><Select value={f.buyer} onChange={set('buyer')}><option value="">Choose a buyer</option>{db.buyers.filter((b) => !b.sale).map((b) => <option key={b.id} value={b.id}>{contactOf(db, b.contact).name}</option>)}</Select></Field>}
        <Field label="Amount" required hint={f.listing ? `Asking ${usd(yachtOf(db, f.listing).price)}` : undefined}><MoneyInput value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Deposit, % of the price"><Input type="number" min={0} max={100} value={f.deposit} onChange={set('deposit')} /></Field>
        <Field label="Open until 5:00 pm on" required><Input type="date" value={f.day} onChange={set('day')} /></Field>
        <Field className="col-span-full" label="Subject to"><Textarea rows={2} value={f.conditions} onChange={set('conditions')} /></Field>
      </div>
    </Modal>
  )
}

/** Accepting shows what it will create before it creates it. */
function Accept({ open, onClose, offer }) {
  const { db, act } = usePreview()
  const [form, setForm] = useState(db.settings.form)
  const [other, setOther] = useState('no')
  const l = db.listings.find((x) => x.id === offer.listing)
  const dates = planDates(db.now, form, l.broker)
  const c = splitCommission(offer.amount, { rate: l.agreement.rate, otherFirm: other === 'yes' ? { name: '', share: 50 } : null, house: db.settings.house, brokers: [{ id: l.broker, share: 100 }] })
  return (
    <Modal open={open} onClose={onClose} size="wide" title={`Accept ${usd(offer.amount)} for ${l.name}`} description="This opens the sale, its contract dates and its commission together." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => { onClose(); act(acceptOffer(offer.id, form, other === 'yes' ? 'Cobalt Passage Yachts' : '')) }}>Accept and open the sale</Button></>}>
      <ChoiceCards legend="Which contract form is it on?" name="form" columns={2} value={form} onChange={setForm} options={Object.entries(FORMS).map(([value, x]) => ({ value, label: x.name, description: `On this form, ${x.text}.` }))} />
      <h3 className="mt-6 mb-1 text-[13px] font-medium text-ink-soft">Contract dates it will create</h3>
      <ul className="divide-y divide-line">
        {dates.map((d) => <li key={d.id} className="flex justify-between gap-4 py-2.5 text-sm"><span>{d.name}</span><span className="font-medium">{dayLong(d.due)}, {clock(d.due)}</span></li>)}
      </ul>
      <p className="mt-1 mb-5 text-xs text-muted">Weekends and federal holidays are skipped, including Martin Luther King Jr. Day on January 18. Change any date later if both sides agree.</p>
      <div className="max-w-sm"><Field label="Is another firm sharing the commission?"><Select value={other} onChange={(e) => setOther(e.target.value)}><option value="no">No, only us</option><option value="yes">Yes, half to Cobalt Passage Yachts</option></Select></Field></div>
      <Notice className="mt-5">Commission at {l.agreement.rate}% is {usd(c.total)}. Our share is {usd(c.ours)}. {l.charters && 'Charters after the closing date will be listed on the sale.'}</Notice>
    </Modal>
  )
}
