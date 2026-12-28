# Pending integrations

What the console still runs on sample data when it's connected to the Booking
Engine API, and what each item is waiting for. Update this file whenever a
batch lands.

"Waits on" names what has to be live first. Most of these hang off bookings,
which are live since batch 7: a payment, a refund or a check-in belongs to a
booking from the API.

While a section isn't connected, the connected console says so instead of
showing real bookings with actions that would only change the screen. These
sections are the day sheet, check-in, the manifest, Payments, the crew app,
My Trips, booking flows and the older booking widget at `/book` (`NotConnectedYet` in
`src/components/`). The widgets at `/book/{public key}` are live (batch 9), and since
batch 10 a guest asks to book through one: every trip is booked on hold, and nothing
is paid online yet. Features inside a live
section that aren't connected are hidden with `canStore` (`src/api/source.js`).

## Live

| Batch | Modules |
|---|---|
| 1 | Regions, marinas, fleets, yacht categories, amenities |
| 2 | Yachts, specification, yacht documents, yacht photos, resources |
| 3 | Tour types, add-ons, deposit and cancellation policies, seasons, pickup points, tour-type photos |
| 4 | Offerings, rate cards, fees, taxes, discounts |
| 5 | Departures, schedules, maintenance windows, blackouts, service log, document templates and tour-type links |
| 6 | Crew roster (certificates, yacht qualifications, time off), crew requirements |
| 7 | Customers; quotes; the pricing preview; bookings (made on hold, confirmed, completed, cancelled, guest details, price lines, timeline); booking documents (sign in front of staff, signing link, decline, void, read the text); crew on a booking (offer, record an answer, release, replace) |
| 8 | Reports (all 16 `/v2/admin/reports/*` endpoints: Overview, Performance, Operations, Accounting, Custom report); deletes across the console (regions, fleets, categories, marinas, amenities, pickup points, draft yachts, yacht certificates, service-log entries, unstarted maintenance windows, resources, draft tour types, draft offerings, draft add-ons, departures, unrun schedules, crew members, crew certificate files, seasons, draft rate cards and their rules, fees, taxes, discounts, deposit and cancellation policies); fleets, yachts and resources in several regions, yachts at several marinas, resources limited to some yachts; schedules with several start times, and editing a schedule; editing a blackout and crew time away; crew certificate kinds and files |
| 9 | Booking widgets, the Booking Engine's widget phases 1–3 ([apis/embedds/](apis/embedds/)). **Admin** (`/v2/admin/widgets`): list, create (a draft with its public key), edit, publish (needs one offering on sale), disable, delete (refused while published), on the Book buttons & embeds screen; region photos (`/v2/admin/regions/{id}/media`, `/v2/admin/region-media/{id}`), the cover a widget's first step shows. **Public** (`/v2/public/widgets/{key}/…`, no tenant header, the key is the credential): the guest's way through a widget at `/book/{key}`: config and branding, regions, experience categories, offerings, offering details, the 62-day calendar, departures, booking options (party, children, extras, pickups), live quotes, the cart (`X-Cart-Token`, `Idempotency-Key` per write), the guest's details and booking questions, and the checkout check. **Embed code**: `public/embed.js` reads `data-widget="wgt_…"` and draws a book button, or an item grid or calendar in a frame that sizes itself; also plain HTML, a direct link, a WordPress shortcode and a QR code. |
| 10 | The backend's checkout Steps 1–2 and rebuilt reports, 2026-11-22 ([embeds/reports-and-widget-backend.md](embeds/reports-and-widget-backend.md), [embeds/AquaSync_API_Implementation_and_Testing_Handoff.pdf](embeds/AquaSync_API_Implementation_and_Testing_Handoff.pdf)). **Widget orders**: the checkout lists the trips' agreements to accept (or sign later by link); "Request to book" places the order (`POST …/cart/order`, the cart token, one `Idempotency-Key` per press kept for its retries), every trip booked on hold, all or none; the order shown with what happens next (confirmation, documents to sign, payment not online); a reload finds it by the cart (`GET …/cart/order`); the guest's own page `/book/{key}/order?token=…` (`GET …/orders/me`, `X-Order-Token`, the token taken out of the address); a new link by email (`POST …/orders/access-link`); a view counted (`POST …/events`); a 429 says how long to wait. **Console**: a widget's numbers (`GET /v2/admin/widgets/{id}/stats`); the quotes list asks for staff offers (`source=staff&purpose=offer`), a quote is accepted by its `booking_id`/`converted_at` stamp; the staff booking's quote is `purpose: booking`, and a comp is quoted free (`complimentary_reason`) where the backend allows it; a widget booking shows its widget and the guest's answers (`widget_id`, `booking_answers`); a signed agreement reads as signed (`presented_body`) with its signature record (how, address, browser, version, fingerprint); customers keep a postal code, country and language, and show a marketing opt-in made at a widget; tour types are whole-yacht only (`charter_mode: shared` is refused). **Reports rebuilt** (Part II of the build record): Performance — bookings and sales by user (staff, online and "not recorded" kept apart; `/bookings-by-user` now means staff) and bookings by customer (`/bookings-by-customer`, the old report); Operations — booking details, crew, resource usage, cancelled bookings with fee, refund due, refunded, still owed, kept and terms missing, crew payments without amount columns; a new Customers & marketing tab — contacts, customer types (worked out, labelled so), booking sources; Accounting — underpaid by payment stage with completed trips, and payouts, recorded and voided from provider statements (`/v2/admin/payouts`); saved reports on the server (`/v2/admin/reports/saved`). Shared: the new presets, the common filters (yacht, status, source, staff member, currency) under More filters, `limit`/`offset` paging, `format=csv` exports when connected, dates in the company's timezone, and a prompt to pick a currency when a range holds two. |

## Ready next: bookings are live

| Item | API | Notes |
|---|---|---|
| Payments: record, list, void | `POST/GET /v2/bookings/{id}/payments`, `GET /v2/payments`, `GET /v2/payments/outstanding`, `POST /v2/payments/{id}/void`, `GET /v2/customers/{id}/payments` | Needs an `Idempotency-Key` per action. Until then a booking shows the ledger's paid and balance (`money`), and new bookings are confirmed with the deposit due or kept on hold. Card and cash at booking are hidden. |
| Reschedule and party size | `POST /v2/bookings/{id}/reschedule/preview`, `POST /v2/bookings/{id}/reschedule`, `GET /v2/bookings/{id}/reschedules` | The API moves seats and crew but **doesn't re-price**. A party change is a reschedule plus a new price (`/admin/pricing/preview`) and `PUT …/price-lines`. Hidden as `reschedule`. |
| Day sheet | `GET /v2/admin/day-sheet` | Read-only list for the day. Check-in, departure and return have no endpoints (see below). |
| Manual payment check | `GET/POST /v2/bookings/{id}/payment-check` (new in main 7c34535) | A staff member's own review of a booking's payment ("payment received", with a note), kept apart from the ledger. The API confirms nothing without one (`PAYMENT_CHECK_REQUIRED`), so since 2026-11-16 the console records one as part of confirming: "Confirm now" records payment pending, a comp records payment received, and the Confirm dialog for a booking on hold asks which it is. The Accounting report's booking view shows the latest one. Recording a review on its own, outside confirming (a payment that arrives later), isn't offered yet. |

## Waiting on another module

| Item | API | Waits on | Notes |
|---|---|---|---|
| Refunds | `POST /v2/payments/{id}/refund`, `POST /v2/refunds/{id}/void` | Payments | Cancelling already shows the refund the terms allow (`GET …/refund-quote`) and says to pay it from the booking service. |
| Credit notes and gift certificates | `/v2/admin/…` credits (admin_pricing) | Payments | Codes are already sent to the pricing preview, which checks them. The console's own credits stay sample. |
| Assistant | `/v2/admin/assistant/*` | Payments | |
| Crew app (my trips, accept or decline, manifest) | `GET /v2/crew/assignments`, `POST /v2/assignments/{id}/accept\|decline`, `GET /v2/crew/manifest/{booking_id}` | Crew sign-in | Needs `X-Crew-Member-Id`. There's no crew sign-in in the API. Staff already record a crew member's answer from the booking, through the accept and decline endpoints. |
| My Trips (customer portal) | none for guests | Guest sign-in, payments | Guests can sign through the API's own page, `/v2/sign/{token}`; the booking's Documents tab copies that link. |
| Paying online for a widget booking | none yet: the order's `pending` lists payment with `available: false` | A payment provider in the backend (Q1 in [embeds/widgets-backend-requirements.md](embeds/widgets-backend-requirements.md)) | Since batch 10 a widget books every trip in the cart on hold, and nothing is charged: the order page says the team will tell the guest how to pay the deposit. Staff take it as they take any payment, and confirm the booking (with its payment review) from the console. Guest emails are built in the backend but off (`GUEST_EMAILS_ENABLED`), so the order's link and signing links reach the guest only from the order screen until SES is set up. |
| Online checkout (the older widget) | `POST /v2/availabilities/{id}/hold`, `…/extend`, `DELETE /v2/holds/{token}`, quotes, bookings with `hold_token`, payments | Payments | The older booking widget (`/book`, added November 2026) runs on the sample workspace. Its actions in `src/api/checkout.js` are shaped for these endpoints: `placeHold` → hold (send an `Idempotency-Key` per reserve), `releaseCheckoutHold` → `DELETE /v2/holds/{token}`, `completeCheckout` → `POST /v2/bookings` with the `hold_token`, then `POST /v2/bookings/{id}/payments` for the deposit, `emailQuote` → `POST /v2/quotes`. Its catalog and calendar would read `/v2/catalog` and `/v2/calendar`. Staff bookings don't use holds: a booking made on hold takes the seats itself. The API has no way to list holds, so the console can't show ones it didn't make. |
| Crew board's bulk actions | none | — | "Suggest crew" and "Send offers" are hidden. The API keeps no draft proposals, so each offer is made at once. `GET /v2/admin/bookings/{id}/crew-candidates` isn't used; the console works out candidates itself. |
| Customer duplicates | `GET /v2/customers/duplicates` | — | The console refuses a second record for an email itself. Matching on phone or name isn't used yet. |

## Not in the API at all

These stay on the sample workspace, and are hidden when connected:

- Company settings, staff and roles, sign-in. Keep the mock session.
- Check-in, departure and return at the dock, damage holds, no-shows. A trip ends by being marked completed.
- Named guests by age, per-guest waivers, and an experience's own booking questions. The API keeps a party size, and documents are per booking. Since batch 10 a booking made by a widget keeps the guest's answers to that widget's questions (`booking_answers`), shown on its Overview.
- Sending, editing and versioning a quote. The API prices a quote once; a new price is a new quote.
- Customer tags, dated notes, consents other than marketing, privacy requests (erasure, export) and history. The API keeps a company name and one notes field, and since batch 10 a postal code, country and language (edited in the customer dialog) and a marketing opt-in that only ever turns on, with when and where (a widget's checkout); the opt-in shows in the customer's header. A customer is archived, or deleted if nothing refers to them.
- Notifications and email (the console's outbox), webhooks, API keys, invoices for the plan.
- A yacht's description and guest guidelines for the booking widget (`yachtGuestInfo`; the specification has neither), and a photo of each marina for the dashboard's locations (connected marinas show representative water, labelled so).
- Booking flows (`bookingFlows`, added 2026-11-06 with the embed feature): how items are grouped for guests online, which is the default, nested pages and links out. Connected, the Booking flows screens show "not connected yet". Items work connected, because they're the offerings (`/v2/admin/offerings`). Book buttons & embeds are live since batch 9 as widgets, and a widget's chosen offerings stand in for a flow: "Make a widget from this flow" starts one with the flow's items. Of [embeds/backend-requirements.md](embeds/backend-requirements.md) (2026-11-13), the widgets answered the public offering details (from-price, photo, description), finding the company from a public key rather than the host, and the embed code; flow tables and endpoints are still open, and whether widgets replace them is Q6 in [embeds/widgets-backend-requirements.md](embeds/widgets-backend-requirements.md).

The full list of hidden features, with a reason for each, is `NOT_IN_THE_API`
in [src/api/source.js](../src/api/source.js).

## Production backend (December 2026)

Production runs from `IUSDS/AQUASYNC-booking-engine-backend` (commit f32de2c, the
organization's `main` d333adf plus what Vercel needs), at
`https://aquasync-booking-engine-backend.vercel.app`. How the console reaches it
is in [DEPLOY.md](../DEPLOY.md). The console was moved to its contract on 15
December 2026, checked against the code and `/openapi.json`, not yet against
live records. An older backend no longer works with it.

What changed in the API since batch 10, and what the console does now:

- **Maintenance windows are blackouts** with `kind: maintenance` (`/v2/admin/maintenance-windows` is gone). A window always blocks bookings, and has no status, kind of work or vendor. A service-log entry that names it signs it off, and signing off early moves its end, so the days left can be sold. Cancelling deletes it.
- **Cancellation steps are in whole days** (`days_before_start`). Terms kept with older bookings are still in hours; both are read.
- **Gone from the API, so hidden when connected** (`NOT_IN_THE_API`): a photo's caption, alt text and hero (the first photo is the cover); a certificate's number and issuer; a yacht category's slug, hull, propulsion, order and icon; an amenity's group and icon; a fleet's code; a tour type's default capacity, minimum notice and breakdown minutes; the order of variants.
- **New, not connected yet:** webhooks (`/v2/webhooks`, with their own `X-Api-Key`).

For the backend team. The first three need code: they are fixed values, or
read in a way that ignores the setting.

1. **Signing links point at `http://localhost:8000`.** `SIGN_BASE_URL` is never copied from the AWS secret and isn't a local override, so neither place DEPLOY_VERCEL.md names works (`secrets_manager.py`, `signing_service.py`). The console rebuilds the link on its own address; links sent any other way are broken.
2. **Guests' order links point at `http://localhost:3000`** (`GUEST_PORTAL_BASE_URL`, `config.py`). It should be the console's address: the path it adds, `/book/{key}/order?token=`, is right.
3. **Guest emails are off** (`GUEST_EMAILS_ENABLED = False`, `config.py`), so nobody is emailed an order or a signing link.
4. **Guests share one address behind the console's proxy.** Rate limits and the address kept with a signature use the last `X-Forwarded-For` entry, which is the proxy's. The API could take the guest's address from a header the proxy sends along with the admin key, and trust it only then.
5. **Migrations to confirm in production:** `customers/01_contact_details.sql` (without it every new customer is refused), `fleet/05_blackout_kinds.sql`, `pricing/04_cancellation_days.sql`, `reports/01_saved_reports.sql`, `reports/02_payouts.sql`, `quotes/02_origin.sql`, `widgets/03` and `04`.

## Backend version

Batch 10 needs the backend work described in
[embeds/reports-and-widget-backend.md](embeds/reports-and-widget-backend.md),
which on 22 November 2026 was **not committed**: it isn't on GitHub (main is
still c0f984c) or in the local checkout, so the console was built to that
document and the handoff PDF and checked against stand-ins, not the real API.
Once it lands: apply `quotes/02_origin.sql`, `widgets/03_booking_origin.sql` and
`widgets/04_orders.sql` before starting it (the widget code reads their columns),
then `customers/01_contact_details.sql`, `reports/01_saved_reports.sql` and
`reports/02_payouts.sql` (the reports say what's missing without them). Set
`SIGN_BASE_URL` to the API's address, `GUEST_PORTAL_BASE_URL` to the booking
site's (the order link is `…/book/{key}/order?token=`; its default,
`localhost:3000`, is not this app), `COMPLIMENTARY_QUOTE_ACTORS` to the staff
ids allowed to quote a comp (otherwise the console books a comp at the full price
and then takes it off), and `WIDGET_PAGE_SHELL_PATH` if the API serves the
widget page with its `frame-ancestors` header.

Batch 9 needs backend **main c0f984c** or later (7f00e6c "booking-widget": the
`widgets/01_schema.sql` and `widgets/02_cart.sql` migrations, the admin and
public widget routes). The local checkout was still at 7c34535 on 16 November
2026: pull it, run `widgets/01_schema.sql`, `widgets/02_cart.sql` and
`addons/02_equipment.sql` (without its `booking_add_ons` table, any booking with
extras fails), and restart uvicorn. The staff booking works on either version.

Batch 8 needs backend **main 7c34535** or later (the multi-region links, the
new edit and delete endpoints, `local_start_times`, crew certificate kinds and
files). The local checkout in `C:\Users\DELL\Desktop\booking-engine` was at
243a49e on 8 November 2026, which already has the reports and most deletes but
not those. Pull it and restart uvicorn before testing batch 8.

## Backend changes and issues found in batch 10

Batch 10 was first built from two documents, guessing the names they didn't
show. On 15 December 2026 every call was read against the production code and
the wrong guesses fixed: the order, its agreements and a closed cart, widget
numbers, how a document was signed, saved reports, payouts and most report
columns. The sample workspace answers in the same shapes now. Still true, or
new from that check:

- **Payouts.** The status is `paid`, `pending` or `failed`; a voided payout isn't listed, no reason is kept for voiding, and its provider id can't be used again. The API has no list of payments no payout covers, only totals, so the dialog offers the payments of the two weeks before the payout.
- **Crew report.** The API has no split of a booking between its crew and no revenue columns, so the console doesn't show them.
- **Customers.** The list leaves out postal code, country and language, so they are read when a customer is opened. A country can't be cleared once set. The customers CSV has no language unless the customer was opened first.
- **A lost order link can't be recovered** while guest emails are off.
- **Staff in reports** are the console's own staff ids, which is what the API records from `X-Actor-Id`.
- **Dates.** Overview, unsigned documents and reconciliation still count UTC days. The filter card shows preset dates by UTC "today", so late in a US evening it can show a day ahead; the service works out `period` itself, so the figures aren't affected.
- **Big exports.** A CSV over 4.5 MB fails on Vercel.
- The widget doesn't ask guests for a postal code, country or language yet, so the contacts report has them only where staff typed them in.
- Unpaid widget bookings stay on hold and never lapse on their own (the build record's §13): the seats stay taken until staff confirm or cancel. Worth a rule before widgets go live.
- `GET /book/{key}` from the API serves the app's `index.html` with the header; its scripts and styles (`/assets/…`) have to be served from the same host too.

## Backend changes and issues found in batch 9

From reading main c0f984c and testing against a stand-in that follows it. What
we asked the backend team for, and our questions, are in
[embeds/widgets-backend-requirements.md](embeds/widgets-backend-requirements.md)
(2026-11-16).

- **Fixed 2026-11-16, was breaking:** `POST /v2/bookings` now needs a `quote_id` (400 `QUOTE_REQUIRED`) and refuses `price_lines` and a different `deposit_due_cents`. The console's staff booking (`createBookingOnline` in `src/api/liveBookings.js`) now makes a quote for the customer first (`POST /v2/quotes`, valid for an hour, notes tagged `[console-booking]`) and books against it with the quote's own deposit and currency. A complimentary trip is booked at the quoted price and then made free with `PUT …/price-lines` (a Complimentary credit, no deposit); if that second step fails, the booking stays on hold at the full price and the staff member is told. This works on 7c34535 as well. Asked: comps priced in the quote, one write (C5).
- **Fixed 2026-11-16, since 7c34535:** confirming needs a payment review (409 `PAYMENT_CHECK_REQUIRED`), which the console didn't record, so every staff confirmation stayed on hold with the API's wording. See "Manual payment check" above. Asked: whether a free booking should be exempt (Q9).
- Widget quotes are ordinary rows in `GET /v2/quotes` (one per change to a guest's selection, no customer), and so are the quotes the staff booking makes. The console's quote list leaves out both, by the `[widget-guests …]` and `[console-booking]` tags in their notes, but still reads every row. Asked: a `source` on quotes and a filter (C1).
- `PUT /v2/public/widgets/{key}/cart/customer` answers with the whole cart, not only the customer as phase 3 describes. The widget reads either.
- `frame_ancestors` comes back in the widget's config, but only the booking site's hosting can send it as a `Content-Security-Policy: frame-ancestors` header. Until it does, the widget page itself refuses to show inside a website that isn't on the widget's list, which covers browsers that report the framing page.
- `/v2/public/widgets/*` answers with `Access-Control-Allow-Origin: *`, so `embed.js` can read a widget from an operator's page. The booking site has to pass `/v2/public/` through to the backend on its own origin, as the Vite dev proxy does.

## Backend issues found in batch 8

From reading main 7c34535 and testing against stand-ins that follow it.

- A report's top item is named by the offering's headline, or by its raw id when it has none (`label: offering_id`). The console names it "Yacht | Tour" instead. The reports document's sample shows a "Tour · Yacht" label the code doesn't produce.
- Resources limited to regions and yachts are saved and listed, but the reports document says the availability engine's enforcement of them wasn't tested.
- A 409 on a delete ends with the endpoint to call instead ("Archive it instead (PATCH /admin/regions/… with status: archived)"). The console takes the endpoint out and words the counts itself.
- `PATCH /v2/admin/blackouts/{id}` answers with the departures the new days close, not the blackout, and a blackout's yacht can't be changed.
- `GET /v2/admin/resources?region_id=` leaves out resources with no region (the whole company's). The console's region filter shows them, since they serve every region.

## Backend performance

The fix in [backend-performance/](backend-performance/backend-performance-report.md) landed in `243a49e`: route handlers run on the thread pool, and `db_util` reuses its connections. Checked on 29 October 2026 against the real database:

- The console's startup (134 requests) loads in about 15 s, and no request takes more than 3 s.
- Three consoles opening at once each take about as long as one.
- `/v2/calendar` makes 10 queries, however many departures it returns.

Still open:

- `/health/ready` is still `async def` and opens a database connection, so each call freezes the whole API for about 2 s. It should be a plain `def`.
- Two unit tests in `tests/test_catalog_rules.py` call `catalog_util._require_season`, which no longer exists.

## Backend issues found in batch 7

From reading `be-main` at 243a49e, and checked against a stand-in that follows
it. None of these were tried on the real database.

- `GET /v2/bookings` with `date_from` or `date_to` returns 500 (it treats the strings as datetimes).
- `POST /v2/bookings` returns 500 for an unknown `quote_id`, an unknown or inactive `pickup_location_id`, or a quote whose re-price now fails.
- `POST /v2/quotes` returns 500 for an unknown `availability_id` or `offering_id`.
- The timeline and the reschedule history given a booking reference return `[]`; they only work with the UUID. The console uses the UUID.
- `sign_url` is built from `SIGN_BASE_URL` without `/v2`, so the link 404s unless that setting ends in `/v2`. The console puts the `/v2` back. A reissued link never expires.
- A booking's `deposit_due_cents` defaults to 0. The policy's deposit isn't applied, so the console sends the priced one.
- The crew gate on confirming comes back as `code: BOOKING_CONFLICT` with `reason_code: CREW_NOT_ASSIGNED`. A document conflict's `status` field holds the document's status, not the HTTP status.
- Nothing marks a quote converted. The console treats one as booked when a booking names it (`quote_id`).
- A confirmed booking whose document is voided can't be issued it again.
- The crew service doesn't message crew about offers.

## Sales (enquiries, deals and proposals)

Connected to `/v2/admin/enquiries` and `/v2/admin/proposals`; the client's page reads `/v2/public/proposals/me`. The backend needs `migrations/sales/01_schema.sql` first: until it has it, Sales says it didn't load and the rest of the console isn't affected.

- **Nothing is emailed or texted to a client.** Finishing a proposal gives staff a link to send themselves.
- **Owners** are the console's own sample staff, as sign-in is. Connected, a proposal's "From" starts blank for the same reason.
- **Approving books nothing.** Staff book the chosen yacht from the deal. Contract and deposit are stages staff move by hand, until signing and payments are connected.
- **Two people editing one draft:** the last save wins.
