# Booking Engine — Modules

A multi-tenant yacht-charter booking backend (FastAPI + MySQL). Each business area is a module in
`app/modules/<name>/`. This page lists every module with its purpose and what it does.

**Booking flow:** catalog → availability → pricing → quote → booking → documents + payments →
confirmation → emails / webhooks. Crew staffs the trip, the day sheet shows the day, widgets is the
public guest journey, reports and the assistant read everything.

| # | Module | Purpose in one line |
|---|---|---|
| 1 | [Catalog](#1-catalog) | What the company sells |
| 2 | [Yachts & Fleet](#2-yachts--fleet) | The boats and how they are grouped |
| 3 | [Media](#3-media) | Photos and uploaded certificate files |
| 4 | [Availability](#4-availability) | Can this boat be booked at this time? |
| 5 | [Pricing](#5-pricing) | What a trip costs, what is due, what is refunded |
| 6 | [Customers](#6-customers) | Directory of people who book |
| 7 | [Quotes](#7-quotes) | A saved, expiring price offer |
| 8 | [Bookings](#8-bookings) | The reservation itself |
| 9 | [Finance](#9-finance) | Money received and refunded |
| 10 | [Documents](#10-documents) | Waivers and agreements guests sign |
| 11 | [Crew](#11-crew) | Roster, certificates, who works which trip |
| 12 | [Day Sheet](#12-day-sheet) | One-screen view of a day's departures |
| 13 | [Notifications](#13-notifications) | Booking emails |
| 14 | [Widgets](#14-widgets) | The public booking widget |
| 15 | [Reports](#15-reports) | Office numbers, exports, payouts |
| 16 | [Assistant](#16-assistant) | Admin AI sidebar |
| 17 | [Webhooks](#17-webhooks) | Real-time events to partner systems |
| 18 | [Access](#18-access) | API keys for partners |
| 19 | [Platform layer](#19-platform-layer) | Core, shared, integrations, workers |

---

## 1. Catalog
`app/modules/catalog/`

**Purpose:** the list of what the company can sell. A guest can only book an **offering**, which is a
yacht paired with an experience (tour type).

**Functionality**
- **Regions** — operating areas, each with a timezone.
- **Tour types** — experiences such as "Sunset Tour", plus **variants** (same trip, different length).
- **Pickup locations** — where guests are collected.
- **Offerings** — pair a yacht with a tour type; this is the sellable product.
- **Add-ons** — extras such as catering or a photographer, linked to tour types.
- **Resources** — limited equipment (tenders, water toys, slips) that a trip needs.
- **Public storefront** — guests see only published, sellable items; admins create, edit, publish and retire.

## 2. Yachts & Fleet
`app/modules/catalog/` (yacht and fleet parts)

**Purpose:** records everything about each vessel that affects how it can be sold. Yachts are
**chartered whole**: a booking takes the entire boat whatever the party size.

**Functionality**
- **Yacht** — capacity, turnaround time, category, home marina and region; a publish check before it can go live.
- **Specification** — technical details of the boat.
- **Categories, amenities, marinas** — reference data a yacht points to.
- **Fleets** — named groups of yachts that pass default region, marina and season to new yachts.
- **Certificates** — insurance, registration etc. with expiry dates (file upload is in Media).
- **Maintenance logs** — service history; maintenance windows block the boat in Availability.

## 3. Media
`app/modules/media/`

**Purpose:** stores and serves pictures, and the uploaded certificate files behind yacht documents and crew certificates.

**Functionality**
- Upload photos for yachts, tour types and regions; drag to reorder; the first photo is the cover.
- Files sit in a private S3 bucket. Every image is read back through the engine, which checks the tenant first. There are no public links.
- Upload, replace, serve and delete the certificate files for yacht documents and crew certificates.

## 4. Availability
`app/modules/availability/`

**Purpose:** answers "can this yacht be chartered at this time?" It owns the dated departures (slots) that customers book.

**Functionality**
- **Bookability check** — a fixed set of rules decides if a slot can be sold; every "no" comes with a reason code.
- **Search, calendar, explain** — find open slots, and see why one cannot be sold.
- **Capacity counters** — total, held and confirmed, guarded so they can never go over.
- **Holds** — a short reservation while a guest checks out; expired holds are released automatically. A hold is converted into a booking.
- **Whole-vessel exclusivity** — one hull can never be in two places at once, including its turnaround time.
- **Blackouts** — maintenance, owner use and general closures that take a yacht out of service.
- **Schedule templates** — recurring departures generated automatically, including sunset- and sunrise-anchored cruises.
- **Search cache** — 60-second cache for read speed; it is never used to decide capacity.

## 5. Pricing
`app/modules/pricing/`

**Purpose:** works out what a trip costs, how much is due now and what comes back on cancellation. Everything else asks this module for numbers.

**Functionality**
- **Seasons and rate cards** — price lists by season; the engine picks the right rate for a date.
- **Fees, taxes, gratuity** — added to the base price.
- **Discounts and credit notes** — discount codes and gift credit.
- **Price waterfall** — one fixed order of steps that builds the invoice lines.
- **Deposit and balance** — how much is due up front.
- **Cancellation terms and refunds** — the refund a cancellation would return.
- **Preview** — an admin endpoint to test a price before saving it.

## 6. Customers
`app/modules/customers/`

**Purpose:** one record per person who books. Bookings, quotes and payments point to it.

**Functionality**
- Create, edit, search, archive and delete customers.
- Email and phone are normalised in one place so the same person is recognised.
- Possible-duplicate check before creating a record. Duplicates are shown, never merged automatically.
- Widget checkout finds the existing customer by email or creates one, so a repeat guest is one customer.

## 7. Quotes
`app/modules/quotes/`

**Purpose:** a priced, expiring offer. It remembers every figure and term, so the price can be explained later. It reserves nothing.

**Functionality**
- Create a quote by running the pricing engine once and saving the answer.
- Every booking must be made from a quote. The booking gets its price from the quote, not from the caller.
- Quotes expire, can be re-priced, and convert into a booking.
- Records its origin (staff, widget) and supports complimentary quotes.
- Old widget quotes are purged by housekeeping.

## 8. Bookings
`app/modules/bookings/`

**Purpose:** the reservation: one customer, one party, one departure, one yacht.

**Functionality**
- **Create** one booking, or several at once (all-or-none) for the widget cart.
- **Lifecycle:** `hold` → `confirmed` → `in_progress` → `completed`, or `cancelled`.
- **Confirmation gates:** documents signed, a payment check recorded, crew assigned.
- **Cancel** with a refund quote; **reschedule** to another departure.
- **Edit** contact details and the invoice lines.
- **Timeline** — an append-only history of everything that happened.
- Holds the agreed total and deposit only. What was paid comes from Finance.

## 9. Finance
`app/modules/finance/`

**Purpose:** the money ledger. A booking records what was agreed; finance records what was received and refunded.

**Functionality**
- Record payments (card terminal, bank transfer, cash, other), refunds against a specific payment, and voids.
- Paid and balance figures are summed from the ledger each time they are read, so every screen agrees.
- Outstanding-balance views and per-customer payment history.
- **Payment check** — a manual review step that unlocks booking confirmation.
- Safe to retry (idempotent). There is no online payment gateway.

## 10. Documents
`app/modules/documents/`

**Purpose:** the paperwork a guest must agree to: charter agreements, waivers, safety acknowledgements.

**Functionality**
- Write **templates** with merge fields, publish them and attach them to tour types.
- When a booking is created, the text is rendered and frozen with a hash, and the guest gets a private signing link.
- A signature records who, when, from which IP and browser, over exactly the text shown.
- Decline, void and re-issue links.
- If a document is marked "required before confirmation", the booking cannot be confirmed until it is signed.
- Documents ticked at widget checkout are created already signed.

## 11. Crew
`app/modules/crew/`

**Purpose:** who works for the company, what each trip needs, and who is on each booking.

**Functionality**
- **Roster** — captains, mates, deckhands, chefs and others, with certificates and scans, hull qualifications and time off.
- **Requirements** — what a trip needs (for example a mate for more than eight guests), declared on yachts, tour types or offerings.
- **Assignments** — put a named person on a booking; status flow includes offered, accepted and declined.
- **Captain's own view** — own trips, accept or decline, and the trip sheet with no prices.
- **Confirmation gate** — a booking can require crew before it is confirmed.
- Search can show a departure as unavailable if it cannot be crewed.

## 12. Day Sheet
`app/modules/day_sheet/`

**Purpose:** the dockmaster's single screen for one day. It is read-only and owns no tables.

**Functionality**
- Lists every departure for a day with the boat, guests, crew and money still owed.
- Pulls data from bookings, crew and finance.
- Also powers the assistant's "today" and "this week" briefings.

## 13. Notifications
`app/modules/notifications/`

**Purpose:** sends the emails the engine owes people, through Amazon SES. A mailbox problem never fails a booking.

**Functionality**
- **To admins:** "New booking" and "Booking confirmed".
- **To guests:** "We have your booking" and "Your link to your booking".
- Each email is queued as a row and sent after the response; a background dispatcher retries up to 5 times.
- Guest emails are built but **switched off** by `GUEST_EMAILS_ENABLED`.

## 14. Widgets
`app/modules/widgets/`

**Purpose:** the online storefront. A widget is embedded on the operator's site or opened at `/book/{key}`, and guests book without logging in.

**Functionality**
- **Admin:** build a widget (Book Button, Item Grid or Calendar), pick offerings, brand it, publish, disable or delete it.
- **Guest journey:** browse → calendar and departures → options → live quote → cart → checkout → order.
- **Order** turns the cart into real bookings on `hold`, all or none, and only once per cart. It takes no payment.
- Guests accept terms at checkout; documents are created already signed.
- A private order page for the guest, reached with a secret token.
- Rate limiting, per-widget embedding rules and visit stats.
- Not built: online payment. Guest emails are off by default.

## 15. Reports
`app/modules/reports/`

**Purpose:** the office's read-only numbers.

**Functionality**
- Reports on bookings, revenue, sales by seller, balances owed, cancellations and refunds, crew work, equipment use, and customers.
- CSV export.
- Saved reports (a named set of filters).
- Payouts: records payment-provider or bank settlements.
- Money figures come from Finance, so reports match the finance screen.

## 16. Assistant
`app/modules/assistant/`

**Purpose:** the AI sidebar in the admin console. It never invents facts: every figure comes from the database, and Google Gemini only writes the wording.

**Functionality**
- Six one-click questions: today's briefing, manifest, payments due, bookings needing attention, available yachts, trip readiness. These always answer, falling back to a plain-rules summary if the AI is unavailable.
- Free-text chat (`/ask`) where the model chooses read-only lookups.
- Read-only: it changes nothing.

## 17. Webhooks
`app/modules/webhooks/`

**Purpose:** tells a partner's system in near real time when something happens.

**Functionality**
- A partner registers an HTTPS URL and picks events (booking created, confirmed, cancelled or moved; payment or refund; crew assigned; document signed; and more).
- Each message is signed; unsafe URLs are refused (SSRF protection).
- Events go into an outbox in the same transaction as the change; a worker delivers them and retries for about two days.
- Delivery log and replay.

## 18. Access
`app/modules/access/`

**Purpose:** issues and checks API keys, which a partner sends in the `X-Api-Key` header. The key identifies the company.

**Functionality**
- Issue, list, revoke and rotate keys; keys are stored hashed and scoped (for example `webhooks:read`, `webhooks:write`).
- Today only the webhook endpoints accept a key.
- Key management is gated by `API_KEY_MANAGEMENT_ENABLED`, which is currently `True` in `app/core/config.py`.

## 19. Platform layer

| Part | Purpose |
|---|---|
| **Core** (`app/core`) | Config, secrets, database access and transactions, cache, locks, tenant resolution from `X-Company-Id`, standard error shape, app startup and router registration. |
| **Shared** (`app/shared`) | Enums, base exceptions, time and solar helpers, contact normalisation, idempotency, outbox, booking timeline, rate limiter. |
| **Integrations** (`app/integrations`) | The four outside services: S3 (files), SES (email), Gemini (assistant), partner webhook URLs. |
| **Workers** (`workers/`) | Hold sweeper, schedule generation, nightly integrity check, notification dispatcher, widget cleanup, webhook dispatcher. |

---

*Full detail for any module is in `docs/modules/<name>.md`.*
