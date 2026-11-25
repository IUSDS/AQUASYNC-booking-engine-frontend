**\# Aquasync Reports API**

Everything under \`/v2/admin/reports/\*\`. These endpoints are **\*\*read-only\*\***: they add up bookings and the payment ledger and write nothing. Each section below follows the same order: **\*\*what it is for → how it works → filters → cURL → response\*\***.

**\*\*Every call needs the tenant header\*\*** \`X-Company-Id\` (for example \`be-co-kokomo\`). Without it the API answers \`401\`. A bad filter value answers \`400\` with \`code: VALIDATION\_FAILED\` (for example, an end date before the start date).

**\#\# Contents**

\| \# \| Endpoint \| What it answers \|  
\|---\|----------\|-----------------\|  
\| 1 \| \[\`GET /overview\`\](\#1-get-overview) \| The dashboard in one call \|  
\| 2 \| \[\`GET /bookings\`\](\#2-get-bookings) \| Bookings per month or day, with the money line \|  
\| 3 \| \[\`GET /sales\`\](\#3-get-sales) \| Money moved (payments and refunds) per month or day \|  
\| 4 \| \[\`GET /bookings-by-item/columns\`\](\#4-get-bookings-by-itemcolumns) \| The tick list for report 5 \|  
\| 5 \| \[\`GET /bookings-by-item\`\](\#5-get-bookings-by-item) \| Bookings per product (yacht \+ tour) \|  
\| 6 \| \[\`GET /sales-by-item/columns\`\](\#6-get-sales-by-itemcolumns) \| The tick list for report 7 \|  
\| 7 \| \[\`GET /sales-by-item\`\](\#7-get-sales-by-item) \| Money collected and refunded per product \|  
\| 8 \| \[\`GET /bookings-by-user\`\](\#8-get-bookings-by-user) \| What each customer buys \|  
\| 9 \| \[\`GET /unsigned-documents\`\](\#9-get-unsigned-documents) \| Signature chase list \|  
\| 10 \| \[\`GET /underpaid-bookings/columns\`\](\#10-get-underpaid-bookingscolumns) \| The tick list for report 11 \|  
\| 11 \| \[\`GET /underpaid-bookings\`\](\#11-get-underpaid-bookings) \| Bookings that still owe money \|  
\| 12 \| \[\`GET /cancelled-bookings/columns\`\](\#12-get-cancelled-bookingscolumns) \| The tick list for report 13 \|  
\| 13 \| \[\`GET /cancelled-bookings\`\](\#13-get-cancelled-bookings) \| Cancelled bookings and refunds \|  
\| 14 \| \[\`GET /crew-payments\`\](\#14-get-crew-payments) \| Crew assignments and what was paid \|  
\| 15 \| \[\`GET /payment-reconciliation\`\](\#15-get-payment-reconciliation) \| Booked amount next to paid amount \|  
\| 16 \| \[\`GET /payment-reconciliation/{booking\_id}\`\](\#16-get-payment-reconciliationbooking\_id) \| One booking's full payment picture \|

**\---**

**\# Concepts used by several reports**

Read this section first. The same ideas come back in most reports.

**\#\# A. Which date does the report count a booking on?**

One booking has **\*\*two dates\*\***, and reports can count it on either one:

\`\`\`  
                ONE BOOKING  
                     │  
          ┌──────────┴──────────┐  
          ↓                     ↓  
     Booking Date          Availability Date  
     When the customer     When the trip  
     booked                happens  
\`\`\`

**\*\*Example.\*\*** John books on **\*\*January 10\*\*** for a trip on **\*\*March 20\*\***.

\| If the report is set to… \| It asks \| John's booking is counted in… \|  
\|---\|---\|---\|  
\| **\*\*Booking Date\*\*** (\`created\`) \| "When did John make the booking?" \| **\*\*January\*\*** \|  
\| **\*\*Availability Date\*\*** (\`departure\` / \`availability\`) \| "When is John's trip?" \| **\*\*March\*\*** \|

Now think of 100 bookings. Some people book early:

\- Book in January → trip in March  
\- Book in February → trip in April  
\- Book in March → trip in June

When you filter on 2026, the two settings can count **\*\*different bookings\*\***. That is why you may see, for example:

\`\`\`  
Booking Date       → 1,206 bookings  
Availability Date  → 1,236 bookings  
\`\`\`

Neither number is wrong. They answer two different questions:

\> **\*\*Booking Date\*\*** \= "When did I receive the booking?"  
\> **\*\*Availability Date\*\*** \= "When is the booked trip?"

**\*\*Where you choose it\*\***

\| Report \| Parameter \| Values \|  
\|---\|---\|---\|  
\| Overview, Bookings \| \`date\_basis\` \| \`created\` (Booking Date, default) · \`departure\` (Availability Date) \|  
\| Bookings by Item, Sales by Item \| \`report\_on\` \| \`created\` (default) · \`availability\` · \`cancelled\` · \`last\_booked\` \|

For the other reports the date is fixed (stated in each section).

\`last\_booked\` means "the date of the booking's most recent reschedule, or its creation date if it was never moved".

**\#\# B. Date range filters (\`period\`, or a custom range)**

Dates are **\*\*UTC calendar dates\*\***. A range is \[start, end), and the \`to\` / \`end\_date\` you send is **\*\*inclusive\*\***.

**\*\*Custom range overrides the preset.\*\*** If you send dates, \`period\` is ignored.

\| Endpoint family \| Custom range parameters \|  
\|---\|---\|  
\| Overview, Bookings, Sales, Bookings by Item, Sales by Item \| \`from\` and \`to\` \|  
\| Every other report \| \`start\_date\` and \`end\_date\` \|

If only one end of a custom range is sent, the missing end is **\*\*today\*\***. An end before the start returns \`400\`.

There are **\*\*three\*\*** preset lists:

**\#\#\# \`period\` — used by Overview, Bookings, Sales, Bookings by Item, Sales by Item, Bookings by User**

Default: \`last\_30\_days\`.

\| Value \| Window \|  
\|---\|---\|  
\| \`today\` \| Today \|  
\| \`last\_3\_days\` \| The last 3 days, today included \|  
\| \`last\_7\_days\` \| The last 7 days, today included \|  
\| \`last\_30\_days\` \| The last 30 days, today included \|  
\| \`this\_week\` \| This Monday to Sunday \|  
\| \`last\_week\` \| The whole previous Monday to Sunday \|  
\| \`this\_month\` \| This calendar month \|  
\| \`last\_month\` \| The whole previous calendar month \|  
\| \`this\_quarter\` \| This calendar quarter \|  
\| \`this\_year\` \| 1 Jan to 31 Dec of this year \|  
\| \`last\_year\` \| 1 Jan to 31 Dec of last year \|

\`last\_7\_days\` and \`last\_week\` are different: the first is "the seven days behind us", the second is "the calendar week that has finished".

**\#\#\# \`period\` — used by Unsigned Documents, Underpaid Bookings, Cancelled Bookings, Crew Payments**

Default: \`all\` (no date filter at all).

\`all\` · \`last\_7\_days\` · \`last\_week\` · \`last\_10\_days\` · \`last\_month\`

**\#\#\# \`period\` — used by Payment Reconciliation**

Default: \`all\`.

\`all\` · \`last\_3\_days\` · \`last\_7\_days\` · \`last\_10\_days\` · \`last\_30\_days\` · \`last\_month\` · \`last\_3\_months\` · \`last\_6\_months\` · \`last\_year\`

\`last\_3\_months\` and \`last\_6\_months\` mean the previous three or six **\*\*whole calendar months\*\***, the running month excluded (the same reading as \`last\_month\`).

**\#\# C. Grouping for the "by item" reports (\`group\_by\`)**

Used by Bookings by Item and Sales by Item. There are **\*\*23\*\*** values. Default: \`created\_month\`.

\- **\*\*21 date groupings\*\***, made as \`\<date field\>\_\<width\>\`:  
  \- date field: \`created\` (booking date) · \`availability\` (trip date) · \`cancelled\` (cancellation date)  
  \- width: \`hour\` · \`time\` · \`date\` · \`day\` · \`week\` · \`month\` · \`year\`  
  \- examples: \`created\_month\`, \`availability\_week\`, \`cancelled\_day\`  
  \- \`time\` is the hour of the day with the date thrown away ("which departure hours sell"), while \`hour\` keeps the full date and hour.  
\- **\*\*2 special groupings\*\***:  
  \- \`availability\_status\`: the status of the departure the booking is on (or \`none\`)  
  \- \`rebooking\`: \`rebooked\` vs \`original\` (was the booking ever rescheduled)

\`group\_by\` and \`report\_on\` are independent: \`report\_on\` chooses which date the **\*\*range filter\*\*** uses, \`group\_by\` chooses how rows are **\*\*divided\*\***. For example, \`report\_on=created\&group\_by=availability\_month\` means "bookings taken in the range, split by the month they sail".

**\#\# D. Money and signs**

\| Convention \| Where \|  
\|---\|---\|  
\| Money is in **\*\*cents\*\*** (\`\_cents\`) \| Every report except Bookings by User \|  
\| Money is in **\*\*whole currency units\*\*** (e.g. \`4527\`, \`673.4\`) \| Bookings by User only \|  
\| Refunds and processing fees arrive **\*\*negative\*\*** so formulas are plain addition (\`gross \+ fees \= net\`) \| Bookings, Sales, Bookings by Item, Sales by Item \|  
\| Processing fees arrive **\*\*positive\*\*** and are subtracted \| Bookings by User \|  
\| "Paid" always \= recorded payments − recorded refunds, from the finance ledger (never stored on the booking) \| Overview, Underpaid, Payment Reconciliation, booking lists \|

**\#\# E. Are cancelled bookings counted?**

\| Report \| Cancelled bookings \|  
\|---\|---\|  
\| Overview headline \`bookings.total\` \| Counted (and split out as \`cancelled\`) \|  
\| Overview \`top\_items\` \| Excluded \|  
\| Bookings \| **\*\*Excluded\*\*** \|  
\| Bookings by User \| **\*\*Excluded\*\*** \|  
\| Bookings by Item \| Counted in \`\# of Bookings\` and \`\# Cancelled\`; money columns leave them out \|  
\| Sales by Item \| **\*\*Included\*\*** (their refunds are real money) \|  
\| Sales \| Counted in \`cancelled\_booking\_count\` \|  
\| Underpaid Bookings \| Never listed \|  
\| Payment Reconciliation \| Listed (see the \`status\` column) \|  
\| Cancelled Bookings \| The whole point of the report \|

**\---**

**\# 1\. \`GET /overview\`**

**\#\# What it is for**  
The **\*\*Overview tab\*\***: the headline numbers of the business in a single request, so the dashboard does not need eight calls.

**\#\# How it works**  
It runs six queries over the chosen window and returns:

\- \`bookings\`: counts of bookings, active and cancelled, the guests, and the money booked.  
\- \`payments\`: what the ledger recorded as paid and refunded in the window.  
\- \`outstanding\`: what customers still owe **\*\*right now\*\***.  
\- \`top\_items\`: the best-selling products by revenue.  
\- \`year\_over\_year\`: this year against last year, month by month.  
\- \`transactions\`: a payments-versus-refunds series for a chart.

Two things the response names instead of assuming:

1\. \`date\_basis\` says whether the window counts bookings **\*\*taken\*\*** in it (\`created\`) or trips **\*\*running\*\*** in it (\`departure\`). See \[concept A\](\#a-which-date-does-the-report-count-a-booking-on).  
2\. \`outstanding\` is **\*\*company-wide as of now\*\***, never windowed: what is owed is owed today, whichever period the screen is showing.

\`transactions.granularity\` is \`day\` for windows up to 62 days and \`month\` for longer ones.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`period\` \| See \[\`period\` list 1\](\#period--used-by-overview-bookings-sales-bookings-by-item-sales-by-item-bookings-by-user) \| \`last\_30\_days\` \| The date window. Ignored when \`from\`/\`to\` are sent. \|  
\| \`from\` \| date (\`YYYY-MM-DD\`) \| none \| Custom range start. \|  
\| \`to\` \| date, inclusive \| none \| Custom range end. \|  
\| \`date\_basis\` \| \`created\` · \`departure\` \| \`created\` \| Count bookings by when they were taken, or when the trip runs. \|  
\| \`top\_limit\` \| integer 1–50 \| 5 \| How many items to return in \`top\_items\`. \|

**\#\# Reading the sample**  
\- \`bookings.booked\_cents\` (1,689,354) is the same total the Bookings report shows for the same window.  
\- \`outstanding.owed\_cents\` (1,849,354 over 9 bookings) matches the Underpaid Bookings summary, as both read the same ledger rule.  
\- \`payments\` and \`transactions.buckets\` are empty/zero because no payment was recorded **\*\*inside this window\*\*** (the only payment in the system is 140,000 cents on BK-1000, an August booking).  
\- \`year\_over\_year\` always covers the whole calendar year, independent of \`period\`.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/overview?top\_limit=5' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
Shortened: \`last\_year.months\` shows 2 of its 12 identical-shaped months.

\`\`\`jsonc  
{  
  "period": "last\_30\_days",  
  "from": "2026-10-05",  
  "to": "2026-11-03",  
  "date\_basis": "created",  
  "currency": "usd",  
  "bookings": {  
    "total": 10,  
    "active": 10,  
    "cancelled": 0,  
    "guests": 28,  
    "booked\_cents": 1689354  
  },  
  "payments": {  
    "recorded\_cents": 0,  
    "refunded\_cents": 0,  
    "net\_cents": 0  
  },  
  "outstanding": {  
    "owed\_cents": 1849354,  
    "bookings": 9  
  },  
  "top\_items": \[  
    {  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "label": "Private Half-Day Charter aboard Wanderlust",  
      "bookings": 9,  
      "guests": 20,  
      "revenue\_cents": 1560120  
    },  
    {  
      "offering\_id": "1feaabc7-d904-4dc8-bbcc-53c896f53b15",  
      "yacht\_id": "46887d55-2aaf-49d5-b2b9-922d5e34e50d",  
      "tour\_type\_id": "48d43126-e738-48a9-9441-f0cc9e8e1015",  
      "label": "Test Experience · Test Yacht Yash",  
      "bookings": 1,  
      "guests": 8,  
      "revenue\_cents": 129234  
    }  
  \],  
  "year\_over\_year": {  
    "this\_year": {  
      "year": 2026,  
      "months": \[  
        { "month": "2026-01", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2026-02", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2026-03", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2026-04", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2026-05", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2026-06", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2026-07", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2026-08", "bookings": 1, "guests": 10, "booked\_cents": 200000 },  
        { "month": "2026-09", "bookings": 2, "guests": 7, "booked\_cents": 100000 },  
        { "month": "2026-10", "bookings": 8, "guests": 18, "booked\_cents": 1560120 },  
        { "month": "2026-11", "bookings": 2, "guests": 10, "booked\_cents": 129234 },  
        { "month": "2026-12", "bookings": 0, "guests": 0, "booked\_cents": 0 }  
      \],  
      "booked\_cents": 1989354,  
      "bookings": 13  
    },  
    "last\_year": {  
      "year": 2025,  
      "months": \[  
        { "month": "2025-01", "bookings": 0, "guests": 0, "booked\_cents": 0 },  
        { "month": "2025-02", "bookings": 0, "guests": 0, "booked\_cents": 0 }  
        // … 10 more months (2025-03 to 2025-12), all zero, same shape  
      \],  
      "booked\_cents": 0,  
      "bookings": 0  
    }  
  },  
  "transactions": {  
    "granularity": "day",  
    "buckets": \[\]  
  }  
}  
\`\`\`

**\---**

**\# 2\. \`GET /bookings\`**

**\#\# What it is for**  
The **\*\*Performance tab\*\***: "how many bookings, how many guests, and how much money, per month (or per day)".

**\#\# How it works**  
Bookings in the window are grouped into buckets (months or days). For each bucket and for the whole range it returns the counts and the full money line:

\`subtotal\` \+ \`tax\` \= \`booking\_total\`, then what was actually collected (\`gross\_transaction\`), what the payment provider took (\`processing\_fees\`), and what was left (\`net\_transaction\`).

Three things to know before reading the numbers:

1\. **\*\*Cancelled bookings are left out\*\*** completely: they carried nobody and earned nothing.  
2\. **\*\*Money belongs to the booking's bucket, not the payment's.\*\*** The question is "what did January's bookings bring in", which differs from the Sales report whenever a deposit and a balance fall in different months.  
3\. \`processing\_fees\_cents\` arrives **\*\*negative\*\***, so \`gross \+ fees \= net\`. It is non-zero only for payments recorded with a fee (no payment provider is connected yet).

The list of buckets in the response is **\*\*named after the grouping\*\*** (\`"month": \[...\]\` here; it would be \`"day": \[...\]\` with \`group\_by=day\`).

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`group\_by\` \| \`month\` · \`day\` \| \`month\` \| The Monthly / Daily switch. \|  
\| \`period\` \| \[\`period\` list 1\](\#period--used-by-overview-bookings-sales-bookings-by-item-sales-by-item-bookings-by-user) \| \`last\_30\_days\` \| The date window. Ignored when \`from\`/\`to\` are sent. \|  
\| \`from\` / \`to\` \| dates, \`to\` inclusive \| none \| Custom range. \|  
\| \`date\_basis\` \| \`created\` · \`departure\` \| \`created\` \| **\*\*Report On.\*\*** \`created\` \= Booking Date; \`departure\` \= Availability Date. See \[concept A\](\#a-which-date-does-the-report-count-a-booking-on). \|

**\#\# Reading the sample**  
\- \`report\_on: created\` echoes the basis used.  
\- \`booking\_total\_cents\` 1,689,354 \= \`subtotal\_cents\` 1,470,600 \+ \`total\_tax\_cents\` 218,754.  
\- \`gross\_transaction\_cents\` is 0 because no payment is recorded against these bookings.  
\- Two buckets appear (Oct and Nov) because 8 bookings were taken in October and 2 in November.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/bookings' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "report\_on": "created",  
  "group\_by": "month",  
  "period": "last\_30\_days",  
  "from": "2026-10-05",  
  "to": "2026-11-03",  
  "currency": "usd",  
  "summary": {  
    "booking\_count": 10,  
    "pax\_count": 28,  
    "subtotal\_cents": 1470600,  
    "total\_tax\_cents": 218754,  
    "booking\_total\_cents": 1689354,  
    "gross\_transaction\_cents": 0,  
    "processing\_fees\_cents": 0,  
    "net\_transaction\_cents": 0  
  },  
  "month": \[  
    {  
      "bucket": "2026-10",  
      "label": "Oct 2026",  
      "booking\_count": 8,  
      "pax\_count": 18,  
      "subtotal\_cents": 1358100,  
      "total\_tax\_cents": 202020,  
      "booking\_total\_cents": 1560120,  
      "gross\_transaction\_cents": 0,  
      "processing\_fees\_cents": 0,  
      "net\_transaction\_cents": 0  
    },  
    {  
      "bucket": "2026-11",  
      "label": "Nov 2026",  
      "booking\_count": 2,  
      "pax\_count": 10,  
      "subtotal\_cents": 112500,  
      "total\_tax\_cents": 16734,  
      "booking\_total\_cents": 129234,  
      "gross\_transaction\_cents": 0,  
      "processing\_fees\_cents": 0,  
      "net\_transaction\_cents": 0  
    }  
  \]  
}  
\`\`\`

**\---**

**\# 3\. \`GET /sales\`**

**\#\# What it is for**  
The **\*\*Sales tab\*\***: "how much money moved, per month (or per day)": payments received and refunds paid out.

**\#\# How it works**  
It is bucketed by the **\*\*transaction date\*\***: the day the payment or refund was recorded. That is the whole difference from \`/bookings\`. A deposit taken in December and the balance paid in March fall in **\*\*two rows here\*\*** and **\*\*one row there\*\***. There is no "Report On" filter, because a transaction has exactly one date.

Signs are carried in the data so the arithmetic is addition:

\- \`gross\_payment \+ gross\_refund \= gross\_transaction\` (refunds are negative)  
\- \`gross\_transaction \+ processing\_fees \= net\_transaction\` (fees are negative)

\`total\_tax\_paid\_cents\` is pro-rata: a payment covering half a charter carries half its tax, and a refund hands that share back.

\`booking\_count\`, \`cancelled\_booking\_count\` and \`pax\_count\` in the summary are counted **\*\*over the whole range\*\***, not summed from the rows. A booking that paid a deposit in one month and the balance in the next is one booking in the range but appears in each month's row, so the card and the column deliberately differ.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`group\_by\` \| \`month\` · \`day\` \| \`month\` \| Monthly / Daily switch. \|  
\| \`period\` \| \[\`period\` list 1\](\#period--used-by-overview-bookings-sales-bookings-by-item-sales-by-item-bookings-by-user) \| \`last\_30\_days\` \| The window of transaction dates. \|  
\| \`from\` / \`to\` \| dates, \`to\` inclusive \| none \| Custom range. \|

**\#\# Reading the sample**  
Everything is \`0\` and \`month\` is empty, and \`currency\` is \`null\`. That is correct: **\*\*no payment or refund was recorded between 5 Oct and 3 Nov\*\***. (The only payment in the system is 140,000 cents on BK-1000, an August booking, so a range covering the day it was recorded would show it. \`currency\` is filled in only when there is data.)

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/sales' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "report\_on": "transaction",  
  "group\_by": "month",  
  "period": "last\_30\_days",  
  "from": "2026-10-05",  
  "to": "2026-11-03",  
  "currency": null,  
  "summary": {  
    "gross\_payment\_cents": 0,  
    "gross\_refund\_cents": 0,  
    "gross\_transaction\_cents": 0,  
    "processing\_fees\_cents": 0,  
    "net\_transaction\_cents": 0,  
    "total\_tax\_paid\_cents": 0,  
    "payment\_count": 0,  
    "refund\_count": 0,  
    "booking\_count": 0,  
    "cancelled\_booking\_count": 0,  
    "pax\_count": 0  
  },  
  "month": \[\]  
}  
\`\`\`

**\---**

**\# 4\. \`GET /bookings-by-item/columns\`**

**\#\# What it is for**  
The **\*\*tick list\*\*** for the Bookings by Item report: the columns the user can switch on or off.

**\#\# How it works**  
It returns every selectable column, in display order, each with the \`value\` to send back in \`columns\` and the \`label\` to show beside its checkbox. The screen should **\*\*build its checkboxes from this call\*\*** instead of hard-coding them: a new column added to the report appears here automatically. Nothing in it depends on the tenant (the header is still required so every report call looks the same).

**\#\# Filters**  
None.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/bookings-by-item/columns' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "columns": \[  
    { "value": "booking\_count", "label": "\# of Bookings" },  
    { "value": "cancelled\_count", "label": "\# Cancelled" },  
    { "value": "pax\_count", "label": "\# of Pax" },  
    { "value": "subtotal\_cents", "label": "Subtotal" },  
    { "value": "total\_tax\_cents", "label": "Total Tax" },  
    { "value": "tax\_paid\_cents", "label": "Tax" },  
    { "value": "total\_paid\_cents", "label": "Total Paid" },  
    { "value": "total\_paid\_after\_processing\_cents", "label": "Total Paid After Processing" },  
    { "value": "processing\_fees\_cents", "label": "Processing Fees" }  
  \]  
}  
\`\`\`

**\---**

**\# 5\. \`GET /bookings-by-item\`**

**\#\# What it is for**  
"**\*\*Which products are selling?\*\***" One row per product, not per booking.

**\#\# How it works**  
An **\*\*item\*\*** is an offering: one yacht paired with one tour type, shown as \`Serenity \| Sunset Sail\`. Every row is grouped on two things at once: the **\*\*bucket\*\*** you chose with \`group\_by\`, and the **\*\*item\*\***.

\- \`group\_by\` and \`report\_on\` are independent (\[concept C\](\#c-grouping-for-the-by-item-reports-group\_by)). Filtering on \`created\` while grouping by \`availability\_month\` means "bookings taken in this range, by the month they sail".  
\- **\*\*Cancelled bookings are counted but earn nothing.\*\*** \`\# of Bookings\` includes them (so it reconciles with \`\# Cancelled\` next to it), while every money column leaves them out.  
\- **\*\*Two tax columns, two questions.\*\*** \`total\_tax\_cents\` is the tax **\*\*billed\*\*** across the item's bookings. \`tax\_paid\_cents\` is the share of it actually **\*\*collected\*\***, pro-rated against what each booking has paid.  
\- \`processing\_fees\_cents\` arrives negative, so \`total\_paid \+ processing\_fees \= total\_paid\_after\_processing\`.  
\- \`columns\` chooses **\*\*what is returned\*\***, never **\*\*how it is calculated\*\***. The identifying fields (bucket, label, offering/yacht/tour ids and names, \`item\`) are always present.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`group\_by\` \| One of the 23 values in \[concept C\](\#c-grouping-for-the-by-item-reports-group\_by) \| \`created\_month\` \| How rows are divided. \|  
\| \`report\_on\` \| \`created\` · \`availability\` · \`cancelled\` · \`last\_booked\` \| \`created\` \| Which date the range filters on (\[concept A\](\#a-which-date-does-the-report-count-a-booking-on)). \|  
\| \`columns\` \| Repeat once per column (\`columns=a\&columns=b\`). Values from report 4\. \| All 9 \| Which figures to return. \|  
\| \`period\` \| \[\`period\` list 1\](\#period--used-by-overview-bookings-sales-bookings-by-item-sales-by-item-bookings-by-user) \| \`last\_30\_days\` \| The date window. \|  
\| \`from\` / \`to\` \| dates, \`to\` inclusive \| none \| Custom range. \|

Example of several filters together (response not captured here):

\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/bookings-by-item?report\_on=availability\&group\_by=availability\_month\&columns=booking\_count\&columns=pax\_count\&from=2026-01-01\&to=2026-12-31' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Reading the sample**  
Only \`total\_paid\_cents\` was requested, so each row has just that one figure. It is \`0\` everywhere because no payment is recorded against these bookings. Three rows come back because there are three (bucket, item) combinations: Wanderlust in Oct, Wanderlust in Nov, Test Yacht Yash in Nov. \`summary\` totals only the selected columns.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/bookings-by-item?columns=total\_paid\_cents' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "report\_on": "created",  
  "group\_by": "created\_month",  
  "columns": \[  
    "total\_paid\_cents"  
  \],  
  "period": "last\_30\_days",  
  "from": "2026-10-05",  
  "to": "2026-11-03",  
  "currency": "usd",  
  "summary": {  
    "total\_paid\_cents": 0  
  },  
  "items": \[  
    {  
      "bucket": "2026-10",  
      "label": "Oct 2026",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "yacht\_name": "Wanderlust",  
      "tour\_type\_name": "Private Half-Day Charter",  
      "item": "Wanderlust \| Private Half-Day Charter",  
      "total\_paid\_cents": 0  
    },  
    {  
      "bucket": "2026-11",  
      "label": "Nov 2026",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "yacht\_name": "Wanderlust",  
      "tour\_type\_name": "Private Half-Day Charter",  
      "item": "Wanderlust \| Private Half-Day Charter",  
      "total\_paid\_cents": 0  
    },  
    {  
      "bucket": "2026-11",  
      "label": "Nov 2026",  
      "offering\_id": "1feaabc7-d904-4dc8-bbcc-53c896f53b15",  
      "yacht\_id": "46887d55-2aaf-49d5-b2b9-922d5e34e50d",  
      "tour\_type\_id": "48d43126-e738-48a9-9441-f0cc9e8e1015",  
      "yacht\_name": "Test Yacht Yash",  
      "tour\_type\_name": "Test Experience",  
      "item": "Test Yacht Yash \| Test Experience",  
      "total\_paid\_cents": 0  
    }  
  \]  
}  
\`\`\`

**\---**

**\# 6\. \`GET /sales-by-item/columns\`**

**\#\# What it is for**  
The **\*\*tick list\*\*** for the Sales by Item report. It is a **\*\*different list\*\*** from report 4's nine columns: these 15 are money as the ledger saw it, each side (payments, refunds) on its own.

**\#\# How it works**  
Same as report 4: every selectable column in display order with its \`value\` and \`label\`. Build the checkboxes from it.

**\#\# Filters**  
None.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/sales-by-item/columns' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "columns": \[  
    { "value": "gross\_cents", "label": "Gross" },  
    { "value": "processing\_fees\_cents", "label": "Processing Fees" },  
    { "value": "net\_payment\_cents", "label": "Net Payment" },  
    { "value": "gross\_payment\_cents", "label": "Gross Payment" },  
    { "value": "payment\_processing\_fees\_cents", "label": "Payment Processing Fees" },  
    { "value": "payment\_net\_cents", "label": "Payment Net" },  
    { "value": "refund\_gross\_cents", "label": "Refund Gross" },  
    { "value": "refund\_processing\_fee\_cents", "label": "Refund Processing Fee" },  
    { "value": "refund\_net\_cents", "label": "Refund Net" },  
    { "value": "subtotal\_paid\_cents", "label": "Subtotal Paid" },  
    { "value": "tax\_cents", "label": "Tax" },  
    { "value": "total\_tax\_paid\_cents", "label": "Total Tax Paid" },  
    { "value": "payment\_and\_refund\_count", "label": "Payment and Refund Count" },  
    { "value": "payment\_count", "label": "Payment Count" },  
    { "value": "refund\_count", "label": "Refund Count" }  
  \]  
}  
\`\`\`

**\---**

**\# 7\. \`GET /sales-by-item\`**

**\#\# What it is for**  
"**\*\*How much money did each product collect, and how much did it give back?\*\***" Money as the ledger saw it, per product.

**\#\# How it works**  
Same date ranges, same \`report\_on\`, same 23 groupings and the same item as report 5\. The difference is the columns: **\*\*what was collected and given back\*\***, each side on its own, rather than what the bookings agreed.

**\*\*Which window applies.\*\*** \`report\_on\` filters on a date of the **\*\*booking\*\***. So this answers "what did the bookings taken in March collect?". That is *\*not\** the question \`/sales\` answers (that one buckets by the day the money moved), and the two differ whenever a deposit and a balance fall in different months. Both are useful; label the screen so a reader knows which they are looking at.

Signs are carried in the data, so every formula is an addition:

\- \`gross\_payment \+ refund\_gross \= gross\`  
\- \`payment\_processing\_fees \+ refund\_processing\_fee \= processing\_fees\`  
\- \`gross \+ processing\_fees \= net\_payment\`  
\- \`gross − total\_tax\_paid \= subtotal\_paid\`

**\*\*Cancelled bookings are included\*\*** (unlike report 5): their refunds are real money, and leaving them out would make Refund Gross wrong.

\`tax\_cents\` is the tax the payments carried in; \`total\_tax\_paid\_cents\` is that less the tax handed back with refunds. Both are pro-rated against each booking's total.

\> **\*\*Fixed bug.\*\*** This endpoint used to return \`500 Internal Server Error\` when an item's bookings all had a total of 0 (such as unpriced test bookings), because the tax columns came back empty. They now return \`0\`.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`group\_by\` \| One of the 23 values in \[concept C\](\#c-grouping-for-the-by-item-reports-group\_by) \| \`created\_month\` \| How rows are divided. \|  
\| \`report\_on\` \| \`created\` · \`availability\` · \`cancelled\` · \`last\_booked\` \| \`created\` \| Which booking date the range filters on. \|  
\| \`columns\` \| Repeat once per column. Values from report 6\. \| All 15 \| Which figures to return. \|  
\| \`period\` \| \[\`period\` list 1\](\#period--used-by-overview-bookings-sales-bookings-by-item-sales-by-item-bookings-by-user) \| \`last\_30\_days\` \| The date window. \|  
\| \`from\` / \`to\` \| dates, \`to\` inclusive \| none \| Custom range. \|

**\#\# Reading the sample**  
All figures are \`0\` because **\*\*nothing has been paid or refunded\*\*** on these bookings. Rows still appear because the report groups **\*\*bookings\*\*** in the window, then adds up their ledger money. The \`from\` here is 2026-10-06 because the call was made one day later than the earlier samples (\`last\_30\_days\` slides with the date).

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/sales-by-item' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
Shortened: 2 of the 3 rows shown; the third (Test Yacht Yash, Nov 2026\) has the same fields, all \`0\`.

\`\`\`jsonc  
{  
  "report\_on": "created",  
  "group\_by": "created\_month",  
  "columns": \[  
    "gross\_cents",  
    "processing\_fees\_cents",  
    "net\_payment\_cents",  
    "gross\_payment\_cents",  
    "payment\_processing\_fees\_cents",  
    "payment\_net\_cents",  
    "refund\_gross\_cents",  
    "refund\_processing\_fee\_cents",  
    "refund\_net\_cents",  
    "subtotal\_paid\_cents",  
    "tax\_cents",  
    "total\_tax\_paid\_cents",  
    "payment\_and\_refund\_count",  
    "payment\_count",  
    "refund\_count"  
  \],  
  "period": "last\_30\_days",  
  "from": "2026-10-06",  
  "to": "2026-11-04",  
  "currency": "usd",  
  "summary": {  
    "gross\_cents": 0,  
    "processing\_fees\_cents": 0,  
    "net\_payment\_cents": 0,  
    "gross\_payment\_cents": 0,  
    "payment\_processing\_fees\_cents": 0,  
    "payment\_net\_cents": 0,  
    "refund\_gross\_cents": 0,  
    "refund\_processing\_fee\_cents": 0,  
    "refund\_net\_cents": 0,  
    "subtotal\_paid\_cents": 0,  
    "tax\_cents": 0,  
    "total\_tax\_paid\_cents": 0,  
    "payment\_and\_refund\_count": 0,  
    "payment\_count": 0,  
    "refund\_count": 0  
  },  
  "items": \[  
    {  
      "bucket": "2026-10",  
      "label": "Oct 2026",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "yacht\_name": "Wanderlust",  
      "tour\_type\_name": "Private Half-Day Charter",  
      "item": "Wanderlust \| Private Half-Day Charter",  
      "gross\_cents": 0,  
      "processing\_fees\_cents": 0,  
      "net\_payment\_cents": 0,  
      "gross\_payment\_cents": 0,  
      "payment\_processing\_fees\_cents": 0,  
      "payment\_net\_cents": 0,  
      "refund\_gross\_cents": 0,  
      "refund\_processing\_fee\_cents": 0,  
      "refund\_net\_cents": 0,  
      "subtotal\_paid\_cents": 0,  
      "tax\_cents": 0,  
      "total\_tax\_paid\_cents": 0,  
      "payment\_and\_refund\_count": 0,  
      "payment\_count": 0,  
      "refund\_count": 0  
    },  
    {  
      "bucket": "2026-11",  
      "label": "Nov 2026",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "yacht\_name": "Wanderlust",  
      "tour\_type\_name": "Private Half-Day Charter",  
      "item": "Wanderlust \| Private Half-Day Charter",  
      "gross\_cents": 0,  
      "processing\_fees\_cents": 0,  
      "net\_payment\_cents": 0,  
      "gross\_payment\_cents": 0,  
      "payment\_processing\_fees\_cents": 0,  
      "payment\_net\_cents": 0,  
      "refund\_gross\_cents": 0,  
      "refund\_processing\_fee\_cents": 0,  
      "refund\_net\_cents": 0,  
      "subtotal\_paid\_cents": 0,  
      "tax\_cents": 0,  
      "total\_tax\_paid\_cents": 0,  
      "payment\_and\_refund\_count": 0,  
      "payment\_count": 0,  
      "refund\_count": 0  
    }  
    // … 1 more row (Test Yacht Yash \| Test Experience, Nov 2026), same fields, all 0  
  \]  
}  
\`\`\`

**\---**

**\# 8\. \`GET /bookings-by-user\`**

**\#\# What it is for**  
"**\*\*What does each customer buy?\*\***" Not a booking list: a picture of each customer's purchases, grouped by product.

**\#\# How it works**  
One row per **\*\*customer per item\*\***. A customer who booked the same sunset charter three times appears once with \`booking\_count: 3\`. Each customer also gets a \`summary\` that totals their items (\`items\` \= how many different products they bought).

\- An **\*\*item\*\*** is an offering (one yacht \+ one tour type). Its name is the operator's own headline where one is set, and \`Yacht \| Tour Type\` where not.  
\- The window filters on the **\*\*booking's creation date\*\***: when the sale was made.  
\- **\*\*Cancelled bookings are excluded.\*\*** Held bookings still count (see Michael Anderson's hold in the sample).  
\- Money comes back in **\*\*whole currency units\*\*** rounded to the cent (for example \`673.4\`), not cents. Totals are added up in integer cents first, so rows and summary can never drift apart by a rounding step.  
\- \`processing\_fees\` is positive and \`net\_transaction \= gross\_transaction − processing\_fees\`.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`period\` \| \[\`period\` list 1\](\#period--used-by-overview-bookings-sales-bookings-by-item-sales-by-item-bookings-by-user) \| \`last\_30\_days\` \| The window, on the booking's creation date. Ignored when dates are sent. \|  
\| \`start\_date\` \| date \| none \| Custom range start. \|  
\| \`end\_date\` \| date, inclusive \| none \| Custom range end. \|

**\#\# Reading the sample**  
\- Four customers appear. The customer named "Daniel Carter Test" has 5 bookings of one item, \`booking\_total\` 5,200.4, which is 2 priced bookings of 2,600.20 each (the other three have a total of 0).  
\- \`gross\_transaction\` is \`0\` for everyone: nothing has been paid.  
\- This report names its window \`start\_date\` / \`end\_date\` in the response, where the first reports use \`from\` / \`to\`.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/bookings-by-user' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
Shortened: 2 of the 4 customers shown (the other two, "test Michael Anderson" and "Test Yash", have the same structure).

\`\`\`jsonc  
{  
  "period": "last\_30\_days",  
  "start\_date": "2026-10-06",  
  "end\_date": "2026-11-04",  
  "currency": "usd",  
  "users": \[  
    {  
      "user": "Daniel Carter Test",  
      "customer\_id": "c716d2d6-72b9-4356-94cc-c77cdbc77573",  
      "customer\_email": "daniel.carter@example.com",  
      "items": \[  
        {  
          "item": "Private Half-Day Charter aboard Wanderlust",  
          "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
          "booking\_count": 5,  
          "pax\_count": 10,  
          "subtotal": 4527,  
          "total\_tax": 673.4,  
          "booking\_total": 5200.4,  
          "gross\_transaction": 0,  
          "processing\_fees": 0,  
          "net\_transaction": 0  
        }  
      \],  
      "summary": {  
        "items": 1,  
        "booking\_count": 5,  
        "pax\_count": 10,  
        "subtotal": 4527,  
        "total\_tax": 673.4,  
        "booking\_total": 5200.4,  
        "gross\_transaction": 0,  
        "processing\_fees": 0,  
        "net\_transaction": 0  
      }  
    },  
    {  
      "user": "test",  
      "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
      "customer\_email": "test",  
      "items": \[  
        {  
          "item": "Private Half-Day Charter aboard Wanderlust",  
          "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
          "booking\_count": 3,  
          "pax\_count": 6,  
          "subtotal": 6790.5,  
          "total\_tax": 1010.1,  
          "booking\_total": 7800.6,  
          "gross\_transaction": 0,  
          "processing\_fees": 0,  
          "net\_transaction": 0  
        }  
      \],  
      "summary": {  
        "items": 1,  
        "booking\_count": 3,  
        "pax\_count": 6,  
        "subtotal": 6790.5,  
        "total\_tax": 1010.1,  
        "booking\_total": 7800.6,  
        "gross\_transaction": 0,  
        "processing\_fees": 0,  
        "net\_transaction": 0  
      }  
    }  
    // … 2 more customers: "test Michael Anderson" (1 booking, 2,600.2)  
    //   and "Test Yash" (1 booking, 1,292.34), same structure  
  \]  
}  
\`\`\`

**\---**

**\# 9\. \`GET /unsigned-documents\`**

**\#\# What it is for**  
The **\*\*signature chase list\*\***: every document a customer has been sent but has not yet signed, so staff know who to chase.

**\#\# How it works**  
Returns every **\*\*pending\*\*** document, **\*\*soonest departure first\*\***. It is a flat list, not an aggregate, with fixed columns (nothing to tick).

The window filters on **\*\*when the document was issued\*\***, not when the booking was taken. A certificate attached yesterday to a booking from last month shows up under "Last 7 Days", because that is when it became something to chase.

Useful fields: \`is\_required\`, \`required\_before\_confirmation\` (does the booking need it signed before it can be confirmed), \`token\_expires\_at\` (when the signing link stops working), and the customer, yacht and departure.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`period\` \| \[\`period\` list 2\](\#period--used-by-unsigned-documents-underpaid-bookings-cancelled-bookings-crew-payments) \| \`all\` \| Window on the **\*\*issued\*\*** date. Ignored when dates are sent. \|  
\| \`start\_date\` \| date \| none \| Custom range start. \|  
\| \`end\_date\` \| date, inclusive \| none \| Custom range end. \|

**\#\# Reading the sample**  
Two documents are pending, both "Kokomo Charter Agreement" for bookings BK-1011 and BK-1012. \`required\_before\_confirmation\` is \`false\`, so those bookings were confirmed even though the agreement is still unsigned.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/unsigned-documents' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "period": "all",  
  "start\_date": null,  
  "end\_date": null,  
  "count": 2,  
  "documents": \[  
    {  
      "document\_id": "e0c2ebac-06e8-41eb-b7c2-aa2678fc6355",  
      "name": "Kokomo Charter Agreement",  
      "template\_code": "KOKOMO\_CHARTER\_AGREEMENT",  
      "template\_version": 1,  
      "kind": "charter\_agreement",  
      "is\_required": true,  
      "required\_before\_confirmation": false,  
      "issued\_at": "2026-10-28T11:00:53+00:00",  
      "token\_expires\_at": "2027-01-18T14:00:00+00:00",  
      "booking\_id": "aee743a3-46b9-44a7-8f47-8dfa5d50a576",  
      "reference": "BK-1011",  
      "booking\_status": "confirmed",  
      "customer\_name": "Daniel Carter Test",  
      "customer\_email": "daniel.carter@example.com",  
      "yacht": "Wanderlust",  
      "tour\_type": "Private Half-Day Charter",  
      "starts\_at": "2027-01-18T14:00:00+00:00"  
    },  
    {  
      "document\_id": "5ccf0e8f-b235-4b31-8ac4-f8224e8b474e",  
      "name": "Kokomo Charter Agreement",  
      "template\_code": "KOKOMO\_CHARTER\_AGREEMENT",  
      "template\_version": 1,  
      "kind": "charter\_agreement",  
      "is\_required": true,  
      "required\_before\_confirmation": false,  
      "issued\_at": "2026-11-01T23:27:25+00:00",  
      "token\_expires\_at": "2027-01-24T14:00:00+00:00",  
      "booking\_id": "aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c",  
      "reference": "BK-1012",  
      "booking\_status": "confirmed",  
      "customer\_name": "Daniel Carter Test",  
      "customer\_email": "daniel.carter@example.com",  
      "yacht": "Wanderlust",  
      "tour\_type": "Private Half-Day Charter",  
      "starts\_at": "2027-01-24T14:00:00+00:00"  
    }  
  \]  
}  
\`\`\`

**\---**

**\# 10\. \`GET /underpaid-bookings/columns\`**

**\#\# What it is for**  
The **\*\*tick list\*\*** for the Underpaid Bookings report: the *\*detail\** columns that can be shown.

**\#\# How it works**  
Three figures (booking total, paid, outstanding) are the whole reason the report exists and are **\*\*always\*\*** returned. This list is only the extra detail beyond them.

**\#\# Filters**  
None.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/underpaid-bookings/columns' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "columns": \[  
    { "value": "deposit\_due\_cents", "label": "Deposit Due" },  
    { "value": "processing\_fees\_cents", "label": "Processing Fees" },  
    { "value": "party\_size", "label": "Pax Count" },  
    { "value": "starts\_at", "label": "Departure Date" },  
    { "value": "created\_at", "label": "Booking Date" },  
    { "value": "status", "label": "Status" },  
    { "value": "currency", "label": "Currency" }  
  \]  
}  
\`\`\`

**\---**

**\# 11\. \`GET /underpaid-bookings\`**

**\#\# What it is for**  
The **\*\*collections chase list\*\***: every live booking that still owes money.

**\#\# How it works**  
It uses the **\*\*same rule as \`/payments/outstanding\`\*\*** in the finance module: only *\*live\** bookings (hold, confirmed, in progress) whose total is **\*\*greater than what the ledger shows as paid\*\***. Both screens read one shared expression, so they can never disagree about the same balance.

\- \`booking\_total\_cents\`, \`paid\_cents\` and \`outstanding\_cents\` are **\*\*always\*\*** present. \`columns\` adds detail on top.  
\- Sorted **\*\*soonest departure first\*\***.  
\- The window filters on **\*\*when the booking was taken\*\***, not the departure: "underpaid bookings from last week" means bookings *\*sold\** last week that are still short, not trips sailing last week.  
\- **\*\*A cancelled booking never appears\*\***, however much it is owed.  
\- A booking with a total of 0 never appears either, because nothing is owed on it.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`period\` \| \[\`period\` list 2\](\#period--used-by-unsigned-documents-underpaid-bookings-cancelled-bookings-crew-payments) \| \`all\` \| Window on the **\*\*booking date\*\***. \|  
\| \`start\_date\` / \`end\_date\` \| dates, \`end\_date\` inclusive \| none \| Custom range. \|  
\| \`columns\` \| Repeat once per column. Values from report 10\. \| All 7 \| Which detail columns to add. \|

**\#\# Reading the sample**  
\- \`summary\`: 9 bookings, total 1,989,354, paid 140,000, outstanding **\*\*1,849,354\*\***. This is the same outstanding figure the Overview shows.  
\- The first booking (BK-1000) is part-paid (140,000 of 200,000, 60,000 outstanding). Every other booking has \`paid\_cents: 0\`.  
\- BK-1007 is in \`hold\` status but still counts, because holds are live.  
\- The cancelled booking BK-1001 and the zero-total bookings (BK-1002, BK-1010, BK-1011, BK-1012) are correctly absent.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/underpaid-bookings' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
Shortened: 3 of the 9 bookings shown (\`summary.count\` is 9); the others have the same fields.

\`\`\`jsonc  
{  
  "period": "all",  
  "start\_date": null,  
  "end\_date": null,  
  "columns": \[  
    "deposit\_due\_cents",  
    "processing\_fees\_cents",  
    "party\_size",  
    "starts\_at",  
    "created\_at",  
    "status",  
    "currency"  
  \],  
  "summary": {  
    "count": 9,  
    "total\_booking\_cents": 1989354,  
    "total\_paid\_cents": 140000,  
    "total\_outstanding\_cents": 1849354  
  },  
  "bookings": \[  
    {  
      "booking\_id": "d2e99e64-9cef-4018-a708-2071aaf6051f",  
      "reference": "BK-1000",  
      "customer\_name": "Dana Ruiz",  
      "customer\_email": "dana@example.com",  
      "yacht": "Serenity",  
      "tour\_type": "Half-Day Charter",  
      "booking\_total\_cents": 200000,  
      "paid\_cents": 140000,  
      "outstanding\_cents": 60000,  
      "deposit\_due\_cents": 50000,  
      "processing\_fees\_cents": 0,  
      "party\_size": 10,  
      "starts\_at": "2026-08-25T14:00:00+00:00",  
      "created\_at": "2026-08-20T10:14:39.912000+00:00",  
      "status": "confirmed",  
      "currency": "usd"  
    },  
    {  
      "booking\_id": "0d47f625-6043-4c13-a9a5-1d694e2d8a75",  
      "reference": "BK-1003",  
      "customer\_name": "Testuseransh",  
      "customer\_email": "test@example.com",  
      "yacht": "Sandbox Exclusive 22",  
      "tour\_type": "Sandbox Sunset Sail",  
      "booking\_total\_cents": 100000,  
      "paid\_cents": 0,  
      "outstanding\_cents": 100000,  
      "deposit\_due\_cents": 0,  
      "processing\_fees\_cents": 0,  
      "party\_size": 4,  
      "starts\_at": "2026-10-21T01:00:00+00:00",  
      "created\_at": "2026-09-20T10:24:14.011000+00:00",  
      "status": "confirmed",  
      "currency": "usd"  
    },  
    {  
      "booking\_id": "ecbb6676-df17-43cd-9006-28da10da2b61",  
      "reference": "BK-1013",  
      "customer\_name": "Test Yash",  
      "customer\_email": "yashmehra@iusdigitalsolutions.com",  
      "yacht": "Test Yacht Yash",  
      "tour\_type": "Test Experience",  
      "booking\_total\_cents": 129234,  
      "paid\_cents": 0,  
      "outstanding\_cents": 129234,  
      "deposit\_due\_cents": 32309,  
      "processing\_fees\_cents": 0,  
      "party\_size": 8,  
      "starts\_at": "2026-11-13T15:00:00+00:00",  
      "created\_at": "2026-11-02T22:03:19.744000+00:00",  
      "status": "confirmed",  
      "currency": "usd"  
    }  
    // … 6 more bookings: BK-1009, BK-1004, BK-1005, BK-1007 (hold), BK-1006, BK-1008  
  \]  
}  
\`\`\`

**\---**

**\# 12\. \`GET /cancelled-bookings/columns\`**

**\#\# What it is for**  
The **\*\*tick list\*\*** for the Cancelled Bookings report.

**\#\# How it works**  
Who and what was booked is **\*\*always shown\*\***; every fact about the **\*\*cancellation itself\*\*** is selectable from this list.

**\#\# Filters**  
None.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/cancelled-bookings/columns' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "columns": \[  
    { "value": "starts\_at", "label": "Departure Date" },  
    { "value": "created\_at", "label": "Booking Date" },  
    { "value": "cancelled\_at", "label": "Cancelled On" },  
    { "value": "cancellation\_reason", "label": "Cancellation Reason" },  
    { "value": "cancellation\_note", "label": "Cancellation Note" },  
    { "value": "party\_size", "label": "Pax Count" },  
    { "value": "booking\_total\_cents", "label": "Booking Total" },  
    { "value": "refunded\_cents", "label": "Refunded" },  
    { "value": "currency", "label": "Currency" }  
  \]  
}  
\`\`\`

**\---**

**\# 13\. \`GET /cancelled-bookings\`**

**\#\# What it is for**  
"**\*\*Which bookings were cancelled, why, and what was refunded?\*\***"

**\#\# How it works**  
Lists every cancelled booking, **\*\*most recently cancelled first\*\***.

The window filters on **\*\*\`cancelled\_at\`\*\***, not on when the booking was originally taken. "Cancellations from last week" is a question about last week's cancelling, not about last week's bookings that were cancelled months later.

\`refunded\_cents\` comes from the same per-side ledger calculation Sales by Item reads, so a cancellation's refund figure here is the same one the finance screen shows for that booking.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`period\` \| \[\`period\` list 2\](\#period--used-by-unsigned-documents-underpaid-bookings-cancelled-bookings-crew-payments) \| \`all\` \| Window on the **\*\*cancelled\*\*** date. \|  
\| \`start\_date\` / \`end\_date\` \| dates, \`end\_date\` inclusive \| none \| Custom range. \|  
\| \`columns\` \| Repeat once per column. Values from report 12\. \| All 9 \| Which cancellation facts to return. \|

**\#\# Reading the sample**  
One booking, BK-1001, cancelled on 7 Sep 2026 for the reason \`weather\`. Its total and refund are both 0 (a test booking).

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/cancelled-bookings' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "period": "all",  
  "start\_date": null,  
  "end\_date": null,  
  "columns": \[  
    "starts\_at",  
    "created\_at",  
    "cancelled\_at",  
    "cancellation\_reason",  
    "cancellation\_note",  
    "party\_size",  
    "booking\_total\_cents",  
    "refunded\_cents",  
    "currency"  
  \],  
  "count": 1,  
  "bookings": \[  
    {  
      "booking\_id": "246c13ad-485d-44b0-87ba-48f26bc9467d",  
      "reference": "BK-1001",  
      "customer\_name": "Dana Ruiz",  
      "customer\_email": "dana@example.com",  
      "yacht": "Sandbox Exclusive 22",  
      "tour\_type": "Sandbox Sunset Sail",  
      "starts\_at": "2026-09-15T10:00:00+00:00",  
      "created\_at": "2026-09-07T20:37:16.986000+00:00",  
      "cancelled\_at": "2026-09-07T22:03:05.894000+00:00",  
      "cancellation\_reason": "weather",  
      "cancellation\_note": "test",  
      "party\_size": 1,  
      "booking\_total\_cents": 0,  
      "refunded\_cents": 0,  
      "currency": "usd"  
    }  
  \]  
}  
\`\`\`

**\---**

**\# 14\. \`GET /crew-payments\`**

**\#\# What it is for**  
"**\*\*Who was assigned to which trip, and what were they paid?\*\***" The crew payroll view.

**\#\# How it works**  
Lists every crew assignment (captain, mate, and so on) with whatever has been recorded as paid for it, ordered by **\*\*departure date\*\***. It has fixed columns, since there is only one money figure.

**\*\*Known limitation.\*\*** The assignments table records who was assigned and when, but **\*\*not what they were paid\*\***. Until an \`amount\_cents\` column is added to that table, every row reports \`amount\_paid\_cents: null\` and \`currency: null\`. That is deliberate and honest: nothing has recorded a figure to show. \`total\_paid\_cents\` is therefore \`0\`.

The window filters on the **\*\*booking's creation date\*\*** (the booking date), not on the assignment's own offered/accepted timestamps.

All assignment statuses are listed (\`proposed\`, \`accepted\`, \`released\`, and so on), so you can see an assignment that was released and replaced.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`period\` \| \[\`period\` list 2\](\#period--used-by-unsigned-documents-underpaid-bookings-cancelled-bookings-crew-payments) \| \`all\` \| Window on the **\*\*booking date\*\***. \|  
\| \`start\_date\` / \`end\_date\` \| dates, \`end\_date\` inclusive \| none \| Custom range. \|

**\#\# Reading the sample**  
11 assignments across 8 bookings. Three crew (mate, mate, captain) are on BK-1013. BK-1009 shows two captain rows: one \`released\` (Danaa Reyes, replaced) and one \`accepted\` (Michael Anderson).

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/crew-payments' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
Shortened: 3 of the 11 assignments shown (\`count\` is 11); the others have the same fields.

\`\`\`jsonc  
{  
  "period": "all",  
  "start\_date": null,  
  "end\_date": null,  
  "count": 11,  
  "total\_paid\_cents": 0,  
  "payments": \[  
    {  
      "assignment\_id": "7689ecfd-3c42-4399-a66a-386b0dd78558",  
      "crew\_member\_id": "d3e6c45b-f8cf-48a5-b440-cfcae81c205f",  
      "crew\_member\_name": "Dana Reyes",  
      "role": "mate",  
      "assignment\_status": "accepted",  
      "amount\_paid\_cents": null,  
      "currency": null,  
      "booking\_id": "ecbb6676-df17-43cd-9006-28da10da2b61",  
      "reference": "BK-1013",  
      "yacht": "Test Yacht Yash",  
      "tour\_type": "Test Experience",  
      "starts\_at": "2026-11-13T15:00:00+00:00",  
      "booking\_date": "2026-11-02T22:03:19.744000+00:00",  
      "booking\_status": "confirmed"  
    },  
    {  
      "assignment\_id": "bf870bb1-9054-4c5a-bc08-66e375145468",  
      "crew\_member\_id": "b70e4638-a3a7-4f54-9d0f-e836141bf60d",  
      "crew\_member\_name": "Maria Alvarez",  
      "role": "mate",  
      "assignment\_status": "accepted",  
      "amount\_paid\_cents": null,  
      "currency": null,  
      "booking\_id": "ecbb6676-df17-43cd-9006-28da10da2b61",  
      "reference": "BK-1013",  
      "yacht": "Test Yacht Yash",  
      "tour\_type": "Test Experience",  
      "starts\_at": "2026-11-13T15:00:00+00:00",  
      "booking\_date": "2026-11-02T22:03:19.744000+00:00",  
      "booking\_status": "confirmed"  
    },  
    {  
      "assignment\_id": "e61702b0-853d-48db-ac04-619416c6493b",  
      "crew\_member\_id": "f81c0513-f85f-46fa-af7b-2fccec332579",  
      "crew\_member\_name": "Yash Captain",  
      "role": "captain",  
      "assignment\_status": "accepted",  
      "amount\_paid\_cents": null,  
      "currency": null,  
      "booking\_id": "ecbb6676-df17-43cd-9006-28da10da2b61",  
      "reference": "BK-1013",  
      "yacht": "Test Yacht Yash",  
      "tour\_type": "Test Experience",  
      "starts\_at": "2026-11-13T15:00:00+00:00",  
      "booking\_date": "2026-11-02T22:03:19.744000+00:00",  
      "booking\_status": "confirmed"  
    }  
    // … 8 more assignments (BK-1009 ×2, BK-1011, BK-1012, BK-1004, BK-1005, BK-1006, BK-1008)  
  \]  
}  
\`\`\`

**\---**

**\# 15\. \`GET /payment-reconciliation\`**

**\#\# What it is for**  
The **\*\*Accounting tab\*\***: "does what we *\*booked\** match what we *\*received\**?" Booked amount sits beside the recorded paid amount for every booking.

**\#\# How it works**  
Every booking in the window appears with \`booked\_cents\` and \`paid\_cents\`, newest first.

\- \`paid\_cents\` is recorded payments minus recorded refunds: the **\*\*same ledger expression\*\*** the Overview, Underpaid Bookings and booking list all read. This screen reconciles against the engine's single answer instead of a second copy.  
\- **\*\*Every status appears, cancelled and held included.\*\*** The \`status\` column tells them apart. Chasing the short ones is the job of Underpaid Bookings.  
\- The window filters on the **\*\*booking's created date\*\***.

**\#\# Filters**

\| Parameter \| Type / values \| Default \| What it does \|  
\|---\|---\|---\|---\|  
\| \`period\` \| \[\`period\` list 3\](\#period--used-by-payment-reconciliation) \| \`all\` \| Window on the **\*\*booking date\*\***. Includes \`last\_3\_months\` and \`last\_6\_months\`. \|  
\| \`start\_date\` / \`end\_date\` \| dates, \`end\_date\` inclusive \| none \| Custom range. \|

**\#\# Reading the sample**  
14 bookings: total booked 1,989,354, total paid 140,000. Compare with Underpaid Bookings: booked total is the same, and the difference between the two (1,849,354) is exactly the outstanding amount. Only BK-1000 has any payment. BK-1001 is \`cancelled\` and BK-1010 / BK-1007 are \`hold\`, which is why this list has 14 rows against Underpaid's 9\.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/payment-reconciliation' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
Shortened: 4 of the 14 bookings shown (\`summary.count\` is 14); the others have the same fields.

\`\`\`jsonc  
{  
  "period": "all",  
  "start\_date": null,  
  "end\_date": null,  
  "summary": {  
    "count": 14,  
    "total\_booked\_cents": 1989354,  
    "total\_paid\_cents": 140000  
  },  
  "bookings": \[  
    {  
      "booking\_id": "ecbb6676-df17-43cd-9006-28da10da2b61",  
      "reference": "BK-1013",  
      "customer\_name": "Test Yash",  
      "customer\_email": "yashmehra@iusdigitalsolutions.com",  
      "yacht": "Test Yacht Yash",  
      "starts\_at": "2026-11-13T15:00:00+00:00",  
      "created\_at": "2026-11-02T22:03:19.744000+00:00",  
      "status": "confirmed",  
      "currency": "usd",  
      "booked\_cents": 129234,  
      "paid\_cents": 0  
    },  
    {  
      "booking\_id": "aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c",  
      "reference": "BK-1012",  
      "customer\_name": "Daniel Carter Test",  
      "customer\_email": "daniel.carter@example.com",  
      "yacht": "Wanderlust",  
      "starts\_at": "2027-01-24T14:00:00+00:00",  
      "created\_at": "2026-11-01T23:27:23.879000+00:00",  
      "status": "confirmed",  
      "currency": "usd",  
      "booked\_cents": 0,  
      "paid\_cents": 0  
    },  
    {  
      "booking\_id": "bdd6b7f9-5395-48af-867e-92aba5f751d9",  
      "reference": "BK-1010",  
      "customer\_name": "Daniel Carter Test",  
      "customer\_email": "daniel.carter@example.com",  
      "yacht": "Wanderlust",  
      "starts\_at": "2027-02-16T14:00:00+00:00",  
      "created\_at": "2026-10-25T13:45:16.556000+00:00",  
      "status": "hold",  
      "currency": "usd",  
      "booked\_cents": 0,  
      "paid\_cents": 0  
    },  
    {  
      "booking\_id": "d2e99e64-9cef-4018-a708-2071aaf6051f",  
      "reference": "BK-1000",  
      "customer\_name": "Dana Ruiz",  
      "customer\_email": "dana@example.com",  
      "yacht": "Serenity",  
      "starts\_at": "2026-08-25T14:00:00+00:00",  
      "created\_at": "2026-08-20T10:14:39.912000+00:00",  
      "status": "confirmed",  
      "currency": "usd",  
      "booked\_cents": 200000,  
      "paid\_cents": 140000  
    }  
    // … 10 more bookings (BK-1011, BK-1009 … BK-1001), same fields, newest first  
  \]  
}  
\`\`\`

**\---**

**\# 16\. \`GET /payment-reconciliation/{booking\_id}\`**

**\#\# What it is for**  
The **\*\*View Booking\*\*** button on the Accounting tab: one booking's complete payment picture in one request.

**\#\# How it works**  
It is composed from reads the engine already serves, so this panel and those screens cannot disagree:

\- \`booking\`: the booking detail (guest, yacht, departure with local time, invoice \`price\_lines\`, \`money\`, and the manual \`payment\_check\` review).  
\- \`assignments\`: every crew and resource assignment on the booking.  
\- \`payments\` and \`refunds\`: the full ledger for this booking.  
\- \`money\`: where it stands (\`total\`, \`deposit\_due\`, \`paid\`, \`balance\`, \`payment\_state\`, \`deposit\_satisfied\`).

\`booking\_id\` accepts **\*\*either the booking id or its reference\*\*** (for example \`BK-1012\`). An unknown one returns \`404\` with \`code: BOOKING\_NOT\_FOUND\`.

**\#\# Filters**  
No query filters. The only input is the \`booking\_id\` in the path.

**\#\# Reading the sample**  
\- \`money.payment\_state\` is \`unpaid\` and \`paid\_cents\` is 0, but \`deposit\_satisfied\` is \`true\`, because the deposit due is also 0 (this booking's total is 0).  
\- \`booking.payment\_check\` shows the admin's manual review: \`payment\_received\`, by \`admin-test-001\`, with a note. This is a **\*\*person's judgement and is separate from the ledger\*\***: the review says "received" while the ledger still shows nothing recorded. That gap is what the report is built to reveal.  
\- \`booking.starts\_at\_local\` and \`ends\_at\_local\` show the departure in the yacht's own timezone (\`America/New\_York\`), while \`starts\_at\` stays UTC.  
\- \`cancellation\_policy\_snapshot\` is the cancellation terms frozen at booking time (a JSON string).  
\- The one assignment is a captain with status \`proposed\`.

**\#\# cURL**  
\`\`\`bash  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/reports/payment-reconciliation/aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\#\# Response**  
\`\`\`json  
{  
  "booking": {  
    "id": "aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c",  
    "company\_id": "be-co-kokomo",  
    "reference": "BK-1012",  
    "customer\_id": "c716d2d6-72b9-4356-94cc-c77cdbc77573",  
    "availability\_id": "dcafa094-4c2f-4c60-a701-13890b33e238",  
    "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
    "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
    "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
    "starts\_at": "2027-01-24T14:00:00+00:00",  
    "ends\_at": "2027-01-24T18:00:00+00:00",  
    "party\_size": 2,  
    "charter\_mode": "exclusive",  
    "pickup\_location\_id": null,  
    "status": "confirmed",  
    "currency": "usd",  
    "total\_cents": 0,  
    "deposit\_due\_cents": 0,  
    "customer\_name": "Daniel Carter Test",  
    "customer\_email": "daniel.carter@example.com",  
    "customer\_phone": "+13055550103",  
    "source": "admin",  
    "notes": "Testing new payment verification checklist",  
    "quote\_id": null,  
    "hold\_token": null,  
    "vessel\_reservation\_id": "e49a6365-2c97-44f0-9878-87d7e22493ab",  
    "confirmed\_at": "2026-11-01T23:41:29.867000+00:00",  
    "cancelled\_at": null,  
    "cancellation\_reason": null,  
    "cancellation\_note": null,  
    "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 0, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
    "created\_by": null,  
    "created\_at": "2026-11-01T23:27:23.879000+00:00",  
    "updated\_at": "2026-11-01T23:41:29.124000+00:00",  
    "money": {  
      "currency": "usd",  
      "total\_cents": 0,  
      "deposit\_due\_cents": 0,  
      "paid\_cents": 0,  
      "balance\_cents": 0,  
      "payment\_state": "unpaid",  
      "deposit\_satisfied": true  
    },  
    "price\_lines": \[\],  
    "starts\_at\_local": "2027-01-24T09:00:00-05:00",  
    "ends\_at\_local": "2027-01-24T13:00:00-05:00",  
    "timezone": "America/New\_York",  
    "payment\_check": {  
      "id": "3dda24ae-d4c3-4f36-bfa4-a0c9dbee2ca4",  
      "company\_id": "be-co-kokomo",  
      "booking\_id": "aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c",  
      "payment\_status": "payment\_received",  
      "notes": "Customer will complete payment via bank transfer after booking confirmation.",  
      "reviewed\_by": "admin-test-001",  
      "reviewed\_at": "2026-11-01T23:39:49.096378+00:00"  
    }  
  },  
  "assignments": \[  
    {  
      "id": "9eaf9be6-b710-4308-9b81-1073d91efaa9",  
      "company\_id": "be-co-kokomo",  
      "booking\_id": "aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c",  
      "assignee\_type": "crew",  
      "assignee\_id": "9c7dffec-8981-434f-9d14-d1f31ff033ed",  
      "role": "captain",  
      "status": "proposed",  
      "starts\_at": "2027-01-24T14:00:00+00:00",  
      "ends\_at": "2027-01-24T19:00:00+00:00",  
      "offered\_at": null,  
      "responded\_at": null,  
      "released\_at": null,  
      "replaced\_assignment\_id": null,  
      "note": null,  
      "created\_by": null,  
      "created\_at": "2026-11-01T23:33:00+00:00",  
      "updated\_at": "2026-11-01T23:33:00+00:00"  
    }  
  \],  
  "payments": \[\],  
  "refunds": \[\],  
  "money": {  
    "currency": "usd",  
    "total\_cents": 0,  
    "deposit\_due\_cents": 0,  
    "paid\_cents": 0,  
    "balance\_cents": 0,  
    "payment\_state": "unpaid",  
    "deposit\_satisfied": true  
  }  
}  
\`\`\`

 