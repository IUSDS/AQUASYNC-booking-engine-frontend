import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { DetailList } from '../../../../src/ui/DetailList'
import { Field, MoneyInput } from '../../../../src/ui/Field'
import { Modal } from '../../../../src/ui/Modal'
import { Notice } from '../../../../src/ui/Notice'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { moveSeller, signSeller, valueSeller } from '../lib/actions'
import { usePreview } from '../lib/context'
import { parseUsd, usd, usdShort } from '../lib/money'
import { SELLER_STAGES, contactOf, staffOf } from '../lib/rules'
import { relDay } from '../lib/time'
import { Board } from '../board'
import { A } from '../parts'
import { Compare } from '../compare'

export function Sellers() {
  const { db, act } = usePreview()
  const [openId, setOpenId] = useState('')
  const s = db.sellers.find((x) => x.id === openId)
  const move = (id, to) => {
    const x = db.sellers.find((y) => y.id === id)
    if (to === 'signed') {
      if (x.value) act(signSeller(id))
      else setOpenId(id)
    } else act(moveSeller(id, to))
  }
  return (
    <>
      <PageHeader title={<>Sellers<Compare id="sellers" /></>} sub="Owners who might list with us. Signing the agreement opens the listing with everything already filled in." actions={<Button as={Link} to="/valuation">See the valuation form</Button>} />
      <Board stages={SELLER_STAGES} items={db.sellers} onMove={move} locked={(x) => x.stage === 'signed'} name={(x) => contactOf(db, x.contact).name}
        card={(x) => (
          <>
            <button type="button" onClick={() => setOpenId(x.id)} className="text-left font-medium hover:underline">{contactOf(db, x.contact).name}</button>
            <p className="mt-1 text-[13px] leading-snug text-muted">{x.yacht}{x.year ? `, ${x.year}` : ''}</p>
            <p className="mt-2 text-[13px]">{x.value ? `Valued at ${usdShort(x.value)}` : 'Not valued yet'}</p>
            {x.next && <p className="mt-1 text-[13px] leading-snug">{x.next.what}<span className="text-muted">, {relDay(db.now, x.next.due)}</span></p>}
            {x.listing && <A to={`/listings/${x.listing}`} className="mt-1 inline-block text-[13px]">Open the listing</A>}
            <p className="mt-2 text-xs text-muted">{staffOf(db, x.broker).name}</p>
          </>
        )}
      />
      {s && <One key={s.id} s={s} onClose={() => setOpenId('')} />}
    </>
  )
}

function One({ s, onClose }) {
  const { db, act } = usePreview()
  const [value, setValue] = useState(s.value ? String(s.value / 100) : '')
  const cents = parseUsd(value)
  const c = contactOf(db, s.contact)
  return (
    <Modal open onClose={onClose} title={`${c.name}’s ${s.yacht}`} description={`With ${staffOf(db, s.broker).name}`} footer={<><Button disabled={!cents || cents === s.value} onClick={() => { act(valueSeller(s.id, cents)); onClose() }}>Save valuation</Button>{s.stage !== 'signed' && <Button variant="primary" disabled={!s.value} onClick={() => { act(signSeller(s.id)); onClose() }}>Record agreement as signed</Button>}</>}>
      <DetailList columns={2} className="mb-6" items={[['Year', s.year || 'Not given'], ['Length', s.length ? `${s.length} ft` : 'Not given'], ['Where', s.place || 'Not given'], ['Phone', c.phone || 'Not given']].map(([label, v]) => ({ label, value: v }))} />
      <Field label="Our valuation" hint="A broker’s judgement. The console never works one out for you."><MoneyInput value={value} onChange={(e) => setValue(e.target.value)} /></Field>
      <h3 className="mt-5 mb-1 text-[13px] font-medium text-ink-soft">Yachts it was compared with</h3>
      {s.comps.length ? <ul className="divide-y divide-line">{s.comps.map((x) => <li key={x.what} className="flex justify-between gap-4 py-2.5"><span>{x.what}<span className="block text-[13px] text-muted">{x.when}</span></span><span className="tabular-nums">{usd(x.price)}</span></li>)}</ul> : <p className="text-[13px] text-muted">None added.</p>}
      {!s.value && <Notice className="mt-4">Save a valuation before recording the agreement as signed.</Notice>}
    </Modal>
  )
}
