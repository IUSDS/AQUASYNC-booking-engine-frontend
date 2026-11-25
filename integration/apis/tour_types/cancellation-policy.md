## **`POST /v2/admin/cancellation-policies`**

Phase 6 — Pricing & Policies

Feature: Create a Cancellation and Refund Policy

Now that we've completed Deposit Policy testing, we'll configure what happens when a customer cancels a yacht charter.

### **1\. What does this endpoint do?**

This endpoint creates rules that determine how much money a customer can receive back if they cancel their booking.

For example, Kokomo may allow a full refund for early cancellations and reduce the refund as the departure date approaches.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/cancellation-policies' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "Kokomo Standard 48-Hour Cancellation",  
  "weather\_treatment": "full\_refund",  
  "display\_text": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
  "tiers": \[  
    {  
      "hours\_before\_start": 48,  
      "refund\_percent": 100,  
      "applies\_to": "balance\_only"  
    },  
    {  
      "hours\_before\_start": 24,  
      "refund\_percent": 50,  
      "fee\_cents": 5000  
    },  
    {  
      "hours\_before\_start": 0,  
      "refund\_percent": 0  
    }  
  \]  
}  
'   
Response   
{  
  "id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
  "company\_id": "be-co-kokomo",  
  "name": "Kokomo Standard 48-Hour Cancellation",  
  "code": null,  
  "version": 1,  
  "weather\_treatment": "full\_refund",  
  "display\_text": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T13:12:04+00:00",  
  "updated\_at": "2026-10-13T13:12:04+00:00",  
  "tiers": \[  
    {  
      "id": "c524d543-4d1a-4c7c-bd66-321686166fb1",  
      "company\_id": "be-co-kokomo",  
      "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "hours\_before\_start": 48,  
      "refund\_percent": "100.000",  
      "fee\_cents": 0,  
      "applies\_to": "balance\_only",  
      "created\_at": "2026-10-13T13:12:04+00:00",  
      "updated\_at": "2026-10-13T13:12:04+00:00"  
    },  
    {  
      "id": "6b933a7c-cdaf-4459-b863-b9ffbcbfa715",  
      "company\_id": "be-co-kokomo",  
      "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "hours\_before\_start": 24,  
      "refund\_percent": "50.000",  
      "fee\_cents": 5000,  
      "applies\_to": "total",  
      "created\_at": "2026-10-13T13:12:04+00:00",  
      "updated\_at": "2026-10-13T13:12:04+00:00"  
    },  
    {  
      "id": "b685d869-48f2-490a-83b3-926e697c257e",  
      "company\_id": "be-co-kokomo",  
      "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "hours\_before\_start": 0,  
      "refund\_percent": "0.000",  
      "fee\_cents": 0,  
      "applies\_to": "total",  
      "created\_at": "2026-10-13T13:12:05+00:00",  
      "updated\_at": "2026-10-13T13:12:05+00:00"  
    }  
  \]  
} 

`GET /v2/admin/cancellation-policies`

Retrieve all cancellation policies

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/cancellation-policies' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "cancellation\_policies": \[  
    {  
      "id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "company\_id": "be-co-kokomo",  
      "name": "Kokomo Standard 48-Hour Cancellation",  
      "code": null,  
      "version": 1,  
      "weather\_treatment": "full\_refund",  
      "display\_text": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-13T13:12:04+00:00",  
      "updated\_at": "2026-10-13T13:12:04+00:00"  
    },  
    {  
      "id": "2f83924a-2270-4ae4-8532-a1f2de22681d",  
      "company\_id": "be-co-kokomo",  
      "name": "Standard 48 Hour Cancellation",  
      "code": "STANDARD\_48H",  
      "version": 1,  
      "weather\_treatment": "full\_refund",  
      "display\_text": "Free cancellation up to 48 hours before departure.",  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-27T20:22:49+00:00",  
      "updated\_at": "2026-09-27T20:22:49+00:00"  
    }  
  \]  
} 

`GET /v2/admin/cancellation-policies/{policy_id}`

Retrieve one cancellation policy

{  
  "id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
  "company\_id": "be-co-kokomo",  
  "name": "Kokomo Standard 48-Hour Cancellation",  
  "code": null,  
  "version": 1,  
  "weather\_treatment": "full\_refund",  
  "display\_text": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T13:12:04+00:00",  
  "updated\_at": "2026-10-13T13:12:04+00:00",  
  "tiers": \[  
    {  
      "id": "c524d543-4d1a-4c7c-bd66-321686166fb1",  
      "company\_id": "be-co-kokomo",  
      "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "hours\_before\_start": 48,  
      "refund\_percent": "100.000",  
      "fee\_cents": 0,  
      "applies\_to": "balance\_only",  
      "created\_at": "2026-10-13T13:12:04+00:00",  
      "updated\_at": "2026-10-13T13:12:04+00:00"  
    },  
    {  
      "id": "6b933a7c-cdaf-4459-b863-b9ffbcbfa715",  
      "company\_id": "be-co-kokomo",  
      "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "hours\_before\_start": 24,  
      "refund\_percent": "50.000",  
      "fee\_cents": 5000,  
      "applies\_to": "total",  
      "created\_at": "2026-10-13T13:12:04+00:00",  
      "updated\_at": "2026-10-13T13:12:04+00:00"  
    },  
    {  
      "id": "b685d869-48f2-490a-83b3-926e697c257e",  
      "company\_id": "be-co-kokomo",  
      "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
      "hours\_before\_start": 0,  
      "refund\_percent": "0.000",  
      "fee\_cents": 0,  
      "applies\_to": "total",  
      "created\_at": "2026-10-13T13:12:05+00:00",  
      "updated\_at": "2026-10-13T13:12:05+00:00"  
    }  
  \]  
} 

`PATCH /v2/admin/cancellation-policies/{policy_id}`

Update cancellation rules

To update anything 

And in the last we will hit patch endpoint of the tour-type so to add the canellation and deposit policy , so then we can published it (the tour-type can’t be pusblish without the deposit and cancellation

## **`PATCH /v2/admin/tour-types/{tour_type_id}`**

Phase 6 — Tour Type Publication

Feature: Attach Deposit and Cancellation Policies, then Publish the Tour Type.

We've created the deposit policy and worked through cancellation policy testing. Now we'll connect both policies to your Private Half-Day Charter.

### **1\. What does this endpoint do?**

It updates an existing tour type and allows us to perform three operations in one request:

1. Attach the 50% Deposit Policy.  
2. Attach the Cancellation Policy.  
3. Change the Tour Type status from `draft` to `published`.

Once published, the tour type can be used to create active yacht charter offering

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types/8a5b357b-d0d7-4a54-97ea-f860e195f7df' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "deposit\_policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
  "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
  "status": "published"  
}  
' 

Response   
{  
  "id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "company\_id": "be-co-kokomo",  
  "name": "Private Half-Day Charter",  
  "slug": null,  
  "description": null,  
  "family": "private\_charter",  
  "duration\_minutes": 240,  
  "min\_turnaround\_minutes": 60,  
  "setup\_minutes": 0,  
  "breakdown\_minutes": 0,  
  "charter\_mode": "exclusive",  
  "default\_capacity": 12,  
  "booking\_window\_days": 365,  
  "cutoff\_minutes": 1440,  
  "min\_lead\_time\_minutes": 0,  
  "eligible\_category\_ids": \[  
    "b8bceecb-9915-4159-b089-9af57511ac1b"  
  \],  
  "deposit\_policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
  "cancellation\_policy\_id": "d86cf4d7-6a63-4b14-894b-5588f9103c6f",  
  "status": "published",  
  "published\_at": "2026-10-13T13:19:03.668000+00:00",  
  "legacy\_tour\_type\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-13T11:11:50.592000+00:00",  
  "updated\_at": "2026-10-13T13:19:03.668000+00:00"  
} 