# **Aquasync Booking Widget — Phase 2 API Documentation**

**Module:** Availability, Booking Configuration & Live Pricing  
**Backend:** FastAPI / MySQL  
**Status:** Implemented and successfully tested through Swagger  
**Company:** Kokomo Charters

## **1\. Overview**

Phase 2 introduces five public Booking Widget APIs that allow customers to select available charter dates, choose departure times, configure their booking, calculate prices, and validate quotes.

**Booking Flow:**

Availability Calendar → Departure Selection → Booking Options → Live Quote → Quote Validation

These APIs reuse the existing Aquasync availability, pricing, add-on, resource, and deposit engines.

### **Test Configuration**

| Parameter | Value |
| ----- | ----- |
| Base URL | `http://127.0.0.1:8000` |
| Public Key | `wgt_xc-58N7gSqa3zJ1RbGC10Ht5` |
| Yacht | Wanderlust |
| Offering ID | `23dcb94d-c041-4c18-beb4-08fc30c2875f` |
| Departure ID | `fe5d8b13-77fe-4bf1-885a-c610d87a251f` |
| Charter Date | January 23, 2027 |
| Guests | 2 Adults |
| Currency | USD |

**Authentication:** These are public widget endpoints. No `X-Company-Id` or `X-Actor-Id` headers are required.

---

## **2\. Tested APIs**

### **API 1 — Availability Calendar**

**Status:** PASSED

**Endpoint:** `GET /v2/public/widgets/{key}/offerings/{id}/calendar`

**Purpose:** Retrieves the available and unavailable dates for a selected yacht offering. It provides the information needed to display the booking calendar.

**cURL**

```
curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f/calendar?start_date=2027-01-01&end_date=2027-01-31&party_size=2" \
  -H "accept: application/json"
```

**Actual Response — Selected Records**

```
{
  "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
  "timezone": "America/New_York",
  "party_size": 2,
  "from": "2027-01-01",
  "to": "2027-01-31",
  "days": [
    {
      "date": "2027-01-01",
      "status": "available",
      "departures": 1,
      "bookable_departures": 1,
      "spots_left": 12
    },
    {
      "date": "2027-01-05",
      "status": "unavailable",
      "departures": 1,
      "bookable_departures": 0,
      "spots_left": 0
    },
    {
      "date": "2027-01-23",
      "status": "available",
      "departures": 1,
      "bookable_departures": 1,
      "spots_left": 12
    },
    {
      "date": "2027-01-24",
      "status": "unavailable",
      "departures": 1,
      "bookable_departures": 0,
      "spots_left": 0
    }
  ],
  "bookable_dates": [
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
    "2027-01-04",
    "2027-01-06",
    "2027-01-07",
    "2027-01-08",
    "2027-01-09",
    "2027-01-10",
    "2027-01-11",
    "2027-01-12",
    "2027-01-13",
    "2027-01-14",
    "2027-01-23",
    "2027-01-25",
    "2027-01-26",
    "2027-01-27",
    "2027-01-28",
    "2027-01-29",
    "2027-01-30",
    "2027-01-31"
  ]
}
```

*The `days` array is shortened for documentation; the actual response contained all 31 dates.*

**Test Result:** The API successfully returned 21 bookable dates and 10 unavailable dates for January 2027\. Available dates, departure counts, and remaining capacity were correctly reported.

### **API 2 — Departure Times**

**Status:** PASSED

**Endpoint:** `GET /v2/public/widgets/{key}/offerings/{id}/departures`

**Purpose:** Retrieves the scheduled departure times for a selected charter date. Each departure includes timing, duration, remaining capacity, availability status, and a unique departure ID.

**cURL**

```
curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f/departures?date=2027-01-23&party_size=2" \
  -H "accept: application/json"
```

**Actual Response**

```
{
  "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
  "date": "2027-01-23",
  "timezone": "America/New_York",
  "party_size": 2,
  "departures": [
    {
      "departure_id": "fe5d8b13-77fe-4bf1-885a-c610d87a251f",
      "date": "2027-01-23",
      "time": "09:00",
      "starts_at": "2027-01-23T14:00:00+00:00",
      "starts_at_local": "2027-01-23T09:00:00-05:00",
      "ends_at": "2027-01-23T18:00:00+00:00",
      "ends_at_local": "2027-01-23T13:00:00-05:00",
      "duration_minutes": 240,
      "duration_label": "4 hours",
      "variant": null,
      "charter_mode": "exclusive",
      "spots_left": 12,
      "bookable": true,
      "unavailable_reason": null
    }
  ]
}
```

**Test Result:** The API successfully returned one available departure for January 23, 2027, starting at 9:00 AM and ending at 1:00 PM (New York local time).

The returned `departure_id` is used for booking options and live pricing.

### **API 3 — Booking Options**

**Status:** PASSED

**Endpoint:** `GET /v2/public/widgets/{key}/offerings/{id}/booking-options`

**Purpose:** Retrieves the booking configuration for a selected departure, including guest limits, pickup locations, custom questions, add-ons, packages, discounts, and departure availability.

**cURL**

```
curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f/booking-options?departure_id=fe5d8b13-77fe-4bf1-885a-c610d87a251f&party_size=2" \
  -H "accept: application/json"
```

**Actual Response**

```
{
  "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
  "guests": {
    "min_party_size": 2,
    "max_party_size": 12,
    "min_adults": 1,
    "allow_children": true,
    "child_age_limit": 12,
    "party_size": 2
  },
  "pickup": {
    "meeting_point": {
      "name": "Miami Test Marina",
      "latitude": 25.7617,
      "longitude": -80.1918,
      "kind": "departure_marina"
    },
    "locations": [
      {
        "id": "40f0fbd2-ff91-4c4c-9ce9-871570752109",
        "name": "Marina Jack",
        "address": "2 Marina Plaza, Sarasota, FL 34236",
        "latitude": 27.3364,
        "longitude": -82.5458,
        "surcharge_cents": 0,
        "travel_time_minutes": 0
      }
    ]
  },
  "questions": [],
  "packages": [],
  "add_ons": [],
  "included": [],
  "gratuity": null,
  "discount": {
    "accepts_code": true
  },
  "departure": {
    "departure_id": "fe5d8b13-77fe-4bf1-885a-c610d87a251f",
    "bookable": true,
    "unavailable_reason": null
  },
  "quote": {
    "valid_for_hours": 168
  }
}
```

**Test Result:** The API successfully retrieved guest limits, pickup information, discount-code support, and departure availability.

**Observations:** No packages, add-ons or custom questions were configured for this offering at the time of testing. The additional pickup location is Marina Jack, Sarasota, while the charter's meeting point is in Miami.

### **API 4 — Live Quote Calculation**

**Status:** PASSED

**Endpoint:** `POST /v2/public/widgets/{key}/quote`

**Purpose:** Generates an accurate charter quote using the selected departure, guest count, add-ons, rate cards, fees, taxes, discounts, and deposit policies.

**cURL**

```
curl -X POST \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/quote" \
  -H "Content-Type: application/json" \
  -d '{
    "departure_id": "fe5d8b13-77fe-4bf1-885a-c610d87a251f",
    "adults": 2,
    "children": 0,
    "add_ons": []
  }'
```

**Actual Response — Selected Fields**

```
{
  "quote_id": "928b98b5-215b-4347-b424-8e0f0d28fe2f",
  "status": "active",
  "is_expired": false,
  "expires_at": "2026-11-19T22:15:53+00:00",
  "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
  "guests": {
    "adults": 2,
    "children": 0,
    "party_size": 2
  },
  "currency": "usd",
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
    "deposit_type": "percent",
    "deposit_refundable": true
  },
  "terms": {
    "cancellation": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",
    "weather": "Operator cancellation for weather is fully refundable.",
    "deposit": "50.000% of the total is due at booking. The balance is due 7 days before departure."
  }
}
```

*The response is shortened to the main pricing and payment fields. The actual API also returned departure details and individual price lines.*

**Verified Price Breakdown**

| Component | Amount |
| ----- | ----- |
| Base Charter | \$2,500.00 |
| Service Fee | \$15.00 |
| Taxes | \$374.11 |
| **Total** | **\$2,889.11** |
| Deposit Due Now | \$1,444.56 |
| Balance Due Later | \$1,444.55 |

**Test Result:** Aquasync successfully generated a quote using the published Wanderlust rate card, applicable fees, taxes, and 50% deposit policy.

The quote was created with `active` status. Creating a quote does not reserve the yacht or collect payment.

### **API 5 — Quote Validity**

**Status:** PASSED

**Endpoint:** `GET /v2/public/widgets/{key}/quotes/{quote_id}`

**Purpose:** Retrieves an existing quote and verifies whether its price and selected departure remain valid before the customer proceeds to checkout.

**cURL**

```
curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/quotes/928b98b5-215b-4347-b424-8e0f0d28fe2f" \
  -H "accept: application/json"
```

**Actual Response — Selected Fields**

```
{
  "quote_id": "928b98b5-215b-4347-b424-8e0f0d28fe2f",
  "status": "active",
  "is_expired": false,
  "expires_at": "2026-11-19T22:15:53+00:00",
  "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
  "guests": {
    "adults": 2,
    "children": 0,
    "party_size": 2
  },
  "currency": "usd",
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
    "deposit_type": "percent",
    "deposit_refundable": true
  },
  "validity": {
    "valid": true,
    "problems": []
  }
}
```

*Response shortened to the main validation and pricing fields.*

**Test Result:** The existing quote was retrieved successfully. Aquasync confirmed that the quote had not expired and remained valid, with no pricing or departure problems at the time of testing.

---

## **3\. Phase 2 Testing Summary**

| API | Functionality | Result |
| ----- | ----- | ----- |
| 1\. Availability Calendar | Available dates and capacity | Passed |
| 2\. Departure Times | Scheduled charter departures | Passed |
| 3\. Booking Options | Guests, pickup, extras and configuration | Passed |
| 4\. Live Quote | Pricing, fees, taxes and deposits | Passed |
| 5\. Quote Validity | Validate existing charter quote | Passed |

**Automated Test Results Reported by Developer:**

* 121 new widget-booking tests passed.  
* 833 total tests passed.  
* 2 previously existing season tests failed.  
* 21 mutation checks were successfully detected.

## **4\. Important Notes**

* **Children:** Currently counted as full guests for pricing and capacity.  
* **Add-ons:** No add-ons or packages were returned for Wanderlust during testing, so add-on pricing has not been verified live.  
* **Custom Questions:** Supported through widget settings, but no questions were configured in this test.  
* **Pricing:** The tested rate is \$2,500 per charter, with additional fees and taxes.  
* **Quotes:** Quotes do not reserve yacht availability.  
* **Availability:** The global exclusive-yacht booking rule discussed separately has not yet been implemented.  
* **Checkout:** Booking holds, cart functionality, booking creation and payment processing remain outside Phase 2\.

---

## **5\. Conclusion**

**Aquasync Booking Widget Phase 2 — Core Backend API Testing Completed Successfully.**

All five Phase 2 endpoints were tested through Swagger using the Wanderlust offering and returned successful results.

The backend now supports:

**Availability Calendar → Departure Times → Booking Configuration → Live Pricing → Quote Validation**

The frontend team can use these endpoints to build the calendar, booking customization, and price-summary screens.

**Next Phase:** Phase 3 — Shopping Cart, Temporary Booking Holds, Checkout, Booking Creation and Payment Integration.

