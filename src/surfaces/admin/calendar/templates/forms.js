import { lookup } from '../../../../domain/bookings'
import { isInFleet } from '../../../../domain/yachts'
import { addDays, weekdayOf } from '../../../../domain/time'

/**
 * @typedef {import('../../../../domain/calendar').TemplateDraft} TemplateDraft
 * @typedef {import('../../../../api/store').WorkspaceState} State
 */

/** The editable part of a saved template. @param {State['scheduleTemplates'][number]} t @returns {TemplateDraft} */
export function templateDraft(t) {
  return {
    offeringId: t.offeringId,
    name: t.name,
    days: [...t.days],
    anchor: t.anchor,
    time: t.time,
    offsetMinutes: t.offsetMinutes,
    variantId: t.variantId,
    capacity: t.capacity,
    validFrom: t.validFrom,
    validTo: t.validTo,
    horizonDays: t.horizonDays,
    status: t.status,
  }
}

/**
 * A new template, for the offering the link asked for or the first one on sale.
 *
 * @param {State} s
 * @param {string | null} offeringId
 * @returns {TemplateDraft}
 */
export function blankTemplate(s, offeringId) {
  const offerings = templateOfferings(s)
  const offering = offerings.find((o) => o.id === offeringId) ?? offerings.find((o) => o.selling) ?? offerings[0]
  return {
    offeringId: offering?.id ?? '',
    name: '',
    days: [],
    anchor: 'fixed',
    time: '10:00',
    offsetMinutes: 90,
    variantId: offering?.experience.variants[0]?.id ?? null,
    capacity: null,
    validFrom: addDays(s.workspace.today, 1),
    validTo: null,
    horizonDays: s.workspace.scheduling.horizonDays,
    status: 'active',
  }
}

/**
 * Offerings a schedule can be built for: every one on a yacht in the fleet
 * that isn't retired. A paused one is allowed — its schedule simply adds
 * nothing until it sells again.
 *
 * @param {State} s
 */
export function templateOfferings(s) {
  return lookup(s)
    .offeringList.filter((o) => isInFleet(o.yacht) && o.status !== 'retired')
    .sort((a, b) => a.yacht.name.localeCompare(b.yacht.name) || a.experience.name.localeCompare(b.experience.name))
}

/**
 * Four dates the pattern runs on, about a month apart from tomorrow — enough
 * to watch a sunset departure drift through the season.
 *
 * @param {TemplateDraft} d
 * @param {string} today
 */
export function sampleDates(d, today) {
  if (!d.days.length) return []
  const start = addDays(today, 1) > d.validFrom ? addDays(today, 1) : d.validFrom
  const dates = []
  for (const offset of [0, 30, 60, 90]) {
    let date = addDays(start, offset)
    for (let i = 0; i < 7 && !d.days.includes(weekdayOf(date)); i++) date = addDays(date, 1)
    if (!d.validTo || date <= d.validTo) dates.push(date)
  }
  return dates
}
