# Yacht panel corrections — 17 September 2026

This revision addresses the yacht-panel audit against PRD v2.1, screens 3–5. The blue visual theme and the existing saved-workspace model are preserved.

## Completed

- Draft-only creation with identity, hull, registration, category, fleet, region, marina and timezone; duplicate name/hull and timezone validation.
- A single tabbed profile with grouped dimensions/build, propulsion/accommodation, capacity/safety and commercial fields.
- Independently stored insured and certified limits; a read-only guest ceiling derived from the lower value; existing-booking conflict protection.
- Shared activation checks across publication, lifecycle and editing paths. Incomplete or expired mandatory certificates cannot be bypassed by selecting Active in the quick form.
- Stable yacht IDs and rename propagation to bookings, slots, holds, maintenance, service logs, recurring templates, pending moves and crew qualifications; historical audit text remains unchanged.
- Fleet grouping and filters, category and certificate warnings, card/row layouts, and offering counts calculated from the actual pairing records.
- Registration, insurance and survey references, expiry warnings and PDF/image attachments; no hardcoded Valid labels or invented certificate dates.
- Company amenity vocabulary with per-yacht quantities and notes; saved details appear on the customer yacht page.
- Baseline crew role quantities and guest-count thresholds; required-role availability checks, multi-person offers, and accepted-crew checks at check-in. Customer booking records receive qualified proposed/offered assignments, not fabricated acceptances. Staff overrides remain explicit and reasoned.
- Setup/breakdown/turnaround values preserve zero correctly, including timeline geometry; buffer changes flag conflicting reservations for review.
- Status confirmation lists affected future slots, bookings and active holds. Offline yachts block new sales without deleting existing reservations.
- One media workflow with multiple-photo upload, optimization, hosted URLs, representative samples, exactly one hero, editable captions/alt/category, drag ordering, keyboard-accessible move buttons, deletion and customer gallery integration.

## Verification

`tests/yachts.cjs` exercises panel/tab rendering and generated handlers, activation bypass attempts, rename integrity, offering counts, capacity conflicts, expiry, zero buffers, uploaded-media metadata, hero/deletion, amenity quantities, role thresholds, availability, pending crew assignments, role guards and saved-workspace round trips. Existing workspace API tests verify identity isolation and optimistic concurrency. These are programmatic checks, not browser/device or legal certification.

## Existing platform boundaries

Uploaded photos are optimized; small certificate files are stored inside the private workspace snapshot. The combined save budget remains approximately 1 MB. Original full-resolution media, large files, protected expiring media URLs and production document storage need a dedicated object-storage integration. Manual Save workspace is still required for persistence. Tenant roles, authoritative shared inventory and live external services remain subject to the overall PRD release gates.
