# 3. Reuse map

What the broker console takes from the code we have. Checked against the frontend at `6e0703b`, the production backend at `f32de2c`, and the unreleased Sales branches.

## Summary

| Verdict | Modules |
|---|---|
| **Reuse as it is** | Design system, tables, forms, dialogs, charts, money and time rules, audit timeline, CSV and calendar-file export |
| **Adapt** | Yacht record, photos, papers, customers, calendar, documents and signing, reports, settings, console shell, webhooks, assistant, unreleased Sales work |
| **New** | Listings, agreements, buyer briefs, showings, offers, sales, deadlines, deposits, commission |
| **Leave out** | Experiences, offerings, rate cards, seasons, booking widgets, crew, day sheet, holds, booking payments, crew app, My Trips |

## Module by module

### Reuse as it is

| What | Where | Used for |
|---|---|---|
| 27 design-system files | [src/ui/](../../src/ui/) | Every screen |
| Status badge, audit timeline, yacht photo, media editor | [src/components/](../../src/components/) | Listings, sales, contacts |
| Money in whole cents | [src/domain/money.js](../../src/domain/money.js) | Prices, deposits, commission |
| Time zones | [src/domain/time.js](../../src/domain/time.js) | Deadlines and showings |
| API client and its error handling | [src/api/http.js](../../src/api/http.js) | Every call |
| Sample workspace store | [src/api/store.js](../../src/api/store.js) | Building before the API exists |
| CSV, calendar files, QR codes | [src/lib/](../../src/lib/) | Exports, invites, yacht QR signs |

### Adapt

| Module | Keep | Change |
|---|---|---|
| **Yacht record** ([fleet/yacht](../../src/surfaces/admin/fleet/yacht/)) | Specifications, amenities, photos, papers, service history | Drop the crew and turnaround tabs. Add a description. Allow a sale-only yacht with no guest limit |
| **Launch checks** (`publishReadiness` in [yachts.js](../../src/domain/yachts.js)) | The pattern: each check says what's missing and links to it | New checks for a sale. The current ones ask for a captain and an insured guest limit |
| **Customers** ([customers](../../src/surfaces/admin/customers/)) | Name, email, phone, company, duplicate warning | Add buyer and seller roles, related people and dated notes. The API stores only one notes field today |
| **Calendar** ([calendar](../../src/surfaces/admin/calendar/)) | Week, month and timeline layouts | Show appointments and deadlines instead of departures |
| **Closed dates** (`/v2/admin/blackouts`) | One place that closes a yacht | Add a `showing` kind. It currently accepts three kinds only |
| **Documents** ([documents](../../src/surfaces/admin/documents/)) | Versions, frozen text with a fingerprint, signature record | Every signed document must belong to a booking today. Sales need their own link |
| **Signature pad** ([SignaturePad.jsx](../../src/surfaces/portal/SignaturePad.jsx)) | The pad | Use it on the new signing page |
| **Reports** ([reports](../../src/surfaces/admin/reports/)) | Filters, tables, charts, saved reports, export | All new figures. Broker reports must not mix with charter revenue |
| **Settings** ([settings](../../src/surfaces/admin/settings/)) | Staff, company, branding, API keys screens | Staff and company have no API yet, so they need a backend first |
| **Console shell** ([layout](../../src/surfaces/admin/layout/)) | Header, menu, profile, app switcher | Its own navigation list and landing page |
| **Webhooks** | Signed delivery, retries, log | New events must be added to the backend's catalog, or the change that raises them fails |
| **Assistant** | The panel, and answers built from records | New read-only questions about sales. R3 |
| **Storefront** | Ideas and layout | A public listing page with an enquiry form |

### The unreleased Sales work

Frontend branch `claude/project-thread-xgzahm` (about 3,600 lines) and a backend branch of the same name (about 2,050 lines). Neither is merged.

**Don't merge it as it is, and don't rename it into the broker product.** It was shaped for charter enquiries, and charter may still want it. Copy the parts that fit:

| Take | Leave |
|---|---|
| Next step on every open deal, and "due" and "no next step" checks | Its seven stages |
| Append-only activity log | Occasion, guests and trip dates |
| First-reply timer | Joining a second message to the open enquiry |
| Sent proposals that can't be edited | Approval moving the deal to "contract" |
| Private links kept only as fingerprints | Closing a deal as won when that email books a charter |
| Matches that say why they fit and what to check | Scoring by guests and departures |

### Leave out

The charter-only modules stay out of the broker console's menu. They don't change. A company with both consoles still has them on the charter side.

## Where the code would live

```
src/surfaces/broker/         a new surface beside admin/, crew/, portal/, widget/
  layout/                    shell and navigation.js
  today/ enquiries/ listings/ buyers/ sales/ sellers/
  calendar/ contacts/ commission/ documents/ reports/ settings/
src/surfaces/listing/        public listing page and valuation form
src/domain/brokerage/        rules: stages, deadlines, commission, matching
src/api/brokerage/           one file per record type
src/mocks/brokerage.js       sample firm
app/modules/brokerage/       backend module
migrations/brokerage/        its tables
```

- **Its own surface**, because a broker's menu, home page and words differ from an operator's.
- **Shared parts move up when needed.** The yacht tabs live under `admin/` now. Move one to `components/` when the broker console uses it, which is the rule in [src/README.md](../../src/README.md).
- **Address:** `/broker`, with its own code chunks so charter users don't download it.
- **Name it "brokerage" in code.** "Sales" already means charter sales in Reports, and "offering" and "quote" are taken too.
