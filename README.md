# AquaSync — Operator Console

Frontend for the AquaSync multi-tenant yacht charter booking platform. React +
Vite, styled with Tailwind CSS v4.

Source of truth: [Software Design & Development Blueprint v2.0](projectDetails/Yacht_Charter_Booking_Platform_SDD_v2.0.pdf)
for the domain and the API contract, [AquaSync PRD v2.1](projectDetails/AquaSync_PRD_v2.1.md)
for the screens and the design requirements.

## Stack

| Concern | Choice |
| ------- | ------ |
| Build   | Vite 8 (Rolldown) |
| UI      | React 19 + React Compiler |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Routing | React Router 7, declarative |
| Fonts   | DM Sans + Manrope, self-hosted variable subsets |
| Linting | ESLint 10 (flat config) |

## Getting started

```bash
npm install
npm run dev
```

| Script            | Does                               |
| ----------------- | ---------------------------------- |
| `npm run dev`     | Dev server with HMR — connected to the booking service when `.env.local` names a company |
| `npm run dev:sample` | The same, always on the sample workspace (what the e2e suites drive) |
| `npm run build`   | Production build to `dist/`        |
| `npm run preview` | Serve the production build locally |
| `npm run lint`    | ESLint over the repo               |
| `npm test`        | The deployment's proxy and password check, against a stand-in API |
| `npm run e2e`     | Browser flows for every finished section, against `npm run dev:sample -- --port 5199` — see [e2e/README.md](e2e/README.md) |

### The backend

Screens move from the in-memory sample workspace to the Booking Engine API
(FastAPI, separate repo) one module at a time; until a module has moved, it
still runs on the sample data. To work against the API:

1. Start it from the backend repo with its `.venv` active:
   `uvicorn main:app --reload --port 8000`. `GET http://127.0.0.1:8000/health`
   answers without a database. Data calls need the backend's DB tunnel open:
   `/health/ready` must say `"database": "ok"`. If every data call is a 500,
   the tunnel is down.
2. Copy `.env.example` to `.env.local` and set `VITE_COMPANY_ID` to a real
   `companies.id` from the backend's database (`be-co-kokomo` for Kokomo).
   Restart `npm run dev`.

Connected, the modules that have moved read and write the API, and every other
module starts **empty** — a new tenant's console — rather than showing sample
records as if they were real. Company settings, staff and sign-in stay sample:
the API has no endpoints for them yet. The footer says what is live, and a
banner says if a live module didn't load. Moved so far: **fleet setup**
(regions, marinas, fleets, yacht categories, amenities and pickup points),
**yachts** (the profile, specification, photos, amenities, certificates and
their scans, and publishing), **resources**, **tour types** (with their
variants, photos, the add-ons they offer and the resources they take),
**add-ons**, **policies** (deposit and cancellation), **seasons**,
**offerings**, **rate cards**, **fees & taxes**, **discounts**,
**departures and schedules**, **maintenance windows, blackouts and the
service log**, **documents** (templates and which tour types ask for
them), the **crew** roster (people, certificates, the yachts they're checked
out on, time away), **crew requirements** on yachts, tour types and
offerings, **customers**, **quotes** and **bookings** — with each booking's
documents and the crew on it. Calendar and maintenance work need the backend's
current `main` (this console reads its paged `/v2/calendar`, and deletes
nothing it can't). Sections that work on bookings but aren't connected yet —
the day sheet and check-in, Payments, the crew app, My Trips and the booking
widget — say so
rather than show real bookings with actions that would only change the screen.
[integration/PENDING.md](integration/PENDING.md) lists what's still to connect
and what each is waiting for.

Where the API has no place for something yet, the connected console doesn't
offer it rather than save it nowhere: a yacht's maintenance / offline /
seasonal layup statuses, its setup and breakdown minutes, change history,
photo categories, taking crew who aren't checked out on it, and a resource's unit, turnaround, note
and units out of service; on a tour type, its pricing basis and default rate
(the API prices on rate cards), damage hold, summary and itinerary, booking
questions, quote-only flag, minimum age and safety notes, pausing and
history; the weather policy library (a cancellation policy carries
its weather terms instead), policy version history and rebooking terms,
deposit instalments, a season's extra date ranges, note and colour, and
resources counted per guest; on an offering, its own rate, resources,
description and photos, discarding a draft (the API keeps every offering) and
a recurring season (the API's runs between two dates); rate card versions,
notes and history, percentage rules on a base rate (the API's rules set the
price), and deleting a saved rule or clearing one of its conditions; a fee's
line and mode, more than one tour type or offering on a fee or tax, and
reasons kept for pausing; a discount's days of the week, lead time and
offering scope; credit notes; charter windows (the API keeps no name on a
departure), a departure's note, reasons and history, moving a departure,
and changing a saved schedule (it can be paused, resumed or archived, or a
new one started from it); a maintenance window's vendor, cancel reason and
history, and changing its first day or kind; a blackout's own name, changing
one, and keeping a lifted one; documents written in sections with minor
versions and change notes; a crew member's history and the reasons kept
when they leave the roster or a certificate is removed; a customer's tags,
dated notes, consents, language and privacy requests; a booking's named
guests by age, waivers per guest and answers, no-shows, and — until payments
and rescheduling are connected — taking a payment, moving a trip and changing
its party; and sending, editing or versioning a quote. The sample workspace keeps all of them.

The dev server proxies `/v2` and `/health` to `http://127.0.0.1:8000`
(override with `BACKEND_URL`, and `ADMIN_API_KEY` for a backend that asks for
one). A deployment does the same with a server-side proxy that holds the
backend's key, behind a password: [DEPLOY.md](DEPLOY.md). The contract is
[`/openapi.json`](http://127.0.0.1:8000/openapi.json), with Swagger UI at `/docs`.

## Where things live

[src/README.md](src/README.md) is the contract: which folder a new component
belongs in, the components the PRD forbids forking, the performance rules, and
the decisions already taken. Read it before adding anything.

## Built so far

- **Foundation** — a normalised sample workspace (`mocks/`) behind an in-memory
  store (`api/`), the booking rules in `domain/` (time zones, pricing, payment
  schedules, refund policy, availability with reason codes, crew eligibility),
  inner-page primitives in `ui/`, and role-aware routing with a role preview
  under the profile button.
- **Overview dashboard** (PRD §11.3 Screen 2), reading live from the store.
- **Booking Engine API, first module** — one HTTP client (`api/http.js`) behind
  a dev proxy, and a connected mode that loads live modules and starts the
  rest empty. **Fleet setup** (a third Fleet tab) reads and writes the API's
  regions, marinas, fleets and yacht categories: a fleet links a region (its
  time zone) and a home marina (its sunset point), records are archived rather
  than deleted, and the API's rules — unique codes and slugs, coordinates in
  pairs, no clearing a set value, no archiving a fleet with yachts — are
  checked before anything is sent. Yachts and tour types now reference
  categories by id.
- **Yachts on the API** — the whole yacht profile reads and writes the
  Booking Engine: adding a yacht (with its insured guest limit), identity
  (its own region, home marina and zone, or the fleet's), the API's whole
  specification, photos uploaded to its storage (hero, order, alt text),
  amenities from the company list (now managed in Fleet setup), and
  certificates the API's way — a renewal is a new certificate, the old one
  history; corrections, a mandatory flag, any kind of paper, and scans
  attached, viewed and removed. Publishing, retiring and the API's refusals
  (a guest limit below an offering, an expired mandatory paper) come back in
  its words. Resources serve a region, and connected show what the API says
  they're committed to over the next seven days.
- **Tour types on the API** — the experience builder reads and writes the
  Booking Engine's tour types: capacity and terms, length, mode, buffers,
  variants (start bands, minimum party) and resources, the description and
  photos, the add-ons each offers on its own terms (a price, a cap per
  booking, a notice, required or ticked to start with), the booking window,
  minimum notice (saved as the API's cutoff and lead time) and eligible
  categories, and publishing — held to the console's checklist and the
  API's need for a cancellation policy. A new **Add-ons** catalog tab
  manages the extras themselves (price basis, taxable, quantities, notice,
  extra time, resource; draft → active → retired → archived). The policy
  library saves deposit and cancellation policies to the API — ladder steps
  can now keep a fee and refund a share of the deposit or the balance only —
  and archives rather than deletes; seasons get a priority and a code and
  archive; **Pickup points** join Fleet setup. Every rule the API enforces —
  a deposit's type fixed once made, no clearing a set value, overlaps at one
  priority, a lengthening add-on never required or on a shared trip, notice
  inside the booking window — is checked before anything is sent.
- **Offerings and pricing on the API** — the offering matrix and offering
  detail read and write the Booking Engine's offerings: capacity and party
  size, terms, a departure marina, a dated operating season and the headline;
  activation is held to the checklist (an active yacht, a published tour type,
  a rate card in force) and retiring is the API's archive. Rate cards save
  their rules field by field — set prices with a minimum charge, seasons,
  weekdays, variants, lead time and party size — and publish against the API's
  overlap rule; with no versions on the API, a card is replaced by copying the
  rules wanted into a new draft and ending the old card. Cards are picked by
  the booking date, the way the API prices. Fees and taxes gain date windows,
  a tax's scope and tax on the crew gratuity (in the sample workspace too),
  and discounts show their uses so far. What the API keeps once set — a
  calculation, a scope, a code, a cleared date or limit — is refused before
  anything is sent.
- **Calendar, maintenance and documents on the API** — the calendar reads the
  Booking Engine's departures with their seats, bookings and blocks; adding a
  one-time departure, its capacity and price, closing, reopening and
  cancelling save there, and each departure can ask the API whether a party
  of a given size could book it now, and every reason it couldn't.
  Schedules are made on the API and built at once (and nightly by it);
  a saved one is paused, resumed, archived or started again from. Maintenance
  windows, blackouts (per yacht or company-wide) and the service log save
  there too, and the calendar reads its departures again when a block
  changes. Documents are the API's templates — edited as one text with a
  letterhead and signature block and its merge fields, versioned by code;
  publishing a version moves every tour type that asks for it onto it.
  Offering detail shows the offering as the public booking site sees it:
  listed or not, and its next departures, bookable or why not.
- **Crew on the API** — the roster reads and writes the Booking Engine's crew:
  details and roles (with its chef and divemaster), certificates by name
  (matched to the console's kinds, one with no expiry kept as such), the
  yachts each person is checked out on with their rank, and time away as whole
  local days. Crew requirements on yachts, tour types and offerings save line
  by line, one line per role — the API resolves a trip's crew the same way the
  console does — and a threshold taken off a line replaces it, since the API
  can't clear one. Yacht and tour-type photos were already on the API.
- **Bookings on the API** — customers, quotes and bookings read and write the
  Booking Engine. The new-booking summary is the service's own price
  (`/admin/pricing/preview`), and a booking is made on hold with those lines and
  the deposit they came with, then confirmed — which the service refuses while a
  required document is unsigned or the crew it needs isn't assigned; the
  booking stays on hold and says which. A quote is priced once and booked from
  (the service checks it hasn't expired or changed price); a new price is a new
  quote. Booking detail confirms, completes and cancels (with the refund the
  terms allow), edits the guest details, notes and price lines, and reads the
  service's timeline. Documents are the service's own per booking: signed in
  front of staff, sent as a signing link, declined or voided. Crew are offered a
  role, their answer recorded and released through the service. Customers keep a
  company and one set of notes, and are archived or — with nothing on file —
  deleted. A booking's money is the service's ledger until payments are connected.
- **Bookings** (Screens 18–22): the list with work queues, URL-held filters,
  sorting and CSV export; booking detail with six tabs and every action —
  payment, cancel with refund preview, rebook, party size, crew, no-show, quote
  composer, send and convert; and phone / walk-in booking.
- **Fleet & yachts** (Screens 3–5): the fleet grouped by fleet with status,
  certificate and maintenance signals; the seven-tab yacht profile with a
  derived guest ceiling, inherited marina / zone / buffers, publish checklist
  and previewed status changes; maintenance windows, blackouts and the service
  log. Taking a hull out of service flags bookings for re-accommodation — it
  never cancels them.
- **Experiences & offerings** (Screens 6–9): tour types started from the nine
  charter families and edited in a four-tab builder (commercial, operational,
  experience, governance) with a publish checklist and a form-style question
  builder; the yacht × experience matrix with inline reasons for blocked cells
  and generate-then-prune; offering detail with every inherited value and its
  source, a live price preview and an activation checklist. Bookings now take
  their capacity, price, terms, variant, add-ons, crew and buffers from the
  resolved offering.
- **Calendar** (Screens 10–13): one calendar for what's booked and what's still
  for sale, in five views — a per-yacht timeline that draws each trip's setup,
  breakdown and turnaround and flags double-bookings, week and month grids, an
  open-slots list with "Book" straight into a pre-filled booking form, and the
  schedules. Departures carry confirmed / held / total seats, checkout holds
  count down and lapse on their own, and maintenance and blackouts are drawn
  over the lanes. The slot editor adds one-time departures and charter windows
  (weddings beyond the horizon), and closes or cancels departures — cancelling
  turns each booking on it into a re-accommodation task, never a refund. The
  template builder builds weekly patterns 120 days ahead, fixed-time or
  anchored to the marina's sunset, and previews exactly what it would create,
  change, close, keep and skip before anything is written; every run is logged.
  Bookings now respect a closed departure, a departure's own capacity and
  price, and seats held in checkout. Editors warn when someone else saved the
  departure or schedule after you opened it, and a booking links to its day on
  the calendar.
- **Pricing** (Screens 14–17, owner only): seasons on a year timeline, in two
  layers (base seasons that never overlap, and holidays / species seasons on
  top); versioned, dated rate cards per tour type or per offering, edited as
  drafts with a guided rule builder — season, days, variant, lead time and party
  size, each rule setting a price or moving each yacht's base rate — where the
  most specific rule wins, drawn as a ladder; "What would this cost?" prices any
  departure from a card (a draft included) and says which rule won and why the
  others didn't. Fee rules (fixed or %, per booking / guest / hour, taxable,
  scoped), ordered tax rules worked out after discounts (added or included),
  discounts (code or automatic, limits, stacking) and credit notes / gift
  certificates with a redemption ledger. The policy library splits cancellation,
  deposit and weather terms into versioned policies with a tier-ladder editor and
  live plain-language preview; tour types pick one of each, offerings can
  override cancellation and deposit, and every booking keeps a copy as its
  terms. Phone bookings and quotes take discount codes and credits; checkout,
  quotes, rebooking, party changes and the calendar all price through the same
  pipeline (`domain/quote.js`), and nothing published changes a booking already
  made.

- **Crew & resources** (Screens 24–26): the crew roster with roles,
  employment and a daily-hour limit; certificates with 60 / 30 / 7-day
  warnings, where an expired one takes the person off every trip after that
  date (an OUPV licence only covers six passengers); yacht qualifications
  ranked so each hull's regular crew is offered first; time away. The
  assignment board shows every upcoming trip with the roles it needs — drag a
  person onto a role, or choose a person and then a role — and every empty role
  says, while someone is held, whether they can take it and why not: an
  overlapping trip, a certificate, a qualification, time off, the daily limit.
  Drops are proposals until the offers are sent; answers given by phone are
  recorded; "Suggest crew" proposes the regular crew everywhere it can.
  Anything that breaks after assignment shows as a conflict. Staff confirming a
  trip that needs a captain choose one or record why not. Resources —
  paddleboards, e-foils, the tender, the guest slip, tackle — have quantities,
  units out of service, requirements per tour type or offering, add-ons that
  draw on them, and a two-week view; a booking keeps its allocation, a
  mandatory resource that's all taken stops the sale, and an over-allocated
  window is named with the trips that hold it.

- **Day sheet & check-in** (Screens 27–29, Dock Mode): every departure on a
  date in time order — hull, tour, crew, and each party on it with the
  balance still owed, what's unsigned, the damage hold and where they are in
  check-in; a shared trip lists every party under one departure. Find a party
  by the QR code on their confirmation (camera where the browser reads QR, or
  a handheld scanner), reference, name or the last digits of a phone. The
  check-in page clears every blocker on the dock — waivers and the charter
  agreement signed on the tablet (an unnamed guest adds their name as they
  sign), the balance by card on the terminal or cash, the damage hold
  authorized — and ticks who has arrived; until then it says exactly what
  remains ("Check-in is blocked: 3 waivers unsigned, balance $1,140.36
  outstanding and no captain assigned."). Check-in time per party is kept and
  the day's median shown. The boat departs once every party is checked in or
  marked a no-show, and on return each hold is released or part of it charged
  with what was damaged; the lead guest is asked for a review. A no-show on a
  shared trip leaves the crew with the boat. The manifest covers the whole
  departure — crew with licences, every guest with their answers and waiver,
  who actually boarded, emergency contacts, equipment, souls on board — and
  prints clean, as does the day sheet. Sunlight mode (black on white, darker
  status colours, edged panels) is remembered per device; every target is
  44 px or more. Dock staff see the day sheet only and never open a booking;
  finance reads the day and changes nothing; today's booking links to its
  check-in and manifest.

- **Customers** (Screen 30): one record per guest, matched on email — a
  second record for an address already on file is refused (in the phone
  booking form too) with the way to the first. The list searches name, email
  and phone digits and narrows by lifecycle (lead → customer → repeat →
  dormant, or erased, all derived from bookings), tag and marketing consent;
  open privacy requests sit on top with their legal due date. The customer
  page shows every trip and quote, lifetime paid, internal notes, tags, and
  consents as an append-only history — a staff-recorded yes needs the words
  they used, a no takes effect at once. Correcting someone's details updates
  the bookings still ahead; each booking keeps its own snapshot of the lead
  guest, so a past manifest never changes. Privacy requests (erase, or send
  my data) are logged with a 30-day deadline; the owner exports everything as
  one file, or erases — refused while a trip is ahead or credit is owed, and
  previewing first what goes, what is pseudonymised (names, answers, notes,
  mentions in each booking's history) and what stays for the seven-year
  retention (amounts, payments, terms, signed documents).

- **Payments & reconciliation** (Screen 23, finance and owner): the ledger of
  every capture, failed or pending attempt, refund and chargeback, with its
  gateway reference, filterable and exportable. Payment records now carry a
  state (captured, failed, requires action); only captures count toward what
  a booking has paid. The collection sweep charges each instalment on its due
  date and retries a declined card after 1, 3 and 7 days, emailing a reminder
  each time; the overdue queue shows every attempt, the next retry, and lets
  finance retry the card or send a payment link — nothing is ever cancelled
  for a missed payment. Refunds show the policy tier they applied. Disputes
  carry their deadline and the evidence the booking holds (signed agreement,
  waivers, check-in, departure and return times, receipts); a lost dispute is
  a chargeback on the booking. Orphaned payments — captured with no booking —
  are the critical queue: a banner follows finance and the owner on every page
  and the dashboard task list leads with it until someone completes the
  booking (if the trip can still be booked) or refunds in full, always with an
  acknowledgement and a note. Reconciliation proves captured − refunded = paid
  and matches every gateway payout to the ledger (charges, refunds, disputed
  money held back, fees), showing what's still on its way; a variance stays on
  record until it's explained.

- **Documents** (Screen 31): the charter agreement, guest waiver and safety
  briefing as versioned templates on the company letterhead. The owner drafts
  a new version — sections, with placeholders the platform fills from each
  booking (an unknown one is caught before publishing) — previews it as a real
  booking would read it, and publishes it as a minor or substantial version;
  the old one is superseded, never deleted. A booking keeps the version of
  each document it was sold with; publishing moves only upcoming trips where
  the document is still unsigned, and says how many first. Which tour types
  ask for which document is set in one table (new bookings follow). The
  signature queue lists trips ahead with something unsigned — today's sign on
  the dock tablet, which now shows the booking's actual document. Every signed
  copy is on a register and opens exactly as signed: the version, its text,
  who signed, when and how, and the version's fingerprint; tablet signatures
  keep the booking details as they stood, so a later change can't alter the
  copy.

- **Integrations** (Screen 32, owner): webhook subscriptions with an event
  filter, HTTPS-only addresses that can't point inside a private network, and
  a signing secret shown once (rotation keeps the old one valid for a day).
  Every change is written to an outbox in the same commit as the change
  itself — the store compares before and after, so no action can forget to
  announce what it did — and the dispatcher delivers each event within
  seconds, signed, retried after 1, 5 and 30 minutes, 2, 6 and 24 hours, then
  dead-lettered. The delivery log filters by endpoint, event and status, and
  inspects any delivery: the exact request with its signature and body, every
  attempt with what came back, retry now, and one-click replay of everything
  dead-lettered once the endpoint is fixed. Test events report the endpoint's
  answer. The event catalog documents all 17 events with a real payload each,
  how to verify a signature, and the retry policy. Refunds to cards now
  complete at the gateway on their own; refunds of cash or invoice payments
  wait for finance to record them paid back by hand.

- **Reports** (Screen 33, finance and owner): revenue by fleet, yacht, tour
  type and channel — booked (trips that went ahead, no-shows included) and
  collected (money held after refunds, kept deposits included) — with
  occupancy and downtime by vessel (hours sailed against a 12-hour sellable
  day less maintenance and blackouts, seat load, and why each hull was down);
  cancellations in separate buckets for the customer, the operator and the
  weather, with no-shows beside them; and quote conversion, which counts a
  re-quote as a revision rather than a loss and leaves open quotes out. Every
  report filters by date range (this month, last or next 30 days, year to date,
  custom), fleet, and trip or booking date — held in the URL — and every table
  exports as CSV.

- **Settings & branding** (Screen 34, owner): company settings that take
  effect where they're read — the booking reference prefix (numbers keep
  counting), units (yacht lengths in feet or metres), default policies, the
  checkout hold and schedule horizon, how prices show tax; currency is fixed
  once bookings exist. Branding — logo or initials, colours, font, corners,
  button style — with a live preview of the booking widget and a WCAG
  contrast check. The platform subdomain and a custom domain that moves from
  waiting for DNS to issuing a certificate to live, saying exactly what each
  check found. Email sender (only from the verified sending domain), the
  SPF / DKIM / DMARC records, each email's subject and opening reworded with a
  preview, and the letterhead documents use. Staff: invite with a role and
  fleets, change access (nobody changes their own role; there's always an
  owner), turn sign-ins off, MFA shown and flagged for owners. Fleet scoping
  is enforced in one place — a person scoped to Tampa Bay sees only its
  yachts, bookings, departures and schedules — and the profile sheet can now
  preview the console as any person. API keys shown once and revocable; the
  plan, invoices, and module toggles: switching off Dock mode, damage holds,
  resources or integrations removes their screens and steps without deleting
  anything; modules not on the plan are locked. Every change is in the
  settings history.

- **Staff login** (Screen 1, at `/login`): email and password, then a
  6-digit code from an authenticator app — always for the owner, who sets one
  up at first sign-in if they haven't, and for anyone else who has turned it
  on. A wrong password and an unknown email get the same answer; five wrong
  tries lock that email for 15 minutes, and five wrong codes start sign-in
  over. Invited people are told to accept their invitation first; a
  switched-off sign-in says so. Password reset never says who's on the staff
  list. Each role lands where it works (dock staff on the day sheet). The
  sample workspace opens signed in — "Sign out" is on the profile sheet — so
  the console can be explored without a login.

The Admin Console's fifteen sections are all built.

- **Crew app** (PRD §12, at `/crew-app`): a phone-first app of its own, with
  no console chrome — sign in with email and password (a wrong email and a
  wrong password get the same answer, and so does a password reset), then
  Today, Offers, Schedule and Profile on a tab bar a thumb can reach. Today
  greets the person, warns of their own certificates about to lapse, and
  lists offers waiting and today's trips; offers are accepted or declined
  (with a reason the office sees) after a confirmation, and accepting checks
  eligibility again, so a lapsed licence or a six-pack limit is refused in
  words with "Call the office". Offers the office withdrew say why — "This
  trip has been assigned to another captain." The trip page has the times
  with their zone, marina, party, lead guest, crew, itinerary, the requests
  that matter aboard, the weather call and its decision window, the manifest,
  and calling or emailing the office; crew never see prices or anyone else's
  trips. The captain marks the boat away once the dock has checked the party
  in, and back — reporting damage instead of charging it: the hold stays
  authorized and the day sheet flags it, with the report, until the dock
  releases it or charges part of it. Offline-first: without signal (or with
  "Pretend there's no signal" on the profile) everything loaded stays
  readable, actions queue with a visible count, and the queue syncs by itself
  when signal returns, each action checked again — an offer withdrawn
  meanwhile is reported on Today, never forced through. The profile holds the
  person's photo, phone (audited), certificates, the sync log and sign-out;
  the app installs to a home screen (a web manifest and a service worker
  scoped to the crew app).

- **My Trips, the customer portal** (PRD §10, at `/my-trips`): in the
  operator's brand — their colour, corners, font and mark over the platform
  tokens — with no console chrome. Sign-in is by emailed link, never a
  password: the answer is the same whether or not the email has booked, a
  link works once for 15 minutes, and a used or expired link says so and
  sends a new one in one tap (the sample workspace sends no email; a sample
  inbox shows what would have arrived). Trips lists what's ahead with the next
  step on each ("Balance due in 15 days", "5 documents to sign"), saved quotes
  with their countdown, and past trips. A trip shows its times with the zone,
  departure point, party and itinerary; the payment schedule with Pay now;
  the damage hold explained before check-in and accounted for after; the
  price and terms exactly as agreed; every document with its status. Asking to
  move the trip sends dates that would suit — a request, not a change — which
  the office sees on the dashboard and the booking, and answers by rebooking
  or replying. Cancelling previews the refund first, from the terms the
  customer agreed to: the tier that applies, the money back to the card, what
  is kept, and gift credit restored. Documents are signed on the letterhead
  with a drawn signature (or the typed name), time-stamped, then fixed — each
  guest signs their own waiver — with a copy to download. A saved quote is
  booked and its first instalment paid online. The profile changes name,
  phone and email language (trips ahead follow), consents as the customer's
  own choice, and requests a copy or erasure of their data, logged with its
  30-day deadline. Every action is in the customer's name on bookings that are
  theirs; another customer's trip, document or payment is refused. The
  console's profile sheet links to both apps.
- **Booking widget** (PRD §8, at `/book`): the guest's own checkout, in the
  operator's name and colours. It opens on what to book — the experiences
  sold online, each a photograph with its length and whether it's private or
  per seat, the yachts that sail it (one too small for the party says so),
  who's coming by age, the from-price and the deposit terms — with the
  yacht's photos, description, facts, amenities and house rules a click
  away. Then five steps beside a summary that prices the trip as it goes:
  a month with the days a party this size can book, and that day's
  departures at their real times with the zone, seats left or the whole
  yacht, and in plain words why one can't be booked; extras with their
  limits (notice, stock, a longer trip) and the crew's questions; the whole
  price line by line with what's due today and later, a promo code, the
  terms with the weather exception, and "Email me this quote" (saved for
  seven days, holding nothing). Reserving holds the departure for the
  company's hold time with a calm countdown; then the lead guest's details
  and consents, and payment — a decline keeps the hold, a lapsed hold offers
  "check availability again" with every choice kept, and a price that moved
  is shown old against new, never taken silently. The confirmation gives the
  reference, the trip with its zone and where to board, the payment schedule,
  the documents to sign, a calendar file, and My Trips signed in. The booking
  is an ordinary one — in the console, the day sheet and My Trips. Every rule
  is the console's own, asked in the customer's voice (`checkAvailability`
  with `online`, the one price pipeline); its actions are `api/checkout.js`.
  `public/embed.js` puts it on the operator's site — inline or as a button,
  in a shadow root the host page's CSS can't reach, framing `/book?embed=1`,
  which drops the page chrome and grows the frame to fit; `data-experience`
  and `data-yacht` deep-link it. Settings → Branding issues the code.
  Connected, it says it waits on payments (`integration/PENDING.md`).
- **The November 2026 design update** (from `BookingEngineUpdatedUI/html/screens/`):
  the console wears the operator's name, and the sample operator is now
  KokomoYachts. The fleet is shown as photographs — on the dashboard a row of
  yacht cards and the home marinas as places, yacht thumbnails in the
  departure schedule, the bookings tables and the reports, and a preview of
  the yacht with its whole gallery on each booking and yacht profile. Yachts
  carry a description and guest guidelines for the widget (Specifications →
  Guest-facing information; sample workspace only, the API has neither yet).
  New photography — the sample yachts' own looks, Sarasota and
  St. Petersburg — with 1600 px files for the few panels that need them.
  The dashboard follows the design's order — shortcuts to **Operator
  onboarding** and the **Notification outbox** (what guests would have been
  emailed), the welcome, the capacity strip, the fleet in view, the cards, the
  locations, today's bookings with an Open button on each — and links to the
  other apps. The header's grid button opens **Explore KokomoYachts**: the
  console, the booking widget, My Trips and the crew app (the booking site,
  platform console and developer portal are listed as not in this build). "More"
  is now **Your workspace**, the sections grouped by daily operations, fleet &
  team, guest services, finance and the workspace. Fleet cards end in a full
  **View / edit yacht** button. **Operator onboarding** (`/onboarding`, owner)
  is the setup checklist — nine checks read from the workspace, from yachts in
  service to a verified sending domain, each with the way to finish it
  (`domain/onboarding.js`).

## Styling notes

Tailwind v4 has no `tailwind.config.js` — configuration lives in CSS.
[src/styles/index.css](src/styles/index.css) declares the platform theme in an
`@theme` block, so a token named `--color-accent` produces `bg-accent`,
`text-accent` and `border-accent` automatically. Customer-facing surfaces will
layer tenant-supplied tokens over the same names (PRD §20).
