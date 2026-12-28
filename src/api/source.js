/**
 * Where the console's records come from.
 *
 * With a company id in .env.local the console is connected to the Booking
 * Engine API. The modules that have moved to it load the tenant's records
 * from it; every other module starts empty — a new tenant's console — so
 * nothing from the sample workspace is passed off as real. Company settings,
 * staff and sign-in stay sample: the API has no endpoints for them yet.
 *
 * Without a company id the whole console runs on the sample workspace, which
 * is what the e2e suites drive.
 */

/** The tenant: a real `companies.id` from the API's database, sent as X-Company-Id. */
export const COMPANY_ID = import.meta.env.VITE_COMPANY_ID?.trim() ?? ''

export const CONNECTED = Boolean(COMPANY_ID)

/** The modules that read and write the API when connected, and what each is called on screen. */
export const LIVE_MODULES = {
  fleetSetup: 'Fleet setup',
  yachts: 'Yachts',
  resources: 'Resources',
  tourTypes: 'Tour types',
  addOns: 'Add-ons',
  policies: 'Policies',
  seasons: 'Seasons',
  offerings: 'Offerings',
  rateCards: 'Rate cards',
  charges: 'Fees & taxes',
  discounts: 'Discounts',
  departures: 'Departures',
  schedules: 'Schedules',
  maintenance: 'Maintenance & blackouts',
  documents: 'Documents',
  crew: 'Crew',
  crewRules: 'Crew requirements',
  customers: 'Customers',
  sales: 'Enquiries',
  bookings: 'Bookings',
  quotes: 'Quotes',
  widgets: 'Booking widgets',
}

/**
 * Whether the console holds the tenant's real records for a module: always
 * on the sample workspace, and when connected only once the module has moved.
 * A count of bookings is only worth showing if this says yes for `bookings`.
 *
 * @param {string} module
 */
export const hasRealData = (module) => !CONNECTED || module in LIVE_MODULES

/**
 * What the console can do that the API has no place to keep yet. On the
 * sample workspace these work as they always have; connected, the console
 * hides them rather than offer an edit that wouldn't be saved.
 */
const NOT_IN_THE_API = new Set([
  // A yacht's maintenance / offline / seasonal layup statuses, and the re-accommodation flags they raise.
  'outOfService',
  // Setup and breakdown minutes per yacht — the API keeps turnaround only.
  'yachtBuffers',
  // A yacht's change history.
  'yachtHistory',
  // A yacht's description and guest guidelines for the booking widget — the API's specification has neither.
  'yachtGuestInfo',
  // A photo's category.
  'photoCategories',
  // A photo's caption and alt text, and choosing the hero. The API keeps a gallery's order, and its first photo is the cover (December 2026).
  'photoDetails',
  // A certificate's number and who issued it, on a yacht or a crew member (gone in December 2026).
  'certificateNumbers',
  // A yacht category's slug, hull, propulsion, order and icon — the API keeps its name (December 2026).
  'categoryDetails',
  // An amenity's group and icon — the API keeps its name and whether guests can filter by it (December 2026).
  'amenityDetails',
  // A fleet's short code (gone in December 2026).
  'fleetCodes',
  // A resource's unit, turnaround, note and units out of service.
  'resourceDetails',
  // A tour type's default capacity: an offering states its own, else the yacht's limit applies (December 2026).
  'defaultCapacity',
  // How long before departure online sales of a tour type close (the cutoff and minimum lead time went in December 2026).
  'minimumNotice',
  // Breakdown minutes on a tour type — the API keeps setup and turnaround (December 2026).
  'tourTypeBreakdown',
  // How a tour type is priced — basis, default rate, minimum billed, a variant's price change. The API prices on rate cards.
  'tourTypePricing',
  // A damage hold taken at check-in.
  'damageHold',
  // A tour type's one-line summary and itinerary — the API keeps its description.
  'tourTypeContent',
  // Booking questions.
  'bookingQuestions',
  // Saving which documents a tour type asks for with its Experience tab — connected, each is linked in Documents.
  'tourTypeDocuments',
  // Selling a tour type by staff quote only.
  'onlineBooking',
  // The weather policy library. Connected, a cancellation policy says what weather cancellations get.
  'weatherPolicies',
  // A minimum age and safety notes.
  'guestRules',
  // Pausing a tour type — the API has draft, published and archived.
  'pausedTourTypes',
  // Reasons and history on tour types.
  'catalogHistory',
  // A policy's earlier versions, change notes and history, and its line for staff.
  'policyHistory',
  // A cancellation step that starts part of a day before departure — the API's ladder is in whole days (December 2026).
  'cancellationHours',
  // Free moves before departure and the rebooking fee.
  'rebookTerms',
  // Deposit instalments between the deposit and the balance.
  'depositStages',
  // A season with more than one date range, a note or a chosen colour.
  'seasonDetails',
  // Resources counted per guest, and units per add-on.
  'resourceScaling',
  // An offering's own rate, description, photos, crew, resources and pause. (Deleting a draft is connected: DELETE /admin/offerings/{id}.)
  'offeringExtras',
  // A yearly (month-and-day) operating season — the API's runs between two dates.
  'recurringSeason',
  // A rate card's versions, note and history. The API's cards stand alone; a new one is a copy.
  'cardVersions',
  // A rate-card rule that moves the base rate by a percentage — the API's rules set a price.
  'rateAdjustments',
  // Clearing one of a rate-card rule's conditions once it's saved — the API keeps a value once set. A rule on a draft card can be deleted (November 2026).
  'clearRuleConditions',
  // A fee shown as a surcharge, or only on private or shared trips; a fee or discount on several items.
  'chargeDetails',
  // Notes, reasons and history on fees, taxes and discounts.
  'chargeHistory',
  // A discount limited to some days or to bookings made far enough ahead, or to some offerings.
  'discountConditions',
  // A charter window — a named departure drawn around an enquiry. The API keeps no name on a departure.
  'charterWindows',
  // A departure's note for staff, and its history with the reasons it was closed or cancelled.
  'slotHistory',
  // A schedule's history and the reasons it was paused. The API keeps its runs; a saved schedule can be edited there (November 2026), but not its variant or whether it starts at a set time or before sunset.
  'scheduleHistory',
  // A maintenance window's kind of work, vendor, whether it blocks bookings, and the window once it's called off. The API's is a blackout of kind `maintenance` (December 2026).
  'maintenanceDetails',
  // A blackout's own name beside its reason, the reason it was lifted, and changing which yachts it covers. Its days and reason can change (PATCH, November 2026).
  'blackoutDetails',
  // A document written in sections, with minor and major versions and change notes.
  'documentSections',
  // A crew member's history, and the reasons kept when they leave the roster or a certificate is removed.
  'crewHistory',
  // A yacht that takes crew who aren't checked out on it — the API only ever offers its checked-out crew.
  'unqualifiedCrew',
  // A customer's tags, dated notes, consents, language and history — the API keeps one notes field and a company name.
  'customerProfile',
  // Privacy requests, erasure and the data export. Connected, a customer is archived or, if nothing refers to them, deleted.
  'customerPrivacy',
  // A booking's party by age and its named guests, each with a waiver. The API keeps a party size, and documents per booking.
  'guestList',
  // Marking a party as a no-show — the API's bookings end completed or cancelled.
  'noShow',
  // Sending a quote by email, editing one, and its versions. The API's quotes are priced once and stand until they expire.
  'quoteEditing',
  // Booking flows and the book buttons and embeds that point at them — the booking service has no place for flows yet.
  'bookingFlows',
  // In the API but not connected here yet (integration/PENDING.md): taking payments and refunds, and moving a booking.
  'payments',
  'reschedule',
])

/**
 * The largest file this deployment's API can take, in MB. The host can cap a
 * request below what the API itself allows: Vercel stops at 4.5 MB.
 */
const HOST_UPLOAD_MB = Number(import.meta.env.VITE_UPLOAD_MAX_MB) || Infinity

/** What to allow for a file the API takes up to `mb` of. @param {number} mb */
export const uploadLimit = (mb) => (CONNECTED ? Math.min(mb, HOST_UPLOAD_MB) : mb)

/** @param {string} feature */
export const canStore = (feature) => !CONNECTED || !NOT_IN_THE_API.has(feature)

/**
 * How each live module loads. Code-split, so the sample workspace never
 * downloads them. Each module loads, and fails, on its own.
 *
 * @type {Record<keyof typeof LIVE_MODULES, () => Promise<unknown>>}
 */
const LOADERS = {
  fleetSetup: () => import('./fleetSetup').then((m) => m.loadFleetSetup()),
  yachts: () => import('./yachts').then((m) => m.loadYachts()),
  resources: () => import('./resources').then((m) => m.loadResources()),
  tourTypes: () => import('./tourTypes').then((m) => m.loadTourTypes()),
  addOns: () => import('./addons').then((m) => m.loadAddOns()),
  policies: () => import('./policies').then((m) => m.loadPolicies()),
  seasons: () => import('./seasons').then((m) => m.loadSeasons()),
  offerings: () => import('./catalog').then((m) => m.loadOfferings()),
  rateCards: () => import('./rateCards').then((m) => m.loadRateCards()),
  charges: () => import('./charges').then((m) => m.loadCharges()),
  discounts: () => import('./charges').then((m) => m.loadDiscounts()),
  departures: () => import('./calendar').then((m) => m.loadDepartures()),
  schedules: () => import('./calendar').then((m) => m.loadSchedules()),
  maintenance: () => import('./fleet').then((m) => m.loadMaintenance()),
  documents: () => import('./documents').then((m) => m.loadDocuments()),
  crew: () => import('./crew').then((m) => m.loadCrew()),
  crewRules: () => import('./crewRules').then((m) => m.loadCrewRules()),
  customers: () => import('./customers').then((m) => m.loadCustomers()),
  sales: () => import('./sales').then((m) => m.loadEnquiries()),
  bookings: () => import('./bookingRecords').then((m) => m.loadBookings()),
  quotes: () => import('./bookingRecords').then((m) => m.loadQuotes()),
  widgets: () => import('./widgets').then((m) => m.loadWidgets()),
}

/** Modules whose records only read beside others' (`whenLoaded`), so those load with them. */
const READ_AGAINST = /** @type {Partial<Record<keyof typeof LIVE_MODULES, (keyof typeof LIVE_MODULES)[]>>} */ ({
  maintenance: ['yachts', 'fleetSetup'],
  documents: ['tourTypes'],
  crewRules: ['yachts', 'tourTypes', 'offerings'],
  bookings: ['yachts', 'offerings', 'customers'],
  quotes: ['yachts', 'offerings', 'customers', 'bookings', 'departures'],
})

/**
 * What each screen waits for before it draws — the modules its `ModuleLoad`
 * gate names — by path; the longest match wins. Only the order depends on
 * it: a screen missing here still gets its records, just with the rest.
 *
 * @type {[string, (keyof typeof LIVE_MODULES)[]][]}
 */
const SCREENS = [
  ['/', ['yachts', 'fleetSetup', 'bookings']],
  ['/calendar', ['departures', 'offerings', 'yachts', 'tourTypes', 'maintenance']],
  ['/calendar/templates', ['schedules', 'offerings', 'departures', 'yachts', 'tourTypes']],
  ['/fleet', ['yachts', 'fleetSetup', 'offerings', 'maintenance', 'crewRules', 'crew']],
  ['/fleet/maintenance', ['maintenance', 'yachts']],
  ['/fleet/setup', ['fleetSetup']],
  ['/experiences', ['tourTypes', 'addOns', 'policies', 'crewRules']],
  ['/add-ons', ['addOns']],
  ['/offerings', ['offerings', 'yachts', 'tourTypes', 'crewRules']],
  ['/items', ['offerings', 'yachts', 'tourTypes']],
  ['/embeds', ['widgets', 'offerings', 'yachts', 'tourTypes', 'fleetSetup']],
  ['/pricing', ['rateCards', 'offerings', 'tourTypes', 'seasons']],
  ['/pricing/seasons', ['seasons', 'rateCards']],
  ['/pricing/fees', ['charges', 'offerings', 'tourTypes']],
  ['/pricing/discounts', ['discounts', 'tourTypes']],
  ['/pricing/policies', ['policies']],
  ['/crew', ['crew', 'yachts', 'resources']],
  ['/documents', ['documents', 'tourTypes']],
  ['/bookings', ['bookings', 'quotes', 'customers', 'yachts', 'offerings', 'tourTypes', 'crewRules', 'crew']],
  ['/bookings/new', ['offerings', 'yachts', 'tourTypes', 'customers', 'departures', 'rateCards', 'charges', 'discounts', 'addOns', 'policies', 'crewRules', 'crew']],
  ['/customers', ['customers', 'bookings', 'quotes']],
  ['/sales', ['sales', 'offerings', 'yachts', 'tourTypes', 'departures']],
  // The service's reports read on their own; occupancy and quote conversion are worked out from these.
  ['/reports', ['yachts', 'bookings', 'maintenance', 'quotes', 'offerings', 'tourTypes']],
]

/** @param {string} pathname @returns {(keyof typeof LIVE_MODULES)[]} */
export function screenModules(pathname) {
  let best = SCREENS[0]
  for (const screen of SCREENS) {
    const [path] = screen
    if ((pathname === path || pathname.startsWith(`${path}/`)) && path.length > best[0].length) best = screen
  }
  return best[1]
}

/**
 * Load the live modules that haven't loaded yet. The console shell calls this
 * as it opens and again on every move to another screen, naming what that
 * screen waits for: those load at once, and the rest follow once they're in,
 * so the screen in front of the operator isn't queued behind the whole
 * console's. A module loads once — "Try again" (`retryFailed`) is the only
 * thing that loads one again.
 *
 * @param {(keyof typeof LIVE_MODULES)[]} [first]
 */
export async function loadConnected(first = []) {
  const { getState } = await import('./store')
  const waiting = (/** @type {keyof typeof LIVE_MODULES} */ m) => getState().sync[m]?.status === 'idle'
  const now = [...new Set(first.flatMap((m) => [...(READ_AGAINST[m] ?? []), m]))].filter(waiting)
  now.forEach((m) => LOADERS[m]())
  if (now.length) await whenLoaded(now)
  for (const m of /** @type {(keyof typeof LIVE_MODULES)[]} */ (Object.keys(LOADERS))) if (waiting(m)) LOADERS[m]()
}

/** "Try again": load the modules that failed — and only those — again. */
export async function retryFailed() {
  const { commit, getState } = await import('./store')
  const failed = /** @type {(keyof typeof LIVE_MODULES)[]} */ (Object.keys(LOADERS)).filter((m) => getState().sync[m]?.status === 'error')
  if (!failed.length) return
  // Back to waiting before any of them starts, so one read against another
  // (maintenance against yachts) waits for its retry rather than its failure.
  commit((s) => ({ ...s, sync: { ...s.sync, ...Object.fromEntries(failed.map((m) => [m, { status: 'idle', error: null }])) } }))
  failed.forEach((m) => LOADERS[m]())
}

/**
 * Wait until other live modules have loaded — for a module whose records only
 * read right beside theirs (maintenance windows need each yacht's time zone).
 * Resolves with the first one that failed, else null.
 *
 * @param {(keyof typeof LIVE_MODULES)[]} modules
 * @returns {Promise<string | null>}
 */
export async function whenLoaded(modules) {
  const { getState, subscribe } = await import('./store')
  const settled = () => {
    const s = getState()
    const states = modules.map((m) => s.sync[m]?.status)
    const failed = modules.find((m) => s.sync[m]?.status === 'error')
    if (failed) return LIVE_MODULES[failed]
    return states.every((x) => x === 'ready') ? '' : null
  }
  const now = settled()
  if (now !== null) return now || null
  return new Promise((resolve) => {
    const stop = subscribe(() => {
      const next = settled()
      if (next === null) return
      stop()
      resolve(next || null)
    })
  })
}

/**
 * Where a live module's load stands: always 'ready' on the sample workspace;
 * connected, 'loading' until its records are in, or 'error'.
 *
 * @param {{ sync: Record<string, { status: string } | undefined> }} s
 * @param {keyof typeof LIVE_MODULES} module
 * @returns {'ready' | 'loading' | 'error'}
 */
export function loadState(s, module) {
  if (!CONNECTED) return 'ready'
  const status = s.sync[module]?.status
  return status === 'ready' || status === 'error' ? status : 'loading'
}

/**
 * The first of a screen's modules that isn't ready — one that failed before
 * one still loading — for its `ModuleLoad`; null once all are in.
 *
 * @param {{ sync: Record<string, { status: string, error?: string | null } | undefined> }} s
 * @param {(keyof typeof LIVE_MODULES)[]} modules
 * @returns {{ state: 'loading' | 'error', error: string | null, label: string } | null}
 */
export function waitingOn(s, modules) {
  const states = modules.map((m) => ({ m, state: loadState(s, m) }))
  const hit = states.find((x) => x.state === 'error') ?? states.find((x) => x.state === 'loading')
  return hit ? { state: /** @type {'loading' | 'error'} */ (hit.state), error: s.sync[hit.m]?.error ?? null, label: LIVE_MODULES[hit.m] } : null
}
