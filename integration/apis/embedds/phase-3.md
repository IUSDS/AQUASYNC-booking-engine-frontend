## **Phase 3 Overview**

Phase 3 connects the pricing and quotation functionality from Phase 2 to a customer-facing shopping cart and checkout process.

In Phase 2, customers can:

* Select a yacht charter.  
* Choose a departure date and time.  
* Enter the number of guests.  
* Select available add-ons.  
* Receive a calculated quotation.  
* View the full price, taxes, fees, deposit and remaining balance.

In Phase 3, customers can:

* Add the quotation to a shopping cart.  
* Retrieve their existing cart.  
* Add multiple yacht charters.  
* Change a charter's selections.  
* Refresh expired or changed quotations.  
* Remove charters from the cart.  
* Enter customer contact details.  
* Validate the complete cart before moving to the next booking stage.

**Important:** Phase 3 does not collect payments, reserve yachts, create booking holds or confirm bookings.

The payment amounts are displayed using the pricing information calculated in Phase 2\.

---

## **2\. Testing Configuration**

| Configuration | Value |
| ----- | ----- |
| API Base URL | `http://127.0.0.1:8000` |
| Company | `be-co-kokomo` |
| Widget | Kokomo Wanderlust Booking Widget |
| Public Key | `wgt_xc-58N7gSqa3zJ1RbGC10Ht5` |
| Offering | Private Half-Day Charter aboard Wanderlust |
| Offering ID | `23dcb94d-c041-4c18-beb4-08fc30c2875f` |
| Departure ID | `fe5d8b13-77fe-4bf1-885a-c610d87a251f` |
| Original Quote ID | `928b98b5-215b-4347-b424-8e0f0d28fe2f` |
| Cart Item ID | `55769925-e51c-4235-afab-a9a0e67098f7` |
| Charter Date | January 23, 2027 |
| Departure Time | 9:00 AM, America/New\_York |
| Guests | 2 adults |
| Currency | USD |

### **Authentication**

Phase 3 uses the published widget's public key and a cart-specific token.

The initial Create Cart API generates a private `cart_token`. Subsequent cart endpoints require that token through the following header:

`X-Cart-Token: YOUR_CART_TOKEN`

The cart token identifies the customer's cart. It should be stored securely by the frontend and never exposed in logs or public documentation.

For security, the actual test token has been redacted from this document.

---

# **3\. Phase 3 API Endpoints**

## **API 1 — Create Shopping Cart**

**Testing Status: PASSED**

### **Endpoint**

`POST /v2/public/widgets/{public_key}/cart`

### **Purpose**

Creates a new shopping cart for a customer.

The customer can start an empty cart or provide an existing Phase 2 quote ID to add their selected yacht charter immediately.

When a valid quote ID is supplied, the backend:

1. Verifies that the quotation belongs to the widget and remains valid.  
2. Creates the shopping cart.  
3. Adds the selected charter as the first cart item.  
4. Copies the quotation's pricing and booking details into the cart representation.  
5. Generates a private cart token.  
6. Calculates the cart's total price and payment breakdown.

### **cURL Request — Tested**

```sh
curl -X POST \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart" \
  -H "accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
    "quote_id": "928b98b5-215b-4347-b424-8e0f0d28fe2f"
  }'
```

### **Actual Response — Excerpt**

**HTTP Status:** 201 Created

```json
{
  "status": "open",
  "expires_at": "2026-11-14T11:14:59+00:00",
  "max_items": 10,
  "items": [
    {
      "item_id": "55769925-e51c-4235-afab-a9a0e67098f7",
      "position": 0,
      "offering": {
        "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
        "title": "Private Half-Day Charter aboard Wanderlust",
        "subtitle": "Wanderlust"
      },
      "departure": {
        "departure_id": "fe5d8b13-77fe-4bf1-885a-c610d87a251f",
        "date": "2027-01-23",
        "time": "09:00",
        "duration_minutes": 240,
        "duration_label": "4 hours"
      },
      "guests": {
        "adults": 2,
        "children": 0,
        "party_size": 2
      },
      "quote": {
        "quote_id": "928b98b5-215b-4347-b424-8e0f0d28fe2f",
        "status": "active",
        "is_expired": false
      }
    }
  ],
  "totals": {
    "currency": "usd",
    "item_count": 1,
    "guest_count": 2,
    "breakdown": {
      "base_cents": 250000,
      "add_ons_cents": 0,
      "fees_cents": 1500,
      "subtotal_cents": 251500,
      "discounts_cents": 0,
      "gratuity_cents": 0,
      "taxes_cents": 37411,
      "total_cents": 288911
    },
    "payment": {
      "deposit_due_now_cents": 144456,
      "balance_cents": 144455,
      "balance_due_on": "2027-01-16",
      "deposit_refundable": true
    }
  },
  "customer": null,
  "questions": [],
  "cart_token": "[REDACTED]"
}
```

*Response shortened for documentation. The actual response also included yacht information, images, timezone details, individual pricing lines, cancellation-policy tiers and additional quote information.*

### **Explanation of Response**

| Field | Description |
| ----- | ----- |
| `status` | Current cart status |
| `expires_at` | Date and time the cart expires |
| `max_items` | Maximum number of bookings permitted in one cart |
| `item_id` | Unique identifier for the cart item |
| `offering` | Selected yacht charter |
| `departure` | Booking date, time and duration |
| `guests` | Selected number of adults and children |
| `quote` | Original quotation used for pricing |
| `totals` | Complete cart pricing summary |
| `payment` | Deposit and outstanding balance |
| `customer` | Customer details, initially null |
| `cart_token` | Private token for accessing the cart |

### **Verified Result**

The Wanderlust charter was successfully added to the cart.

The cart preserved the original quotation's price and booking information.

**Result: PASSED**

---

## **API 2 — Retrieve Shopping Cart**

**Testing Status: PASSED**

### **Endpoint**

`GET /v2/public/widgets/{public_key}/cart`

### **Purpose**

Retrieves an existing shopping cart using its private cart token.

This API powers the frontend shopping cart page and allows customers to return to their selected bookings without starting the booking process again.

It returns:

* All cart items.  
* Yacht names and descriptions.  
* Departure dates and times.  
* Guest counts.  
* Selected add-ons.  
* Individual charter pricing.  
* Cancellation policies.  
* Combined cart totals.  
* Customer details, if available.

### **cURL Request — Tested**

```sh
curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart" \
  -H "accept: application/json" \
  -H "X-Cart-Token: YOUR_CART_TOKEN"
```

### **Actual Response — Excerpt**

```json
{
  "status": "open",
  "expires_at": "2026-11-14T11:14:59+00:00",
  "max_items": 10,
  "items": [
    {
      "item_id": "55769925-e51c-4235-afab-a9a0e67098f7",
      "position": 0,
      "offering": {
        "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
        "title": "Private Half-Day Charter aboard Wanderlust",
        "subtitle": "Wanderlust"
      },
      "departure": {
        "date": "2027-01-23",
        "time": "09:00",
        "duration_minutes": 240,
        "duration_label": "4 hours"
      },
      "guests": {
        "adults": 2,
        "children": 0,
        "party_size": 2
      }
    }
  ],
  "totals": {
    "currency": "usd",
    "item_count": 1,
    "guest_count": 2,
    "breakdown": {
      "base_cents": 250000,
      "fees_cents": 1500,
      "taxes_cents": 37411,
      "total_cents": 288911
    },
    "payment": {
      "deposit_due_now_cents": 144456,
      "balance_cents": 144455,
      "balance_due_on": "2027-01-16",
      "deposit_refundable": true
    }
  },
  "customer": null,
  "questions": []
}
```

*Response shortened. The actual response contained the complete item and pricing details previously returned by the Create Cart API.*

### **Explanation**

This API does not generate a new quotation or create another cart.

It retrieves the shopping cart belonging to the supplied token.

The returned total was consistent with the original Phase 2 quotation.

### **Verified Result**

| Field | Expected | Actual |
| ----- | ----- | ----- |
| Cart Status | Open | Open |
| Cart Items | 1 | 1 |
| Yacht | Wanderlust | Wanderlust |
| Date | January 23, 2027 | January 23, 2027 |
| Total | \$2,889.11 | \$2,889.11 |
| Deposit | \$1,444.56 | \$1,444.56 |

**Result: PASSED**

---

## **API 3 — Add Another Charter to Cart**

**Testing Status: NOT TESTED**

### **Endpoint**

`POST /v2/public/widgets/{public_key}/cart/items`

### **Purpose**

Adds another yacht charter to an existing shopping cart.

This API enables the **Continue Shopping** functionality.

### **Example**

A customer has already added Wanderlust for January 23, 2027\.

They then decide to book another available charter for January 25, 2027\.

Instead of creating a separate cart, the backend adds the new quotation to the existing cart.

The cart then contains two booking items, with a combined price, deposit and remaining balance.

### **Required Information**

| Parameter | Description |
| ----- | ----- |
| `public_key` | Published widget public key |
| `X-Cart-Token` | Existing private cart token |
| `quote_id` | Valid Phase 2 quotation for the additional charter |
| `Idempotency-Key` | Optional header to protect against duplicate requests |

### **cURL Request**

```sh
curl -X POST \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart/items" \
  -H "accept: application/json" \
  -H "Content-Type: application/json" \
  -H "X-Cart-Token: YOUR_CART_TOKEN" \
  -d '{
    "quote_id": "SECOND_VALID_QUOTE_ID"
  }'
```

**Note:** `SECOND_VALID_QUOTE_ID` must be replaced with a newly generated Phase 2 quotation for a compatible, non-overlapping charter.

### **Expected Response — Illustrative, Not Live-Tested**

```json
{
  "status": "open",
  "items": [
    {
      "item_id": "55769925-e51c-4235-afab-a9a0e67098f7"
    },
    {
      "item_id": "NEW_CART_ITEM_ID"
    }
  ],
  "totals": {
    "item_count": 2
  }
}
```

*This is a simplified illustration of the intended result, not a verified or complete API response. Exact response fields and status code must be confirmed in Swagger.*

### **Expected Functionality**

* The original charter remains in the cart.  
* The additional charter is stored as a second item.  
* Both quotes are checked for validity.  
* The combined total is recalculated.  
* Overlapping bookings on the same yacht are rejected.  
* The same departure cannot be added twice as separate items.  
* A cart cannot exceed its maximum permitted number of items.

### **Testing Result**

Not tested against the live MySQL database.

**Status: PENDING**

---

## **API 4 — Update Cart Item**

**Testing Status: NOT TESTED**

### **Endpoint**

`PUT /v2/public/widgets/{public_key}/cart/items/{item_id}`

### **Purpose**

Updates an existing shopping cart item using a new valid Phase 2 quotation.

This powers the **Change** option in the frontend cart.

Customers may want to change:

* Departure date.  
* Departure time.  
* Number of guests.  
* Add-ons.  
* Pickup location.  
* Other supported booking selections.

Rather than directly modifying the stored price or individual selection fields, the backend accepts a new validated quotation.

### **Example**

Current selection:

* Yacht: Wanderlust  
* Date: January 23, 2027  
* Guests: 2  
* Total: \$2,889.11

The customer changes the number of adults from 2 to 3\.

First, the frontend generates a new quote through the existing Phase 2 Quote API.

The new quote ID is then submitted to this endpoint.

### **cURL Request**

```sh
curl -X PUT \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart/items/55769925-e51c-4235-afab-a9a0e67098f7" \
  -H "accept: application/json" \
  -H "Content-Type: application/json" \
  -H "X-Cart-Token: YOUR_CART_TOKEN" \
  -d '{
    "quote_id": "NEW_VALID_QUOTE_ID"
  }'
```

### **Expected Response — Illustrative, Not Live-Tested**

```json
{
  "items": [
    {
      "item_id": "55769925-e51c-4235-afab-a9a0e67098f7",
      "guests": {
        "adults": 3,
        "children": 0,
        "party_size": 3
      },
      "quote": {
        "quote_id": "NEW_VALID_QUOTE_ID"
      }
    }
  ]
}
```

*Illustrative excerpt only. The complete returned structure and HTTP status have not been verified against MySQL.*

### **Expected Functionality**

1. Check that the cart item exists.  
2. Check that the replacement quote is valid.  
3. Confirm that the replacement booking is permitted.  
4. Replace the original item's quotation.  
5. Update the booking selections and price.  
6. Recalculate cart totals.  
7. Preserve the other cart items.

The frontend should show the updated price from the backend.

### **Testing Result**

Not tested against the live MySQL database.

**Status: PENDING**

---

## **API 5 — Refresh Cart Item Price**

**Testing Status: NOT TESTED**

### **Endpoint**

`POST /v2/public/widgets/{public_key}/cart/items/{item_id}/refresh`

### **Purpose**

Recalculates the quotation for an existing cart item using its currently selected booking options.

This functionality is useful when:

* The original quote has expired.  
* The operator has changed the charter rate.  
* Applicable taxes or fees have changed.  
* A previously selected add-on has changed in availability or price.  
* A customer resumes a cart after some time.

### **Difference Between Update and Refresh**

**Update Cart Item:** The customer changes the booking configuration and supplies a new quotation.

**Refresh Cart Item Price:** The customer keeps the existing booking configuration while the backend recalculates its current price.

### **cURL Request**

```sh
curl -X POST \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart/items/55769925-e51c-4235-afab-a9a0e67098f7/refresh" \
  -H "accept: application/json" \
  -H "X-Cart-Token: YOUR_CART_TOKEN"
```

No request body is required for this operation.

### **Reported Response Information — Not Live-Tested**

According to the backend implementation report, the refresh operation returns information containing:

```json
{
  "refreshed": {
    "previous_total": "PREVIOUS_PRICE",
    "new_total": "RECALCULATED_PRICE",
    "changed": false
  }
}
```

*This illustrates the reported fields. The placeholders and their JSON value types are not a verified live response.*

### **Explanation of Fields**

| Field | Purpose |
| ----- | ----- |
| `previous_total` | Price associated with the original quotation |
| `new_total` | Price after recalculation |
| `changed` | Whether the recalculated price differs |

If the price changes, the customer must be shown the updated price rather than having the new amount silently accepted.

If the quotation cannot be refreshed because the charter is no longer available, the backend should return an appropriate error.

### **Testing Result**

Not tested against the live MySQL database or real pricing engine.

**Status: PENDING**

---

## **API 6 — Remove Cart Item**

**Testing Status: NOT TESTED**

### **Endpoint**

`DELETE /v2/public/widgets/{public_key}/cart/items/{item_id}`

### **Purpose**

Removes a selected yacht charter from an existing shopping cart.

This powers the **Remove** functionality in the frontend checkout page.

### **Example**

A customer has two yacht charters in their cart.

They decide to remove one charter.

The backend deletes only that selected cart item and updates the combined cart totals.

If the last item is removed, the cart becomes empty.

### **cURL Request**

```sh
curl -X DELETE \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart/items/55769925-e51c-4235-afab-a9a0e67098f7" \
  -H "accept: application/json" \
  -H "X-Cart-Token: YOUR_CART_TOKEN"
```

### **Expected Response**

**Live response not yet available.**

The exact DELETE response body and HTTP status must be confirmed during testing.

After deletion, retrieve the cart again using:

```sh
curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart" \
  -H "X-Cart-Token: YOUR_CART_TOKEN"
```

### **Expected Cart State — Illustrative**

If the cart previously contained only Wanderlust, the subsequent GET response should reflect:

```json
{
  "items": [],
  "totals": {
    "item_count": 0
  }
}
```

*This is an illustration of the state to verify through GET, not a captured DELETE response.*

### **Expected Functionality**

* Remove the specified charter.  
* Preserve other cart items.  
* Recalculate the combined total and deposit.  
* Remove the deleted charter from subsequent cart retrievals.  
* Prevent the deleted item from being included in checkout.

### **Testing Result**

Not tested against the live MySQL database.

**Status: PENDING**

---

## **API 7 — Save Customer Details**

**Testing Status: PASSED**

### **Endpoint**

`PUT /v2/public/widgets/{public_key}/cart/customer`

### **Purpose**

Stores customer information on the shopping cart.

This information is entered on the checkout page after the customer reviews their selected yacht bookings.

The supported fields include:

* Customer full name.  
* Email address.  
* Phone number.  
* Marketing consent.  
* Answers to configured booking questions.

### **cURL Request — Tested**

```sh
curl -X PUT \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart/customer" \
  -H "accept: application/json" \
  -H "Content-Type: application/json" \
  -H "X-Cart-Token: YOUR_CART_TOKEN" \
  -d '{
    "full_name": "Daniel Carter Test",
    "email": "daniel.carter@example.com",
    "phone": "+1 305 555 0123",
    "marketing_consent": false,
    "answers": {}
  }'
```

### **Actual Response**

```json
{
  "full_name": "Daniel Carter Test",
  "email": "daniel.carter@example.com",
  "phone": "+1 305 555 0123",
  "marketing_consent": false,
  "answers": {}
}
```

### **Explanation**

| Field | Description |
| ----- | ----- |
| `full_name` | Customer's name |
| `email` | Customer email for future booking communication |
| `phone` | Customer contact number |
| `marketing_consent` | Whether the customer opted into marketing |
| `answers` | Responses to configured booking questions |

### **Verified Result**

The API accepted and returned the submitted customer details.

Their persistence was subsequently verified through the Checkout API, which returned the same information.

No permanent customer account or booking was created.

**Result: PASSED**

---

## **API 8 — Checkout Summary & Validation**

**Testing Status: PASSED**

### **Endpoint**

`GET /v2/public/widgets/{public_key}/cart/checkout`

### **Purpose**

Retrieves the complete shopping cart and validates whether it is ready for the next booking stage.

This is the final verification step of Phase 3\.

The backend checks:

1. The shopping cart is accessible and active.  
2. Selected quotations remain valid.  
3. Departure availability is still acceptable.  
4. Cart items do not violate applicable booking rules.  
5. Customer contact details have been provided.  
6. Required booking questions have been answered.  
7. Cart prices and quote information remain valid.

The response includes a checkout validation result.

### **cURL Request — Tested**

```sh
curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/cart/checkout" \
  -H "accept: application/json" \
  -H "X-Cart-Token: YOUR_CART_TOKEN"
```

### **Actual Response — Excerpt**

```json
{
  "status": "open",
  "expires_at": "2026-11-14T11:27:00+00:00",
  "max_items": 10,
  "items": [
    {
      "item_id": "55769925-e51c-4235-afab-a9a0e67098f7",
      "offering": {
        "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
        "title": "Private Half-Day Charter aboard Wanderlust",
        "subtitle": "Wanderlust"
      },
      "departure": {
        "date": "2027-01-23",
        "time": "09:00",
        "duration_minutes": 240,
        "duration_label": "4 hours"
      },
      "guests": {
        "adults": 2,
        "children": 0,
        "party_size": 2
      },
      "validity": {
        "valid": true,
        "problems": []
      }
    }
  ],
  "totals": {
    "currency": "usd",
    "item_count": 1,
    "guest_count": 2,
    "breakdown": {
      "base_cents": 250000,
      "add_ons_cents": 0,
      "fees_cents": 1500,
      "subtotal_cents": 251500,
      "discounts_cents": 0,
      "gratuity_cents": 0,
      "taxes_cents": 37411,
      "total_cents": 288911
    },
    "payment": {
      "deposit_due_now_cents": 144456,
      "balance_cents": 144455,
      "balance_due_on": "2027-01-16",
      "deposit_refundable": true
    }
  },
  "customer": {
    "full_name": "Daniel Carter Test",
    "email": "daniel.carter@example.com",
    "phone": "+1 305 555 0123",
    "marketing_consent": false,
    "answers": {}
  },
  "questions": [],
  "validation": {
    "ready": true,
    "checked_at": "2026-11-13T11:28:28.507633+00:00",
    "problems": []
  }
}
```

*Response shortened to highlight the tested fields. The full response also contained the yacht image, complete departure timestamps, quote details, all pricing lines and cancellation policy.*

### **Explanation of Checkout Validation**

The most important field is:

```json
{
  "validation": {
    "ready": true,
    "checked_at": "2026-11-13T11:28:28.507633+00:00",
    "problems": []
  }
}
```

| Field | Explanation |
| ----- | ----- |
| `ready` | Indicates whether the cart is currently ready for the next booking stage |
| `checked_at` | Timestamp of the validation |
| `problems` | List of issues preventing checkout |
| `validity.valid` | Whether an individual cart item's quote is valid |
| `validity.problems` | Problems associated with an individual item |

### **When Validation Fails**

According to the implementation report, the checkout response may include problems such as:

| Code | Meaning |
| ----- | ----- |
| `QUOTE_EXPIRED` | A quotation has expired |
| `PRICE_CHANGED` | The quoted price is no longer current |
| `SOLD_OUT` | The selected departure is fully booked |
| `OFFERING_UNAVAILABLE` | The charter is no longer available through the widget |
| `CUSTOMER_DETAILS_REQUIRED` | Required customer information has not been provided |

These failure scenarios have not yet been tested against MySQL.

### **Verified Result**

The actual checkout response confirmed:

* Wanderlust remained in the cart.  
* Customer details were saved.  
* The selected quotation was valid.  
* The cart total was unchanged.  
* No validation problems were returned.  
* `ready` was `true`.

**Result: PASSED**

**Important:** A checkout-ready result does not reserve inventory. Final availability must be checked again when a booking hold or booking is created.

---

# **4\. Cart Pricing Calculation**

The Phase 3 backend reuses Phase 2 pricing instead of introducing a separate pricing engine.

### **Actual Wanderlust Cart Pricing**

| Pricing Component | Amount |
| ----- | ----: |
| Base Charter Price | \$2,500.00 |
| Add-ons | \$0.00 |
| Service Fee | \$15.00 |
| Subtotal | \$2,515.00 |
| Discounts | \$0.00 |
| Gratuity | \$0.00 |
| Taxes | \$374.11 |
| **Total Charter Price** | **\$2,889.11** |
| **Deposit Due Now** | **\$1,444.56** |
| Remaining Balance | \$1,444.55 |
| Balance Due Date | January 16, 2027 |

All amounts in the API are represented in cents.

