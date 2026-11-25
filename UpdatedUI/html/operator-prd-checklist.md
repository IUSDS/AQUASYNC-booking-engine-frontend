# Operator console — PRD v2.1 implementation review

Reviewed 17 September 2026 against the supplied AquaSync PRD v2.1, section 11 (34 screens), operator workflows in section 13, and the related requirements in sections 14–24.

## Yacht-panel follow-up

The subsequent [yacht-panel corrections](yacht-panel-review.md) supersede the yacht-specific gaps below: draft creation, consistent activation checks, linked rename integrity, derived capacity, certificate attachments/warnings, amenities, role thresholds, zero buffers, gallery editing and lifecycle impact counts are now implemented in the workspace. Production storage/authentication limitations remain.

## Scope and release decision

This revision substantially expands the interactive operator UI. Changes operate on the shared in-memory workspace and are included in its existing authenticated, revision-checked private save/load. It is **not yet a production-complete multi-tenant reservation service**. In particular, displaying a role or recording a receipt is not authentication or payment processing.

The table describes delivered workspace behavior, not certification that the complete PRD is accepted. External actions are either visibly disconnected or queued as pending; the console does not fabricate successful email, payment, webhook, DNS, MFA, or signature-provider responses.

| PRD screen | Delivered workspace behavior | Remaining requirements / limits |
| --- | --- | --- |
| 1 Staff login | Existing staff sign-in/MFA preview; private workspace save identity | Tenant identity, actual recovery and mandatory owner MFA |
| 2 Dashboard | Computed exception task list, departures, active holds, linked resolution, onboarding | Real-time multi-user feeds, automated notification escalation, hold-conversion history |
| 3 Fleet | Existing yacht list plus editable fleet groups, regions, marina and timezone defaults | Fleet scoping must be enforced on server; bulk fleet import |
| 4 Yacht profile | Extended identity/specifications/safety/commercial fields; certificate readiness; capacity validation; amenities notes; lifecycle; curated/hosted/uploaded media with hero, category, alt text, caption and order | Structured amenity vocabulary/quantities; protected full-resolution asset service; certificate uploads and validation |
| 5 Maintenance | Date ranges, six window kinds, blocking flag, status, affected-booking preview, preserved reservations, service/vendor/cost/hour/next-service log | Fine-grained times, edit/cancel maintenance windows and downstream synchronization |
| 6 Tour types | List, nine editable suggested starting families, draft creation and lifecycle | Exact blueprint seed contract was not supplied; starting families require operator review |
| 7 Tour builder | Four tabs; duration variants; start bands and modifiers; per-experience typed/ordered/per-guest questions; required-doc and add-on configuration; commercial/governance fields; publication validation | Variants/add-on requirements are not fully resolved throughout checkout; membership remains future module |
| 8 Offering matrix | Explicit active/draft/missing pairs, fleet filter, inline readiness blockers, draft generation | Large-fleet pagination and bulk selection UX |
| 9 Offering detail | Capacity and party limits, crew/copy/photo/rate/season settings, activation checklist and slot count | Selected named rate card, photo override and every inheritance setting need complete downstream wiring |
| 10 Calendar | Filtered day/week/month/timeline/open-slot views; maintenance overlays; one-time/ad-hoc slot editor | Calendar drag/resizing, optimized large datasets, multi-user server conflict handling |
| 11 Timeline | Per-yacht lanes; seat vs. exclusive trips; setup/breakdown/turnaround stripes; maintenance | Overlapping shared bookings can visually overlap; cross-midnight multi-day geometry |
| 12 Slot editor | Date/time, duration, capacity, mode, price/status/reason; booked/held slot protection; closure review tasks | Detailed hold expiry and linked-booking drilldown; price override fully wired to quote resolution |
| 13 Templates | Recurrence dates/weekdays, horizon, season, sunset approximation with coordinates/IANA zone, preview skip reasons, protected existing slots, recheck and generation log | Edit-in-place dry-run modifications, astronomical/provider acceptance, variant-specific generation |
| 14 Seasons | Named ranges, overlap validation, offering and rate references | Visual year timeline and complete used-by presentation |
| 15 Rate cards | Draft/versioned rules; offering/season/day/variant/lead/party matching; specificity resolution; named winning rule and breakdown | Pricing acceptance and tie validation; full integration of variants/overrides across all booking paths |
| 16 Fees/tax/discount/credit | CRUD for scoped fees, ordered inclusive/additive tax, discount validity/stacking/limits, credit balances and redemption histories; calculated manual prices | Tax jurisdiction service; automatic discount usage increments; real gift-credit ledger and atomic redemptions |
| 17 Policies | Versioned deposit and cancellation editor; plain-language confirmation; weather policy records; booking snapshots | Full arbitrary tier ladders; nonrefundable deposit and weather policy application across every path |
| 18 Quote composer | Same booking shell; ad-hoc reason, expiry, owner threshold/approval, superseded amount history, acceptance marker, pending quote outbox | Signed expiring links, delivered emails, event history and production approval authority |
| 19 Bookings | Search, all requested major filters, sort, row selection, scoped/selected CSV, document-reminder queue | Paging for large fleets and additional bulk operations |
| 20 Booking detail | Existing tabs plus transaction history, named guest manifest, headcount, crew responses, allocations, reasoned party changes, timestamped audit, rebooking history | Complete per-guest signature evidence, staged instalment editor, universal override logging |
| 21 Manual booking | Price review, cash/invoice/comp/quote, explicit reason, capacity recheck, policy/price snapshots and cash receipt | Add-on/question wizard parity; gateway card settlement; accepted multi-role crew enforcement |
| 22 Cancel/rebook | Snapshot refund review, distinct customer/operator/weather, refund/credit/reschedule choices; resource release; replacement hold before move; expiration recheck and chain | Atomic cross-user reservations; provider refunds; separate linked replacement record where required |
| 23 Finance | Receipt references, duplicate protection, overdue sweep, dispute records, refund records, orphan acknowledgement, transaction export, internal reconciliation | Actual capture/refund/dispute webhooks, auto-collection/retries and nightly gateway reconciliation |
| 24 Crew | Employment, role/status, expiry warnings, yacht qualifications, priority/hour configuration, multiple unavailability ranges | Multiple certificate types; server jobs and full priority-based assignment ranking |
| 25 Assignment | Multi-role offers and response states, qualification/expiry/overlap/hours checks, decline flags, recorded captain override | Drag-and-drop board; live crew notification; all role quantities/thresholds in confirmation gate |
| 26 Resources | Inventory CRUD, booking allocations, overlap contention checks, cancellation/rebook release | Automated per-guest/per-variant requirements, catering and add-on reservation transactions |
| 27 Day sheet | Selected date/fleet/yacht/experience; readiness cards; sunlight mode; scoped print | Real dock payment authorization and live synchronization |
| 28 Check-in | Manual lookup; QR camera where BarcodeDetector is supported; document/balance/captain checks; actual party count and external damage reference | Universal camera support, payment-authorize flow, per-guest waivers |
| 29 Manifest | Named guests, answers/notes, yacht/crew/signature state; browser print/PDF | Branded server-generated immutable PDFs and secure delivery |
| 30 Customers | Grouped name/email history, quotes/bookings, tags, notes, consent and privacy-review queue | Verified erasure/retention execution and customer identity |
| 31 Documents | Editable drafts, published versions, retained history, existing signed-copy preview | Legally approved templates; immutable per-template/per-guest signed evidence and protected storage |
| 32 Integrations | HTTPS subscription configuration CRUD; existing event catalog and simulated delivery inspection | Secure secret provisioning/rotation, signed dispatch, filtered real delivery logs and replay |
| 33 Reports | Existing scoped reports plus fleet filtering/grouping, distinct cancellation buckets, tracked conversion, recorded-slot ratios | Audited complete occupancy/downtime denominators and multi-user historical event data |
| 34 Settings | Extended defaults, quote threshold, branding/logo/font/button preview and contrast check, staff access requests, outbox and audit | Some defaults remain configuration-only; DNS/email verification, actual staff invitation/fleet authorization/API key issuance |

## Verification performed

- Operator route and tab rendering, form/modal rendering, and generated inline-handler compilation in a DOM simulation.
- Behavioral checks for hard capacity, closed slots, blocking vs. nonblocking maintenance, pricing specificity and fee/tax calculations.
- Manual invoice booking and snapshot creation; duplicate receipt prevention; resource contention.
- Maintenance preserves confirmed bookings; expired replacement holds preserve the original booking; successful moves retain history.
- Operator weather cancellation refund approval and resource release; mutation role checks and persistence snapshot inclusion.
- Existing UI/domain tests and private-workspace API tests for identity isolation, revisions and cross-origin writes.
- No browser visual, camera-device, accessibility, multi-user concurrency, legal, or payment-provider certification.

## Required before production launch

The release gates in `prd-coverage.md` still apply. Supply the referenced engineering Blueprint v2.0, approved operator data/policies, payment account, transactional email/sender-domain access, and staff/customer identity setup. Finish and validate the remaining UI/domain work above, then implement authoritative server-side bookings, tenant roles, atomic inventory, background jobs, protected documents/media and provider integrations. Do not take real bookings through this preview.
