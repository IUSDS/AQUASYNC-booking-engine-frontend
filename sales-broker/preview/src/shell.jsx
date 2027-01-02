import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar } from '../../../src/ui/Avatar'
import { Input } from '../../../src/ui/Field'
import { Icon } from '../../../src/ui/Icon'
import { Modal } from '../../../src/ui/Modal'
import { cx } from '../../../src/lib/cx'
import { setClock, signInAs } from './lib/actions'
import { usePreview } from './lib/context'
import { FIRM } from './lib/data'
import { buyerName, contactOf, staffOf, stageName, yachtOf } from './lib/rules'
import { dayLong } from './lib/time'
import { Release, Toggle } from './parts'

const PRIMARY = [['/', 'Today'], ['/enquiries', 'Enquiries'], ['/listings', 'Listings'], ['/buyers', 'Buyers'], ['/sales', 'Sales']]
const MORE = [
  ['People', [['/sellers', 'Sellers', 'person', 1], ['/contacts', 'Contacts', 'users', 1], ['/calendar', 'Calendar', 'calendar', 1]]],
  ['Money and paper', [['/commission', 'Commission', 'money', 1], ['/documents', 'Documents', 'book', 1], ['/reports', 'Reports', 'grid', 2]]],
  ['What clients see', [['/public/solenne', 'Listing page', 'external', 1], ['/valuation', 'Valuation form', 'external', 1], ['/shortlist/mbeki', 'Buyer’s shortlist', 'external', 2], ['/update/solenne', 'Seller’s update', 'external', 2]]],
  ['The firm', [['/firm', 'Settings', 'settings', 1], ['/signin', 'Sign-in page', 'person', 1]]],
]

export function Shell() {
  const { db } = usePreview()
  const [sheet, setSheet] = useState('')
  const { pathname } = useLocation()
  const unanswered = db.enquiries.filter((e) => !e.replied).length
  const inMore = !PRIMARY.some(([to]) => (to === '/' ? pathname === '/' : pathname.startsWith(to)))

  // On a phone the menus scroll sideways: bring the current item into view.
  useEffect(() => {
    document.querySelectorAll('nav [aria-current="page"]').forEach((el) => {
      const row = el.parentElement
      if (row && row.scrollWidth > row.clientWidth) row.scrollLeft = /** @type {HTMLElement} */ (el).offsetLeft - row.offsetLeft - 60
    })
  }, [pathname])

  useEffect(() => {
    const key = (/** @type {KeyboardEvent} */ e) => {
      if (e.key !== '/' || /** @type {HTMLElement} */ (e.target).closest('input, textarea, select, dialog')) return
      e.preventDefault()
      setSheet('find')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const item = (/** @type {boolean} */ on) => cx('flex items-center justify-center gap-1.5 rounded-nav px-[17px] py-3 text-sm font-medium whitespace-nowrap transition-colors max-[1250px]:px-3 max-[1250px]:py-[11px] max-[600px]:px-[13px] max-[600px]:py-2.5', on ? 'bg-deep text-white hover:bg-deep-hover' : 'text-ink-soft hover:bg-[#e3ebfa]')

  return (
    <div className="min-h-svh bg-page px-7 pb-7 max-[1250px]:px-[18px] max-[600px]:bg-[#eaf0f8] max-[600px]:p-0 min-[1500px]:px-[50px]">
      <PreviewBar />
      <div className="app-shell-surface mx-auto flex min-h-[calc(100svh-84px)] max-w-[1700px] flex-col overflow-clip rounded-shell shadow-[0_24px_60px_#35496722] max-[600px]:rounded-none max-[600px]:shadow-none">
        <header className="flex min-h-[100px] flex-wrap items-center gap-5 px-[30px] pt-6 pb-[15px] max-[1250px]:gap-[13px] max-[1250px]:px-6 max-[600px]:px-[17px] max-[600px]:pt-[18px]">
          <Link to="/" className="rounded-pill border border-[#8c9bb1] px-[19px] py-[9px] font-display text-[25px] font-medium tracking-[-1px] whitespace-nowrap max-[1250px]:text-[22px] max-[600px]:text-xl">
            Marlowe <span className="text-wordmark">Reef</span>
          </Link>
          <nav aria-label="Primary" className="glass ml-auto flex min-w-0 items-center gap-[3px] rounded-pill p-[5px] max-[1000px]:order-3 max-[1000px]:m-0 max-[1000px]:w-full max-[1000px]:justify-center max-[600px]:justify-start max-[600px]:overflow-x-auto max-[600px]:rounded-[22px] max-[600px]:[scrollbar-width:none]">
            {PRIMARY.map(([to, name]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => item(isActive)}>
                {name}
                {name === 'Enquiries' && unanswered > 0 && <span aria-label={`${unanswered} waiting`} className="rounded-full bg-accent px-1.5 text-[11px] text-white tabular-nums">{unanswered}</span>}
              </NavLink>
            ))}
            <button type="button" onClick={() => setSheet('more')} aria-label="All sections" className={item(inMore)}>
              More <Icon name="more" />
            </button>
          </nav>
          <div className="flex items-center gap-2 max-[1000px]:ml-auto">
            <Tool icon="link" label="Find anything (press /)" text="Find" onClick={() => setSheet('find')} />
            <Tool icon="grid" label="Switch console" onClick={() => setSheet('apps')} />
            <button type="button" onClick={() => setSheet('me')} aria-label={`Signed in as ${staffOf(db, db.me).name}`} className="rounded-full">
              <Avatar name={staffOf(db, db.me).name} size="large" tone="dark" />
            </button>
          </div>
        </header>
        <main className="flex-1 px-[30px] pt-6 pb-8 max-[1250px]:px-6 max-[1250px]:pt-5 max-[600px]:px-4">
          <Outlet />
        </main>
        <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 px-[33px] pt-4 pb-[26px] text-xs text-muted max-[600px]:pb-24">
          <span>{FIRM.legal}, powered by AquaSync</span>
          <span className="ml-auto max-[600px]:ml-0">Sample data. Every person, firm and yacht is made up, and the photos are stock.</span>
        </footer>
      </div>

      <Modal open={sheet === 'more'} onClose={() => setSheet('')} title="All sections" size="wide">
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 pt-3 max-[600px]:grid-cols-1">
          {MORE.map(([title, items]) => (
            <section key={title}>
              <h3 className="mb-2 px-2.5 text-[13px] font-medium text-muted">{title}</h3>
              <ul>
                {items.map(([to, name, icon, rel]) => (
                  <li key={to}>
                    <Link to={to} onClick={() => setSheet('')} className="flex items-center gap-3 rounded-xl px-2.5 py-3 text-[15px] text-[#25476b] hover:bg-[#edf4fd]">
                      <Icon name={icon} size={18} />
                      <span className="flex-1">{name}<Release n={rel} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Modal>
      <Modal open={sheet === 'find'} onClose={() => setSheet('')} title="Find anything">
        <Find onDone={() => setSheet('')} />
      </Modal>
      <Modal open={sheet === 'apps'} onClose={() => setSheet('')} title="Switch console" description="This firm has both products, so one sign-in opens either.">
        <div className="grid gap-3 pt-2">
          <AppCard icon="ship" title="Broker console" text="Listings, buyers, offers, sales and commission" note="You’re here" />
          <AppCard icon="calendar" title="Charter console" text="Bookings, fleet, crew and payments for the same yachts" note="Already built, not part of this preview" />
        </div>
      </Modal>
      <Modal open={sheet === 'me'} onClose={() => setSheet('')} title="Signed in as" description="Everyone can open everything. A firm admin can also manage people and settings.">
        <Me onDone={() => setSheet('')} />
      </Modal>
    </div>
  )
}

function Tool({ icon, label, text, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="glass flex h-[46px] min-w-[46px] items-center justify-center gap-2 rounded-full px-3.5 text-[13px] font-medium text-[#263b5a] hover:bg-accent-wash max-[1250px]:h-[42px] max-[1250px]:min-w-[42px]">
      {text ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14a7 7 0 0 0 0 14 M16.2 16.2L21 21" /></svg> : <Icon name={icon} />}
      {text && <span className="max-[1250px]:sr-only">{text}</span>}
    </button>
  )
}

function AppCard({ icon, title, text, note }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line p-4">
      <span className="grid size-11 place-items-center rounded-2xl bg-accent-wash text-accent"><Icon name={icon} /></span>
      <div><p className="font-medium">{title}</p><p className="text-[13px] text-muted">{text}</p><p className="mt-1 text-xs text-accent-strong">{note}</p></div>
    </div>
  )
}

function Me({ onDone }) {
  const { db, act } = usePreview()
  return (
    <div className="grid gap-2 pt-2">
      {db.staff.filter((s) => s.active && !s.invited).map((s) => (
        <button key={s.id} type="button" onClick={() => { act(signInAs(s.id)); onDone() }} className={cx('flex items-center gap-3 rounded-2xl border p-3 text-left', db.me === s.id ? 'border-accent bg-accent-wash/60' : 'border-line hover:bg-row-hover')}>
          <Avatar name={s.name} />
          <span className="flex-1"><span className="block font-medium">{s.name}</span><span className="text-xs text-muted">{[s.role, s.admin && 'firm admin', s.licensed && 'licensed broker'].filter(Boolean).join(', ')}</span></span>
          {db.me === s.id && <Icon name="check" className="text-accent" />}
        </button>
      ))}
      <Link to="/signin" className="mt-2 w-fit text-[13px] font-medium text-accent-strong hover:underline">Sign out</Link>
    </div>
  )
}

function Find({ onDone }) {
  const { db } = usePreview()
  const [q, setQ] = useState('')
  const all = useMemo(
    () => [
      ...db.listings.map((l) => ({ to: `/listings/${l.id}`, name: l.name, sub: `Listing, ${l.builder} ${l.model}, ${l.place}` })),
      ...db.buyers.map((b) => ({ to: `/buyers/${b.id}`, name: contactOf(db, b.contact).name, sub: `Buyer, looking for a ${b.brief.type.toLowerCase()}` })),
      ...db.sales.map((s) => ({ to: `/sales/${s.id}`, name: `Sale of ${yachtOf(db, s.listing).name}`, sub: `${stageName(s.stage)}, ${buyerName(db, s)}` })),
      ...db.contacts.map((c) => ({ to: `/contacts/${c.id}`, name: c.name, sub: `Contact, ${c.city || c.email}` })),
      ...MORE.flatMap(([, items]) => items.map(([to, name]) => ({ to, name, sub: 'Section' }))),
    ],
    [db],
  )
  const hits = all.filter((x) => `${x.name} ${x.sub}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8)
  return (
    <div className="pt-1">
      <Input autoFocus aria-label="Search" placeholder="A yacht, person, sale or section" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="mt-3 min-h-64">
        {hits.map((h) => (
          <li key={h.to + h.name}>
            <Link to={h.to} onClick={onDone} className="block rounded-xl px-3 py-2.5 hover:bg-row-hover"><span className="block font-medium">{h.name}</span><span className="text-xs text-muted">{h.sub}</span></Link>
          </li>
        ))}
        {!hits.length && <li className="px-3 py-6 text-[13px] text-muted">Nothing matches “{q}”. Try a yacht’s name or a person’s.</li>}
      </ul>
    </div>
  )
}

/** The strip that makes clear this is a preview, and holds its controls. */
function PreviewBar() {
  const { db, act, reset, labels, setLabels, setStep, compare, setCompare } = usePreview()
  const navigate = useNavigate()
  const saturday = '2027-01-16T09:00'
  const tuesday = '2027-01-12T09:40'
  return (
    <div className="mx-auto flex min-h-14 max-w-[1700px] flex-wrap items-center gap-x-6 gap-y-1 px-2 py-2 text-[13px] text-ink-soft max-[600px]:px-4">
      <span><strong className="font-semibold">Preview</strong> with sample data. Nothing is saved or sent.</span>
      <span className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-1 max-[900px]:ml-0">
        <button type="button" onClick={() => act(setClock(db.now === tuesday ? saturday : tuesday))} className="min-h-9 font-medium underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
          It’s {dayLong(db.now)}. {db.now === tuesday ? 'Skip to Saturday' : 'Back to Tuesday'}
        </button>
        {compare && <Link to="/compare" className="flex min-h-9 items-center font-medium underline decoration-ink/30 underline-offset-4 hover:decoration-ink">How it compares</Link>}
        <span className="flex min-h-9 items-center gap-2">Comparisons <Toggle on={compare} onChange={() => setCompare(!compare)} label="Comparisons" /></span>
        <span className="flex min-h-9 items-center gap-2">Release labels <Toggle on={labels} onChange={() => setLabels(!labels)} label="Release labels" /></span>
        <button type="button" onClick={reset} className="min-h-9 font-medium underline decoration-ink/30 underline-offset-4 hover:decoration-ink">Start over</button>
        <button type="button" onClick={() => { setStep(0); navigate('/') }} className="min-h-9 rounded-full bg-deep px-4 font-medium text-white hover:bg-deep-hover">Take the tour</button>
      </span>
    </div>
  )
}
