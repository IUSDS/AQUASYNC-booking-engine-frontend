import { allYachts, lookup } from './bookings'

/**
 * Operator onboarding (PRD §21 "launch checklist"): what has to be in place
 * before the company takes live reservations, each check read from the
 * workspace itself — never ticked by hand — with where to put it right.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {{ key: string, label: string, done: boolean, detail: string, to: string }} SetupStep
 */

/** @param {number} n @param {string} one @param {string} [many] */
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * @param {State} s
 * @returns {SetupStep[]}
 */
export function setupChecklist(s) {
  const yachts = allYachts(s).filter((y) => y.status !== 'retired')
  const sailing = yachts.filter((y) => y.status === 'active')
  const drafts = yachts.filter((y) => y.status === 'draft')
  const published = s.experiences.filter((x) => x.status === 'published')
  const selling = lookup(s).offeringList.filter((o) => o.selling)
  const cards = s.rateCards.filter((c) => c.status === 'published')
  const policies = s.cancellationPolicies.length > 0 && s.depositPolicies.length > 0
  const schedules = s.scheduleTemplates.filter((t) => t.status === 'active')
  const openSlots = s.slots.filter((sl) => sl.status === 'open' && sl.starts_at > s.workspace.now)
  // A yacht in service with nobody checked out to skipper it can't sail.
  const uncrewed = sailing.filter((y) => !s.crew.some((c) => c.roles.includes('Captain') && c.qualifications?.some((q) => q.yachtId === y.id)))
  // Someone still invited hasn't signed in, so has had no chance to set it up.
  const noMfa = s.staff.filter((u) => u.status === 'active' && !u.mfa)
  const custom = s.workspace.domains.custom
  const records = Object.entries(s.workspace.email.records).filter(([, v]) => v !== 'verified').map(([k]) => k.toUpperCase())

  return [
    {
      key: 'fleet',
      label: 'Fleet and yacht readiness',
      done: sailing.length > 0 && drafts.length === 0,
      detail: sailing.length ? `${count(sailing.length, 'yacht')} in service${drafts.length ? ` · ${count(drafts.length, 'draft')} not yet published` : ''}` : 'No yacht is in service yet.',
      to: '/fleet',
    },
    {
      key: 'experiences',
      label: 'Published experiences',
      done: published.length > 0,
      detail: published.length ? `${count(published.length, 'experience')} published` : 'Publish an experience for guests to book.',
      to: '/experiences',
    },
    {
      key: 'offerings',
      label: 'Active offering pairs',
      done: selling.length > 0,
      detail: selling.length ? `${count(selling.length, 'offering')} on sale` : 'Pair a yacht with an experience and activate it.',
      to: '/offerings',
    },
    {
      key: 'rates',
      label: 'Published rates and policies',
      done: cards.length > 0 && policies,
      detail: [cards.length ? `${count(cards.length, 'rate card')} published` : 'No published rate card', policies ? 'cancellation and deposit policies set' : 'policies missing'].join(' · '),
      to: '/pricing',
    },
    {
      key: 'schedule',
      label: 'Generated schedule',
      done: openSlots.length > 0,
      detail: openSlots.length ? `${count(openSlots.length, 'departure')} open ahead · ${count(schedules.length, 'active schedule')}` : 'No departures are open for booking.',
      to: '/calendar',
    },
    {
      key: 'crew',
      label: 'Qualified crew',
      done: sailing.length > 0 && uncrewed.length === 0,
      detail: uncrewed.length ? `No captain checked out on ${uncrewed.map((y) => y.name).join(', ')}` : 'Every yacht in service has a qualified captain',
      to: '/crew',
    },
    {
      key: 'payments',
      label: 'Payment provider connected',
      done: false,
      detail: 'Card payments are simulated in the sample workspace — connect the company’s payment account before going live.',
      to: '/payments',
    },
    {
      key: 'staff',
      label: 'Staff identity and MFA connected',
      done: noMfa.length === 0,
      detail: noMfa.length ? `${count(noMfa.length, 'person', 'people')} without two-step sign-in: ${noMfa.map((u) => u.name).join(', ')}` : 'Everyone signs in with two steps',
      to: '/settings/staff',
    },
    {
      key: 'domain',
      label: 'Domain and email connected',
      done: (!custom || custom.status === 'live') && records.length === 0,
      detail: [custom && custom.status !== 'live' ? `${custom.host} is waiting for DNS` : 'Booking site address ready', records.length ? `${records.join(', ')} not verified` : 'sending domain verified'].join(' · '),
      to: '/settings/domain',
    },
  ]
}
