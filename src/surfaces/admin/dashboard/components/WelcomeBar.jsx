import { Button } from '../../../../ui/Button'
import { Icon } from '../../../../ui/Icon'

/**
 * Page opener: who is here, what day it is, and the one action worth promoting.
 *
 * The heading is the largest text on the page and therefore the likely LCP
 * element, so it carries no animation and no webfont-dependent layout shift —
 * Manrope is preloaded and swaps into the same metrics box.
 *
 * @param {{
 *   name: string,
 *   company: string,
 *   dateLabel: string,
 *   onNewBooking?: () => void,
 * }} props
 */
export function WelcomeBar({ name, company, dateLabel, onNewBooking }) {
  return (
    <section className="mt-2 mb-[30px] flex items-center justify-between gap-5 max-[920px]:items-start max-[600px]:mt-[7px] max-[600px]:mb-[23px] max-[600px]:flex-wrap max-[600px]:gap-4">
      <div>
        <h1 className="mb-3 font-display text-[clamp(34px,3.5vw,51px)] leading-[1.2] font-[450] tracking-[-2px] max-[920px]:text-4xl max-[600px]:text-[32px] max-[600px]:tracking-[-1.5px]">
          Welcome back, {name.split(' ')[0]}.
        </h1>
        <div className="flex items-center gap-2.5 text-[13px] text-[#6a7890] max-[600px]:text-xs">
          {dateLabel}
          <span className="size-[3px] rounded-full bg-[#aab7c8]" />
          {company}
        </div>
      </div>

      <Button
        variant="primary"
        onClick={onNewBooking}
        className="max-[920px]:px-[14px] max-[920px]:py-2.5 max-[920px]:text-xs"
      >
        <Icon name="plus" size={16} />
        New booking
      </Button>
    </section>
  )
}
