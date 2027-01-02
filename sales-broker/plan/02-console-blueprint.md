# 2. Console blueprint

What a broker sees and does. Everything here is proposed.

**Release labels:** **R1** first release · **R2** next · **R3** later

## The idea in one picture

```
 SELLER SIDE                                BUYER SIDE
 Enquiry (wants to sell)                    Enquiry (wants to buy)
   → Seller board                             → Buyer board
     new · qualified · valued ·                 new · qualified · shortlist ·
     agreement sent · signed                    viewing · offer
            │                                          │
            ▼                                          │
        LISTING  ◄────── showings, offers ─────────────┘
  preparing · live · under contract · sold             │
            │                                          │
            └──────────► SALE ◄── an accepted offer ───┘
     under contract · inspection · buyer's decision · closing · closed
                          │
                          ▼
              deadlines · deposit · papers · commission
```

**One change from the brief.** It runs the buyer's stages all the way to "closed" while the sale also tracks them. The same fact in two places drifts apart. Here the buyer board stops at **offer**, and the sale takes over. The buyer's card then shows the sale's stage.

## Sections

The header shows the first five. The rest sit under "More", as in the charter console.

| # | Section | Answers | Release |
|---|---|---|---|
| 1 | **Today** | What needs me now? | R1 |
| 2 | **Enquiries** | Who hasn't been answered? | R1 |
| 3 | **Listings** | What are we selling, and is it ready? | R1 |
| 4 | **Buyers** | Who is buying, and what's next with each? | R1 |
| 5 | **Sales** | What's under contract, and what's due? | R1 |
| 6 | **Sellers** | Which owners might list with us? | R1 |
| 7 | **Calendar** | When are showings, sea trials and deadlines? | R1 |
| 8 | **Contacts** | Everything about one person or company | R1 |
| 9 | **Commission** | What will I earn, and who shares it? | R1 |
| 10 | **Documents** | Where's the paper? | R1 files, R2 signing |
| 11 | **Reports** | How is the firm doing? | R2 |
| 12 | **Settings** | People, company, defaults | R1 basic |

### 1. Today

The landing page. A work queue, not a wall of charts.

- **Needs a person:** unanswered enquiries, longest wait first, each with a reason
- **Due this week:** deadlines on sales, with what happens if nobody acts
- **Next steps:** mine by default, or everyone's
- **Agreements:** ending, renewing, or reaching the notice date
- **Open deals with no next step**
- **Four figures:** live listings, open buyers, sales under contract, commission expected

### 2. Enquiries

One inbox for buyers and sellers.

- R1 sources: website form, seller valuation form, typed in by a broker
- R2 sources: forwarded emails from YachtWorld, YATCO and others
- Every enquiry has an owner, source, waiting time and the yacht asked about
- Routing: broker named on the enquiry → listing's broker → that person's existing broker → the firm's duty broker
- Turn one into a buyer, a seller, or both. One person can have several
- Warns when the contact already exists; never merges by itself
- R2: automatic acknowledgement, using approved facts only

### 3. Listings

**List:** photo, name, asking price, status, broker, days on market, enquiries, showings, agreement end. Table or cards.

**One listing:**

| Tab | Holds | Release |
|---|---|---|
| Overview | Price, status, next step, activity, buyer interest | R1 |
| Yacht | Specifications, equipment, description | R1 |
| Photos | Gallery, cover, order | R1 |
| Agreement | Type, dates, renewal, notice, commission terms, signed copy | R1 |
| Interest | Every buyer: enquired, shown, offered | R1 |
| Shown register | Who was shown the yacht, when, by whom. Export | R1 |
| Charters | Trips on this yacht and any clashes. Only if the company also charters | R1 |
| Papers | Registration, title, insurance, liens, with access per file | R1 |
| Publishing | Which sites it's on, when last updated. By hand in R1 | R1 |
| Seller update | A short report for the owner | R2 |

- **Status:** preparing, live, under contract, sold, withdrawn, expired
- **Visibility:** firm only, or public. Off-market is "firm only"
- **Price changes** are kept as history with date and reason, never overwritten
- **Ready to launch** lists what's missing: agreement signed, price, photos, description, key specifications
- **Import from a file** adds many listings at once and shows problems before saving

### 4. Buyers

- Board or list. Stages: new, qualified, shortlist, viewing, offer, then the sale's own stage
- **Brief:** budget, size, type, builder, year, place, use, financing, timeline, boat to sell
- **Matches (R2):** suitable listings with the reason in words, such as "Within budget. 4 ft shorter than asked"
- **Shortlist link (R2):** a private page of chosen yachts, showing when it was opened. Liking a yacht is not an offer
- Lost buyers need a reason, and can be brought back

### 5. Sales

The heart of the product. One accepted offer becomes one sale.

**Offers come first**, and live on both the listing and the buyer:

- Amount, deposit, conditions, expiry, who made it, which offer it answers
- A sent offer can't be edited; a counter-offer is a new entry, so the full exchange can be read back
- Several buyers can have open offers. Only one sale is active per listing, and others can be marked **backup**

**One sale:**

| Panel | What it does |
|---|---|
| Stage bar | Under contract → inspection → buyer's decision → closing → closed, or fell through with a reason |
| Deadlines | Deposit, survey, decision, closing, plus your own. Each has an owner, a date and what silence means |
| Deposit | Amount, who holds it, received, banked, released. A record only: no money moves |
| Inspection | Sea trial and survey bookings, surveyor, outcome |
| Checklist | Papers and steps to close, from a template the firm can edit |
| People | Buyer, seller, both brokers, surveyor, closing agent, lender |
| Charters | Trips after the decision or closing date that need sorting |
| Commission | Who gets what |
| Timeline | Everything that happened, by whom |

**What a deadline looks like:**

> **Buyer's decision due Friday 15 January, 5:00 pm (Miami)**
> Owner: Dana · In 3 days
> On this contract, no written answer means the buyer has rejected the yacht.
> [Record acceptance] [Record rejection] [Agree a new date]

When a date passes, the sale is marked **"Date passed, needs an answer"**. It never moves stage by itself.

### 6. Sellers

- Stages: new, qualified, valued, agreement sent, signed, or lost
- Signing creates the listing with everything already typed
- Valuation is the broker's figure with notes and comparable yachts entered by hand. We never present a computed value as fact

### 7. Calendar

- Day, week and month: showings, sea trials, surveys, deadlines, open days
- **Booking a showing** checks charters, turnaround and maintenance, then closes the yacht for that time
- Outcome recorded afterwards: attended, no-show, interest, comments. Attended showings join the shown register
- R2: calendar invites, and two-way Google and Outlook

### 8. Contacts

- One record per person or company. Buyer and seller are roles, and one person can be both
- History across enquiries, showings, offers, sales, and charters if the company runs them
- Related people: spouse, captain, lawyer, company owner
- Notes are shared with the firm or private to the author

### 9. Commission

- **Terms** come from the listing agreement: percentage, flat fee, bands or a minimum
- **Split** in order: between firms, then referral fees, then house and brokers
- **Status:** expected, earned at closing, paid
- Views: mine, by broker, by month
- Changes after the contract is signed are logged with a reason

**Worked example.** Every rate is made up; each firm enters its own.

| Step | Amount |
|---|---|
| Sale price | $1,200,000 |
| Commission at 10% | $120,000 |
| Other firm's half | $60,000 |
| Our half | $60,000 |
| House keeps 40% | $24,000 |
| Listing broker gets 60% | $36,000 |

### 10. Documents

- R1: upload, file against a contact, listing or sale, and set who can see each file
- **A survey is private to the buyer's side by default**, because the buyer usually pays for it
- R2: templates the firm supplies, private signing links, signature record
- We don't ship association contract forms. They're for members' use only

### 11. Reports (R2)

Response time, enquiries by source, showings to offers, days on market, sales closed, reasons lost, commission by broker, agreements won and lost. All exportable on every plan.

### 12. Settings

People and sign-in, company and branding, contract form defaults, checklists, stages' names, lost reasons, deadline reminders, duty broker.

## Pages for people outside the firm

| Page | For | Release |
|---|---|---|
| Listing page | The public: photos, specifications, asking price, enquiry form | R1 |
| Seller valuation form | Owners thinking of selling | R1 |
| Shortlist link | One buyer | R2 |
| Seller update | One seller: activity, no buyer names | R2 |
| Co-broker link | One broker at another firm: facts, showing times, commission offered | R2 |
| Signing page | Whoever must sign | R2 |

Each is a private link or a public page. None needs a login. Each lists the exact fields it shows, so a new field stays hidden until someone adds it.

## A week in the console

1. An owner fills in the valuation form. **Enquiries** gives it to Dana.
2. Dana values the yacht, sends the agreement and records it signed. A **listing** opens with a "ready to launch" list.
3. Photos and price go in, and the listing goes live with a page on the web.
4. A buyer asks about it. Dana sees "waiting 6 minutes" and replies.
5. Dana books a showing for Thursday. The calendar warns that a charter ends at 4 pm, so Dana picks 5:30 pm.
6. The buyer attends and is on the **shown register**.
7. Offer, counter, accept. The **sale** opens and works out its deadlines from the contract dates.
8. The deposit is received Monday and banked Tuesday. Both dates are on record.
9. Two charters fall after the closing date. The sale says so while there's time to move them.
10. The buyer accepts in writing, papers are ticked off, the sale closes, and **commission** moves to earned.

## What we won't build

A listing marketplace, a contract form library, anything that holds or moves money, and AI that negotiates or states a yacht's value as fact.
