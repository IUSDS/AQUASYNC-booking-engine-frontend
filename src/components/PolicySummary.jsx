import { describeTerms, policyLabel } from '../domain/policy'
import { canStore } from '../api/source'
import { Icon } from '../ui/Icon'

/**
 * The terms in plain language (PRD §20 "policy summary"): the cancellation
 * ladder, moving dates, the deposit and the weather exception — never a tier
 * table. Each line names the library policy and version it came from.
 *
 * Connected, the booking service keeps no rebooking terms, and the weather
 * line comes from the cancellation policy rather than a policy of its own.
 *
 * @param {{ terms: import('../domain/policy').Terms, snapshot?: boolean }} props
 */
export function PolicySummary({ terms, snapshot = false }) {
  const text = describeTerms(terms)
  const { cancellation, deposit, weather } = terms
  return (
    <div className="text-[13px] leading-relaxed">
      <p className="mb-2.5 text-xs text-muted">
        {policyLabel(cancellation)} · {policyLabel(deposit)}
        {snapshot && ' · agreed at confirmation, later changes don’t apply'}
      </p>
      <ul className="grid gap-1.5">
        {text.cancellation.map((line) => (
          <li key={line} className="flex gap-2 text-ink-soft">
            <Icon name="check" size={15} className="mt-0.5 text-accent" />
            {line}
          </li>
        ))}
        {canStore('rebookTerms') && (
          <li className="flex gap-2 text-ink-soft">
            <Icon name="calendar" size={15} className="mt-0.5 text-accent" />
            {text.rebooking}
          </li>
        )}
        <li className="flex gap-2 text-ink-soft">
          <Icon name="money" size={15} className="mt-0.5 text-accent" />
          {text.deposit}
        </li>
      </ul>
      <p className="mt-3 rounded-xl bg-[#e4efff] px-3.5 py-2.5 text-[#2d5a92]">
        <strong className="font-semibold">Weather: </strong>
        {text.weather}
        {weather.name && <span className="text-[#2d5a92]/70"> · {policyLabel(weather)}</span>}
      </p>
    </div>
  )
}
