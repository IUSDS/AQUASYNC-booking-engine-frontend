/** How each kind of cancellation is named on screen — never confused (PRD §13.8). */
export const CANCELLATION_WORDS = {
  customer: 'Cancelled by the customer',
  operator_weather: 'Cancelled by the operator for weather',
  operator: 'Cancelled by the operator',
}

export const GUEST_TYPES = { adult: 'Adult', child: 'Child', infant: 'Infant' }

/**
 * "8 guests · 6 adults, 2 children"
 *
 * @param {{ adults: number, children: number, infants: number }} party
 */
export function describeParty(party) {
  const size = party.adults + party.children + party.infants
  const parts = [
    party.adults && `${party.adults} adult${party.adults === 1 ? '' : 's'}`,
    party.children && `${party.children} ${party.children === 1 ? 'child' : 'children'}`,
    party.infants && `${party.infants} infant${party.infants === 1 ? '' : 's'}`,
  ].filter(Boolean)
  return `${size} guest${size === 1 ? '' : 's'} · ${parts.join(', ')}`
}
