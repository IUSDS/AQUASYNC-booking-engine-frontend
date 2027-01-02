import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../../../src/ui/Button'
import { Field, Input, Select, Textarea } from '../../../../src/ui/Field'
import { Icon } from '../../../../src/ui/Icon'
import { cx } from '../../../../src/lib/cx'
import { addEnquiry, likeYacht } from '../lib/actions'
import { usePreview } from '../lib/context'
import { FIRM } from '../lib/data'
import { usd } from '../lib/money'
import { contactOf, daysLive, staffOf } from '../lib/rules'
import { dayFull, dayLong } from '../lib/time'
import { Photo } from '../parts'
import { Compare } from '../compare'

/** What a client sees: the firm's name and color, no console around it. */
function Outside({ who, back, idea, children }) {
  return (
    <div className="min-h-svh bg-white text-[16px]">
      <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-deep px-4 py-2.5 text-center text-[13px] text-white">Preview: this is what {who} sees. <Link to={back} className="font-semibold underline underline-offset-4">Back to the console</Link>{idea && <Compare id={idea} dark />}</p>
      <header className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-6 py-5 max-[600px]:px-4"><span className="font-display text-xl font-[600] tracking-[-0.6px]">{FIRM.legal}</span><span className="text-[15px] text-muted">{FIRM.phone}</span></header>
      {children}
      <footer className="mx-auto max-w-[1240px] px-6 pt-12 pb-28 text-[13px] leading-relaxed text-muted max-[600px]:px-4">{FIRM.legal}, {FIRM.place}. Details are believed correct but not guaranteed, and a yacht may be sold or its price changed without notice. Sample data and stock photos.</footer>
    </div>
  )
}

/** The form's button wears the firm's own color. */
const Go = ({ children, ...rest }) => {
  const { db } = usePreview()
  return <button type="submit" {...rest} style={{ background: db.settings.accent }} className="min-h-12 w-full rounded-full px-6 font-medium text-white hover:brightness-90 disabled:opacity-50">{children}</button>
}

const Sent = ({ title, children }) => (
  <div role="status" className="rounded-3xl bg-[#eef3fb] p-7"><span className="grid size-11 place-items-center rounded-full bg-white text-accent"><Icon name="check" /></span><h2 className="mt-4 font-display text-xl font-[550] tracking-[-0.5px]">{title}</h2><p className="mt-2 leading-relaxed text-ink-soft">{children}</p><Link to="/enquiries" className="mt-4 inline-block text-[15px] font-medium text-accent-strong underline underline-offset-4">See it arrive in the console</Link></div>
)

export function PublicListing() {
  const { db, act } = usePreview()
  const { id } = useParams()
  const l = db.listings.find((x) => x.id === id && x.visibility === 'public' && x.status === 'live')
  const [shot, setShot] = useState(0)
  const [sent, setSent] = useState(false)
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '' })
  if (!l) return <Outside who="a buyer" back={`/listings/${id}`}><main className="mx-auto max-w-[1240px] px-6 py-20"><h1 className="font-display text-4xl tracking-[-1.2px]">This yacht isn’t on the market</h1><p className="mt-3 text-muted">Call {FIRM.phone} and we’ll tell you what is.</p></main></Outside>
  const broker = staffOf(db, l.broker)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const send = (/** @type {any} */ e) => {
    e.preventDefault()
    act(addEnquiry({ ...f, kind: 'buy', listing: l.id, source: 'Our website', message: f.message || `Please send me more about ${l.name}.` }))
    setSent(true)
  }
  const photos = [...new Set([l.photos[0] === 'motor' ? 'hero' : l.photos[0], ...l.photos])].filter((p) => !(p === 'motor' && l.photos[0] === 'motor'))
  return (
    <Outside who="a buyer" back={`/listings/${l.id}`} idea="page">
      <main>
        <div className="relative h-[min(62vh,620px)] min-h-[320px] overflow-hidden bg-deep">
          <Photo name={photos[shot]} alt={`${l.name}, representative photo ${shot + 1} of ${photos.length}`} className="size-full" />
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#0f1c30]/85 to-transparent pt-24"><div className="mx-auto max-w-[1240px] px-6 pb-7 text-white max-[600px]:px-4"><h1 className="font-display text-[clamp(38px,6vw,68px)] leading-none font-[500] tracking-[-2.5px]">{l.name}</h1><p className="mt-3 text-lg">{l.year} {l.builder} {l.model}, {l.length} ft. {l.place}</p></div></div>
        </div>
        <div className="mx-auto max-w-[1240px] px-6 max-[600px]:px-4">
          <div className="flex gap-2 overflow-x-auto py-4">{photos.map((p, i) => <button key={p} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={i === shot} onClick={() => setShot(i)} className={cx('shrink-0 overflow-hidden rounded-xl', i === shot ? 'ring-3 ring-accent' : 'opacity-75 hover:opacity-100')}><Photo name={p} alt="" className="h-16 w-24" /></button>)}</div>
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-14 max-[1000px]:grid-cols-1 max-[1000px]:gap-10">
            <div>
              <p className="font-display text-[34px] tracking-[-1.2px] tabular-nums">{usd(l.price)}</p>
              <p className="mt-6 max-w-[62ch] text-[18px] leading-relaxed text-ink-soft">{l.words}</p>
              <h2 className="mt-10 mb-2 font-display text-2xl font-[550] tracking-[-0.7px]">Specifications</h2>
              <dl className="grid grid-cols-2 gap-x-10 max-[600px]:grid-cols-1">{[['Length', `${l.length} ft`], ['Beam', l.beam], ['Draft', l.draft_ft], ['Built', l.year], ['Engines', l.engines], ['Engine hours', l.hours.toLocaleString('en-US')], ['Cruising speed', `${l.cruise} knots`], ['Hull', l.hull], ['Cabins', l.cabins], ['Sleeps', l.sleeps]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-3"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
            </div>
            {sent ? <Sent title={`Thank you, ${f.name.split(' ')[0]}`}>{broker.name} has your message and will reply to {f.email}.</Sent> : (
              <form onSubmit={send} className="grid gap-4 rounded-3xl bg-[#f3f6fb] p-7"><h2 className="font-display text-2xl font-[550] tracking-[-0.7px]">Ask about {l.name}</h2><p className="-mt-2 text-[15px] text-muted">{broker.name} looks after this yacht.</p><Field label="Name" required><Input value={f.name} onChange={set('name')} autoComplete="off" /></Field><Field label="Email" required><Input type="email" value={f.email} onChange={set('email')} autoComplete="off" /></Field><Field label="Phone"><Input value={f.phone} onChange={set('phone')} autoComplete="off" /></Field><Field label="Message"><Textarea value={f.message} onChange={set('message')} placeholder="When could we see it?" /></Field><Go>Send enquiry</Go></form>
            )}
          </div>
        </div>
      </main>
    </Outside>
  )
}

export function Valuation() {
  const { act } = usePreview()
  const [sent, setSent] = useState(false)
  const [f, setF] = useState({ yacht: '', year: '', place: '', name: '', email: '', when: 'As soon as it’s ready' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <Outside who="an owner thinking of selling" back="/sellers" idea="valuation">
      <main className="mx-auto grid max-w-[1240px] grid-cols-2 items-center gap-14 px-6 max-[900px]:grid-cols-1 max-[600px]:px-4">
        <div className="relative overflow-hidden rounded-[32px]"><Photo name="marina" alt="Boats at a marina" className="aspect-[4/5] w-full max-[900px]:aspect-[16/9]" /></div>
        {sent ? <Sent title="Thank you. We’ll be in touch today">A broker will call to arrange a visit. We don’t put a figure on a yacht we haven’t seen.</Sent> : (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); act(addEnquiry({ kind: 'sell', name: f.name, email: f.email, source: 'Valuation form', message: `${f.yacht}, ${f.year || 'year not given'}, kept in ${f.place || 'a place not given'}. Wants to sell: ${f.when.toLowerCase()}.` })); setSent(true) }}>
            <h1 className="font-display text-[clamp(34px,4.5vw,52px)] leading-[1.05] font-[500] tracking-[-2px]">What is your yacht worth?</h1><p className="mb-2 max-w-[52ch] text-[17px] leading-relaxed text-ink-soft">Tell us what you have. A broker visits, then gives you a figure and the sales it’s based on.</p>
            <Field label="Builder and model" required><Input value={f.yacht} onChange={set('yacht')} placeholder="Halden 55 Flybridge" /></Field>
            <div className="grid grid-cols-2 gap-4"><Field label="Year"><Input inputMode="numeric" value={f.year} onChange={set('year')} /></Field><Field label="Where it’s kept"><Input value={f.place} onChange={set('place')} /></Field></div>
            <Field label="When would you sell?"><Select value={f.when} onChange={set('when')}><option>As soon as it’s ready</option><option>In the next six months</option><option>Just curious</option></Select></Field>
            <div className="grid grid-cols-2 gap-4"><Field label="Your name" required><Input value={f.name} onChange={set('name')} autoComplete="off" /></Field><Field label="Email" required><Input type="email" value={f.email} onChange={set('email')} autoComplete="off" /></Field></div>
            <Go>Ask for a valuation</Go>
          </form>
        )}
      </main>
    </Outside>
  )
}

export function Shortlist() {
  const { db, act } = usePreview()
  const { id } = useParams()
  const b = db.buyers.find((x) => x.id === id)
  if (!b) return <Navigate to="/buyers" replace />
  const broker = staffOf(db, b.broker)
  return (
    <Outside who={contactOf(db, b.contact).name} back={`/buyers/${b.id}`} idea="matches">
      <main className="mx-auto max-w-[1240px] px-6 max-[600px]:px-4">
        <h1 className="mt-6 max-w-3xl font-display text-[clamp(34px,4.5vw,52px)] leading-[1.05] font-[500] tracking-[-2px]">{contactOf(db, b.contact).name.split(' ')[0]}, here are the yachts we talked about</h1>
        <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed text-ink-soft">Tell {broker.name} which ones you like. That isn’t an offer, and it doesn’t reserve a yacht.</p>
        <ul className="mt-10 grid gap-12">{b.shortlist.map((x) => db.listings.find((l) => l.id === x)).filter(Boolean).map((l) => {
          const on = b.likes.includes(l.id)
          return <li key={l.id} className="grid grid-cols-[1.4fr_1fr] items-center gap-10 max-[800px]:grid-cols-1 max-[800px]:gap-5"><Photo name={l.photos[0]} alt={`${l.name}, representative photo`} className="aspect-[3/2] w-full rounded-[28px]" /><div><h2 className="font-display text-3xl font-[500] tracking-[-1px]">{l.name}</h2><p className="mt-1 text-muted">{l.year} {l.builder} {l.model}, {l.length} ft. {l.place}</p><p className="mt-4 text-xl tabular-nums">{usd(l.price)}</p><p className="mt-3 leading-relaxed text-ink-soft">{l.words || 'Full details are on the way.'}</p><button type="button" aria-pressed={on} onClick={() => act(likeYacht(b.id, l.id))} className={cx('mt-6 min-h-12 rounded-full px-6 font-medium', on ? 'bg-accent-wash text-accent-strong' : 'bg-deep text-white hover:bg-deep-hover')}>{on ? 'You like this one' : 'I like this one'}</button></div></li>
        })}</ul>
        {!b.shortlist.length && <p className="mt-10 text-muted">Nothing here yet.</p>}
      </main>
    </Outside>
  )
}

export function SellerUpdate() {
  const { db } = usePreview()
  const { id } = useParams()
  const l = db.listings.find((x) => x.id === id)
  if (!l) return <Navigate to="/listings" replace />
  const seller = contactOf(db, l.seller)
  const seen = db.appointments.filter((a) => a.listing === l.id && a.status === 'attended')
  const ahead = db.appointments.filter((a) => a.listing === l.id && a.status === 'booked' && a.at > db.now)
  const views = l.publications.reduce((n, p) => n + p.views, 0)
  const offers = db.offers.filter((o) => o.listing === l.id && o.by === 'buyer')
  const best = offers.length ? Math.max(...offers.map((o) => o.amount)) : 0
  return (
    <Outside who={seller?.name ?? 'the owner'} back={`/listings/${l.id}/update`} idea="update">
      <main className="mx-auto max-w-[1000px] px-6 max-[600px]:px-4">
        <Photo name={l.photos[0]} alt={`${l.name}, representative photo`} className="aspect-[21/9] w-full rounded-[32px]" />
        <h1 className="mt-10 font-display text-[clamp(32px,4.5vw,48px)] leading-[1.08] font-[500] tracking-[-1.8px]">{l.name}: {offers.length ? `${offers.length} ${offers.length === 1 ? 'offer' : 'offers'} so far` : seen.length ? 'people are coming to look' : 'the first weeks'}</h1>
        <p className="mt-3 text-[17px] text-muted">For {seller?.name ?? 'the owner'}, {dayFull(db.now)}. {daysLive(db, l)} days on the market, now asking {usd(l.price)}.</p>
        <dl className="mt-9 grid grid-cols-4 gap-6 border-y border-line py-7 max-[700px]:grid-cols-2">{[['Views online', views.toLocaleString('en-US')], ['Enquiries', db.enquiries.filter((e) => e.listing === l.id).length], ['Showings', seen.length], ['Best offer', best ? usd(best) : 'None yet']].map(([k, v]) => <div key={k}><dd className="font-display text-[30px] tracking-[-1px] tabular-nums">{v}</dd><dt className="mt-1 text-[15px] text-muted">{k}</dt></div>)}</dl>
        <h2 className="mt-9 font-display text-2xl font-[550] tracking-[-0.7px]">What we heard</h2>
        <ul className="mt-3 grid gap-3">{seen.map((a) => <li key={a.id} className="leading-relaxed text-ink-soft">A buyer came on {dayLong(a.at)}. Interest: {a.interest.toLowerCase()}.</li>)}{!seen.length && <li className="text-muted">No visits yet.</li>}</ul>
        <h2 className="mt-9 font-display text-2xl font-[550] tracking-[-0.7px]">What’s next</h2>
        <p className="mt-3 leading-relaxed text-ink-soft">{ahead.length ? `${ahead.length} more ${ahead.length === 1 ? 'visit is' : 'visits are'} booked, the first on ${dayLong(ahead[0].at)}. ` : ''}{staffOf(db, l.broker).name} will call you before answering any offer.</p>
        <p className="mt-8 rounded-2xl bg-[#f3f6fb] px-5 py-4 text-[15px] text-ink-soft">Buyers’ names are left out. Your broker can tell you more by phone.</p>
      </main>
    </Outside>
  )
}

export function SignIn() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  return (
    <div className="grid min-h-svh grid-cols-2 bg-white max-[900px]:grid-cols-1">
      <Photo name="hero" alt="A motor yacht at anchor" className="size-full max-[900px]:h-52" />
      <main className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-12">
        <p className="mb-8 font-display text-xl font-[600] tracking-[-0.6px]">AquaSync</p>
        {step === 0 ? (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); setStep(1) }}><h1 className="font-display text-[38px] leading-tight font-[480] tracking-[-1.5px]">Sign in</h1><p className="mb-2 text-[15px] text-muted">Sample page. No password is needed, so don’t type a real one.</p><Field label="Work email"><Input readOnly value="dana@marlowereef.example" /></Field><Button type="submit" variant="primary" size="large">Continue</Button></form>
        ) : (
          <div><h1 className="font-display text-[34px] leading-tight font-[480] tracking-[-1.4px]">Where to, Dana?</h1><p className="mt-2 mb-6 text-[15px] text-muted">One sign-in opens every company you belong to. Each sees only its own records.</p><div className="grid gap-3">{[['Marlowe Reef Yacht Sales', 'Broker console', true], ['Marlowe Reef Charters', 'Charter console, not part of this preview', false]].map(([name, what, ok]) => <button key={String(name)} type="button" disabled={!ok} onClick={() => navigate('/')} className="flex items-center gap-4 rounded-2xl border border-line p-4 text-left enabled:hover:border-accent enabled:hover:bg-accent-wash/50 disabled:opacity-60"><span className="grid size-11 place-items-center rounded-2xl bg-accent-wash text-accent"><Icon name={ok ? 'ship' : 'calendar'} /></span><span><span className="block font-medium">{name}</span><span className="text-[13px] text-muted">{what}</span></span></button>)}</div></div>
        )}
      </main>
    </div>
  )
}
