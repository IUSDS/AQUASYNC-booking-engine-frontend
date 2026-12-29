# Batch 11: what was built, and what to test live

30 December 2026. Built to the backend's published contract and checked in a browser against
a stand-in. This is its first run on the real backend, at https://www.aquasync.org.

## What was built

| Area | What's new |
|---|---|
| Payments on a booking | Record, refund and void a payment, void a refund, record a payment check |
| Payments screen | All payments with filters and export; balances owed, with overdue on its own |
| Customer page | A Payments tab with everything they've paid |
| New booking | "Deposit taken now" records the deposit and confirms the booking |
| Cancelling | Opens the refund the terms allow, ready to record |
| Reschedule and party size | Checks the trip first; staff keep the old price or charge the new one; past moves on the Timeline |
| Trip status | "Mark departed", then "Mark completed" |
| Day sheet | A day's departures, guests, crew and money owed; print; mark a boat departed or returned |
| API keys | Make, replace and revoke, in Settings |
| Webhooks | Add and remove, delivery log, send again, in Integrations |
| Assistant | A panel in the header for Owner admin and Operations: ready-made and typed questions |
| Customers | A warning when a new customer looks like an existing one |
| Schedules | "See what it would build" before departures are added |
| Crew | Who can take a trip, and why not, from the booking service |
| Dashboard | Yacht certificates and services coming due |
| Settings | Company settings are read-only: the booking service can't store them yet |

## Before testing

- [ ] Use made-up customers with your own email address. Payments can't be deleted, only voided.
- [ ] For webhooks: in Settings → API keys, make a key with "Can add and remove webhooks" ticked, add it in Vercel as `WEBHOOK_API_KEY` (Production, Sensitive), then redeploy.
- [ ] For typed assistant questions: the Gemini key has to be set on the backend.

## What to test

### 1. First look
- [ ] Sign in. The dashboard, calendar and bookings load with no error notices.
- [ ] The dashboard shows certificates and services due, if any are coming up.

### 2. Payments (most important)
- [ ] Make a booking with "Deposit taken now". It ends up confirmed, with the deposit shown as paid.
- [ ] Record a second payment. Paid and Outstanding change by that amount.
- [ ] Try to record more than is owed. It's refused and says how much is outstanding.
- [ ] Refund part of a payment. Outstanding goes back up.
- [ ] Void that refund, then void a payment. Both stay listed as voided and the totals correct themselves.
- [ ] Record a payment check. It's listed under Payment checks.
- [ ] Payments screen: the same payments and amounts appear. Try the method and date filters, and the export.
- [ ] Balances owed lists the booking with the right amount.
- [ ] The customer's Payments tab shows the same payments.

### 3. Reschedule
- [ ] Move a booking to another date and keep the old price. The total stays the same.
- [ ] Move it again and charge the new price. The total changes.
- [ ] Try a time when the yacht is already booked. It's refused and says why.
- [ ] Change the party size, including more guests than the yacht allows.
- [ ] The Timeline lists each move, and the calendar shows the booking on its new date.

### 4. Cancelling
- [ ] Cancel a booking that has a payment. The refund form opens with the amount the terms allow.
- [ ] Record the refund. It shows on the cancelled booking.

### 5. Day sheet
- [ ] Open a day with bookings. Times, guests, crew and money owed are right.
- [ ] Mark a boat departed, then returned. Its bookings change status.
- [ ] Print it, and open it on a phone.

### 6. API keys and webhooks
- [ ] Make a key. It's shown once, and only its first characters afterwards.
- [ ] Replace a key, then revoke one.
- [ ] Integrations: before `WEBHOOK_API_KEY` is set it shows the set-up steps; afterwards it lists webhooks.
- [ ] Add a webhook to a test address (webhook.site works), then make a booking. The delivery log shows it, and "send again" works.

### 7. Assistant
- [ ] Each ready-made question answers.
- [ ] Type a question, then a follow-up. Check the figures against the booking itself.

### 8. Smaller things
- [ ] Add a customer with an existing customer's name or phone. It warns first.
- [ ] On an active schedule, press "See what it would build", then build. The numbers match.
- [ ] Assign crew to a trip. People who can't take it show a reason.
- [ ] Company settings can't be edited.

## Expected to be missing

Online payment, dock check-in, no-shows, the guest portal, the crew app and credit notes. They
wait on the backend: see [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md). Webhook deliveries
also need the backend's every-minute job to be running.

If something fails, note the page, what you pressed, the exact message and the time.
