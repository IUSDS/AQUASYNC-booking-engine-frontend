## **`POST /v2/admin/rate-cards`**

Phase 6 — Rate Card Management

Now that we've created the offering for Wanderlust, we can create its yacht-specific Rate Card.

Feature: Create a Rate Card for a Specific Yacht Charter Experience

### **1\. What does this endpoint do?**

This endpoint creates a pricing structure associated with a particular offering.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-cards' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "Wanderlust Half-Day Charter Rates 2027",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "effective\_from": "2027-01-01"  
}' 

Response   
{  
  "id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
  "company\_id": "be-co-kokomo",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "tour\_type\_id": null,  
  "name": "Wanderlust Half-Day Charter Rates 2027",  
  "currency": "usd",  
  "effective\_from": "2027-01-01",  
  "effective\_to": null,  
  "status": "draft",  
  "published\_at": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:20:54+00:00",  
  "updated\_at": "2026-10-13T22:20:54+00:00"  
} 

## **`GET /v2/admin/rate-cards`**

Feature: View All Rate Cards

### **1\. What does this endpoint do?**

This endpoint retrieves the rate cards created under your company.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-cards' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "rate\_cards": \[  
    {  
      "id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
      "company\_id": "be-co-kokomo",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "tour\_type\_id": null,  
      "name": "Wanderlust Half-Day Charter Rates 2027",  
      "currency": "usd",  
      "effective\_from": "2027-01-01",  
      "effective\_to": null,  
      "status": "draft",  
      "published\_at": null,  
      "archived\_at": null,  
      "created\_at": "2026-10-13T22:20:54+00:00",  
      "updated\_at": "2026-10-13T22:20:54+00:00"  
    },  
    {  
      "id": "364c5db3-b500-416d-9984-90b1fd647330",  
      "company\_id": "be-co-kokomo",  
      "offering\_id": "be-off-exclusive",  
      "tour\_type\_id": null,  
      "name": "2026 Standard",  
      "currency": "usd",  
      "effective\_from": "2026-01-01",  
      "effective\_to": null,  
      "status": "published",  
      "published\_at": "2026-09-06T20:35:59+00:00",  
      "archived\_at": null,  
      "created\_at": "2026-09-06T20:35:59+00:00",  
      "updated\_at": "2026-09-06T20:35:59+00:00"  
    }  
  \]  
} 

## **`GET /v2/admin/rate-cards/{rate_card_id}`**

Feature: View a Specific Rate Card

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-cards/ea9ada2e-257f-451f-945c-6c31e9262bca' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
  "company\_id": "be-co-kokomo",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "tour\_type\_id": null,  
  "name": "Wanderlust Half-Day Charter Rates 2027",  
  "currency": "usd",  
  "effective\_from": "2027-01-01",  
  "effective\_to": null,  
  "status": "draft",  
  "published\_at": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:20:54+00:00",  
  "updated\_at": "2026-10-13T22:20:54+00:00",  
  "entries": \[\]  
} 

## **`POST /v2/admin/rate-cards/{rate_card_id}/entries`**

Feature: Add a Price to a Rate Card

### **1\. What does this endpoint do?**

You have already created a Rate Card named Wanderlust Half-Day Charter Rates 2027, but it doesn't contain any prices yet.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-cards/ea9ada2e-257f-451f-945c-6c31e9262bca/entries' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "season\_id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
  "amount\_cents": 250000,  
  "basis": "per\_charter"  
}  
' 

Response   
{  
  "id": "e9e22cc5-e68d-43d3-a795-feca090329cc",  
  "company\_id": "be-co-kokomo",  
  "rate\_card\_id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
  "season\_id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
  "variant\_id": null,  
  "dow\_mask": null,  
  "lead\_min\_days": null,  
  "lead\_max\_days": null,  
  "party\_min": null,  
  "party\_max": null,  
  "basis": "per\_charter",  
  "amount\_cents": 250000,  
  "min\_amount\_cents": null,  
  "label": null,  
  "created\_at": "2026-10-13T22:28:04+00:00",  
  "updated\_at": "2026-10-13T22:28:04+00:00"  
} 

## **`GET /v2/admin/rate-cards/{rate_card_id}/entries`**

Feature: View all pricing entries under a Rate Card.

Assuming your previous POST request succeeded, we can now verify that Aquasync saved Wanderlust's Peak Season price correctly.

### **1\. What does this endpoint do?**

It retrieves the individual prices configured inside a Rate Card.

Same get 

## **`PATCH /v2/admin/rate-cards/{rate_card_id}`**

Feature: Publish a Rate Card

Now that you've tested creating, retrieving, and updating Wanderlust's pricing entry, the next step is to publish the Rate Card.

### **What does this endpoint do?**

Currently, your Rate Card is in `draft` status.

Publishing it makes the pricing configuration eligible for use by Aquasync's booking engine, subject to the backend's pricing rules.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-cards/ea9ada2e-257f-451f-945c-6c31e9262bca' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "status": "published"  
}  
' 

Response   
curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-cards/ea9ada2e-257f-451f-945c-6c31e9262bca' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "status": "published"  
}  
' 

