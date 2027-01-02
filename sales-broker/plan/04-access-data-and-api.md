# 4. Access, data and API

**[Document 6](06-backend-requirements.md) replaces this outline** and wins where they differ.

For whoever builds the backend and the connection to it. Proposed, except where marked **today**.

## Tenants and sign-in

### Today

- The backend stores a `company_id` on its records and filters by it. That base is sound.
- The company comes from the `X-Company-Id` header. `get_company_id` is the one function that reads it, and its own notes say it was written to be replaced.
- There is **no staff login**. One admin key opens every company, and the console's server adds it to each request.
- **Each deployed console is fixed to one company** by `VITE_COMPANY_ID`, in both the browser build and [server/proxy.js](../../server/proxy.js).
- `X-Actor-Id` is whatever the browser sends. It labels a change; it doesn't prove who made it.

So data is separated by tenant, but people aren't. A broker from firm A and one from firm B can't share a deployment safely.

### What's needed

1. **Users and memberships.** A user signs in once and belongs to one or more companies.
2. **The company comes from the session**, never from a header the browser controls.
3. **The actor comes from the session**, so every change carries a real name.
4. **Products per company:** `charter`, `brokerage` or both. This decides which console opens; with both, the app switcher offers each.
5. **The proxy passes the user's session on** and stops adding one company's id. The admin key leaves the browser path.

**A head start:** the older backend repo (`IUS-Digital-Solutions/booking-engine`) has an unmerged `Auth` branch from August 2026. It has Argon2 passwords, short-lived tokens carrying the company and role, and refresh tokens that end the session if reused. It has one company per user and no invitations, password reset or two-step code. Review it before reusing it.

### Who can do what

| | Broker | Firm admin (a broker with one extra tick) |
|---|---|---|
| Open every section, see every listing, buyer and sale in the firm | Yes | Yes |
| Create, edit, move stages, book, record offers | Yes | Yes |
| Read another broker's **private** notes | No | No |
| Read the other side's confidential notes when the firm acts for both | No | Yes, and it's logged |
| Invite and remove people, company settings, export everything | No | Yes |
| Confirm deposit banking and release, sign the closing statement | If marked as the licensed broker | If marked as the licensed broker |

- **Why the extra tick:** someone has to be able to remove a broker who leaves.
- **When a broker leaves**, their work passes to someone else. Private notes stay on record, unread.

### Rules for privacy

- Check access in the backend. Hiding a button isn't access control.
- Another company's record answers "not found", never "not allowed".
- Client pages are built from a list of allowed fields.
- Private links are stored as fingerprints, can expire, and can be withdrawn.
- **Off-market photos need a stricter route.** `/v2/yacht-media/{id}/file` is open without the admin key today; it asks only for the company id and photo id.
- Every tenant test runs with two companies.

## Records

All in a new `brokerage` module, with tables prefixed `brk_`. Each has `company_id`, timestamps, and who created it.

| Table | Holds | Links to |
|---|---|---|
| `brk_enquiries` | Kind (buy or sell), source, message, owner, first reply time | contact, listing |
| `brk_buyers` | Brief, stage, owner, next step, lost reason | contact |
| `brk_sellers` | Stage, valuation, owner, next step | contact, yacht |
| `brk_listings` | Reference, status, visibility, asking price, broker, description | yacht, seller |
| `brk_price_changes` | Old price, new price, date, reason | listing |
| `brk_agreements` | Type, dates, renewal, notice days, commission terms, protection months | listing |
| `brk_publications` | Site, link, state, last updated | listing |
| `brk_appointments` | Showing, sea trial or survey; time, place, people, outcome | listing, buyer, blackout |
| `brk_introductions` | Buyer, how and when introduced, by whom. Never edited | listing, contact |
| `brk_offers` | Amount, deposit, conditions, expiry, side, status, the offer it answers | listing, buyer |
| `brk_sales` | Stage, contract form, dates, outcome | listing, accepted offer |
| `brk_deadlines` | Kind, due time, owner, what silence means, what happened | sale or agreement |
| `brk_deposit_entries` | Received, banked, released, refunded; amount, holder, reference | sale |
| `brk_checklist_items` | Task, owner, due, done | listing or sale |
| `brk_commission_lines` | Who, basis, share, amount, status | sale |
| `brk_files` | File, kind, who can see it | contact, listing or sale |
| `brk_activities` | What happened, when, by whom. Append only | any of these |
| `brk_notes` | Text and visibility: firm, side or private | any of these |

**Shared with charter:** `yachts`, its specification, photos and amenities, and `customers` as contacts.

### Changes to existing tables

| Change | Why |
|---|---|
| Allow `yachts.capacity_max_guests` to be empty, and require it when a yacht is published for charter | A sale-only yacht may have no guest limit, and the API demands one |
| Add what a yacht is used for: charter, sale or both | Keeps sale-only yachts out of charter lists and reports |
| Add `showing` to the blackout kinds | The database refuses any other kind |
| Add related people to `customers` | Spouses, captains, lawyers |

`yachts.status` stays about charter. "For sale" and "sold" live only on the listing.

## Rules the backend must keep

1. **One active sale per listing**, enforced by the database and not just checked first.
2. **A sent offer never changes.** A counter-offer is a new row.
3. **Accepting an offer** creates the sale, its deadlines and its commission lines together, or not at all.
4. **A passed deadline changes nothing.** It asks for an answer. No scheduled job may accept, reject or close.
5. **Moving a deadline** keeps the old date, the reason and who agreed.
6. **Business days** depend on the place. Store the rule used and the resulting date, so a later calendar change doesn't move it.
7. **Deposit entries are never edited.** A mistake is corrected with a new entry.
8. **Sale deposits stay out of** the charter payment ledger and reports.
9. **Commission lines must add up** to the total to the cent. The leftover cent goes to a named line.
10. **Money is `BIGINT` cents** with a currency. Unsigned `INT` stops near $42.9 million.
11. **An attended showing writes an introduction** in the same step.
12. **A showing must not overlap a trip.** Blackouts only warn today: creating one succeeds even over a confirmed booking. The showing service has to check bookings and turnaround itself, under the same lock bookings use.

## API outline

Under `/v2/brokerage`, using the existing error shape and `Idempotency-Key` for actions that mustn't repeat.

| Area | Endpoints |
|---|---|
| Sign-in | `POST /v2/auth/login`, `/refresh`, `/logout`; `GET /v2/auth/me`; invitations; password reset |
| Today | `GET /today` |
| Enquiries | list, create, assign, reply logged, convert |
| Buyers, sellers | list, create, edit, move stage, log activity |
| Listings | list, create, edit, change price, change status, readiness, import, shown register |
| Agreements | create, edit draft, mark signed, renew, end |
| Appointments | check a time, create, move, cancel, record outcome |
| Offers | create, send, counter, accept, decline, withdraw |
| Sales | read, move stage, deadlines, deposit entries, checklist, fell through, close |
| Commission | read, set split, mark paid, my earnings |
| Files | start upload, finish upload, read, change who can see it |
| Public | `GET /v2/public/listings/{key}`, `POST …/enquiries`, `POST /v2/public/valuations/{key}` |

**Error codes to add:** `LISTING_UNDER_CONTRACT`, `OFFER_EXPIRED`, `OFFER_ALREADY_ANSWERED`, `YACHT_BUSY`, `COMMISSION_DOES_NOT_ADD_UP`.

**Events to add to the catalog:** listing live, price changed, offer sent, offer accepted, deadline moved, deposit banked, sale closed, sale fell through. They carry ids and amounts, never names or notes.

## Platform work this depends on

| Item | Today | Needed for |
|---|---|---|
| Staff sign-in | None | Any real use |
| Large files | Uploads capped at 4 MB, because the host refuses more than 4.5 MB | Surveys and signed contracts. Send files straight to storage with a short-lived link |
| Emails to people outside the firm | Built, switched off | Enquiry replies, reminders, links |
| Signing links | Point at `localhost` | Signing in R2 |
| Scheduled jobs | A per-minute job and a nightly job exist; whether the per-minute one runs in production is unconfirmed | Deadline reminders |
