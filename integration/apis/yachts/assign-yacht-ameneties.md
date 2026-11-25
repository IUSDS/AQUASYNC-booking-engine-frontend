## **Endpoint 24 — `PUT /v2/admin/yachts/{yacht_id}/amenities`**

Feature: Assign Amenities to a Yacht

### **1\. What does this endpoint do?**

Earlier, we created an amenity called Snorkel Gear through `POST /v2/admin/amenities`.

However, creating an amenity doesn't automatically assign it to any yacht.

This endpoint connects existing amenities to a specific yacht.

Curls   
curl \-X 'PUT' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/amenities' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "amenities": \[  
    {  
      "amenity\_id": "12f6942e-4e80-423f-93f6-55b025e3999d"  
    }  
  \]  
}  
'   
Response  
{  
  "amenities": \[  
    {  
      "amenity\_id": "12f6942e-4e80-423f-93f6-55b025e3999d",  
      "name": "Snorkel Gear",  
      "icon": null,  
      "amenity\_group": "water\_toys",  
      "is\_filterable": true,  
      "status": "active",  
      "quantity": null,  
      "note": null  
    }  
  \]  
} 

**GET**  
[/v2/admin/yachts/{yacht\_id}/amenities](http://127.0.0.1:8000/docs#/admin-catalog/list_yacht_amenities_v2_admin_yachts__yacht_id__amenities_get)  
List Yacht Amenities

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/amenities' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "amenities": \[  
    {  
      "amenity\_id": "12f6942e-4e80-423f-93f6-55b025e3999d",  
      "name": "Snorkel Gear",  
      "icon": null,  
      "amenity\_group": "water\_toys",  
      "is\_filterable": true,  
      "status": "active",  
      "quantity": null,  
      "note": null  
    }  
  \]  
}   
