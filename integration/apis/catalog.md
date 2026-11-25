## **ET Public Yacht Catalog**

Phase 11 — Public Catalog

We've completed the Maintenance Window tests. Now we'll move to the Public Catalog, following your Aquasync API testing guide.

### **1\. API Endpoint**

`GET /v2/catalog/yachts`

Feature: Retrieve yachts that customers can browse on the booking website.

### **2\. What does this endpoint do?**

Until now, we've mostly tested Admin APIs that allow operators to create and manage yachts.

This endpoint is different. It retrieves yachts for the customer-facing booking website or widget.

For example, Wanderlust should appear in the public catalog if it meets the backend's publication requirements.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/yachts' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
      "id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "company\_id": "be-co-kokomo",  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "fleet\_id": "9daed031-d77f-499c-86e1-e8905eed8449",  
      "category\_id": "b8bceecb-9915-4159-b089-9af57511ac1b",  
      "home\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
      "name": "Wanderlust",  
      "slug": "wanderlust",  
      "capacity\_max\_guests": 12,  
      "turnaround\_minutes": 45,  
      "timezone": null,  
      "status": "active",  
      "published\_at": "2026-10-12T21:55:56.255000+00:00",  
      "legacy\_yacht\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-10-12T20:32:50.969000+00:00",  
      "updated\_at": "2026-10-12T21:55:56.255000+00:00"  
    }  
  \]  
}

`ET /v2/catalog/yachts/{yacht_id}/amenities`

### **1\. What does this endpoint do?**

It retrieves the amenities associated with a yacht for display on the public booking website

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/amenities' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Respome   
{  
  "amenities": \[  
    {  
      "amenity\_id": "12f6942e-4e80-423f-93f6-55b025e3999d",  
      "name": "Snorkel Gear",  
      "icon": null,  
      "amenity\_group": "water\_toys",  
      "is\_filterable": true,  
      "status": "active",  
      "quantity": null,  
      "note": null  
    }  
  \]  
} 

`GET /v2/catalog/yacht-categories`

### **1\. What does this endpoint do?**

It retrieves the yacht categories available for display on the public booking websit

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/yacht-categories' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "yacht\_categories": \[  
    {  
      "id": "a4df7d66-c1e5-4274-82c8-79c2e6e66bd2",  
      "company\_id": "be-co-kokomo",  
      "name": "Premium Motor Yacht",  
      "slug": "power-yacht",  
      "hull\_type": "monohull",  
      "propulsion": "power",  
      "display\_order": 0,  
      "icon": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-15T21:07:08+00:00",  
      "updated\_at": "2026-09-25T19:26:53+00:00"  
    },  
    {  
      "id": "b8bceecb-9915-4159-b089-9af57511ac1b",  
      "company\_id": "be-co-kokomo",  
      "name": "Sailing Catamaran",  
      "slug": "sailing-catamaran",  
      "hull\_type": "catamaran",  
      "propulsion": "sail",  
      "display\_order": 0,  
      "icon": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-15T21:06:12+00:00",  
      "updated\_at": "2026-09-15T21:06:12+00:00"  
    },  
    {  
      "id": "cef4c8ca-7ae8-47ef-9f4e-fe49fbb3c2a4",  
      "company\_id": "be-co-kokomo",  
      "name": "Luxury Motor Yacht",  
      "slug": "luxury-motor-yacht",  
      "hull\_type": "monohull",  
      "propulsion": "power",  
      "display\_order": 4,  
      "icon": "motor-yacht",  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-25T19:22:03+00:00",  
      "updated\_at": "2026-09-25T19:22:03+00:00"  
    }  
  \]  
} 

## **`GET /v2/catalog/amenities`**

Feature: Retrieve Amenities for the Public Booking Website

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/amenities' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "amenities": \[  
    {  
      "id": "f02685c0-5e36-44c9-9f26-a083a151b589",  
      "company\_id": "be-co-kokomo",  
      "name": "Fishing Equipment",  
      "icon": "fishing",  
      "amenity\_group": "water\_toys",  
      "is\_filterable": true,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-27T11:21:01+00:00",  
      "updated\_at": "2026-09-27T11:21:01+00:00"  
    },  
    {  
      "id": "aa0ef0b6-6b78-48b4-a44e-172cb72a5170",  
      "company\_id": "be-co-kokomo",  
      "name": "Floating Mat",  
      "icon": null,  
      "amenity\_group": "water\_toys",  
      "is\_filterable": true,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-15T21:09:00+00:00",  
      "updated\_at": "2026-09-27T11:23:11+00:00"  
    },  
    {  
      "id": "d62033fb-0262-439b-a7ca-defc1caea429",  
      "company\_id": "be-co-kokomo",  
      "name": "Paddleboard",  
      "icon": "paddleboard",  
      "amenity\_group": "water\_toys",  
      "is\_filterable": true,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-27T11:15:54+00:00",  
      "updated\_at": "2026-09-27T11:15:54+00:00"  
    },  
    {  
      "id": "12f6942e-4e80-423f-93f6-55b025e3999d",  
      "company\_id": "be-co-kokomo",  
      "name": "Snorkel Gear",  
      "icon": null,  
      "amenity\_group": "water\_toys",  
      "is\_filterable": true,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-12T20:27:06+00:00",  
      "updated\_at": "2026-10-12T20:27:06+00:00"  
    }  
  \]  
} 

## **`ET /v2/catalog/tour-types`**

Feature: Retrieve Tour Types for the Public Booking Website

Now we'll test whether Aquasync displays the charter experiences created by the administrator.

### **1\. What does this API do?**

This endpoint retrieves published Tour Types that can be displayed on the customer-facing booking website.

Example: We previously created and published a Tour Type called Private Half-Day Charter

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/tour-types' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "tour\_types": \[  
    {  
      "id": "be-tt-half-day-charter",  
      "company\_id": "be-co-kokomo",  
      "name": "Half-Day Charter",  
      "slug": "half-day-charter",  
      "description": "A private half-day yacht charter experience.",  
      "family": "charter",  
      "duration\_minutes": 240,  
      "min\_turnaround\_minutes": 30,  
      "setup\_minutes": 15,  
      "breakdown\_minutes": 15,  
      "charter\_mode": "exclusive",  
      "default\_capacity": 12,  
      "booking\_window\_days": 120,  
      "cutoff\_minutes": 60,  
      "min\_lead\_time\_minutes": 120,  
      "eligible\_category\_ids": null,  
      "deposit\_policy\_id": null,  
      "cancellation\_policy\_id": null,  
      "status": "published",  
      "published\_at": "2026-08-19T22:19:44.578000+00:00",  
      "legacy\_tour\_type\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-08-19T22:00:53.667000+00:00",  
      "updated\_at": "2026-08-19T22:19:44.578000+00:00"  
    },  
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
    },  
    {  
      "id": "be-tt-day",  
      "company\_id": "be-co-kokomo",  
      "name": "Sandbox Day Cruise",  
      "slug": null,  
      "description": null,  
      "family": "private\_charter",  
      "duration\_minutes": 180,  
      "min\_turnaround\_minutes": 30,  
      "setup\_minutes": 30,  
      "breakdown\_minutes": 30,  
      "charter\_mode": "shared",  
      "default\_capacity": 12,  
      "booking\_window\_days": 120,  
      "cutoff\_minutes": 120,  
      "min\_lead\_time\_minutes": 60,  
      "eligible\_category\_ids": null,  
      "deposit\_policy\_id": null,  
      "cancellation\_policy\_id": null,  
      "status": "published",  
      "published\_at": "2026-08-13T11:03:01.123000+00:00",  
      "legacy\_tour\_type\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-08-13T11:03:01.123000+00:00",  
      "updated\_at": "2026-08-13T11:03:01.123000+00:00"  
    },  
    {  
      "id": "be-tt-sunset",  
      "company\_id": "be-co-kokomo",  
      "name": "Sandbox Sunset Sail",  
      "slug": null,  
      "description": null,  
      "family": "sunset\_cruise",  
      "duration\_minutes": 120,  
      "min\_turnaround\_minutes": 45,  
      "setup\_minutes": 45,  
      "breakdown\_minutes": 45,  
      "charter\_mode": "exclusive",  
      "default\_capacity": 22,  
      "booking\_window\_days": 180,  
      "cutoff\_minutes": 180,  
      "min\_lead\_time\_minutes": 120,  
      "eligible\_category\_ids": null,  
      "deposit\_policy\_id": null,  
      "cancellation\_policy\_id": null,  
      "status": "published",  
      "published\_at": "2026-08-13T11:03:01.123000+00:00",  
      "legacy\_tour\_type\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-08-13T11:03:01.123000+00:00",  
      "updated\_at": "2026-08-13T11:03:01.123000+00:00"  
    },  
    {  
      "id": "a6770336-748f-4259-a3b1-94ba1e6d6c95",  
      "company\_id": "be-co-kokomo",  
      "name": "Sunset Sail",  
      "slug": "sunset-sail",  
      "description": "Enjoy a relaxing sunset sailing experience with scenic views and time on the water.",  
      "family": "sailing",  
      "duration\_minutes": 120,  
      "min\_turnaround\_minutes": 30,  
      "setup\_minutes": 15,  
      "breakdown\_minutes": 15,  
      "charter\_mode": "shared",  
      "default\_capacity": 12,  
      "booking\_window\_days": 120,  
      "cutoff\_minutes": 60,  
      "min\_lead\_time\_minutes": 120,  
      "eligible\_category\_ids": \[  
        "b8bceecb-9915-4159-b089-9af57511ac1b"  
      \],  
      "deposit\_policy\_id": "a4cdfbfb-9425-4ece-b78c-b9c3d5480228",  
      "cancellation\_policy\_id": "2f83924a-2270-4ae4-8532-a1f2de22681d",  
      "status": "published",  
      "published\_at": "2026-09-28T21:01:48.256000+00:00",  
      "legacy\_tour\_type\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-09-27T12:56:22.654000+00:00",  
      "updated\_at": "2026-09-28T21:01:48.256000+00:00"  
    }  
  \]  
} 

**GET**  
[/v2/catalog/tour-types/{tour\_type\_id}/add-ons](http://127.0.0.1:8000/docs#/catalog/list_tour_type_add_ons_v2_catalog_tour_types__tour_type_id__add_ons_get)  
List Tour Type Add Ons

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/tour-types/be-tt-half-day-charter/add-ons' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "add\_ons": \[  
    {  
      "add\_on\_id": "d1a5edf7-fffc-486a-a1cc-c6e10af4b50a",  
      "name": "Jet Ski",  
      "slug": "jet-ski",  
      "description": "Jet Ski rental for the tour",  
      "category": "water\_sports",  
      "price\_cents": 35000,  
      "currency": "usd",  
      "price\_basis": "flat",  
      "taxable": true,  
      "min\_quantity": 1,  
      "max\_quantity": 2,  
      "lead\_time\_minutes": 30,  
      "extends\_duration\_minutes": 0,  
      "is\_required": false,  
      "is\_default": false  
    },  
    {  
      "add\_on\_id": "e0ad16ba-30cc-4743-b151-1494f0d47b3b",  
      "name": "Jet Ski",  
      "slug": null,  
      "description": null,  
      "category": "jetski",  
      "price\_cents": 5500,  
      "currency": "usd",  
      "price\_basis": "per\_person",  
      "taxable": true,  
      "min\_quantity": 0,  
      "max\_quantity": 12,  
      "lead\_time\_minutes": 0,  
      "extends\_duration\_minutes": 0,  
      "is\_required": false,  
      "is\_default": false  
    }  
  \]  
} 

## **`GET /v2/catalog/offerings`**

Feature: Retrieve Yacht Charter Offerings for the Public Booking Website.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/offerings?yacht\_id=1c82ebfa-93fc-4c10-a456-5033f7e4c4b7' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

{  
  "offerings": \[  
    {  
      "id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "company\_id": "be-co-kokomo",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "capacity\_override": 12,  
      "min\_party\_size": 2,  
      "max\_party\_size": 12,  
      "operating\_season\_starts\_on": "2026-10-01",  
      "operating\_season\_ends\_on": "2027-12-31",  
      "departure\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
      "departure\_latitude": 25.7617,  
      "departure\_longitude": \-80.1918,  
      "headline": "Private Half-Day Charter aboard Wanderlust",  
      "status": "active",  
      "published\_at": "2026-10-13T22:01:18.314000+00:00",  
      "created\_at": "2026-10-13T21:49:12.794000+00:00",  
      "updated\_at": "2026-10-13T22:01:18.314000+00:00",  
      "yacht\_name": "Wanderlust",  
      "capacity\_max\_guests": 12,  
      "yacht\_status": "active",  
      "tour\_type\_name": "Private Half-Day Charter",  
      "duration\_minutes": 240,  
      "charter\_mode": "exclusive",  
      "tour\_type\_status": "published"  
    }  
  \]  
} 

GET /v2/catalog/offerings/{offering\_id} 

This endpoint retrieves the details of one particular yacht experience.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "company\_id": "be-co-kokomo",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "capacity\_override": 12,  
  "min\_party\_size": 2,  
  "max\_party\_size": 12,  
  "operating\_season\_starts\_on": "2026-10-01",  
  "operating\_season\_ends\_on": "2027-12-31",  
  "departure\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
  "departure\_latitude": 25.7617,  
  "departure\_longitude": \-80.1918,  
  "headline": "Private Half-Day Charter aboard Wanderlust",  
  "deposit\_policy\_id": null,  
  "cancellation\_policy\_id": null,  
  "status": "active",  
  "published\_at": "2026-10-13T22:01:18.314000+00:00",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T21:49:12.794000+00:00",  
  "updated\_at": "2026-10-13T22:01:18.314000+00:00"  
} 

**GET**  
[/v2/catalog/pickup-locations](http://127.0.0.1:8000/docs#/catalog/list_pickup_locations_v2_catalog_pickup_locations_get)  
List Pickup Locations

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/catalog/pickup-locations?region\_id=ac162bc2-75dc-4682-969d-7926862bd28d' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'   
Response 

{  
  "pickup\_locations": \[  
    {  
      "id": "40f0fbd2-ff91-4c4c-9ce9-871570752109",  
      "company\_id": "be-co-kokomo",  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "name": "Marina Jack",  
      "address": "2 Marina Plaza, Sarasota, FL 34236",  
      "latitude": 27.3364,  
      "longitude": \-82.5458,  
      "surcharge\_cents": 0,  
      "travel\_time\_minutes": 0,  
      "is\_active": true,  
      "created\_at": "2026-09-28T20:56:42+00:00",  
      "updated\_at": "2026-09-28T20:56:42+00:00"  
    }  
  \]  
} 