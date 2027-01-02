# Broker console: start here

31 December 2026. Planning, plus an interactive preview on sample data. The real product isn't built yet. This page has the conclusions; the plan documents have the detail.

| Document | Read it for |
|---|---|
| **[preview/broker-console-preview.html](preview/broker-console-preview.html)** | **The console itself, clickable, with sample data.** Open it in a browser. Labels show where each feature comes from and how it differs from eight other products. [What to try](preview/README.md) |
| **[plan/06-backend-requirements.md](plan/06-backend-requirements.md)** | **The complete backend we need**, with stages, costs and risks |
| [aim/aim.md](aim/aim.md) | The original brief |
| [knowlege/references/](knowlege/references/) | Notes on five competitors |
| [plan/01-research-findings.md](plan/01-research-findings.md) | What the research showed, and what it changes in the brief |
| [plan/02-console-blueprint.md](plan/02-console-blueprint.md) | Every section of the console and what it does |
| [plan/03-reuse-map.md](plan/03-reuse-map.md) | Which existing modules we reuse, adapt or leave out |
| [plan/04-access-data-and-api.md](plan/04-access-data-and-api.md) | Short outline of access, records and API. Document 6 replaces it |
| [plan/05-roadmap-and-decisions.md](plan/05-roadmap-and-decisions.md) | Build order, first release, open decisions, risks |

## What we can build

A separate console for yacht **sales** brokers, inside Aquasync. It takes one yacht from "the owner might sell" to "closed, and everyone's commission is known".

It has 12 sections: Today, Enquiries, Listings, Buyers, Sales, Sellers, Calendar, Contacts, Commission, Documents, Reports and Settings.

## Main conclusions

1. **Much of the console can start from what exists.** The yacht record, photos, papers, contacts, calendar, documents, reports and the whole design system carry over. Listings, offers, sales, deadlines, deposits and commission are new.
2. **Sign-in comes first for anything real.** The API has no staff login, and each deployed console is fixed to one company. A multi-tenant broker product can't go live on that. We can still build and review every screen on sample data meanwhile.
3. **Deadlines are the strongest reason to buy.** Contract forms disagree on what silence means. On the US forms we read, a buyer who says nothing has rejected the yacht. On the older MYBA form, they have accepted it.
4. **"Sale and charter on one yacht" needs more care than the brief suggests.** On the IYBA purchase form, the seller must stop using the yacht once the buyer accepts it. Charters already booked after that date become a problem the console should show before the contract is signed.
5. **A register of who was shown each yacht should be in the first release.** One standard listing form gives the broker 5 business days to produce it on request, or lose the commission claim on anyone left off.
6. **YATCO BOSS is the rival missing from the brief.** Version 2.0 launched in September 2026 with a CRM, AI assistant, market alerts and pricing tools. We shouldn't compete on market data.

## How I read "full access"

You said a broker who signs in has full access to the broker console. I planned for:

- **Every broker opens every section**, for their own company only.
- **No access to any other company**, enforced by the backend.
- **Two exceptions I recommend:** notes marked private stay with their author, and when one firm represents both buyer and seller, each side's confidential notes stay with that side's broker.

The brief lists several roles with different views. This replaces them with one Broker role to begin with.

## Decisions I need from you

These four shape the first release. The full list is in [plan/05](plan/05-roadmap-and-decisions.md#decisions).

1. **Are the two privacy exceptions right**, or should brokers in a firm see everything?
2. **Can one company have both consoles**, charter and broker, on the same yachts? I assumed yes.
3. **Where will the first brokers work?** I assumed Florida, which affects deposits and closing papers.
4. **Is the first release right?** Click through the preview and tell me what to add, drop or move.
