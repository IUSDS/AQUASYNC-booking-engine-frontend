## **POST Crew Unavailability**

API: `POST /v2/admin/crew/{crew_id}/unavailability`

Purpose: Mark a captain unavailable for a particular period.

Practical example: Danaa takes a vacation from November 10–17, 2026\. Aquasync should consider Danaa unavailable for crew assignments during that perio

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/fba30ea7-63b3-4e6d-a000-18c9068befd5/unavailability' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "starts\_at": "2026-11-10T00:00:00Z",  
  "ends\_at": "2026-11-17T00:00:00Z",  
  "reason": "Vacation"  
}  
' 

Response 

{  
  "id": "60deafc2-6962-4675-bfac-d07a505e59cf",  
  "company\_id": "be-co-kokomo",  
  "crew\_member\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "starts\_at": "2026-11-10T00:00:00+00:00",  
  "ends\_at": "2026-11-17T00:00:00+00:00",  
  "reason": "Vacation",  
  "notes": null,  
  "created\_at": "2026-10-18T14:55:18+00:00",  
  "updated\_at": "2026-10-18T14:55:18+00:00"  
} 

## **GET Crew Unavailability**

API: `GET /v2/admin/crew/{crew_id}/unavailability`

Purpose: Retrieve all periods when a crew member is unavailable.

	curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/fba30ea7-63b3-4e6d-a000-18c9068befd5/unavailability' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "unavailability": \[  
    {  
      "id": "60deafc2-6962-4675-bfac-d07a505e59cf",  
      "company\_id": "be-co-kokomo",  
      "crew\_member\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
      "starts\_at": "2026-11-10T00:00:00+00:00",  
      "ends\_at": "2026-11-17T00:00:00+00:00",  
      "reason": "Vacation",  
      "notes": null,  
      "created\_at": "2026-10-18T14:55:18+00:00",  
      "updated\_at": "2026-10-18T14:55:18+00:00"  
    }  
  \]  
} 

**DELETE**  
[/v2/admin/crew/{crew\_member\_id}/unavailability/{block\_id}](http://127.0.0.1:8000/docs#/admin-crew/remove_unavailability_v2_admin_crew__crew_member_id__unavailability__block_id__delete)  
Remove Unavailability  
