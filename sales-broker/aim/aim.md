# AIM: Aquasync Broker Console

Read this before planning or building anything for yacht brokers in Aquasync. It says what we are building, who it is for, what already exists, and which choices are still open.

Written 30 December 2026 from backend `main` at `f32de2c`, frontend `main` at `b056228`, and the open Sales pull requests. If the code disagrees with this file, trust the code and update this file.

**How firm each statement is**

| Label | Meaning | What Claude Code should do |
|---|---|---|
| **DECIDED** | The product owner chose it | Follow it |
| **EXISTS** | On `main` today | Reuse it |
| **UNRELEASED** | Built in an open pull request, not merged or live | Adapt it, do not assume it is there |
| **PROPOSED** | A recommendation, not yet agreed | Confirm before building |
| **OPEN** | Needs an answer from the product owner | Ask, do not guess |

---

## 1. The aim

**Give a yacht sales broker one place to win a listing, find the buyer, and take an accepted offer to closing without missing a date or losing track of a commission.**

- **DECIDED:** the broker console is for **yacht sales brokers**, not charter brokers.
- **DECIDED:** plan first. The feature list is agreed before design and build start.
- Aquasync today is a **charter booking platform**. It has a strong yacht record but no concept of a yacht being for sale.
- The broker console extends that yacht record into sales. It does not replace or weaken the charter product.

### What success looks like

A broker can answer these from the console without opening a spreadsheet or an inbox:

1. Which enquiries have not been answered, and whose are they?
2. Which of my listing agreements expire soon?
3. Which buyers are interested in this yacht, and what has each one seen and offered?
4. What is due this week on every sale under contract?
5. Where is the deposit held, and when was it received?
6. What will I earn when this closes, and who shares it?

---

## 2. Who uses it

| User | Needs most | Must not see |
|---|---|---|
| **Listing broker** (acts for the seller) | Agreements, pricing, marketing, seller updates | Another broker's private notes, unless shared |
| **Buyer's broker** (same firm) | Enquiries, matching, showings, offers | The seller's private position, unless shared |
| **Co-broker** (another firm) | Listing facts, showing times, commission offered | Private notes, other buyers, the rest of the fleet |
| **Manager or principal** | All open sales, response times, commission due | Nothing hidden |
| **Office or closing coordinator** | Deadlines, documents, deposit, closing papers | Commission details, if the firm restricts them |
| **Seller** | Activity on their yacht, offers | Buyer contact details, internal notes |
| **Buyer** | Shortlist, yacht details, next steps | Seller's private position, other offers, internal notes |

Role names and exact visibility are **PROPOSED**.

---

## 3. How a yacht sale runs

A broker works two sides at once: one seller to keep informed, and several buyers to move forward.

| # | Stage | What the broker does | What goes wrong without a tool |
|---|---|---|---|
| 1 | Win the seller | Value the yacht, sign a listing agreement | The agreement expires unnoticed and the listing moves to a rival |
| 2 | Prepare | Collect photos, specifications and papers | Launch waits on one missing item nobody tracked |
| 3 | Market | Publish to broker networks, boat sites and the firm's website | The same details are typed many times and drift apart |
| 4 | Find the buyer | Answer, qualify, shortlist, arrange showings | The first firm to reply wins the buyer |
| 5 | Agree a price | Trade offers, sign the purchase agreement, take a deposit | Verbal changes are disputed later |
| 6 | Check the yacht | Sea trial and survey, then the buyer accepts, rejects or renegotiates | A missed acceptance date can end the contract |
| 7 | Close | Settle money and papers, pay commissions | Late documents, or an argument over who introduced the buyer |

### Rules of the trade the product must respect

- **Listing types.** A central (exclusive) listing names one firm. An open listing can be held by several. The listing type affects who is owed commission.
- **Commission.** Around 10% of the sale price is common, usually paid by the seller, and shared when another broker brings the buyer. Always store the agreed terms. Never hard-code a percentage.
- **Deposit.** About 10% is common. It sits in a broker's trust or escrow account, or with another agreed holder.
- **Acceptance rules depend on the contract form.** On some forms silence means the buyer has rejected the yacht. On others the buyer must reject in time. **Never infer acceptance from a date passing.** Show the deadline and record what the parties did.
- **A survey normally belongs to the buyer who paid for it.** Do not file it on the yacht's shared record or show it to the seller or other buyers without permission.
- **One yacht can have several buyers and offers.** Only one sale should normally be under contract at a time, sometimes with a backup offer.
- **One firm can hold both sides.** Record who represents whom, and keep each side's private notes apart.

### Florida, if the brokers work there (OPEN)

- State law defines a yacht as a pleasure vessel **over 32 feet**. A 2024 amendment removed the earlier 300-ton limit, so older guides are out of date.
- Brokers and salespeople who sell for others need a licence.
- Deposits go into a trust account with separate records, and both parties get an itemized closing statement.
- Check the current text of chapter 326, and have a lawyer confirm it, before building anything that claims compliance.

---

## 4. What exists today

### 4.1 The Yacht module (EXISTS)

This is the closest thing to a broker console on `main`. The console calls it **Fleet & yachts**. It is written for a charter operator, but most of the yacht record carries over to sales.

| Capability | Backend (`/v2/admin` unless noted) | Frontend |
|---|---|---|
| Yacht list, add, edit, retire | `/yachts`, `/yachts/{id}` | `src/surfaces/admin/fleet/`, `src/api/yachts.js` |
| Specifications: dimensions, builder, year, hull ID, engines, speed, tanks, cabins | `/yachts/{id}/specification` | `yacht/tabs/SpecificationsTab.jsx` |
| Photos, ordered, first is the cover | `/yachts/{id}/media` | `yacht/tabs/MediaTab.jsx`, `src/api/gallery.js` |
| Registration, insurance, survey and other papers, with expiry | `/yachts/{id}/documents`, `/yacht-documents/expiring` | `yacht/tabs/CertificatesTab.jsx` |
| Amenities | `/yachts/{id}/amenities` | `yacht/tabs/AmenitiesTab.jsx` |
| Service history, cost, engine hours | `/yachts/{id}/maintenance-logs` | `fleet/maintenance/` |
| Closed dates: maintenance, owner use, general | `/blackouts` | `fleet/maintenance/` |
| Regions, marinas, fleets, categories | `/regions`, `/marinas`, `/fleets`, `/yacht-categories` | `fleet/setup/` |
| "Ready to publish" checks | Rules in the catalog services | `publishReadiness` in `src/domain/yachts.js` |

The profile also has crew-requirement and turnaround tabs. Those are for charter only.

**Missing for sales:** asking price and price history, listing status, listing agreement, seller, tax and flag position for sale, buyer interest, showings, offers and commission. The API also has no field for a yacht description.

### 4.2 Supporting modules (EXISTS)

| Module | Useful to brokers for | Limit |
|---|---|---|
| Customers | Name, email, phone, company, country, duplicate check | No buyer or seller role. Tags and dated notes are not in the API |
| Availability | Calendar, overlap protection for each hull | Built around charter trips |
| Documents | Versioned templates, signing links, signature evidence | Signed documents belong to a **booking** |
| Payments | Ledger, refunds, manual checks | Belongs to a **booking**. Not connected in the console yet |
| Quotes and pricing | Rate cards, fees, taxes | Charter prices only |
| Reports, payouts | Exports, saved reports | Charter figures only |
| Webhooks, API keys | Sending events to other systems | Event list covers bookings, payments, crew and documents |
| Assistant | Read-only questions about live records | Charter tools only |
| Widgets, storefront, booking chat | Capturing interest from the website | Charter booking only |

### 4.3 The Sales work (UNRELEASED)

Open pull requests: backend **#4**, frontend **#2**, storefront **#15**. They are **on hold**. They were shaped for charter enquiries and need adapting to yacht sales before anyone merges them.

- **What it has:** an enquiry list and board, owner and next step on every deal, first-reply timer, activity timeline, lost reasons, versioned proposals behind a private link, opened and approved status, and office alert emails.
- **Backend:** `app/modules/sales/` and `migrations/sales/01_schema.sql`, with tables `sales_enquiries`, `sales_activities`, `sales_proposals`, `sales_proposal_options` and `sales_proposal_tokens`.
- **Frontend:** `src/surfaces/admin/sales/`, `src/surfaces/proposal/`, `src/domain/sales.js`, `src/api/sales.js`.

**Keep these ideas:** a next step on every open deal, an append-only timeline, sent proposals that cannot be edited, private notes stripped field by field, and link tokens stored only as hashes.

**Change these before using it for yacht sales:**

| Today | Why it breaks for sales |
|---|---|
| Stages are new, qualified, proposal, contract, deposit, booked, lost | A sale needs offer, survey, acceptance and closing. Sellers need their own path |
| The brief asks for occasion, guests and trip dates | A buyer has a budget, size, type, year, use, financing and timeline |
| A second message from the same email joins the open enquiry | One person can ask about several yachts, or sell one and buy another |
| `order_placed` marks an open enquiry as won when that email books a charter | A buyer who charters a day trip would have their purchase enquiry closed as booked |
| Approving a proposal moves the deal to contract | Liking a yacht on a shortlist is not an offer |
| Proposal options carry a trip, duration and charter price | A sale shortlist needs asking price, location and yacht facts |
| Matching scores guests, dates and departures | Buyer matching needs size, price, type, year and location |
| Owners are the console's sample staff | There are no real broker accounts |

---

## 5. What we are building

The plan has 24 features. **The priorities are PROPOSED, not agreed.** The live plan is the source of truth: [Yacht broker feature plan](https://claude.ai/artifact/BMJ8rhxwYyZS2PvK67VQKt).

### Must have: run one sale from start to finish

| # | Feature | Outcome for the broker | Starting point |
|---|---|---|---|
| 1 | A login for each broker | Own work is visible, changes carry a real name | New. See section 7.1 |
| 2 | Yacht-for-sale record and web page | Details are typed once and used everywhere | Yacht module |
| 3 | Seller enquiry and valuation form | Owners who want to sell arrive with yacht details filled in | Unreleased public enquiry route |
| 4 | Listing agreement with end date | Renewal reminder before the listing is lost | New |
| 5 | One enquiry list with a named broker | No lead is missed | Unreleased Sales |
| 6 | Showings and sea trial calendar | Buyer, seller, captain and yacht agree on one time | Availability and blackouts |
| 7 | Offers and counter-offers | Every price and condition is on record, for each buyer | New |
| 8 | Deadline tracker | Warning before deposit, survey, acceptance or closing dates | New, using the next-step pattern |
| 9 | Deposit and escrow record | Amount, date received, and who holds it | New |
| 10 | Commission and split | Each broker sees what they will earn | New |

### Next: look professional and save time

Listing preparation checklist, seller update report, PDF brochure, publishing to broker networks and boat sites, instant first reply, buyer wish list and matching, shortlist link with opened status, contracts and signing, closing checklist and statement, sharing a listing with another brokerage, proof of introduction.

### Later

Price guide from similar yachts, new-listing and price-drop alerts, manager dashboard.

### Do not build

- **A listing network or marketplace.** Connect to the ones brokers already use.
- **A library of legal contract forms.** Brokers use association or specialist forms.
- **Anything that holds buyers' money.** Record where the deposit is. The escrow account holds it.
- **AI that negotiates**, values a yacht as fact, or answers on price, offers or the seller's position. Those go to a person.

---

## 6. Competitors and where we can win

Public pages were checked 25 to 30 December 2026. No product was tested. "Not described" does not prove a feature is missing.

| Product | Strongest at | Not described | Broker price |
|---|---|---|---|
| **YachtOne** | Buyer and seller boards, contract dates that become tasks, website activity | Commission splits, e-signature, response-time scoring | $850 a month with pipelines |
| **YachtFlow** | Yacht records, matching, brochures, private / agency / co-broker visibility | Lead inbox, survey deadlines, commission splits | €79 to €229 a month, launch price |
| **Keelson** | Fast AI replies, "needs a person" queue, routing by enquiry type | Offers, closing, listings | $1,495 a month for 5 brokers |
| **Yatzo Pro** | Buyer profile, lead score with a plain reason, leads per listing | Offers, closing, leads from elsewhere | €249 for 1 user, €999 for 4 |
| **Yachtvara** | Charter proposals that update live | Yacht sales | $59 a month and up |

**Closer rivals:** Seaventis and SupaSailing. Seaventis describes seller and buyer records, a listing pipeline, showings, survey and sea trial tracking, escrow, commission invoices and an owner portal. Treat it as the benchmark for the full sale workflow. These notes come from earlier research and search summaries, so look at both products properly before copying or claiming anything.

**Connect to, rather than compete with:** YATCO, YachtBroker.org and Boats Group for listings, and YachtCloser for contract forms.

### Ideas worth borrowing

- Separate buyer and seller paths with real yacht-sale stages (YachtOne)
- Contract dates that become tasks with an owner (YachtOne)
- Three visibility levels: private, firm, one co-broker (YachtFlow)
- A queue that says why each lead needs a person (Keelson)
- A lead score shown with its reason (Yatzo Pro)
- A strict divide between client view and private notes (Yachtvara)

### Our angle (PROPOSED)

1. **Sale and charter on one yacht.** A listed yacht can earn from charters while it is for sale, with showings kept clear of trips. None of the five main products describes guests booking and paying for a charter themselves.
2. **The whole sale in one record.** Seller, buyers, offers, deadlines, escrow record and commission sit together.
3. **Commission from day one.** This beats the five above, but only matches Seaventis and SupaSailing. Do not market it as unique.

---

## 7. How to build it

Everything here is **PROPOSED** unless marked EXISTS.

### 7.1 Broker accounts come first

EXISTS: the deployed console has **one shared password**. Its staff sign-in is a mock-up in the browser. `X-Actor-Id` is a value the browser sends, so it is a label and not proof of who acted. Current roles are Owner admin, Ops, Finance and Dock. There is no Broker role.

Private notes, "my listings", commission and proof of introduction all depend on knowing who someone is. **Do not ship per-broker privacy on the current sign-in**, and enforce access on the backend, not only by hiding screens.

### 7.2 Suggested records

| Record | Holds | Links to |
|---|---|---|
| **Contact** | A person or company, who may be buyer, seller or both | Existing customers, if they fit |
| **Sale listing** | Asking price and history, status, visibility, listing broker, seller | One yacht |
| **Listing agreement** | Type, start and end dates, commission terms, signed copy | One sale listing |
| **Buyer enquiry** | Source, needs, owner, next step, timeline | One contact, any number of listings |
| **Showing or sea trial** | Time, place, people, outcome | One listing, one buyer |
| **Offer** | Amount, conditions, expiry, who made it, the offer it answers | One listing, one buyer |
| **Sale** | The accepted offer, stage, contract dates, result | One listing, one buyer |
| **Deadline** | What is due, when, who owns it, what happened | One sale or agreement |
| **Deposit record** | Amount, holder, received, released | One sale |
| **Commission line** | Who, share, amount, status | One sale |
| **Activity** | What happened, when, by whom. Append only | Any of the above |

### 7.3 Suggested stages

- **Seller:** new, qualified, valued, agreement sent, agreement signed, preparing, live, under contract, sold, or withdrawn / expired
- **Buyer:** new, qualified, shortlist, showing, offer, under contract, sea trial and survey, accepted, closing, closed, or lost

Buyers and sellers get separate boards. A sale joins them.

### 7.4 Traps in the current code

- **`yachts.status` is about charter.** `active` means guests can book it. Never use it for "for sale" or "sold". Give the sale listing its own status.
- **Creating a yacht requires a guest limit** (`capacity_max_guests`). A yacht that is only for sale may not have one. Decide how to handle this, and do not enter a fake number.
- **Asking price is not a charter price.** Keep it out of rate cards, offerings and quotes.
- **Showings must respect trips.** Check bookings and turnaround before confirming one, and close the hull for that time. A blackout kind for showings needs a database change, because only `maintenance`, `owner_use` and `general` are allowed.
- **Sale deposits are not revenue.** Keep them out of the booking payment ledger and charter reports.
- **Documents hang off bookings.** Reuse the versioning, hashing and signature rules, but sale papers need their own link.
- **Yacht photos are served without the admin key.** `/v2/yacht-media/` needs only the company and photo ids. Off-market yachts need a stricter route.
- **Two known link faults.** API signing links point to `localhost`, and so do guest order links. Fix the signing links before relying on e-signature. Emails to guests are switched off.
- **Uploads are capped at 4 MB** on the current hosting. Signed contracts and surveys are often larger.
- **New events must be added to `app/shared/event_catalog.py`.** An unknown event rolls back the change that raised it. Events never carry names, emails or free text.
- **The word "sales" already means charter sales** in Reports. Name new routes and tables so the two cannot be confused.

---

## 8. Engineering rules

### Backend (FastAPI, MySQL, raw SQL)

- One folder per domain in `app/modules/`. Calls go router, then service, then repository. Pure logic goes in `*_rules.py`. Register new routers in `app/routers.py`.
- The company comes from `X-Company-Id` through `get_company_id`. Never read it from a body or query. Scope every query by `company_id`.
- Services raise domain errors. Only routers turn them into HTTP, with a stable `code`.
- Money is integer cents with a currency, in `BIGINT`. An unsigned `INT` stops near $42.9 million, which is too small for some yachts.
- Store times in UTC and show the time zone.
- Migrations are plain SQL run by hand, **before** the code that needs them is deployed. Say in the header whether a file is safe to run twice. Never run one on the live database without approval.
- Reminders cannot rely on background loops in production. Use the scheduled jobs in `app/modules/ops/`.

### Frontend (React 19, Vite, Tailwind, JavaScript with JSDoc)

- Read `src/README.md` first. It sets where each file goes.
- Screens in `src/surfaces/admin/<section>/`, rules in `src/domain/`, calls in `src/api/`, shared parts in `src/components/` and `src/ui/`.
- Every action works on the sample workspace and the live API. Hide what the API cannot store, using `canStore`.
- Add navigation in one place: `src/surfaces/admin/layout/navigation.js`.
- Reuse `StatusBadge`, `Panel`, `Table`, `Field`, `Modal` and the gallery. Status is always shown in words, not colour alone.
- Prefer one focused editor on screen over long expanded lists.
- Checks: `npm run lint`, `npm test`, `npm run build`, `npm run e2e`.

**Outdated notes to ignore:** the frontend `CLAUDE.md` says the app runs entirely on mocks with no `fetch` calls. That is no longer true. `src/api/http.js` and most modules are connected. `README.md` and `integration/PENDING.md` are more current, though they predate the latest work in places. The backend `README.md` mentions `tests/` and `scripts/` folders that are not in the repository.

### Trust and privacy

- Build every client, seller and co-broker view field by field, so new fields stay private by default.
- Keep a dated record of who introduced a buyer, and never let it be silently edited.
- A signed or sent document is never changed. Issue a new version.
- Log access to off-market listings when they are shared outside the firm.

### Build order

1. Broker accounts, roles and backend access rules
2. Sale listing, seller contact, listing agreement
3. Buyer enquiries, adapted from the unreleased Sales work
4. Showings and sea trials on the shared calendar
5. Offers, then the sale record with deadlines
6. Deposit record and commission
7. The "Next" list

Each step should be usable alone and must leave charter booking unchanged.

### Is it done?

- [ ] It helps win a listing, find a buyer or reach closing
- [ ] It has an owner, a next step and a history where those apply
- [ ] Access is enforced on the backend
- [ ] A second buyer, a co-broker and a yacht that is also chartered were all considered
- [ ] Charter flows still pass their tests
- [ ] This file is updated if the aim or a decision changed

---

## 9. Open questions

Ask before building anything that depends on these.

1. Is this for our own sales team, or a product sold to other brokerages? Selling it needs separate, private accounts for each company.
2. Where will the brokers work, and which licence rules apply?
3. Which listing networks do they already pay for?
4. Which contract forms do they use now?
5. What is the usual commission, and how is it split inside the firm and with other brokers?
6. Should a charter yacht be offered for sale from the same record?
7. Is the 24-feature list agreed, and are the 10 must-haves right?

---

## 10. Words we use

| Word | Meaning here |
|---|---|
| **Yacht** | The physical boat, one record per hull |
| **Listing** | A yacht offered for sale, with a price and an agreement |
| **Offering** | EXISTS in code. A charter trip on a yacht. **Not** a sale listing |
| **Quote** | EXISTS in code. A charter price. **Not** an offer |
| **Offer** | A buyer's price and conditions for a yacht |
| **Enquiry** | Someone asking to buy or sell, before an offer |
| **Sale** | An accepted offer on its way to closing |
| **Booking** | A charter trip. Never use it for a sale |
| **Central listing** | One firm has the exclusive right to sell |
| **Co-broker** | A broker from another firm who brings the buyer |
| **Sea trial** | A test run for a serious buyer |
| **Survey** | An independent inspection, usually paid for by the buyer |

---

## 11. Sources

- **Code:** `aquasync-booking-engine-backend` and `aquasync-booking-engine-frontend`, `main` and the Sales pull requests
- **Plan:** [Yacht broker feature plan](https://claude.ai/artifact/BMJ8rhxwYyZS2PvK67VQKt)
- **Competitors:** [YachtOne](https://www.yachtone.io/yacht-deal-pipeline), [YachtFlow](https://yachtflow.io/en/solutions/courtier), [Keelson](https://keelsonintelligence.com/for/yacht-brokers/), [Yatzo Pro](https://yatzo.com/pro), [Yachtvara](https://www.yachtvara.com/pricing), [Seaventis listings](https://www.seaventis.com/en/yacht-platform-features/sales-listings), [Seaventis finance](https://www.seaventis.com/en/yacht-platform-features/sales-finance), [SupaSailing](https://supasailing.com/solutions/sales-broker)
- **Trade practice:** [MarineMax brokerage process](https://www.marinemax.com/brokerage/brokerage-process), [Boat International on brokers](https://www.boatinternational.com/yachts/luxury-yacht-advice/guide-to-brokerage-representatives-dealers-representatives), [Berthon on buying](https://www.berthoninternational.com/about-berthon-international/how-to-buy/)
- **Florida law:** [definitions, section 326.002](https://www.flsenate.gov/Laws/Statutes/2024/326.002), [escrow and closing, section 326.005](https://codes.findlaw.com/fl/title-xxiv-vessels/fl-st-sect-326-005/)
- **General trade knowledge, not sourced:** survey ownership, backup offers and dual representation. Confirm these with a working broker.
