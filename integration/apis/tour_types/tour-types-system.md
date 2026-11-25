### **We publish the Tour Type after we finish configuring everything required for it to be sellable.**

### **For your flow:**

### **Create Tour Type**

###       **↓**

###      **draft**

###       **↓**

### **Configure required details**

###       **↓**

### **Add cancellation policy**

###       **↓**

### **Add other settings / add-ons / questions / pickup locations**

###       **↓**

###    **Publish Tour Type**

###       **↓**

###    **published**

###       **↓**

### **Create Offering**

###   **1\. What is a Tour Type?**

A **Tour Type** is the actual experience/product you want to sell.

**POST**  
[/v2/admin/tour-types](http://127.0.0.1:8000/docs#/admin-catalog/create_tour_type_v2_admin_tour_types_post)  
Create Tour Type

## **`POST /v2/admin/tour-types`**

Feature: Create a Tour Type or Charter Experience

### **1\. What does this endpoint do?**

This endpoint creates a type of charter experience that Kokomo Charters can offer to customers.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "Private Half-Day Charter",  
  "family": "private\_charter",  
  "duration\_minutes": 240,  
  "charter\_mode": "exclusive",  
  "default\_capacity": 12,  
  "min\_turnaround\_minutes": 60,  
  "booking\_window\_days": 365,  
  "cutoff\_minutes": 1440,  
  "eligible\_category\_ids": \[  
    "b8bceecb-9915-4159-b089-9af57511ac1b"  
  \]  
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
  "deposit\_policy\_id": null,  
  "cancellation\_policy\_id": null,  
  "status": "draft",  
  "published\_at": null,  
  "legacy\_tour\_type\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-13T11:11:50.592000+00:00",  
  "updated\_at": "2026-10-13T11:11:50.592000+00:00"  
} 

 

**GET**  
[/v2/admin/tour-types](http://127.0.0.1:8000/docs#/admin-catalog/list_tour_types_v2_admin_tour_types_get)  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'   
Response   
{  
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
      "deposit\_policy\_id": null,  
      "cancellation\_policy\_id": null,  
      "status": "draft",  
      "published\_at": null,  
      "legacy\_tour\_type\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-10-13T11:11:50.592000+00:00",  
      "updated\_at": "2026-10-13T11:11:50.592000+00:00"  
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
      "id": "4580c491-34a8-448d-83f6-3c2a2a00b232",  
      "company\_id": "be-co-kokomo",  
      "name": "Sunset Sail",  
      "slug": null,  
      "description": null,  
      "family": null,  
      "duration\_minutes": 120,  
      "min\_turnaround\_minutes": 0,  
      "setup\_minutes": 0,  
      "breakdown\_minutes": 0,  
      "charter\_mode": "shared",  
      "default\_capacity": 12,  
      "booking\_window\_days": 120,  
      "cutoff\_minutes": 0,  
      "min\_lead\_time\_minutes": 0,  
      "eligible\_category\_ids": \[  
        "b8bceecb-9915-4159-b089-9af57511ac1b"  
      \],  
      "deposit\_policy\_id": null,  
      "cancellation\_policy\_id": null,  
      "status": "draft",  
      "published\_at": null,  
      "legacy\_tour\_type\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-09-16T10:29:55.827000+00:00",  
      "updated\_at": "2026-09-16T10:29:55.827000+00:00"  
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
[/v2/admin/tour-types/{tour\_type\_id}](http://127.0.0.1:8000/docs#/admin-catalog/get_tour_type_v2_admin_tour_types__tour_type_id__get)  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types/8a5b357b-d0d7-4a54-97ea-f860e195f7df' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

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
  "deposit\_policy\_id": null,  
  "cancellation\_policy\_id": null,  
  "status": "draft",  
  "published\_at": null,  
  "legacy\_tour\_type\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-13T11:11:50.592000+00:00",  
  "updated\_at": "2026-10-13T11:11:50.592000+00:00"  
}   
**PATCH**  
[/v2/admin/tour-types/{tour\_type\_id}](http://127.0.0.1:8000/docs#/admin-catalog/update_tour_type_v2_admin_tour_types__tour_type_id__patch)  
Update Tour Type

