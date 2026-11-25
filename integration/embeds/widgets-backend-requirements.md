# Booking Widgets — Requirements & Questions for the Backend

Project: AquaSync Booking Engine
Module: Online booking — booking widgets (book button, item grid, calendar) and the guest's checkout
Written by: the frontend, 2026-11-16, against backend `main` at `c0f984c` (7f00e6c "booking-widget")
Status: for review. The answers in §6 decide the shape of Phase 4 (§2).
Earlier doc: [backend-requirements.md](backend-requirements.md) (booking flows, 2026-11-13). §5 says what is left of it.

> **Update, 2026-11-22: answered by the backend's Steps 1–2**
> ([reports-and-widget-backend.md](reports-and-widget-backend.md) Part I, and the
> handoff PDF beside it), and in the console since batch 10
> ([../PENDING.md](../PENDING.md)).
>
> - **Built:**
>   - R1 place order: on hold, all or none, idempotent, no payment.
>   - R2 order status: derived, plus the guest's page by token and a lost-link request.
>   - R3 agreements at checkout: ticked ones born signed.
>   - R4 answers on the booking.
>   - R5 source and widget on bookings.
>   - R9 basic widget stats.
>   - C1 quote `source`/`widget_id`/`purpose`, staff offers by default.
>   - C2 cleanup worker.
>   - C3 rate limits.
>   - C4 `GET /book/{key}` with `frame-ancestors`.
>   - C5 complimentary quotes, for an allow-list of staff.
>   - C6 conversion stamps.
>   - C8 migration order.
>   - C10 exclusive-only selling.
>   - Q2: bookings stay on hold.
>   - Q3: all or none.
>   - Q4: matched by email.
>   - Q7: the API can serve the page.
>   - Q8.
>   - Q12: consent copied to the customer, cart details scrubbed after 30 days.
>   - Q13: `scripts/seed_test_company`.
> - **Built but off:** R6 guest emails (`GUEST_EMAILS_ENABLED`, waits on SES).
> - **Still open:**
>   - Q1 / payment: no provider, so R7 balance payment isn't built.
>   - R8 self-service cancel and pay.
>   - Q5 / unpaid holds: they never lapse.
>   - Q6 flows.
>   - Q9 (b): comps still need a payment review.
>   - Q11 child pricing.
>   - Language per widget.
>
> The backend's code wasn't committed when this was written.

---

## 1. Where things stand

The console uses all three phases ([../apis/embedds/](../apis/embedds/)):

| Phase | What the console does with it |
| --- | --- |
| 1. Widgets | Widget list and editor (type, items, start region, display, children, category names, booking questions, branding, allowed websites). Publish, disable, delete. Embed code in five formats (JavaScript, HTML, link, WordPress shortcode, QR). Live preview. Region photos. |
| 2. Booking | The guest journey at `/book/{public_key}`: region → category → yacht → calendar → departure → guests, extras, pickup and discount code, with a live quote. |
| 3. Cart | Several trips in one cart (add, change, re-price, remove). The guest's details and the widget's questions. The checkout check, showing `ready` or each problem with a button to fix it. |

On the operator's own site, `embed.js` reads `GET /v2/public/widgets/{key}` and draws the button (opens a popup) or the inline grid or calendar.

**The guest gets as far as "Ready to book". Nothing is held, booked or paid.** That is Phase 4 (§2), and it is what stops a widget from taking a real booking.

### Two console changes that c0f984c required (for your information)

- **Staff bookings now quote first.** `POST /v2/bookings` refuses a booking without `quote_id` (`QUOTE_REQUIRED`) or with `price_lines`. New booking in the console now:
  1. calls `POST /v2/quotes` for the customer, with `valid_for_hours: 1` and notes tagged `[console-booking]`;
  2. books against that quote, sending the quote's own `deposit_due_cents` and `currency`.

  A complimentary trip is booked at the quoted price, then repriced to zero with `PUT /v2/bookings/{id}/price-lines` (see C5).
- **Confirming records a payment review.** `POST /bookings/{id}/status` → `confirmed` needs a payment check (`PAYMENT_CHECK_REQUIRED`, since 7c34535), and the console wasn't recording one.
  - "Confirm now" records `payment_pending`.
  - A comp records `payment_received`.
  - The Confirm dialog for a booking on hold asks the staff member which of the three applies. See Q9.

Both changes were tested against a stand-in that follows c0f984c's code, and one that follows 7c34535. They haven't run against a live database yet, because our local backend is still at 7c34535.

---

## 2. Pending phases

### Phase 4: checkout (hold, book, pay). Required to go live.

#### R1. Place the order

One call turns a ready cart into bookings, for example `POST /v2/public/widgets/{key}/cart/order` (the name is up to you). It takes `X-Cart-Token` and `Idempotency-Key`, and in one go:

1. Runs the checkout check again. If the cart isn't ready, it refuses (409, for example `CART_NOT_READY`) with the same `problems` list, so the widget can show the same fix buttons.
2. Holds every item's departure against its quote. All or nothing: if one can't be held, it releases the others and names the item (Q3).
3. Finds or creates the customer from the cart's details (Q4).
4. Starts the payment for the amount due now, and returns what the browser needs to complete it (Q1).
5. When the payment succeeds:
   - creates one booking per item from its hold (`hold_token`, `quote_id`, `agreements`, pickup, answers), with `source: "widget"` and the widget's id;
   - records the payment on the ledger;
   - marks the cart `converted`, after which its token can't change it.
6. Answers with:
   - each booking: reference, status, total, amount paid, balance and its due date;
   - the documents still to sign, with their `sign_url`.

A retry with the same `Idempotency-Key` returns the same answer. It must never make a second booking or a second charge.

The holds must outlast the payment (`DEFAULT_HOLD_MINUTES` is 15; Q5). If the payment fails or is abandoned, the holds are released and the cart goes back to `ready`.

#### R2. Order status

`GET /v2/public/widgets/{key}/cart/order`, with the cart token, returns `pending_payment`, `paid`, `failed` or `expired`, plus the bookings once they exist. The widget polls it after the payment step, in case the page closes before the answer arrives, and after a provider redirect if there is one.

#### R3. Agreements to accept before paying

`POST /v2/bookings` takes `agreements`: the template ids the customer accepted at checkout. To send them, the widget has to show them first. It needs a public read of the documents each cart item requires at checkout: template id, title, and the text or a link. They could be listed per item on the checkout check. Without this, every online booking waits on signatures after it's made.

#### R4. Answers to the widget's questions, on the booking

The cart keeps the guest's answers (`booking_answers`). They need to reach the booking and come back in `GET /v2/bookings/{id}` (for example `answers: [{ "question": "…", "answer": "…" }]`), so staff see them on the booking page.

#### R5. Where a booking came from

Bookings made by a widget need `source: "widget"` and the widget id, returned on `GET /v2/bookings/{id}` and filterable on `GET /v2/bookings`. The console can then show the source on a booking and count bookings per widget.

### Phase 5: after the booking. Can follow Phase 4.

| # | Feature | What we'd need |
| --- | --- | --- |
| R6 | Guest confirmation email | Booking references, what was paid, the balance and its due date, and signing links. The office keeps its existing `BOOKING_CREATED` email, which should name the widget the booking came from. |
| R7 | Balance payment | A link in the email or on the guest portal to pay the balance by its due date, using the same payment route as R1. |
| R8 | Guest manage link | View, sign documents and cancel under the booking's terms (the refund quote already exists). The console has a guest portal that can host it. |
| R9 | Widget statistics | Per widget and day: views, journeys started, carts, orders and revenue. The Book buttons & embeds screen would show them. |

---

## 3. Changes to what has shipped

### C1. Tag quotes by origin (needed now)

Every widget quote is a row in `quotes`, one per change to the guest's selection, with no customer. `GET /v2/quotes` returns them all, which would fill the console's Quotes list and its quote-conversion figures.

The console now leaves out quotes whose notes contain `[widget-guests` or `[console-booking]`. That depends on note text, and the console still pages through every row to do it.

**Asked:**
- a `source` on quotes (`staff` or `widget`) and the `widget_id`;
- a filter on `GET /v2/quotes` (for example `?source=staff`), or widget quotes left out by default;
- a way to mark a staff quote that only prices a booking being made, as opposed to an offer sent to a customer (Q8).

### C2. Clear out old widget quotes

Widget quotes that expired without going into a cart can be deleted after a few days. Carts already lapse after a week (`WIDGET_CART_MAX_HOURS`).

### C3. Limit public writes

`POST …/quote`, `POST …/cart`, `POST …/cart/items` and `PUT …/cart/customer` need nothing but the public key, which is in every page's source. Nothing limits how often they're called, and every quote is a stored row.

**Asked:** a rate limit per IP and key: 429 with `Retry-After`. The widget will tell the guest to wait a moment.

### C4. Enforce "allowed websites" where it counts

`frame_ancestors` comes back in the widget config, but it only protects anything as a `Content-Security-Policy: frame-ancestors` header on the page at `/book/{key}`. That page is the frontend's static build, so the hosting can't set a different header per widget without help.

Until it can, the page refuses to show inside a website that isn't on the list (it checks `document.referrer` and `ancestorOrigins`). A determined site can get around that. See Q7.

### C5. Comps in the quote

A complimentary staff booking takes two writes today: book at the quoted price, then reprice to zero. If the second write fails, the booking stays on hold at the full price and the console warns the staff member.

**Asked:** `POST /v2/quotes` to accept a `complimentary_reason` (staff only). It would add a `credit` line for the whole price and a zero deposit. A comp is then quoted and booked in one write, and the quote shows that it's free.

### C6. Mark a quote converted

`quotes.converted_at` and `quotes.booking_id` stay empty when a booking is made from a quote. The console works out "accepted" from the booking's `quote_id`, which only works for bookings it has loaded.

**Asked:** set both when `POST /v2/bookings` books against a quote, including the new quote when it re-quotes.

### C7. The phase 3 doc

`PUT /cart/customer` answers with the whole cart, but the doc shows only the customer. The widget reads either; please correct the doc.

### C8. Migrations for c0f984c

We plan to apply these, in this order:

1. `widgets/01_schema.sql`
2. `widgets/02_cart.sql`
3. `addons/02_equipment.sql`

The third is needed because without `booking_add_ons`, `_save_add_ons` fails for any booking with extras. Is this the full list, and the right order?

### C9. Still to test on your side

The console calls all of these, but so far only against our stand-in:

- **Phase 1 (listed as untested):** admin list and get, delete, disable, public media and region media.
- **Phase 3:** add, update, refresh and remove item, plus every checkout problem code (`QUOTE_EXPIRED`, `PRICE_CHANGED`, `SOLD_OUT`, `OFFERING_UNAVAILABLE`, `CUSTOMER_DETAILS_REQUIRED`, `ANSWERS_REQUIRED`) against MySQL.

### C10. The exclusive-yacht rule

The phase 2 notes say the global exclusive-yacht rule isn't implemented. Until it is, can a widget's calendar show a departure as open when the same yacht is already booked exclusively through another offering? When is it planned?

---

## 4. Features the prototype has that widgets don't

| Feature | Today | Asked |
| --- | --- | --- |
| Booking flows | Sample data only in the console | Q6 |
| A child price | A child pays as an adult and counts as one for capacity | Q11 |
| Language per widget | None | `settings.language` (for example `en`, `es`) in the public config. The widget translates its own text; offering names and descriptions stay as entered. Low priority. |
| Link to one departure | The journey starts at the region | None. The frontend can do this with today's endpoints. |

---

## 5. Booking flows: what's left of the 2026-11-13 doc

Widgets covered three things that doc asked for:

- the public offering details (from-price, photo, description);
- finding the company on a public page (the public key replaces the booking host);
- the embed code.

Flows themselves are not built: tables, endpoints, nesting and the default flow. A widget's chosen offerings do the same job as a flow's items, which is why Q6 asks whether flows are still needed.

---

## 6. Questions

Each has our suggestion, so a short "agree" or a correction is enough.

| # | Question | Our suggestion |
| --- | --- | --- |
| Q1 | **Payment provider.** The backend has a payment ledger but no provider. Which provider takes online payments, and whose account is it: each operator's own, or one platform account? | Stripe, with each operator connected through Stripe Connect. The backend creates the PaymentIntent for the amount due now and confirms the order from Stripe's webhook. The widget shows Stripe's Payment Element. |
| Q2 | **Status of an online booking.** At checkout the confirm gates (captain, documents before confirmation, payment review) usually aren't met. Is an online booking confirmed straight away, or on hold until the office confirms? | On hold, with the online payment counting as the payment review. The guest sees "Booking received, we'll confirm by email". The office confirms from the console as it does today. |
| Q3 | **Several trips in one cart.** One payment for all, and all-or-nothing holds? | Yes to both. If one trip can't be held, nothing is charged and the cart shows which trip to change. |
| Q4 | **The customer record.** Create a new one per order, or match an existing customer by email? | Match by email within the company, ignoring case. Fill in a missing phone, but never overwrite the name or a phone already on file. |
| Q5 | **Hold length during payment.** Is 15 minutes right? | 15 minutes, extended once when the payment starts. |
| Q6 | **Booking flows.** Build them as the 2026-11-13 doc describes, or let widgets replace them? | Let widgets replace them. The console would turn the Booking flows screen into "make a widget from these items" or remove it. This needs the product owner's agreement. |
| Q7 | **Hosting `/book/{key}`.** Who serves the booking page in production, and can it send each widget's `frame-ancestors` header? The booking site also has to pass `/v2/public/` through to the API on its own origin. | Serve the page shell from a small backend route or edge function that reads the widget's `frame_ancestors` and sets the header. Until then, rely on the page's own check. |
| Q8 | **Where a quote came from (C1).** | Add `source` (`staff` or `widget`), `widget_id`, and `purpose` (`offer` or `booking`). `GET /v2/quotes` lists staff offers unless asked for more. |
| Q9 | **Payment reviews.** (a) Is it right for "Confirm now" to record `payment_pending` automatically? The form tells the staff member the deposit stays due. (b) A free (comp) booking: is it exempt from the gate, or should it record `payment_received` as the console does now, noting "Complimentary: nothing to pay"? (c) After an online payment, does the order record the review itself? | (a) Yes. (b) Exempt bookings whose total is zero. (c) Yes: `payment_received` or `partially_paid`, recorded by "online checkout". |
| Q10 | **Comps in the quote (C5).** Can `POST /v2/quotes` take a comp reason? | Yes, for staff calls only, never from the public widget routes. |
| Q11 | **Children.** Will rate cards get a child price, or do children always pay as adults? | Keep the adult price for now. A child price can come with a later pricing phase, since the widget already sends adults and children separately. |
| Q12 | **The guest's details after checkout.** Where do `marketing_consent` and the cart's details go once the order is placed, and are they erased with the customer? | Copy the consent and its time to the customer record. Delete the cart's own copy 30 days after the order. |
| Q13 | **A test company.** Can we have one, with a published widget, departures and rate cards? That would let us run the console's checks against the real backend without touching Kokomo's data. | A seed script for a company such as `be-co-test`. |

---

## Out of scope for the backend

The frontend builds these: the embed code and `embed.js`, QR codes, previews, the journey screens, and a WordPress plugin. The console's shortcode `[aquasync_widget key="…"]` assumes a plugin that doesn't exist yet; until we build one, the screen tells operators to paste the JavaScript instead.
