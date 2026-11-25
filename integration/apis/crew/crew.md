POST /v2/admin/crew 

### **What does this API do?**

This endpoint creates a crew member's profile in the system.

For example, Kokomo can register a captain who may later be assigned to operate Wanderlust

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/crew' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "full\_name": "Danaa Reyes",  
  "email": "test@example.com",  
  "employment\_type": "staff",  
  "roles\_held": \["captain"\],  
  "notes": "Captain available for Wanderlust yacht charters.",  
  "status": "active"  
}  
'   
{  
  "id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "company\_id": "be-co-kokomo",  
  "full\_name": "Danaa Reyes",  
  "email": "test@example.com",  
  "phone": null,  
  "employment\_type": "staff",  
  "pay\_basis": null,  
  "max\_daily\_minutes": null,  
  "roles\_held": \[  
    "captain"  
  \],  
  "notes": "Captain available for Wanderlust yacht charters.",  
  "status": "active",  
  "deactivated\_at": null,  
  "created\_at": "2026-10-17T22:25:41+00:00",  
  "updated\_at": "2026-10-17T22:25:41+00:00"  
} 

**GET**  
[/v2/admin/crew](http://127.0.0.1:8000/docs#/admin-crew/list_crew_v2_admin_crew_get)  
List Crew

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/crew' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

{  
  "crew": \[  
    {  
      "id": "d3e6c45b-f8cf-48a5-b440-cfcae81c205f",  
      "company\_id": "be-co-kokomo",  
      "full\_name": "Dana Reyes",  
      "email": "dana@example.com",  
      "phone": null,  
      "employment\_type": "staff",  
      "pay\_basis": null,  
      "max\_daily\_minutes": null,  
      "roles\_held": \[\],  
      "notes": null,  
      "status": "active",  
      "deactivated\_at": null,  
      "created\_at": "2026-10-17T22:22:49+00:00",  
      "updated\_at": "2026-10-17T22:22:49+00:00"  
    },  
    {  
      "id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
      "company\_id": "be-co-kokomo",  
      "full\_name": "Danaa Reyes",  
      "email": "test@example.com",  
      "phone": null,  
      "employment\_type": "staff",  
      "pay\_basis": null,  
      "max\_daily\_minutes": null,  
      "roles\_held": \[  
        "captain"  
      \],  
      "notes": "Captain available for Wanderlust yacht charters.",  
      "status": "active",  
      "deactivated\_at": null,  
      "created\_at": "2026-10-17T22:25:41+00:00",  
      "updated\_at": "2026-10-17T22:25:41+00:00"  
    },  
    {  
      "id": "b70e4638-a3a7-4f54-9d0f-e836141bf60d",  
      "company\_id": "be-co-kokomo",  
      "full\_name": "Maria Alvarez",  
      "email": "maria@example.com",  
      "phone": null,  
      "employment\_type": "staff",  
      "pay\_basis": null,  
      "max\_daily\_minutes": null,  
      "roles\_held": \[  
        "captain"  
      \],  
      "notes": null,  
      "status": "active",  
      "deactivated\_at": null,  
      "created\_at": "2026-09-17T19:59:14+00:00",  
      "updated\_at": "2026-09-17T19:59:14+00:00"  
    }  
  \]  
} 

**GET**  
[/v2/admin/crew/{crew\_member\_id}](http://127.0.0.1:8000/docs#/admin-crew/get_crew_member_v2_admin_crew__crew_member_id__get)  
Get Crew Member  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/fba30ea7-63b3-4e6d-a000-18c9068befd5' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

{  
  "id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "company\_id": "be-co-kokomo",  
  "full\_name": "Danaa Reyes",  
  "email": "test@example.com",  
  "phone": null,  
  "employment\_type": "staff",  
  "pay\_basis": null,  
  "max\_daily\_minutes": null,  
  "roles\_held": \[  
    "captain"  
  \],  
  "notes": "Captain available for Wanderlust yacht charters.",  
  "status": "active",  
  "deactivated\_at": null,  
  "created\_at": "2026-10-17T22:25:41+00:00",  
  "updated\_at": "2026-10-17T22:25:41+00:00",  
  "certifications": \[\],  
  "qualifications": \[\],  
  "unavailability": \[\],  
  "expired\_mandatory\_certifications": \[\],  
  "evaluated\_on": "2026-10-18"  
} 

**PATCH**  
[/v2/admin/crew/{crew\_member\_id}](http://127.0.0.1:8000/docs#/admin-crew/update_crew_member_v2_admin_crew__crew_member_id__patch)  
Update Crew Member

## **`POST /v2/admin/crew/{crew_id}/certifications`**

Feature: Add a Certification to a Crew Member

This endpoint allows Kokomo Charters to record the professional licenses and certifications held by a captain or crew member.

### **1\. Why do we need this endpoint?**

Suppose we've created a captain named Danaa Reyes in Aquasync.

Before assigning Danaa to operate Wanderlust, Kokomo may need to verify that the captain has the appropriate qualifications.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/fba30ea7-63b3-4e6d-a000-18c9068befd5/certifications' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "kind": "USCG Master",  
  "reference": "TEST-MASTER-1188",  
  "issued\_on": "2026-01-01",  
  "expires\_at": "2028-01-01"  
}  
' 

Response 

{  
  "id": "953c2da9-7baf-4408-b742-55923676e056",  
  "company\_id": "be-co-kokomo",  
  "crew\_member\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "kind": "USCG Master",  
  "reference": "TEST-MASTER-1188",  
  "issuing\_body": null,  
  "is\_mandatory": true,  
  "issued\_at": null,  
  "expires\_at": "2028-01-01",  
  "document\_url": null,  
  "created\_at": "2026-10-17T22:32:36+00:00",  
  "updated\_at": "2026-10-17T22:32:36+00:00"  
} 

API: `PATCH /v2/admin/crew/{crew_id}/certifications/{cert_id}`

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/fba30ea7-63b3-4e6d-a000-18c9068befd5/certifications/953c2da9-7baf-4408-b742-55923676e056' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "expires\_at": "2029-01-01"  
}' 

{  
  "id": "953c2da9-7baf-4408-b742-55923676e056",  
  "company\_id": "be-co-kokomo",  
  "crew\_member\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "kind": "USCG Master",  
  "reference": "TEST-MASTER-1188",  
  "issuing\_body": null,  
  "is\_mandatory": true,  
  "issued\_at": null,  
  "expires\_at": "2029-01-01",  
  "document\_url": null,  
  "created\_at": "2026-10-17T22:32:36+00:00",  
  "updated\_at": "2026-10-18T14:43:33+00:00"  
} 

## **DELETE Crew Certification**

API: `DELETE /v2/admin/crew/{crew_id}/certifications/{cert_id}`

## **Assign Captain to Yacht**

API: `PUT /v2/admin/crew/{crew_id}/yachts/{yacht_id}`

Purpose: Associate a crew member with a particular yacht.

This is especially important for our Wanderlust testing.

### **Practical example**

We have created:

* Yacht: Wanderlust  
* Crew: Danaa Reyes  
* Role: Captain

Now we'll associate Danaa with Wanderlust so Aquasync knows this captain can be considered for that yacht.

curl \-X 'PUT' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/fba30ea7-63b3-4e6d-a000-18c9068befd5/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "priority": 100,  
  "notes": "Regular captain for Wanderlust charter operations."  
}  
' 

Response 

{  
  "company\_id": "be-co-kokomo",  
  "crew\_member\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "priority": 100,  
  "notes": "Regular captain for Wanderlust charter operations.",  
  "created\_at": "2026-10-18T14:49:27+00:00",  
  "updated\_at": "2026-10-18T14:49:27+00:00"  
} 

## **GET Crew Member's Yachts**

API: `GET /v2/admin/crew/{crew_id}/yachts`

Purpose: Retrieve the yachts associated with a particular crew member.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/fba30ea7-63b3-4e6d-a000-18c9068befd5/yachts' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "qualifications": \[  
    {  
      "company\_id": "be-co-kokomo",  
      "crew\_member\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "priority": 100,  
      "notes": "Regular captain for Wanderlust charter operations.",  
      "created\_at": "2026-10-18T14:49:27+00:00",  
      "updated\_at": "2026-10-18T14:49:27+00:00"  
    }  
  \]  
} 

**DELETE**  
[/v2/admin/crew/{crew\_member\_id}/yachts/{yacht\_id}](http://127.0.0.1:8000/docs#/admin-crew/remove_qualification_v2_admin_crew__crew_member_id__yachts__yacht_id__delete)  
Remove Qualification

