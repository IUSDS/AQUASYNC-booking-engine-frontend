A Quote is a price estimate prepared for a customer before they book a yacht.

It tells the customer how much their selected charter will cost, including fees, taxes, discounts, and deposit requirements.

## **Endpoint 177 — Create Quote**

**API:** `POST /v2/quotes`

### **Purpose**

Creates and saves a price quotation for a customer's yacht charter before booking.

### **Example**

A customer requests a quote for Wanderlust's Half-Day Charter on August 15, 2027, for 2 guests.

### **Response Explanation**

| Field | Meaning |
| ----- | ----- |
| `id` | Unique Quote ID |
| `customer_id` | Customer requesting the quote |
| `offering_id` | Selected charter experience |
| `availability_id` | Selected departure |
| `total_cents` | Total charter price: \$2,600.20 |
| `deposit_due_cents` | Required deposit: \$1,300.10 |
| `balance_cents` | Remaining balance: \$1,300.10 |
| `balance_due_on` | August 8, 2027 |
| `cancellation_policy_snapshot` | Cancellation rules saved with the quote |
| `explain_snapshot` | Shows which rate card and season determined the price |
| `expires_at` | Quote expiration date and time |
| `status` | Current quote status |
| `booking_id: null` | No booking has been created |

### **Price Calculation**

Charter Price ($2,500)+ServiceFee($15\) \+ Taxes ($336.70)-Discount($251.50) \= **\$2,600.20**

### **Test Result**

**Successful — Quote created and saved.**

**Quote ID:** `b0fbbf4a-8489-4750-9a33-b30f3b4c794a`

**Note:** Creating a quote does not reserve the yacht, confirm a booking, or collect payment.

Curls   
curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/quotes' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "trip\_date": "2027-08-15",  
  "party\_size": 2,  
  "booking\_date": "2027-01-15",  
  "duration\_minutes": 240,  
  "add\_ons": \[\],  
  "discount\_code": "WANDER10",  
  "credit\_codes": \[\],  
  "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
  "gratuity\_percent": 0,  
  "notes": "Test quote for Wanderlust Private Half-Day Charter",  
  "valid\_for\_hours": 24  
}  
' 

Response   
{  
  "id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
  "company\_id": "be-co-kokomo",  
  "reference": null,  
  "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "trip\_date": "2027-08-15",  
  "party\_size": 2,  
  "variant\_id": null,  
  "duration\_minutes": 240,  
  "pickup\_location\_id": null,  
  "priced\_on": "2027-01-15",  
  "add\_on\_selection": null,  
  "discount\_code": "WANDER10",  
  "credit\_codes": null,  
  "gratuity\_percent": "0.000",  
  "currency": "usd",  
  "subtotal\_cents": 251500,  
  "addon\_cents": 0,  
  "fee\_cents": 1500,  
  "gratuity\_cents": 0,  
  "tax\_cents": 33670,  
  "discount\_cents": 25150,  
  "credit\_cents": 0,  
  "total\_cents": 260020,  
  "deposit\_due\_cents": 130010,  
  "balance\_cents": 130010,  
  "balance\_due\_on": "2027-08-08",  
  "deposit\_policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
  "deposit\_type": "percent",  
  "deposit\_is\_refundable": true,  
  "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
  "cancellation\_policy\_snapshot": {  
    "name": "Kokomo Standard 48-Hour Cancellation",  
    "tiers": \[  
      {  
        "fee\_cents": 0,  
        "applies\_to": "balance\_only",  
        "refund\_percent": "100.000",  
        "hours\_before\_start": 48  
      },  
      {  
        "fee\_cents": 5000,  
        "applies\_to": "total",  
        "refund\_percent": "50.000",  
        "hours\_before\_start": 24  
      },  
      {  
        "fee\_cents": 0,  
        "applies\_to": "total",  
        "refund\_percent": "0.000",  
        "hours\_before\_start": 0  
      }  
    \],  
    "source": "tour\_type",  
    "deposit": {  
      "policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
      "deposit\_type": "percent",  
      "due\_now\_cents": 130010,  
      "is\_refundable": true  
    },  
    "version": 1,  
    "policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
    "display\_text": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
    "snapshot\_version": 1,  
    "weather\_treatment": "full\_refund"  
  },  
  "terms\_snapshot": {  
    "deposit": "50.000% of the total is due at booking. The balance is due 7 days before departure.",  
    "weather": "Operator cancellation for weather is fully refundable.",  
    "cancellation": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier."  
  },  
  "explain\_snapshot": {  
    "detail": "Matched on season.",  
    "source": "rate\_card\_entry",  
    "entry\_id": "e9e22cc5-e68d-43d3-a795-feca090329cc",  
    "season\_id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
    "specificity": 8,  
    "rate\_card\_id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
    "rate\_card\_name": "Wanderlust Half-Day Charter Rates 2027",  
    "deposit\_policy\_from": "tour\_type",  
    "cancellation\_policy\_from": "tour\_type"  
  },  
  "status": "active",  
  "expires\_at": "2026-10-21T17:21:41+00:00",  
  "converted\_at": null,  
  "booking\_id": null,  
  "notes": "Test quote for Wanderlust Private Half-Day Charter",  
  "created\_by": null,  
  "created\_at": "2026-10-20T17:21:41+00:00",  
  "updated\_at": "2026-10-20T17:21:41+00:00",  
  "is\_expired": false,  
  "lines": \[  
    {  
      "id": "348e0707-f80c-4107-baa0-a2e171c82682",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 0,  
      "kind": "base",  
      "label": "Wanderlust Half-Day Charter Rates 2027",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 250000,  
      "amount\_cents": 250000,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "ffacab10-9156-4b87-b632-a38b2fa05b96",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 200,  
      "kind": "fee",  
      "label": "service fee",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 1500,  
      "amount\_cents": 1500,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "791e9bed-958a-4e4f-914f-9c62c2f2ee51",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 400,  
      "kind": "tax",  
      "label": "Test Charter Tax (6.000%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": 13581,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "9d815352-068f-40ea-8e7c-4d73e7900e9b",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 401,  
      "kind": "tax",  
      "label": "Sales Tax (8.875%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": 20089,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "f8e9bd00-b417-4db4-abb7-505f40b5e56f",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 500,  
      "kind": "discount",  
      "label": "Wanderlust 10 Percent Promotion (WANDER10)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": \-25150,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    }  
  \],  
  "totals": {  
    "subtotal\_cents": 251500,  
    "addon\_cents": 0,  
    "fee\_cents": 1500,  
    "gratuity\_cents": 0,  
    "tax\_cents": 33670,  
    "discount\_cents": 25150,  
    "credit\_cents": 0,  
    "total\_cents": 260020  
  }  
} 

**GET**  
[/v2/quotes/{quote\_id}](http://127.0.0.1:8000/docs#/quotes/get_quote_v2_quotes__quote_id__get)  
Get Quote

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/quotes/b0fbbf4a-8489-4750-9a33-b30f3b4c794a' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
  "company\_id": "be-co-kokomo",  
  "reference": null,  
  "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "trip\_date": "2027-08-15",  
  "party\_size": 2,  
  "variant\_id": null,  
  "duration\_minutes": 240,  
  "pickup\_location\_id": null,  
  "priced\_on": "2027-01-15",  
  "add\_on\_selection": null,  
  "discount\_code": "WANDER10",  
  "credit\_codes": null,  
  "gratuity\_percent": "0.000",  
  "currency": "usd",  
  "subtotal\_cents": 251500,  
  "addon\_cents": 0,  
  "fee\_cents": 1500,  
  "gratuity\_cents": 0,  
  "tax\_cents": 33670,  
  "discount\_cents": 25150,  
  "credit\_cents": 0,  
  "total\_cents": 260020,  
  "deposit\_due\_cents": 130010,  
  "balance\_cents": 130010,  
  "balance\_due\_on": "2027-08-08",  
  "deposit\_policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
  "deposit\_type": "percent",  
  "deposit\_is\_refundable": true,  
  "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
  "cancellation\_policy\_snapshot": {  
    "name": "Kokomo Standard 48-Hour Cancellation",  
    "tiers": \[  
      {  
        "fee\_cents": 0,  
        "applies\_to": "balance\_only",  
        "refund\_percent": "100.000",  
        "hours\_before\_start": 48  
      },  
      {  
        "fee\_cents": 5000,  
        "applies\_to": "total",  
        "refund\_percent": "50.000",  
        "hours\_before\_start": 24  
      },  
      {  
        "fee\_cents": 0,  
        "applies\_to": "total",  
        "refund\_percent": "0.000",  
        "hours\_before\_start": 0  
      }  
    \],  
    "source": "tour\_type",  
    "deposit": {  
      "policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
      "deposit\_type": "percent",  
      "due\_now\_cents": 130010,  
      "is\_refundable": true  
    },  
    "version": 1,  
    "policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
    "display\_text": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
    "snapshot\_version": 1,  
    "weather\_treatment": "full\_refund"  
  },  
  "terms\_snapshot": {  
    "deposit": "50.000% of the total is due at booking. The balance is due 7 days before departure.",  
    "weather": "Operator cancellation for weather is fully refundable.",  
    "cancellation": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier."  
  },  
  "explain\_snapshot": {  
    "detail": "Matched on season.",  
    "source": "rate\_card\_entry",  
    "entry\_id": "e9e22cc5-e68d-43d3-a795-feca090329cc",  
    "season\_id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
    "specificity": 8,  
    "rate\_card\_id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
    "rate\_card\_name": "Wanderlust Half-Day Charter Rates 2027",  
    "deposit\_policy\_from": "tour\_type",  
    "cancellation\_policy\_from": "tour\_type"  
  },  
  "status": "active",  
  "expires\_at": "2026-10-21T17:21:41+00:00",  
  "converted\_at": null,  
  "booking\_id": null,  
  "notes": "Test quote for Wanderlust Private Half-Day Charter",  
  "created\_by": null,  
  "created\_at": "2026-10-20T17:21:41+00:00",  
  "updated\_at": "2026-10-20T17:21:41+00:00",  
  "is\_expired": false,  
  "lines": \[  
    {  
      "id": "348e0707-f80c-4107-baa0-a2e171c82682",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 0,  
      "kind": "base",  
      "label": "Wanderlust Half-Day Charter Rates 2027",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 250000,  
      "amount\_cents": 250000,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "ffacab10-9156-4b87-b632-a38b2fa05b96",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 200,  
      "kind": "fee",  
      "label": "service fee",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 1500,  
      "amount\_cents": 1500,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "791e9bed-958a-4e4f-914f-9c62c2f2ee51",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 400,  
      "kind": "tax",  
      "label": "Test Charter Tax (6.000%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": 13581,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "9d815352-068f-40ea-8e7c-4d73e7900e9b",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 401,  
      "kind": "tax",  
      "label": "Sales Tax (8.875%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": 20089,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    },  
    {  
      "id": "f8e9bd00-b417-4db4-abb7-505f40b5e56f",  
      "company\_id": "be-co-kokomo",  
      "quote\_id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
      "sort\_order": 500,  
      "kind": "discount",  
      "label": "Wanderlust 10 Percent Promotion (WANDER10)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": \-25150,  
      "taxable": true,  
      "created\_at": "2026-10-20T17:21:41+00:00"  
    }  
  \],  
  "totals": {  
    "subtotal\_cents": 251500,  
    "addon\_cents": 0,  
    "fee\_cents": 1500,  
    "gratuity\_cents": 0,  
    "tax\_cents": 33670,  
    "discount\_cents": 25150,  
    "credit\_cents": 0,  
    "total\_cents": 260020  
  }  
} 

## **`GET /v2/quotes`**

Module: Quotes Management

### **1\. What does this API do?**

This endpoint retrieves the quotes saved

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/quotes?limit=50\&offset=0' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

\[  
  {  
    "id": "b0fbbf4a-8489-4750-9a33-b30f3b4c794a",  
    "company\_id": "be-co-kokomo",  
    "reference": null,  
    "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
    "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
    "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
    "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
    "trip\_date": "2027-08-15",  
    "party\_size": 2,  
    "variant\_id": null,  
    "duration\_minutes": 240,  
    "pickup\_location\_id": null,  
    "priced\_on": "2027-01-15",  
    "add\_on\_selection": null,  
    "discount\_code": "WANDER10",  
    "credit\_codes": null,  
    "gratuity\_percent": "0.000",  
    "currency": "usd",  
    "subtotal\_cents": 251500,  
    "addon\_cents": 0,  
    "fee\_cents": 1500,  
    "gratuity\_cents": 0,  
    "tax\_cents": 33670,  
    "discount\_cents": 25150,  
    "credit\_cents": 0,  
    "total\_cents": 260020,  
    "deposit\_due\_cents": 130010,  
    "balance\_cents": 130010,  
    "balance\_due\_on": "2027-08-08",  
    "deposit\_policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
    "deposit\_type": "percent",  
    "deposit\_is\_refundable": true,  
    "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
    "cancellation\_policy\_snapshot": {  
      "name": "Kokomo Standard 48-Hour Cancellation",  
      "tiers": \[  
        {  
          "fee\_cents": 0,  
          "applies\_to": "balance\_only",  
          "refund\_percent": "100.000",  
          "hours\_before\_start": 48  
        },  
        {  
          "fee\_cents": 5000,  
          "applies\_to": "total",  
          "refund\_percent": "50.000",  
          "hours\_before\_start": 24  
        },  
        {  
          "fee\_cents": 0,  
          "applies\_to": "total",  
          "refund\_percent": "0.000",  
          "hours\_before\_start": 0  
        }  
      \],  
      "source": "tour\_type",  
      "deposit": {  
        "policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
        "deposit\_type": "percent",  
        "due\_now\_cents": 130010,  
        "is\_refundable": true  
      },  
      "version": 1,  
      "policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "display\_text": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
      "snapshot\_version": 1,  
      "weather\_treatment": "full\_refund"  
    },  
    "terms\_snapshot": {  
      "deposit": "50.000% of the total is due at booking. The balance is due 7 days before departure.",  
      "weather": "Operator cancellation for weather is fully refundable.",  
      "cancellation": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier."  
    },  
    "explain\_snapshot": {  
      "detail": "Matched on season.",  
      "source": "rate\_card\_entry",  
      "entry\_id": "e9e22cc5-e68d-43d3-a795-feca090329cc",  
      "season\_id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
      "specificity": 8,  
      "rate\_card\_id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
      "rate\_card\_name": "Wanderlust Half-Day Charter Rates 2027",  
      "deposit\_policy\_from": "tour\_type",  
      "cancellation\_policy\_from": "tour\_type"  
    },  
    "status": "active",  
    "expires\_at": "2026-10-21T17:21:41+00:00",  
    "converted\_at": null,  
    "booking\_id": null,  
    "notes": "Test quote for Wanderlust Private Half-Day Charter",  
    "created\_by": null,  
    "created\_at": "2026-10-20T17:21:41+00:00",  
    "updated\_at": "2026-10-20T17:21:41+00:00",  
    "is\_expired": false  
  },  
  {  
    "id": "418b1bf1-5bd5-40ee-a6d0-ca6c44af425e",  
    "company\_id": "be-co-kokomo",  
    "reference": null,  
    "customer\_id": null,  
    "offering\_id": "be-off-exclusive",  
    "tour\_type\_id": "be-tt-sunset",  
    "availability\_id": null,  
    "trip\_date": "2026-07-15",  
    "party\_size": 4,  
    "variant\_id": null,  
    "duration\_minutes": 120,  
    "pickup\_location\_id": null,  
    "priced\_on": "2026-09-07",  
    "add\_on\_selection": \[  
      {  
        "quantity": 4,  
        "add\_on\_id": "e0ad16ba-30cc-4743-b151-1494f0d47b3b"  
      }  
    \],  
    "discount\_code": "EARLY10",  
    "credit\_codes": null,  
    "gratuity\_percent": null,  
    "currency": "usd",  
    "subtotal\_cents": 342000,  
    "addon\_cents": 22000,  
    "fee\_cents": 0,  
    "gratuity\_cents": 0,  
    "tax\_cents": 27317,  
    "discount\_cents": 34200,  
    "credit\_cents": 0,  
    "total\_cents": 335117,  
    "deposit\_due\_cents": 0,  
    "balance\_cents": 335117,  
    "balance\_due\_on": null,  
    "deposit\_policy\_id": null,  
    "deposit\_type": "none",  
    "deposit\_is\_refundable": true,  
    "cancellation\_policy\_id": null,  
    "cancellation\_policy\_snapshot": null,  
    "terms\_snapshot": {  
      "weather": null,  
      "cancellation": null  
    },  
    "explain\_snapshot": {  
      "detail": "Matched on season.",  
      "source": "rate\_card\_entry",  
      "entry\_id": "824369d5-f4f9-45d8-8ff5-e7a7525a94f3",  
      "season\_id": "c981a188-8870-42c7-9b85-1f9fbb7230dd",  
      "specificity": 8,  
      "rate\_card\_id": "364c5db3-b500-416d-9984-90b1fd647330",  
      "rate\_card\_name": "2026 Standard",  
      "deposit\_policy\_from": "none",  
      "cancellation\_policy\_from": "none"  
    },  
    "status": "expired",  
    "expires\_at": "2026-09-14T11:17:24+00:00",  
    "converted\_at": null,  
    "booking\_id": null,  
    "notes": null,  
    "created\_by": null,  
    "created\_at": "2026-09-07T11:17:24+00:00",  
    "updated\_at": "2026-09-07T11:17:24+00:00",  
    "is\_expired": true  
  }  
\] 

## **Endpoint 180 — `POST /v2/availabilities/{availability_id}/hold`**

Module: Quotes & Holds

### **1\. What does this API do?**

This endpoint temporarily reserves availability while a customer completes the booking process.

For example, a customer selects Wanderlust for August 15, 2027\. Aquasync can temporarily hold that departure so the customer has time to complete checkout.

A Hold is not a confirmed booking.

### **2\. How does it work?**

Suppose Wanderlust has 12 available guest spaces.

* A customer selects a charter for 2 guests.  
* Aquasync places a temporary hold for those 2 guests.  
* The hold lasts for 15 minutes.  
* If the customer does not complete checkout, the hold expires and the capacity becomes available again.

For an exclusive yacht charter, the booking rules may prevent another customer from reserving the same departure while a hold is active.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/availabilities/46c48283-df62-4d27-bd58-015e79ecf15a/hold' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'Idempotency-Key: wanderlust-hold-test-001' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "party\_size": 2,  
  "ttl\_seconds": 900  
}  
'   
Response  
{  
  "hold\_token": "h\_1zW1MY3KAY6TN56OBki53TCCFA-JR-HU",  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "expires\_at": "2026-10-20T18:35:58.900324+00:00",  
  "party\_size": 2,  
  "capacity\_held": 12,  
  "capacity\_remaining": 0,  
  "charter\_mode": "exclusive",  
  "vessel\_reservation\_id": "df98a2ce-867d-48e5-97f2-f389fe100063"  
} 

## **`POST /v2/holds/{hold_token}/extend`**

Module: Quotes & Holds

### **1\. What does this API do?**

This endpoint extends the time of an existing temporary yacht hold.

For example, a customer selects Wanderlust, and Aquasync holds the charter while they complete checkout.

Suppose the original hold lasts 15 minutes, but the customer needs more time. This endpoint can extend the hold.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/holds/h\_1zW1MY3KAY6TN56OBki53TCCFA-JR-HU/extend' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "ttl\_seconds": 950  
}  
' 

Response 

{  
  "hold\_token": "h\_1zW1MY3KAY6TN56OBki53TCCFA-JR-HU",  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "expires\_at": "2026-10-20T18:50:58.900000+00:00",  
  "party\_size": 2,  
  "capacity\_held": 12,  
  "capacity\_remaining": 0,  
  "charter\_mode": "exclusive",  
  "vessel\_reservation\_id": "df98a2ce-867d-48e5-97f2-f389fe100063"  
} 

## **Endpoint 182 — `DELETE /v2/holds/{hold_token}`**

Module: Quotes & Holds

### **1\. What does this API do?**

This endpoint releases a temporary hold on a yacht departure, making the held availability available again.

## **Convert Temporary Hold**

API: `POST /v2/internal/holds/{hold_token}/convert`

Purpose: Convert an active temporary hold as part of the booking creation process.

Example: A customer selects Wanderlust, and Aquasync temporarily holds the departure. When the customer proceeds, the backend can convert that hold as part of creating their reservation.

