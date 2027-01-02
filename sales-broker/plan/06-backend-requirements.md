# 6. Backend requirements for the broker console

31 December 2026. Version 1, for review. Nothing here is built yet.

**What this is:** everything the backend needs so a yacht brokerage can run its business in Aquasync, and so the product holds up against YATCO BOSS, Seaventis and YachtOne.

**Who should read what**

| Reader | Read |
|---|---|
| Owner, investor | [Part 1](#part-1-the-short-version), then [delivery](#19-delivery-plan), [costs](#20-running-costs) and [decisions](#22-decisions-risks-and-assumptions) |
| Backend engineer | All of it. Start at [Part 2](#part-2-foundations) |
| Frontend engineer | [Endpoints](#8-api), [errors](#errors) and [rules](#6-rules-and-states) |
| Lawyer or adviser | [Law and compliance](#13-law-and-compliance) |

It replaces the outline in [document 4](04-access-data-and-api.md). Where the two differ, this one wins. The [interactive preview](../preview/broker-console-preview.html) shows how each rule should feel to a broker.

**Release labels:** **R1** first release · **R2** next · **R3** later.
**Status labels:** **Exists** works today · **Change** exists but must change · **New**.

---

# Part 1. The short version

## 1. What has to be built

The current backend is a sound base. It keeps companies' records apart by `company_id`, takes locks to prevent double bookings, repeats requests safely, and records events reliably. What it lacks is **people** (no sign-in), **sales** (no listing, offer or sale) and **outside connections** (portals, signatures, client email).

| # | Building block | What it gives a brokerage | Status | Release | Size |
|---|---|---|---|---|---|
| 1 | Engineering base | Changes can be tested and released safely | Change | R1 | M |
| 2 | Sign-in and companies | Each person has a login; each firm sees only its own records | New | R1 | L |
| 3 | Files | Surveys and contracts of any normal size, with access set per file | Change | R1 | M |
| 4 | Contacts, enquiries, buyers, sellers | No enquiry is lost, and each has an owner | New | R1 | L |
| 5 | Listings and agreements | Stock, price history, listing agreements and their renewal dates | New | R1 | L |
| 6 | Showings and shown register | Safe booking around charters, and proof of who was shown each yacht | New | R1 | M |
| 7 | Offers and sales | The full path from first offer to closing | New | R1 | L |
| 8 | Deadline engine | Contract dates worked out from the form, with what silence means | New | R1 | M |
| 9 | Deposits and commission | A record of client money, and who earns what, to the cent | New | R1 | M |
| 10 | Public pages and enquiry form | Listings on the web, enquiries straight into the console | New | R1 | M |
| 11 | Email, reminders and lead intake | Replies, alerts, and leads from YachtWorld and others | Change | R1 reminders, R2 rest | L |
| 12 | E-signature | Agreements signed online, with evidence | Change | R2 | M |
| 13 | Client links, brochures, closing statement | Shortlists, seller updates, PDFs | New | R2 | M |
| 14 | Matching and reports | Which buyer suits which yacht; how the firm is doing | New | R2 | M |
| 15 | Publishing to portals | One edit updates every site | New | R2 | L |
| 16 | Assistant, market data, identity checks | Answers, alerts and checks that larger firms expect | Change | R3 | L |

**Sizes** compare work packages; they aren't time estimates. **S** one service and its endpoints · **M** one module with its tables, rules and tests · **L** several modules, or work that depends on another company.

## 2. The six points that matter most

1. **Sign-in is the gate.** Today one shared key opens every company, and the company is whatever the request says it is. No real client's data should go in until block 2 is finished and tested.
2. **The first release is blocks 1 to 10, plus reminders.** It takes a sale from the owner's first enquiry to a closed deal with commission paid.
3. **Deadlines, deposit records and commission together are our strongest ground.** Of the rivals we read about, only Seaventis describes all three. None describes telling the broker what happens if nobody acts.
4. **Portal connections depend on contracts as much as code.** Start the conversations with YATCO, IYBA and Boats Group during the first release, so an agreement is ready when the code is.
5. **We record money; we never move it.** This keeps the product out of holding client funds. The firm's bank and closing agent do that.
6. **One platform, not two.** Brokerage becomes a new module in the same backend and database. That's what lets a showing see a charter. We didn't see a rival describe that, though we didn't check Seaventis or SupaSailing for charter booking.

---

# Part 2. Foundations

## 3. What exists today

Checked in the production backend at commit `f32de2c` (14 December 2026).

| Area | Today | Verdict |
|---|---|---|
| Structure | FastAPI, one folder per domain, layered router → service → repository, with pure rules files | Keep. Add folders in the same shape |
| Company separation | `company_id` on records; one function, `get_company_id`, reads it from a header | Change that one function's source |
| Double-booking protection | A lock per yacht per day, then a locked re-check inside the transaction | Reuse for showings |
| Safe repeats | `Idempotency-Key`, stored in MySQL for 24 hours with a fingerprint of the request | Reuse |
| Events | Each event is saved in the same transaction as the change, numbered per record, and delivered with retries | Reuse; add new event types |
| Webhooks and API keys | Signed delivery, retries for about 45 hours, keys stored only as fingerprints | Reuse |
| Documents | Versioned templates, frozen text with a fingerprint, signer name, address and time | Change: a signed document belongs to a booking only |
| Client email | Written, sent through Amazon SES, switched off (`GUEST_EMAILS_ENABLED = False`) | Change and turn on |
| Assistant | Read-only lookups, the company fixed by the request, people's names hidden from the AI provider | Extend later |

**Gaps to close**

| # | Gap | Why it matters here |
|---|---|---|
| G1 | No staff login. `X-Admin-Key` opens all companies | Two firms can't safely share the system |
| G2 | `X-Actor-Id` is whatever the caller sends | "Dana released the deposit" can't be proved |
| G3 | The base tables (`companies`, `yachts`, `customers`, `bookings` and others) aren't in the repository | Nobody can build a fresh test database from the code |
| G4 | Migrations run by hand, and nothing records which have been applied | Risky with this many new tables |
| G5 | Tests are kept on a developer's computer; the repository excludes them | Nobody else can check a change |
| G6 | `/v2/yacht-media/…/file` works without the admin key. It needs only the company id and photo id | Off-market photos could leak |
| G7 | Files pass through the API. The code allows 10 MB photos and 25 MB papers, but the host refuses requests over 4.5 MB by default | Surveys won't upload |
| G8 | Booking signing links are stored in readable form, and point at `localhost` unless configured | Not good enough for a purchase contract |
| G9 | If not configured otherwise, files go to one shared bucket named for one client | Brokerage papers need their own |
| G10 | `yachts` requires a guest limit; closed periods accept three kinds only | Sale-only yachts and showings don't fit |
| G11 | Closing a yacht for a period succeeds even over a confirmed trip, with a warning | A showing could land on a charter |
| G12 | The minute-by-minute job depends on a separate Cloudflare worker. We haven't confirmed it runs in production | Reminders need it |

## 4. Shape of the system

```
 Broker console     Public pages       Portals, e-sign, email, webhooks
      │ session          │ listing key        │ signature or address check
      ▼                  ▼                    ▼
 ┌───────────────────────── API (/v2) ──────────────────────────┐
 │ identity │ brokerage │ publishing │ messaging │ charter (now) │
 └──────┬──────────────┬───────────────┬──────────────┬─────────┘
        ▼              ▼               ▼              ▼
     MySQL 8      event outbox    private files    scheduled jobs
   (one database) (same transaction) (S3, by link)  (each minute, nightly)
```

**Decisions**

| Choice | Decision | Why |
|---|---|---|
| New service or same one | Same backend, new modules | Showings and charters share locks and transactions. Splitting them would lose that |
| Database | Same MySQL database, tables prefixed `brk_`, `auth_` | One yacht record, one contact record |
| Hosting | Stay on the current host for R1 | Limits are workable once files go straight to storage. Revisit if publishing runs approach its time limit |
| Background work | The existing outbox and scheduled steps | Already built to survive repeats and failures |
| Sign-in | Build the small core on proven libraries. Add Google and Microsoft in R2 | Full control over removing someone at once. A bought service stays an option: [decision 3](#decisions-needed) |
| E-signature | Buy, behind an adapter | Evidence and disputes are the provider's trade |
| Portals | One internal listing format, one converter per portal | Adding a portal must not touch the listing code |

**New folders**

```
app/modules/identity/     users, memberships, sessions, invitations
app/modules/brokerage/    contacts/ enquiries/ listings/ showings/ offers/
                          sales/ money/ files/ reports/ public/
app/modules/messaging/    templates, sending, inbound mail and leads
app/modules/publishing/   listing format, converters, runs
app/integrations/         e-signature, screening, portal clients
migrations/identity/  migrations/brokerage/  …
```

## 5. Sign-in, companies and permissions

### How it works

1. A person signs in with email and password, plus a second step where required.
2. The server creates a **session** and gives the browser a random token in a cookie that scripts can't read. Only its fingerprint is stored.
3. If the person belongs to several companies, they choose one. The session holds that choice.
4. Every request gets its company and person **from the session**. A company id in a header, address or body is ignored.
5. Removing someone ends their sessions at once.

I recommend stored sessions over the self-contained tokens used on the older `Auth` branch. That branch's tokens carry the company and role for up to 15 minutes, so a removed broker keeps access until theirs expires. Its Argon2 password handling is worth reusing after a review.

### Rules

| Topic | Requirement |
|---|---|
| Passwords | Argon2id. At least 12 characters, checked against known leaked passwords. No forced periodic changes |
| Second step | Authenticator app in R1, passkeys in R2. **Required** for firm admins and licensed brokers; a firm can require it for all |
| Session length | 12 hours idle, 30 days at most. Each person can see and end their sessions |
| Ask again | Password or second step within the last 10 minutes for: deposit entries, full export, changing people, changing sign-in settings |
| Invitations | Single use, 7 days, tied to one email address |
| Password reset | Single use, 30 minutes. Same answer whether or not the email exists. Ends all sessions |
| Guessing | Limits per account and per address, counted in shared storage. Today's limiter falls back to counting in each process when Redis isn't set up, which isn't enough for sign-in |
| Forged requests | Cookie limited to our own site, plus a check of the request's origin on every change |
| Aquasync support staff | Separate accounts. Access to a firm needs a reason, expires in 4 hours, and is shown to that firm |
| Large firms (R3) | Company single sign-on (SAML or OpenID Connect) and automatic adding and removing of staff |

### Who can do what

Every broker opens every section for their own company, as you decided. Three marks add duties; they don't hide sections.

| Action | Broker | Firm admin | Licensed broker mark |
|---|---|---|---|
| See and edit every listing, buyer, seller, offer and sale | Yes | Yes | – |
| Read someone else's private note | No | No | – |
| Read the other side's confidential notes and files, when the firm acts for both | No | Yes, logged | – |
| Record a deposit as banked, released or returned | – | – | Required |
| Approve a closing statement | – | – | Required |
| Change the commission split after acceptance | Yes, with a reason | Yes, with a reason | – |
| Invite, remove, set marks, firm settings, full export | No | Yes | – |

- The two "No" rows for private and other-side material are **my recommendation, not confirmed by you**.
- A **side** is a separate fact on each sale: who acts for the buyer and who for the seller.
- Checks live in services, beside the rule they protect. The console only mirrors them.
- **Offices and teams (R2)** are labels for filtering, routing and reports. They don't restrict what a broker sees.

### Keeping firms apart

MySQL has no built-in per-tenant row filter, so we use four layers:

1. **Company from the session**, through the single function that already exists.
2. **Every query takes a company id.** Repository functions require it; an automated check fails any brokerage query without it.
3. **The database refuses cross-company links.** Foreign keys include the company: `(company_id, listing_id)` must match a listing of that same company. This needs a unique key on `(company_id, id)` in `yachts` and `customers` too.
4. **Two-company tests on every endpoint.** Another firm's record answers "not found".

### Tables

| Table | Main columns |
|---|---|
| `auth_users` | email (unique), name, password_hash, email_verified_at, status |
| `auth_memberships` | user_id, company_id, is_admin, is_licensed, licence_number, licence_expires_on, office_id, status, left_at. Unique on user and company |
| `auth_sessions` | token_hash (unique), user_id, company_id, created_at, last_seen_at, expires_at, stepped_up_at, revoked_at, device |
| `auth_factors` | user_id, kind (`totp`, `passkey`, `recovery`), secret (encrypted), confirmed_at |
| `auth_one_time_tokens` | purpose (`invite`, `reset`, `verify`), token_hash, email, company_id, expires_at, used_at |
| `auth_events` | who, what, address, device, time. Append only |
| `auth_support_grants` | staff_user_id, company_id, reason, starts_at, ends_at |
| `company_products` | company_id, product (`charter`, `brokerage`), status, limits |

---

# Part 3. Records and rules

## 6. Rules and states

### The rules that must never break

Each is enforced by the backend, and by the database where it can be.

| # | Rule | How it's enforced |
|---|---|---|
| 1 | One active sale per listing | Unique key on a generated column that holds the listing id only while the sale is active |
| 2 | A sent offer never changes | No update path for its terms. A counter-offer is a new row pointing to the one it answers |
| 3 | Accepting an offer creates the sale, dates, checklist and commission together | One transaction |
| 4 | A passed date changes nothing | No scheduled job may accept, reject, expire or close anything. It flags and reminds |
| 5 | Moving a date keeps the old date, reason and who agreed | Separate history table, append only |
| 6 | Deposit entries are never edited | No update or delete. A mistake gets a correcting entry |
| 7 | Commission lines add up to the total, to the cent | Checked in the same transaction as any change |
| 8 | An attended showing adds the buyer to the shown register | Same transaction as the outcome |
| 9 | A showing can't overlap a trip or its turnaround | Yacht lock, then a locked check of bookings and closed periods |
| 10 | Money is whole cents in `BIGINT`, always with a currency | Column types. A smaller unsigned type stops near $42.9 million |
| 11 | Sale money never appears in charter's ledger or reports | Separate tables; a charter regression test |
| 12 | Two people can't silently overwrite each other | A `version` number on editable records. A stale save is refused with the current record |
| 13 | A new field stays hidden from clients until someone allows it | Public pages are built from a list of allowed fields |

### States

**Listing**

| From | To | When | Also happens |
|---|---|---|---|
| preparing | live | Launch checks pass | Public page opens if visibility is public |
| live | under contract | An offer is accepted | Portals told, public page updated |
| under contract | live | The sale falls through | Backup offers shown to the broker |
| under contract | sold | The sale closes | Removed from portals |
| live, preparing | withdrawn | A broker decides, with a reason | Removed from portals |
| live | expired | A broker confirms the agreement has ended | The date alone only raises a flag |

Launch checks: signed agreement, asking price, at least three photos, description, key specifications.

**Offer:** `open`, then one of `countered`, `accepted`, `declined`, `withdrawn` or `backup`. "Expired" is worked out from the clock, and an expired offer can't be accepted without a new one.

**Sale:** `contract` → `inspection` → `decision` → `closing` → `closed`. Any active stage can become `fell_through`, with a reason.

- Recording the deposit moves it to inspection; survey done, to decision; the buyer's written acceptance, to closing.
- `closed` needs every required checklist item, a decision on each remaining charter, and an approved closing statement where the firm requires one.
- A closed sale is corrected by a firm admin, with a reason, and never by editing history.

**Enquiry:** `waiting`, `replied`, `converted`, `closed`, `spam`. The first reply time is set once.
**Showing:** `booked`, then `attended`, `no_show` or `cancelled`. Moving one cancels it and links the new one.
**Commission:** `expected`, `earned` at closing, `paid`; or `cancelled` if the sale falls through.
**Agreement:** `draft`, `sent`, `signed`, `ended`.

## 7. The engines

### Deadlines

A **contract form profile** describes a form's dates and what silence means. We don't store the associations' text.

| Field | Example: US-style form | Example: Mediterranean-style form |
|---|---|---|
| Deposit due | 3 business days after acceptance | 4 banking days |
| Survey done by | 11 days after acceptance | 10 days |
| Buyer's decision | 15 days after acceptance | 14 days |
| Closing | 30 days, noon | 30 days, noon |
| No answer means | **Rejected** | **Accepted** |

*These are the preview's sample defaults. Only the deposit periods and the meaning of silence come from forms we read. The rest vary by contract, so the broker confirms every date at acceptance.*

**How a date is worked out**

1. Start from the event (acceptance, survey), in the sale's time zone.
2. Count business days or calendar days using the chosen **business calendar**.
3. If a calendar-day result falls on a day off, roll forward when the profile says so.
4. Save the result as a fixed local time and in UTC, with the rule and calendar version used.

A later holiday change never moves a saved date. The console offers to recalculate; a person decides.

**Test case, matching the preview.** US-style form, accepted Tuesday 12 January 2027, Miami:

| Date | Result | Why |
|---|---|---|
| Deposit | Friday 15 January, 5:00 pm | Three business days |
| Survey | Monday 25 January, 5:00 pm | Day 11 is Saturday 23 January |
| Decision | Wednesday 27 January, 5:00 pm | Day 15 |
| Closing | Thursday 11 February, noon | Day 30 |

On the Mediterranean-style form, the four-day deposit falls on **Tuesday 19 January** with the US holiday calendar, because Monday the 18th is a federal holiday. A calendar without that holiday gives Monday. This is why every date stores its calendar.

**Reminders** go to the owner 7, 3 and 1 days before, on the day, and once after it passes. Each firm can change this. Each reminder is a row that can be sent only once.

### Commission

Worked out in whole cents, in this order:

1. **Total** = price × rate, or bands, or a flat fee; never below the agreed minimum
2. Less the **other firm's** share
3. Less **referral** fees
4. The rest is split between the **house** and **brokers**
5. Broker lines round down. The leftover cent goes to the house

| | Sale A | Sale B |
|---|---|---|
| Price and rate | $1,200,000 at 10% | $2,300,000 at 10% |
| Total | $120,000 | $230,000 |
| Other firm | $60,000 (half) | None |
| Referral | None | $10,000 |
| House, 40% | $24,000 | $88,000 |
| Brokers, 60% | $36,000 to one | $66,000 each to two |

Rates are stored in hundredths of a percent, not decimals. Changes after acceptance need a reason and keep the previous split. Firms' own plans, such as rates that rise with yearly sales, come in R2.

### Deposit record

| Entry | Meaning | Who |
|---|---|---|
| `received` | Money arrived with the firm or closing agent | Any broker |
| `banked` | Placed in the trust account | Licensed broker |
| `released` | Paid out at closing | Licensed broker |
| `returned` | Sent back to the buyer | Licensed broker |
| `correction` | Reverses an earlier entry, with a reason | Same as the entry it reverses |

- Balances are always added up from entries, never stored.
- Banked can't exceed received; released plus returned can't exceed banked.
- Received but not banked raises a flag before the firm's limit. The Florida default is **3 working days**.
- If an outside agent holds the money, entries record what the agent confirmed.
- Monthly export per account, so the firm can compare it with the bank statement.

### Showings and the yacht's calendar

Booking a showing, sea trial or survey:

1. Take the existing yacht lock for each day touched.
2. Check trips with their turnaround, closed periods, and other appointments.
3. If clear, save the appointment and a closed period of the new kind `showing`, together.
4. If not, answer `YACHT_BUSY` with the reason and the next free time.

**Check first:** every way of creating a booking, including seats sold per person, must respect the same lock and closed periods. I haven't traced every path.

A yacht listed by us but not run in Aquasync charter has no trips, so only appointments and closed periods apply.

---

# Part 4. API

## 8. API

### Conventions

- Under `/v2/brokerage` unless shown. Same error shape and money format as today.
- **Session cookie** required, except on public and callback routes.
- Lists: `limit`, `cursor`, `sort`, `q`, plus filters. The answer gives `items`, `next_cursor` and counts per tab.
- Edits send `version`. Actions that mustn't repeat need `Idempotency-Key`; those are marked **K**.
- Times come back in UTC, with a `_local` twin and the time zone.

### Sign-in and firm

| Method and path | Purpose | Release |
|---|---|---|
| `POST /v2/auth/login`, `/logout`, `/step-up` | Sign in, sign out, confirm again | R1 |
| `GET /v2/auth/me` | Person, company, marks, products, companies to switch to | R1 |
| `POST /v2/auth/switch-company` | Change company | R1 |
| `POST /v2/auth/password/forgot`, `/reset` | Reset a password | R1 |
| `GET, POST, DELETE /v2/auth/factors` | Second step | R1 |
| `GET, DELETE /v2/auth/sessions` | See and end sessions | R1 |
| `GET /v2/firm/members`, `PATCH …/{id}`, `POST …/{id}/remove` | People. Removing hands over their work | R1 |
| `POST /v2/firm/invitations`, `POST /v2/auth/invitations/accept` | Invite and join | R1 |
| `GET, PATCH /v2/firm/settings` | Branding, defaults, duty broker, reasons, checklists | R1 |
| `GET /v2/firm/audit` | Who did what | R1 |

### Daily work

| Method and path | Purpose | Release |
|---|---|---|
| `GET /today` | Waiting enquiries, offers, passed dates, next steps, agreements, figures | R1 |
| `GET /search` | One box across listings, people and sales | R1 |
| `GET, POST /enquiries`, `GET, PATCH /enquiries/{id}` | Inbox | R1 |
| `POST /enquiries/{id}/assign`, `/reply`, `/convert`, `/close` | Act on one | R1 |
| `GET, POST /contacts`, `GET, PATCH /contacts/{id}` | People and companies | R1 |
| `GET /contacts/duplicates`, `POST /contacts/{id}/merge` **K** | Find and join duplicates. Never automatic | R1 find, R2 merge |
| `GET, POST /buyers`, `GET, PATCH /buyers/{id}` | Buyers and their briefs | R1 |
| `POST /buyers/{id}/stage`, `/lose`, `/reopen` | Move a buyer | R1 |
| `GET, POST, DELETE /buyers/{id}/shortlist` | Chosen yachts | R1 |
| `GET, POST /sellers`, `GET, PATCH /sellers/{id}` | Sellers | R1 |
| `POST /sellers/{id}/valuations`, `/sign` | Value, then open the listing | R1 |
| `GET, POST /notes`, `GET, POST /activities`, `PUT /next-steps` | On any record | R1 |

### Listings and showings

| Method and path | Purpose | Release |
|---|---|---|
| `GET, POST /listings`, `GET, PATCH /listings/{id}` | Stock | R1 |
| `GET /listings/{id}/readiness` | What's missing before launch | R1 |
| `POST /listings/{id}/launch`, `/withdraw`, `/expire` | Change status | R1 |
| `POST /listings/{id}/price` | New price and reason | R1 |
| `GET, POST /listings/{id}/agreements`, `PATCH /agreements/{id}` | Terms, dates, renewal | R1 |
| `POST /agreements/{id}/sign`, `/give-notice`, `/end` | Agreement events | R1 |
| `GET /listings/{id}/register`, `/register.csv` | Who was shown it | R1 |
| `GET /listings/{id}/charters` | Trips and clashes | R1 |
| `POST /listings/import`, `POST /listings/import/{id}/confirm` **K** | Check a file, then save it | R1 |
| `GET /calendar` | Appointments, dates, trips, closed periods | R1 |
| `POST /appointments/check` | Is this time free? Suggests the next one | R1 |
| `POST /appointments` **K**, `POST …/{id}/move`, `/cancel`, `/outcome` | Showings, trials, surveys | R1 |

### Offers, sales and money

| Method and path | Purpose | Release |
|---|---|---|
| `GET, POST /offers` **K** | Record an offer or counter-offer | R1 |
| `POST /offers/{id}/decline`, `/withdraw`, `/keep-as-backup` | Answer one | R1 |
| `POST /offers/{id}/accept-plan` | Show the dates and commission acceptance would create. Saves nothing | R1 |
| `POST /offers/{id}/accept` **K** | Accept and open the sale | R1 |
| `GET /sales`, `GET /sales/{id}` | Sales and one full sale | R1 |
| `POST /sales` **K** | A sale of another firm's yacht to our buyer | R1 |
| `POST /sales/{id}/deadlines`, `POST /deadlines/{id}/complete`, `/move` | Dates | R1 |
| `POST /sales/{id}/deposit-entries` **K** | Record money | R1 |
| `POST /sales/{id}/inspections`, `PATCH /inspections/{id}` | Trials and surveys | R1 |
| `PATCH /checklist/{id}` | Tick a step | R1 |
| `PUT /sales/{id}/parties` | Who's involved, and on which side | R1 |
| `PUT /sales/{id}/commission` | Change the split, with a reason | R1 |
| `POST /sales/{id}/close` **K**, `/fall-through` **K**, `/correct` | End or correct a sale | R1 |
| `GET /commission`, `/commission/mine`, `POST /commission-lines/{id}/pay` **K** | Earnings | R1 |
| `GET, PUT /sales/{id}/closing-statement`, `POST …/approve` | Itemized statement | R2 |

### Files, messages, signing and reports

| Method and path | Purpose | Release |
|---|---|---|
| `POST /files`, `POST /files/{id}/complete` | Get an upload link, then confirm | R1 |
| `GET /files`, `GET /files/{id}/link`, `PATCH /files/{id}` | List, open for 5 minutes, change who can see it | R1 |
| `GET, POST /messages`, `GET, POST /message-templates` | Email and later texts | R2 |
| `POST /signing`, `GET /signing/{id}`, `POST …/remind`, `/void` | Send for signature | R2 |
| `GET, POST, DELETE /share-links` | Shortlist, seller update and co-broker links | R2 |
| `POST /listings/{id}/brochure` | PDF | R2 |
| `GET /matches`, `POST /matches/{id}/dismiss` | Buyers and yachts that fit | R2 |
| `GET /reports/{name}`, `/reports/{name}.csv` | Reports and export | R2 |
| `GET, POST /channels`, `PUT /listings/{id}/channels/{channel}` | Portals | R1 by hand, R2 automatic |
| `GET /export` **K** | Everything the firm owns | R1 |

### Public and callback routes

| Path | Protected by |
|---|---|
| `GET /v2/public/listings/{key}`, photos, `POST …/enquiries` | Public key, rate limit, spam check |
| `GET /v2/public/firms/{key}/listings` | Public key, cached |
| `POST /v2/public/valuations/{key}` | Public key, rate limit, spam check |
| `GET /v2/public/links/{token}`, `POST …/like`, `/message` | Secret link that can expire or be withdrawn |
| `POST /v2/inbound/leadflow/{key}` | Secret path plus sender address check |
| `POST /v2/inbound/email`, `/esign`, `/portal/{name}` | Provider's signature |
| `GET /v2/public/feeds/{token}.xml` | Secret address, one per portal |

### Example: accepting an offer

```http
POST /v2/brokerage/offers/9c1e…/accept
Idempotency-Key: 5f0c…
```
```json
{
  "version": 3,
  "contract_form_id": "us-style",
  "accepted_at": "2027-01-12T14:40:00Z",
  "deadlines": [
    { "kind": "deposit",  "due_local": "2027-01-15T17:00" },
    { "kind": "survey",   "due_local": "2027-01-25T17:00" },
    { "kind": "decision", "due_local": "2027-01-27T17:00" },
    { "kind": "closing",  "due_local": "2027-02-11T12:00" }
  ],
  "co_broker": null
}
```
```json
{
  "sale": {
    "id": "71ab…", "stage": "contract", "listing_id": "1d20…",
    "price": { "amount_cents": 740000000, "currency": "USD" },
    "time_zone": "America/New_York", "version": 1,
    "deadlines": [
      { "id": "…", "kind": "decision", "state": "open",
        "due_at": "2027-01-27T22:00:00+00:00",
        "due_local": "2027-01-27T17:00", "owner_id": "…",
        "silence_means": "rejected",
        "rule": { "from": "accepted_at", "days": 15, "count": "calendar",
                  "roll": "forward", "calendar": "us-federal@2027.1" } }
    ],
    "deposit": { "due_cents": 74000000, "received_cents": 0, "banked_cents": 0 },
    "commission": { "total_cents": 74000000, "status": "expected" },
    "charters_to_sort": 1
  }
}
```

The dates come from `accept-plan`, and the broker can change them first. The server saves what was confirmed, along with the rule each came from.

### Errors

Same shape as today: `{"detail": {"status", "code", "detail"}}`. Codes are part of the contract.

| Code | Status | Meaning |
|---|---|---|
| `SIGN_IN_REQUIRED`, `SESSION_EXPIRED` | 401 | Sign in |
| `SECOND_STEP_REQUIRED`, `CONFIRM_AGAIN` | 401 | Complete the second step, or confirm it's you |
| `NOT_ALLOWED` | 403 | You can see it but not do this |
| `LICENSED_BROKER_REQUIRED` | 403 | Names who can |
| `NOT_FOUND` | 404 | Missing, or another firm's |
| `VERSION_CONFLICT` | 409 | Someone saved first. Includes the current record |
| `LISTING_NOT_READY` | 409 | Lists what's missing |
| `LISTING_UNDER_CONTRACT` | 409 | There's already an active sale |
| `OFFER_EXPIRED`, `OFFER_ALREADY_ANSWERED` | 409 | Can't be accepted |
| `YACHT_BUSY` | 409 | Reason, and next free time |
| `COMMISSION_DOES_NOT_ADD_UP` | 422 | Shows the difference in cents |
| `DEPOSIT_EXCEEDS_BALANCE` | 422 | More than is held |
| `SALE_NOT_READY_TO_CLOSE` | 409 | Lists what's left |
| `FILE_NOT_READY` | 409 | Still being checked for viruses |
| `RATE_LIMITED` | 429 | With the wait |

---

# Part 5. Connections and intelligence

## 9. Files and e-signature

### Files

| Step | What happens |
|---|---|
| 1 | The console asks for an upload link, giving name, size and kind |
| 2 | The browser sends the file **straight to storage**, so the host's size limit doesn't apply. Limit: 100 MB, video 2 GB (R2) |
| 3 | The file waits in a holding area and is scanned for viruses |
| 4 | Clean files become available. Others are blocked and the uploader is told |
| 5 | To open one, the backend checks access and gives a link that lasts 5 minutes |

This changes an existing rule in the storage code, which avoids direct links entirely. Short links given only after an access check keep its purpose.

- **A separate private bucket** for brokerage files, encrypted, with older versions kept.
- **Who can see it:** firm only, buyer's side, seller's side, or both sides. A survey starts as buyer's side.
- Opening a survey, contract, identity paper or bank document is logged.
- **Photos:** resized versions for the console and web. Photos of firm-only listings need a session. Portals need fixed public addresses for full-size originals, so only photos of publicly listed yachts get one.

### E-signature (R2)

- **Buy it.** The existing signature table already names a provider and reference, so an adapter fits.
- Send a packet with one or more documents and signers in order. Store the finished PDF, the provider's evidence file and a fingerprint of each.
- Completing a listing agreement marks it signed. Completing a purchase contract **asks the broker to confirm acceptance**; it doesn't open a sale by itself.
- Firms upload forms they're entitled to use. We don't supply association forms.
- Our own signing page stays for simple acknowledgements. Its links must first be stored as fingerprints ([gap G8](#3-what-exists-today)).

| Provider | Published price | Note |
|---|---|---|
| Documenso Platform | $250 a month, billed yearly | Includes embedded signing under our brand. Check its fair-use terms |
| Dropbox Sign API, Standard | From $250 a month, billed yearly, for 100 requests | A secondary source says embedding starts at this plan |
| Docusign | Not confirmed | Best known to clients. Get a quote |

**Recommendation:** trial Documenso first for its flat price. Keep Docusign as an option for firms whose clients insist on it.

## 10. Messages and lead intake

### Sending

- Email through the existing SES adapter, turned on per firm.
- **From the firm's own domain** once its DNS records are verified; until then, from ours with the firm's name.
- Replies return to a unique address and attach to the right enquiry or sale.
- Every message is stored with its delivery state. Bounces and complaints stop further sending to that address.
- Marketing messages need recorded consent and an unsubscribe link. Replies to an enquiry don't count as marketing.
- **Texts (R2):** US business texting needs carrier registration and consent. Start registration early.
- **Automatic acknowledgement (R2):** a fixed template with the listing's own facts and a named person. No generated text is sent without a person.

### Leads coming in

| Source | How | Release | Notes |
|---|---|---|---|
| Our public pages | Direct | R1 | Always has an owner on arrival |
| **YachtWorld, Boat Trader, boats.com** | **LeadFlow**, Boats Group's lead feed: JSON posted to our address | R2 | Best route for these three. Included in some Boats Group packages, so the firm must have one |
| YATCO, YachtBroker.org | Forwarded email, read by rules | R2 | Ask each for a structured feed |
| Any other site | Forwarded email | R2 | Unreadable ones become an enquiry with the original attached |

LeadFlow facts to build for:

- It sends **no sign-in or signature**. Boats Group suggests allowing only its sending addresses. Its two help pages list different addresses, so confirm them.
- It repeats a lead until we answer with success. The lead id tells us a repeat from a new one.
- Almost every field can be missing, and new ones can appear without notice.

**Every lead, whatever the source:** save the original first, answer quickly, then process. Match to a contact and listing, choose an owner, start the reply clock. A failure keeps the original and alerts someone; it never drops the lead.

**Owner rule:** named broker → the listing's broker → the person's current broker → duty broker.

## 11. Publishing to portals

One internal listing format feeds a converter per portal. Each has its own checks, so a broker sees "YATCO needs a hull material" before sending.

| Route | Reaches | How | Before we can start |
|---|---|---|---|
| **Firm's website** | Their own buyers | JSON feed and embeddable list | Nothing |
| **NautiX 1.4** | Boat24, YachtAll, Rightboat, Band of Boats, Scanboat and others, mostly in Europe | Portals read our XML file | Free and open, with a public validator. Each portal sets its own terms |
| **OpenMarine** | Older UK and European portals | XML file | Only if a customer needs it. NautiX is meant to replace it |
| **YATCO** | YATCO's network | Two-way feed | Commercial agreement |
| **YachtBroker.org (IYBA)** | Association members | Member feed, documented for reading listings | Membership, a fixed outgoing address, and an answer on whether they accept listings from us |
| **Boats Group** | YachtWorld, Boat Trader, boats.com | No public way to send listings in found | Ask them. Until then, keep the manual tracker |

**Rules**

- Changes go out within 15 minutes for push routes; file routes update as soon as the listing changes.
- Sold and withdrawn listings are removed first, ahead of other updates.
- Each send is recorded: what was sent, the answer, and any refusal in plain words.
- A firm-only listing can never be queued for a portal. The database refuses it.
- One portal failing never delays another.
- NautiX rules: original-size photos without watermarks, feeds must pass its validator, and feeds may not be chained.

## 12. Matching, reports and assistant

### Matching (R2)

Compares each buyer's brief with each live listing: budget, type, length, year, cabins, place. **It shows reasons in words**, such as "Within budget" and "4 ft shorter than asked", not a mystery score. Runs when a listing, price or brief changes. Brokers can dismiss a match and say why.

Other firms' yachts join later, once a network agreement allows it. They're stored apart from our clients' listings, with their source and terms.

### Reports (R2)

| Report | Defined as |
|---|---|
| Time to first reply | Middle value, from arrival to the first person's reply. Automatic acknowledgements don't count |
| Enquiry to closing | How many reach qualified, viewing, offer, sale, closed; by the month they arrived |
| Sources | Enquiries, sales and commission by where the person came from |
| Days to sell | First live date to acceptance, by length band |
| Asking and selling price | Final price against first and last asking price |
| Agreements won and lost | Signed, renewed, ended, sold elsewhere |
| Commission | Expected, earned, paid; by broker, office and month |
| Reasons lost | From the firm's own list |

Every figure opens the records behind it. Every report exports, on every plan. Definitions live in one file, so screens and exports can't disagree.

### Assistant (R3)

- Extend today's read-only assistant with sales questions: "Which agreements end next month?"
- **Drafts** replies and descriptions from the listing's own facts. A person always sends.
- Same access as the person asking. Private notes are never included.
- Never states a yacht's value, gives legal advice, negotiates, or changes a record.
- Before use: 50 or more sample questions with known answers, run on each change.

---

# Part 6. Trust

## 13. Law and compliance

**Not legal advice.** A Florida maritime lawyer should confirm this section before launch.

| Topic | What we found | What we build |
|---|---|---|
| Trust account timing (Florida) | Funds go into the broker's trust account within 3 working days of receipt | Separate received and banked dates; early warning |
| Trust records (Florida) | A separate record of all money received and where it went, kept to accounting standards | Append-only entries, statement per sale and per account |
| Closing statement (Florida) | Itemized, to both sides. The broker holding a salesperson's licence signs it | Statement with charges and credits; licensed-broker approval |
| How long to keep records | **Not confirmed** for yacht brokers. A state help page gives five years, but it concerns another department's brokers | A setting per firm. Suggest seven years until advised |
| Anti-money-laundering programs (US) | Sellers of boats are still listed as temporarily exempt from the program rule | Nothing mandatory. Watch for changes |
| Large cash payments (US) | Businesses report cash over $10,000 | Flag it on the deposit entry; the firm files |
| Sanctions (US) | Applies to everyone, whatever the exemption above | Optional screening, R3 |
| Buyers and sellers in Europe | Privacy law, and possibly stricter identity checks | Export, correction and deletion tools; storage region to decide before selling there |

**Identity and sanctions checks (R3):** a checklist per person, their papers, and a screening result from a provider. OpenSanctions lists €0.10 a query, less in volume. A possible match goes to a person. **Nobody is refused automatically.**

**If something must be kept and also deleted:** financial and contract records stay for the set period; everything else about the person is removed or made anonymous.

## 14. Security

A firm will ask these questions before signing.

| Threat | Protection |
|---|---|
| One firm sees another's records | The [four layers](#keeping-firms-apart) and two-company tests |
| A leaving broker takes the client list | Sessions end at once; full export is admin-only, needs confirming again, and is logged; unusual downloads raise an alert |
| A stolen password | Second step; alerts on a new device; confirm again for money |
| **Fake wire instructions** | Bank details never go out in console emails. Changing a payee needs a second person. Emails carry a standing warning to confirm by phone |
| A leaked private link | Long random secret, stored as a fingerprint, expiry, withdrawal, view log |
| A harmful file | Holding area, scan, forced download for unknown types |
| Spam through public forms | Rate limits, hidden field, optional challenge; suspicious items held, not deleted |
| A faked callback | Signature check, or address check where the sender has none; repeats ignored |
| Trouble inside our own team | Named support accounts, time-limited, visible to the firm |
| Loss of data | Backups below, tested by restoring |

**Also required**

- Encryption in transit, with the database certificate checked. That check is optional today.
- Encryption at rest, plus separate encryption for second-step secrets and portal passwords.
- Logs hold ids, never names, emails, messages or link secrets.
- **Audit record:** who, what, before and after, when, from where. Append only, exportable.
- Dependency and secret scanning on every change.
- **Outside security test before the first real firm**, then yearly.
- SOC 2: design for it now, start the formal process when larger firms ask.

## 15. Events and scheduled work

### Events

Added to the existing catalog. An event missing from the catalog cancels the change that raised it, so each needs its type, payload and test together. Payloads carry ids, states, dates and amounts, **never names or notes**.

`ENQUIRY_RECEIVED` · `ENQUIRY_ASSIGNED` · `ENQUIRY_REPLIED` · `LISTING_LAUNCHED` · `LISTING_PRICE_CHANGED` · `LISTING_UPDATED` · `LISTING_WITHDRAWN` · `AGREEMENT_SIGNED` · `AGREEMENT_ENDED` · `SHOWING_BOOKED` · `SHOWING_CANCELLED` · `SHOWING_ATTENDED` · `OFFER_RECORDED` · `OFFER_ACCEPTED` · `SALE_STAGE_CHANGED` · `SALE_DEADLINE_MOVED` · `SALE_DEADLINE_DONE` · `DEPOSIT_RECORDED` · `SALE_CLOSED` · `SALE_FELL_THROUGH` · `COMMISSION_PAID` · `FILE_READY` · `SIGNING_COMPLETED`

Firms can subscribe their own systems to these through the webhooks that already exist.

### Scheduled work

| Every minute | Every night |
|---|---|
| Send due reminders and queued messages | Flag agreements near notice or end dates |
| Process waiting leads | Compare each portal with our listings |
| Send portal updates, removals first | Check money and register totals; alert on any difference |
| Deliver webhooks | Remove expired links, sessions and held files |
| Pick up files that finished scanning | Refresh report summaries |

- Each step can be repeated or overlap without harm, like today's.
- If the job stops for 10 minutes, someone is alerted. On restart it catches up without sending twice.
- **Run it from the main host.** Its Pro plan allows a job each minute, which would replace the separate worker.

## 16. Running it

| Topic | Target |
|---|---|
| Availability | 99.9% a month |
| Speed | Lists and records within 300 ms, Today within 500 ms, for 95% of requests |
| Backups | Lose at most 5 minutes of data; restore within 4 hours. Restore test every quarter |
| Planning size | 200 firms, 2,000 people, 20,000 listings, 1 million activity rows |
| Environments | Development, staging and production, each with its own database, bucket and keys. No real client data outside production |
| Watching | Errors, slow requests, waiting leads, unsent reminders, failed portal updates, job heartbeat |
| Release | Automatic tests, then staging, then production. Database changes work with both the old and new code |
| Feature switches | Per firm, so a section can be trialled with one brokerage |

*Targets and planning size are proposals to agree, not measurements.*

---

# Part 7. Getting there

## 17. Testing

| Kind | What it proves |
|---|---|
| **Two-company tests** | Every endpoint, file and export refuses the other firm. The build fails if a new endpoint has none |
| **At the same moment** | Two acceptances give one sale. A showing and a charter for one slot give one winner. A repeated request gives one result |
| **Known answers** | The deadline and commission tables above, plus daylight-saving changes, year ends, every band edge and odd cents |
| **States** | Every allowed move works; every other move is refused |
| **Money** | Thousands of random splits all add up. Deposit totals never go below zero |
| **Permissions** | Each row of the permission table, by person and mark |
| **Connections** | Recorded samples from each provider: repeats, missing fields, wrong order, outages |
| **Contract with the console** | The preview's nine end-to-end flows, run against the real API |
| **Charter unchanged** | All charter tests pass; its reports show no sale money |
| **Load** | Planning size, at three times expected traffic |

## 18. Moving from today's backend

Charter customers must notice nothing except a better sign-in.

| Step | What | Safe because |
|---|---|---|
| 1 | Export the base tables into the repository; track tests; add a migration tool that records what ran | Changes nothing in production |
| 2 | Build the automatic test run on a fresh database | Catches mistakes from here on |
| 3 | Add `auth_` tables and sign-in beside the current key | Additive |
| 4 | Create staff accounts; the charter console signs in; both methods work | Can switch back |
| 5 | Company and person come from the session. Refuse `X-Company-Id` from browsers | Done once charter has run on sessions without problems |
| 6 | Lock the photo route; move signing links to fingerprints; new bucket | Old links keep working until they expire |
| 7 | Change `yachts`: guest limit may be empty, use is charter, sale or both | Existing yachts become "charter". Charter lists filter by use |
| 8 | Add the `showing` closed-period kind and matching unique keys | Additive. Checked for duplicates first |
| 9 | Add `brk_` tables, behind a switch per firm | Invisible until switched on |

**Effect on the current console:** its server stops adding one company's id and the admin key, and passes the session instead. `VITE_COMPANY_ID` goes away. The crew and guest sides need their own plan before step 5.

The unmerged charter Sales branch isn't part of this. [Document 3](03-reuse-map.md#the-unreleased-sales-work) lists the ideas to copy.

## 19. Delivery plan

| Stage | Backend work | Size | Finished when |
|---|---|---|---|
| **0. Base** | Steps 1 and 2 above | M | A new developer builds and tests everything from the repository |
| **1. Sign-in** | Steps 3 to 6, uploads | L | Two firms on one system pass the two-company tests |
| **2. Listings** | Steps 7 to 9, listings, agreements, import, files | L | A firm keeps its stock and agreements here |
| **3. People** | Contacts, enquiries, buyers, sellers, Today | L | No enquiry without an owner |
| **4. Showings** | Appointments, register, charter checks | M | No showing can land on a charter |
| **5. Sales** | Offers, sales, deadlines, deposits, reminders | L | A past sale runs through end to end |
| **6. Commission** | Splits, earnings, payments | M | Totals match a firm's own spreadsheet |
| **7. Public** | Listing pages, forms, rate limits | M | A web enquiry reaches a broker |
| **R1 gate** | Outside security test, lawyer's review, restore test, one pilot firm | – | All passed |
| **8. Connected** | Email, LeadFlow, forwarded leads, signing | L | A YachtWorld lead arrives on its own |
| **9. Client-facing** | Links, brochures, statements, matching, reports | L | Sellers get updates without a phone call |
| **10. Published** | Website feed, NautiX, then YATCO | L | One edit updates each connected site |
| **11. Larger firms** | Offices, commission plans, single sign-on, checks, assistant | L | A multi-office firm can move over |

**What can overlap:** stages 2 and 3 after stage 1; 4 after 2; 6 and 7 alongside 5. The console keeps running on sample data until each stage lands.

**Start now, because others set the pace:** a pilot brokerage, the Florida lawyer, YATCO and IYBA terms, Boats Group's position on listings and LeadFlow, and text-message registration.

**Skills needed:** backend (Python and MySQL), frontend, testing, part-time infrastructure and security, an outside security tester, a maritime lawyer, and a working broker as adviser.

## 20. Running costs

Published prices, read in December 2026. Not quotes. Usage charges for the database, hosting and storage depend on size and aren't included.

| Service | Price | Needed for | When |
|---|---|---|---|
| Fixed outgoing address (Vercel) | $100 a month per project, plus traffic | YachtBroker.org, which allows listed addresses only | With that connection |
| E-signature | About $250 a month at the plans above | Signing | R2 |
| Email (Amazon SES) | $0.10 to $0.16 per 1,000 sent | All email | R1 |
| Virus scanning (Amazon GuardDuty) | $0.09 per GB in US East, plus a charge per file | Uploads | R1 |
| Sanctions screening (OpenSanctions) | €0.10 a query, down to €0.03 in volume | Checks | R3 |
| YATCO feeds | $395, $650 or $995 a month. The brochure didn't show clearly which price goes with which feed | Publishing | R2 |
| YachtBroker.org feeds | From $300 a month, members only | Reading network listings | R2 or R3 |
| Boats Group LeadFlow | Included in some packages the brokerage buys | YachtWorld leads | R2 |
| NautiX | Free | European portals | R2 |

**To budget separately, with quotes:** security test, legal review, text messages, Docusign if wanted, and SOC 2.

**Ask each network** whether one agreement covers all our customers or each firm needs its own. It decides whether we can include publishing in our price.

## 21. How this compares

From competitors' public pages; none was tested. "Not described" doesn't prove it's missing.

| Capability | Who describes it | Our answer | Release |
|---|---|---|---|
| Buyer and seller pipelines | YachtOne, YachtFlow, Yatzo Pro, Seaventis | Blocks 4 and 5 | R1 |
| Deadlines, escrow record and commission in one sale | Seaventis | Blocks 7 to 9 | R1 |
| What happens if nobody acts by a date | Not described by anyone we read | Deadline engine | **R1, ahead** |
| Showings checked against the yacht's charters | Not seen. Seaventis and SupaSailing not checked for this | Showings engine | **R1, likely ahead** |
| Shown register made automatically | Partly: YachtOne keeps a dated record on each contact. We saw no automatic list for each yacht, but didn't look in every product | Showings engine | **R1, likely ahead** |
| E-signature | Seaventis, SupaSailing, YachtFlow's top plan | Bought, connected | R2 |
| Matching buyers and yachts | YachtFlow, Seaventis, YATCO BOSS | With reasons in words | R2 |
| Brochures and owner updates | Most; Seaventis has an owner portal | Links and PDFs | R2 |
| Publishing to portals | SupaSailing (NautiX), Yatzo Pro, YATCO | NautiX, then YATCO | R2 |
| Identity checks | Seaventis | Checklist and screening | R3 |
| AI assistant | YATCO BOSS | Read-only answers and drafts | R3 |
| Market prices and sold-boat data | YATCO BOSS | **We don't compete here.** Broker-entered comparisons; licensed data if a partner allows | R3 |

**Reading this plainly:** R1 looks strong on running a sale and behind on connections. R2 closes most of that gap. YATCO keeps its lead on market data, because it owns the network.

## 22. Decisions, risks and assumptions

### Decisions needed

| # | Question | Recommendation | Needed by |
|---|---|---|---|
| 1 | Do private notes and other-side files stay hidden from colleagues? | Yes | Stage 1 |
| 2 | Can one firm use both charter and brokerage on the same yacht? | Yes | Stage 1 |
| 3 | Build sign-in, or buy it? | Build the core. If no one can own it long term, buy | Stage 1 |
| 4 | Are the first firms in Florida? | Assume yes | Stage 5 |
| 5 | Who holds deposits: the firm, or an outside agent? | Support both | Stage 5 |
| 6 | Which networks do pilot firms already pay for? | Connect those first | Stage 8 |
| 7 | Who signs portal agreements: us or each firm? | Ask for a platform agreement | Stage 8 |
| 8 | Which signing provider? | Trial Documenso | Stage 8 |
| 9 | How long do we keep records, and where? | Seven years, in the US, until advised | R1 gate |
| 10 | How do we charge: firm, person or listing? | Decide before limits are built | Stage 1 |

### Main risks

| Risk | Effect | What we do |
|---|---|---|
| Sign-in takes longer than hoped | Everything real waits | Console work continues on sample data. Nothing goes live without it |
| A wrong contract date costs a client a deposit | Legal claim, lost trust | Broker confirms every date; rule shown in words; adviser and lawyer review; clear terms of service |
| Networks refuse, delay or charge more | Publishing slips | Website feed, NautiX and the manual tracker don't depend on them |
| Changes break charter | Current customers affected | Additive steps, switches, charter tests on every change |
| Too much in R1 | Late and unproven | Stages 1 to 4 are useful alone. Pilot there if needed |
| One person holds the knowledge | Fragile | Tests and base tables in the repository from day one |

### What I assumed

- US dollars first. Every amount stores its currency; converting between currencies comes later.
- English first.
- Brokers work on their own firm's records. Sharing between Aquasync firms is R3 or later.
- Sizes are my judgement, not measured.
- Targets in [section 16](#16-running-it) are proposals.

---

# Appendix A. Tables

**Every table also has** `id CHAR(36)`, `company_id CHAR(36)`, `created_at`, `updated_at`, `created_by`. Editable ones add `version INT`. Times are `DATETIME` in UTC. Money is `BIGINT` cents with `currency CHAR(3)`. Rates are whole hundredths of a percent (`_bp`). Links between tables include `company_id`. Text settings must match `yachts` and `customers`, or links and joins between them fail.

*Append only* means the service has no way to change or delete a row.

### People

| Table | Main columns | Keys and limits | Release |
|---|---|---|---|
| `brk_contact_profiles` | customer_id, kind (person, company), prefers, owner_id, city, time_zone | One per customer | R1 |
| `brk_contact_links` | from_id, to_id, relation (spouse, captain, lawyer, company owner, other) | No self links | R1 |
| `brk_consents` | contact_id, channel, purpose, state, source, wording | Append only | R2 |
| `brk_enquiries` | kind (buy, sell), source, source_ref, name, email, phone, message, listing_id, contact_id, owner_id, owner_reason, status, arrived_at, first_reply_at | Unique on source and source_ref | R1 |
| `brk_buyers` | contact_id, owner_id, stage, budget_cents, length_min, length_max, type, year_from, cabins, place, use, financing, timing, trade_in, lost_reason | | R1 |
| `brk_shortlist_items` | buyer_id, listing_id or outside_yacht_id, liked_at, note | Exactly one of the two | R1 |
| `brk_sellers` | contact_id, owner_id, stage, yacht_id or typed yacht details, listing_id, lost_reason | | R1 |
| `brk_valuations` | seller_id, amount_cents, low_cents, high_cents, comparables (JSON), note, by | Append only | R1 |

### Listings

| Table | Main columns | Keys and limits | Release |
|---|---|---|---|
| `brk_listings` | ref, yacht_id, seller_contact_id, broker_id, status, visibility (firm, public), price_cents, description, public_key, listed_on, live_at, sold_at | Unique ref per firm. One current listing per yacht | R1 |
| `brk_price_changes` | listing_id, old_cents, new_cents, reason, at | Append only | R1 |
| `brk_agreements` | listing_id, type, starts_on, ends_on, renews, renewal_months, notice_days, notice_given_on, protection_months, commission_terms (JSON), minimum_cents, status, signed_at, file_id | End after start | R1 |
| `brk_outside_yachts` | name, builder, model, year, length, type, price_cents, firm, broker, source, source_ref | | R1 |
| `brk_appointments` | kind (showing, sea_trial, survey, open_day), listing_id or outside_yacht_id, buyer_id, sale_id, broker_id, starts_at, ends_at, time_zone, place, status, interest, feedback, blackout_id, moved_from_id | End after start | R1 |
| `brk_introductions` | listing_id, contact_id, appointment_id, how, by, at | Append only. One per listing and person | R1 |

### Offers and sales

| Table | Main columns | Keys and limits | Release |
|---|---|---|---|
| `brk_offers` | listing_id or outside_yacht_id, buyer_id, made_by (buyer, seller), answers_id, amount_cents, deposit_bp, conditions, expires_at, status, answered_at | One answer per offer. Terms never change | R1 |
| `brk_contract_forms` | name, silence_means, date rules (JSON), calendar_id, status, version | Old versions kept | R1 |
| `brk_calendars`, `brk_calendar_days` | name, region, weekend days, version; date, name | Unique date per calendar | R1 |
| `brk_sales` | listing_id or outside_yacht_id, buyer_id, offer_id, contract_form_id, stage, price_cents, time_zone, accepted_at, closed_at, fell_reason, *active_listing_id (generated)* | **Unique active_listing_id.** Unique offer_id | R1 |
| `brk_sale_parties` | sale_id, role, side, contact_id or user_id, firm_name | | R1 |
| `brk_deadlines` | sale_id, kind, name, due_at, due_local, rule (JSON), silence_means, owner_id, done_at, result | Index on open and due | R1 |
| `brk_deadline_moves` | deadline_id, from_at, to_at, reason, agreed_by | Append only | R1 |
| `brk_inspections` | sale_id, kind, at, surveyor, yard, result, estimate_cents, appointment_id | | R1 |
| `brk_checklist_items` | sale_id or listing_id, label, required, owner_id, due_on, done_at, done_by, file_id | | R1 |

### Money

| Table | Main columns | Keys and limits | Release |
|---|---|---|---|
| `brk_deposit_entries` | sale_id, kind, amount_cents, happened_on, holder, reference, note, corrects_id, by | Append only. Amount above zero | R1 |
| `brk_commission_plans` | sale_id, basis, terms (JSON), total_cents, reason, replaces_id | Newest one is current | R1 |
| `brk_commission_lines` | plan_id, who (firm, referral, house, broker), user_id or name, share_bp, amount_cents, status | Lines equal the plan total | R1 |
| `brk_commission_payments` | line_id, amount_cents, paid_on, reference | Append only | R1 |
| `brk_closing_statements`, `brk_closing_lines` | sale_id, status, approved_by, approved_at, file_id; side, label, charge or credit, amount_cents | Approved ones never change | R2 |

### Files, notes and history

| Table | Main columns | Keys and limits | Release |
|---|---|---|---|
| `brk_files` | name, kind, storage_key, size, type, checksum, state (waiting, ready, blocked), access, belongs_to kind and id, replaces_id | Unique storage_key | R1 |
| `brk_file_views` | file_id, user_id or link_id, at, address | Append only | R1 |
| `brk_notes` | belongs_to kind and id, text, visibility (firm, side, private), side, by | | R1 |
| `brk_activities` | belongs_to kind and id, kind, data (JSON), at, by | Append only | R1 |
| `brk_next_steps` | belongs_to kind and id, what, due_on, owner_id, done_at | One open step per record | R1 |
| `brk_audit` | who, action, record, before and after (JSON), address, session_id | Append only | R1 |
| `brk_share_links`, `brk_share_views` | kind, token_hash, allowed fields, expires_at, withdrawn_at; link_id, at | Unique token_hash | R2 |
| `brk_signing_packets`, `brk_signers` | provider, provider_ref, status, file_id, evidence_file_id; contact_id, order, status, signed_at | Unique provider_ref | R2 |

### Messages, publishing and firm

| Table | Main columns | Keys and limits | Release |
|---|---|---|---|
| `brk_firm_settings` | duty_broker_id, reminder days, default form, house share, banking days, checklist, reasons, branding | One per firm | R1 |
| `brk_offices` | name, address, time_zone | | R2 |
| `brk_reminders` | deadline_id or agreement_id, when_kind, send_at, sent_at | Unique, so it's sent once | R1 |
| `brk_messages` | direction, channel, to, from, subject, body, belongs_to kind and id, state, provider_ref | | R2 |
| `brk_message_templates` | name, channel, body, status | | R2 |
| `brk_inbound_items` | source, source_ref, raw file, state, error, enquiry_id | Unique on source and source_ref | R2 |
| `brk_channels` | name, kind, settings, secret (encrypted), status | | R1 by hand |
| `brk_channel_listings` | channel_id, listing_id, state, remote_ref, remote_url, sent_checksum, last_sent_at, error | One per channel and listing | R1 by hand |
| `brk_publish_runs` | channel_id, started_at, finished_at, sent, removed, refused | | R2 |
| `brk_matches` | buyer_id, listing_id, reasons (JSON), state, dismissed_reason | One per pair | R2 |
| `brk_checks` | contact_id, kind, provider_ref, result, reviewed_by, reviewed_at | | R3 |

### Changes to existing tables

| Table | Change |
|---|---|
| `yachts` | `capacity_max_guests` may be empty, and is required before charter use. New `use` (charter, sale, both), default charter. Unique `(company_id, id)` |
| `customers` | Unique `(company_id, id)` |
| `availability_blackouts` | Allow kind `showing` |
| `booking_documents` | `sign_token` replaced by a fingerprint |

# Appendix B. Sources

**Read in code:** production backend `f32de2c`; older backend's `origin/Auth` branch; this repository at `6e0703b`; the [interactive preview](../preview/broker-console-preview.html).

**Connections:** [LeadFlow receiver guide](https://support.boatwizard.com/article/752-leadflow-receiver-guidelines), [LeadFlow overview](https://support.boatwizard.com/article/710-leadflow), [LeadFlow packages](https://www.boatsgroup.com/advantage/leadflow), [NautiX 1.4](https://nautix.nautic-network.org/), [NautiX rules](https://www.nautic-network.org/code-of-conduct), [NautiX partners](https://www.nautic-network.org/partners), [YATCO feeds](https://www.yatco.com/wp-content/uploads/2025/07/YATCO-API-Feeds-Brochure-General.pdf), [YachtBroker.org feeds](http://iyba.org/mls-data-feeds)

**Hosting and services:** [Vercel function limits](https://vercel.com/docs/functions/limitations), [Vercel scheduled jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing), [Vercel fixed addresses](https://vercel.com/docs/connectivity/static-ips), [Amazon SES prices](https://aws.amazon.com/ses/pricing/), [GuardDuty scanning price](https://aws.amazon.com/about-aws/whats-new/2025/02/amazon-guardduty-malware-protection-s3-price-reduction), [Documenso prices](https://documenso.com/pricing), [Dropbox Sign API prices](https://sign.dropbox.com/products/dropbox-sign-api/pricing), [embedding on Dropbox Sign](https://verdocs.com/?p=13952), [OpenSanctions prices](https://www.opensanctions.org/api/)

**Law:** [Florida chapter 326](https://www.flsenate.gov/Laws/Statutes/2026/Chapter326/All), [Florida rule 61B-60.006](https://www.law.cornell.edu/regulations/florida/Fla-Admin-Code-Ann-R-61B-60-006), [US exemption for boat sellers, 31 CFR 1010.205](https://www.ecfr.gov/current/title-31/subtitle-B/chapter-X/part-1010/subpart-B/section-1010.205), [state help page on broker records](https://myfloridalicense.custhelp.com/app/answers/detail/a_id/1788/~/how-long-does-a-broker-have-to-keep-business-records%3F)

**Competitors and contract forms:** listed in [document 1](01-research-findings.md#sources).

**From general knowledge, not checked for this document:** US cash-reporting and sanctions duties, text-message registration, email marketing rules, and SOC 2.
