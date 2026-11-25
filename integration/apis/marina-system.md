A **marina** is a place where boats/yachts are **kept**   
POST /v2/admin/marinas

Purpose:  
This endpoint creates a new marina for the company.

For example, to create a marina in the Sarasota region:  
curl \-X 'POST' \\  
curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/marinas' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
   
{  
  "name": "Miami Test Marina",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "latitude": 25.7617,  
  "longitude": \-80.1918  
}  
' 

Response   
{  
  "id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
  "company\_id": "be-co-kokomo",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "name": "Miami Test Marina",  
  "latitude": 25.7617,  
  "longitude": \-80.1918,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-12T20:03:23+00:00",  
  "updated\_at": "2026-10-12T20:03:23+00:00"  
} 

Get 

### **GET `/v2/admin/marinas`**

**Purpose:**  
 This endpoint **gets all marinas belonging to the company**

Curls   
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/marinas' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "marinas": \[  
    {  
      "id": "f9e00e7c-f7bb-4a95-977f-fe0e9db07565",  
      "company\_id": "be-co-kokomo",  
      "region\_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",  
      "name": "Marina Jack",  
      "latitude": 27.3364,  
      "longitude": \-82.5307,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-15T21:03:42+00:00",  
      "updated\_at": "2026-09-15T21:03:42+00:00"  
    },  
    {  
      "id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
      "company\_id": "be-co-kokomo",  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "name": "Miami Test Marina",  
      "latitude": 25.7617,  
      "longitude": \-80.1918,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-12T20:03:23+00:00",  
      "updated\_at": "2026-10-12T20:03:23+00:00"  
    },  
    {  
      "id": "7526a557-9a8b-4ff4-a695-b4b58a70ff35",  
      "company\_id": "be-co-kokomo",  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "name": "test",  
      "latitude": 27.3364,  
      "longitude": \-82.5307,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-24T20:15:01+00:00",  
      "updated\_at": "2026-09-24T20:21:49+00:00"  
    }  
  \]  
} 

### **PATCH `/v2/admin/marinas/{marina_id}`**

**Purpose:**  
 This endpoint **updates an existing marina**.

Curls   
curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/marinas/7526a557-9a8b-4ff4-a695-b4b58a70ff35' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "test"  
}' 

Response   
{  
  "id": "7526a557-9a8b-4ff4-a695-b4b58a70ff35",  
  "company\_id": "be-co-kokomo",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "name": "test",  
  "latitude": 27.3364,  
  "longitude": \-82.5307,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-09-24T20:15:01+00:00",  
  "updated\_at": "2026-09-24T20:21:49+00:00"  
} 