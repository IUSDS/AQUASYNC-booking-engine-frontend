### **Yacht Media Management**

API: `POST /v2/admin/yachts/{yacht_id}/media`

Purpose: Add images to Wanderlust's media gallery so they can be displayed on the booking website.

Curls   
curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/media' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: multipart/form-data' \\  
  \-F 'file=@yacht test.jpg;type=image/jpeg' \\  
  \-F 'caption=' \\  
  \-F 'alt\_text=' \\  
  \-F 'is\_hero=false' 

Response   
curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/media' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: multipart/form-data' \\  
  \-F 'file=@yacht test.jpg;type=image/jpeg' \\  
  \-F 'caption=' \\  
  \-F 'alt\_text=' \\  
  \-F 'is\_hero=false' 

## **GET Yacht Media**

API: `GET /v2/admin/yachts/{yacht_id}/media`

Purpose: Retrieve all images uploaded for Wanderlust

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/media' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "media": \[  
    {  
      "id": "818770c5-c52b-4d81-bb87-2a67cd7ee28d",  
      "caption": null,  
      "alt\_text": null,  
      "is\_hero": true,  
      "sort\_order": 0,  
      "content\_type": "image/jpeg",  
      "byte\_size": 40812,  
      "filename": "yacht\_test.jpg",  
      "created\_at": "2026-10-17T21:03:30+00:00",  
      "updated\_at": "2026-10-17T21:03:30+00:00"  
    }  
  \]  
} 

**PATCH**  
[/v2/admin/yacht-media/{media\_id}](http://127.0.0.1:8000/docs#/media/update_yacht_media_v2_admin_yacht_media__media_id__patch)  
Update Yacht Media

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-media/818770c5-c52b-4d81-bb87-2a67cd7ee28d' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "caption": "Wanderlust Sailing Catamaran",  
  "alt\_text": "test",  
  "sort\_order":1,  
  "is\_hero": true  
}' 

Response 

{  
  "id": "818770c5-c52b-4d81-bb87-2a67cd7ee28d",  
  "caption": "Wanderlust Sailing Catamaran",  
  "alt\_text": "test",  
  "is\_hero": true,  
  "sort\_order": 1,  
  "content\_type": "image/jpeg",  
  "byte\_size": 40812,  
  "filename": "yacht\_test.jpg",  
  "created\_at": "2026-10-17T21:03:30+00:00",  
  "updated\_at": "2026-10-17T21:08:41+00:00"  
}   
**DELETE**  
[/v2/admin/yacht-media/{media\_id}](http://127.0.0.1:8000/docs#/media/delete_yacht_media_v2_admin_yacht_media__media_id__delete)  
Delete Yacht Media

