# Implementation plan: what's left to connect

30 December 2026. What [MODULES.md](MODULES.md) (the backend's finished modules) still needs
in the console. Items leave this list once they're built; what's built is batch 11 in
[PENDING.md](../PENDING.md).

**Everything the API supports today is built.** What's left waits on the backend.

## Waiting on the backend

Size is relative: S is one dialog or panel, M is a screen, L is several screens.

| Rank | Item | Size | Waits on |
|---|---|---|---|
| **1** | Try batch 11 against a real backend | S | A test backend and database |
| **2** | Credit notes and gift certificates | S–M | A fix: using a credit has to lower its balance |
| **3** | Crew app | M | A crew sign-in |
| **4** | Everything with no API (below) | – | New endpoints |

### 1. Try batch 11 against a real backend

It was checked in a browser against a stand-in that follows the production contract, not
against the real API. Before it's used on live bookings, it needs a backend at the production
version (f32de2c or later) with a **test** database. Payments and refunds can't be deleted,
only voided, so don't try them out on production.

### 2. Credit notes and gift certificates

`/v2/admin/credit-notes`: list, issue, void. The screen is simple, **but don't connect it yet**:
pricing takes a credit off the total, and no code was found that then lowers the credit's
balance. As it stands, one gift code could be used again and again.

### 3. Crew app

The API is ready (`GET /v2/crew/assignments`, accept, decline, `GET /v2/crew/manifest/{booking_id}`),
but it trusts whatever crew id the request names. Without a real sign-in, anyone past the console's
shared password could act as any captain and see guests' phone numbers. Depart, return and trip
reports aren't in the crew API.

### 4. No API yet

- **Money:** paying online, payment links, card retries, instalments, disputes and orphaned payments. They need a payment provider.
- **At the dock:** check-in, no-shows, damage holds, and named guests for the manifest.
- **Guests:** My Trips (the guest portal) and its sign-in.
- **Settings:** company, branding, domain, email, staff accounts and plan. These screens are read-only when connected.
- **Quotes and flows:** sending or editing a quote, and booking flows.
- **Webhooks:** editing, pausing, a new signing secret and a test event. Changing a webhook means removing it and adding it again.

## Choices made while building, to confirm

- **A. Rescheduling:** when the new trip costs a different amount, staff are asked each time whether to keep the old price or charge the new one.
- **B. Webhooks:** the console uses one webhook key for everyone, kept on the server as `WEBHOOK_API_KEY`.
- **C. Crew app:** it waits for a real crew sign-in.

## To set up

- **`WEBHOOK_API_KEY`**, before Integrations works. Make the key in Settings → API keys with "Can add and remove webhooks" ticked, add it to the server's settings and restart or redeploy. Steps are in [DEPLOY.md](../../DEPLOY.md), and on the Integrations screen until it's done.
- **The Gemini key** on the backend, for questions typed to the assistant. The ready-made questions work without it.

## For the backend team

1. **Credit notes:** lower the balance when a booking uses one. Blocks rank 2.
2. **Crew and staff sign-in.** Blocks rank 3, and replaces the shared console password.
3. **Every-minute job:** confirm the Cloudflare cron is running in production. Without it, expired holds aren't released, failed emails aren't retried and webhooks aren't delivered.
4. **API key management is on** (`API_KEY_MANAGEMENT_ENABLED = True`), though the note beside it says to keep it off on an internet-facing server. Only `ADMIN_API_KEY` protects it, so confirm that is set.
5. **Confirm in production:** the migrations in [PENDING.md](../PENDING.md), plus `access/01_api_keys.sql` and `webhooks/01_webhook_subscriptions.sql`; the webhook signing secret; the Gemini key.
6. **Still open from 15 December:** signing links and guest order links point at `localhost`, and guest emails are off.
