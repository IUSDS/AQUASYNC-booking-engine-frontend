### **What is a Yacht Category?**

A **Yacht Category** tells you **what type of boat a yacht is**.

### **POST `/v2/admin/yacht-categories`**

**Purpose:**  
 Creates a new **Yacht Category** in the company.

Curls

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-categories' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "Luxury Motor Yacht",  
  "slug": "luxury-motor-yacht",  
  "hull\_type": "monohull",  
  "propulsion": "power",  
  "display\_order": 4,  
  "icon": "motor-yacht",  
  "status": "active"  
}' 

Response   
{  
  "id": "cef4c8ca-7ae8-47ef-9f4e-fe49fbb3c2a4",  
  "company\_id": "be-co-kokomo",  
  "name": "Luxury Motor Yacht",  
  "slug": "luxury-motor-yacht",  
  "hull\_type": "monohull",  
  "propulsion": "power",  
  "display\_order": 4,  
  "icon": "motor-yacht",  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-09-25T19:22:03+00:00",  
  "updated\_at": "2026-09-25T19:22:03+00:00"  
} 

### **GET `/v2/admin/yacht-categories`**

**Purpose:**  
 Fetches all yacht categories belonging to the company

Curls   
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-categories' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "yacht\_categories": \[  
    {  
      "id": "a4df7d66-c1e5-4274-82c8-79c2e6e66bd2",  
      "company\_id": "be-co-kokomo",  
      "name": "Power Yacht",  
      "slug": "power-yacht",  
      "hull\_type": "monohull",  
      "propulsion": "power",  
      "display\_order": 0,  
      "icon": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-15T21:07:08+00:00",  
      "updated\_at": "2026-09-15T21:07:08+00:00"  
    },  
    {  
      "id": "b8bceecb-9915-4159-b089-9af57511ac1b",  
      "company\_id": "be-co-kokomo",  
      "name": "Sailing Catamaran",  
      "slug": "sailing-catamaran",  
      "hull\_type": "catamaran",  
      "propulsion": "sail",  
      "display\_order": 0,  
      "icon": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-15T21:06:12+00:00",  
      "updated\_at": "2026-09-15T21:06:12+00:00"  
    },  
    {  
      "id": "cef4c8ca-7ae8-47ef-9f4e-fe49fbb3c2a4",  
      "company\_id": "be-co-kokomo",  
      "name": "Luxury Motor Yacht",  
      "slug": "luxury-motor-yacht",  
      "hull\_type": "monohull",  
      "propulsion": "power",  
      "display\_order": 4,  
      "icon": "motor-yacht",  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-25T19:22:03+00:00",  
      "updated\_at": "2026-09-25T19:22:03+00:00"  
    }  
  \]  
} 

### **PATCH `/v2/admin/yacht-categories/{category_id}`**

**Purpose:**  
 Updates an existing yacht category.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-categories/a4df7d66-c1e5-4274-82c8-79c2e6e66bd2' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "Premium Motor Yacht"  
}' 

Response   
{  
  "id": "a4df7d66-c1e5-4274-82c8-79c2e6e66bd2",  
  "company\_id": "be-co-kokomo",  
  "name": "Premium Motor Yacht",  
  "slug": "power-yacht",  
  "hull\_type": "monohull",  
  "propulsion": "power",  
  "display\_order": 0,  
  "icon": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-09-15T21:07:08+00:00",  
  "updated\_at": "2026-09-25T19:26:53+00:00"  
} 