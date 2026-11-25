**POST**  
[/v2/admin/pickup-locations](http://127.0.0.1:8000/docs#/admin-catalog/create_pickup_location_v2_admin_pickup_locations_post)  
Create Pickup Location

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/pickup-locations' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "Marina Jack",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "address": "2 Marina Plaza, Sarasota, FL 34236",  
  "latitude": 27.3364,  
  "longitude": \-82.5458,  
  "surcharge\_cents": 0,  
  "travel\_time\_minutes": 0,  
  "is\_active": true  
}' 

Response 

{  
  "id": "40f0fbd2-ff91-4c4c-9ce9-871570752109",  
  "company\_id": "be-co-kokomo",  
  "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
  "name": "Marina Jack",  
  "address": "2 Marina Plaza, Sarasota, FL 34236",  
  "latitude": 27.3364,  
  "longitude": \-82.5458,  
  "surcharge\_cents": 0,  
  "travel\_time\_minutes": 0,  
  "is\_active": true,  
  "created\_at": "2026-09-28T20:56:42+00:00",  
  "updated\_at": "2026-09-28T20:56:42+00:00"  
} 

**GET**  
[/v2/admin/pickup-locations](http://127.0.0.1:8000/docs#/admin-catalog/list_pickup_locations_v2_admin_pickup_locations_get)  
List Pickup Locations

{  
  "pickup\_locations": \[  
    {  
      "id": "40f0fbd2-ff91-4c4c-9ce9-871570752109",  
      "company\_id": "be-co-kokomo",  
      "region\_id": "ac162bc2-75dc-4682-969d-7926862bd28d",  
      "name": "Marina Jack",  
      "address": "2 Marina Plaza, Sarasota, FL 34236",  
      "latitude": 27.3364,  
      "longitude": \-82.5458,  
      "surcharge\_cents": 0,  
      "travel\_time\_minutes": 0,  
      "is\_active": true,  
      "created\_at": "2026-09-28T20:56:42+00:00",  
      "updated\_at": "2026-09-28T20:56:42+00:00"  
    }  
  \]  
} 

**PATCH**  
[/v2/admin/pickup-locations/{pickup\_location\_id}](http://127.0.0.1:8000/docs#/admin-catalog/update_pickup_location_v2_admin_pickup_locations__pickup_location_id__patch)  
Update Pickup Location

**PATCH**  
[/v2/admin/tour-types/{tour\_type\_id}](http://127.0.0.1:8000/docs#/admin-catalog/update_tour_type_v2_admin_tour_types__tour_type_id__patch)  
Update Tour Type

Now this tour can be published

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types/a6770336-748f-4259-a3b1-94ba1e6d6c95' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "status": "published"  
}' 

{  
  "id": "a6770336-748f-4259-a3b1-94ba1e6d6c95",  
  "company\_id": "be-co-kokomo",  
  "name": "Sunset Sail",  
  "slug": "sunset-sail",  
  "description": "Enjoy a relaxing sunset sailing experience with scenic views and time on the water.",  
  "family": "sailing",  
  "duration\_minutes": 120,  
  "min\_turnaround\_minutes": 30,  
  "setup\_minutes": 15,  
  "breakdown\_minutes": 15,  
  "charter\_mode": "shared",  
  "default\_capacity": 12,  
  "booking\_window\_days": 120,  
  "cutoff\_minutes": 60,  
  "min\_lead\_time\_minutes": 120,  
  "eligible\_category\_ids": \[  
    "b8bceecb-9915-4159-b089-9af57511ac1b"  
  \],  
  "deposit\_policy\_id": "a4cdfbfb-9425-4ece-b78c-b9c3d5480228",  
  "cancellation\_policy\_id": "2f83924a-2270-4ae4-8532-a1f2de22681d",  
  "status": "published",  
  "published\_at": "2026-09-28T21:01:48.256000+00:00",  
  "legacy\_tour\_type\_id": null,  
  "archived\_at": null,  
  "created\_at": "2026-09-27T12:56:22.654000+00:00",  
  "updated\_at": "2026-09-28T21:01:48.256000+00:00"  
} 	