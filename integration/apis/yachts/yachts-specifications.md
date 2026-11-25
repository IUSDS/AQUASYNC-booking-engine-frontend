### **PUT `/v2/admin/yachts/{yacht_id}/specification`**

**Purpose:**  
 Adds or replaces the **specification details** of an existing yacht.

In your example, the yacht ID is:

curl \-X 'PUT' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/specification' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "length\_ft": 42,  
  "beam\_ft": 23,  
  "draft\_ft": 4,  
  "builder": "BALI",  
  "year\_built": 2021,  
  "cabins": 4,  
  "heads": 4,  
  "insured\_max\_guests": 12,  
  "fuel\_policy": "included",  
  "engine\_count": 2  
}  
' 

RESPONSE   
{  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "company\_id": "be-co-kokomo",  
  "length\_ft": 42,  
  "beam\_ft": 23,  
  "draft\_ft": 4,  
  "displacement\_lb": null,  
  "air\_draft\_ft": null,  
  "builder": "BALI",  
  "model": null,  
  "year\_built": 2021,  
  "year\_refit": null,  
  "hull\_id": null,  
  "registration\_number": null,  
  "flag\_state": null,  
  "engine\_make": null,  
  "engine\_count": 2,  
  "horsepower\_total": null,  
  "fuel\_type": null,  
  "fuel\_capacity\_gal": null,  
  "cruising\_speed\_kts": null,  
  "max\_speed\_kts": null,  
  "range\_nm": null,  
  "cabins": 4,  
  "berths": null,  
  "heads": 4,  
  "showers": null,  
  "water\_capacity\_gal": null,  
  "insured\_max\_guests": 12,  
  "uscg\_certified\_capacity": null,  
  "min\_crew": null,  
  "life\_jacket\_count": null,  
  "child\_life\_jacket\_count": null,  
  "fuel\_policy": "included",  
  "smoking\_allowed": null,  
  "pets\_allowed": null,  
  "shoes\_policy": null,  
  "accessibility\_notes": null,  
  "created\_at": "2026-10-12T20:37:21+00:00",  
  "updated\_at": "2026-10-12T20:37:21+00:00"  
}

**GET**  
[/v2/admin/yachts/{yacht\_id}/specification](http://127.0.0.1:8000/docs#/admin-catalog/get_yacht_specification_v2_admin_yachts__yacht_id__specification_get)  
Get Yacht Specification

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/specification' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'   
RESPONSE  
{  
{  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "company\_id": "be-co-kokomo",  
  "length\_ft": 42,  
  "beam\_ft": 23,  
  "draft\_ft": 4,  
  "displacement\_lb": null,  
  "air\_draft\_ft": null,  
  "builder": "BALI",  
  "model": null,  
  "year\_built": 2021,  
  "year\_refit": null,  
  "hull\_id": null,  
  "registration\_number": null,  
  "flag\_state": null,  
  "engine\_make": null,  
  "engine\_count": 2,  
  "horsepower\_total": null,  
  "fuel\_type": null,  
  "fuel\_capacity\_gal": null,  
  "cruising\_speed\_kts": null,  
  "max\_speed\_kts": null,  
  "range\_nm": null,  
  "cabins": 4,  
  "berths": null,  
  "heads": 4,  
  "showers": null,  
  "water\_capacity\_gal": null,  
  "insured\_max\_guests": 12,  
  "uscg\_certified\_capacity": null,  
  "min\_crew": null,  
  "life\_jacket\_count": null,  
  "child\_life\_jacket\_count": null,  
  "fuel\_policy": "included",  
  "smoking\_allowed": null,  
  "pets\_allowed": null,  
  "shoes\_policy": null,  
  "accessibility\_notes": null,  
  "created\_at": "2026-10-12T20:37:21+00:00",  
  "updated\_at": "2026-10-12T20:37:21+00:00"  
} 