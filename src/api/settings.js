import { clockNow, commit, getState, newId } from './store'
import { actorName, entry, fail } from './audit'
import { EMAIL_PLACEHOLDERS, EMAIL_TEMPLATES, FONTS, LOCALES, MEASUREMENTS, MODULES, TIMEZONES, contrast, hostProblem, isHex, platformHost, subdomainProblem } from '../domain/settings'
import { lookupHost, TAKEN_SUBDOMAINS } from '../mocks/dns'
import { listJoin } from '../lib/text'

/**
 * Settings & branding actions (PRD §11.3 Screen 34). Company-wide settings are
 * the owner's. Each returns `{ ok }` or `{ ok: false, error }` with a
 * sentence fit to show, and writes a line to the settings history.
 *
 * @typedef {import('./store').WorkspaceState} State
 * @typedef {import('./audit').Result} Result
 */

const ROLES = ['Owner admin', 'Ops', 'Finance', 'Dock']
const STALE = 'Someone else changed these settings after you opened them. Reload to see their change.'

/** @param {State} s */
const ownerOnly = (s) => (s.session.role === 'Owner admin' ? null : fail('Only the owner can change company settings.'))

/**
 * Apply a change to the workspace record and log it.
 *
 * @param {(w: State['workspace']) => State['workspace']} update
 * @param {string} action
 */
function saveWorkspace(update, action) {
  const at = clockNow()
  commit((s) => ({ ...s, workspace: { ...update(s.workspace), settingsUpdatedAt: at }, settingsAudit: [...s.settingsAudit, entry(s, action)] }))
  return at
}

/**
 * Company settings: names, currency, locale, time zone, units, the booking
 * reference, how prices show tax, checkout holds, the schedule horizon and
 * the policies a new tour type starts from.
 *
 * @param {{
 *   company: string, currency: string, locale: string, timezone: string, measurement: string,
 *   referencePrefix: string, taxDisplay: string, holdMinutes: number, horizonDays: number,
 *   defaultPolicies: { cancellation: string, deposit: string, weather: string },
 * }} input
 * @param {string | null} [openedAt]
 * @returns {Result & { updatedAt?: string }}
 */
export function saveCompany(input, openedAt = null) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const w = s.workspace
  if (openedAt && w.settingsUpdatedAt && w.settingsUpdatedAt !== openedAt) return fail(STALE)
  if (input.company.trim().length < 2) return fail('Enter the company’s trading name.')
  if (input.currency !== w.currency && s.bookings.length) return fail(`Bookings are already in ${w.currency}. A company’s currency can’t change once it has taken bookings.`)
  if (!LOCALES[/** @type {keyof typeof LOCALES} */ (input.locale)]) return fail('Choose a locale from the list.')
  if (!TIMEZONES.includes(input.timezone)) return fail('Choose a time zone from the list.')
  if (!MEASUREMENTS[/** @type {keyof typeof MEASUREMENTS} */ (input.measurement)]) return fail('Choose units.')
  const prefix = input.referencePrefix.trim().toUpperCase()
  if (!/^[A-Z]{2,5}$/.test(prefix)) return fail('A reference prefix is 2–5 letters, like AQ or IUS.')
  if (input.taxDisplay !== 'inclusive' && input.taxDisplay !== 'exclusive') return fail('Choose how prices show tax.')
  if (!Number.isInteger(input.holdMinutes) || input.holdMinutes < 5 || input.holdMinutes > 30) return fail('A checkout hold lasts between 5 and 30 minutes.')
  if (!Number.isInteger(input.horizonDays) || input.horizonDays < 14 || input.horizonDays > w.scheduling.maxHorizonDays) return fail(`Schedules build between 14 and ${w.scheduling.maxHorizonDays} days ahead.`)
  const policy = (/** @type {{ id: string, status?: string }[]} */ list, /** @type {string} */ id) => list.find((p) => p.id === id && p.status !== 'archived')
  if (!policy(s.cancellationPolicies, input.defaultPolicies.cancellation) || !policy(s.depositPolicies, input.defaultPolicies.deposit) || !policy(s.weatherPolicies, input.defaultPolicies.weather)) {
    return fail('Choose a default from each policy library.')
  }
  const changed = [
    w.company !== input.company.trim() && 'name',
    w.currency !== input.currency && 'currency',
    w.locale !== input.locale && 'locale',
    w.timezone !== input.timezone && 'time zone',
    w.measurement !== input.measurement && 'units',
    w.referencePrefix !== prefix && `reference prefix ${prefix}`,
    w.taxDisplay !== input.taxDisplay && `prices ${input.taxDisplay === 'inclusive' ? 'include' : 'exclude'} tax`,
    w.scheduling.holdMinutes !== input.holdMinutes && `checkout hold ${input.holdMinutes} min`,
    w.scheduling.horizonDays !== input.horizonDays && `schedules ${input.horizonDays} days ahead`,
    JSON.stringify(w.defaultPolicies) !== JSON.stringify(input.defaultPolicies) && 'default policies',
  ].filter(Boolean)
  if (!changed.length) return fail('Nothing has changed.')
  const at = saveWorkspace(
    (x) => ({
      ...x,
      company: input.company.trim(),
      currency: input.currency,
      locale: input.locale,
      timezone: input.timezone,
      measurement: input.measurement,
      referencePrefix: prefix,
      taxDisplay: input.taxDisplay,
      scheduling: { ...x.scheduling, holdMinutes: input.holdMinutes, horizonDays: input.horizonDays },
      defaultPolicies: input.defaultPolicies,
    }),
    `Company settings · ${listJoin(/** @type {string[]} */ (changed))}`,
  )
  return { ok: true, updatedAt: at }
}

/**
 * The booking site and widget's look (PRD §20 tenant theme). A brand colour
 * that disappears into the background is refused — the buttons would vanish.
 *
 * @param {{ logoText: string, logoImage: string | null, primary: string, accent: string, surface: string, font: string, radius: number, buttonStyle: string }} input
 * @returns {Result}
 */
export function saveBranding(input) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  for (const [k, v] of /** @type {[string, string][]} */ ([['Brand colour', input.primary], ['Accent', input.accent], ['Background', input.surface]])) {
    if (!isHex(v)) return fail(`${k} must be a colour like #1f4fbf.`)
  }
  // Button text picks white or near-black, whichever reads better, so it always reaches 4:1; the brand
  // colour itself still has to stand out from the background.
  if (contrast(input.primary, input.surface) < 1.5) return fail(`The brand colour is too close to the background (${contrast(input.primary, input.surface)}:1) to see buttons on it.`)
  if (!input.logoImage && !input.logoText.trim()) return fail('Upload a logo, or give initials to show instead.')
  if (input.logoText.trim().length > 4) return fail('Logo initials are four letters at most.')
  if (input.logoImage && input.logoImage.length > 280000) return fail('That logo is too large. Use an image under 200 KB.')
  if (!FONTS[/** @type {keyof typeof FONTS} */ (input.font)]) return fail('Choose a font from the list.')
  if (!Number.isInteger(input.radius) || input.radius < 0 || input.radius > 28) return fail('Corners are between 0 and 28 px.')
  if (!['pill', 'rounded', 'square'].includes(input.buttonStyle)) return fail('Choose a button style.')
  saveWorkspace((w) => ({ ...w, branding: { ...input, logoText: input.logoText.trim().toUpperCase() } }), 'Branding updated')
  return { ok: true }
}

/**
 * Change the platform subdomain. The old address keeps redirecting for 30 days.
 *
 * @param {string} name
 * @returns {Result}
 */
export function setSubdomain(name) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const n = name.trim().toLowerCase()
  const problem = subdomainProblem(n)
  if (problem) return fail(problem)
  if (n === s.workspace.domains.subdomain) return fail('That’s the address already.')
  if (TAKEN_SUBDOMAINS.includes(n)) return fail(`${n}.aquasync.app is taken by another company.`)
  const old = platformHost(s)
  saveWorkspace((w) => ({ ...w, domains: { ...w.domains, subdomain: n } }), `Subdomain changed to ${n}.aquasync.app · ${old} redirects for 30 days`)
  return { ok: true }
}

/**
 * Add a custom domain. It goes live once its CNAME points at the platform
 * and a certificate is issued.
 *
 * @param {string} host
 * @returns {Result}
 */
export function addCustomDomain(host) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const h = host.trim().toLowerCase()
  const problem = hostProblem(h)
  if (problem) return fail(problem)
  if (s.workspace.domains.custom?.host === h) return fail('That domain is already added.')
  saveWorkspace((w) => ({ ...w, domains: { ...w.domains, custom: { host: h, status: 'pending_dns', addedAt: clockNow(), checkedAt: null, issuedAt: null, lastError: null } } }), `Custom domain ${h} added`)
  return { ok: true }
}

/**
 * Look the custom domain up now. With the CNAME in place a certificate is
 * requested and the domain goes live in a moment; otherwise the check says
 * exactly what it found.
 *
 * @returns {Result & { status?: string }}
 */
export function checkCustomDomain() {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const custom = s.workspace.domains.custom
  if (!custom) return fail('Add a domain first.')
  if (custom.status === 'active') return fail('The domain is already live.')
  const found = lookupHost(custom.host)
  const target = platformHost(s)
  const at = clockNow()
  const next =
    found?.type === 'CNAME' && found.value === target
      ? { ...custom, status: 'verifying', checkedAt: at, lastError: null }
      : found
        ? { ...custom, status: 'failed', checkedAt: at, lastError: `${custom.host} has an ${found.type} record pointing to ${found.value}. It needs a CNAME to ${target}.` }
        : { ...custom, status: 'pending_dns', checkedAt: at, lastError: 'No CNAME record found yet. DNS changes can take up to 48 hours to spread.' }
  commit((st) => ({
    ...st,
    workspace: { ...st.workspace, domains: { ...st.workspace.domains, custom: next } },
    settingsAudit: [...st.settingsAudit, entry(st, next.status === 'verifying' ? `${custom.host} verified · certificate requested` : `${custom.host} checked · ${next.lastError}`)],
  }))
  return { ok: true, status: next.status }
}

/** @returns {Result} */
export function removeCustomDomain() {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const custom = s.workspace.domains.custom
  if (!custom) return fail('There’s no custom domain.')
  saveWorkspace((w) => ({ ...w, domains: { ...w.domains, custom: null } }), `Custom domain ${custom.host} removed · the site is back on ${platformHost(s)}`)
  return { ok: true }
}

/**
 * Who booking emails come from. The address must be on the verified sending
 * domain, or mail would land in spam.
 *
 * @param {{ senderName: string, fromAddress: string, replyTo: string }} input
 * @returns {Result}
 */
export function saveEmailSettings({ senderName, fromAddress, replyTo }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
  if (senderName.trim().length < 2) return fail('Enter the name emails come from.')
  if (!EMAIL.test(fromAddress.trim()) || !EMAIL.test(replyTo.trim())) return fail('Enter full email addresses.')
  const domain = s.workspace.email.fromAddress.split('@')[1]
  if (fromAddress.trim().toLowerCase().split('@')[1] !== domain) return fail(`Emails can only come from an address at ${domain} — the domain whose records are verified.`)
  saveWorkspace((w) => ({ ...w, email: { ...w.email, senderName: senderName.trim(), fromAddress: fromAddress.trim().toLowerCase(), replyTo: replyTo.trim().toLowerCase() } }), 'Email sender updated')
  return { ok: true }
}

/**
 * Reword an email's subject and opening paragraph. The booking details, price
 * and links are always added below it.
 *
 * @param {string} key
 * @param {{ subject: string, intro: string }} input
 * @returns {Result}
 */
export function saveEmailOverride(key, { subject, intro }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const t = EMAIL_TEMPLATES[/** @type {keyof typeof EMAIL_TEMPLATES} */ (key)]
  if (!t) return fail('That email doesn’t exist.')
  if (subject.trim().length < 3 || subject.trim().length > 120) return fail('A subject is 3–120 characters.')
  if (intro.trim().length < 10) return fail('Write the opening paragraph.')
  const unknown = [...`${subject} ${intro}`.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]).filter((k) => !EMAIL_PLACEHOLDERS.includes(k))
  if (unknown.length) return fail(`{{${unknown[0]}}} isn’t something the email can fill in.`)
  const at = clockNow()
  commit((st) => ({
    ...st,
    emailOverrides: [...st.emailOverrides.filter((o) => o.key !== key), { key, subject: subject.trim(), intro: intro.trim(), updatedAt: at, updatedBy: actorName(st) }],
    settingsAudit: [...st.settingsAudit, entry(st, `${t.label} email reworded`)],
  }))
  return { ok: true }
}

/**
 * Put an email back to the platform's wording.
 *
 * @param {string} key
 * @returns {Result}
 */
export function resetEmailOverride(key) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  if (!s.emailOverrides.some((o) => o.key === key)) return fail('That email already uses the standard wording.')
  commit((st) => ({ ...st, emailOverrides: st.emailOverrides.filter((o) => o.key !== key), settingsAudit: [...st.settingsAudit, entry(st, `${EMAIL_TEMPLATES[/** @type {keyof typeof EMAIL_TEMPLATES} */ (key)].label} email back to the standard wording`)] }))
  return { ok: true }
}

/**
 * The letterhead every document and email carries (Screen 31).
 *
 * @param {{ legalName: string, address: string, phone: string, email: string, website: string, footer: string }} input
 * @returns {Result}
 */
export function saveLetterhead(input) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  if (input.legalName.trim().length < 2) return fail('Enter the company’s legal name — it goes on every contract.')
  if (input.address.trim().length < 8) return fail('Enter the registered address.')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) return fail('Enter the email address guests can write to.')
  const clean = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v.trim()]))
  saveWorkspace((w) => ({ ...w, letterhead: /** @type {any} */ (clean) }), 'Letterhead updated · documents and emails use it from now on')
  return { ok: true }
}

/* ---------------------------------------------------------------------------
   Staff & roles, API keys
--------------------------------------------------------------------------- */

/**
 * @param {State} s
 * @param {string[]} fleetIds
 */
function fleetsProblem(s, fleetIds) {
  if (!fleetIds.length) return 'Choose the fleets they work with, or every fleet.'
  if (fleetIds.includes('*')) return null
  if (fleetIds.some((id) => !s.fleets.some((f) => f.id === id))) return 'Choose fleets from the list.'
  return null
}

/**
 * Invite someone to the console. They get an email with a link valid for
 * seven days; MFA is set up on first sign-in (mandatory for an owner).
 *
 * @param {{ name: string, email: string, role: string, fleetIds: string[] }} input
 * @returns {Result}
 */
export function inviteStaff({ name, email, role, fleetIds }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const address = email.trim().toLowerCase()
  if (name.trim().length < 2) return fail('Enter their name.')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) return fail('Enter their work email.')
  if (s.staff.some((u) => u.email?.toLowerCase() === address && u.status !== 'deactivated')) return fail(`${address} already has a sign-in.`)
  if (!ROLES.includes(role)) return fail('Choose a role.')
  const problem = fleetsProblem(s, fleetIds)
  if (problem) return fail(problem)
  if (role === 'Owner admin' && !fleetIds.includes('*')) return fail('An owner sees every fleet.')
  const at = clockNow()
  commit((st) => ({
    ...st,
    staff: [...st.staff, { id: newId('u'), name: name.trim(), email: address, role, fleetIds: fleetIds.includes('*') ? ['*'] : fleetIds, status: 'invited', mfa: false, invitedAt: at, invitedBy: actorName(st), lastActiveAt: null }],
    settingsAudit: [...st.settingsAudit, entry(st, `${name.trim()} invited as ${role}`)],
  }))
  return { ok: true }
}

/**
 * @param {string} id
 * @returns {Result}
 */
export function resendInvite(id) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const u = s.staff.find((x) => x.id === id)
  if (!u || u.status !== 'invited') return fail('They’ve already accepted.')
  const at = clockNow()
  commit((st) => ({ ...st, staff: st.staff.map((x) => (x.id === id ? { ...x, invitedAt: at } : x)), settingsAudit: [...st.settingsAudit, entry(st, `Invitation re-sent to ${u.email}`)] }))
  return { ok: true }
}

/**
 * Change someone's role or the fleets they see. Nobody changes their own
 * role, and the last active owner stays an owner.
 *
 * @param {string} id
 * @param {{ role: string, fleetIds: string[] }} input
 * @returns {Result}
 */
export function updateStaff(id, { role, fleetIds }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const u = s.staff.find((x) => x.id === id)
  if (!u) return fail('They’re no longer on the team.')
  if (!ROLES.includes(role)) return fail('Choose a role.')
  const problem = fleetsProblem(s, fleetIds)
  if (problem) return fail(problem)
  if (id === s.session.userId && role !== u.role) return fail('You can’t change your own role. Ask another owner.')
  const owners = s.staff.filter((x) => x.role === 'Owner admin' && x.status === 'active')
  if (u.role === 'Owner admin' && role !== 'Owner admin' && owners.length === 1) return fail('There has to be at least one owner. Make someone else owner first.')
  if (role === 'Owner admin' && !fleetIds.includes('*')) return fail('An owner sees every fleet.')
  const next = fleetIds.includes('*') ? ['*'] : fleetIds
  if (u.role === role && JSON.stringify(u.fleetIds) === JSON.stringify(next)) return fail('Nothing has changed.')
  commit((st) => ({
    ...st,
    staff: st.staff.map((x) => (x.id === id ? { ...x, role, fleetIds: next } : x)),
    settingsAudit: [...st.settingsAudit, entry(st, `${u.name} · ${u.role !== role ? `now ${role}` : 'fleets changed'}${next.includes('*') ? ' · every fleet' : ` · ${next.map((f) => st.fleets.find((x) => x.id === f)?.name ?? f).join(', ')}`}`)],
  }))
  return { ok: true }
}

/**
 * Turn someone's sign-in off, or back on. History keeps their name.
 *
 * @param {string} id
 * @param {'active' | 'deactivated'} status
 * @returns {Result}
 */
export function setStaffStatus(id, status) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const u = s.staff.find((x) => x.id === id)
  if (!u) return fail('They’re no longer on the team.')
  if (id === s.session.userId) return fail('You can’t turn off your own sign-in.')
  if (status === 'deactivated' && u.role === 'Owner admin' && s.staff.filter((x) => x.role === 'Owner admin' && x.status === 'active').length === 1) return fail('There has to be at least one owner.')
  if (u.status === status) return fail('Nothing has changed.')
  commit((st) => ({ ...st, staff: st.staff.map((x) => (x.id === id ? { ...x, status } : x)), settingsAudit: [...st.settingsAudit, entry(st, `${u.name}’s sign-in ${status === 'deactivated' ? 'turned off' : 'turned back on'}`)] }))
  return { ok: true }
}

/**
 * Create an API key. The key is shown once, here; only its prefix is kept.
 *
 * @param {{ name: string, scopes: string[] }} input
 * @returns {Result & { key?: string }}
 */
export function createApiKey({ name, scopes }) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  if (name.trim().length < 3) return fail('Name the key after what uses it.')
  if (!scopes.includes('read')) return fail('Every key can at least read.')
  const alphabet = 'abcdefghijkmnopqrstuvwxyz23456789'
  const bytes = new Uint8Array(28)
  globalThis.crypto.getRandomValues(bytes)
  const key = `aq_live_${[...bytes].map((b) => alphabet[b % alphabet.length]).join('')}`
  commit((st) => ({
    ...st,
    apiKeys: [...st.apiKeys, { id: newId('key'), name: name.trim(), prefix: key.slice(0, 12), scopes: scopes.includes('write') ? ['read', 'write'] : ['read'], createdAt: clockNow(), createdBy: actorName(st), lastUsedAt: null, revokedAt: null }],
    settingsAudit: [...st.settingsAudit, entry(st, `API key “${name.trim()}” created · ${scopes.includes('write') ? 'read and write' : 'read only'}`)],
  }))
  return { ok: true, key }
}

/**
 * Revoke a key. Anything using it stops working at once.
 *
 * @param {string} id
 * @returns {Result}
 */
export function revokeApiKey(id) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const k = s.apiKeys.find((x) => x.id === id)
  if (!k || k.revokedAt) return fail('That key is already revoked.')
  commit((st) => ({ ...st, apiKeys: st.apiKeys.map((x) => (x.id === id ? { ...x, revokedAt: clockNow() } : x)), settingsAudit: [...st.settingsAudit, entry(st, `API key “${k.name}” revoked`)] }))
  return { ok: true }
}

/**
 * Switch a module the plan includes on or off. Nothing it recorded is
 * deleted; switching it back on brings everything back.
 *
 * @param {string} key
 * @param {boolean} on
 * @returns {Result}
 */
export function setModule(key, on) {
  const s = getState()
  const no = ownerOnly(s)
  if (no) return no
  const m = MODULES[/** @type {keyof typeof MODULES} */ (key)]
  if (!m) return fail('That module doesn’t exist.')
  if (!m.onPlan) return fail(`${m.label} isn’t on the ${s.workspace.plan.name} plan.`)
  if ((s.workspace.modules[/** @type {keyof typeof s.workspace.modules} */ (key)] !== false) === on) return fail('Nothing has changed.')
  saveWorkspace((w) => ({ ...w, modules: { ...w.modules, [key]: on } }), `${m.label} switched ${on ? 'on' : 'off'}`)
  return { ok: true }
}
