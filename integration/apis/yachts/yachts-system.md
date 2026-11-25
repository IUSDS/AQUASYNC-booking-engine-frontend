YACHTS

### **What is a Yacht?**

A **Yacht** represents an actual physical boat that the company owns or operates.

For example:

Yacht Category  
    ↓  
Sailing Catamaran  
    ↓  
Yacht  
    ↓  
Serenity

* **Category** \= what type of boat it is.  
* **Yacht** \= the actual individual boat.  
* **Specification** \= technical details about that yacht.  
* **Documents** \= required certificates for that yacht.  
* **Amenities** \= optional features/equipment shown for the yacht.

### **Yacht creation flow**

A new yacht is created as **`draft`**.

Create Yacht  
     ↓  
   Draft  
     ↓  
Add Category  
     ↓  
Add Specification  
     ↓  
Add Mandatory Certificates  
     ↓  
Ready to Publish  
     ↓  
PATCH /admin/yachts/{id}  
{ "status": "active" }  
     ↓  
   Active

### **What is required to publish?**

Only **3 things** are required:

1. **Category**  
2. **Specification**  
3. **Mandatory certificates** that are still valid/not expired

**Amenities are optional.** A yacht with no amenities can still be published. It simply won't appear when customers filter yachts by amenities.

### **Important: Active does not happen automatically**

Even after all required information is completed, the yacht remains `draft`.

Someone must explicitly publish it:

PATCH /admin/yachts/{id}

with:

{  
  "status": "active"  
}

**POST**  
[/v2/admin/yachts](http://127.0.0.1:8000/docs#/admin-catalog/create_yacht_v2_admin_yachts_post)  
Create Yacht

Curls 

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "Wanderlust",  
  "slug": "wanderlust",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "fleet\_id": "9daed031-d77f-499c-86e1-e8905eed8449",  
  "category\_id": "b8bceecb-9915-4159-b089-9af57511ac1b",  
  "home\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
  "capacity\_max\_guests": 12,  
  "turnaround\_minutes": 45  
}  
' 

response  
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
  "status": "draft",  
  "published\_at": null,  
  "legacy\_yacht\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-12T20:32:50.969000+00:00",  
  "updated\_at": "2026-10-12T20:32:50.969000+00:00"  
} 

**GET**  
[/v2/admin/yachts](http://127.0.0.1:8000/docs#/admin-catalog/list_yachts_v2_admin_yachts_get)  
List Yachts

{  
      "id": "1d99c978-3369-4ce0-a0b8-b68f8ea8d252",  
      "company\_id": "be-co-kokomo",  
      "region\_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",  
      "fleet\_id": "86c43b91-5dd8-46ae-bd3c-c2253517619b",  
      "category\_id": "b8bceecb-9915-4159-b089-9af57511ac1b",  
      "home\_marina\_id": "f9e00e7c-f7bb-4a95-977f-fe0e9db07565",  
      "name": "one and only",  
      "slug": null,  
      "capacity\_max\_guests": 10,  
      "turnaround\_minutes": 0,  
      "timezone": null,  
      "status": "active",  
      "published\_at": "2026-09-16T11:37:50.727000+00:00",  
      "legacy\_yacht\_id": null,  
      "archived\_at": null,  
      "created\_at": "2026-09-16T11:19:54.651000+00:00",  
      "updated\_at": "2026-09-16T11:37:50.727000+00:00"  
    },

**GET**  
[/v2/admin/yachts/{yacht\_id}](http://127.0.0.1:8000/docs#/admin-catalog/get_yacht_v2_admin_yachts__yacht_id__get)  
Get Yacht

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/adcea40a-629e-41e0-b95d-a22c401f5819' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "id": "adcea40a-629e-41e0-b95d-a22c401f5819",  
  "company\_id": "be-co-kokomo",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "fleet\_id": "1d36653a-ad1f-4c60-bb79-563d0d456f85",  
  "category\_id": "cef4c8ca-7ae8-47ef-9f4e-fe49fbb3c2a4",  
  "home\_marina\_id": "7526a557-9a8b-4ff4-a695-b4b58a70ff35",  
  "name": "one and onlyy",  
  "slug": "only",  
  "capacity\_max\_guests": 12,  
  "turnaround\_minutes": 30,  
  "timezone": "America/New\_York",  
  "status": "draft",  
  "published\_at": null,  
  "legacy\_yacht\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-09-25T19:51:32.272000+00:00",  
  "updated\_at": "2026-09-25T19:51:32.272000+00:00"  
} 

 And same patch endpoints to update the existing yachts