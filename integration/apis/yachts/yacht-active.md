## **Endpoint 39 — `PATCH /v2/admin/yachts/{yacht_id}`**

Feature: Update Yacht Information and Manage Yacht Status

This endpoint allows an administrator to modify an existing yacht's information, including changing its status from Draft to Active.

It is not only an activation endpoint. It can also update other editable yacht details.

### **1\. What does this endpoint do?**

Let's use Wanderlust as an example.

You created Wanderlust earlier, and its current status is `draft`.

Aquasync supports three yacht statuses:

| Status | Meaning |
| ----- | ----- |
| `draft` | Yacht exists in Aquasync but is not available for sale |
| `active` | Yacht is published and eligible to be used in charter offerings |
| `retired` | Yacht is no longer offered for new charters |

When we send `"status": "active"`, we're telling Aquasync that Wanderlust is ready to move into the active yacht inventory.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "status": "active"  
}' 

Response   
{  
  "id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "company\_id": "be-co-kokomo",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "fleet\_id": "9daed031-d77f-499c-86e1-e8905eed8449",  
  "category\_id": "b8bceecb-9915-4159-b089-9af57511ac1b",  
  "home\_marina\_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",  
  "name": "Wanderlust",  
  "slug": "wanderlust",  
  "capacity\_max\_guests": 12,  
  "turnaround\_minutes": 45,  
  "timezone": null,  
  "status": "active",  
  "published\_at": "2026-10-12T21:55:56.255000+00:00",  
  "legacy\_yacht\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-10-12T20:32:50.969000+00:00",  
  "updated\_at": "2026-10-12T21:55:56.255000+00:00"  
} 