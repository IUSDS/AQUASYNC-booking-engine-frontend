ALSO THERE WILL BE A DOCUMENT UPLOAD ENDPOINT WHICH IS PENDING   
AND THIS ENDPOINT BASICALLY  STORE THE DATE OF THE YACHTS WHEN IT WAS ISSUED AND WHEN IT WILL EXPIRE

The important part is **mandatory documents**.

If a yacht has a mandatory certificate that has expired, the yacht **cannot be published/activated** until the certificate is valid.

**POST**  
[/v2/admin/yachts/{yacht\_id}/documents](http://127.0.0.1:8000/docs#/admin-catalog/create_yacht_document_v2_admin_yachts__yacht_id__documents_post)  
Create Yacht Document

Curls   
curl \-X 'POST' \\  
  curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/documents' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "kind": "insurance",  
  "reference": "POL-99812",  
  "issuing\_body": "Lloyds",  
  "is\_mandatory": true,  
  "issued\_on": "2026-01-01",  
  "expires\_on": "2027-03-31"  
}  
' 

Response   
{  
{  
  "id": "de93c1a8-6e56-4ed1-b8e6-7eb1b55679d4",  
  "company\_id": "be-co-kokomo",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "kind": "insurance",  
  "reference": "POL-99812",  
  "issuing\_body": "Lloyds",  
  "is\_mandatory": true,  
  "issued\_on": "2026-01-01",  
  "expires\_on": "2027-03-31",  
  "document\_url": null,  
  "created\_at": "2026-10-12T21:22:31+00:00",  
  "updated\_at": "2026-10-12T21:22:31+00:00"  
}   
}   
**GET**  
[/v2/admin/yachts/{yacht\_id}/documents](http://127.0.0.1:8000/docs#/admin-catalog/list_yacht_documents_v2_admin_yachts__yacht_id__documents_get)  
List Yacht Document

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/documents' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "documents": \[  
    {  
      "id": "de93c1a8-6e56-4ed1-b8e6-7eb1b55679d4",  
      "company\_id": "be-co-kokomo",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "kind": "insurance",  
      "reference": "POL-99812",  
      "issuing\_body": "Lloyds",  
      "is\_mandatory": true,  
      "issued\_on": "2026-01-01",  
      "expires\_on": "2027-03-31",  
      "document\_url": null,  
      "created\_at": "2026-10-12T21:22:31+00:00",  
      "updated\_at": "2026-10-12T21:22:31+00:00"  
    }  
  \]  
} 

**PATCH**  
[/v2/admin/yachts/{yacht\_id}/documents/{document\_id}](http://127.0.0.1:8000/docs#/admin-catalog/update_yacht_document_v2_admin_yachts__yacht_id__documents__document_id__patch)  
Update Yacht Document

This endpoint updates the existing yacht document 

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/adcea40a-629e-41e0-b95d-a22c401f5819/documents/bd29f105-368f-48d4-9433-c987bd44d1fa' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "expires\_on": "2040-09-27"  
}' 

Response 

{  
  "id": "bd29f105-368f-48d4-9433-c987bd44d1fa",  
  "company\_id": "be-co-kokomo",  
  "yacht\_id": "adcea40a-629e-41e0-b95d-a22c401f5819",  
  "kind": "insurance",  
  "reference": "INS-2026-45821",  
  "issuing\_body": "ABC Marine Insurance",  
  "is\_mandatory": true,  
  "issued\_on": "2026-01-15",  
  "expires\_on": "2040-09-27",  
  "document\_url": null,  
  "created\_at": "2026-09-27T10:44:06+00:00",  
  "updated\_at": "2026-09-27T10:54:03+00:00"  
} 

**GET**  
[/v2/admin/yacht-documents/expiring](http://127.0.0.1:8000/docs#/admin-catalog/list_expiring_yacht_documents_v2_admin_yacht_documents_expiring_get)  
List Expiring Yacht Documents

This endpoint list all the expiring yacht

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-documents/expiring?within\_days=365' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "documents": \[  
    {  
      "id": "de93c1a8-6e56-4ed1-b8e6-7eb1b55679d4",  
      "company\_id": "be-co-kokomo",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "kind": "insurance",  
      "reference": "POL-99812",  
      "issuing\_body": "Lloyds",  
      "is\_mandatory": true,  
      "issued\_on": "2026-01-01",  
      "expires\_on": "2027-03-31",  
      "document\_url": null,  
      "created\_at": "2026-10-12T21:22:31+00:00",  
      "updated\_at": "2026-10-12T21:22:31+00:00"  
    }  
  \]  
} 

Now that we have created the yacht and completed its yacht specifications and required documents, we can proceed with publishing it. To publish the yacht, we can use the Update Yacht endpoint with the `yacht_id` and update the `status` to `active`.

**PATCH**

[/v2/admin/yachts/{yacht\_id}](http://127.0.0.1:8000/docs#/admin-catalog/update_yacht_v2_admin_yachts__yacht_id__patch)

Update Yacht

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/adcea40a-629e-41e0-b95d-a22c401f5819' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{   
  "status": "active"  
}' 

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
  "status": "active",  
  "published\_at": "2026-09-27T11:01:10.037000+00:00",  
  "legacy\_yacht\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-09-25T19:51:32.272000+00:00",  
  "updated\_at": "2026-09-27T11:01:10.037000+00:00"  
} 

