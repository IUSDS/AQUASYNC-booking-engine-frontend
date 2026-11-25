# AquaSync PRD v2.1 coverage and release audit

Source: AquaSync_PRD_v2.1.pdf, supplied by Hasnat. Audit date: 2026-09-12.

## 17 September 2026 operator update

The console now includes a substantially expanded operator workflow layer. See [the current 34-screen implementation checklist](operator-prd-checklist.md) for delivered behavior, verification and remaining requirements. The original inventory and launch gates below remain a historical baseline; the current checklist supersedes its operator-specific feature descriptions.

## Release decision

**Not ready for real charter bookings.** This implementation is an interactive product workspace with private database-backed save/load. It is not a complete multi-tenant booking service. The table below is a screen inventory, not a claim that every requirement has passed acceptance.

## Implemented in this revision

- Grouped operator navigation, legible forms and tables, booking work queues, resettable search and status filters.
- Distinct locally hosted exterior, interior, sunset, dolphin and dining photos; photo galleries and source credits. All photos are representative, not exact vessel photography.
- Workspace-local availability checks for insurance/experience limits, maintenance, exclusive conflicts, turnaround buffers, overlapping holds and qualified captains.
- Typed booking questions, required answers, per-guest question rendering, month navigation and hold checks.
- Guided draft/published rate rules, live price preview, non-overlapping season ranges and versioned cancellation/deposit terms.
- Recurring schedule generation with an actual preview and conflict recheck before adding slots.
- Yacht lifecycle consequences with re-accommodation flags instead of cancellation.
- Policy snapshots on new bookings, refund previews, quote expiry checks, signing timestamps and read-only signed sample documents.
- Small embeddable launcher using Shadow DOM and an isolated booking frame.
- Private saved workspace per authenticated Sites user; database revision comparison prevents silent overwrites across tabs. Explicit save/load; no browser-local storage substitutes.

## Screen inventory

Every listed surface has an interface or workflow preview. “Partial” means its complete PRD behavior is not production accepted.

| Application | Screen | PRD screen | Completion |
| --- | --- | --- | --- |
| Widget | 1 | Entry / Launcher | Partial; see gates below |
| Widget | 2 | Experience & Yacht Picker | Partial; see gates below |
| Widget | 3 | Date & Slot Selection | Partial; see gates below |
| Widget | 4 | Add-ons & Booking Questions | Partial; see gates below |
| Widget | 5 | Price Review (Quote) | Partial; see gates below |
| Widget | 6 | Hold & Guest Details | Partial; see gates below |
| Widget | 7 | Payment | Partial; see gates below |
| Widget | 8 | Confirmation | Partial; see gates below |
| Booking site | 1 | Homepage / Catalog Entry | Partial; see gates below |
| Booking site | 2 | Search Results | Partial; see gates below |
| Booking site | 3 | Yacht Detail Page | Partial; see gates below |
| Booking site | 4 | Experience (Offering) Detail Page | Partial; see gates below |
| Booking site | 5 | Availability Calendar (full page) | Partial; see gates below |
| Booking site | 6 | Checkout (full page) | Partial; see gates below |
| Booking site | 7 | Quote Page (signed link) | Partial; see gates below |
| Booking site | 8 | Policy & Legal Pages | Partial; see gates below |
| Customer portal | 1 | Magic-Link Sign-In | Partial; see gates below |
| Customer portal | 2 | Trips List | Partial; see gates below |
| Customer portal | 3 | Booking Detail | Partial; see gates below |
| Customer portal | 4 | Document Signing Page | Partial; see gates below |
| Customer portal | 5 | Profile & Consents | Partial; see gates below |
| Admin | 1 | Staff Login | Partial; see gates below |
| Admin | 2 | Admin Global Dashboard | Partial; see gates below |
| Admin | 3 | Fleet & Yacht List | Partial; see gates below |
| Admin | 4 | Yacht Profile Editor | Partial; see gates below |
| Admin | 5 | Maintenance & Blackouts | Partial; see gates below |
| Admin | 6 | Tour Type List | Partial; see gates below |
| Admin | 7 | Tour Type Builder | Partial; see gates below |
| Admin | 8 | Offering Matrix | Partial; see gates below |
| Admin | 9 | Offering Detail | Partial; see gates below |
| Admin | 10 | Calendar (Month / Week / Day) | Partial; see gates below |
| Admin | 11 | Per-Yacht Timeline | Partial; see gates below |
| Admin | 12 | Slot Editor | Partial; see gates below |
| Admin | 13 | Schedule Template Builder | Partial; see gates below |
| Admin | 14 | Seasons Manager | Partial; see gates below |
| Admin | 15 | Rate Cards | Partial; see gates below |
| Admin | 16 | Fees, Taxes, Discounts & Credits | Partial; see gates below |
| Admin | 17 | Policy Library | Partial; see gates below |
| Admin | 18 | Quote Composer | Partial; see gates below |
| Admin | 19 | Bookings List | Partial; see gates below |
| Admin | 20 | Booking Detail | Partial; see gates below |
| Admin | 21 | Manual Booking (Phone / Walk-In) | Partial; see gates below |
| Admin | 22 | Cancel / Rebook Flows | Partial; see gates below |
| Admin | 23 | Payments & Reconciliation (Finance role) | Partial; see gates below |
| Admin | 24 | Crew Management | Partial; see gates below |
| Admin | 25 | Assignment Board | Partial; see gates below |
| Admin | 26 | Resources | Partial; see gates below |
| Admin | 27 | Day Sheet (Dock Mode) | Partial; see gates below |
| Admin | 28 | Check-In | Partial; see gates below |
| Admin | 29 | Manifest (Print/PDF) | Partial; see gates below |
| Admin | 30 | Customers | Partial; see gates below |
| Admin | 31 | Document Templates | Partial; see gates below |
| Admin | 32 | Integrations (Webhooks & Events) | Partial; see gates below |
| Admin | 33 | Reports & Exports | Partial; see gates below |
| Admin | 34 | Settings & Branding | Partial; see gates below |
| Crew | 1 | Crew Login | Partial; see gates below |
| Crew | 2 | Crew Dashboard | Partial; see gates below |
| Crew | 3 | Assignment Offer / Accept-Decline | Partial; see gates below |
| Crew | 4 | Trip Detail | Partial; see gates below |
| Crew | 5 | Manifest | Partial; see gates below |
| Crew | 6 | My Schedule & Profile | Partial; see gates below |
| Crew | 7 | Offline States (cross-cutting) | Partial; see gates below |

## Remaining mandatory launch gates

1. **Production domain model and tenancy:** normalized companies, memberships, fleet scopes, offerings, slots, holds, reservations, payment lines and immutable audits. Current saved-workspace snapshots are user-scoped drafts, not authoritative booking inventory.
2. **Reservation concurrency:** atomic server transactions, exclusion/locking rules, shared-seat accounting, hold expiry jobs, idempotency keys and race-condition tests across separate customers. Client checks do not enforce cross-session inventory.
3. **Identity:** tenant staff invitations, password recovery, mandatory owner MFA, server-enforced Ops/Finance/Dock/Crew scopes, customer magic links, own-trip access and logged support grants. Sites save/load authentication does not replace these identities.
4. **Payments:** operator Stripe onboarding, Elements, webhook signature verification, SCA/requires-action flows, deposit/full-payment choice, staged collections, retries, damage authorizations, refund execution, orphaned-payment recovery, disputes, nightly reconciliation. Current monetary actions are simulations.
5. **Transactional messaging:** approved sender domain/provider, signed expiring quote and customer links, templates for all PRD notifications, scheduled balance/crew/document/certificate warnings, queue retries, delivery tracking and opt-outs. Nothing is sent by this app.
6. **Documents:** approved legal templates, protected object storage, per-guest agreement/waiver versions, signature evidence, immutable signed copies and receipts/PDF delivery. Typed sample signatures are not a deployed signing service.
7. **Availability completeness:** timezone/DST conversion, booking cutoff/horizon, season enforcement, sunset calculation from marina coordinates, schedule start bands, override source trails, buffer variants, hourly and minimum-party price bases.
8. **Commercial completeness:** nine experience seed families, duration variants, full specifications and amenities, media upload/hero/category/sort management, offering activation checks, gratuity, taxes by jurisdiction, gift-credit redemptions, promo stacking/limits, seasonal/lead-time/party-band rule resolution and publish version history.
9. **Operational completeness:** multi-role crew offers, accepted assignment requirement/recorded override, daily-hour limits, inventory-backed resource allocation, catering lead times, per-guest manifests, damage hold/check-in, date-filtered day sheets, safe replacement holds and rebooking chains.
10. **Customer completeness:** category/amenity/duration/price filters, server-rendered shareable offering pages, tenant-managed content, real contact details, signed quote state changes, customer-owned past/upcoming trips, email-based access, reschedule requests and full payment schedules.
11. **Admin completeness:** all booking filters/sorts/bulk actions, grouped customer history and email search, maintenance range/log/vendor/cost fields, headcount deadlines, configurable audit/reasons, actual exports by report scope, webhook CRUD/secrets/delivery retry and staff management.
12. **Crew offline:** installable PWA, secure trip cache, actual connectivity detection, durable queue, conflict-safe sync, assignment withdrawal and privacy-scoped offline manifests.
13. **Widget:** validate the total runtime footprint against the PRD budget. The launcher is small; the lazily loaded application is larger than 40 KB. WordPress, mobile keyboard, focus trapping, resize and content-security-policy compatibility need acceptance tests.
14. **Quality:** WCAG 2.1 AA audit, 200% text zoom, keyboard/screen-reader/mobile/tablet testing, arbitrary tenant palette contrast, signed-media expiry recovery, concurrency/failure tests and operator acceptance. Existing tests are programmatic, not a browser accessibility certification.
15. **Future scope (§27):** platform provisioning/billing, developer keys/live API/sandbox, memberships and points, marketplace, affiliate payouts, CRM campaigns, accounting sync, dynamic pricing, AI assistant, native apps, multi-currency/language, fleet maintenance accounting and channel management are not implemented production services. Existing platform/developer screens remain previews.

## External inputs required

- Operator-approved real catalog, yacht photos/specifications, charter rates and approved legal policies.
- Stripe account to connect and approved payment integration/deployment environment.
- Transactional email service and sender-domain access.
- Staff/tenant identity and MFA provider decision, including customer magic-link delivery.
- The referenced Software Design & Development Blueprint v2.0 (122 pages), which was not supplied and defines additional machine reason mappings and engineering contracts.

## Verification scope

Route/tab render checks, inline-handler compilation and targeted domain tests cover the interactive workspace. API tests cover authentication, private ownership and optimistic revision checks. They do not establish production reservation, payment, tenancy or legal-signature readiness.
