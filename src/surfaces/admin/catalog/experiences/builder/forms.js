import { money, parseAmount, toAmountInput } from '../../../../../domain/money'
import { crewRows, crewRules } from '../../crewRows'
import { resourceRows, resourceRules } from '../../resourceRows'

/**
 * Form values for each tour type builder tab, and the way back to the record.
 *
 * `…Draft(record)` gives the values a form starts from; `…Input(draft)` gives
 * what the save action takes. Numbers and money are edited as text so a
 * half-typed value survives; blanks mean "none" or "inherit", never zero.
 *
 * @typedef {import('../../../../../api/store').WorkspaceState['experiences'][number]} Experience
 */

const text = (/** @type {number | null | undefined} */ n) => (n === null || n === undefined ? '' : String(n))
const number = (/** @type {string} */ t) => (t.trim() === '' ? null : Number(t))
/** Minutes as hours to type — 1.5 for 90 — rounded so a value that doesn't divide evenly still reads. */
const hours = (/** @type {number} */ minutes) => String(Math.round((minutes / 60) * 100) / 100)
/** A typed amount as money; an unreadable one becomes −1 so the action refuses it with a sentence. */
const amount = (/** @type {string} */ t) => (t.trim() ? money(parseAmount(t) ?? -1) : null)

/* Commercial ---------------------------------------------------------------- */

/** @param {Experience} x */
export function commercialDraft(x) {
  return {
    basis: x.basis,
    minimumGuests: text(x.minimumGuests),
    defaultCapacity: text(x.defaultCapacity),
    defaultPrice: x.defaultPrice ? toAmountInput(x.defaultPrice) : '',
    cancellationPolicyId: x.cancellationPolicyId ?? '',
    depositPolicyId: x.depositPolicyId ?? '',
    damageHold: x.damageHold ? toAmountInput(x.damageHold) : '',
  }
}

/** @param {ReturnType<typeof commercialDraft>} d */
export function commercialInput(d) {
  return {
    basis: d.basis,
    minimumGuests: d.basis === 'per_person_min' ? (number(d.minimumGuests) ?? 0) : null,
    defaultCapacity: number(d.defaultCapacity) ?? 0,
    defaultPrice: amount(d.defaultPrice),
    cancellationPolicyId: d.cancellationPolicyId || null,
    depositPolicyId: d.depositPolicyId || null,
    damageHold: amount(d.damageHold),
  }
}

/* Operational --------------------------------------------------------------- */

/** @param {Experience} x */
export function operationalDraft(x) {
  return {
    durationMinutes: text(x.durationMinutes),
    mode: x.mode,
    variants: x.variants.map((v) => ({
      id: v.id,
      label: v.label,
      durationMinutes: text(v.durationMinutes),
      startFrom: v.startFrom ?? '',
      startTo: v.startTo ?? '',
      priceModifierPercent: text(v.priceModifierPercent),
      minGuests: text(v.minGuests),
    })),
    setupMinutes: text(x.setupMinutes),
    breakdownMinutes: text(x.breakdownMinutes),
    minTurnaroundMinutes: text(x.minTurnaroundMinutes),
    crew: crewRows(x.crewRequirements),
    resources: resourceRows(x.resourceRequirements ?? []),
  }
}

/** @param {ReturnType<typeof operationalDraft>} d */
export function operationalInput(d) {
  return {
    durationMinutes: number(d.durationMinutes) ?? 0,
    mode: d.mode,
    variants: d.variants.map((v) => ({
      id: v.id,
      label: v.label,
      durationMinutes: number(v.durationMinutes) ?? 0,
      startFrom: v.startFrom || null,
      startTo: v.startTo || null,
      priceModifierPercent: number(v.priceModifierPercent) ?? 0,
      minGuests: number(v.minGuests),
    })),
    setupMinutes: number(d.setupMinutes),
    breakdownMinutes: number(d.breakdownMinutes),
    minTurnaroundMinutes: number(d.minTurnaroundMinutes),
    crewRequirements: crewRules(d.crew),
    resourceRequirements: resourceRules(d.resources),
  }
}

/* Guest experience ---------------------------------------------------------- */

/** @param {Experience} x */
export function experienceDraft(x) {
  return {
    summary: x.summary,
    description: x.description,
    itinerary: x.itinerary,
    media: x.media.map((m) => ({ ...m })),
    addons: x.addons.map((a) => ({
      addonId: a.addonId,
      priceOverride: a.priceOverride ? toAmountInput(a.priceOverride) : '',
      required: a.required,
      preselected: a.required || a.preselected,
      maxQuantity: text(a.maxQuantity),
      leadHours: a.leadMinutes === null ? '' : hours(a.leadMinutes),
    })),
    documents: { ...x.documents },
    questions: x.questions
      .filter((q) => !q.archived)
      .map((q) => ({ id: q.id, label: q.label, type: q.type, options: [...(q.options ?? [])], required: q.required, perGuest: q.perGuest })),
  }
}

/** @param {ReturnType<typeof experienceDraft>} d */
export function experienceInput(d) {
  return {
    summary: d.summary,
    description: d.description,
    itinerary: d.itinerary,
    media: d.media,
    addons: d.addons.map((a) => ({
      addonId: a.addonId,
      priceOverride: amount(a.priceOverride),
      required: a.required,
      preselected: a.required || a.preselected,
      maxQuantity: number(a.maxQuantity),
      // Notice is typed in hours and kept in minutes; an unreadable one becomes −1 so the action refuses it.
      leadMinutes: a.leadHours.trim() === '' ? null : Number.isFinite(Number(a.leadHours)) ? Math.round(Number(a.leadHours) * 60) : -1,
    })),
    documents: d.documents,
    questions: d.questions,
  }
}

/* Governance ---------------------------------------------------------------- */

/** @param {Experience} x */
export function governanceDraft(x) {
  return {
    bookingWindowDays: text(x.bookingWindowDays),
    // Minimum notice is typed in hours — 1.5 for 90 minutes — and kept in minutes.
    cutoffHours: hours(x.cutoffMinutes),
    onlineBooking: x.onlineBooking,
    weatherPolicyId: x.weatherPolicyId,
    eligibleCategoryIds: [...x.eligibleCategoryIds],
    minAge: text(x.minAge),
    safetyNotes: x.safetyNotes,
  }
}

/** @param {ReturnType<typeof governanceDraft>} d */
export function governanceInput(d) {
  return {
    bookingWindowDays: number(d.bookingWindowDays) ?? 0,
    cutoffMinutes: d.cutoffHours.trim() === '' ? 0 : Number.isFinite(Number(d.cutoffHours)) ? Math.round(Number(d.cutoffHours) * 60) : -1,
    onlineBooking: d.onlineBooking,
    weatherPolicyId: d.weatherPolicyId,
    eligibleCategoryIds: d.eligibleCategoryIds,
    minAge: number(d.minAge),
    safetyNotes: d.safetyNotes,
  }
}
