## **pOST Upload Tour Type Image**

API: `POST /v2/admin/tour-types/{tour_type_id}/media`

Purpose: Upload an image representing a particular charter experience.

For example, we can upload an image of guests enjoying a half-day yacht charter. This image can be used to promote the Private Half-Day Charter experience.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types/8a5b357b-d0d7-4a54-97ea-f860e195f7df/media' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: multipart/form-data' \\  
  \-F 'file=@tour.jpg;type=image/jpeg' \\  
  \-F 'caption=Private Half-Day Yacht Charter Experience' \\  
  \-F 'alt\_text=Guests enjoying a private half-day yacht charter' \\  
  \-F 'is\_hero=true' 

Response 

{  
  "id": "7bec021a-95e4-44d8-81db-0c43c4353060",  
  "caption": "Private Half-Day Yacht Charter Experience",  
  "alt\_text": "Guests enjoying a private half-day yacht charter",  
  "is\_hero": true,  
  "sort\_order": 0,  
  "content\_type": "image/jpeg",  
  "byte\_size": 45735,  
  "filename": "tour.jpg",  
  "created\_at": "2026-10-17T21:17:50+00:00",  
  "updated\_at": "2026-10-17T21:17:50+00:00"  
} 

**GET**  
[/v2/admin/tour-types/{tour\_type\_id}/media](http://127.0.0.1:8000/docs#/media/list_tour_type_media_v2_admin_tour_types__tour_type_id__media_get)  
List Tour Type Media

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types/8a5b357b-d0d7-4a54-97ea-f860e195f7df/media' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "media": \[  
    {  
      "id": "7bec021a-95e4-44d8-81db-0c43c4353060",  
      "caption": "Private Half-Day Yacht Charter Experience",  
      "alt\_text": "Guests enjoying a private half-day yacht charter",  
      "is\_hero": true,  
      "sort\_order": 0,  
      "content\_type": "image/jpeg",  
      "byte\_size": 45735,  
      "filename": "tour.jpg",  
      "created\_at": "2026-10-17T21:17:50+00:00",  
      "updated\_at": "2026-10-17T21:17:50+00:00"  
    }  
  \]  
} 

**PATCH**  
[/v2/admin/tour-type-media/{media\_id}](http://127.0.0.1:8000/docs#/media/update_tour_type_media_v2_admin_tour_type_media__media_id__patch)  
Update Tour Type Media

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-type-media/7bec021a-95e4-44d8-81db-0c43c4353060' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "caption": "Luxury Private Half-Day Yacht Experience",  
  "sort\_order": 1  
}  
' 

Response 

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-type-media/7bec021a-95e4-44d8-81db-0c43c4353060' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "caption": "Luxury Private Half-Day Yacht Experience",  
  "sort\_order": 1  
}  
'   
**DELETE**  
[/v2/admin/tour-type-media/{media\_id}](http://127.0.0.1:8000/docs#/media/delete_tour_type_media_v2_admin_tour_type_media__media_id__delete)  
Delete Tour Type Media  
