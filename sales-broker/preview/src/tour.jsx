import { useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../../src/ui/Icon'
import { cx } from '../../../src/lib/cx'
import { usePreview } from './lib/context'

const STEPS = [
  ['/', 'Start with what needs a person', 'The queue shows who has waited longest and which contract dates are close. The dark chart shows every sale on its way to closing.', 'queue'],
  ['/enquiries/e1', 'Answer a buyer in minutes', 'Arjun wrote six minutes ago. The console recognizes a past charter guest and sends it to Solenne’s broker. Record the reply, then book a showing.', 'enquiries'],
  ['/calendar', 'Book around charters', 'Choose “Book a showing”, pick Solenne and Thursday at 3:00 pm. A charter is in the way, so the console offers the first free time.', 'clash'],
  ['/listings/solenne/interest', 'See an offer exchange', 'An offer, a counter and a second offer, none of them overwritten. Accept the open offer to turn it into a sale.', 'interest'],
  ['/sales/s1', 'Never miss a contract date', 'The buyer has until Friday to decide, and the console says what silence would mean. Record an acceptance, or agree a new date.', 'silence'],
  ['/sales/s1/charters', 'Spot charters after closing', 'Two trips are booked after Blue Meridian changes hands. A brokerage tool on its own can’t see that.', 'after'],
  ['/sales/s1/commission', 'Split commission to the cent', 'Change any share. The console won’t save a split that doesn’t add up.', 'split'],
  ['/public/solenne', 'See what the buyer sees', 'A page for each public listing. Send its form and your enquiry lands in the console with an owner.', 'page'],
]

/** Eight stops that follow one yacht through the console. Lives above the pages, so it keeps its place on client pages too. */
export function Tour() {
  const { step, setStep, compare, open, setOpen } = usePreview()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const go = (/** @type {number} */ n) => {
    setStep(n)
    if (n >= 0) navigate(STEPS[n][0])
  }
  if (step < 0) return null
  const [at, title, text, idea] = STEPS[step]
  const beside = compare && open.id && open.on === pathname
  return (
    <section aria-label="Guided tour" className={cx('fixed bottom-6 z-30 w-[min(360px,calc(100vw-32px))] rounded-3xl bg-deep p-5 text-white shadow-[0_24px_60px_#17263855] max-[600px]:right-4 max-[600px]:bottom-4', beside ? 'left-6 max-[900px]:hidden' : 'right-6')}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-[17px] font-[550] tracking-[-0.3px]">{title}</h2>
        <button type="button" aria-label="Close the tour" onClick={() => setStep(-1)} className="-mt-1.5 -mr-1.5 grid size-8 place-items-center rounded-full hover:bg-white/10"><Icon name="close" size={16} /></button>
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-[#cfdaea]">{text}</p>
      {compare && !beside && pathname === at && <button type="button" onClick={() => setOpen({ id: idea, on: pathname })} className="mt-2 min-h-8 text-[13px] font-medium underline decoration-white/40 underline-offset-4 hover:decoration-white">Where this idea comes from</button>}
      <div className="mt-4 flex items-center gap-3">
        <span className="text-xs text-[#a9b9d1] tabular-nums">{step + 1} of {STEPS.length}</span>
        <button type="button" disabled={step === 0} onClick={() => go(step - 1)} className="ml-auto rounded-full px-3 py-2 text-[13px] font-medium hover:bg-white/10 disabled:opacity-40">Back</button>
        <button type="button" onClick={() => go(step + 1 < STEPS.length ? step + 1 : -1)} className="rounded-full bg-white px-4 py-2 text-[13px] font-medium text-deep hover:bg-accent-wash">{step + 1 < STEPS.length ? 'Next' : 'Finish'}</button>
      </div>
    </section>
  )
}
