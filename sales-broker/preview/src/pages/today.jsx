import { Link } from 'react-router-dom'
import { Icon } from '../../../../src/ui/Icon'
import { PageHeader } from '../../../../src/ui/PageHeader'
import { Panel, PanelHead } from '../../../../src/ui/Panel'
import { StatStrip } from '../../../../src/ui/StatStrip'
import { cx } from '../../../../src/lib/cx'
import { useState } from 'react'
import { setNext } from '../lib/actions'
import { usePreview } from '../lib/context'
import { splitCommission, usd, usdShort } from '../lib/money'
import { activeSales, agreementDates, buyerName, contactOf, openDeadlines, silence, staffOf, waiting, yachtOf } from '../lib/rules'
import { addDays, clock, dateOf, dayLong, dayShort, dayWd, daysBetween, relDay, span, weekday } from '../lib/time'
import { A, Photo, Switcher, Tag } from '../parts'
import { Compare } from '../compare'

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']

export function Today() {
  const { db, act } = usePreview()
  const [whose, setWhose] = useState('mine')
  const unanswered = db.enquiries.filter((e) => !e.replied).sort((a, b) => a.at.localeCompare(b.at))
  const dates = openDeadlines(db)
  const week = dates.filter((d) => daysBetween(db.now, d.due) <= 8)
  const openOffers = db.offers.filter((o) => o.status === 'open' && o.by === 'buyer')
  const past = db.appointments.filter((a) => a.status === 'booked' && a.at < db.now)
  const urgent = unanswered.length + openOffers.length + past.length + dates.filter((d) => d.late).length
  const expected = db.sales.filter((s) => s.commission.status === 'expected' && s.stage !== 'fell').reduce((n, s) => n + splitCommission(s.price, s.commission).pool, 0)
  const steps = [
    ...db.buyers.filter((b) => b.next).map((b) => ({ list: 'buyers', id: b.id, to: `/buyers/${b.id}`, who: contactOf(db, b.contact).name, broker: b.broker, ...b.next })),
    ...db.sellers.filter((s) => s.next).map((s) => ({ list: 'sellers', id: s.id, to: '/sellers', who: contactOf(db, s.contact).name, broker: s.broker, ...s.next })),
  ].filter((s) => whose === 'all' || s.broker === db.me).sort((a, b) => a.due.localeCompare(b.due))
  const idle = db.buyers.filter((b) => !b.next && !b.sale)

  const queue = [
    ...dates.filter((d) => d.late).map((d) => ({ key: d.sale.id + d.id, to: `/sales/${d.sale.id}`, title: `${yachtOf(db, d.sale.listing).name}: date passed, needs an answer`, why: `${d.name} ${relDay(db.now, d.due)}. ${silence(d, d.sale)}`, tag: 'Date passed' })),
    ...unanswered.map((e) => ({ key: e.id, to: `/enquiries/${e.id}`, title: e.name, why: e.kind === 'sell' ? 'Wants a valuation' : `Asked about ${yachtOf(db, e.listing)?.name ?? 'buying'}`, wait: `Waiting ${span(waiting(db, e))}`, late: waiting(db, e) > 60, who: e.owner })),
    ...openOffers.map((o) => ({ key: o.id, to: `/listings/${o.listing}/interest`, title: `${usd(o.amount)} offer on ${yachtOf(db, o.listing).name}`, why: o.expires < db.now ? `Expired ${dayShort(o.expires)} without an answer` : `Expires ${dayWd(o.expires)}, ${clock(o.expires)}`, late: o.expires < db.now, wait: 'Awaiting an answer', who: yachtOf(db, o.listing).broker })),
    ...past.map((a) => ({ key: a.id, to: '/calendar', title: `${a.kind} on ${yachtOf(db, a.listing).name}`, why: `Was ${dayWd(a.at)}. How did it go?`, wait: 'Needs an outcome', who: a.broker })),
  ]

  return (
    <>
      <PageHeader title={`Good morning, ${staffOf(db, db.me).name.split(' ')[0]}`} sub={`${dayLong(db.now)}. ${COUNT[urgent] ?? urgent} ${urgent === 1 ? 'thing needs' : 'things need'} an answer from the firm today.`} />
      <Course dates={dates} />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 max-[1100px]:grid-cols-1">
        <div>
          <Panel>
            <PanelHead title={<>Needs a person<Compare id="queue" /></>} sub="People first, longest wait at the top. Then offers and visits." />
            <ul className="divide-y divide-line-soft/60">
              {queue.map((q) => (
                <li key={q.key}>
                  <Link to={q.to} className="flex items-center gap-4 px-[25px] py-4 hover:bg-row-hover max-[600px]:px-4">
                    <span className="min-w-0 flex-1"><span className="block font-medium">{q.title}</span><span className="mt-0.5 block text-[13px] text-muted">{q.why}{q.who && q.who !== db.me && `${q.why.endsWith('?') ? '' : '.'} With ${staffOf(db, q.who).name.split(' ')[0]}`}</span></span>
                    {q.tag ? <Tag>{q.tag}</Tag> : <span className={cx('text-right text-xs font-medium', q.late ? 'text-status-critical-fg' : 'text-ink-soft')}>{q.wait}</span>}
                    <Icon name="chevronRight" size={16} className="text-faint" />
                  </Link>
                </li>
              ))}
              {!queue.length && <li className="px-[25px] py-8 text-[13px] text-muted">Everyone has been answered.</li>}
            </ul>
          </Panel>
          <Panel>
            <PanelHead title="Listing agreements to decide on" />
            <ul className="divide-y divide-line-soft/60">
              {agreementDates(db).map(({ l, when, text }) => (
                <li key={l.id}><Link to={`/listings/${l.id}/agreement`} className="flex items-center gap-4 px-[25px] py-4 hover:bg-row-hover max-[600px]:px-4">
                  <Photo name={l.photos[0]} alt="" className="size-11 rounded-xl" />
                  <span className="min-w-0 flex-1"><span className="block font-medium">{l.name}</span><span className="text-[13px] text-muted">{text}</span></span>
                  <span className="text-right text-[13px]"><span className="block font-medium">{dayShort(when)}</span><span className="text-xs text-muted">{relDay(db.now, when)}</span></span>
                </Link></li>
              ))}
            </ul>
          </Panel>
        </div>
        <div>
          <Panel>
            <PanelHead title="Due this week" sub="And what happens if nobody acts" />
            <ul className="divide-y divide-line-soft/60">
              {week.map((d) => (
                <li key={d.sale.id + d.id}><Link to={`/sales/${d.sale.id}`} className="block px-[25px] py-4 hover:bg-row-hover max-[600px]:px-4">
                  <span className="flex items-baseline justify-between gap-4"><span className="font-medium">{d.name.replace(' due', '')}, {yachtOf(db, d.sale.listing).name}</span><span className={cx('shrink-0 text-[13px] font-medium', d.late && 'text-status-critical-fg')}>{dayWd(d.due)}, {relDay(db.now, d.due)}</span></span>
                  <span className="mt-1 block text-[13px] text-muted">{silence(d, d.sale)}</span>
                </Link></li>
              ))}
              {!week.length && <li className="px-[25px] py-8 text-[13px] text-muted">No contract dates in the next eight days.</li>}
            </ul>
          </Panel>
          <Panel>
            <PanelHead title="Next steps" action={<Switcher label="Whose next steps" value={whose} onChange={setWhose} options={[['mine', 'Mine'], ['all', 'Everyone’s']]} />} />
            <ul className="divide-y divide-line-soft/60">
              {steps.map((s) => (
                <li key={s.list + s.id} className="flex items-center gap-3 px-[25px] py-3.5 max-[600px]:px-4">
                  <button type="button" aria-label={`Done: ${s.what}`} onClick={() => act(setNext(s.list, s.id, null))} className="grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] border-hairline text-transparent hover:border-accent hover:text-accent"><Icon name="check" size={13} /></button>
                  <span className="min-w-0 flex-1"><span className="block">{s.what}</span><A to={s.to} className="text-[13px]">{s.who}</A>{whose === 'all' && <span className="text-[13px] text-muted">, with {staffOf(db, s.broker).name.split(' ')[0]}</span>}</span>
                  <span className={cx('text-[13px]', s.due < dateOf(db.now) ? 'font-medium text-status-critical-fg' : 'text-muted')}>{relDay(db.now, s.due)}</span>
                </li>
              ))}
              {!steps.length && <li className="px-[25px] py-8 text-[13px] text-muted">Nothing planned. Open a buyer or seller to set the next step.</li>}
            </ul>
            {idle.length > 0 && (
              <p className="border-t border-line-soft/60 bg-status-warning-bg/50 px-[25px] py-3.5 text-[13px] text-status-warning-fg max-[600px]:px-4">
                No next step set: {idle.map((b, i) => <span key={b.id}>{i > 0 && ', '}<Link to={`/buyers/${b.id}`} className="font-semibold underline underline-offset-2">{contactOf(db, b.contact).name}</Link></span>)}
              </p>
            )}
          </Panel>
        </div>
      </div>
      <StatStrip className="mb-0" items={[
        { label: 'Live listings', value: db.listings.filter((l) => l.status === 'live').length, hint: `${usdShort(db.listings.filter((l) => l.status === 'live').reduce((n, l) => n + l.price, 0))} asking in total` },
        { label: 'Open buyers', value: db.buyers.filter((b) => !b.sale).length, hint: `${db.buyers.filter((b) => b.sale).length} more are in a sale` },
        { label: 'Sales under contract', value: activeSales(db).length, hint: `${usdShort(activeSales(db).reduce((n, s) => n + s.price, 0))} in agreed prices` },
        { label: 'Commission expected', value: usdShort(expected), hint: 'The firm’s share, before brokers are paid' },
      ]} />
    </>
  )
}

const SPAN = 28

/** Every open sale on one stretch of water, today on the left and its closing somewhere ahead. */
function Course({ dates }) {
  const { db } = usePreview()
  const start = addDays(dateOf(db.now), -1)
  const at = (/** @type {string} */ d) => ((daysBetween(start, d) + 0.5) / SPAN) * 100
  const sales = activeSales(db)
  const ticks = Array.from({ length: SPAN }, (_, i) => addDays(start, i))
  const short = { deposit: 'Deposit', survey: 'Survey', decision: 'Decision', closing: 'Closing' }
  return (
    <section aria-label="Sales on their way to closing" className="course mb-5 overflow-hidden rounded-panel text-white">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-[25px] pt-[22px]">
        <h2 className="font-display text-[19px] font-[550] tracking-[-0.45px]">On the way to closing<Compare id="course" dark /></h2>
        <p className="text-[13px] text-[#b9c8de]">Open contract dates, next four weeks</p>
      </div>
      <div className="thin-scroll overflow-x-auto" tabIndex={0} role="region" aria-label="Contract dates chart">
        <div className="min-w-[860px] px-[25px] pt-4 pb-5">
          <div className="ml-[236px]">
            <div className="relative h-6 text-xs text-[#a9b9d1]">
              {ticks.filter((d) => weekday(d) === 'Mon').map((d) => <span key={d} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${at(d)}%` }}>{dayShort(d)}</span>)}
            </div>
          </div>
          {sales.map((s) => {
            const y = yachtOf(db, s.listing)
            const mine = dates.filter((d) => d.sale.id === s.id && daysBetween(start, d.due) < SPAN)
            const end = mine.length ? Math.max(1, at(mine[mine.length - 1].due)) : 100
            return (
              <div key={s.id} className="flex items-center border-t border-white/10">
                <Link to={`/sales/${s.id}`} className="flex w-[236px] shrink-0 items-center gap-3 py-3 pr-4 hover:underline">
                  <Photo name={y.photos[0]} alt="" className="size-11 rounded-xl" />
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{y.name}</span><span className="block truncate text-xs text-[#b9c8de]">{usdShort(s.price)}, {buyerName(db, s)}</span></span>
                </Link>
                <div className="relative h-[70px] flex-1">
                  <span className="absolute top-[42px] h-[3px] rounded-full bg-[#6f93cf]" style={{ left: `${Math.max(0, at(dateOf(db.now)))}%`, width: `${Math.max(0, end - at(dateOf(db.now)))}%` }} />
                  <span className="absolute inset-y-0 w-px bg-white/45" style={{ left: `${at(dateOf(db.now))}%` }} />
                  {mine.map((d) => {
                    const hot = d.kind === 'decision' || d.late
                    return (
                      <Link key={d.id} to={`/sales/${s.id}`} title={`${d.name} ${dayLong(d.due)}`} className="group absolute top-2 flex -translate-x-1/2 flex-col items-center" style={{ left: `${Math.max(1, at(d.due))}%` }}>
                        <span className={cx('rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap group-hover:underline', d.late ? 'bg-[#ffc9c4] text-[#6f0d07]' : hot ? 'bg-[#ffe1a8] text-[#4e3403]' : 'text-white')}>{short[d.kind]} {Number(d.due.slice(8, 10))}</span>
                        <span className={cx('mt-[5px] size-[15px] rounded-full border-[3px]', d.kind === 'closing' ? 'border-white bg-white' : hot ? 'border-[#ffcf73] bg-deep' : 'border-[#9fc0fb] bg-deep')} />
                      </Link>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
