## **Endpoint 111 — `POST /v2/admin/offerings`**

Feature: Create a Yacht Charter Offering

### **1\. What does this endpoint do?**

This endpoint connects a specific yacht to a specific tour type, creating an experience that can eventually be sold to customers.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/offerings' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "capacity\_override": 12,  
  "min\_party\_size": 2,  
  "max\_party\_size": 12,  
  "operating\_season\_starts\_on": "2026-10-01",  
  "operating\_season\_ends\_on": "2027-12-31",  
  "departure\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
  "headline": "Private Half-Day Charter aboard Wanderlust"  
}  
' 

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
  "status": "draft",  
  "published\_at": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-13T21:49:12.794000+00:00",  
  "updated\_at": "2026-10-13T21:49:12.794000+00:00"  
} 

## **Next: Endpoint 112 — `GET /v2/admin/offerings`**

Feature: List and Filter Yacht Offerings

This endpoint retrieves offerings belonging to your company.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/offerings?status=active' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

{  
  "offerings": \[  
    {  
      "id": "be-off-exclusive",  
      "company\_id": "be-co-kokomo",  
      "yacht\_id": "be-yc-exclusive",  
      "tour\_type\_id": "be-tt-sunset",  
      "capacity\_override": 22,  
      "min\_party\_size": 1,  
      "max\_party\_size": 22,  
      "operating\_season\_starts\_on": null,  
      "operating\_season\_ends\_on": null,  
      "departure\_marina\_id": null,  
      "departure\_latitude": 27.3364,  
      "departure\_longitude": \-82.5307,  
      "headline": "Sandbox Sunset Sail · Sandbox Exclusive 22",  
      "status": "active",  
      "published\_at": "2026-08-13T11:03:01.128000+00:00",  
      "created\_at": "2026-08-13T11:03:01.128000+00:00",  
      "updated\_at": "2026-08-13T11:03:01.128000+00:00",  
      "yacht\_name": "Sandbox Exclusive 22",  
      "capacity\_max\_guests": 22,  
      "yacht\_status": "active",  
      "tour\_type\_name": "Sandbox Sunset Sail",  
      "duration\_minutes": 120,  
      "charter\_mode": "exclusive",  
      "tour\_type\_status": "published"  
    },  
    {  
      "id": "be-off-shared",  
      "company\_id": "be-co-kokomo",  
      "yacht\_id": "be-yc-shared",  
      "tour\_type\_id": "be-tt-day",  
      "capacity\_override": 12,  
      "min\_party\_size": 1,  
      "max\_party\_size": 12,  
      "operating\_season\_starts\_on": null,  
      "operating\_season\_ends\_on": null,  
      "departure\_marina\_id": null,  
      "departure\_latitude": 27.3364,  
      "departure\_longitude": \-82.5307,  
      "headline": "Sandbox Day Cruise · Sandbox Shared 12",  
      "status": "active",  
      "published\_at": "2026-08-13T11:03:01.128000+00:00",  
      "created\_at": "2026-08-13T11:03:01.128000+00:00",  
      "updated\_at": "2026-08-13T11:03:01.128000+00:00",  
      "yacht\_name": "Sandbox Shared 12",  
      "capacity\_max\_guests": 12,  
      "yacht\_status": "active",  
      "tour\_type\_name": "Sandbox Day Cruise",  
      "duration\_minutes": 180,  
      "charter\_mode": "shared",  
      "tour\_type\_status": "published"  
    },  
    {  
      "id": "be-off-half-day-kokomo",  
      "company\_id": "be-co-kokomo",  
      "yacht\_id": "be-yc-premium",  
      "tour\_type\_id": "be-tt-half-day-charter",  
      "capacity\_override": 12,  
      "min\_party\_size": 1,  
      "max\_party\_size": 12,  
      "operating\_season\_starts\_on": "2026-08-20",  
      "operating\_season\_ends\_on": "2026-12-31",  
      "departure\_marina\_id": null,  
      "departure\_latitude": 27.3364,  
      "departure\_longitude": \-82.5307,  
      "headline": "Private Half-Day Charter",  
      "status": "active",  
      "published\_at": "2026-08-19T22:28:12.174000+00:00",  
      "created\_at": "2026-08-19T22:10:58.657000+00:00",  
      "updated\_at": "2026-08-19T22:28:12.174000+00:00",  
      "yacht\_name": "Serenity",  
      "capacity\_max\_guests": 22,  
      "yacht\_status": "active",  
      "tour\_type\_name": "Half-Day Charter",  
      "duration\_minutes": 240,  
      "charter\_mode": "exclusive",  
      "tour\_type\_status": "published"  
    }  
  \]  
} 

**GET**  
[/v2/admin/offerings/{offering\_id}](http://127.0.0.1:8000/docs#/admin-catalog/get_offering_v2_admin_offerings__offering_id__get)  
Get Offering

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f' \\  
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
  "status": "draft",  
  "published\_at": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-13T21:49:12.794000+00:00",  
  "updated\_at": "2026-10-13T21:49:12.794000+00:00"  
} 

## **Endpoint 114 — `PATCH /v2/admin/offerings/{offering_id}`**

Feature: Update and Activate a Yacht Charter Offering

### **1\. What does this endpoint do?**

This endpoint allows an administrator to update an existing offering, including changing its status from `draft` to `active`.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "status": "active"  
}  
' 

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

