# Frontend structure

Where things go, and why. Read this before adding a folder.

The platform is not one app — it is several role-based surfaces sharing one design
language (PRD §6). The folder spine exists so a component written for the first
screen lands somewhere the fifth screen can reuse it.

```
src/
├── router/        Route tree + permission-aware guards. Denied surfaces are
│                  hidden from nav, not greyed out (PRD §5.3, §14.4).
├── surfaces/      One folder per role-based application (PRD §6).
│   ├── admin/     Admin Console — the operator's workplace. 15 nav sections.
│   │   ├── layout/      The shell every console screen renders inside.
│   │   ├── dashboard/   One folder per section; `components/` inside it holds
│   │   │                the parts only that section uses.
│   │   └── daysheet/    Dock Mode — day sheet, check-in, manifest. Part of the
│   │                    console (PRD §6), tablet-first, with a sunlight mode.
│   ├── crew/      Crew app (`/crew-app`) — its own shell, phone-first,
│   │              offline-first: actions queue without signal and sync after.
│   ├── portal/    Customer "My Trips" (`/my-trips`) — magic-link, no
│   │              passwords, in the tenant's brand.
│   └── widget/    The booking widget (`/book`) — the guest's checkout,
│                  framed on the operator's site by `public/embed.js`;
│                  and `journey/`, a published widget's own page
│                  (`/book/{public key}`) on the Booking Engine's widget API.
├── ui/            Design-system primitives. Knows nothing about yachts.
├── components/    Shared domain components. Knows the domain, not the page.
├── domain/        Lifecycles, status maps, money, selectors. No JSX.
├── api/           HTTP client, endpoint modules, query keys.
├── hooks/         Cross-surface React hooks.
├── lib/           Generic utilities with no domain or React dependency.
├── styles/        Two-tier tokens: platform theme + tenant theme layer (PRD §20).
├── mocks/         Sample data in the API's shape. Swapped out per endpoint.
└── assets/        Static files imported by the build.
```

## The three-way split that keeps this honest

- **`ui/`** — a component that would make sense in a project that has nothing to
  do with boats. `Button`, `Card`, `Panel`, `Modal`, `Icon`, `Avatar`,
  `TextLink`, `RoundLink`.
- **`components/`** — a component that encodes a business rule from the SDD or
  PRD, used by more than one surface or section. `StatusBadge`, `BookingsTable`.
  `PriceBreakdown`, `PaymentScheduleTracker`, `PolicySummary`,
  `AuditTimeline`, `YachtPhoto`, `YachtThumb`, `YachtPreview`, `MediaEditor`,
  `CapacityIndicator`, `HoldCountdown`, `PreviewDiffPanel`.
- **`surfaces/<app>/<section>/components/`** — a component that exists for one
  screen. It moves up to `components/` the moment a second screen needs it, not
  in anticipation of one.

If a component needs to know what "balance overdue" means, it is not a `ui/`
component.

## Pages compose; they do not calculate

`domain/` owns the arithmetic. `DashboardPage` reads `dashboardSummary`,
`operationsTasks` and `revenueByYacht` and passes the results down — so the day
sheet and the reports screen can show the same figures without a second
implementation, and the maths is testable without rendering anything.

Yachts are resolved, not read raw. `domain/yachts.js` turns a stored record
into what screens use — the guest ceiling (lower of insured and certified),
the marina and zone inherited from its fleet, the category's name, setup /
breakdown / turnaround inherited from the company — and `lookup(state).yachts`
hands out only resolved yachts. A fleet stores links, not places:
`resolveFleet` (`domain/fleetSetup.js`) gives it its region's time zone and its
home marina's sunset point (else the region's). A yacht can have a region and
home marina of its own, else its fleet's, and `resolveYacht` gives it its zone
(own, else its region's, else the company's) and sunset point the same way.
Yachts and experiences point at categories by id. Regions, marinas, fleets,
categories and amenities are archived, never deleted — `choosable` is what a
picker offers. A yacht's certificates keep their history: a renewal is a new
certificate, and `currentCertificate` / `certificateKinds` say which one
counts. `domain/fleet.js` answers the questions that need bookings too: what a
status change or a window touches, and whether a re-accommodation flag's cause
has gone.

Offerings resolve the same way. `domain/offerings.js` walks every attribute
down the chain the PRD fixes (§4 Principle 3) — offering, then tour type, then
company default, hard-capped at the yacht's guest ceiling — and keeps where
each value came from, because the screen has to say so. `lookup(state)`
carries the resolved offerings too, so pricing, availability, crew slots and
the booking forms all read one answer. Tour type rules that don't need
bookings live in `domain/experiences.js`; anything that does (eligibility,
activation readiness, matrix cells) in `domain/catalog.js`. The add-on
catalog's rules are `domain/addons.js`; an add-on offered on a tour type can
carry its own price, cap and notice there, and `permittedAddons` gives the
effective terms every booking surface reads. Tour type actions are
`api/tourTypes.js`; `api/catalog.js` keeps the offerings.

Slots split the same way. `domain/slots.js` says what a departure or a
schedule template means on its own — its capacity and price down the chain,
the weekly pattern, a sunset-anchored start (`domain/sun.js`). Anything that
needs bookings and holds — a slot's confirmed / held / total seats and why it
can't be sold, a hull's day with its buffers, a template's dry run — lives in
`domain/calendar.js`. Seats are counted, never stored; a hold's expiry is the
one time-driven change, and the console shell sweeps it (`api/holds.js`).

Crew follows the same split. `domain/crew.js` holds the rules that need no
bookings — what each role must hold on a date, certificate status, rank on a
yacht, time away. `crewEligibility` in `domain/bookings.js` adds what does —
overlapping trips and daily hours — and every place that offers, proposes,
suggests or checks feasibility calls it, so the board, a booking's crew tab,
the confirmation step and availability can't disagree. Screen rows live in
`domain/crewViews.js`. Resources work alike: `domain/resources.js` finds what a
trip needs and what other live bookings hold in its window; bookings keep
their allocation (`booking.resources`).

The dock reads the same records. `domain/daySheet.js` groups a date's
bookings into departures (every party on a shared trip under one, crewed by
whichever booking the crew was assigned through), and says for each party
what still blocks check-in — the trip isn't today, something unsigned, a
balance, crew not confirmed or no longer eligible, a damage hold not
authorized, nobody ticked as here. The day sheet's badge, the check-in page's
"Check-in is blocked: …" sentence and `checkIn` in `api/dock.js` all read that
one list, so the screen can't say ready while the action refuses. The same
module builds the manifest. Signing on the tablet, taking the balance and the
hold, departure and return are `api/dock.js`; a booking keeps its dock record
(`checkIn`, `damageHold`, `departedAt`, `returnedAt`).

The crew app reads the same records as the console, for one person.
`domain/crewApp.js` builds a crew member's day, offers (and why a withdrawn
one went), schedule, certificate alerts and the weather call; `api/crewApp.js`
holds their actions — answer an offer, mark the boat away and back, edit their
own details — each in their name. `crewAct` runs an action at once or, with no
signal, queues it (`crewQueue`); `syncQueue` replays the queue through the same
checks, logging what no longer applied (`crewSyncLog`). The captain's away and
back call `markDeparted` / `markReturned` in `api/dock.js`, the same functions
the dock uses; a reported damage keeps the hold authorized for `settleHold`.
The app reads the whole workspace, not the console's fleet-scoped view.

My Trips works the same way for a customer. `domain/portal.js` reads their
trips, next steps, documents, the damage hold and the refund preview in plain
words; `api/portal.js` holds their actions, each checked to be on a booking of
theirs. Where a staff action already does the job — cancelling, accepting a
quote, saving their details, logging a privacy request — the portal calls it
inside `actingAs(name, fn)` (`api/audit.js`), so every audit line names the
customer instead of the staff member last signed in. Sign-in links, the
session and the emails the platform would send live in `portalLinks`,
`portalSession` and `mailbox`. A guest's request to move a trip is
`booking.requests`; rebooking answers it, or staff reply with
`answerRequest`. `brandStyle` in `surfaces/portal/usePortal.js` turns the
tenant's branding into theme-token overrides, so shared components render in
their brand unchanged.

Customers are derived the same way. `domain/customers.js` reads a customer's
lifecycle, trip counts and lifetime value off their bookings, keeps consent as
a history (the latest record per kind holds), and plans an erasure before it
runs. A booking keeps a contact snapshot of its lead guest (`booking.contact`,
read through `contactOf`), which the dock and the manifest use — so editing a
profile changes only the bookings still ahead.

Money after the sale lives in `domain/payments.js`. A payment record is an
attempt with a state; `isCaptured` (in `domain/bookings.js`) is the only way
one counts toward `amountCaptured`. The ledger, the overdue queue, the sweep
plan, dispute evidence and reconciliation are all derived; the gateway's own
records (payouts, disputes, orphaned payments) are stored. `expectedPayouts`
is pure, so the seed builds the gateway's payouts from the same arithmetic
reconciliation checks against.

Documents version the same way prices do. `domain/documents.js` resolves a
booking's documents by the versions it recorded (`booking.documentVersions`,
`guest.waiverVersion`), fills placeholders, and fingerprints a version's
text; `components/DocumentSheet.jsx` is the one rendering of a document —
template preview, signed copy and the dock tablet all use it.

Events aren't emitted by actions. `commit` in `api/store.js` hands the state
before and after to `deriveEvents` (`domain/events.js`), which names what
happened — a booking confirmed, a payment captured, a waiver signed — and the
events and their pending deliveries land in the same commit (the outbox). The
console shell runs the workers a server would: the hold sweep, the webhook
dispatcher (`api/dispatch.js`) and the gateway settling refunds
(`api/gateway.js`). `mocks/endpoints.js` stands in for the internet.

Settings are read where they apply, not copied. `useWorkspace` hands every
screen `scopedState(state)` (`domain/settings.js`), so fleet scoping can't be
forgotten by a screen; actions in `api/` read the whole state and validate
ids. Modules gate navigation through `canAccess` / `navForRole`, and the
flows they own check `workspace.modules`.

Prices have one pipeline. `domain/rates.js` holds seasons and rate cards and
finds a departure's rate (the slot's own price, else the most specific rule
on the card in force, else the base rate); `domain/charges.js` says which fee,
tax and discount rules apply (fees and taxes have date windows, taxes a scope)
and what a credit has left; `domain/pricing.js`
only does the arithmetic into fixed-order lines; `domain/quote.js` runs the
three in order. Every surface that shows a price calls `quoteTrip` (through
`priceTrip` in `api/bookings.js`), so a preview can't disagree with checkout.
A booking keeps its lines, the rate's source (`price.rate`) and its terms —
the three library policies copied at confirmation (`domain/policy.js`) — and
nothing in the library is ever re-read for it. Pricing selectors that need
bookings live in `domain/pricingViews.js`.

Money never becomes a float. It stays `{ amount_cents, currency }` from the mock
layer to the component (SDD §8.1), and `domain/money.js` does the arithmetic and
the formatting.

Online booking reads the catalog. `domain/embeds.js` treats each offering as
an item — what a guest books online — with no price, length or guest limit of
its own: they come down the offering chain, so a card on someone's website
can't advertise a price checkout won't charge. An item's title and description
are its offering's headline and description, saved through `saveOffering`;
`isOnline` is the widget's own rule (`onlineCatalog`). Booking flows
(`bookingFlows`, the first being the default) are ordered blocks — an item,
another flow opened as a page, a link out — and `nestableFlows` never offers
one that would lead back. `api/flows.js` changes them on the sample workspace
only: the booking service has nowhere to keep a flow yet
(`canStore('bookingFlows')`), so connected the flow screens say so. The
console's previews of a flow — as guests see it (`FlowPageView`) and the
booking popup — read departures through the widget's `departuresOn` and price
through `priceTrip`, so they can't offer what checkout would refuse.

Book buttons and embeds are **widgets** (`domain/widgets.js`, the Booking
Engine's `/v2/admin/widgets`): a book button, an item grid or a calendar,
showing every offering on sale or a chosen few, in the operator's branding. A
widget is a draft until it's published, and only then answers the public API
under its public key, which is all the embed code carries:
`<script src=".../embed.js" data-widget="wgt_…">`. `embedCode` writes it for
`bookingHost` (the custom domain once it's live, else the platform address).
`public/embed.js` reads the widget when the page loads, so a saved change shows
on every website at once. The guest's way through a widget is
`surfaces/widget/journey/`, at `/book/{public key}`: region, experience
category, offering, date and departure, guests and extras with a live quote,
the cart, their details, the checkout's check and its agreements, then the
request to book — every trip booked on hold, nothing paid online — and the
order (`OrderSteps.jsx`; `order.js` reads it). The guest's own order page is
`/book/{public key}/order?token=…` (`OrderPage.jsx`, `X-Order-Token`).
It talks to `widgetApi(key)`: connected, the public API with no tenant header
(`api/widgetPublic.js`); otherwise `journey/sampleApi.js`, which answers in the
API's own shapes from the sample workspace, so one journey serves both modes.
`lib/qr.js` draws QR codes with no library.

## Bookings open over the page

Anywhere outside the bookings section — the calendar, the crew board, a
report, the dashboard — a booking opens **over the page** rather than taking
the operator away from it: the quick view, the whole booking (alerts, tabs,
actions, dialogs) in a large dialog, with "Open full page" at the top right.
Link to a booking with `BookingLink` (`components/BookingLink.jsx`, `tab` to
land on one), or call `useBookingQuickView().open(id, tab)` from a row's click
— never a bare `<Link to="/bookings/…">`. It is held in the address
(`?booking=AQ-1054&bookingTab=payments`, like the calendar's `?slot=`), so back
closes it and a link to it can be shared; Ctrl/⌘-click still opens the page.
The page and the quick view render one body (`bookings/detail/BookingBody.jsx`);
a link to the booking's own tab inside it uses `useTabLink`, so in the quick
view it switches the tab in place.

Dialogs stack: one opened inside another sits on top, and the toast is drawn
inside whichever dialog is on top (`ui/modalStack.js`) — a modal makes the rest
of the page inert, so a toast left under it would be neither seen nor heard.
The calendar blocks a hull from the day it's looking at with the same dialogs
as Fleet · Maintenance & blackouts (`fleet/maintenance/MaintenanceDialogs.jsx`).

## Things the PRD makes non-negotiable

- **One price-breakdown component**, rendering quote, checkout, portal, receipt
  and refund preview (PRD §8.2 Screen 5, §28). Do not fork it per surface.
- **One status badge system** covering every lifecycle in PRD §7.3, identical
  across all surfaces and emails. Never colour alone — `StatusBadge` always
  prints the status in words.
- **One payment-schedule tracker**, reused in portal, admin and check-in (§13.10).
- Every override input shows its inherited value and source (§4 Principle 3).
  The yacht guest ceiling has no override affordance anywhere (§4 Principle 4).
- Every date-time displays its timezone explicitly (§7.6).

## Performance contract

The console is measured, not assumed. Current numbers on the dashboard, taken on
Lighthouse's mobile profile (Slow 4G, 4× CPU throttle):

| | Desktop | Mobile, throttled |
| --- | --- | --- |
| LCP | ~0.80 s | ~2.2–2.3 s |
| CLS | 0.000 | 0.000 |
| Transfer | ~195 KB | ~220 KB |

Rules that keep it there:

- **Fonts are self-hosted, variable, latin-subset and preloaded** (62 KB for both
  families). Measured against no-preload: the preload buys CLS 0.000 for ~35 ms
  of LCP, which is inside the noise.
- **Images ship as AVIF with a WebP fallback**, at 1× and 2× only, with `sizes`
  matching the real CSS box. The dashboard hero went from a 1.5 MB JPEG to a
  13 KB / 40 KB pair. Originals live in `projectDetails/Templates/assets/`.
- **The LCP element never animates.** Card entrance animations are staggered
  across the grid but skip the photo card — fading it in from zero opacity would
  delay LCP by the animation's full duration.
- **Icons are inline path data**, not a font or a sprite. See `ui/Icon.jsx`.
- **Routes are declarative, not a data router.** The loader/action machinery is
  ~16 KB gzipped of unused code.
- **New sections load with `React.lazy`.** The dashboard is bundled with the
  shell because it is the landing route; nothing else should be. Code the
  shell itself runs (the hold sweep in `api/holds.js`, the role preview in
  `api/session.js`) goes in a module of its own, so it doesn't drag a
  section's code into the entry bundle — the role preview living in
  `api/bookings.js` once cost the entry 27 KB.
- **`Intl` is the slowest thing the console calls.** `domain/time.js` asks it
  for a zone's offset once per zone per day and reuses it (per quarter hour on
  a daylight-saving switch day), so resolving the calendar's hundreds of
  departures is arithmetic, not formatting. Checked against `Intl` across nine
  zones and two years of switches.

## Adding a surface

`surfaces/<name>/` gets its own layout and nav. Sections live at
`surfaces/<name>/<section>/`.

One surface is deliberately absent: the **hosted booking site** (server-rendered
and SEO-indexable), which doesn't fit a client-rendered Vite SPA and becomes a
separate build target when we reach it.

The **booking widget** lives here, at `/book`, because the sample workspace is one
page's memory: only in the same app can a widget booking reach My Trips and the
console. The PRD's <40 KB, shadow-DOM budget is met by `public/embed.js` — the
script an operator pastes, which draws its launcher in a shadow root the host
page's CSS can't reach and frames `/book?embed=1`; the frame posts its height so
it never scrolls inside their page. `surfaces/widget/` imports nothing from the
console, so it can become its own Vite entry when it ships. Its rules are the
console's own, asked in the customer's voice: `surfaces/widget/checkout.js`
reads the online catalog, the bookable days and departures (`checkAvailability`
with `online: true`, which words every refusal for a guest) and prices the trip
through `priceTrip`; `api/checkout.js` holds a departure (`placeHold`, the
company's hold time), books and takes the deposit against the hold
(`completeCheckout`) or saves the trip as a quote (`emailQuote`), checking
everything again as a server would. A guest's own hold doesn't count against
them (`ignoreHolds`). Payment is held to the total the guest agreed to when they
reserved, so a price that moved comes back as `PRICE_CHANGED` with both totals;
a lapsed hold is `HOLD_EXPIRED`, a declined card `CARD_DECLINED` (the hold is
kept).

## Data flow

`mocks/workspace.js` seeds records in the API's shape. `api/store.js` holds them
and `api/<resource>.js` mutates them through actions shaped like the endpoints
that will replace them — each returns `{ ok }` or `{ ok: false, error }` with a
sentence fit to show, and writes an audit entry. Components read with
`useWorkspace()` (React's `useSyncExternalStore`, no library) and derive what they
show through `domain/` selectors. Nothing derived — payment state, readiness,
quote expiry — is ever stored.

The real API (the Booking Engine, FastAPI) replaces the store one module at a
time. `api/source.js` decides where records come from: with `VITE_COMPANY_ID`
set the console is **connected** — the store starts with the sample's settings,
staff and sign-in but none of its records, the shell loads the modules that
have moved (`loadConnected`, code-split — the open screen's first, from
`SCREENS`, then the rest; "Try again" reloads only what failed), and
`hasRealData(module)` tells a screen whether a count is worth showing.
`api/http.js` sends at most six requests at once and starts each one's
timeout when it is sent, so a burst queues in the console rather than timing
out behind the service. Without it — and always under
`npm run dev:sample`, which the e2e suites use — everything is the sample
workspace. A moved module keeps one action per operation: it checks the API's
rules first (in `domain/`), then saves to the API when connected or to the
store when not, and keeps the record the API sends back (`api/fleetSetup.js`,
`api/yachts.js`, `api/resources.js` and `api/tourTypes.js` are the pattern; an
action that takes several calls and fails partway says what saved, reads the
record back and returns `discard: true`). A photo gallery — a yacht's, a tour
type's — saves through `api/gallery.js`. Live so far: fleet setup (with pickup
points), yachts, resources, tour types, add-ons, policies, seasons,
offerings, rate cards, fees & taxes, discounts, departures and schedules
(`api/calendar.js`), maintenance windows, blackouts and the service log
(`api/fleet.js`), documents (`api/documents.js`), the crew roster — people,
certificates, the yachts they're checked out on, time away — (`api/crew.js`)
crew requirements (`api/crewRules.js`, hung on each yacht, tour type and
offering and saved line by line), customers (the end of `api/customers.js`),
and bookings and quotes. Those two are read into the console's booking records
by `api/bookingRecords.js` — a booking's id is its reference (`BK-1004`), the
UUID is `api.id`; a quote, which has no reference, is `Q-` and the start of its
UUID — and changed by `api/liveBookings.js`. Its actions are separate from the
sample workspace's in `api/bookings.js`, which stay synchronous for My Trips.
The list leaves out price lines, so a booking's lines, timeline, documents and
crew are read when it's opened (`hydrateBooking`); a trip ahead has its
documents and crew read with the list, for the readiness checks (`LIVE_MODULES`;
`api/addons.js`, `api/policies.js`, `api/seasons.js`, `api/catalog.js` for
offerings, `api/rateCards.js`, `api/charges.js`). A module whose records only
read beside another's waits for it with `whenLoaded` (maintenance needs each
yacht's time zone, documents the tour types). A departure the API holds
carries its seats, bookings and blocks in `slot.api` (`apiOf` in
`domain/calendar.js`), since the API has no way to list holds; whether it
can be sold is asked of the API itself (`ExplainPanel`), and offering detail
shows the offering as the public booking site sees it (`OnlinePanel`). Where
the API has no place for something the console does — a yacht's out-of-service
statuses, setup and breakdown minutes, crew requirements, history, photo
categories, a resource's unit and units out of service, a tour type's pricing
basis, questions, documents and pausing, the weather library, policy history,
deposit instalments, a season's extra ranges, charter windows, notes and
reasons on departures, a crew member's history and reasons, editing a saved schedule, a window's vendor, a
blackout's own name, documents in sections, a customer's tags, consents and
privacy requests, named guests and their waivers, no-shows, sending or editing
a quote — and, until they're connected, taking payments and moving a booking —
`canStore(feature)` is false
when connected and the screen leaves it out rather than save it nowhere (the
list, with why, is in `api/source.js`). Where the two models differ, the
connected one is read into the console's: a season's priority gives its layer
(above 0 is a special period), a cancellation policy's weather treatment gives
the weather terms (`weatherFromTreatment`), and a tour type's cutoff and
minimum lead time are one minimum notice, the stricter. Pricing follows the
API's model when `apiPricing()` (`domain/rates.js`) is true — connected, where
cards have no versions: a card is picked by the booking date, its rules set
prices (a per-person rule can carry a minimum charge) rather than move a base
rate, offerings have no base rate of their own, and the most specific rule is
scored the API's way. A screen whose records are still loading, or failed to, shows
`ModuleLoad` (`components/`) instead of an empty list — `waitingOn(state,
modules)` in `api/source.js` says which. A section that works on bookings but
isn't connected yet — the day sheet, check-in, Payments, the crew app, My Trips
— is wrapped in `NotConnectedYet` (`components/`), which says so when connected
instead of showing real bookings with actions that would only change the screen
(`integration/PENDING.md` lists what each is waiting for). Calls go through one
client: `api/http.js`. It sends the
tenant (`X-Company-Id` from `VITE_COMPANY_ID`), the signed-in staff member on
writes (`X-Actor-Id`),
the crew member on the crew endpoints and an `Idempotency-Key` where the
caller passes one, and it turns every failure — the API's three error shapes,
a crashed handler's plain-text 500, no connection, a timeout — into the same
`{ ok: false, error }`, adding the API's `code` to branch on. So a screen
doesn't change when its module moves. Files the API serves behind the tenant
header load through `useApiFile` (`hooks/`), which shares one fetch per photo
across every place showing it (`api/files.js`) — a table with a yacht thumbnail
on each row costs a request per yacht, not per row; timestamps go through
`apiInstant` (`domain/time.js`). Sign-in and roles stay mock: the API has no
auth endpoint yet.

## Decisions on record

- **JavaScript, not TypeScript.** This departs from SDD §12.2, which specifies TS
  with types generated from the OpenAPI schema. To recover some of that guard
  rail, `domain/` carries JSDoc `@typedef`s for the shapes the SDD fixes — Money,
  the `starts_at` / `starts_at_local` timezone pair, the §7.3 status enums and
  the §6.3 reason codes. Editors autocomplete and flag them without a build step.
- **No server-state library yet.** The store is plain modules plus
  `useSyncExternalStore`. Revisit only when a real network API makes caching and
  refetching necessary.
- **Admin Console first.** Dock, crew and portal follow in this repo. Build order
  tracks the nav in `surfaces/admin/layout/navigation.js`, which matches PRD §21.4.
- **The prototype is the IA and content reference, not the visual target.** Take
  its navigation, page inventory, copy and sample data; design to PRD §7.1
  ("premium, maritime-inspired") rather than reproducing prototype CSS.
- **Dropdowns stay native `<select>`, styled by one stylesheet.** The
  "Dropdowns" section of `styles/index.css` draws every select's chevron and,
  where `appearance: base-select` is supported (Chromium 135+), the open list
  too. A scripted listbox would have to rebuild the keyboard, screen-reader
  and mobile behaviour, and would break the e2e suites' `selectOption`; other
  browsers keep the styled field and show their own list. Use `Select` from
  `ui/Field.jsx` so the field shell matches the inputs.
