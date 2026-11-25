# AquaSync Backend — Reports Module and Booking Widget (Embed) Backend

**Build and fix record, by phase and step**

| | |
|---|---|
| **Scope** | The Reports module (Performance, Operations, Customer & Marketing, Accounting, Saved Reports) and the booking widget ("embed") backend (quotes, cart, orders, agreements, guest access, exclusive-yacht booking) |
| **State of the code** | Implemented and tested; **not committed** to git. Nothing has been run against a live MySQL database by the developer assistant — see [§12 Verification](#12-verification-and-what-still-needs-a-mysql-run) |
| **Test status** | 1,967 automated tests pass. 2 fail and have failed since before this work (`tests/test_catalog_rules.py`, season rules; unrelated) |
| **API prefix** | `/v2` |
| **Tenant** | Every staff call carries `X-Company-Id`; every public widget call is scoped by the widget's public key |

---

## Contents

1. [How to read this document](#1-how-to-read-this-document)
2. [Architecture and conventions](#2-architecture-and-conventions)
3. [The work at a glance](#3-the-work-at-a-glance)
4. [Part I — Booking widget (embed) backend](#4-part-i--booking-widget-embed-backend)
5. [Part II — Reports module](#5-part-ii--reports-module)
6. [Report definitions and conventions](#6-report-definitions-and-conventions)
7. [Endpoint catalogue](#7-endpoint-catalogue)
8. [Database migrations](#8-database-migrations)
9. [Configuration reference](#9-configuration-reference)
10. [Files added and changed](#10-files-added-and-changed)
11. [Deployment runbook](#11-deployment-runbook)
12. [Verification, and what still needs a MySQL run](#12-verification-and-what-still-needs-a-mysql-run)
13. [Known limitations and open decisions](#13-known-limitations-and-open-decisions)
14. [Glossary](#14-glossary)

---

## 1. How to read this document

The work happened in **phases**; each phase is a set of numbered **steps**. A step says *what the problem was*, *what was done*, and *how it behaves now*. Part I covers the booking widget — the backend that a customer's website embeds to quote, hold and book a yacht charter. Part II covers the reports behind the admin Reports screens.

Two rules ran through all of it and explain many decisions:

* **Money is never invented.** Every figure comes from the booking, its price lines or the payment/refund ledger; no report keeps its own copy of "paid".
* **Nothing is faked to make a screen look complete.** Where the system has no data for something (a customer type, a payout record, a staff directory), the report says so and derives or reports only what is real.

---

## 2. Architecture and conventions

### 2.1 Layers

| Layer | Where | Rule |
|---|---|---|
| Routes | `routes/*.py` | HTTP only: parameters in, domain errors translated to HTTP out |
| Services | `utils/*.py` | Every business rule. A service never raises `HTTPException` |
| Models | `models.py` | Request shapes (pydantic), including what is refused |
| Reports framework | `utils/report_scope.py`, `utils/report_util.py`, `utils/report_export.py` | One calendar, one set of filters, one frame, one CSV writer for all reports |

### 2.2 Cross-cutting conventions

* **Company isolation.** Every query is scoped by `company_id`. Another company's id is "not found", never "forbidden".
* **Money** is integer cents (`*_cents`), with a `currency`. Refunds and processing fees arrive **negative** so every formula is an addition (`gross + fees = net`).
* **Time.** Stored as naive UTC. Reports read it in the **company's timezone**; daylight-saving is honoured exactly (see §5.1).
* **Errors** are RFC 9457-shaped: `{"status", "code", "detail"}` with a stable `code`.
* **Public (widget) calls** use the widget's `public_key` (`wgt_…`) and capability tokens — `X-Cart-Token` (cart), `X-Order-Token` (guest order page). Only a hash of each token is stored.
* **Optional features degrade, not break.** A report that needs a new table or column works, says so in its response, and explains which migration to apply.

---

## 3. The work at a glance

### 3.1 Phases

| Phase | Area | Outcome |
|---|---|---|
| **W1** | Widget — requirements analysis and Step 1 fixes | Quote/booking origin, conversion stamping, rate limits, cleanup worker |
| **W2** | Widget — Step 2 completion | Place order, order status, agreements, customer data, C4/C5/C10, guest access and email preparation, stats, seed script |
| **W3** | Widget — review and hardening | Working signing links, signed-agreement display, evidence storage, deadlock-safe atomic orders, idempotency verified |
| **W4** | Widget — exclusive-only bookings | Shared bookings retired; whole-yacht booking; row-lock against double booking |
| **R1** | Reports — Performance (8 reports) | Daily/Monthly Sales and Bookings, by Item, by User (staff, with Online separate); filters, timezone, CSV, pagination |
| **R2** | Reports — Operations (5 reports) | Booking Details, Cancelled Bookings, Crew, Resource Usage, Underpaid |
| **R3** | Reports — Customer & Marketing and Accounting | Contacts, Customer Types, Booking Sources, Saved Reports, Payouts |

### 3.2 Test count by milestone

| Milestone | Tests passing |
|---|---|
| After widget Step 2 | 1,499 |
| After widget review and hardening | 1,546 |
| After exclusive-only bookings | 1,605 |
| After Performance reports | 1,737 |
| After Operations reports | 1,839 |
| After Customer & Marketing / Accounting | **1,967** |

(2 unrelated pre-existing failures throughout.)

---

## 4. Part I — Booking widget (embed) backend

The widget is a frontend a customer embeds on their site. Its backend lets a visitor see departures, get a price (quote), build a cart, give their details, accept the agreements and place an order — **without payment**, which is deliberately out of scope (a separate piece of work).

```
calendar → departures → quote → cart → customer details → checkout → ORDER → guest order page
                               (X-Cart-Token)                      (X-Order-Token)
```

### Phase W1 — Analysis and Step 1 fixes

**Starting point.** The frontend's requirements document (`widgets-backend-requirements.md`) was compared with the backend to list what was left.

| Step | Problem | What was done |
|---|---|---|
| **W1.1** Quote origin | A quote did not record whether staff or a visitor made it, or through which widget | Quotes now carry `source`, `widget_id` and `purpose`. Migration `quotes/02_origin.sql` |
| **W1.2** Quote filtering | `GET /quotes` listed everything | Filters by source, purpose and widget. Default became **staff offers**; `source=any`, `purpose=any` lift a filter, `widget_id` implies any source |
| **W1.3** Booking origin | A booking did not record where it came from or what the customer answered | Bookings carry `widget_id` and `booking_answers`. Migration `widgets/03_booking_origin.sql` |
| **W1.4** Conversion stamping | A quote used for a booking was not marked | Quote's `converted_at` / `booking_id` are stamped **inside the booking's transaction**, so it exists exactly when the booking does |
| **W1.5** Cleanup worker | Abandoned carts and expired widget quotes accumulated | `workers/widget_cleanup.py` tidies them in steps (carts, widget quotes, idempotency keys) |
| **W1.6** Rate limiting | Public endpoints were unthrottled | Per-IP-and-widget limits on public writes and reads, with `Retry-After` and a configurable proxy-hop count (`utils/rate_limit_util.py`) |
| **W1.7** Exclusivity tests | Hull-exclusivity logic had gaps in test coverage | Tests added for overlap windows, turnaround and the guarded insert |
| **W1.8** Documentation | Migration order was undocumented | README and migration order documented; a migration test pins the order |

### Phase W2 — Step 2 completion (everything except payment)

**Hard constraints:** no payment gateway, no Stripe, no webhooks; bookings stay on `hold`; unpaid is never marked paid; existing confirmation requirements untouched.

| Step | Requirement | What was built |
|---|---|---|
| **W2.1 Place Order (R1)** | Turn a cart into real bookings | `POST /public/widgets/{key}/cart/order`: one booking per cart item, **all on `hold`, all-or-none in one transaction** (`booking_util.create_bookings`). Customer is matched or created. A fingerprint check (`CART_CHANGED`) rejects a cart edited mid-order. Bookings are made in departure order so two orders cannot deadlock; deadlocks and reference collisions are retried. Rate limited (6/min, 20/h) |
| **W2.2 Order status (R2)** | Guest and widget must read the result | `GET …/cart/order` and the guest page `GET …/orders/me`. Status is **derived** from the bookings (`received`, `partially_confirmed`, `confirmed`, `cancelled`). A `pending` list names what is left: operator confirmation, documents to sign (with links), and payment (`available:false` — the marked future integration point) |
| **W2.3 Agreements (R3)** | Show terms before booking; sign before confirmation | Checkout returns the required agreements, rendered from the booking's own details (unknown values shown as `…`). Agreements the guest ticks are **born signed** with the server-seen IP and browser; the rest are pending with a signing link. The existing confirmation gates (`REQUIRED_DOCUMENTS_PENDING`, `PAYMENT_CHECK_REQUIRED`) are untouched |
| **W2.4 Customer data** | Carry details and consent into records | Customer matched by normalised email within the company; name never overwritten; phone filled only if empty; marketing consent only ever turns **on**, with when and source (`widget:<id>`). Migration `widgets/04_orders.sql` |
| **W2.5 C4 allowed websites** | Control where the widget is embedded | `GET /book/{key}` serves the frontend shell with a per-widget `Content-Security-Policy: frame-ancestors …` header (needs `WIDGET_PAGE_SHELL_PATH`) |
| **W2.6 C5 complimentary quotes** | Staff can issue a free quote | `complimentary_reason` on a staff quote, allowed only for actors in `COMPLIMENTARY_QUOTE_ACTORS`; recorded on the quote; the payment gate is **not** bypassed |
| **W2.7 C10 shared vs exclusive** | Charter must not be sold over guests already aboard | An exclusive charter is refused (and shown unavailable in search) when a shared departure with guests overlaps the hull |
| **W2.8 Public quote security** | Staff quotes could be read through the public quote endpoint | The public quote read now requires the quote to be one a widget made |
| **W2.9 Guest email preparation** | Emails to guests, ready for Amazon SES later | Events `ORDER_PLACED` / `ORDER_ACCESS_REQUESTED` queued through the existing outbox; guest emails built but **off** (`GUEST_EMAILS_ENABLED=False`). The email never says confirmed or paid |
| **W2.10 Secure guest access** | Guests manage their order without an account | Token shown once; only its SHA-256 hash stored; expires 7 days after the last trip; "lost link" endpoint answers 202 identically whether or not an order exists |
| **W2.11 Statistics and cleanup** | Basic widget numbers; scheduled cleanup | `GET /admin/widgets/{id}/stats` (views and journeys recorded; quotes, carts, orders, bookings counted); the cleanup worker now runs on a schedule with a Redis slot so only one process runs it; completed carts are scrubbed after 30 days |
| **W2.12 Seed script** | Test data that never touches real data | `python -m scripts.seed_test_company --company-id <id> [--dry-run|--yes]`: labelled `[TEST]`, idempotent, through the service layer |

**Public widget endpoints (all under `/v2/public/widgets/{public_key}`):** `quote`, `cart`, `cart/items`, `cart/customer`, `cart/checkout`, `cart/order` (POST and GET), `orders/me`, `orders/access-link`, `events`; plus `GET /book/{key}` (outside the `/v2` prefix).

### Phase W3 — Review and hardening

| Step | Problem | Fix |
|---|---|---|
| **W3.1 Sign link** | Generated signing links were `…/sign/{token}` (404); the route is `/v2/sign/{token}` | `build_sign_url` adds the API prefix once and never doubles it if the base already ends in `/v2`. A test checks the generated path against the application's real routes |
| **W3.2 Signed agreement display** | A signed document still showed blank "Signature / Date" lines | A **display-only** `presented_body` replaces the blank block with "Electronically signed by *name* on *date*". The stored, hashed `rendered_body` is never changed, so signatures still verify. Shown in the booking documents view and on the signing page's thank-you screen |
| **W3.3 Evidence** | Evidence needed to be secure and retrievable | Signer, time, address, browser, template id, **template version** and content hash are stored and retrievable by staff. IP (45) and browser (512) are cut to fit instead of failing a signature; the signing page's IP now comes from the trusted proxy hop, not a caller-written header |
| **W3.4 Atomic multi-charter orders** | Verified rollback, and found a hole | Real hull-guard tests show a failing second charter rolls back the first. **Hole fixed:** the document step swallowed every error, so a MySQL deadlock (which rolls back the whole transaction) would have let the rest of an order commit. Database errors now propagate; an order that keeps deadlocking answers **503 BUSY** with nothing booked |
| **W3.5 Concurrency** | Prove no double booking | Race tests show one winner among simultaneous requests for one hull |
| **W3.6 Idempotency** | Prove no duplicates | Every way of repeating an order (double click, same key, another key, read-back, lost race) returns the first order, flagged `Idempotent-Replay: true`, **without the access token**, creating nothing new. Keys are scoped per cart |

### Phase W4 — Exclusive-only bookings

**Decision:** AquaSync sells whole yachts only. No shared (per-seat) bookings.

| Step | What changed |
|---|---|
| **W4.1 Refuse shared in the API** | Every request that accepts `charter_mode` (tour types, schedule templates, departures, bookings, reschedule) returns **422** for `shared`; the service layer refuses it too |
| **W4.2 Write exclusive only** | New departures, templates and tour types are always stored exclusive, whatever is asked or the tour type says |
| **W4.3 Whole yacht per booking** | Any party size takes the whole departure; a second party cannot be added; the insured guest ceiling still applies |
| **W4.4 Existing data kept** | A stored shared departure with no guests is read as exclusive; one with guests keeps them, can still have bookings cancelled or moved, but is **not sold again** (`SHARED_NOT_OFFERED`). Nothing stored is rewritten by the code. Optional migration `tour/02_exclusive_only.sql` makes the rows match |
| **W4.5 Overlap with turnaround** | Hull is blocked from setup through breakdown **and turnaround**, regardless of experience or party size |
| **W4.6 Race closed** | `lock_hull` takes the yacht's own database row `FOR UPDATE` before the overlap probe in every path that sells or moves a hull (booking, hold, reschedule, the reservation insert). A row lock lasts until the transaction ends, so it holds across processes and without Redis. The earlier gap (Redis lock released before commit) is closed. **Needs a two-terminal MySQL check** |
| **W4.7 Cost** | Calendar and search pages read one extra query (guests aboard legacy shared departures) |

---

## 5. Part II — Reports module

### 5.1 The shared framework (`utils/report_scope.py`)

Built once so the reports cannot drift apart.

| Piece | What it does |
|---|---|
| **Company calendar** | Windows, "today" and day/month buckets use the company's timezone. The shift from UTC is written into the SQL as literal offsets computed from the zone's own rules (so it is exact across daylight-saving and needs no MySQL timezone tables) |
| **Filters** | `yacht_id`, `status`, `source`, `user_id`, `currency` — validated, parameterised, identical meaning on every report |
| **Seller kinds** | `staff` (the `X-Actor-Id` the booking was made under), `online` (widget bookings), `unattributed` (admin booking with no actor). Online is never mixed with staff |
| **One currency** | A range holding two currencies is refused (400) until `currency=` is given; amounts in two currencies are never added |
| **Pagination** | `limit` (default 1000, max 10000) and `offset`; totals in `summary` always cover every row |
| **Frame** | Every report answers with `report`, `period`, `from`, `to`, `timezone`, `currency`, `filters` (including `cancelled_rule`), `summary`, its rows, `pagination` |
| **CSV** | `format=csv` on every report: all rows (not a page), money in decimal units with a `Currency` column, a closing `Total` row, UTF-8 with BOM for Excel, formula-injection guarded |

### Phase R1 — Performance reports (8)

**Audit result:** six existed; Sales by User was missing, Bookings by User was by *customer*, there was no export, no filters, no pagination, and dates were UTC.

| Step | Work |
|---|---|
| **R1.1 Framework** | `report_scope` created (above) |
| **R1.2 Daily / Monthly Bookings** | `GET /bookings?group_by=day|month`. Counts, guests, subtotal, tax, total, collected, fees, net per bucket. Cancelled excluded unless `status` asks. Money belongs to the **booking's** bucket |
| **R1.3 Daily / Monthly Sales** | `GET /sales?group_by=day|month`. Money by the day it **moved**, refunds and fees negative. A booking paid across two months counts once in the summary and once per month |
| **R1.4 Bookings by Item / Sales by Item** | `GET /bookings-by-item`, `/sales-by-item` (+ `/columns`). 23 groupings; rewritten so each ledger figure is computed **once per booking** (it was two or three times) |
| **R1.5 Bookings by User** | **Changed to follow staff.** `GET /bookings-by-user`: each seller with their items. The old customer report moved, unchanged, to `GET /bookings-by-customer` |
| **R1.6 Sales by User** | **New.** `GET /sales-by-user`: money by the day it moved, credited to whoever made the booking |
| **R1.7 Fixes** | Timezone, currency, cancelled-booking handling standardised (see §6.3) |
| **R1.8 Export, pagination, filters** | Added to all eight |
| **R1.9 Validation** | `scripts/validate_reports.py`: read-only; re-adds figures from the tables with separate SQL and checks reports against each other. Optional indexes in `reports/optional_indexes.sql` |

**Breaking change to note:** `/bookings-by-user` now means staff and returns cents with negative fees. Frontends that expected the customer report must use `/bookings-by-customer`.

### Phase R2 — Operations reports (5)

**Audit result:** Booking Details did not exist as a report; Cancelled and Underpaid existed with gaps; Crew did not exist (and Crew Payments read columns the schema does not have); Resource Usage did not exist.

| Step | Report | What it does |
|---|---|---|
| **R2.1** | **Booking Details** `GET /booking-details` | One row per booking: customer (name, email, phone), yacht, tour, dates (UTC and local), guests, status, source, seller, subtotal + tax = total, deposit, payments, refunds, paid, fees, `outstanding_cents`, payment state. `include_payments=true` lists each payment and refund |
| **R2.2** | **Cancelled Bookings** `GET /cancelled-bookings` | Extended: paid, cancellation fee, refund due, refunded, refund still owed, retained (`paid − refunded`), and a summary. Fee and refund due come from the **policy snapshot the booking was taken under**, applied at the moment it was cancelled; no snapshot → `null`, counted in `terms_missing_count`. Weather cancellations are not charged |
| **R2.3** | **Crew** `GET /crew` | Crew Member, Item, Availabilities, Bookings, Pax, Subtotal, Tax, Total, % of Report Sum Booking Totals, Revenue Collected, Net Revenue (no affiliate columns). **Revenue is never double counted:** a booking's money is split between its crew in exact cents (`allocation=split`, default) so rows sum to the summary and percentages to 100; `allocation=full` credits everyone fully while the summary counts each booking once |
| **R2.4** | **Crew Payments fix** `GET /crew-payments` | Previously failed on any database lacking `resource_assignments.amount_cents`/`currency`. It now works without them (amounts `null`, `amount_column_present:false`) and reads them if an operator added them. **No migration required** |
| **R2.5** | **Resource Usage** `GET /resource-usage` | Per resource per departure: required units (once per departure), extras units (per booking), used, in use, available, overbooked, related bookings with amount, subtotal, tax, total paid. Lists every resource with its peak use |
| **R2.6** | **Underpaid** `GET /underpaid-bookings` | Extended: includes **completed** bookings with a balance; `payment_stage` (`pending_deposit`, `partial_payment`, `unpaid`, filterable); `deposit_outstanding_cents`; summary by stage and for completed trips |

### Phase R3 — Customer & Marketing and Accounting

**Audit result:** customers existed but without postal code, country or language; the engine records **no customer type**; booking source existed as a field only; there was **no payout/settlement data at all**; there was nowhere to save a report.

| Step | Report | What it does |
|---|---|---|
| **R3.1** | **Contacts** `GET /contacts` | One row per customer, never twice: contact details, marketing opt-in (when and where), postal code, country, language, bookings, guests, total booked, first and last booking. Postal code, country and language are new customer fields set with `PATCH /customers/{id}` |
| **R3.2** | **Customer Types** `GET /customer-types` | Customers and their bookings by type and experience. Because no type is recorded, it is **derived and labelled so**: `new_returning` (returning = had a booking before the range began) or `business_individual` (company name on record). One type per customer, so the summary counts each customer once |
| **R3.3** | **Booking Sources** `GET /booking-sources` | **Online** (widget) vs **Direct** (everything else): bookings, guests, subtotal, tax, total, total paid, fees, % of bookings. `group_by=channel|source|widget`, `time_bucket=day|month` |
| **R3.4** | **Saved Reports** `/saved` | Save, retrieve, update, delete a report name + parameters, company-wide. Only parameters the reports take are kept (never `limit`, `offset`, `format`, or tenant ids). Response includes the `path` and `query` that run it |
| **R3.5** | **Payouts** `GET /payouts` | Reports **only payouts on record**, with the provider's own id: payout date, gross payments, refunds, tax paid, fees, **net payout** (what the payout actually was) beside the computed net and the difference. Payments no payout covers are shown as **unsettled**. A payment or refund can be in one payout at most |
| **R3.6** | **Payout recording** `/admin/payouts` | `POST` records a payout from a provider statement (provider id required, never generated); `POST …/void` releases a payout entered in error. Needed because no payment provider is integrated yet |

---

## 6. Report definitions and conventions

### 6.1 Money signs

| Field | Sign |
|---|---|
| `*_cents` amounts | cents, integer |
| `processing_fees_cents`, `gross_refund_cents`, `refund_cents` | **negative** |
| Formulas | `gross_payment + gross_refund = gross_transaction`; `gross_transaction + fees = net`; `subtotal + tax = total` |
| `bookings-by-customer` | the one exception: whole currency units, positive fees (kept for compatibility) |

### 6.2 What "paid" means

`paid = recorded payments − recorded refunds`, from the finance ledger, never stored on a booking. Voided ledger rows never count. Every report uses the same expression (`payment_util`), so no two screens can disagree.

### 6.3 Cancelled bookings — one rule per report, overridable

| Report | Default |
|---|---|
| Bookings, Bookings by User, Contacts, Customer Types, Booking Sources, Crew, Resource Usage | excluded |
| Bookings by Item | counted (with `# Cancelled`), earn no money |
| All Sales reports, Booking Details, Crew Payments | included (their refunds are real money) |
| Underpaid | never (cancelled owes nothing) |
| Cancelled Bookings | only cancelled |

`status=` (repeatable) overrides the default on any report; `filters.cancelled_rule` in every response says which applied.

### 6.4 Customer type and seller (derived, not stored)

* **Seller:** `source = widget` → `online`; else `created_by` null → `unattributed`; else `staff` (named by actor id — there is no staff directory).
* **Customer type:** see R3.2. Nothing is invented; the classification is named in the response.

### 6.5 Windows and defaults

`period` accepts `all`, `last_10_days` and the Performance presets (`today`, `last_3_days`, `last_7_days`, `last_30_days`, `this_week`, `last_week`, `this_month`, `last_month`, `this_quarter`, `this_year`, `last_year`); `from`/`to` (and older `start_date`/`end_date`) are inclusive local dates.

| Default window | Reports |
|---|---|
| `last_30_days` | Performance reports, Booking Details, Crew, Booking Sources, Customer Types, Payouts |
| `this_month` | Resource Usage |
| `all` | Cancelled, Underpaid, Crew Payments, Contacts |

---

## 7. Endpoint catalogue

All report paths are under `/v2/admin/reports` and require `X-Company-Id`. "Common" = `yacht_id`, `status`, `source`, `user_id`, `currency`, `limit`, `offset`, `format`.

| Group | Endpoint | Notes |
|---|---|---|
| Overview | `GET /overview` | unchanged |
| **Performance** | `GET /bookings` (`group_by=day|month`) | Common |
| | `GET /sales` (`group_by=day|month`) | Common |
| | `GET /bookings-by-item`, `/columns` | Common; `group_by`, `report_on`, `columns` |
| | `GET /sales-by-item`, `/columns` | Common |
| | `GET /bookings-by-user` | staff; Common |
| | `GET /sales-by-user` | Common |
| | `GET /bookings-by-customer` | the former by-user report |
| **Operations** | `GET /booking-details` | `report_on`, `include_payments` |
| | `GET /cancelled-bookings`, `/columns` | |
| | `GET /crew` | `allocation`, `assignment_status`, `crew_member_id`, `report_on` |
| | `GET /crew-payments` | schema-safe |
| | `GET /resource-usage` | `resource_id`, `kind` |
| | `GET /underpaid-bookings`, `/columns` | `payment_stage` |
| **Customer & Marketing** | `GET /contacts` | `report_on`, `marketing_opt_in`, `country`, `language`, `search` |
| | `GET /customer-types` | `classification`, `group_by` |
| | `GET /booking-sources` | `group_by`, `time_bucket` |
| | `POST /saved`, `GET /saved`, `GET/PATCH/DELETE /saved/{id}` | saved configurations |
| **Accounting** | `GET /payouts` | `provider`, `status`, `group_by` |
| | `GET /payment-reconciliation`, `/{booking_id}` | unchanged |
| Other | `GET /unsigned-documents` | unchanged |
| Recording | `POST /v2/admin/payouts`, `GET /v2/admin/payouts/{id}`, `POST /v2/admin/payouts/{id}/void` | |
| Customers | `POST /v2/customers`, `PATCH /v2/customers/{id}` | now accept `postal_code`, `country`, `language` |

Frame and CSV behaviour is identical across all report endpoints (§5.1).

---

## 8. Database migrations

Apply by hand, in this order, **before** deploying code that reads them (widget files) — report files are optional and degrade gracefully.

| # | File | Adds | Needed by |
|---|---|---|---|
| 1 | `quotes/02_origin.sql` | quote `source`, `widget_id`, `purpose` | Widget Step 1 |
| 2 | `widgets/03_booking_origin.sql` | booking `widget_id`, `booking_answers`; quote conversion stamps | Widget Step 1 |
| 3 | `widgets/04_orders.sql` | orders, order items, guest tokens, daily stats; customer marketing consent columns | Widget Step 2 |
| 4 | `tour/02_exclusive_only.sql` | *housekeeping*: stored rows say `exclusive` (only empty departures; never bookings) | Exclusive-only (optional) |
| 5 | `customers/01_contact_details.sql` | `customers.postal_code`, `country`, `language` (+ indexes) | Contacts detail fields |
| 6 | `reports/01_saved_reports.sql` | `saved_reports` | Saved Reports |
| 7 | `reports/02_payouts.sql` | `payouts`, `payout_items` | Payouts |
| — | `reports/optional_indexes.sql` | suggested indexes (check `SHOW INDEX` first; not numbered) | Report speed |

Without 5/6/7 the related reports run and explain which file to apply; without 1–3 the widget code fails (it reads those columns).

---

## 9. Configuration reference

| Setting | Default | Purpose |
|---|---|---|
| `GUEST_EMAILS_ENABLED` | `False` | Guest order emails (needs SES set up). Enabling sends queued `ORDER_PLACED` events from the last 24 h |
| `GUEST_PORTAL_BASE_URL` | `http://localhost:3000` | Base of the link in guest emails (`…/book/{key}/order?token=`) |
| `COMPLIMENTARY_QUOTE_ACTORS` | empty (off) | Comma list of actor ids allowed to issue complimentary quotes; `*` for all |
| `WIDGET_PAGE_SHELL_PATH` | empty (off) | Path to the frontend `index.html` served at `/book/{key}` |
| `WIDGET_CLEANUP_AUTORUN` | `True` | Run the cleanup worker inside the app, one process per interval |
| `ORDER_ACCESS_DAYS_AFTER_TRIP` / `ORDER_ACCESS_MAX_DAYS` | 7 / 400 | Guest order link lifetime |
| `WIDGET_ORDER_CART_RETENTION_DAYS` | 30 | When a completed cart's personal details are scrubbed |
| `RATE_LIMIT_PROXY_HOPS` | 1 | Reverse proxies in front of the API (affects client-IP reading) |
| `RATE_LIMITS` | see config | `order_place` (6/60 s), `order_place_hour` (20/h), `order_read` (60/60 s), `order_access` (5/300 s), `widget_event` (60/60 s) |
| `SIGN_BASE_URL` (secret) | `http://localhost:8000` | Host for signing links; `/v2` is added automatically |

---

## 10. Files added and changed

**Widget (Part I)** — new: `utils/widget_order_util.py`, `utils/guest_notification_util.py`, `utils/widget_stats_util.py`, `utils/rate_limit_util.py`, `routes/public_widget_orders.py`, `routes/public_widget_page.py`, `routes/rate_limits.py`, `workers/widget_cleanup.py` changes, `scripts/seed_test_company.py`, migrations 1–4. Changed: `booking_util`, `signing_util`, `document_util`, `exclusivity_util`, `availability_util`, `bookability_util`, `hold_util`, `quote_util`, `customer_util`, `widget_cart_util`, `schedule_util`, `catalog_util`, `models.py`, `main.py`, `routes/documents.py`, `routes/public_widget_cart.py`.

**Reports (Part II)** — new: `utils/report_scope.py`, `utils/report_export.py`, `utils/customer_report_util.py`, `utils/payout_util.py`, `utils/saved_report_util.py`, `routes/payouts.py`, `scripts/validate_reports.py`, migrations 5–7, `reports/optional_indexes.sql`. Changed: `utils/report_util.py`, `routes/reports.py`, `utils/customer_util.py`, `models.py`, `main.py`, `report.md`, `README.md`.

**Tests (new)** — `test_exclusive_only.py`, `test_signing_presentation.py`, `test_order_integrity.py`, `test_reports_performance.py`, `test_reports_scope_export.py`, `test_reports_validate_script.py`, `test_reports_operations.py`, `test_reports_customers.py`, `test_reports_payouts_saved.py` (plus the Step 1/2 widget tests).

---

## 11. Deployment runbook

1. **Back up** the database.
2. **Apply migrations 1–3** (widget) in order; apply 5–7 now or later (reports degrade gracefully); 4 and the indexes are optional.
3. **Set secrets/config:** `SIGN_BASE_URL` (the API host), `WIDGET_PAGE_SHELL_PATH` if serving the widget page, `COMPLIMENTARY_QUOTE_ACTORS` if comps are wanted, `RATE_LIMIT_PROXY_HOPS` to match the proxy chain, Redis URL for production locks and rate limits.
4. **Deploy and restart.**
5. **Validate reports:** `python -m scripts.validate_reports --company-id <id> --from <date> --to <date>` (read-only; exit 0 = all checks pass).
6. **Smoke test in Swagger:** the Step 2 runbook (`step2-swagger-tests.md`) for the widget; `report.md` for the reports.
7. **Concurrency check (once):** two simultaneous orders for the same yacht and hour from two terminals — exactly one must succeed.

---

## 12. Verification, and what still needs a MySQL run

**What was verified automatically.** Report SQL executes for real on an in-memory database with MySQL's few functions supplied, against small companies whose figures are worked out by hand — covering calculations, timezones and daylight saving, every filter, seller kinds, cancelled rules, currency, pagination, CSV, company isolation, and the cross-report invariants (daily = monthly, by-user = whole, split crew revenue = totals, a payment is in one payout at most). The widget logic (atomic orders, idempotency, signing, exclusivity races, schema/migration drift) is covered similarly.

**What a sqlite run cannot prove — and must be checked on MySQL:**

* MySQL's real row locking between connections (the hull lock, the order's cart lock).
* Strict `ONLY_FULL_GROUP_BY` validity of every report query. One violation was found and fixed in Booking Sources; the validation script will surface any other on a real database.
* Query speed on real volumes (see `reports/optional_indexes.sql`).

---

## 13. Known limitations and open decisions

**Widget**
* Unpaid `hold` bookings never auto-expire; capacity stays held until staff act. Only IP rate limits guard abuse. A per-email cap, auto-release or CAPTCHA is a product decision.
* Online payment and AWS SES sending are **not built**; marked integration points exist (`pending` payment `available:false`, `GUEST_EMAILS_ENABLED`).
* Guest self-service cancel / pay-balance is not built.
* Complimentary quotes rely on an actor allow-list because the engine has no roles.
* No `Origin` enforcement on public writes (it would break same-origin booking sites); `frame-ancestors` covers embedding.
* The widget does not yet ask guests for postal code, country or language.

**Reports**
* **No customer type is recorded**; Customer Types is derived (new/returning, business/individual).
* **No payouts are produced by the system** until a provider is integrated; payouts are recorded from provider statements. Booking filters (yacht, source, user) do not apply to Payouts.
* Staff are named by actor id (no staff directory); attribution is only as reliable as the unauthenticated `X-Actor-Id` header.
* Resource Usage does not count active holds; money on its rows is not additive across resources (a booking using two resources appears under both; the summary counts it once).
* Reports build their rows in memory and page afterwards.
* `/bookings-by-user` changed meaning (customer → staff) — a frontend change is required.
* The overview and `unsigned-documents` still read UTC dates.
* The two failing `test_catalog_rules.py` season tests are unrelated and pre-existing.

---

## 14. Glossary

| Term | Meaning |
|---|---|
| **Embed / widget** | The customer-facing booking frontend a website embeds, backed by the public widget endpoints |
| **Hold** | A booking that reserves capacity but is not confirmed or paid |
| **Order** | One cart turned into one or more bookings, atomically |
| **Exclusive** | A charter of the whole yacht; the hull is blocked for the trip and its turnaround |
| **Turnaround** | Buffer after a trip (breakdown plus the yacht's own turnaround) during which the hull cannot be sold |
| **Idempotency key** | A client-chosen key that makes a repeated order return the first result |
| **Item** | An offering: one yacht paired with one tour type (the product that is sold) |
| **Experience** | The tour type of an item |
| **Seller / user** | Whoever made a booking: staff (actor id), online (widget) or unattributed |
| **Payout** | Money arriving from a provider or bank, with the provider's own id — distinct from a customer payment |
| **Unsettled** | Payments recorded in the ledger that no payout covers yet |
| **Saved report** | A stored report name and query parameters; running it asks the report again |
