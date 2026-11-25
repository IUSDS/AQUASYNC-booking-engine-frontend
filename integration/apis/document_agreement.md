## **`OST /v2/admin/document-templates`**

Purpose: Create a reusable document template for Kokomo Charters.

### **1\. How does this API work?**

Suppose a customer books Wanderlust — Private Half-Day Charter.

Kokomo requires the customer to sign a Charter Agreement. Rather than creating the agreement manually for every booking, Aquasync can use a predefined template.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/document-templates' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "code": "KOKOMO\_CHARTER\_AGREEMENT",  
  "name": "Kokomo Charter Agreement",  
  "kind": "charter\_agreement",  
  "body": "I, {{customer\_name}}, acknowledge that I have read and agree to the terms and conditions of my charter aboard {{yacht\_name}} on {{starts\_at}}.",  
  "letterhead": "KOKOMO CHARTERS",  
  "signature\_block": "I have read and agree to the Charter Agreement and consent to sign.",  
  "status": "draft"  
}  
' 

Response 

{  
  "id": "c5a866f5-5f62-455f-8be3-0583437721d3",  
  "company\_id": "be-co-kokomo",  
  "code": "KOKOMO\_CHARTER\_AGREEMENT",  
  "version": 1,  
  "name": "Kokomo Charter Agreement",  
  "kind": "charter\_agreement",  
  "body": "I, {{customer\_name}}, acknowledge that I have read and agree to the terms and conditions of my charter aboard {{yacht\_name}} on {{starts\_at}}.",  
  "letterhead": "KOKOMO CHARTERS",  
  "signature\_block": "I have read and agree to the Charter Agreement and consent to sign.",  
  "status": "draft",  
  "published\_at": null,  
  "archived\_at": null,  
  "in\_use": false,  
  "created\_by": null,  
  "created\_at": "2026-10-17T20:46:43+00:00",  
  "updated\_at": "2026-10-17T20:46:43+00:00",  
  "merge\_fields": \[  
    "customer\_name",  
    "yacht\_name",  
    "starts\_at"  
  \]  
} 

## **`GET /v2/admin/document-templates`**

Feature: Retrieve All Document Templates

Curls 

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/admin/document-templates' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' 

{  
    "id": "c5a866f5-5f62-455f-8be3-0583437721d3",  
    "company\_id": "be-co-kokomo",  
    "code": "KOKOMO\_CHARTER\_AGREEMENT",  
    "version": 1,  
    "name": "Kokomo Charter Agreement",  
    "kind": "charter\_agreement",  
    "body": "I, {{customer\_name}}, acknowledge that I have read and agree to the terms and conditions of my charter aboard {{yacht\_name}} on {{starts\_at}}.",  
    "letterhead": "KOKOMO CHARTERS",  
    "signature\_block": "I have read and agree to the Charter Agreement and consent to sign.",  
    "status": "draft",  
    "published\_at": null,  
    "archived\_at": null,  
    "in\_use": false,  
    "created\_by": null,  
    "created\_at": "2026-10-17T20:46:43+00:00",  
    "updated\_at": "2026-10-17T20:46:43+00:00"  
  },

**GET**  
[/v2/admin/document-templates/{template\_id}](http://127.0.0.1:8000/docs#/admin-documents/get_template_v2_admin_document_templates__template_id__get)  
Get Template

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/document-templates/c5a866f5-5f62-455f-8be3-0583437721d3' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "id": "c5a866f5-5f62-455f-8be3-0583437721d3",  
  "company\_id": "be-co-kokomo",  
  "code": "KOKOMO\_CHARTER\_AGREEMENT",  
  "version": 1,  
  "name": "Kokomo Charter Agreement",  
  "kind": "charter\_agreement",  
  "body": "I, {{customer\_name}}, acknowledge that I have read and agree to the terms and conditions of my charter aboard {{yacht\_name}} on {{starts\_at}}.",  
  "letterhead": "KOKOMO CHARTERS",  
  "signature\_block": "I have read and agree to the Charter Agreement and consent to sign.",  
  "status": "draft",  
  "published\_at": null,  
  "archived\_at": null,  
  "in\_use": false,  
  "created\_by": null,  
  "created\_at": "2026-10-17T20:46:43+00:00",  
  "updated\_at": "2026-10-17T20:46:43+00:00",  
  "merge\_fields": \[  
    "customer\_name",  
    "yacht\_name",  
    "starts\_at"  
  \]  
} 

API: `PATCH /v2/admin/document-templates/{id}`

Purpose: Publish the Kokomo Charter Agreement so it can be used for charter bookings.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/document-templates/c5a866f5-5f62-455f-8be3-0583437721d3' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "status": "published"  
}  
' 

Response 

{  
  "id": "c5a866f5-5f62-455f-8be3-0583437721d3",  
  "company\_id": "be-co-kokomo",  
  "code": "KOKOMO\_CHARTER\_AGREEMENT",  
  "version": 1,  
  "name": "Kokomo Charter Agreement",  
  "kind": "charter\_agreement",  
  "body": "I, {{customer\_name}}, acknowledge that I have read and agree to the terms and conditions of my charter aboard {{yacht\_name}} on {{starts\_at}}.",  
  "letterhead": "KOKOMO CHARTERS",  
  "signature\_block": "I have read and agree to the Charter Agreement and consent to sign.",  
  "status": "published",  
  "published\_at": "2026-10-17T20:52:49+00:00",  
  "archived\_at": null,  
  "in\_use": false,  
  "created\_by": null,  
  "created\_at": "2026-10-17T20:46:43+00:00",  
  "updated\_at": "2026-10-17T20:52:49+00:00",  
  "merge\_fields": \[  
    "customer\_name",  
    "yacht\_name",  
    "starts\_at"  
  \]  
} 

## **Attach Document to Tour Type**

API: `POST /v2/admin/catalog/tour-types/{tour_type_id}/documents`

Purpose: Attach the Kokomo Charter Agreement to the Private Half-Day Charter experience

Response 

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/tour-types/8a5b357b-d0d7-4a54-97ea-f860e195f7df/documents' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "document\_template\_id": "c5a866f5-5f62-455f-8be3-0583437721d3",  
  "is\_required": true,  
  "required\_before\_confirmation": false  
}  
' 

Response   
{  
  "id": "0548f094-695d-4525-9f1b-286ab453459f",  
  "company\_id": "be-co-kokomo",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "document\_template\_id": "c5a866f5-5f62-455f-8be3-0583437721d3",  
  "is\_required": true,  
  "required\_before\_confirmation": false,  
  "sort\_order": 0,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-17T20:55:46+00:00",  
  "updated\_at": "2026-10-17T20:55:46+00:00"  
} 

**GET**

**/v2/admin/catalog/tour-types/{tour\_type\_id}/documents**

List Requirements

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/tour-types/8a5b357b-d0d7-4a54-97ea-f860e195f7df/documents?active\_only=true' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

\[  
  {  
    "id": "0548f094-695d-4525-9f1b-286ab453459f",  
    "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
    "document\_template\_id": "c5a866f5-5f62-455f-8be3-0583437721d3",  
    "is\_required": true,  
    "required\_before\_confirmation": false,  
    "sort\_order": 0,  
    "status": "active",  
    "code": "KOKOMO\_CHARTER\_AGREEMENT",  
    "version": 1,  
    "name": "Kokomo Charter Agreement",  
    "kind": "charter\_agreement",  
    "body": "I, {{customer\_name}}, acknowledge that I have read and agree to the terms and conditions of my charter aboard {{yacht\_name}} on {{starts\_at}}.",  
    "letterhead": "KOKOMO CHARTERS",  
    "signature\_block": "I have read and agree to the Charter Agreement and consent to sign.",  
    "template\_status": "published"  
  }  
\] 

**DELETE**  
[/v2/admin/catalog/tour-types/{tour\_type\_id}/documents/{template\_id}](http://127.0.0.1:8000/docs#/admin-documents/detach_document_v2_admin_catalog_tour_types__tour_type_id__documents__template_id__delete)  
Detach Documen  
