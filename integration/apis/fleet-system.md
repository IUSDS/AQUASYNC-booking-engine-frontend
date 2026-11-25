## **Fleet \= Group of Yachts**

A **fleet** is simply a way to **group multiple yachts together**.

Suppose your company has 6 boats:

Serenity  
Wanderlust  
Reel Deal  
Fish Tale  
Blue Runner  
Ocean Star

Instead of looking at all 6 as one big list, you can organize them:

Luxury Fleet  
   ├── Serenity  
   └── Wanderlust

Fishing Fleet  
   ├── Reel Deal  
   ├── Fish Tale  
   └── Blue Runner

Private Fleet  
   └── Ocean Star

So:

> **Fleet \= a group/category of yachts.**

**Yacht \= one boat**   
**Fleet \= group of boats**   
**Region \= where the boats operate** 

### **GET `/v2/admin/fleets`**

**Purpose:**  
 **This endpoint gets all fleets belonging to the current company**

 **For your response, it returns 2 fleets:**

**Azure Fleet**  
**Sarasota Fleet**

**CURLS**   
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/fleets' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

**RESPONSE**   
{  
  "fleets": \[  
    {  
      "id": "1d36653a-ad1f-4c60-bb79-563d0d456f85",  
      "company\_id": "be-co-kokomo",  
      "name": "Azure Fleet",  
      "code": "AZR",  
      "region\_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",  
      "home\_marina\_id": null,  
      "operating\_season\_id": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-24T19:57:28+00:00",  
      "updated\_at": "2026-09-24T19:57:28+00:00"  
    },  
    {  
      "id": "9daed031-d77f-499c-86e1-e8905eed8449",  
      "company\_id": "be-co-kokomo",  
      "name": "Miami Charter Fleet",  
      "code": "MIA-CF",  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "home\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
      "operating\_season\_id": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-12T20:13:20+00:00",  
      "updated\_at": "2026-10-12T20:13:20+00:00"  
    },  
    {  
      "id": "86c43b91-5dd8-46ae-bd3c-c2253517619b",  
      "company\_id": "be-co-kokomo",  
      "name": "Sarasota Fleet",  
      "code": "Azrr",  
      "region\_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",  
      "home\_marina\_id": "7526a557-9a8b-4ff4-a695-b4b58a70ff35",  
      "operating\_season\_id": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-15T21:18:22+00:00",  
      "updated\_at": "2026-09-24T20:17:27+00:00"  
    }  
  \]  
}   

### **POST `/v2/admin/fleets`**

**Purpose:**  
curl \-X 'POST' \\

  'http\://127.0.0.1:8000/v2/admin/fleets' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' \\

  \-H 'Content-Type: application/json' \\

  \-d '

{

  "name": "Miami Charter Fleet",

  "code": "MIA-CF",

  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",

  "home\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2"

}

' 

**RESPONSE**

{  
  "id": "9daed031-d77f-499c-86e1-e8905eed8449",  
  "company\_id": "be-co-kokomo",  
  "name": "Miami Charter Fleet",  
  "code": "MIA-CF",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "home\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
  "operating\_season\_id": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-12T20:13:20+00:00",  
  "updated\_at": "2026-10-12T20:13:20+00:00"  
} 

**PATCH** 

### **PATCH `/v2/admin/fleets/{fleet_id}`**

**Purpose:**  
 **This endpoint updates an existing fleet.**

**Curls**   
curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/fleets/86c43b91-5dd8-46ae-bd3c-c2253517619b' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "code": "Azrr"  
    
}' 

**Response** 

{  
  "id": "86c43b91-5dd8-46ae-bd3c-c2253517619b",  
  "company\_id": "be-co-kokomo",  
  "name": "Sarasota Fleet",  
  "code": "Azrr",  
  "region\_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",  
  "home\_marina\_id": "f9e00e7c-f7bb-4a95-977f-fe0e9db07565",  
  "operating\_season\_id": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-09-15T21:18:22+00:00",  
  "updated\_at": "2026-09-24T20:08:13+00:00"  
} 