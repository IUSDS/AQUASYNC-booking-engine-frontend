### **`POST /v2/admin/resources`**

Feature: Create and manage operational resources used during yacht charters.

### **1\. What is a resource in Aquasync?**

A resource is a limited piece of equipment or operational asset that the company owns or manages and may need for a charter.

For example, Kokomo might have four e-foils shared between multiple yachts

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/resources' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "E-foils",  
  "kind": "water\_toy",  
  "quantity\_owned": 4,  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d"  
}  
' 

Response   
{  
  "id": "204d2c50-40ef-4814-85ff-5da76674004c",  
  "company\_id": "be-co-kokomo",  
  "name": "E-foils",  
  "kind": "water\_toy",  
  "quantity\_owned": 4,  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T10:47:37+00:00",  
  "updated\_at": "2026-10-13T10:47:37+00:00"  
} 

`GET /v2/admin/resources`

List and filter resources

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/resources?region\_id=ac162bc2-75dc-4682-969d-7926862bd28d' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "resources": \[  
    {  
      "id": "204d2c50-40ef-4814-85ff-5da76674004c",  
      "company\_id": "be-co-kokomo",  
      "name": "E-foils",  
      "kind": "water\_toy",  
      "quantity\_owned": 4,  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-13T10:47:37+00:00",  
      "updated\_at": "2026-10-13T10:47:37+00:00"  
    },  
    {  
      "id": "9c357d77-1ca6-4d60-98f0-a534936fa67c",  
      "company\_id": "be-co-kokomo",  
      "name": "Paddleboards",  
      "kind": "water\_toy",  
      "quantity\_owned": 4,  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-28T09:31:05+00:00",  
      "updated\_at": "2026-09-28T09:31:05+00:00"  
    }  
  \]  
} 

## **Endpoint 42 — `PATCH /v2/admin/resources/{resource_id}`**

Phase 4 — Resource Management

Feature: Update Existing Resource Information

### **1\. What does this endpoint do?**

This endpoint allows the administrator to update a resource that has already been created in Aquasync.

For example, suppose Kokomo originally had 4 e-foils, but recently purchased 2 more.

Instead of creating another resource, the operator can update the existing resource's quantity from 4 to 6\.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/resources/204d2c50-40ef-4814-85ff-5da76674004c' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "E-foils",  
  "kind": "water\_toy",  
  "quantity\_owned": 6,  
  "status": "active"  
}' 

Response 

{  
  "id": "204d2c50-40ef-4814-85ff-5da76674004c",  
  "company\_id": "be-co-kokomo",  
  "name": "E-foils",  
  "kind": "water\_toy",  
  "quantity\_owned": 6,  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T10:47:37+00:00",  
  "updated\_at": "2026-10-13T10:54:06+00:00"  
} 

## **Next Endpoint 43 — Resource Usage**

`GET /v2/admin/resources/{resource_id}/usage`

This endpoint will show how many resources are owned and how many are committed during a selected date range.

For example, if Kokomo owns six e-foils and four are committed to charter operations, the usage report helps operators understand the remaining resource capacity.

