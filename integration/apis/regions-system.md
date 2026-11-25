**Regions**

A Region represents a geographical operating area where the company offers its yacht services.

1–**`GET /v2/admin/regions`**

Its job is to **get/list all regions belonging to the current company**.

Curls   
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/regions' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "regions": \[  
    {  
      "id": "d084e550-8e60-43d0-b571-d2cffd7d9346",  
      "company\_id": "be-co-kokomo",  
      "name": "Sarasota",  
      "timezone": "America/New\_York",  
      "default\_latitude": \-90,  
      "default\_longitude": \-180,  
      "status": "active",  
      "created\_at": "2026-09-15T21:00:14.015000+00:00",  
      "updated\_at": "2026-09-15T21:00:14.015000+00:00"  
    },  
    {  
      "id": "be-rg-sarasota",  
      "company\_id": "be-co-kokomo",  
      "name": "Sarasota (sandbox)",  
      "timezone": "America/New\_York",  
      "default\_latitude": 27.5,  
      "default\_longitude": \-82.5307,  
      "status": "active",  
      "created\_at": "2026-08-13T11:03:01.113000+00:00",  
      "updated\_at": "2026-08-13T11:24:09.142000+00:00"  
    },  
    {  
      "id": "be-rg-sarasota2",  
      "company\_id": "be-co-kokomo",  
      "name": "Sarasota Bay",  
      "timezone": "America/New\_York",  
      "default\_latitude": 27.3364,  
      "default\_longitude": \-82.5307,  
      "status": "active",  
      "created\_at": "2026-08-19T21:46:12.514000+00:00",  
      "updated\_at": "2026-08-19T21:46:12.514000+00:00"  
    }  
  \]  
} 

2- **`POST /v2/admin/regions`**

This endpoint is used to **create a new region**.

 Curls   
{  
  "id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "company\_id": "be-co-kokomo",  
  "name": "Miami",  
  "timezone": "America/New\_York",  
  "default\_latitude": 27.3364,  
  "default\_longitude": \-82.5307,  
  "status": "active",  
  "created\_at": "2026-09-22T22:35:59.135000+00:00",  
  "updated\_at": "2026-09-22T22:35:59.135000+00:00"  
} 

Response  
{  
  "id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "company\_id": "be-co-kokomo",  
  "name": "Miami",  
  "timezone": "America/New\_York",  
  "default\_latitude": 27.3364,  
  "default\_longitude": \-82.5307,  
  "status": "active",  
  "created\_at": "2026-09-22T22:35:59.135000+00:00",  
  "updated\_at": "2026-09-22T22:35:59.135000+00:00"  
} 

3-**`PATCH /v2/admin/regions/{region_id}`**

This endpoint is used to **update an existing region**.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/regions/be-rg-sarasota2' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "Tampa Bay"   
}' 

Response   
{  
  "id": "be-rg-sarasota2",  
  "company\_id": "be-co-kokomo",  
  "name": "Tampa Bay",  
  "timezone": "America/New\_York",  
  "default\_latitude": 27.3364,  
  "default\_longitude": \-82.5307,  
  "status": "active",  
  "created\_at": "2026-08-19T21:46:12.514000+00:00",  
  "updated\_at": "2026-09-22T22:38:53.242000+00:00"  
} 