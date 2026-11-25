## **OST Create Customer**

API: `POST /v2/customers`

Module: Customer Management

### **What does this API do?**

This creates a customer profile in Aquasync.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/customers' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "full\_name": "test",  
  "email": "test",  
  "phone": "+19415550101",  
  "marketing\_consent": true  
}  
' 

Response 

{  
  "id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
  "company\_id": "be-co-kokomo",  
  "full\_name": "test",  
  "email": "test",  
  "phone": "+19415550101",  
  "company\_name": null,  
  "notes": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-18T15:12:34.033000+00:00",  
  "updated\_at": "2026-10-18T15:12:34.033000+00:00"  
} 

## **GET Customers**

API: `GET /v2/customers`

Purpose: Retrieve customer recor

ds stored in Aquasync.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/customers?limit=100\&offset=0' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "customers": \[  
    {  
      "id": "9693a4df-e593-4687-b003-514201c926a1",  
      "company\_id": "be-co-kokomo",  
      "full\_name": "Dana Ruiz",  
      "email": "dana@example.com",  
      "phone": "+1-941-555-0134",  
      "company\_name": null,  
      "notes": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-08-20T10:12:06.945000+00:00",  
      "updated\_at": "2026-08-20T10:12:06.945000+00:00"  
    },  
    {  
      "id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
      "company\_id": "be-co-kokomo",  
      "full\_name": "test",  
      "email": "test",  
      "phone": "+19415550101",  
      "company\_name": null,  
      "notes": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-18T15:12:34.033000+00:00",  
      "updated\_at": "2026-10-18T15:12:34.033000+00:00"  
    },  
    {  
      "id": "443b8af4-7141-4805-b7e9-ee084dcb457c",  
      "company\_id": "be-co-kokomo",  
      "full\_name": "Testuseransh",  
      "email": "test@example.com",  
      "phone": "+1 941 555 0100",  
      "company\_name": null,  
      "notes": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-20T10:22:01.901000+00:00",  
      "updated\_at": "2026-09-20T10:22:01.901000+00:00"  
    }  
  \]  
} 

GET Individual Customer   
API: `GET /v2/customers/{customer_id}` 

## **Endpoint 176 — PATCH Customer**

API: `PATCH /v2/customers/{customer_id}`

