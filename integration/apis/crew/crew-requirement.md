## **POST Crew Requirement**

API: `POST /v2/admin/crew-requirements`

Purpose: Define which crew members are required for a particular yacht, Tour Type, or Offering.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/crew-requirements' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "scope\_type": "yacht",  
  "scope\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "role": "captain",  
  "quantity": 1,  
  "is\_mandatory": true  
}  
' 

Response 

{  
  "id": "a1c6c86b-f243-4f10-ab70-5da32f44b7ce",  
  "company\_id": "be-co-kokomo",  
  "scope\_type": "yacht",  
  "scope\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "role": "captain",  
  "quantity": 1,  
  "is\_mandatory": true,  
  "required\_above\_guest\_count": null,  
  "required\_above\_duration\_minutes": null,  
  "notes": null,  
  "created\_at": "2026-10-18T14:58:36+00:00",  
  "updated\_at": "2026-10-18T14:58:36+00:00"  
} 

**GET Crew Requirements**

API: `GET /v2/admin/crew-requirements`

Purpose: Retrieve the crew requirements

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/crew-requirements' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "requirements": \[  
    {  
      "id": "a1c6c86b-f243-4f10-ab70-5da32f44b7ce",  
      "company\_id": "be-co-kokomo",

      "scope\_type": "yacht",  
      "scope\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "role": "captain",  
      "quantity": 1,  
      "is\_mandatory": true,  
      "required\_above\_guest\_count": null,  
      "required\_above\_duration\_minutes": null,  
      "notes": null,  
      "created\_at": "2026-10-18T14:58:36+00:00",  
      "updated\_at": "2026-10-18T14:58:36+00:00"  
    }  
  \]  
} 

`PATCH /v2/admin/crew-requirements/{requirement_id}`

Purpose: Modify an existing crew requirement

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/crew-requirements/a1c6c86b-f243-4f10-ab70-5da32f44b7ce' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "quantity": 1,  
  "is\_mandatory": true  
}  
' 

Response 

{  
  "id": "a1c6c86b-f243-4f10-ab70-5da32f44b7ce",  
  "company\_id": "be-co-kokomo",  
  "scope\_type": "yacht",  
  "scope\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "role": "captain",  
  "quantity": 1,  
  "is\_mandatory": true,  
  "required\_above\_guest\_count": null,  
  "required\_above\_duration\_minutes": null,  
  "notes": null,  
  "created\_at": "2026-10-18T14:58:36+00:00",  
  "updated\_at": "2026-10-18T15:03:37+00:00"  
} 

**DELETE**  
[/v2/admin/crew-requirements/{requirement\_id}](http://127.0.0.1:8000/docs#/admin-crew/delete_requirement_v2_admin_crew_requirements__requirement_id__delete)  
Delete Requirement

`GET /v2/admin/offerings/{offering_id}/crew-requirements`

Purpose: Determine the crew required for a particular charter offering.

### **Practical example**

A customer wants to book Wanderlust for a four-hour charter with eight guests.

Aquasync checks the applicable crew requirements based on the yacht, Tour Type, and Offering

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/admin/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f/crew-requirements' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{

  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

  "party\_size": null,

  "duration\_minutes": null,

  "requirements": \[

    {

      "role": "captain",

      "quantity": 1,

      "is\_mandatory": true,

      "source": "yacht",

      "source\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "requirement\_id": "a1c6c86b-f243-4f10-ab70-5da32f44b7ce"

    }

  \],

  "totals\_by\_role": {

    "captain": 1

  },

  "total\_crew\_required": 1,

  "declared": \[

    {

      "id": "a1c6c86b-f243-4f10-ab70-5da32f44b7ce",

      "company\_id": "be-co-kokomo",

      "scope\_type": "yacht",

      "scope\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "role": "captain",

      "quantity": 1,

      "is\_mandatory": true,

      "required\_above\_guest\_count": null,

      "required\_above\_duration\_minutes": null,

      "notes": null,

      "created\_at": "2026-10-18T14:58:36+00:00",

      "updated\_at": "2026-10-18T15:03:37+00:00"

    }

  \]

} 

**GET**

[/v2/admin/bookings/{booking\_id}/crew-candidates](http://127.0.0.1:8000/docs#/admin-crew/list_crew_candidates_v2_admin_bookings__booking_id__crew_candidates_get)

List Crew Candidates

.it tell us  crew available on the particular booking

