AquaSync — Yacht Charter Booking Engine

## Product Requirement Document for Design Team

Prepared for: Design Team

Purpose: Provide a clear, design-ready product requirement document for building the interfaces of the AquaSync multi-tenant yacht charter booking platform, structured by application, screen, flow, state, and deliverable.

Source of truth: Software Design & Development Blueprint v2.0 (122 pp.). Every requirement in this PRD traces to that document.

**Version:** 2.1 (navigation simplification — supersedes 2.0)

# Change Log — v2.0 → v2.1

This revision makes targeted information-architecture changes only. No functionality, screen, data model, or requirement from v2.0 has been removed — only how two areas are navigated to has changed, to reduce duplicate surfaces and keep the booking funnel as one continuous list, per the platform's own Principle 2 (§4) and status model (§7.3).

- Removed "Quotes" as a separate top-level nav item (§11.2, §21.4). Quotes are a lifecycle status of a Booking, not a separate object — they now surface as a status filter inside Bookings (Screen 19), opening the same Booking Detail shell (Screen 20) with the Quote Composer available as an action within it.
- Clarified that Calendar (Screen 10) is the single source for both scheduled activity and open availability, so no separate "Availability" screen or nav item should be built — the capacity indicators and slot states already specified there cover that need.
- Updated Screen 18 (now "Quote Composer"), Screen 19 (Bookings List), §21.4 Suggested Navigation, and §26 MVP Design Scope to reflect the above. All other sections are unchanged from v2.0.

# 1) Product Overview

AquaSync is a complete booking engine built specifically for yacht charter companies. A charter operator uses it to publish their fleet, define the experiences each vessel can run, control the calendar for every hull, quote customers, take deposits and staged payments, assign captains and crew, collect signed waivers, and manage the whole life of a reservation from first enquiry to completed trip and final settlement.

It is a multi-tenant SaaS platform: many independent charter companies run on one copy of the software, each with their own branding, domain, catalog, pricing, staff, and customers. No tenant can ever see another tenant's data.

This system should not feel like several disconnected tools. It should feel like one smooth operating platform where every role sees only what they need, at the right time, in a clean and easy-to-understand interface.

**The central idea is simple:** One booking should connect the entire operation.

A single booking record supports:

- Customer browsing, quoting, holding, and payment
- Deposit collection now and balance collection later, on a schedule
- Captain and crew assignment with qualification checks
- Signed charter agreements and waivers
- Dock check-in, trip start, trip completion
- Cancellation with a refund computed from the policy the customer agreed to
- Staff review, correction, reporting, and a full audit history

The design team should treat this as a multi-surface platform with different interfaces for different users, not as one generic dashboard.

# 2) Product Goals

The product interface must help different users complete complicated operational tasks with minimal confusion.

## Primary Goals

- Allow customers to browse a fleet, compare yachts and experiences, get a transparent quote, and book with a deposit or full payment.
- Allow customers to manage their trip after booking: sign documents, pay the balance, reschedule, or cancel with a clear refund preview.
- Allow operator staff to set up the catalog (yachts, experiences, offerings), control the calendar, and manage pricing without engineering help.
- Allow operator staff to take phone and walk-in bookings, send quotes by email, and manage the full booking lifecycle.
- Allow dock staff to run the day: departures, check-in, manifests.
- Allow captains and crew to see their assignments, accept or decline, view manifests, and mark trips started and completed — even offline at the marina.
- Allow finance staff to manage payments, refunds, payment schedules, and reconciliation.
- Prevent the two expensive mistakes of this business: double-booking a hull and confirming a trip without a qualified captain.
- Prevent user confusion around booking status, payment status, document status, crew status, and calendar conflicts.
- Make the platform feel premium, trustworthy, and operationally reliable — under any tenant's branding.

# 3) Design Challenge

This is a complex system because the same physical vessel is sold in many different ways, and many people interact with the same booking at different stages.

For example, one 65-foot catamaran in one week may run:

- A shared per-seat sunset cruise on Tuesday (multiple parties share the boat)
- A private half-day charter on Wednesday morning (one party takes the whole vessel)
- A wedding on Saturday (booked 10 months ago, paid in three instalments, with setup time, extra crew, and a signed contract)

And one confirmed private charter may need:

- A quote emailed to the customer a week before they decide
- A 15-minute hold while they check out
- A 30% deposit now and the balance 14 days before departure
- A signed charter agreement before confirmation
- A captain and a mate assigned, both qualified for that specific vessel
- A pre-departure check-in verifying documents and balance
- A weather decision 24 hours out
- A refund computed from the exact cancellation policy in force when they booked

The design challenge is to make this complexity feel simple.

The interface should guide each user with clear actions, strong status labels, helpful empty states, visible countdowns and deadlines, and step-by-step progress indicators. Constraints (capacity ceilings, turnaround buffers, crew requirements, certificate expiries) must be surfaced before they become mistakes, not reported after.

# 4) Core Product Principles

## Principle 1 — One Vessel, Many Products

The Yacht is the primary business object (the asset). The Tour Type is the primary commercial object (the experience). What a customer actually buys is their intersection — the Offering ("Sunset Cruise on Serenity").

- A tour type is defined once per company and reused across the fleet.
- A yacht is defined once, with its hard limits, media, amenities, and calendar.
- An offering is created deliberately, one yacht–tour-type pair at a time. Only offerings are sellable.

Everything in the platform resolves along one spine:

Company → Fleet → Yacht → Tour Type → Offering → Availability → Booking (with Crew, Customer, Payments, and Documents attached to the booking).

## Principle 2 — One Booking, Multiple Views

The same booking appears differently depending on the user role:

- A customer sees trip details, price breakdown, payment schedule, documents to sign, and cancellation options.
- Ops staff see the slot, the party, the crew, the tasks, and the full timeline.
- Dock staff see check-in readiness: documents signed, balance state, guest count.
- A captain sees the assignment, the manifest, and start/stop actions.
- Finance sees payments, schedule lines, refunds, and reconciliation.

The design should make every role feel like the system was built specifically for them.

**Applied in v2.1:** _A Quote is one of the states a Booking passes through (§7.3), not a separate object — so it now shares Bookings' single list and detail view instead of a duplicate one (see §11.2, §11.3 Screens 18–19)._

## Principle 3 — Cascade with Override

Almost every attribute resolves down a chain, most specific first (slot → offering → tour type → company default), hard-capped by the yacht where relevant. Every override field in the UI must show the inherited value and where it came from (e.g., "Default 12 — from Sunset Cruise tour type"). Blind override fields are how operators mis-price boats.

## Principle 4 — The Hard Ceiling

A yacht's maximum guest count is an insurance limit, not a preference. No role — including the owner — may exceed it anywhere in the product. This is the one rule with no "override anyway" affordance, ever. Copy should explain why ("Insured limit: 22 guests").

## Principle 5 — Nothing Destructive Happens as a Side Effect

Taking a yacht into maintenance, closing a slot, or pausing an offering never deletes or cancels anything. Affected bookings are surfaced as re-accommodation tasks for a human decision. Cancelling a customer's charter is always a deliberate, audited act with a refund consequence — and the refund is always previewed before it is confirmed.

# 5) Target Users and Role-Based Experience

## 5.1 Customer

A customer is someone browsing, quoting, and booking a yacht charter on the operator's website or hosted booking page. High-value decision; often on mobile; may take days to decide.

### Customer Needs

- Find the right yacht and experience quickly (date, party size, category, amenities, price).
- Understand pricing completely: base rate, add-ons, fees, taxes, gratuity, discounts — and exactly what is due now vs. later.
- Receive a quote they can consider, share with their group, and convert later.
- Book with confidence: visible hold countdown, secure payment, clear policies.
- Sign required documents digitally.
- View booking status, pay the balance, reschedule, or cancel with a clear refund preview.

### Design Direction

The customer experience should feel like a premium travel booking platform — clean, visual, reassuring, and simple. It must render beautifully under any tenant's branding (colors, logo, fonts are tenant-controlled).

## 5.2 Owner Admin (Operator Owner / GM)

Full control of the tenant: catalog, pricing, staff, refunds, branding, integrations. MFA is mandatory.

### Owner Admin Needs

- Set up fleet, yachts, experiences, and offerings without engineering help.
- Configure seasons, rate cards, fees, taxes, discounts, deposit and cancellation policies — and preview resolved prices before publishing.
- See business performance at a glance.
- Manage staff, roles, API keys, webhooks, branding, and domain.

### Design Direction

Power-user tooling that is still learnable. Rate cards are named in the source blueprint as "conceptually hard" for operators — pricing screens need guided builders and live previews, not raw tables.

## 5.3 Ops Staff

The daily drivers: calendar, bookings, phone sales, crew assignment, check-in. They cannot change pricing, issue refunds, or manage keys.

### Ops Staff Needs

- See today's departures and every open task in one place.
- Create slots, edit templates safely (preview before apply), block dates for maintenance.
- Take phone bookings, build and email quotes, and convert them.
- Assign crew with conflicts and qualifications checked automatically.
- Resolve re-accommodation tasks when a hull goes out of service.

### Design Direction

Fast, keyboard-friendly, permission-aware. Screens they cannot use are hidden, not greyed out.

## 5.4 Finance

Refunds, reconciliation, payment schedules, and financial reports. No catalog or schedule access — separation of duties by design.

### Finance Needs

- Review every payment, refund, and instalment against its booking.
- Resolve orphaned payments (paid but booking failed) — the most important alert in the product, never silent.
- Track overdue balances and disputes.
- Export financial reports.

### Design Direction

Highly structured and traceable. Every number links to a booking, a price line, or a policy snapshot.

## 5.5 Dock Staff

Runs the dock on the day, usually on a shared tablet, often in direct sunlight.

### Dock Staff Needs

- One screen for the day: every departure, hull, crew, guest count, outstanding balance.
- Fast check-in (QR or manual) that verifies signed documents and balance state.
- Printable manifest.

### Design Direction

The smallest permission set in the product. Tablet-first, sunlight-readable high-contrast mode, large touch targets, zero clutter.

## 5.6 Crew (Captain, Mate, Chef, Host, Deckhand, Divemaster)

Operational users who run the trip. They see only their own assignments and manifests — never pricing or other crews' schedules.

### Crew Needs

- See assignment offers and accept or decline quickly.
- See trip details: time, yacht, departure point, guest count, notes.
- View the manifest (guests, answered questions, signed-document status).
- Mark the trip departed and returned.
- Work at a marina with poor or no signal.

### Design Direction

Mobile-first, offline-first, action-focused. Large buttons, glanceable status, an explicit "will sync when online" queue.

## 5.7 Partner (OTA / Concierge / Affiliate)

API-only in core scope: browses catalog and availability, creates and cancels their own bookings, sees their commission. Their human-facing surface (developer portal) is future scope.

### Design Direction (future portal)

Self-service keys, live API reference, webhook delivery logs, sandbox tenant.

## 5.8 Platform Operator (AquaSync's own team)

Onboards tenants, assigns plans, gates modules, views cross-tenant usage. Cannot read tenant customer personal data without an explicit, logged support-access grant.

### Design Direction (Phase 10)

Extends the admin design language. Onboarding a new tenant must be a boring checklist, not a project.

# 6) Overall Information Architecture

The platform is divided into separate role-based applications that share one design language but have different navigation structures.

## Applications

- Booking Widget — embeddable on the tenant's own website (customer)
- Hosted Booking Site — the tenant's public catalog and checkout on their own domain (customer)
- Customer Portal ("My Trips") — post-booking self-service, magic-link login (customer)
- Admin Console — the operator's workplace (owner admin, ops staff, finance, dock staff), including a tablet-first Dock Mode for day-sheet and check-in
- Crew App — offline-capable mobile PWA (captains and crew)
- Platform Console — AquaSync operator tooling (future scope)
- Developer Portal — partner/API self-service (future scope)

## Shared Cross-App Surfaces

- Transactional emails (tenant-branded with platform fallback): quote, confirmation, documents to sign, balance reminders, pre-trip brief, weather decision, cancellation and refund, review request.
- Print/PDF artifacts: quote, receipt/invoice, manifest, signed charter agreement and waivers.

## Technical envelopes that constrain design

- Booking Widget — single embeddable script under 40 KB, style-isolated (shadow DOM), safe on any host site incl. WordPress
- Hosted Booking Site — server-rendered, SEO-indexable, fast on mobile, per-tenant custom domain
- Admin Console — desktop web app, dense and stateful, multiple staff editing the same calendar concurrently
- Crew App — installable PWA, offline-first with queued actions
- Customer Portal — magic-link authentication — no passwords to design

# 7) Global Design Requirements

## 7.1 Design Style

The product should feel:

- Premium
- Maritime-inspired (in the platform's own surfaces)
- Tenant-neutral where tenant-branded — customer surfaces must look native under any operator's colors, logo, and fonts
- Clean and trustworthy
- Operationally strong
- Modern and easy to understand

Avoid making the interface feel like a generic CRM or technical backend. Even admin screens should feel refined and organized.

## 7.2 Visual Hierarchy

Important statuses must be instantly visible. Examples:

- Quote sent / Quote expiring
- Hold active (with countdown)
- Pending payment
- Confirmed
- Deposit paid / Balance due / Balance overdue
- Documents pending signature
- Crew assignment pending
- Ready for check-in / Checked in / In progress / Completed
- Cancelled (by customer vs. by operator — visually distinct)
- Rebooked / No-show / Refunded
- Needs re-accommodation (vessel taken out of service)

## 7.3 Status System

Create one consistent status badge system used identically across all applications and emails.

### Recommended badge categories

- Success: confirmed, deposit paid, completed, refunded (settled), document signed, payment captured
- Warning: pending payment, balance due, documents pending, assignment pending, quote expiring, re-accommodation needed, certificate expiring
- Critical: balance overdue, payment failed, orphaned payment, cancelled, expired, disputed, certificate expired
- Active: hold (countdown), checked in, in progress, assignment offered
- Neutral: draft, quote, paused, archived, retired

Status colors must be consistent across customer, crew, dock, admin, and finance screens, and must never rely on color alone.

Lifecycles the badge system must cover: booking states (quote → held → pending payment → confirmed → deposit paid → balance due → checked in → in progress → completed, plus cancelled-by-customer, cancelled-by-operator, rebooked, no-show, refunded, partially refunded, expired, abandoned) · payment states (requires action → authorized → captured → refunded/disputed/failed) · schedule lines (scheduled → due → paid/overdue/waived) · crew assignments (proposed → offered → accepted/declined → completed/released) · yacht status (draft, active, maintenance, offline, seasonal layup, retired) · tour type & offering status (draft, published/active, paused, retired) · quote (draft, accepted, expired, superseded) · documents (awaiting signature, signed, expired) · maintenance windows (planned, in progress, complete).

## 7.4 UX Writing

The interface must use simple human language instead of system terms. The availability engine returns machine reason codes; design owns the human rendering — softer for customers, precise for staff.

Examples: use "Deposit due today: \$1,200 · Balance due 14 days before departure: \$2,800" instead of "payment_schedule created". Use "Free cancellation until 30 days before departure" instead of tier tables. Reason codes such as CAPACITY_UNAVAILABLE, VESSEL_UNAVAILABLE, VESSEL_IN_MAINTENANCE, PAST_CUTOFF, TOO_FAR_AHEAD, PARTY_SIZE_INVALID, CREW_UNAVAILABLE, ADDON_LEAD_TIME, RESOURCE_UNAVAILABLE, QUOTE_EXPIRED, PRICE_CHANGED, and SLOT_CLOSED/BLACKED_OUT/OUT_OF_SEASON/PRODUCT_UNAVAILABLE must each render as a plain customer-facing message and a precise staff-facing message (see the full mapping table in the source blueprint).

## 7.5 Responsiveness

- Booking widget: mobile-first, responsive inside any host page width.
- Hosted booking site: desktop and mobile responsive; fast on mobile at the dock.
- Customer portal: desktop and mobile responsive.
- Admin console: desktop-first.
- Dock Mode (day-sheet + check-in): tablet-first, sunlight-readable.
- Crew app: mobile-first (phone).

## 7.6 Accessibility

- WCAG 2.1 AA across all surfaces.
- Clear contrast — including under arbitrary tenant brand palettes (define minimum-contrast fallbacks).
- Large readable text; touch-friendly targets on mobile and tablet.
- Keyboard-friendly forms and tables in admin.
- Clear error messages; descriptive labels; alt text as a first-class field in the media manager.
- Never communicate status by color alone.
- Every date-time shows its timezone explicitly (fleets can span zones).

# 8) Booking Widget Requirements

## 8.1 Widget Purpose

The widget is the conversion engine embedded directly in the tenant's existing website. It must feel native to the tenant's brand, survive any host-page CSS, and stay within a strict size budget — every component must earn its place.

## 8.2 Main Screens

### Screen 1: Entry / Launcher

Purpose — Invite the visitor into booking without leaving the tenant's site.

- Launch button or inline embed (tenant chooses)
- Entry variants: date-first, product-first, or single-offering deep link
- Tenant branding applied via theme tokens

_Design Notes — The widget opens in a style-isolated container. It must be drop-in safe on a WordPress page._

### Screen 2: Experience & Yacht Picker

Purpose — Let the visitor choose what to book.

- Offering cards: hero image, yacht name, experience name, duration, from-price, capacity
- Category and amenity filter chips
- "Private charter" vs. "per-seat" indication on each card

_Design Notes — Compact card layout; avoid technical vessel data here._

### Screen 3: Date & Slot Selection

Purpose — Pick a bookable date and time for the chosen offering.

- Compact month calendar with bookable-day indicators
- Slot list: time, remaining seats (shared) or "Private — whole vessel" (exclusive), price
- Unbookable slots shown with the human reason message (see 7.4)
- Party-size input with adult / child / infant tiers where per-person

_Design Notes — Sunset cruises drift with the sunset across the year — always show the actual computed departure time, never a generic "6 PM"._

### Screen 4: Add-ons & Booking Questions

Purpose — Configure the trip.

- Add-on selector with quantity limits, price deltas, and lead-time lockouts ("needs 24h notice")
- Inventory-limited add-ons show remaining availability
- Duration-extending add-ons (e.g., "extra hour") clearly flagged as changing the schedule
- Booking questions renderer: text, choice, number, date, yes/no; per-guest variants where required

_Design Notes — Guided, not a long form. Required items clearly marked._

### Screen 5: Price Review (Quote)

Purpose — Show the complete, transparent price before any commitment.

- Full line-by-line breakdown in fixed order: base rate → seasonal/day modifiers → add-ons → crew/fuel surcharges → mandatory fees → taxes (inclusive or additive per tenant setting) → gratuity (editable within configured bounds) → discounts / promo code → credits & gift certificates
- Total, split into "Deposit due today" and "Balance due later" with the due date
- Cancellation policy summary in plain language, incl. the weather exception
- "Email me this quote" action (creates a saved quote with an expiry)
- Continue to reserve button

_Design Notes — Pricing must be transparent; the customer should never feel surprised at checkout. This price-breakdown component is reused everywhere (checkout, portal, receipts, refunds) — get it perfect once._

### Screen 6: Hold & Guest Details

Purpose — Reserve the capacity and collect details while the clock runs.

- Visible hold countdown (default 15:00, tenant-configurable) — persistent, calm, not alarming
- Contact details; per-guest details where the tour type requires them
- Consent checkboxes; terms and cancellation acknowledgement
- Documents-to-sign notice (charter agreement / waiver prepared)

_Design Notes — If the hold expires, offer a graceful restart, not a dead end._

### Screen 7: Payment

Purpose — Take the deposit or full amount.

- Embedded card payment (Stripe Elements) styled to tenant tokens
- Deposit amount emphasized when a deposit policy applies
- Secure-payment trust indicators
- On decline: clear retry with another card — the hold is kept until its natural expiry

_Design Notes — Checkout must be clean and confidence-building. No distractions._

### Screen 8: Confirmation

Purpose — Confirm the booking and set expectations.

- Confirmation message and human-readable booking reference
- Yacht, experience, date/time (with timezone), departure point
- Payment status and payment schedule summary (deposit paid ✓, balance due date)
- Documents-to-sign CTA
- Add to calendar
- "Manage your trip" link (customer portal)

_Design Notes — This screen must clearly tell the customer what happens next._

# 9) Hosted Booking Site Requirements

## 9.1 Hosted Site Purpose

The tenant's public catalog and checkout on their own domain (their subdomain or a custom domain). Pages are indexable, shareable, and fast on mobile. Everything in the widget flow exists here as full pages, plus a browsable catalog.

## 9.2 Main Screens

### Screen 1: Homepage / Catalog Entry

- Tenant hero (imagery/video and copy — tenant-managed)
- Date, party size, and experience-type entry
- Featured yachts and experiences
- Popular departure points
- Trust indicators; legal footer (tenant terms, policies)

### Screen 2: Search Results

- Filters: date, party size, duration, yacht category, amenities, price band
- Result cards: image, yacht name, experience, capacity, length, from-price, availability indicator, view details
- Sort: recommended, price, capacity

### Screen 3: Yacht Detail Page

- Media gallery: photos, video, virtual tour, deck plan (hero-led; categorized exterior/interior/cabin/action)
- Specification block, grouped exactly as operators enter it: dimensions · identity (builder, year) · propulsion & speed · accommodation (cabins, berths, heads) · capacity & safety
- Amenity grid with quantities and notes ("2 paddleboards", "AC in salon only")
- The experiences this yacht runs (offering cards)
- Departure point / marina
- Policies summary

_Design Notes — Should feel like a luxury travel listing. The booking CTA stays reachable while scrolling. Measurement units follow the tenant setting (imperial/metric)._

### Screen 4: Experience (Offering) Detail Page

- Per-offering photos and copy
- Duration variants (e.g., 4h / 6h / 8h) with price differences
- What's included; available add-ons preview
- Party size range; private vs. shared clearly stated
- Deposit and cancellation summary; weather policy reassurance
- Availability calendar CTA

_Design Notes — One tour type on two different yachts is two different pages with different capacity, price, and photos — never blur them._

### Screen 5: Availability Calendar (full page)

Same content as Widget Screen 3, full-page layout with month navigation.

### Screen 6: Checkout (full page)

Same flow as Widget Screens 4–8 in a full-page, step-indicator layout.

### Screen 7: Quote Page (signed link)

Purpose — The page a customer opens from a quote email; the sales artifact for phone-led charter sales.

- Tenant-branded quote header with quote reference and expiry countdown
- Trip summary: yacht, experience, date/time, party
- Full line-by-line price breakdown with deposit/balance split
- Policy summary the customer is agreeing to
- "Accept & book" CTA → standard hold-and-pay path
- Expired state: clear message + "request an updated quote"

_Design Notes — A \$6,000 decision is rarely made in one session. This page is shared with spouses and groups — it must stand alone and print cleanly._

### Screen 8: Policy & Legal Pages

Cancellation policy, weather policy, terms — rendered from the tenant's policy library in plain language.

# 10) Customer Portal ("My Trips") Requirements

## 10.1 Portal Purpose

Post-booking self-service. Authentication is by magic link (emailed sign-in link) — there are no passwords to design.

## 10.2 Main Screens

### Screen 1: Magic-Link Sign-In

Key Elements — Email entry → "check your inbox" state → link-expired state.

### Screen 2: Trips List

- Upcoming trips with status chips and next-action hints ("Balance due in 5 days", "1 document to sign")
- Past trips
- Saved quotes with expiry countdown and convert CTA

### Screen 3: Booking Detail

- Trip summary (yacht, experience, date/time with timezone, departure point, party)
- Payment schedule tracker: deposit paid ✓ → balance due (date, amount, Pay Now) → damage hold at check-in (explained)
- Documents to sign, with status per document
- Price breakdown (snapshot — exactly what was agreed)
- Reschedule request
- Cancel flow with refund preview: show the computed refund from the policy the customer agreed to, before they confirm
- Contact operator / support

_Design Notes — The refund preview is a trust moment: show the tier that applies and the resulting amount in plain language._

### Screen 4: Document Signing Page

- Document rendered with tenant letterhead
- Signature capture; date/time stamp
- Signed state is immutable — show "Signed on {date}" with download

### Screen 5: Profile & Consents

Key Elements — Contact details, marketing/privacy consents, language preference.

# 11) Admin Console Requirements

## 11.1 Admin Console Purpose

The operator's workplace and the platform's control center. Staff monitor, configure, sell, correct, assign, check in, reconcile, and resolve issues here. Navigation, actions, and even table columns are permission-aware by role (owner admin, ops staff, finance, dock staff) with optional fleet scoping.

## 11.2 Admin Navigation

Suggested main navigation:

- Dashboard
- Calendar (covers both scheduled activity and open availability — see Screen 10 design note)
- Bookings (includes quote states — see Screen 19)
- Day Sheet (Dock Mode)
- Fleet & Yachts
- Experiences (Tour Types)
- Offerings
- Pricing
- Crew & Resources
- Customers
- Payments (finance)
- Documents
- Integrations (webhooks)
- Reports
- Settings

**v2.1 change:** _Quotes is no longer a separate nav item (was between Bookings and Day Sheet in v2.0). Quotes are a status within the booking lifecycle (§7.3) and are now reached by filtering Bookings — one list, one detail pattern, for the full funnel from first quote to completed trip. See Screens 18–19 below._

### Screen 1: Staff Login

Key Elements — Email + password; MFA step (mandatory for owner admin); forgot password.

### Screen 2: Admin Global Dashboard

Purpose — Show the health of today's operation and everything needing attention.

- Today's departures (count + list preview)
- Task center: re-accommodation tasks, unassigned mandatory crew, documents unsigned before trips, overdue balances, expiring certificates, orphaned payments
- Revenue and bookings summary
- Hold-conversion indicator
- Onboarding checklist (until setup complete)

_Design Notes — Prioritize exceptions and urgent tasks, not just statistics._

### Screen 3: Fleet & Yacht List

- Fleet groupings (e.g., "Sarasota Sportfish") with region and home marina defaults
- Yacht cards/rows: photo, name, category, capacity, status chip (draft / active / maintenance / offline / seasonal layup / retired), certificate warnings
- Add yacht CTA

### Screen 4: Yacht Profile Editor

Key Elements (tabbed — never one long form)

- Identity: name, hull ID, registration, category, fleet, region, home marina, timezone override
- Specifications: grouped fields — dimensions, identity (builder/model/year), propulsion & speed, accommodation, capacity & safety (insured limit, certified capacity, min crew, life jackets), commercial (fuel policy, pets, smoking, accessibility notes)
- Media: drag-and-drop upload, hero selection (exactly one), categories, captions, alt text, sort order
- Amenities: picker from tenant vocabulary with quantity and note
- Documents & Certificates: registration, insurance, survey — with expiry dates and warning states
- Crew Requirements: baseline roles (captain, mate…), quantities, thresholds ("mate required above 12 guests")
- Turnaround: minutes between charters, with plain-language explanation of its calendar effect
- Status & lifecycle: status control with consequences explained ("taking this yacht offline will make 6 future slots unbookable — 2 have confirmed bookings")

_Design Notes — The guest ceiling is derived from insured/certified limits and displayed as read-only with its explanation. Publishing is blocked until category, capacity, and mandatory certificates are valid — show a publish-readiness checklist._

### Screen 5: Maintenance & Blackouts

- Maintenance windows: kind (scheduled / unscheduled / haul-out / survey / owner use), date range, reason, blocks-bookings toggle, status
- Affected-bookings warning before saving: list of confirmed bookings overlapping the window → creates re-accommodation tasks
- Maintenance logs: work done, vendor, cost, engine hours, next service due
- Blackouts (non-maintenance closures) with the same affected-bookings pattern

_Design Notes — Nothing is deleted or auto-cancelled; the design must make that promise visible._

### Screen 6: Tour Type List

Key Elements — Experience cards with status (draft / published / paused / retired), charter mode, duration, linked offerings count. The nine seeded experience families are available as starting templates at onboarding.

### Screen 7: Tour Type Builder

Purpose — The richest configuration surface in the platform: define the experience once for the whole fleet.

Key Elements (four tabs mirroring the product model)

- Commercial: capacity basis (per person / per charter / per hour / per person with minimum), default capacity, deposit policy, cancellation policy, membership pricing (module-gated)
- Operational: duration and variants (label, minutes, permitted start band, price modifier), minimum turnaround, setup/breakdown minutes, charter mode (shared / exclusive), crew requirements, resource requirements, departure points
- Experience: permitted add-ons (with price overrides and required flags), booking questions builder (typed, ordered, required, per-guest), itinerary copy, media, required documents
- Governance: booking window, cutoff, lead time, weather policy (decision window, refund treatment, captain-delegated toggle), eligible yacht categories, age/safety rules

_Design Notes — Publishing requires duration, capacity basis, cancellation policy, a description and at least one image — show a readiness checklist. Question builder works like a form builder, not a schema editor._

### Screen 8: Offering Matrix

Purpose — The conceptual heart of setup: which yachts run which experiences.

- Matrix: yachts down, tour types across; toggle a cell to create an offering
- Cell states: not offered / draft / active / paused / retired / blocked with reason (category ineligible, capacity conflict, no qualified crew, no resolvable price)
- Bulk generate-then-prune for onboarding

_Design Notes — An empty cell simply means "not sellable." Blocked cells must explain themselves inline — this screen teaches operators the whole model. Design a scale pattern (grouping by fleet, filters) for large fleets._

### Screen 9: Offering Detail

Purpose — Configure the intersection: this experience on this yacht.

- Capacity override — showing the inherited default and the yacht's hard ceiling
- Crew override — showing what it overrides
- Party size min/max
- Per-offering photos and copy
- Active rate card selector; operating season
- Schedule templates list for this offering
- Activation readiness checklist (requirements satisfied, price resolvable today)

### Screen 10: Calendar (Month / Week / Day)

Purpose — The operator's view of everything sellable and everything blocked.

- Month/week/day views, filterable by fleet, yacht, and experience
- Slot chips with capacity indicator (confirmed / held / total) or exclusivity marker
- Maintenance and blackout overlays
- Create one-time slot; create ad-hoc charter window (the normal path for weddings, corporate, custom)

**Design Notes (v2.1):** _This is the single source for both scheduled bookings and open availability. Do not build a separate "Availability" screen — the confirmed/held/total capacity indicators and slot states specified here already serve that need. If a faster "what's open" scan is wanted, add it as a view toggle within this screen, not a new nav item._

### Screen 11: Per-Yacht Timeline

Purpose — Answer "what is this hull doing this week?" — the screen that prevents double-bookings.

- One horizontal lane per yacht, time across
- Visually distinct patterns: per-seat slots (with fill level) vs. exclusive reservations with turnaround buffers drawn (setup → guest window → breakdown → turnaround)
- Maintenance/blackout shading
- Conflict highlighting

_Design Notes — Staff must be able to see why an apparently free gap is not sellable (the buffer). This is the single most important operational visualization in the product._

### Screen 12: Slot Editor

Key Elements — Date/time (local, zone-labelled), capacity, charter mode, price override (showing the rate-card price it overrides), status (open / closed), holds visible with expiry, linked bookings.

### Screen 13: Schedule Template Builder

Purpose — Generate recurring departures safely.

- Recurrence rule, start band, duration variant, capacity, generation horizon (default 120 days), operating season
- Sunset-anchored option: departure computed from sunset per date for the marina's coordinates
- Preview-before-apply: a dry-run diff showing exactly what would be created, modified, or in conflict — nothing is written until confirmed
- Generation-run log

_Design Notes — The preview diff is what makes schedule editing safe for non-technical staff. Templates never overwrite slots that carry bookings or holds — say so in the UI._

### Screen 14: Seasons Manager

Key Elements — Named date ranges (High, Shoulder, Low, Holiday, species seasons) on a year timeline; overlap validation; used-by references.

### Screen 15: Rate Cards

Purpose — Pricing without an engineer. Named a key usability risk in the blueprint — design with extra care.

- Versioned, dated rate cards per offering (or tour-type default) with draft → published flow
- Entry editor: season × day-of-week × variant × lead-time band × party-size band × price basis and amount — with the specificity rule ("most specific wins") explained visually
- "What would this cost?" live preview: pick sample dates and party sizes, see the resolved price and which entry won
- Publishing next year's prices never changes existing bookings — state this

_Design Notes — Prefer a guided rule builder over a raw grid wherever possible; test with real operators before build._

### Screen 16: Fees, Taxes, Discounts & Credits

- Fee rules: fixed/percentage, per booking/person/hour, taxable toggle, scope (company / tour type / offering)
- Tax rules: rate, jurisdiction, inclusive vs. additive, what it applies to, ordering
- Discounts: code or automatic, validity window, usage limits, stacking rules, scope
- Credit notes & gift certificates: balance, expiry, redemption history

### Screen 17: Policy Library

- Cancellation policies: tier ladder editor (hours-before → refund %) with live plain-language preview ("Free cancellation until 30 days before…"), weather exception behaviour
- Deposit policies: none / percent / fixed / full; refundability
- Weather policies: decision window, refund treatment, captain-delegated flag

_Design Notes — Policies are versioned and snapshotted onto bookings; the editor must warn that changes affect only future bookings._

### Screen 18: Quote Composer

Purpose — The sales-led path: build, send, track, convert a quote — reached from the Bookings list (Screen 19), not a separate top-level module.

- Quote states surfaced as a Bookings filter: draft / accepted / expired / superseded, with expiry countdowns shown on each row
- Quote composer: offering + slot + party + add-ons → full breakdown; ad-hoc line items with required reason (custom experiences); approver step above a configurable value threshold
- Send by email; copy signed link; superseding re-quote

**Design Notes (v2.1):** _Quotes are a status within the booking lifecycle (§7.3), so they share Bookings' single list and Booking Detail shell (Screen 20) instead of a duplicate list-and-detail pair. Opening a quote row goes straight to Booking Detail with the composer available as an action; "Accept & book" simply advances the same record's status. This keeps one place to search, filter, and act on anything from a first quote to a completed trip._

### Screen 19: Bookings List

Key Elements — Search (reference, customer, yacht); filters (status — including quote states draft / accepted / expired / superseded — date range, yacht, experience, channel, payment state, flagged); status badges; row → detail; export.

### Screen 20: Booking Detail

Purpose — The complete record of one reservation — the screen every role converges on.

Key Elements (tabs)

- Overview: trip summary, status, channel, next actions
- Guests & Answers: party composition, per-guest details, question answers
- Price & Payments: the snapshotted line-by-line breakdown; payments with gateway references; payment schedule with per-instalment status; refunds
- Documents: agreement/waiver status, signed copies
- Crew & Resources: assignments with states; assign/replace with conflict checking
- Timeline: every status transition with actor, reason, and timestamp — one narrative, audit-grade
- Actions: record payment, resend documents, edit party size (re-prices per-head component up to cutoff), cancel, rebook, mark no-show; every override records actor + reason

_For a booking still in a quote state, the same Overview and Actions areas host the Quote Composer (send, copy link, re-quote) — see Screen 18._

### Screen 21: Manual Booking (Phone / Walk-In)

Purpose — Staff booking that works even when the payment gateway is down.

- Offering → slot → party → add-ons → questions → price
- Settlement method: card / invoice / cash / comp
- Capacity override within the yacht ceiling only, with recorded reason
- Skips self-service steps but never skips policy snapshotting

### Screen 22: Cancel / Rebook Flows

- Cancel: refund preview computed from the snapshotted policy, shown before confirmation; operator-weather-cancellation branch (full refund/credit/reschedule) visually distinct from customer cancellation; reason required
- Rebook: pick the new slot → new slot is held before the old one is released; fee handling per policy; the rebooking chain visible on both bookings

### Screen 23: Payments & Reconciliation (Finance role)

- Payments ledger with states; refunds with policy links; disputes
- Payment schedule sweep results; overdue queue
- Orphaned payments alert queue (payment captured but booking failed) — the most critical alert in the product; resolve to complete-booking or auto-refund, always with a staff acknowledgement
- Nightly reconciliation status (captured − refunded = paid amount)
- Exports

### Screen 24: Crew Management

- Crew list: roles, employment type, status
- Certificate tracker: licences with expiry dashboard (60/30/7-day warnings); expired = automatically ineligible — show this consequence
- Yacht qualifications per crew member with priority ("regular skipper first")
- Unavailability calendar (time off, sickness)

### Screen 25: Assignment Board

Purpose — Staff every trip that needs crew.

- Board of upcoming trips needing roles vs. eligible crew
- Drag-and-drop assignment with inline conflict warnings: overlapping trips, expired certificate, missing qualification, daily-hour limits
- Assignment states: proposed → offered → accepted / declined → completed / released
- Confirmation blocker surfaced: a trip requiring a captain cannot be confirmed without an assignment or an explicit recorded override

### Screen 26: Resources

Key Elements — Resource inventory (tenders, water toys, slips, gear) with quantities; requirements per tour type/offering; booking-level allocations; contention warnings ("4 e-foils owned, 5 requested for Saturday afternoon").

### Screen 27: Day Sheet (Dock Mode)

Purpose — The dockmaster's single screen for the day.

- Every departure for the date: time, hull, experience, captain/crew, guest count, outstanding balance, document status, check-in state
- Tablet-first layout; sunlight-readable high-contrast mode; large targets
- Print view

### Screen 28: Check-In

- QR scan or manual lookup
- Readiness verification: documents signed ✓, balance state (with pay-now path), party count vs. booked
- Damage-hold authorization step where configured
- Check in → status moves to checked in; blocked state lists exactly what remains

### Screen 29: Manifest (Print/PDF)

Key Elements — Trip, hull, crew, guest list with per-guest details and question answers, emergency notes, signature status. Clean print layout.

### Screen 30: Customers

Key Elements — Customer list (search by name/email); customer 360: bookings, quotes, consents, tags, notes; privacy actions (erasure request handling with clear consequences messaging).

### Screen 31: Document Templates

Key Elements — Charter agreement / waiver / safety briefing templates with tenant letterhead; versioning; which tour types require which documents; signed instances are immutable.

### Screen 32: Integrations (Webhooks & Events)

Key Elements — Webhook subscription CRUD with secret management; delivery log with filtering, payload inspection, retry status, one-click replay; event catalog documentation page.

### Screen 33: Reports & Exports

Key Elements — Revenue by fleet / yacht / experience / channel; occupancy and downtime by vessel; operator-cancelled vs. customer-cancelled kept separate; weather-cancellation bucket; quote-to-booking conversion; date and fleet filters; CSV exports.

### Screen 34: Settings & Branding

- Company settings: currency, locale, timezone, measurement system, hold duration, generation horizon, default policies, booking-reference format, tax-inclusive display
- Branding editor with live widget preview: logo, colors, fonts, corner radius, button style
- Domain: subdomain + custom-domain setup with status states (pending DNS, certificate issued)
- Email sender and template overrides; document letterhead
- Staff & roles management (invite, role, fleet scoping); API keys
- Plan, billing, and module toggles (module-gated features appear only when entitled)

# 12) Crew App Requirements

## 12.1 Crew App Purpose

The captain's and crew's operational surface: assignments, manifests, and trip actions — on a phone, at a marina, often with poor or no signal. Offline-first is a design requirement, not an enhancement.

## 12.2 Main Screens

### Screen 1: Crew Login

Key Elements — Email + password; forgot password; installable-PWA prompt.

### Screen 2: Crew Dashboard

- Today's trips (time, yacht, role, status)
- Assignment offers awaiting response (accept / decline)
- Certificate expiry alerts for the crew member's own licences
- Offline indicator + queued-actions count

### Screen 3: Assignment Offer / Accept-Decline

- Trip summary: date/time, yacht, role, duration, departure point
- Accept and Decline actions with confirmation
- Response states: accepted ✓ / declined / offer withdrawn

_Design Notes — Error and withdrawal messages must be human ("This trip has been assigned to another captain")._

### Screen 4: Trip Detail

- Status, yacht, date/time (zone-labelled), departure point/marina, guest count, trip type
- Itinerary notes; special requests from booking answers (where permitted)
- Weather-decision status where a decision window applies
- Depart / Return actions (drive in-progress / completed)
- Contact operations

### Screen 5: Manifest

Key Elements — Guest list with per-guest details, question answers relevant to operations (dietary, accessibility, licence-held), signed-document status per guest, emergency notes.

### Screen 6: My Schedule & Profile

Key Elements — Upcoming accepted trips; own certifications with expiry; profile basics (photo, contact).

### Screen 7: Offline States (cross-cutting)

- Explicit offline banner
- Cached trips and manifests readable offline
- Actions (accept, depart, return) queue with a visible log ("2 actions will sync")
- Conflict-safe retry messaging

# 13) Key User Flows for Design

## 13.1 Customer Booking Flow (Widget / Hosted Site)

- Customer browses the fleet and experiences.
- Customer picks an offering, a date, and a party size; the calendar shows bookable slots (unbookable ones carry a human reason message).
- Customer configures add-ons and answers booking questions.
- System shows the full price breakdown with deposit due now vs. balance due later (a quote is created).
- Customer reserves; a 15-minute hold countdown begins.
- Customer enters guest details, accepts terms; documents are prepared.
- Customer pays the deposit or full amount.
- Booking is confirmed: reference, receipt, calendar file, documents-to-sign, portal link.

_Design Focus — Guided journey; transparent pricing; visible countdown; obvious next steps after confirmation._

## 13.2 Quote-to-Book Flow (Phone / Sales-Led)

- Staff builds a quote in admin (offering, slot, party, add-ons; ad-hoc lines for custom trips).
- Quote is emailed to the customer with a signed link.
- Customer opens the branded quote page, reviews the breakdown, policies, and expiry.
- Customer accepts → standard hold-and-pay path.
- Staff sees the same booking's status change to accepted within Bookings; no separate list to check.

_Design Focus — The quote page must stand alone (shared with a group, printed); expiry is prominent; conversion is one clear action._

## 13.3 Hold Expiry / Payment-Failure Recovery Flow

- Hold countdown reaches zero or payment is declined.
- On decline: the hold is kept until natural expiry — customer retries with another card.
- On expiry: capacity is released; customer sees a graceful restart ("Your reservation window ended — check availability again").
- If the price or quote changed on retry: show old vs. new totals, never a blank failure.

_Design Focus — Never a dead end; never a silent price change._

## 13.4 Admin Calendar & Template Flow

- Staff opens the calendar or per-yacht timeline.
- Staff creates a one-time slot, an ad-hoc charter window, or edits a recurring template.
- For templates: system shows a preview diff — slots to be created, modified, conflicted.
- Staff confirms; generation runs; the log records what happened.
- Slots with bookings or holds are never overwritten.

_Design Focus — Preview-before-apply makes schedule editing safe for non-technical staff._

## 13.5 Maintenance & Re-Accommodation Flow

- Staff schedules a maintenance window (or blackout) for a hull.
- Before saving, the system lists every confirmed booking that overlaps.
- Staff confirms; overlapping slots become unbookable (nothing is deleted or cancelled).
- A re-accommodation task is created per affected booking.
- Staff resolves each task: rebook to another slot/hull, or cancel with the operator-cancellation refund path.

_Design Focus — The system never cancels a customer as a side effect; the task list makes the human decision easy to execute and audit._

## 13.6 Crew Assignment Flow

- A booking is confirmed for a tour type that requires a captain (and possibly more roles).
- The assignment board shows the trip with unfilled roles.
- Staff assigns an eligible crew member (conflicts, expired certificates, and missing qualifications are blocked inline).
- Crew member receives the offer in the crew app and accepts or declines.
- On decline, the trip returns to the board, escalating as the date approaches.

_Design Focus — Eligibility is visible before assignment; a trip that cannot be staffed is loud, not silent._

## 13.7 Day-of-Operations Flow

- Dock staff opens the Day Sheet for today.
- For each departure: verify documents signed and balance settled.
- Party arrives; check-in via QR or lookup; blocked check-in lists exactly what remains (unsigned waiver, unpaid balance).
- Optional damage-hold authorization.
- Captain marks departure (in progress) and return (completed) from the crew app.
- Completion triggers review request and downstream events.

_Design Focus — Check-in time per party is a success metric; the tablet flow must work in sunlight with a queue on the dock._

## 13.8 Cancellation & Refund Flow

- Customer (portal) or staff (admin) starts a cancellation.
- System computes the refund from the policy snapshotted at confirmation and shows it before anything is confirmed.
- If operator-initiated for weather: the weather policy branch applies (full refund / credit / free reschedule) and is visually distinct.
- On confirmation: refund is recorded and requested; capacity and vessel reservation are released; crew and resources are released.
- Customer receives cancellation and refund confirmation.

_Design Focus — Refund preview before commitment; "we cancelled" and "they cancelled" are never confused._

## 13.9 Rebooking Flow

- Customer requests a move, or staff initiates one.
- Staff/customer picks the new slot; the system holds the new slot before releasing the old one.
- Fee handling per policy (fee-free within a window where configured).
- Both bookings show the rebooking chain.

_Design Focus — The customer never loses their place mid-move._

## 13.10 Balance Collection Flow

- At confirmation the payment schedule is written (e.g., 25% now, balance at −14 days; weddings may have three stages).
- As instalments come due, automatic charges are attempted and reminder emails escalate.
- On failure the booking becomes balance overdue — a task is raised; the system never auto-cancels.
- Customer pays via portal or staff records payment; check-in shows balance state.

_Design Focus — The schedule tracker is one component reused in portal, admin, and check-in._

## 13.11 Tenant Onboarding Flow (Operator Setup)

- Platform operator creates the company and plan; owner admin is invited (MFA at first login).
- Fleet, yachts, and specifications imported (CSV template) with bulk media upload.
- Tour types created from the nine seeded experience families, then edited.
- Offerings generated as a matrix, then pruned.
- Seasons and rate cards entered; resolved-price preview on sample dates before publishing.
- Schedule templates created; dry-run preview shows the calendar to be generated.
- Crew, certifications, and qualifications loaded.
- Payment account connected; branding, domain, and email configured; widget embed code issued.
- Go live.

_Design Focus — A persistent onboarding checklist with progress; the whole flow is data entry, never a service project._

# 14) Screen State Requirements

Every important screen must include the following states.

## 14.1 Loading State

Skeleton loaders or progress indicators; never blank screens. Catalog and media-heavy pages load image placeholders first.

## 14.2 Empty State

Empty states explain what is missing and what to do next. Examples:

- "No trips yet — your next adventure starts here." (portal)
- "No departures scheduled for this date." (day sheet)
- "This yacht has no offerings yet — pair it with an experience to make it sellable." (offering matrix)
- "No rate card resolves a price for today — this offering can't be activated yet." (offering detail)
- "No assignments waiting for you." (crew app)

## 14.3 Error State

Errors are simple, human, and actionable. Examples:

- "This time was just taken by another guest — here are the nearest available times."
- "Your reservation window ended, so we released your spot. Availability may have changed."
- "The price has changed since your quote: was \$2,400, now \$2,640. Review and continue."
- "Check-in is blocked: 1 waiver unsigned, balance \$800 outstanding."
- "Maria Lopez can't be assigned — her STCW certificate expired on 3 May."

## 14.4 Permission State

When a user cannot access something, explain why without exposing sensitive information: "You don't have access to pricing. Contact your administrator." Denied surfaces are hidden from navigation; direct links show this state.

## 14.5 Offline State (Crew App)

Explicit offline banner; cached content readable; actions queue with a visible "will sync" log; conflict-safe retry messages.

## 14.6 Confirmation State

Confirmation modals for important actions, always showing consequences:

- Cancel booking (with refund preview)
- Rebook (with fee treatment)
- Take yacht out of service (with affected-bookings count)
- Apply template changes (with the preview diff)
- Publish a rate card
- Retire a yacht / tour type / offering
- Issue a refund; record a manual payment
- Override capacity (within ceiling; reason required)
- Accept / decline assignment (crew)
- Check in a party; mark no-show

# 15) Notification Design Requirements

Notifications appear across customer, crew, and staff surfaces, and as tenant-branded emails.

## Customer notifications

- Quote sent (with signed link) · quote expiring
- Booking confirmed (+ calendar file) · documents to sign · document signed receipt
- Balance reminder ladder · payment received · balance overdue
- Pre-trip brief · weather decision (cancellation / reschedule offer)
- Cancellation and refund confirmation · rebooking confirmation
- Review request after completion

## Staff notifications / task center

- Re-accommodation tasks (maintenance, retired hull, cancelled slot)
- Unassigned mandatory crew as trip date approaches (escalating)
- Crew declined an assignment
- Documents unsigned N days before trip
- Balance overdue · payment failed
- Orphaned payment alert (critical, never silent)
- Certificate expiry warnings at 60 / 30 / 7 days
- Shared departure below minimum-viable threshold at cutoff (decision prompt — never auto-cancel)
- Corporate headcount-confirmation deadline
- Webhook delivery failures / dead-lettered events

## Crew notifications

New assignment offer · offer withdrawn · trip changed or cancelled · pre-trip reminder · own certificate expiring

_Design Notes — Use a notification center plus dashboard task cards for operational alerts; critical items (orphaned payments, unstaffed trips) also appear as banners. Notification preferences per user are future scope except the legally required ones._

# 16) Forms and Input Design Requirements

This product contains many forms, so form design must be consistent.

## General Form Rules

- Group fields into logical sections or tabs; avoid one overwhelming form (the yacht editor and tour type builder are the stress tests).
- Short helper text; inline validation; required fields clearly marked.
- Every override input shows the inherited value and its source.
- Money inputs always show currency; date-time inputs always show the timezone in effect.
- Save progress on long builders; confirm before destructive or contractual actions.
- Reason capture is a standard pattern (overrides, ad-hoc quote lines, cancellations, flag resolutions).

## Key Form Types

- Checkout forms (guest details, questions, consents)
- Booking questions renderer (5 types, per-guest mode)
- Quote composer (incl. ad-hoc lines with reasons)
- Yacht profile editor · tour type builder · offering configurator
- Rate card entry editor · season editor · policy ladder editor
- Schedule template builder
- Maintenance/blackout form (with affected-bookings warning)
- Crew profile, certification, qualification, unavailability forms
- Manual booking form (settlement method aware)
- Refund and manual payment forms
- Branding editor (with live preview)

# 17) Dashboard Card Requirements

Dashboards use summary cards to reduce complexity.

## Suggested Card Types

- Today's departures
- Pending actions / task center (re-accommodation, unstaffed trips, unsigned documents)
- Revenue summary
- Hold-to-booking conversion
- Overdue balances
- Orphaned payments (critical)
- Certificate expiry watchlist
- Quote pipeline (sent / expiring / accepted) — deep-links into Bookings filtered to quote states
- Onboarding checklist progress
- Webhook health

Each card includes: clear title, key value or status, short supporting text, and a CTA where needed. Cards deep-link to the filtered list they summarize.

# 18) Table Design Requirements

Admin and finance screens rely heavily on tables.

## Table Requirements

- Search; filters; sortable columns; status badges; row actions; bulk actions where appropriate; export; responsive handling; clear empty states.
- Column sets adapt to role (finance sees money columns; dock staff do not).
- Times shown in the resolved local timezone with the zone labelled.

## Important Tables

- Bookings (incl. quote states) · Availabilities/slots · Holds
- Yachts · Tour types · Offerings · Rate card entries · Seasons
- Customers · Payments · Payment schedules · Refunds · Orphaned payments
- Crew · Certifications · Assignments · Resources
- Maintenance windows · Blackouts · Re-accommodation tasks
- Documents · Webhook subscriptions · Deliveries · Audit/timeline entries

# 19) Modal and Drawer Requirements

## Use Modals For

- Cancel booking (with refund preview) · rebook confirmation
- Accept/decline assignment · check-in confirmation · no-show
- Apply template changes (preview diff) · publish rate card
- Take yacht out of service (affected bookings) · retire entities
- Refunds, manual payments, capacity overrides (reason required)

## Use Drawers For

- Booking quick view from any list or calendar
- Slot quick view (capacity, holds, bookings)
- Yacht / offering quick view
- Crew member quick view (certs, qualifications, schedule)
- Customer quick view
- Payment / schedule line detail
- Webhook delivery payload inspection

# 20) Design System Requirements

The design team should create a complete design system for the product, with a two-tier token architecture:

- Platform theme — AquaSync-branded tokens for admin console, crew app, and platform surfaces.
- Tenant theme layer — customer-facing surfaces (widget, hosted site, portal, emails, documents) are themed by tenant branding delivered as design tokens (colors, logo, fonts, corner radius, button style). Every customer-facing component must remain legible and accessible under arbitrary tenant palettes; define a neutral default theme and minimum-contrast fallbacks.

## Required Components

- Buttons · inputs · selects · date picker · time picker (zone-labelled)
- Calendar family: month grid, week/day view, per-yacht timeline with exclusivity + turnaround rendering
- Capacity indicator (total / confirmed / held)
- Status badge system (all lifecycles in 7.3)
- Price breakdown component (quote, checkout, portal, receipts, refund preview — one component)
- Payment schedule tracker
- Hold countdown
- Policy summary (cancellation ladder + weather exception in plain language)
- Cards · tables · tabs · accordions · stepper/progress tracker
- Modals · drawers · toasts · alerts/banners
- File upload · media gallery · media manager (hero, categories, alt text)
- Specification block · amenity grid
- Booking question renderer (5 types, per-guest)
- Signature capture
- Preview-diff panel (template dry runs)
- Conflict warning pattern · reason-capture pattern
- Task list / re-accommodation item
- Audit timeline
- Notification item · empty state · error state
- Role-based navigation layouts
- Offline banner + sync queue (crew)

## Required Design Tokens

Color palette (platform + tenant-overridable set) · typography scale · spacing · border radius · shadows · icon style · status colors · chart colors · form states · button states.

# 21) Suggested Navigation Structures

21.1 Widget (steps, not nav): Pick experience → Date & party → Options → Price → Details → Pay → Confirmed.

21.2 Hosted Site: Home · Fleet · Experiences · My Trips · Contact.

21.3 Customer Portal: Trips · Quotes · Documents · Profile.

**21.4 Admin Console:** Dashboard · Calendar · Bookings (incl. quote states) · Day Sheet · Fleet & Yachts · Experiences · Offerings · Pricing · Crew & Resources · Customers · Payments · Documents · Integrations · Reports · Settings. (Visibility trimmed per role: ops staff see no Pricing/Payments; finance sees Payments/Reports; dock staff see Day Sheet only.)

**v2.1 change:** _"Quotes" removed as a standalone item (was between Bookings and Day Sheet in v2.0) — see §11.2._

21.5 Crew App: Today · Offers · Schedule · Profile.

# 22) UX Priorities by Application

- Booking Widget: conversion, transparency, and speed inside a tiny footprint.
- Hosted Site: trust, media-led selling, shareable pages, mobile performance.
- Customer Portal: clarity on what's paid, what's owed, what's signed, and what happens next.
- Admin Console: operational visibility, safe manual actions, conflict prevention, learnable pricing.
- Dock Mode: speed at the dock, sunlight readability, zero ambiguity at check-in.
- Crew App: action confidence, glanceability, offline reliability.
- Finance screens: traceability — every number resolves to a booking, a line, or a policy snapshot.

# 23) Non-Functional Design Requirements

## 23.1 Performance Perception

- Skeleton loading everywhere; optimistic UI where safe; media placeholders on catalog pages.
- The widget budget (under 40 KB) constrains componentry, iconography, and font choices — design for system-font fallbacks.
- Hosted pages are server-rendered and must feel instant on a phone at the dock.

## 23.2 Trust and Safety

- Secure-payment indicators; the platform never holds card data (gateway-hosted fields).
- Signed documents shown as immutable with timestamp.
- Audit-style timeline on every booking; every override carries actor + reason.
- Media is delivered via protected, expiring links — design graceful refresh, never broken-image layouts.

## 23.3 Concurrency Reality

- Multiple staff edit the same calendar at once: design stale-data and "someone else changed this" states, and optimistic-update rollbacks.
- Two customers race for the last seat or the same hull: the loser gets a helpful 409 experience (nearest alternatives), never a crash.

## 23.4 Time Correctness

- All times display in the resolved local timezone (yacht → region → company) with the zone named; correct across daylight-saving changes.
- Cutoffs and booking windows are shown as concrete local times ("Bookings close tonight at 8:00 PM EDT").

## 23.5 Resilience

- Admin manual booking works with invoice/cash settlement when the payment gateway is down — the business keeps trading.
- Crew app functions offline with queued sync.

## 23.6 Audit Visibility

Admin and finance users can always see who changed important records and when: captain replaced, refund issued, capacity overridden, rate card published, checklist of status transitions per booking.

# 24) Important Edge Cases to Design

The design team should create screens or states for these cases:

- No yachts/slots available for the selected date (with nearest alternatives)
- Slot just taken by another customer (last-seat race → helpful 409)
- Same hull requested by two exclusive charters (vessel race → helpful 409)
- Hold expired mid-checkout (graceful restart)
- Payment declined (hold retained; retry with another card)
- Quote expired at confirmation (fresh quote shown automatically)
- Price changed between quote and confirmation (old vs. new totals)
- Payment succeeded but booking failed (orphaned payment — critical staff alert; customer messaging)
- Extra-hour add-on would breach turnaround before the next charter (rejected with explanation)
- Add-on lead time not met (catering 2 hours before departure)
- Inventory-backed add-on sold out for the window (fifth e-foil on a four-e-foil day)
- Maintenance window overlaps confirmed bookings (re-accommodation tasks)
- Yacht retired with future confirmed bookings (re-accommodation, never deletion)
- Template regeneration conflicts with existing booked slots (preview diff)
- Sunset-anchored slot would collide with the next slot as sunset drifts
- Crew becomes unavailable after confirmation (task raised — booking not cancelled)
- Crew certificate expires before trip date (auto-ineligible; warning at 60/30/7 days)
- Trip requiring a captain approaching with no assignment (escalating alert)
- Shared departure below minimum-viable threshold at cutoff (staff decision prompt)
- Weather cancellation inside the decision window (operator branch, full refund/credit)
- Wedding booked beyond the normal generation horizon (manual slot / extended window)
- Corporate headcount confirmation deadline passed (task + re-price)
- Balance overdue (task; never auto-cancel)
- Check-in blocked (unsigned documents / unpaid balance — list exactly what remains)
- No-show marking
- Customer erasure request (privacy-safe messaging; bookings pseudonymised, not deleted)
- Booking channel is partner/API (commission shown; tenant-scoped)
- Payment gateway down (invoice/cash manual booking path)
- User lacks permission (explain without exposing sensitive detail)
- Crew app offline during accept/depart/return (queued sync)

# 25) Design Deliverables Required

## 25.1 Information Architecture

- Role-based navigation maps for all applications
- App-level structure and the shared component map
- User journey diagrams for the flows in Section 13

## 25.2 Wireframes

- Booking widget (all 8 screens/steps)
- Hosted booking site
- Customer portal
- Admin console (all modules in Section 11)
- Crew app (including offline variants)

## 25.3 High-Fidelity UI Designs

- Dashboards, lists/tables, detail screens, builders/forms, modals, drawers
- Empty, loading, error, permission, offline, and confirmation states
- Mobile states for widget, hosted site, portal, and crew app
- Tablet Dock Mode (day sheet + check-in) including the high-contrast sunlight variant
- One tenant-branded variant of every customer-facing screen to prove the theming system

## 25.4 Clickable Prototype

Covering the major flows:

- Customer booking (browse → quote → hold → pay → confirm)
- Quote-to-book (email link → accept → pay)
- Cancellation with refund preview
- Admin: offering matrix setup; template edit with preview diff; maintenance with re-accommodation
- Admin: manual booking; cancel/rebook
- Crew: offer → accept → manifest → depart → return (incl. offline)
- Dock: day sheet → check-in (incl. blocked state)

## 25.5 Design System

Reusable component library with variants, the two-tier token architecture (platform + tenant theme), and usage notes — including the tenant-theming proof described above.

# 26) MVP Design Scope

The MVP is everything required to run one live charter operator end-to-end and take real revenue. (This aligns with build phases 0–8 of the engineering roadmap; design should run one to two phases ahead.)

## Customer (Widget + Hosted Site)

- Experience & yacht picker · date & slot selection · add-ons & questions · price review with deposit split · hold & details · payment · confirmation
- Hosted catalog: home, search, yacht detail, offering detail
- Quote page (signed link)

## Customer Portal

Magic-link sign-in · trips list · booking detail with payment schedule and pay-balance · document signing · cancel with refund preview

## Admin Console

- Login (MFA) · dashboard with task center
- Fleet & yacht list · yacht profile editor · maintenance & blackouts
- Tour type list & builder · offering matrix & detail
- Calendar (month/week/day) · per-yacht timeline · slot editor · template builder with preview
- Seasons · rate cards with price preview · fees/taxes/discounts · policy library
- Bookings list (incl. quote states) & composer · booking detail · manual booking · cancel/rebook
- Payments & reconciliation (incl. orphaned-payment queue)
- Crew management · certificate tracker · assignment board · resources
- Day sheet · check-in · manifest
- Customers · document templates · webhooks · core reports · settings & branding editor

## Crew App

Login · dashboard · offer accept/decline · trip detail · manifest · depart/return · offline states

# 27) Future Design Scope

The following can be designed after the MVP:

- Platform operator console (tenant onboarding, plans & billing, module toggles, cross-tenant usage)
- Developer portal with live API reference and sandbox tenants
- Membership & points module surfaces (member rates, points redemption at checkout, points wallet) — module-gated: appears only for entitled tenants; points and cash are never mixed in one total
- Advanced analytics dashboards
- Consumer marketplace aggregating many operators ("find a charter in Sarasota this Saturday")
- Affiliate/partner payout surfaces
- CRM segmentation and campaigns
- Accounting sync (Xero/QuickBooks) screens
- Dynamic pricing / yield recommendations UI
- AI operations assistant
- Native mobile apps (the PWA proves the contract first)
- Multi-currency and multi-language presentation
- Fleet management (fuel logs, engine hours, owner statements)
- Channel manager surfaces

# 28) Acceptance Criteria for Design

The design will be considered ready for development when:

- All user roles have clear, permission-trimmed navigation.
- All MVP screens in Section 26 are designed, including tablet Dock Mode and crew offline variants.
- All flows in Section 13 are prototyped.
- The status badge system covers every lifecycle in 7.3 and is identical across applications and emails.
- The price breakdown component renders quote, checkout, portal, receipt, and refund preview from one design.
- Every override input shows its inherited value and source; the yacht guest ceiling has no override affordance anywhere.
- The per-yacht timeline legibly distinguishes per-seat slots, exclusive reservations, turnaround buffers, and maintenance.
- Template editing always passes through a preview diff; maintenance always shows affected bookings.
- Cancellation always shows the refund preview before confirmation, and operator-weather cancellation is visually distinct.
- Empty, loading, error, permission, offline, and confirmation states exist for every important screen.
- Table, card, form, modal, and drawer components are reusable.
- Customer-facing screens are proven under at least one alternate tenant theme with accessible contrast.
- The interface uses human language everywhere; no system codes are ever shown to customers.
- Bookings and quotes share a single list and a single detail pattern, and Calendar is the single source for schedule and availability (v2.1).

# 29) Final Design Direction

This product should feel like a premium operations platform for yacht charter businesses: the elegance of a luxury travel product combined with the clarity of a serious operations dashboard.

The design team should focus on simplifying complexity. Every user should always know:

- What is happening now
- What needs action
- What is already completed
- What is blocked — and exactly why
- What happens next

The most important design outcome is not only beautiful screens. The most important outcome is operational clarity: the same vessel sold many different ways, the same booking touched by many different people, and never a double-booked hull, a stale price, or a silent failure.

# 30) Short Summary for Design Team

Build a multi-tenant, role-based yacht charter booking platform with separate but connected experiences: a tiny embeddable booking widget, a tenant-branded hosted booking site, a magic-link customer portal, a deep operator admin console with a tablet Dock Mode, and an offline-first crew app.

The commercial heart is Yacht × Experience = Offering; the operational heart is one calendar per hull with exclusivity and turnaround; the financial heart is quote → deposit → balance schedule → policy-snapshotted refunds.

The design must make this complicated system feel simple through clear dashboards, one consistent status system, guided builders with live previews, transparent pricing, visible countdowns and deadlines, and role-specific interfaces — all premium, maritime-inspired, tenant-brandable, and reliable across desktop, tablet, and mobile.