import { mergeCrew, tripBuffers } from './experiences'
import { resolveTerms } from './policy'
import { formatCalendarDate } from './time'
import { canStore } from '../api/source'

/**
 * Offering resolution — "Sunset cruise on Serenity", the thing a customer
 * actually buys (SDD §3.6, PRD §4 Principle 3, §11.3 Screen 9).
 *
 * Every attribute resolves down one chain, most specific first — offering,
 * then tour type, then company default — and capacity is always hard-capped at
 * the yacht's guest ceiling. Connected to the booking service an offering
 * always carries its own capacity (the API sets it to the hull's ceiling when
 * none is given), departs from a marina rather than a typed point, and sells
 * between two dates rather than in a yearly season. Each resolved value carries where it came from,
 * because the screen has to say so: "Default 12 — from Sunset cruise".
 *
 * This module knows nothing about bookings, so `domain/bookings.js` can build
 * its lookups from it. Anything that needs bookings lives in
 * `domain/catalog.js`.
 *
 * @typedef {import('../api/store').WorkspaceState} State
 * @typedef {State['offerings'][number]} OfferingRecord
 * @typedef {ReturnType<typeof resolveOffering>} Offering
 */

/**
 * @param {State} s
 * @param {OfferingRecord} o
 * @param {import('./yachts').Yacht} yacht
 * @param {import('./experiences').Experience} experience
 */
export function resolveOffering(s, o, yacht, experience) {
  const ceiling = yacht.capacity
  const inherited = experience.defaultCapacity
  const wanted = o.capacityOverride ?? inherited
  const value = Math.max(0, Math.min(wanted, ceiling))
  const overridden = o.capacityOverride !== null && o.capacityOverride !== undefined

  const capacity = {
    value,
    source: /** @type {'offering'|'experience'} */ (overridden ? 'offering' : 'experience'),
    inherited,
    ceiling,
    capped: wanted > ceiling,
    explanation: !ceiling
      ? `${yacht.name} has no insured guest limit yet, so nothing can be sold on it.`
      : !canStore('defaultCapacity')
        ? overridden && wanted < ceiling
          ? `Set on this offering. ${yacht.name} is insured for ${ceiling}.`
          : `${yacht.name}’s insured limit.`
      : wanted > ceiling
        ? `${overridden ? 'Set to' : `The ${experience.name} default is`} ${wanted}, capped at ${yacht.name}’s insured limit of ${ceiling}.`
        : overridden
          ? `Set on this offering. The ${experience.name} default is ${inherited}; ${yacht.name} is insured for ${ceiling}.`
          : `The ${experience.name} default. ${yacht.name} is insured for ${ceiling}.`,
  }

  const priceOwn = o.priceOverride ?? null
  const price = {
    amount: priceOwn ?? experience.defaultPrice ?? null,
    source: /** @type {'offering'|'experience'|null} */ (priceOwn ? 'offering' : experience.defaultPrice ? 'experience' : null),
  }

  const partyMax = Math.min(o.maxParty ?? value, value)
  return {
    ...o,
    yacht,
    experience,
    name: `${experience.name} on ${yacht.name}`,
    capacity,
    price,
    /** The library policies this offering sells under, each with the layer that chose it. */
    terms: resolveTerms(s, o, experience),
    crew: mergeCrew(yacht, experience, o),
    buffers: tripBuffers(yacht, experience),
    departurePoint: departurePointOf(s, o, yacht),
    party: { min: Math.max(1, o.minParty ?? 1), max: partyMax },
    /** Can a customer or staff member book this right now, product-wise? */
    selling: o.status === 'active' && experience.status === 'published' && yacht.status === 'active',
  }
}

/**
 * Where trips leave from, and who set it: the offering's own point or marina,
 * else the yacht's home marina.
 *
 * @param {State} s
 * @param {OfferingRecord & { departureMarinaId?: string | null }} o
 * @param {import('./yachts').Yacht} yacht
 */
function departurePointOf(s, o, yacht) {
  const marina = o.departureMarinaId ? s.marinas.find((m) => m.id === o.departureMarinaId) : null
  if (marina) return { value: marina.name, source: /** @type {'offering'|'yacht'} */ ('offering') }
  return { value: o.departurePoint || yacht.marina, source: /** @type {'offering'|'yacht'} */ (o.departurePoint ? 'offering' : 'yacht') }
}

/* ---------------------------------------------------------------------------
   Operating season
--------------------------------------------------------------------------- */

/** A season between two dates ("YYYY-MM-DD") rather than two days of the year. @param {{ from: string }} season */
const dated = (season) => season.from.length === 10

/**
 * Whether a local date falls inside an operating season: a yearly one
 * ("MM-DD" pair, which can wrap the new year, "Nov 15 – Mar 31"), or — on
 * the booking service — one between two dates.
 *
 * @param {{ from: string, to: string } | null | undefined} season
 * @param {string} date "YYYY-MM-DD"
 */
export function inSeason(season, date) {
  if (!season) return true
  if (dated(season)) return date >= season.from && date <= season.to
  const md = date.slice(5)
  return season.from <= season.to ? md >= season.from && md <= season.to : md >= season.from || md <= season.to
}

/** "Mar 1 – Nov 30", "Oct 1, 2026 – Dec 31, 2027", or "Year-round". @param {{ from: string, to: string } | null | undefined} season */
export function seasonLabel(season) {
  if (!season) return 'Year-round'
  if (dated(season)) return `${formatCalendarDate(season.from, 'medium')} – ${formatCalendarDate(season.to, 'medium')}`
  const day = (/** @type {string} */ md) => formatCalendarDate(`2026-${md}`, 'short')
  return `${day(season.from)} – ${day(season.to)}`
}

/** The next date the season opens, from `date` — null when a dated season has closed. @param {{ from: string, to: string }} season @param {string} date */
export function seasonOpens(season, date) {
  if (dated(season)) return season.from >= date ? season.from : season.to >= date ? date : null
  const year = Number(date.slice(0, 4))
  const thisYear = `${year}-${season.from}`
  return thisYear >= date ? thisYear : `${year + 1}-${season.from}`
}

export const OFFERING_SOURCES = {
  offering: 'this offering',
  experience: 'the tour type',
  yacht: 'the yacht',
  company: 'the company default',
}
