# Connecting to the backend

The backend is the Booking Engine API (FastAPI), in a separate repo at
`C:\Users\DELL\Desktop\booking-engine`.

Right now this app runs entirely on mocks: `src/api/*` reads and writes the
in-memory store in `src/api/store.js`, seeded from `src/mocks/`. There are no
`fetch` calls yet. Connecting means adding one HTTP client and moving `src/api/*`
modules from the store to real endpoints, one module at a time.

## Backend facts

- Runs on **http://127.0.0.1:8000** (plain http, never https). Start it from the
  backend repo with its `.venv` active: `uvicorn main:app --reload --port 8000`.
- Every API path is under **`/v2`**.
- Contract: **http://127.0.0.1:8000/openapi.json** (163 paths; Swagger UI at
  `/docs`). Read it for paths, params and body shapes instead of guessing.
- `GET /health` works without a database. Data endpoints need the backend's DB
  tunnel open: check `GET /health/ready` returns `"database": "ok"`. If every
  data call returns 500, the tunnel is down. It is not a frontend bug.
- There is **no login or auth endpoint**. Keep the existing mock session
  (`session.js`, `staffAuth.js`) for sign-in and roles.

## Dev proxy (required)

The backend has no CORS middleware, so browser calls straight to `:8000` are
blocked. Proxy through Vite and call relative paths (`/v2/...`):

```js
// vite.config.js -> defineConfig({ ... })
server: {
  proxy: {
    '/v2': 'http://127.0.0.1:8000',
    '/health': 'http://127.0.0.1:8000',
  },
},
```

Use `127.0.0.1`, not `localhost`. Node can resolve `localhost` to IPv6 `::1`,
and uvicorn listens on IPv4 only.

## Headers

| Header | When | Notes |
|---|---|---|
| `X-Company-Id` | Almost every request | The tenant. Missing → 401. Read it from `import.meta.env.VITE_COMPANY_ID` (in `.env.local`). It must be a real `companies.id` from the backend DB. |
| `X-Actor-Id` | Admin writes | Optional. The signed-in staff user's id, recorded in the audit trail. |
| `X-Crew-Member-Id` | Crew app (`/v2/crew/*`, `/v2/assignments/*`) | Required there. |
| `Idempotency-Key` | `POST /v2/availabilities/{id}/hold`, `POST /v2/bookings/{id}/payments`, `POST /v2/payments/{id}/refund` | One `crypto.randomUUID()` per user action, **reused on retries of that action**. A new key per retry can double-book or double-charge. |

## Errors

FastAPI puts the error under `detail`, in one of three shapes:

- `{"detail": "sentence"}`: plain errors, such as a missing header.
- `{"detail": {"status": 409, "code": "HOLD_EXPIRED", "detail": "sentence"}}`:
  domain errors. Branch on `code` (it is part of the contract; others include
  `NOT_FOUND`, `VALIDATION_FAILED`, `VESSEL_UNAVAILABLE`, `CATALOG_CONFLICT`,
  `PRICING_CONFLICT`, `LOCK_TIMEOUT`) and show the inner `detail`.
- `{"detail": [{"loc": [...], "msg": "...", "type": "..."}]}`: 422 validation.

Normalise all three in the client into the `{ ok: false, error }` result that
`src/api/*` functions already return, so screens don't change.

## Data conventions

- **Money is integer cents** (`total_cents`, `amount_cents`, `deposit_due_cents`
  and so on). Divide by 100 only at display time.
- **Times:** timestamps are ISO 8601 in UTC, usually with a `+00:00` offset. If
  one has no offset, treat it as UTC; `new Date()` would read it as browser-local
  time. For departure times, prefer the `*_local` fields (`starts_at_local`,
  `ends_at_local`), which are already in the boat's timezone.

## Images and files

`GET /v2/yacht-media/{id}/file`, `/v2/tour-type-media/{id}/file` and
`/v2/admin/yacht-documents/{id}/file` require `X-Company-Id`, so a bare
`<img src>` cannot load them. Fetch with the header, then use
`URL.createObjectURL(await res.blob())`, and revoke the URL on unmount.

Uploads are `multipart/form-data`: pass a `FormData` body and do not set
`Content-Type` yourself.
