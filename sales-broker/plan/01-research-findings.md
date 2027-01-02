# 1. Research findings

What the brief, the five competitor notes, the live feature plan, both codebases and new web research add up to.

**How sure:** competitor features come from public pages; no product was tested. Contract points come from published copies of the forms, some of them older editions. Check current editions with a working broker, and Florida law with a lawyer, before relying on either.

## What the market already offers

| Need | YachtOne | YachtFlow | Yatzo Pro | Keelson | Seaventis | SupaSailing | YATCO BOSS |
|---|---|---|---|---|---|---|---|
| Listings record | Yes | Yes | Yes | No | Yes | Yes | Yes |
| Buyer pipeline | Yes | Yes | Yes | Lead queue only | Yes | Yes | CRM and leads |
| Seller pipeline | Yes | – | – | No | Seller records | – | – |
| Offer history | Deal stage | Deal stage | – | No | Yes | – | – |
| Contract deadlines | Yes, as tasks | – | – | No | Reminders and milestones | – | – |
| Escrow record | Deposit only | Deposit and balance | – | No | Yes | – | – |
| Commission splits | – | – | – | No | "Multi-tier" engine | Referral commission only | – |
| Buyer matching | – | Yes | Alerts | Inventory alerts | Yes | – | Yes, across its network |
| Brochures | – | Yes | Yes | No | Yes | Yes | Yes |
| E-signature | – | Top plan | – | No | Yes | Yes | – |
| Guests book and pay for a charter | – | – | – | – | Not checked | Not checked | – |

"–" means not described on the pages read, which doesn't prove the feature is missing. Yachtvara is left out because it covers charter only.

**What this tells us**

- Pipelines, matching and brochures are expected. They won't win a customer alone.
- **Deadlines, escrow record and commission in one sale record** is the least crowded area. Only Seaventis describes all three.
- YachtOne charges $850 a month for pipelines and separate broker logins, so there is room for a lower price.
- Nobody describes telling the broker what happens *if nobody acts* by a deadline.

## Six findings that change the plan

### 1. Silence means different things on different forms

| Form | If the buyer says nothing by the date | Deposit |
|---|---|---|
| IYBA purchase agreement | Buyer has **rejected** the yacht | 3 business days if left blank |
| YBAA purchase agreement | Buyer has **rejected** the yacht | On signing |
| MYBA agreement, 2005 specimen | Buyer has **accepted**, for example on the 8th day after the survey | 10% within 4 banking days |

An IYBA acceptance with conditions attached counts as a proposal to change the contract, not as acceptance.

**For the console:** each sale records its contract form and what silence means on it. The deadline shows that in words. The console never applies the result itself; a broker records what happened.

### 2. Listing agreements often renew, not expire

The IYBA listing form read (2021) runs one year, then **renews each year by itself**. Either side can end a renewal term with 30 days' notice. It also extends while a purchase agreement is in force. Other forms run to a fixed end.

**For the console:** store the start, end, renewal type and notice period. Warn about the notice date as well as the end date.

### 3. The list of who was shown the yacht protects the commission

On the same form, commission is still owed if, within 6 months of the agreement ending, the yacht goes to someone who was **physically shown** it. If asked, the broker must supply the full list within 5 business days. Anyone left off can no longer be claimed for.

**For the console:** every completed showing goes on a dated register automatically, with one-click export. "Proof of introduction" moves from Next to the first release, because the showings feature produces it.

### 4. Charter income and a sale can collide

The brief's main angle is one yacht that earns charters while it's for sale. That holds while it's being marketed. After that:

- Once the buyer accepts under the IYBA purchase form, the seller may only move the yacht to the delivery place.
- The IYBA listing form also charges commission on a charter longer than 180 days.
- Charters booked beyond the closing date have to be cancelled, moved, or agreed with the buyer.

**For the console:** a "Charters on this yacht" panel on each listing and sale, showing trips that clash with a showing, the acceptance date or closing.

**There is also a limit.** This only works when one company both charters and sells the yacht. If a charter company owns the calendar and a separate brokerage has the listing, they are two tenants with two yacht records. Sharing a calendar between companies is a later feature.

### 5. Florida gives us exact rules to build for

If the brokers work in Florida (still to confirm):

- Money received goes into the broker's trust account **within 3 working days**.
- For a deal run by a salesperson, the broker holding that person's licence makes the deposits and withdrawals, and signs the closing statement.
- Both sides get an itemized closing statement: price, all charges and credits, any trade-in.
- "Yacht" also covers boats over 32 feet that are chartered out, not only privately used ones.
- Sales of new yachts don't need the licence.

**For the console:** record the date received and the date banked separately, and who signed. Mark which person is the licensed broker.

### 6. Connecting to listing networks is a commercial task first

| Network | What is public | What that means |
|---|---|---|
| **YATCO** | 1-way, 2-way and full data feeds. The brochure lists $395, $650 and $995 a month; the text we could read didn't tie each price to a feed. The 2-way feed can push listings | The clearest route for publishing. Needs its own agreement |
| **YachtBroker.org (IYBA)** | Data feeds from $300 a month for association members, allowed only from approved IP addresses | Meant for showing listings on a member's site. Our hosting would need a fixed outgoing address |
| **Boats Group (YachtWorld)** | API by key, plus a co-brokerage feed | No public description found of how another system pushes listings in. Ask them |
| **YachtCloser** | Over 100 forms | **No longer sold on its own**, and no public API found. The brief's plan to connect to it is uncertain |

**For the console:** the first release has CSV import and export, and a tracker showing where each listing is published, updated by hand. Automatic publishing follows once an agreement exists.

## Speed of reply

The brief says the first firm to answer wins. The boating figures we found support the problem but are old: in a test of 1,347 dealers around 2011 to 2012, 56% replied at all, taking about 24 hours on average. Use this internally, not in marketing.

YachtOne says it leaves out response-time scoring. We can show it simply: how long each enquiry has waited, and whose it is.

## Corrections to the brief

I haven't edited [aim.md](../aim/aim.md). If you agree, these should go into it:

| The brief says | Correction |
|---|---|
| It is open whether this is for one team or many firms | You've decided: multi-tenant |
| Seaventis and SupaSailing both match us on commission | Seaventis does. The SupaSailing page read describes referral commissions, not splits |
| Connect to YachtCloser for contract forms | It isn't sold on its own any more |
| Florida's yacht definition covers pleasure vessels | It also covers chartered ones |
| Five main rivals plus two | Add YATCO BOSS 2.0 |
| Frontend `main` is at `b056228` | It's at `6e0703b`: payments, rescheduling, day sheet, webhooks and the assistant are now connected |

The notes also disagree on one point: the Yatzo Pro reference says no publishing to other sites is described, while the live feature plan says it reaches 30+ sites through BoatFace.

## Changes to the 24-feature list

| Feature | Was | Now | Why |
|---|---|---|---|
| Proof of introduction | Next | **First release** | Showings produce it (finding 3) |
| Closing checklist | Next, with the statement | **First release** | Without it a sale can't be followed to the end |
| Charter clash check | Not listed | **First release** | Our own angle depends on it (finding 4) |
| Import listings from a file | Not listed | **First release** | A firm won't retype its stock to try us |
| Closing statement | Next | Next, or first if Florida | Required there; can be made outside Aquasync at first |
| PDF brochure | Next | First item in Next | Most rivals have it |
| Everything else | – | No change | – |

That makes 14 features in the first release, up from 10. Three of the four additions are small.

## Sources

**Supplied:** [aim.md](../aim/aim.md), the five notes in [references](../knowlege/references/), and the [feature plan](https://claude.ai/artifact/BMJ8rhxwYyZS2PvK67VQKt).

**Contracts:** [IYBA purchase agreement](https://currentyachts.com/downloads/articles/8ef9e0a6-PSA_from_IYBA.pdf), [IYBA listing agreement, 2021](https://boatdox-uploads.s3.us-east-2.amazonaws.com/templates/IYBA%20Listing%209.29.21%20RAL.pdf), [YBAA purchase agreement](https://boatdox-uploads.s3.us-east-2.amazonaws.com/templates/US%20Purchase%20and%20Sale%20Agreement.pdf), [MYBA specimen, 2005](http://www.myba-association.com/files/index.cfm?crypt=938738&id=57), [how the 2021 MYBA edition differs](https://yachtbrokerreviews.com/blog/myba-memorandum-of-agreement-explained)

**Florida:** [chapter 326](https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0300-0399/0326/0326.html), [2024 definition change](http://laws.flrules.org/2024/195), [escrow rule 61B-60.006](https://www.law.cornell.edu/regulations/florida/Fla-Admin-Code-Ann-R-61B-60-006)

**Commission:** [central agency guide](https://yachtbrokerreviews.com/blog/central-agency-agreement-yacht-sellers), [commission and splits](https://lund-group.com/yachts/guides/yacht-broker-commission)

**Competitors:** [Seaventis deals](https://www.seaventis.com/en/yacht-platform-features/sales-deals), [Seaventis overview](https://www.seaventis.com/en/yacht-brokerage-software), [SupaSailing](https://supasailing.com/solutions/sales-broker), [YATCO BOSS 2.0](https://blog.yatco.com/yatco-launches-boss-2-0-and-buoy-ai)

**Networks:** [YATCO feeds](https://www.yatco.com/wp-content/uploads/2025/07/YATCO-API-Feeds-Brochure-General.pdf), [YachtBroker.org feeds](http://iyba.org/mls-data-feeds), [YachtBroker.org prices](https://www.yachtbroker.org/), [Boats Group API](https://api.boats.com/docs/overview), [YachtCloser pricing](https://www.yachtcloser.com/pricing)

**Reply times:** [Trade Only](https://tradeonlytoday.com/boat-shows/marine-dealers-urged-to-respond-quicker/), figures read through [Keelson's summary](https://keelsonintelligence.com/research/boat-dealer-lead-response-statistics)
