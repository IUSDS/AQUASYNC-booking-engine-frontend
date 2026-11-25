import { allBookingViews, isLive, lookup } from './bookings'
import { experienceReadiness, mergeCrew, ruleCondition } from './experiences'
import { isInFleet, statusPhrase } from './yachts'
import { priorityOn, roleProblem } from './crew'
import { listJoin } from '../lib/text'
import { CONNECTED, canStore } from '../api/source'
import { apiPricing, cardInForce } from './rates'
import { EXPERIENCE_STATUS, OFFERING_STATUS } from './status'
import { draftOnlySentence, inUseSentence } from './removal'

/**
 * Catalog selectors — the questions that need yachts, tour types and bookings
 * together (PRD §11.3 Screens 6–9, SDD §5.12).
 *
 * The offering matrix is where operators learn the whole model, so every
 * answer here comes with its reason in words: why a cell is blocked, why an
 * offering can't be activated yet, which bookings a change would touch.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {import('./yachts').Yacht} Yacht
 * @typedef {import('./experiences').Experience} Experience
 * @typedef {import('./offerings').Offering} Offering
 * @typedef {import('./experiences').CrewRule} CrewRule
 */

/* ---------------------------------------------------------------------------
   Eligibility and crew
--------------------------------------------------------------------------- */

/**
 * Whether this yacht can host this experience at all — the checks that stop
 * an offering being created (SDD §4.2, §5.12): category eligibility and a
 * party the hull can actually carry.
 *
 * @param {Yacht} yacht
 * @param {Experience} x
 * @returns {{ ok: true } | { ok: false, code: 'category' | 'capacity', text: string }}
 */
export function eligibility(yacht, x) {
  if (x.eligibleCategoryIds.length && !x.eligibleCategoryIds.includes(yacht.categoryId)) {
    return { ok: false, code: 'category', text: `${yacht.category || 'Uncategorised'} isn’t an eligible category` }
  }
  // The smallest party any variant accepts; if even that won't fit, nothing will.
  const minimum = Math.min(...(x.variants.length ? x.variants.map((v) => v.minGuests ?? 1) : [1]))
  if (yacht.capacity && minimum > yacht.capacity) {
    return { ok: false, code: 'capacity', text: `Needs ${minimum}+ guests; ${yacht.name} takes ${yacht.capacity}` }
  }
  return { ok: true }
}

/**
 * Who could fill each role on this yacht today: active, holding the role,
 * signed off on the hull (where the yacht asks for that) and in date.
 *
 * @param {State} s
 * @param {Yacht} yacht
 * @param {CrewRule[]} rules
 */
export function crewCoverage(s, yacht, rules) {
  const today = s.workspace.today
  const roles = [...new Set(rules.map((r) => r.role))]
  return roles.map((role) => {
    const people = s.crew.filter(
      (c) =>
        c.status === 'active' &&
        c.roles.includes(role) &&
        (yacht.requireQualification === false || priorityOn(c, yacht.id) !== null) &&
        // Certified today for the largest party the yacht takes.
        roleProblem(c, role, { date: today, guests: 1 }) === null,
    )
    const always = rules.some((r) => r.role === role && !r.aboveGuests && !r.aboveMinutes)
    return { role, people, always, conditions: rules.filter((r) => r.role === role).map(ruleCondition) }
  })
}

/* ---------------------------------------------------------------------------
   Offerings
--------------------------------------------------------------------------- */

/**
 * What stands between this offering and sale (PRD §11.3 Screen 9, SDD §5.12
 * "an offering can't be saved unless…"): the yacht and tour type published,
 * the category eligible, a party that fits, every always-on role staffable,
 * and a price that resolves today.
 *
 * A role that only applies to bigger or longer trips doesn't block activation;
 * if nobody can fill it, it comes back as a warning instead.
 *
 * @param {State} s
 * @param {Offering} o
 */
export function offeringReadiness(s, o) {
  const { yacht, experience } = o
  const eligible = eligibility(yacht, experience)
  const coverage = crewCoverage(s, yacht, o.crew)
  const unstaffable = coverage.filter((c) => c.always && !c.people.length)
  const conditional = coverage.filter((c) => !c.always && !c.people.length)
  const card = cardInForce(s.rateCards, o, s.workspace.today)

  const checks = [
    {
      id: 'yacht',
      ok: isInFleet(yacht),
      label: `${yacht.name} is published`,
      detail: isInFleet(yacht) ? null : `${yacht.name} is ${statusPhrase(yacht.status)}. Publish it from its profile first.`,
      to: `/fleet/${yacht.id}`,
    },
    {
      id: 'experience',
      ok: experience.status === 'published',
      label: `${experience.name} is published`,
      detail:
        experience.status === 'published'
          ? null
          : `The tour type is ${experience.status === 'draft' ? 'still a draft' : experience.status}. Publish it before selling it on any yacht.`,
      to: `/experiences/${experience.id}`,
    },
    {
      id: 'category',
      ok: eligible.ok,
      label: 'The yacht’s category is eligible',
      detail: eligible.ok ? null : `${eligible.text} for ${experience.name}.`,
      to: `/experiences/${experience.id}/governance`,
    },
    {
      id: 'capacity',
      ok: o.capacity.value > 0 && o.party.min <= o.party.max,
      label: 'A party fits',
      detail:
        o.capacity.value <= 0
          ? o.capacity.explanation
          : o.party.min > o.party.max
            ? `The minimum party (${o.party.min}) is above the capacity (${o.party.max}).`
            : null,
      to: null,
    },
    {
      id: 'crew',
      ok: unstaffable.length === 0,
      label: 'Every required role can be staffed',
      detail: unstaffable.length ? `Nobody qualified on ${yacht.name} can work as ${listJoin(unstaffable.map((c) => c.role.toLowerCase()))}.` : null,
      to: '/crew',
    },
    apiPricing()
      ? {
          // The booking service prices only from rate cards.
          id: 'price',
          ok: Boolean(card?.entries.length),
          label: 'A rate card prices it today',
          detail: !card ? 'No published rate card covers it today — publish one for it or for its tour type.' : card.entries.length ? null : 'The card in force has no rules yet.',
          to: '/pricing',
        }
      : {
          id: 'price',
          ok: Boolean(o.price.amount && o.price.amount.amount_cents > 0),
          label: 'A price resolves today',
          detail: o.price.amount ? null : 'No rate is set here or on the tour type, so nothing can be priced.',
          to: null,
        },
  ]
  return {
    checks,
    ready: checks.every((c) => c.ok),
    missing: checks.filter((c) => !c.ok).length,
    warnings: conditional.map((c) => `Nobody qualified can work as ${c.role.toLowerCase()} — trips that need one (${c.conditions.join(', ').toLowerCase()}) can’t be staffed.`),
    coverage,
  }
}

/**
 * Why a sellable-looking offering isn't selling right now, in words — or null.
 *
 * @param {Offering} o
 */
export function notSellingReason(o) {
  if (o.status !== 'active') return null
  if (o.experience.status !== 'published') return `${o.experience.name} is ${o.experience.status === 'draft' ? 'still a draft' : o.experience.status}`
  if (o.yacht.status !== 'active') return `${o.yacht.name} is ${statusPhrase(o.yacht.status)}`
  return null
}

/**
 * Live bookings sold on this offering that haven't sailed yet, soonest first.
 *
 * @param {State} s
 * @param {string} offeringId
 */
export function upcomingOnOffering(s, offeringId) {
  const now = s.workspace.now
  return allBookingViews(s)
    .filter((v) => v.booking.offeringId === offeringId && isLive(v.booking) && v.booking.ends_at > now)
    .sort((a, b) => a.booking.starts_at.localeCompare(b.booking.starts_at))
}

/**
 * Every booking that references this offering, quotes included — a draft
 * offering can only be discarded when this is empty.
 *
 * @param {State} s
 * @param {string} offeringId
 */
export const bookingsOnOffering = (s, offeringId) => s.bookings.filter((b) => b.offeringId === offeringId)

/**
 * Offering statuses reachable from here (SDD §3.6 "draft → active → paused →
 * retired"). A retired offering can come back as a draft.
 *
 * @param {string} current
 * @returns {('draft'|'active'|'paused'|'retired')[]}
 */
export function nextOfferingStatuses(current) {
  // Connected, there's no pause. A draft something already uses can't be deleted, so it can be retired.
  if (current === 'draft') return ['active', 'retired']
  if (current === 'active') return canStore('offeringExtras') ? ['paused', 'retired'] : ['retired']
  if (current === 'paused') return ['active', 'retired']
  return ['draft']
}

/**
 * Experience statuses reachable from here (SDD §3.5).
 *
 * @param {string} current
 * @returns {('draft'|'published'|'paused'|'retired')[]}
 */
export function nextExperienceStatuses(current) {
  if (current === 'draft') return ['published', 'retired']
  // Connected, there's no pause: unpublishing takes it back to a draft.
  if (current === 'published') return canStore('pausedTourTypes') ? ['paused', 'retired'] : ['draft', 'retired']
  if (current === 'paused') return ['published', 'retired']
  return ['draft']
}

/* ---------------------------------------------------------------------------
   The offering matrix
--------------------------------------------------------------------------- */

/**
 * One cell of the matrix (PRD §11.3 Screen 8): not offered, draft, active,
 * paused, retired — or blocked with the reason, inline. An empty cell simply
 * means "not sellable".
 *
 * @param {State} s
 * @param {Yacht} yacht
 * @param {Experience} experience
 */
export function pairState(s, yacht, experience) {
  const offering = lookup(s).offeringList.find((o) => o.yachtId === yacht.id && o.experienceId === experience.id) ?? null
  if (!offering) {
    const eligible = eligibility(yacht, experience)
    return {
      kind: /** @type {const} */ ('none'),
      offering: null,
      creatable: eligible.ok && experience.status !== 'retired' && yacht.status !== 'retired',
      blocked: eligible.ok ? null : eligible.text,
      note: null,
    }
  }
  const readiness = offering.status === 'draft' ? offeringReadiness(s, offering) : null
  return {
    kind: /** @type {'draft'|'active'|'paused'|'retired'} */ (offering.status),
    offering,
    creatable: false,
    blocked: null,
    note: notSellingReason(offering),
    readiness,
  }
}

/**
 * Pairs "Generate draft pairs" would create, and the ones it would skip with
 * the reason (PRD §11.3 Screen 8 "bulk generate-then-prune").
 *
 * @param {State} s
 */
export function generationPreview(s) {
  const yachts = lookup(s).yachtList.filter((y) => y.status !== 'retired')
  const experiences = s.experiences.filter((x) => x.status !== 'retired')
  /** @type {{ yacht: Yacht, experience: Experience }[]} */
  const create = []
  /** @type {{ yacht: Yacht, experience: Experience, reason: string }[]} */
  const skipped = []
  for (const yacht of yachts) {
    for (const experience of experiences) {
      const cell = pairState(s, yacht, experience)
      if (cell.kind !== 'none') continue
      if (cell.creatable) create.push({ yacht, experience })
      else skipped.push({ yacht, experience, reason: cell.blocked ?? 'Not eligible' })
    }
  }
  return { create, skipped }
}

/**
 * Draft offerings nothing uses — never scheduled, priced, quoted or sold — and
 * so can be deleted without losing anything (the "prune" half).
 *
 * @param {State} s
 */
export function discardableDrafts(s) {
  return lookup(s).offeringList.filter((o) => o.status === 'draft' && !offeringDeleteProblem(s, o.id))
}

/* ---------------------------------------------------------------------------
   Deleting a draft (DELETE /admin/offerings/{id}, /admin/tour-types/{id})

   The booking service deletes only a draft nothing uses; anything else is
   retired, and its history stays readable. The counts below are what it
   counts, as far as the store can see them — it checks again on delete. Its
   own crew lines are rows of their own in the booking service, so they keep
   a record from going; on the sample workspace they're part of the record
   and go with it.
--------------------------------------------------------------------------- */

export const RETIRE_INSTEAD = 'Retire it instead — its history stays readable.'

/** @param {{ scope: { kind: string, ids?: string[] } }[]} rules @param {'offering' | 'experience'} kind @param {string} id */
const scopedTo = (rules, kind, id) => rules.filter((r) => r.scope?.kind === kind && (r.scope.ids ?? []).includes(id)).length

/**
 * What uses an offering, keyed as the booking service keys its refusal.
 *
 * @param {State} s
 * @param {string} id
 */
export function offeringUses(s, id) {
  const o = s.offerings.find((x) => x.id === id)
  const on = s.bookings.filter((b) => b.offeringId === id)
  return {
    departures: s.slots.filter((x) => x.offeringId === id).length,
    schedule_templates: s.scheduleTemplates.filter((t) => t.offeringId === id).length,
    bookings: on.filter((b) => b.status !== 'quote').length,
    quotes: on.filter((b) => b.status === 'quote').length,
    rate_cards: s.rateCards.filter((c) => c.scope.kind === 'offering' && /** @type {{ id?: string }} */ (c.scope).id === id).length,
    resource_requirements: o?.resourceRequirements?.length ?? 0,
    crew_requirements: CONNECTED ? (o?.crewOverrides?.length ?? 0) : 0,
    fee_rules: scopedTo(s.feeRules, 'offering', id),
    tax_rules: scopedTo(s.taxRules, 'offering', id),
  }
}

/**
 * Why an offering can't be deleted, or null.
 *
 * @param {State} s
 * @param {string} id
 */
export function offeringDeleteProblem(s, id) {
  const o = lookup(s).resolvedOfferings.get(id)
  if (!o) return 'This offering no longer exists.'
  if (o.status !== 'draft') return draftOnlySentence('offering', OFFERING_STATUS[/** @type {keyof typeof OFFERING_STATUS} */ (o.status)], RETIRE_INSTEAD)
  return inUseSentence(o.name, offeringUses(s, id), RETIRE_INSTEAD)
}

/**
 * What uses a tour type, keyed as the booking service keys its refusal. Its
 * variants and its add-on and document links are part of it and go with it.
 *
 * @param {State} s
 * @param {string} id
 */
export function experienceUses(s, id) {
  const x = s.experiences.find((e) => e.id === id)
  const offerings = s.offerings.filter((o) => o.experienceId === id)
  const ids = new Set(offerings.map((o) => o.id))
  const on = s.bookings.filter((b) => b.experienceId === id)
  return {
    offerings: offerings.length,
    departures: s.slots.filter((sl) => sl.experienceId === id || ids.has(sl.offeringId)).length,
    bookings: on.filter((b) => b.status !== 'quote').length,
    quotes: on.filter((b) => b.status === 'quote').length,
    rate_cards: s.rateCards.filter((c) => c.scope.kind === 'experience' && /** @type {{ id?: string }} */ (c.scope).id === id).length,
    resource_requirements: x?.resourceRequirements?.length ?? 0,
    photos: x?.media?.length ?? 0,
    crew_requirements: CONNECTED ? (x?.crewRequirements?.length ?? 0) : 0,
    fee_rules: scopedTo(s.feeRules, 'experience', id),
    tax_rules: scopedTo(s.taxRules, 'experience', id),
    discounts: scopedTo(s.discounts, 'experience', id),
  }
}

/**
 * Why a tour type can't be deleted, or null.
 *
 * @param {State} s
 * @param {string} id
 */
export function experienceDeleteProblem(s, id) {
  const x = s.experiences.find((e) => e.id === id)
  if (!x) return 'This experience no longer exists.'
  if (x.status !== 'draft') return draftOnlySentence('experience', EXPERIENCE_STATUS[/** @type {keyof typeof EXPERIENCE_STATUS} */ (x.status)], RETIRE_INSTEAD)
  return inUseSentence(x.name, experienceUses(s, id), RETIRE_INSTEAD)
}

/* ---------------------------------------------------------------------------
   Experience list
--------------------------------------------------------------------------- */

/**
 * Everything an experience card shows.
 *
 * @param {State} s
 * @param {Experience} x
 */
export function experienceCard(s, x) {
  const offerings = lookup(s).offeringList.filter((o) => o.experienceId === x.id)
  const selling = offerings.filter((o) => o.selling)
  const upcoming = allBookingViews(s).filter((v) => v.booking.experienceId === x.id && isLive(v.booking) && v.booking.ends_at > s.workspace.now)
  return {
    experience: x,
    offerings,
    selling,
    upcoming: upcoming.length,
    readiness: x.status === 'draft' ? experienceReadiness(x, s) : null,
    hero: x.media.find((m) => m.hero) ?? x.media[0] ?? null,
  }
}

/**
 * The crew this experience asks for on each yacht it runs on — what the
 * resolution order produces in practice. Pass a draft of the experience to see
 * the effect of unsaved changes.
 *
 * @param {State} s
 * @param {Experience} x
 */
export function crewOnEachYacht(s, x) {
  return lookup(s)
    .offeringList.filter((o) => o.experienceId === x.id && o.status !== 'retired')
    .map((o) => ({ offering: o, rules: mergeCrew(o.yacht, x, o) }))
}
