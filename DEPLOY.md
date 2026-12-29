# Deploying the console on Vercel

One Vercel project serves everything on one address:

| Address | What | Who can open it |
|---|---|---|
| `/` and the rest | The operator console | Staff, with the console's password |
| `/v2/*` | The Booking Engine API, through `server/proxy.js` | Staff; guests for `/v2/public/*` and `/v2/sign/*` only |
| `/book/{widget key}`, `/embed.js` | The booking widget, on its own or on your website | Anyone |

## Why there is a password in front

The Booking Engine's office API is protected by one shared key
(`X-Admin-Key`) that opens every company's records, and it has no staff
accounts yet. The console's own sign-in page is still a mock-up in the browser.
So the deployment does two things on the server:

- `server/proxy.js` adds the key and the company id to each request. Neither
  can be chosen or read from a browser.
- `server/gate.js` asks for the console's password first, with the browser's own
  sign-in prompt. `middleware.js` does it for the pages, the proxy for the API.

After it, staff still see the console's mock sign-in. Everyone shares the one
password, so the audit trail records the staff member chosen in the console, not
who really typed. Replace both when the API has staff sign-in.

## Settings

Vercel → the project → Settings → Environment Variables, for **Production**.
A production build stops and names whatever is missing.

| Name | Value |
|---|---|
| `BACKEND_URL` | `https://aquasync-booking-engine-backend.vercel.app` |
| `ADMIN_API_KEY` | The same value as the backend project's `ADMIN_API_KEY`. Mark it Sensitive |
| `VITE_COMPANY_ID` | The company's id in the backend's database: `be-co-kokomo` |
| `CONSOLE_PASSWORD` | A long random password, at least 16 characters. Mark it Sensitive |
| `WEBHOOK_API_KEY` | Optional. Opens Integrations (webhooks). Make it in the live console under Settings, API keys, so it belongs to this company; add it here and redeploy. Mark it Sensitive |
| `CONSOLE_USER` | Optional. The user name in the prompt; `staff` if not set |

Never name a secret `VITE_…`: those are written into the browser's files.

Leave **Preview** without these settings. A preview of a branch then runs on the
sample workspace, with no live records and no password.

## Steps

1. **Create the project.** Framework: Vite. The build settings come from `vercel.json`.
   - From GitHub: import `IUSDS/AQUASYNC-booking-engine-frontend`. Every push to `main` then
     deploys to production.
   - From this folder: `npx vercel` links or creates the project, then `npx vercel --prod` deploys.
2. **Add the settings** above, then deploy to production.
3. **Check it**, with the deployment's address in place of `SITE`:
   - `SITE/health/ready` answers `"database": "ok"`. The proxy reaches the backend.
   - `SITE/v2/admin/yachts` in a private window asks for a password. Cancel: it must show an error, not yachts.
   - `SITE/` asks for the password, then the dashboard loads the company's real yachts.
   - `SITE/book/{a published widget's key}` opens without a password.
4. **Domain (optional).** Add it to the project. Widget embed code copied from the console uses
   whatever address the console is open on, so open it on the final domain before copying code.

## Trying the live backend from your machine

In `.env.local`, set `BACKEND_URL` and `ADMIN_API_KEY` to production's and restart
`npm run dev`. Everything you save is then live.

## Limits to know

- Vercel refuses a request over 4.5 MB, so uploads are capped at 4 MB (`VITE_UPLOAD_MAX_MB` in
  `.env.production`). The API itself would take photos of 10 MB and documents of 25 MB.
- The backend counts its limits for guests (20 orders an hour and 40 price checks a minute on each widget) by
  the address a request comes from. Behind this proxy all guests share the proxy's address, so
  they share those limits, and a signed document records the proxy's address instead of the guest's.
  What the backend would need to change is in
  [integration/PENDING.md](integration/PENDING.md#production-backend-december-2026).

## When the password or key changes

Change the setting, then redeploy: a deployment keeps the values it was built with. If the
backend's `ADMIN_API_KEY` changes, change it here at the same time, or every screen says the
booking service didn't accept the console's key.
