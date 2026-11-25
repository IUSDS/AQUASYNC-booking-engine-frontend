# Booking Flows & Embeds — Backend Requirements

Project: AquaSync Booking Engine
Module: Online booking — items, booking flows, book buttons & embeds
Company in examples: Kokomo (`be-co-kokomo`)
Written by: the frontend, 2026-11-13, against backend `main` at `7c34535`
Status: requirements for review. Nothing here is built on the backend yet.

> **Update, 2026-11-15:** the backend shipped booking widgets instead (main
> `c0f984c`, [../apis/embedds/](../apis/embedds/) phases 1–3), and the console
> uses them: book buttons, item grids and calendars are widgets with a public
> key, and a guest's way through one reaches a checked cart. That covers the
> public offering details asked for here (from-price, photo, description),
> finding the company (a public key rather than the booking host) and the embed
> code. **Still open:** booking flows themselves (tables, endpoints, nesting,
> the default flow), which stay on the sample workspace. A widget's chosen
> offerings stand in for a flow until then.
>
> **Next:** [widgets-backend-requirements.md](widgets-backend-requirements.md)
> (2026-11-16) has the pending widget phases (checkout, then after the booking),
> changes to what shipped, and the questions, including whether flows are
> still needed (Q6).

---

## 1. Summary

The admin console now has three online-booking screens (the FareHarbor model):

| Screen | What it does | Backend today |
| --- | --- | --- |
| **Items** | Every offering, shown as a booking card | ✅ Works. Items *are* offerings. |
| **Booking flows** | Named, ordered groups of items that guests see online. The first one is the default. | ❌ No storage. Shows “not connected yet”. |
| **Book buttons & embeds** | Generates code (button, items grid, calendar, link, QR) that puts a flow, an item or one departure on the operator’s own website | ❌ Depends on flows (§3–5) and on knowing the company on a public page (§6). |

We need three things:

1. **Booking flows**: two tables, admin endpoints and one public read (§3–5). This unblocks the Booking flows screen.
2. **The company on a public page**: the booking page has to know whose it is without the `X-Company-Id` header (§6). This unblocks every embed on a real website.
3. **Item cards**: the public offering read needs a from-price and a photo, and offerings need a description (§7).

**Not needed from the backend:** the embed code, button styles, QR codes and previews. The console generates all of those and stores none of them.

---

## 2. Concepts

- **Item = offering.** One item per yacht + tour type pairing. It has no price, length or guest limit of its own: those come from the offering, so a card on someone’s website can never show a price that checkout won’t charge. An item’s title is the offering’s `headline` and its description is the offering’s description (§7).
- **Booking flow**: a name plus an ordered list of **blocks**. A block is one of three types:
  - `item`: one offering
  - `flow`: another booking flow, which opens as a page of its own
  - `link`: a link out to the operator’s website, such as a private-events page
- **Default flow**: the flow with the lowest `position`. It is what the booking page shows when a link doesn’t name a flow. Reordering the flows is how the operator changes the default.
- **No circles.** Flows can contain other flows, but never in a loop. If A contains B, B can’t contain A, directly or through other flows.
- **What guests see.** An item shows only while it’s **bookable online**: the offering is `active`, its tour type is `published` and its yacht is `active`. A nested flow shows only if it leads to at least one bookable item. Hidden blocks stay in the flow and reappear when they become bookable again.
- **Embed links.** The console generates links to the booking page on the operator’s host:

| Target | Link the console generates |
| --- | --- |
| A flow | `https://kokomoyachts.aquasync.app/book?flow=1105855` |
| An item | `https://kokomoyachts.aquasync.app/book?experience={tour_type_id}&yacht={yacht_id}` |
| One departure | `…/book?experience=…&yacht=…&departure={availability_id}` |

Optional parameters (the widget handles these, not the backend): `view=grid|calendar`, `details=0`, `start=calendar`, `lang=es|fr|de`, `embed=1`.

---

## 3. Data model

Two tables, following `addons/01_schema.sql`.

```sql
-- Booking flows — how a tenant groups its offerings for guests online.
--
--   booking_flows        one row per flow; position 0 is the default
--   booking_flow_blocks  what a flow shows, in order: an offering, another flow,
--                        or a link out to the operator's own website
--
-- No status column: a flow either exists or it doesn't. Nothing is sold "on" a
-- flow — bookings point at offerings and departures — so deleting one loses
-- nothing but the grouping.

CREATE TABLE IF NOT EXISTS booking_flows (
    id                CHAR(36)      NOT NULL,
    company_id        CHAR(36)      NOT NULL,
    --  The short id used in public links (?flow=1105855) and in the console's
    --  ID column. Per company and never reused: the next is the highest + 1,
    --  and a company's first is 1000001. A short number keeps QR codes small.
    number            INT UNSIGNED  NOT NULL,
    name              VARCHAR(80)   NOT NULL,
    --  Guests can search the flow's trips by date.
    include_calendar  TINYINT(1)    NOT NULL DEFAULT 1,
    --  One line shown above the flow's items. NULL = none.
    banner            VARCHAR(140)      NULL,
    --  0 is the default flow. Rewritten in full by PUT .../booking-flows/order.
    position          INT           NOT NULL DEFAULT 0,
    created_at        DATETIME      NOT NULL,
    updated_at        DATETIME      NOT NULL,

    PRIMARY KEY (id),
    UNIQUE KEY uq_booking_flows_company_number (company_id, number),
    --  The default collation is case-insensitive, so "Sunset" and "sunset" collide.
    UNIQUE KEY uq_booking_flows_company_name (company_id, name),
    KEY idx_booking_flows_company_position (company_id, position)
);

CREATE TABLE IF NOT EXISTS booking_flow_blocks (
    id                CHAR(36)      NOT NULL,
    company_id        CHAR(36)      NOT NULL,
    flow_id           CHAR(36)      NOT NULL,
    position          INT           NOT NULL DEFAULT 0,
    --  'item' | 'flow' | 'link'. Exactly one of the three groups below is set.
    block_type        VARCHAR(8)    NOT NULL,
    offering_id       CHAR(36)          NULL,   -- block_type = 'item'
    nested_flow_id    CHAR(36)          NULL,   -- block_type = 'flow'
    link_title        VARCHAR(80)       NULL,   -- block_type = 'link'
    link_url          VARCHAR(2048)     NULL,   -- block_type = 'link'
    created_at        DATETIME      NOT NULL,

    PRIMARY KEY (id),
    --  An item or a nested flow appears at most once in a flow.
    UNIQUE KEY uq_flow_blocks_offering (flow_id, offering_id),
    UNIQUE KEY uq_flow_blocks_nested (flow_id, nested_flow_id),
    KEY idx_flow_blocks_flow_position (flow_id, position),
    KEY idx_flow_blocks_company_offering (company_id, offering_id),
    KEY idx_flow_blocks_company_nested (company_id, nested_flow_id),
    CONSTRAINT fk_flow_blocks_flow FOREIGN KEY (flow_id) REFERENCES booking_flows (id) ON DELETE CASCADE
);
```

The unique keys work because MySQL allows any number of NULLs in a unique index. Link blocks leave both `offering_id` and `nested_flow_id` NULL.

---

## 4. Admin endpoints — `/v2/admin/booking-flows`

Same conventions as the rest of `/v2/admin`. `X-Company-Id` is required. `X-Actor-Id` is sent on every write, for the audit trail. Errors use the existing problem shape: `{"detail": {"status", "code", "detail", …extra}}`.

| # | Method & path | What it does |
| --- | --- | --- |
| 4.1 | `GET /v2/admin/booking-flows` | Every flow, in order, each with its blocks |
| 4.2 | `GET /v2/admin/booking-flows/{flow_id}` | One flow with its blocks |
| 4.3 | `POST /v2/admin/booking-flows` | Create a flow, added at the end with no blocks |
| 4.4 | `PATCH /v2/admin/booking-flows/{flow_id}` | Change the name, the calendar setting or the banner |
| 4.5 | `DELETE /v2/admin/booking-flows/{flow_id}` | Delete a flow |
| 4.6 | `PUT /v2/admin/booking-flows/order` | Reorder all flows. The first becomes the default. |
| 4.7 | `POST /v2/admin/booking-flows/{flow_id}/blocks` | Add items, a flow page, or a link |
| 4.8 | `DELETE /v2/admin/booking-flows/{flow_id}/blocks/{block_id}` | Remove one block |
| 4.9 | `PUT /v2/admin/booking-flows/{flow_id}/blocks/order` | Reorder a flow’s blocks |

`{flow_id}` is the UUID. Public links use `number` (§5).

### 4.1 / 4.2 The flow shape

The list includes each flow’s blocks. Flows are small, and the console needs the blocks to draw its list (“# Blocks”, “Bookable items”) and to check for circles.

```json
{
  "booking_flows": [
    {
      "id": "8f0c2c1e-2b7a-4c39-9d1e-5b8b2d1f0a11",
      "company_id": "be-co-kokomo",
      "number": 1105855,
      "name": "Default booking flow",
      "include_calendar": true,
      "banner": null,
      "position": 0,
      "is_default": true,
      "created_at": "2026-11-13T10:15:00+00:00",
      "updated_at": "2026-11-13T10:15:00+00:00",
      "blocks": [
        { "id": "…", "position": 0, "block_type": "item", "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f" },
        { "id": "…", "position": 1, "block_type": "flow", "nested_flow_id": "…", "nested_flow_number": 1136590, "nested_flow_name": "Half day" },
        { "id": "…", "position": 2, "block_type": "link", "link_title": "Private event inquiries", "link_url": "https://kokomoyachts.example/private-events" }
      ]
    }
  ]
}
```

Item blocks return only the `offering_id`. The console already has every offering loaded and works out the rest itself.

### 4.3 Create

```json
POST /v2/admin/booking-flows
{ "name": "Weekend specials", "include_calendar": true }
```

Returns `201` with the flow (shape as in 4.1, `blocks: []`). The server assigns `number` and puts the new flow last (`position` = the current count).

### 4.4 Update

```json
PATCH /v2/admin/booking-flows/{flow_id}
{ "name": "Weekend escapes", "include_calendar": false, "banner": "Two hours of sun, every Saturday" }
```

All fields are optional. **An empty `banner` (`""`) clears it.** The rest of the API skips nulls on PATCH, so an empty string is the only way to take text away. Returns `200` with the flow.

### 4.5 Delete

Deletes the flow and its blocks. Any **other** flow that contained it as a page loses that block in the same transaction:

```json
{ "deleted": "8f0c2c1e-…", "unlinked_from": [ { "id": "…", "number": 1220332, "name": "By trip length" } ] }
```

The console uses `unlinked_from` to tell the operator which flows changed. Deleting the **only** flow is refused, because online booking needs a default: `409`, `reason_code: "LAST_FLOW"`. If the default is deleted, the next flow becomes the default and `position` is renumbered from 0.

### 4.6 Reorder flows

```json
PUT /v2/admin/booking-flows/order
{ "flow_ids": ["…", "…", "…"] }
```

The list must contain exactly the company’s flows, each once. Otherwise `400 VALIDATION_FAILED`. Rewrites `position` 0…n and returns the full list as in 4.1.

### 4.7 Add blocks

One endpoint with a typed body. New blocks go at the end of the flow. Returns `200` with the flow, plus `added` and `skipped` when items were added.

```json
{ "block_type": "item", "offering_ids": ["23dcb94d-…", "7a1e…"] }
{ "block_type": "flow", "nested_flow_id": "…" }
{ "block_type": "link", "link_title": "Gift cards", "link_url": "https://kokomoyachts.example/gifts" }
```

- **Items:** each offering must belong to the company and must not be archived. An offering already in the flow is skipped rather than added twice, and the response says so (`"added": 1, "skipped": 1`). If every offering in the request is already in the flow, the call fails with `409 DUPLICATE_BLOCK`. Draft offerings may be added; guests won’t see them until they’re bookable (§2).
- **Flow page:** refused when it is the flow itself (`400`), when it’s already in the flow (`409 DUPLICATE_BLOCK`), or when the nested flow already leads back to this one (`409 FLOW_CYCLE`). To check for a circle, follow `flow` blocks from the nested flow and see whether you reach this flow. Flows are small, so a plain depth-first search is fine.
- **Link:** title required, up to 80 characters. The URL must be absolute `http` or `https`, up to 2048 characters.

### 4.8 Remove a block

Returns `200` with the flow. Removing a block never changes the item or flow it pointed at.

### 4.9 Reorder blocks

```json
PUT /v2/admin/booking-flows/{flow_id}/blocks/order
{ "block_ids": ["…", "…"] }
```

The list must contain exactly the flow’s current blocks, each once. Otherwise `400 VALIDATION_FAILED`.

### 4.10 Validation and errors

| Rule | Status | `code` | `reason_code` (extra) |
| --- | --- | --- | --- |
| Name empty or over 80 characters | 400 | `VALIDATION_FAILED` | — |
| Name already used by another flow in the company | 409 | `CATALOG_CONFLICT` | `NAME_TAKEN` |
| Banner over 140 characters | 400 | `VALIDATION_FAILED` | — |
| Flow, block or offering not in this company | 404 | `NOT_FOUND` | — |
| Offering is archived | 409 | `CATALOG_CONFLICT` | `OFFERING_ARCHIVED` |
| Item or flow already in this flow | 409 | `CATALOG_CONFLICT` | `DUPLICATE_BLOCK` |
| Nested flow leads back here | 409 | `CATALOG_CONFLICT` | `FLOW_CYCLE` (+ `path`: the flow names around the circle) |
| Deleting the only flow | 409 | `CATALOG_CONFLICT` | `LAST_FLOW` |
| Link title or URL invalid | 400 | `VALIDATION_FAILED` | — |
| Order list not exactly the current set | 400 | `VALIDATION_FAILED` | — |

The console checks every one of these itself before sending, and shows the API’s `detail` sentence if the server still refuses.

---

## 5. Public read — `/v2/catalog/booking-flows`

The booking page (`/book`) and every embed read a flow through this endpoint. It returns only what guests should see, ready to draw.

| Method & path | Returns |
| --- | --- |
| `GET /v2/catalog/booking-flows/default` | The default flow |
| `GET /v2/catalog/booking-flows/{number}` | That flow, by the short number used in links |

```json
{
  "number": 1105855,
  "name": "Default booking flow",
  "include_calendar": true,
  "banner": null,
  "blocks": [
    {
      "block_type": "item",
      "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
      "yacht_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",
      "tour_type_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",
      "title": "Private Half-Day Charter aboard Wanderlust",
      "description": "The whole yacht for four hours…",
      "tour_type_name": "Private Half-Day Charter",
      "yacht_name": "Wanderlust",
      "duration_minutes": 240,
      "charter_mode": "exclusive",
      "capacity_max_guests": 12,
      "from_price_cents": 170000,
      "currency": "usd",
      "price_basis": "per_charter",
      "photo": { "kind": "yacht", "media_id": "…" }
    },
    { "block_type": "flow", "number": 1136590, "name": "Half day" },
    { "block_type": "link", "link_title": "Private event inquiries", "link_url": "https://kokomoyachts.example/private-events" }
  ]
}
```

Rules:

- **Item blocks** appear only while the offering is bookable online (§2). `title` is the offering’s `headline`, or “{tour type} on {yacht}” when it has none. The item fields are the ones §7 asks for on the public offering read; reuse that code rather than building them twice.
- **Flow blocks** appear only if the nested flow leads, through any depth, to at least one bookable item. Otherwise the guest would land on an empty page.
- **Link blocks** always appear.
- **Unknown number → `404 NOT_FOUND`.** The widget then loads `/default`. Embed code already on a website keeps working after its flow is deleted.
- **No flows at all → `/default` returns `404`.** The widget falls back to what it does today: every online item.

**Departures** need nothing new. A departure embed reads the existing `GET /v2/availabilities/{availability_id}`.

---

## 6. Knowing the company on a public page — blocks embeds going live

Today the tenant comes only from the `X-Company-Id` header (`routes/deps.py: get_company_id`). Its docstring says this is temporary until the App Key / tenant module lands. The console’s booking widget currently gets the company id from its build configuration, which only works for one tenant.

On a real website the guest’s browser loads `https://kokomoyachts.aquasync.app/book?flow=…` (or the operator’s own verified domain). Nothing in that request names the company except the **host**. The generated embed code deliberately contains no company id or key.

**Ask: resolve the tenant from the booking host.**

- `{subdomain}.aquasync.app`, or a verified custom domain, maps to one company.
- The simplest shape is one public endpoint the booking page calls first:

```json
GET /v2/public/tenant?host=kokomoyachts.aquasync.app
{
  "company_id": "be-co-kokomo",
  "name": "KokomoYachts",
  "timezone": "America/New_York",
  "currency": "usd",
  "branding": { "primary": "#1f4fbf", "logo_media_id": null, "button_style": "pill" }
}
```

  It could instead be resolved server-side from the `Host` header, in the same single place `get_company_id` already is.
- This needs the backend to store each company’s **subdomain and custom domain** (with its verification status) and its **branding**. All three are console-only today (Settings → Domain & email, Branding). They come with this ask.

The alternative is a **publishable key** in the embed code (`data-key="pk_live_…"`). The console can generate it, but every code already pasted on a website would have to change, and a key gives the booking page no branding to draw with. We recommend resolving from the host. **Please confirm which before building the App Key module**, because it decides what the embed code looks like.

---

## 7. Items — gaps in the offering reads

`GET /v2/catalog/offerings` today returns the headline, duration, capacity, charter mode and statuses. An item card on a website also needs:

| Field | Where | Why | Rule |
| --- | --- | --- | --- |
| `from_price_cents`, `currency`, `price_basis` | public offering list and get, and §5 | “From $1,700 per charter” on every card | The lowest price from the rate cards in force today for this offering. It must never be lower than checkout would charge for the cheapest departure. `null` when there’s no rate; the card then shows no price. |
| `photo` (`kind` + `media_id`) | public offering list and get, and §5 | The card photo | The yacht’s hero photo, else the tour type’s hero. Served by the existing `/v2/yacht-media/{id}/file` and `/v2/tour-type-media/{id}/file`. |
| `description` (TEXT) | offerings table; admin POST/PATCH/GET; public reads | The item’s description in the popup | Optional. Empty means the tour type’s description is used. Today the console hides this field when connected (`offeringExtras`). |
| `bookable_online` (boolean) | admin offering list and get | Lets the console say “Not bookable online · Azure is in maintenance” without a second copy of the rule | offering `active`, tour type `published`, yacht `active` |

Nice to have: an offering’s own photos (`/v2/admin/offerings/{id}/media`, the same shape as tour-type media), to give an item a better photo than the yacht’s.

---

## 8. Changes to existing behaviour

- **`DELETE /v2/admin/offerings/{id}`** (draft offerings nothing uses): also delete any item blocks that name the offering, in the same transaction, and return them so the console can tell the operator. Being in a flow must **not** be a reason to refuse the delete.

  ```json
  { "deleted": "…", "removed_from_flows": [ { "id": "…", "number": 1105855, "name": "Default booking flow" } ] }
  ```

- **Archiving an offering, or retiring its yacht or tour type:** blocks stay in their flows. The public read hides them (§5).

---

## 9. What the console will call

The console’s flow actions (`src/api/flows.js`) already match these endpoints one-to-one, so moving them onto the API is the same small change as every other module.

| Console action | Endpoint |
| --- | --- |
| Load the Booking flows screen | `GET /v2/admin/booking-flows` |
| New flow | `POST /v2/admin/booking-flows` |
| Page settings: name, calendar, banner | `PATCH /v2/admin/booking-flows/{id}` |
| Delete flow | `DELETE /v2/admin/booking-flows/{id}` |
| Drag a flow / arrows (changes the default) | `PUT /v2/admin/booking-flows/order` |
| Add → Items / Flow page / External link | `POST /v2/admin/booking-flows/{id}/blocks` |
| Remove a block | `DELETE /v2/admin/booking-flows/{id}/blocks/{block_id}` |
| Reorder blocks | `PUT /v2/admin/booking-flows/{id}/blocks/order` |
| Delete a draft item | `DELETE /v2/admin/offerings/{id}` (§8) |
| Booking page / embeds | `GET /v2/catalog/booking-flows/default` and `/{number}`, `GET /v2/public/tenant` |

---

## 10. Test scenarios

1. Create “Weekend specials”. It gets the next `number`, is last in the list and has no blocks.
2. Create a second flow called “weekend specials” → `409 NAME_TAKEN`.
3. Add two offerings → `added: 2`. Add one of them again plus a new one → `added: 1, skipped: 1`. Add just the duplicate → `409 DUPLICATE_BLOCK`.
4. Add an archived offering → `409 OFFERING_ARCHIVED`.
5. Add flow B to flow A, then try to add A to B → `409 FLOW_CYCLE` with `path`. Add A to itself → `400`.
6. Add a link with `link_url: "kokomoyachts.example/gifts"` → `400`. With `https://…` → added.
7. Reorder blocks with one id missing → `400`. With the full set → saved in that order.
8. Reorder flows so another flow is first → it becomes the default, and `GET /v2/catalog/booking-flows/default` returns it.
9. PATCH `banner: ""` clears the banner.
10. Delete a flow that two other flows contain → both lose the block, and `unlinked_from` names them. Delete the only flow → `409 LAST_FLOW`.
11. Public read of a flow whose items include a draft offering and an offering on a yacht that isn’t `active` → neither appears. A nested flow whose items are all hidden doesn’t appear either.
12. Public read of an unknown number → `404`.
13. Delete a draft offering that is in two flows → `200`, the blocks are gone, and `removed_from_flows` lists both flows.
14. Every write without `X-Company-Id` → `401`. A flow from another company → `404`.

---

## 11. Open questions

1. **Short numbers vs UUIDs in links.** We recommend the short `number` (§3) because it keeps QR codes small and links readable. UUIDs would also work if you prefer them, and the console can switch.
2. **Tenant from host vs a publishable key** (§6). This decides what the embed code looks like, so we need an answer before the App Key module is built.
3. **Language.** `lang=es` changes the widget’s wording. Should the confirmation emails follow it too? That would be a notifications change, and can come later.
4. **Reporting.** Should a booking record which flow or embed it came from (for example `booking_flow_id` on the booking, alongside its source) so Reports can show which buttons sell? Not needed for the first version.

## Out of scope for the backend (frontend work)

Reading `flow`, `view`, `details`, `start`, `lang` and `departure` in the booking widget, the new `embed.js` attributes, the WordPress plugin behind `[aquasync_booking …]`, and generating the code, styles and QR codes.
