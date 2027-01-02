# 5. Roadmap and decisions

Sizes are relative: **S** one panel or dialog, **M** a screen, **L** several screens.

## Build in two tracks

**Track A: the console on sample data.** Every screen works against a made-up brokerage in the browser, the way the charter console started. You can click through it, show it to brokers and change it cheaply.

**Track B: the real foundations.** Sign-in, tenants, tables and API.

They meet step by step: each section moves from sample data to the API once its endpoints exist. **No real client data goes in until sign-in is live.**

I recommend starting with Track A, because a working broker's reaction to the sale screen will change the tables behind it.

## Steps

| Step | Track A: console | Track B: backend | Size | You can then |
|---|---|---|---|---|
| **0. Foundations** | Broker shell, navigation, sample firm | Sign-in, company from session, products, large uploads | L | Open an empty broker console |
| **1. Listings** | Listings, agreement, price history, launch checks, import | Yacht changes, listings, agreements, files | L | Keep all stock and agreements here |
| **2. People** | Enquiries, contacts, buyer and seller boards, Today | Enquiries, buyers, sellers, activities, notes | L | Stop losing enquiries |
| **3. Showings** | Calendar, showings, outcomes, shown register, charter clashes | Appointments, introductions, showing block | M | Book safely around charters |
| **4. Offers and sales** | Offers, sale page, deadlines, deposit, checklist | Offers, sales, deadlines, reminders | L | Run a sale to closing |
| **5. Commission** | Split editor, my earnings | Commission lines | M | Know what everyone earns |
| **6. Public pages** | Listing page, valuation form | Public endpoints, spam limits | M | Receive enquiries directly |

Steps 0 to 6 are the **first release**. Step 6 can move earlier if enquiries matter more than closing tools.

**R2, in this order:** PDF brochure · seller update · shortlist link · buyer matching · email lead import · signing · closing statement · co-broker link · automatic acknowledgement · reports · calendar sync · publishing to YATCO

**R3:** price guide · alerts · manager dashboard · assistant questions · sharing between Aquasync companies · AI replies

## First release: done when

- [ ] A sale goes from seller enquiry to closed without leaving the console
- [ ] Two companies on one deployment can't see each other's records, photos or files
- [ ] Two buyers can offer on one yacht, and only one sale becomes active
- [ ] A passed deadline asks for an answer and changes nothing
- [ ] A showing can't be booked over a charter
- [ ] The shown register exports in one click
- [ ] Commission lines always add up to the cent
- [ ] Charter's own tests still pass, and its reports show no sale money
- [ ] A working broker has run a past sale through it

## Decisions

**Settled by you:** multi-tenant; a separate broker console; brokers have full access to it; reuse and adapt existing modules; no code yet.

### Needed before step 0

| # | Question | My recommendation | If the answer differs |
|---|---|---|---|
| 1 | Do brokers in a firm see each other's private notes, and both sides of a deal? | No to both. Everything else is open | Simpler to build, but harder to win firms that act for both sides |
| 2 | Can one company have both charter and broker consoles? | Yes, sharing one yacht record | Without it we lose the sale-and-charter advantage |
| 3 | Sample data first? | Yes | The backend starts from guesses |
| 4 | Is this list of first-release features right? | 14 features, see [findings](01-research-findings.md#changes-to-the-24-feature-list) | Tell me what to move |

### Needed before step 4

| # | Question | Why it matters |
|---|---|---|
| 5 | Where will the first brokers work? | Deposit timing, business days, closing statement |
| 6 | Which contract forms do they use? | Deadline defaults and what silence means |
| 7 | What commission is usual, and how is it split? | Defaults and the split editor |
| 8 | Who holds deposits: the firm or an outside agent? | What the deposit panel asks for |

### Needed before R2

| # | Question | Why it matters |
|---|---|---|
| 9 | Which listing networks do they pay for? | What to connect first |
| 10 | Is email enough, or are texts and WhatsApp needed? | Cost and consent rules |
| 11 | How will we charge: per firm, per broker or per listing? | Plan limits |
| 12 | What happens to the unreleased charter Sales work? | It shares ideas and names with this |

## Risks

| Risk | What we do |
|---|---|
| Sign-in slips and everything waits | Track A carries on. Nothing goes live without it |
| One firm sees another's off-market yacht | Two-company tests on every endpoint; a stricter photo route |
| A broker trusts a wrong deadline | Show the rule in words, let brokers edit it, never act alone |
| We appear to give legal advice | Record what the contract says, and have a lawyer check Florida wording |
| Networks refuse or charge too much | Import, export and a manual tracker work without them |
| Broker work breaks charter | Separate module and tables; charter tests run on every change |
| Too much in the first release | Steps 1 to 3 are useful alone, so we can stop and test there |

## Before building, ask one working broker

1. Walk me through your last sale. Where did you nearly miss something?
2. What do you check first each morning?
3. Has anyone ever disputed who introduced a buyer?
4. What do you send a seller, and how often?
5. What would make you leave your current tools?

Survey ownership, backup offers and acting for both sides came from general trade knowledge in the brief. Confirm those here too.
