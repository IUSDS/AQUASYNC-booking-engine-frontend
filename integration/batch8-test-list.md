# Batch 8 test list — reports, deletes, backend gaps

What to try in the connected console once the booking service is running
**backend main 7c34535 or later** (the local checkout was at 243a49e: pull and
restart uvicorn first). Start the console with `npm run dev` (connected) and
open it at `http://localhost:<port>`.

Nothing below was tried against the real database yet. It was checked on the
sample workspace (e2e) and against mocked APIs that follow main 7c34535.

A delete is for a record **made by mistake**. Anything a booking, price,
schedule or another record points at is refused (409), and the console says
what uses it and the way out (archive, retire, close, pause). Testing each one
twice is worth it: once on a throwaway record (deleted), once on a record in
use (refused, nothing changed).

## 1. Deletes

### Fleet setup — `/fleet/setup`

Each record's **Edit** dialog has a delete row under the archive row. Delete is
disabled, with "Used by …", while the console can see something using it;
otherwise **Delete …** asks "Delete X for good?" and **Delete …** again does it.

| What | Where | Endpoint | Refused when |
|---|---|---|---|
| Region | Regions tab → Edit → **Delete region** | `DELETE /v2/admin/regions/{id}` | a fleet, yacht, marina, pickup point or resource is in it or also operates there |
| Marina | Marinas tab → Edit → **Delete marina** | `DELETE /v2/admin/marinas/{id}` | a yacht's or fleet's home, a yacht's other marina, an offering's departure point |
| Fleet | Fleets tab → Edit → **Delete fleet** | `DELETE /v2/admin/fleets/{id}` | any yacht is in it (retired too) |
| Yacht category | Yacht categories tab → Edit → **Delete category** | `DELETE /v2/admin/yacht-categories/{id}` | a yacht is in it, or a tour type runs on it |
| Amenity | Amenities tab → Edit → **Delete amenity** | `DELETE /v2/admin/amenities/{id}` | any yacht lists it |
| Pickup point | Pickup points tab → Edit → **Delete pickup point** | `DELETE /v2/admin/pickup-locations/{id}` | a booking or quote uses it (only the service knows — the refusal comes from it) |

### Yachts and maintenance

| What | Where | Endpoint | Refused when |
|---|---|---|---|
| Draft yacht | `/fleet/{yacht}` → Status card → **Delete draft** → **Delete yacht**; lands back on `/fleet` | `DELETE /v2/admin/yachts/{id}` | not a draft (no button), or it has offerings, departures, bookings, blackouts, maintenance, certificates, photos, crew checked out on it, or a resource limited to it |
| Yacht certificate | `/fleet/{yacht}/certificates` → **Delete** beside Correct/Renew (also on "Earlier" entries) → **Delete certificate** | `DELETE /v2/admin/yachts/{id}/documents/{doc}` (removes its file too) | never — 404 if it's on another yacht |
| A certificate's scan only (existing) | same tab → **Remove scan** | `DELETE /v2/admin/yacht-documents/{id}/file` | no file attached |
| Maintenance window | `/fleet/maintenance` → row **Delete** (only planned, not started, no log entry) → **Delete window** | `DELETE /v2/admin/maintenance-windows/{id}` | started/finished/cancelled, or a log names it — **Cancel** instead |
| Service-log entry | `/fleet/maintenance/log` → **Delete** → **Delete entry** | `DELETE /v2/admin/yachts/{id}/maintenance-logs/{log}` | never |
| Blackout (existing "Lift") | `/fleet/maintenance/blackouts` → **Lift** | `DELETE /v2/admin/blackouts/{id}` | never |

### Resources — `/crew/resources`

| What | Where | Endpoint | Refused when |
|---|---|---|---|
| Resource | row **Delete** (shown only when no tour type, offering, add-on or trip uses it; also in the Retired list) → **Delete resource** | `DELETE /v2/admin/resources/{id}` | a resource requirement, add-on or assignment names it — **Retire** instead |

### Catalog

| What | Where | Endpoint | Refused when |
|---|---|---|---|
| Draft tour type | `/experiences/{id}` → side panel **Delete draft** → **Delete draft** | `DELETE /v2/admin/tour-types/{id}` | not a draft, or offered, scheduled, booked, quoted, priced, photographed, crewed, or a fee/tax/discount is scoped to it — **Retire it instead** |
| Draft offering | `/offerings/{id}` → side panel **Delete draft** | `DELETE /v2/admin/offerings/{id}` | not a draft, or scheduled, booked, quoted, priced, or has crew/resource lines |
| Unused draft offerings in bulk | `/offerings` → **Delete drafts** → **Delete N drafts** | one `DELETE /v2/admin/offerings/{id}` each | the ones refused are kept and named |
| Draft item (it is the offering) | `/items` → **Edit** → **Delete item** | `DELETE /v2/admin/offerings/{id}` | as above |
| Draft add-on | `/add-ons` → row **Delete** | `DELETE /v2/admin/catalog/add-ons/{id}` | not a draft, any experience ever offered it (archived links count), or a quote selected it — **Archive it instead** |

### Calendar and schedules

| What | Where | Endpoint | Refused when |
|---|---|---|---|
| Departure | `/calendar` → open a departure → **Delete** (only when nothing is booked or held) | `DELETE /v2/admin/availabilities/{id}` | a booking, hold or vessel reservation is on it — **Close it to sales instead** |
| Schedule that never ran | `/calendar/templates/{id}` → **Delete schedule** (tip: make one with **Save it paused** ticked) | `DELETE /v2/admin/schedule-templates/{id}` | it generated a departure or ran, even a preview — **Pause it instead** |

### Crew

| What | Where | Endpoint | Refused when |
|---|---|---|---|
| Crew member | `/crew/people/{id}` → **Delete** (hidden if they ever crewed a trip) | `DELETE /v2/admin/crew/{id}` | any assignment names them — **Take them off the roster instead** |
| A certificate's file only | `/crew/people/{id}` → certificate → **Remove file** | `DELETE /v2/admin/crew-certifications/{id}/file` | no file (400) |
| Certificate, yacht qualification, time away, crew requirement (existing) | crew member page | `DELETE …/certifications/{id}`, `…/yachts/{yacht}`, `…/unavailability/{id}`, `/admin/crew-requirements/{id}` | never |

### Pricing and policies

| What | Where | Endpoint | Refused when |
|---|---|---|---|
| Season | `/pricing/seasons` → row **Delete** | `DELETE /v2/admin/seasons/{id}` | a rate-card rule (button disabled), a fleet or a stored quote names it |
| Draft rate card | `/pricing/rate-cards/{id}` → **Delete draft** | `DELETE /v2/admin/rate-cards/{id}` | published/archived, or a quote was priced from it |
| A rule on a draft card | draft card → rule **Remove** → **Save draft** | `DELETE /v2/admin/rate-card-entries/{id}` | its card isn't a draft |
| Fee, tax | `/pricing/fees` → row **Delete** | `DELETE /v2/admin/fees/{id}`, `/v2/admin/taxes/{id}` | anything in its scope was quoted or booked since it was made — **Pause it instead** |
| Discount | `/pricing/discounts` → row **Delete** | `DELETE /v2/admin/discounts/{id}` | same |
| Deposit / cancellation policy | `/pricing/policies/{kind}/{id}` → **Delete policy** | `DELETE /v2/admin/deposit-policies/{id}`, `/cancellation-policies/{id}` | attached to a tour type, offering or quote, the company default, or in a booking's terms |

### Already connected before this batch

Customers (`DELETE /v2/customers/{id}`), document templates (draft) and a tour
type's document and add-on links, yacht and tour-type photos, tour-type
variants, resource requirements, and releasing crew from a booking. Releasing a
checkout hold (`DELETE /v2/holds/{token}`) isn't used: the widget isn't
connected yet.

## 2. Backend gaps (`backend_gaps.md`)

| Change | Where to test | What to check |
|---|---|---|
| A fleet in several regions | `/fleet/setup` → Edit fleet → **Also operates in** | Sends `PATCH /v2/admin/fleets/{id}` with `region_id` and `region_ids` (home first). The Fleets table shows "Also Sarasota"; the Regions tab counts it. |
| A new yacht takes its fleet's regions | `/fleet` → **Add yacht** in a multi-region fleet → its Identity tab | The other regions are already ticked (the API copies them). Existing yachts don't change when the fleet does. |
| A yacht in several regions and marinas | `/fleet/{yacht}` → Identity → **Also operates in**, **Also departs from** → **Save identity** | Sends `region_ids` / `marina_ids` (home first, whole set). Card shows "+1 more" beside the home marina. |
| Find yachts by any region | `/fleet` → **Region** filter (shown with 2+ regions) | Gulf Coast Test Yacht (home Miami, also Sarasota) appears under Sarasota. |
| A resource in several regions, limited to some yachts | `/crew/resources` → Edit → **Home region**, **Also kept for**, **Only for these yachts** | Sends `region_ids` and `yacht_ids`. The row reads "Miami + Sarasota · only Gulf Coast Test Yacht and Wanderlust". **Serving Sarasota** filter keeps it. |
| Clearer errors (issue 4) | any form with a bad value; any refused delete | A 422's per-field list (`errors: [{field, message}]`) becomes "Check …" with the field; refusals read as sentences without API paths. |
| Faster departure generation (issue 5) | `/calendar/templates/{id}` → **Build now** over ~3 months | No console change — time it against before. |
| Several departures a day (issue 7) | `/calendar/templates/new` → **Add another departure time** | One request with `local_start_times`; "N schedules created". Times too close are refused with the earliest valid start. |
| Captain document kinds (issue 8) | crew member → **Add certificate** | Kinds include MMC, CPR, State driver's license, Drug consortium, CV, Résumé; CV and Résumé don't expire; "Something else…" takes free text. |
| Certificate files (issue 9) | crew member → certificate → **Attach a file** / **View** / **Replace** / **Remove file** | Upload is multipart; View opens the file in a new tab; PDF/JPEG/PNG only. Needs `crew/03_certification_files.sql` run on the database. |
| Midnight (issue 10) | new schedule starting 00:00 | Saves; 24:00 is refused. |
| Edit a schedule (issue 11) | `/calendar/templates/{id}` → change fields → **Save changes** | `PATCH` with only what changed; departures already built stay as they are. |
| Edit a blackout (issue 11) | `/fleet/maintenance/blackouts` → **Edit** | Days and reason change (`PATCH /v2/admin/blackouts/{id}`); the yacht it covers stays as made. |
| Edit crew time away (issue 11) | crew member → time away → **Edit**, or `/crew/availability` | `PATCH …/unavailability/{block_id}` with UTC times. |
| Delete a departure, yacht document, service-log entry (issue 11) | see section 1 | |

## 3. Reports — `/reports`

All read-only; safe to try freely. Each tab says which date it counts on.

| Tab | Endpoints |
|---|---|
| Overview | `/overview` |
| Performance | `/sales` (daily, monthly), `/sales-by-item`, `/bookings` (daily, monthly), `/bookings-by-item`, `/bookings-by-user` |
| Operations | `/unsigned-documents`, `/cancelled-bookings`, `/crew-payments` (plus occupancy and quote conversion, worked out in the console) |
| Accounting | `/payment-reconciliation`, `/underpaid-bookings`, **View booking** → `/payment-reconciliation/{id}` |
| Custom report | `/bookings-by-item` or `/sales-by-item` with the column tick lists from `/…/columns` |
| Saved reports | none — named report links kept in this browser |

To compare every figure on screen with the API automatically (read-only):
`node integration/reports/check-reports-live.mjs http://localhost:<port> http://127.0.0.1:8000 be-co-kokomo`
