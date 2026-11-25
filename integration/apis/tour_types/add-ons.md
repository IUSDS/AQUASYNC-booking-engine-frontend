**POST**  
[/v2/admin/catalog/add-ons](http://127.0.0.1:8000/docs#/admin-add-ons/create_add_on_v2_admin_catalog_add_ons_post)  
Create Add On

Create an extra: what it is, what it lists at, and what it needs.

Lands as draft unless a status is given, so a half-entered add-on cannot reach a quote. Note the vocabulary — add-ons *activate* (active), they do not publish; published is the tour-type word and is refused here.

min\_quantity and max\_quantity bound what one **booking** may buy. They are not stock: how many exist belongs to the resource named by resource\_id, which this service points at and never counts.

Creating it does not offer it anywhere. An add-on reaches customers only once a tour type is attached to it.

Curls   
curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/add-ons' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{

  "name": "test Package",

  "slug": "test-package",

  "description": "a test",

  "category": "food\_beverage",

  "price\_cents": 7500,

  "currency": "usd",

  "price\_basis": "flat",

  "taxable": true,

  "min\_quantity": 1,

  "max\_quantity": 3,

  "lead\_time\_minutes": 120,

  "extends\_duration\_minutes": 0,  
   
  "sort\_order": 2,

  "status": "active"

}'   
Response   
{  
  "id": "57ee652e-5568-41ce-bfb5-fd85b9801ae2",  
  "company\_id": "be-co-kokomo",  
  "name": "test Package",  
  "slug": "test-package",  
  "description": "a test",  
  "category": "food\_beverage",  
  "price\_cents": 7500,  
  "currency": "usd",  
  "price\_basis": "flat",  
  "taxable": true,  
  "min\_quantity": 1,  
  "max\_quantity": 3,  
  "lead\_time\_minutes": 120,  
  "extends\_duration\_minutes": 0,  
  "resource\_id": null,  
  "sort\_order": 2,  
  "status": "active",  
  "published\_at": "2026-09-28T09:36:23+00:00",  
  "archived\_at": null,  
  "created\_at": "2026-09-28T09:36:27+00:00",  
  "updated\_at": "2026-09-28T09:36:27+00:00"  
} 

With including resource

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/add-ons' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "E-Foil Rental",  
  "slug": "e-foil-rental",  
  "description": "Rent an electric foil board during your yacht experience.",  
  "category": "water\_toys",  
  "price\_cents": 12000,  
  "currency": "usd",  
  "price\_basis": "flat",  
  "taxable": true,  
  "min\_quantity": 1,  
  "max\_quantity": 2,  
  "lead\_time\_minutes": 120,  
  "extends\_duration\_minutes": 0,  
  "resource\_id": "9c357d77-1ca6-4d60-98f0-a534936fa67c",  
  "sort\_order": 4,  
  "status": "active"  
}' 

Response   
{  
  "id": "1b3373ad-9f36-487a-bbac-b432237e5b4d",  
  "company\_id": "be-co-kokomo",  
  "name": "E-Foil Rental",  
  "slug": "e-foil-rental",  
  "description": "Rent an electric foil board during your yacht experience.",  
  "category": "water\_toys",  
  "price\_cents": 12000,  
  "currency": "usd",  
  "price\_basis": "flat",  
  "taxable": true,  
  "min\_quantity": 1,  
  "max\_quantity": 2,  
  "lead\_time\_minutes": 120,  
  "extends\_duration\_minutes": 0,  
  "resource\_id": "9c357d77-1ca6-4d60-98f0-a534936fa67c",  
  "sort\_order": 4,  
  "status": "active",  
  "published\_at": "2026-09-28T09:40:19+00:00",  
  "archived\_at": null,  
  "created\_at": "2026-09-28T09:40:23+00:00",  
  "updated\_at": "2026-09-28T09:40:23+00:00"  
}

**GET**  
[/v2/admin/catalog/add-ons](http://127.0.0.1:8000/docs#/admin-add-ons/list_add_ons_v2_admin_catalog_add_ons_get)  
List Add Ons  
curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/add-ons' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "add\_ons": \[  
    {  
      "id": "e0ad16ba-30cc-4743-b151-1494f0d47b3b",  
      "company\_id": "be-co-kokomo",  
      "name": "Jet Ski",  
      "slug": null,  
      "description": null,  
      "category": "jetski",  
      "price\_cents": 5500,  
      "currency": "usd",  
      "price\_basis": "per\_person",  
      "taxable": true,  
      "min\_quantity": 0,  
      "max\_quantity": 12,  
      "lead\_time\_minutes": 0,  
      "extends\_duration\_minutes": 0,  
      "resource\_id": null,  
      "sort\_order": 0,  
      "status": "active",  
      "published\_at": "2026-09-06T21:25:17+00:00",  
      "archived\_at": null,  
      "created\_at": "2026-09-06T21:25:21+00:00",  
      "updated\_at": "2026-09-06T21:25:21+00:00"  
    },  
    {  
      "id": "ac5dbd15-7ca1-43ef-866c-4bc05a09d1af",  
      "company\_id": "be-co-kokomo",  
      "name": "Onboard lunch",  
      "slug": null,  
      "description": null,  
      "category": "catering",  
      "price\_cents": 4500,  
      "currency": "usd",  
      "price\_basis": "per\_person",  
      "taxable": true,  
      "min\_quantity": 0,  
      "max\_quantity": 12,  
      "lead\_time\_minutes": 0,  
      "extends\_duration\_minutes": 0,  
      "resource\_id": null,  
      "sort\_order": 0,  
      "status": "active",  
      "published\_at": "2026-09-06T21:25:05+00:00",  
      "archived\_at": null,  
      "created\_at": "2026-09-06T21:25:09+00:00",  
      "updated\_at": "2026-09-06T21:25:09+00:00"  
    },  
    {  
      "id": "d1a5edf7-fffc-486a-a1cc-c6e10af4b50a",  
      "company\_id": "be-co-kokomo",  
      "name": "Jet Ski",  
      "slug": "jet-ski",  
      "description": "Jet Ski rental for the tour",  
      "category": "water\_sports",  
      "price\_cents": 30000,  
      "currency": "usd",  
      "price\_basis": "flat",  
      "taxable": true,  
      "min\_quantity": 1,  
      "max\_quantity": 2,  
      "lead\_time\_minutes": 60,  
      "extends\_duration\_minutes": 0,  
      "resource\_id": null,  
      "sort\_order": 1,  
      "status": "active",  
      "published\_at": "2026-09-01T11:08:05+00:00",  
      "archived\_at": null,  
      "created\_at": "2026-09-01T11:08:09+00:00",  
      "updated\_at": "2026-09-01T11:08:09+00:00"  
    }  
  \]  
} 

**GET**  
[/v2/admin/catalog/add-ons/{add\_on\_id}](http://127.0.0.1:8000/docs#/admin-add-ons/get_add_on_v2_admin_catalog_add_ons__add_on_id__get)  
Get Add On

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/add-ons/1b3373ad-9f36-487a-bbac-b432237e5b4d' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "id": "1b3373ad-9f36-487a-bbac-b432237e5b4d",  
  "company\_id": "be-co-kokomo",  
  "name": "E-Foil Rental",  
  "slug": "e-foil-rental",  
  "description": "Rent an electric foil board during your yacht experience.",  
  "category": "water\_toys",  
  "price\_cents": 12000,  
  "currency": "usd",  
  "price\_basis": "flat",  
  "taxable": true,  
  "min\_quantity": 1,  
  "max\_quantity": 2,  
  "lead\_time\_minutes": 120,  
  "extends\_duration\_minutes": 0,  
  "resource\_id": "9c357d77-1ca6-4d60-98f0-a534936fa67c",  
  "sort\_order": 4,  
  "status": "active",  
  "published\_at": "2026-09-28T09:40:19+00:00",  
  "archived\_at": null,  
  "created\_at": "2026-09-28T09:40:23+00:00",  
  "updated\_at": "2026-09-28T09:40:23+00:00"  
} 

**POST**  
[/v2/admin/catalog/tour-types/{tour\_type\_id}/add-ons](http://127.0.0.1:8000/docs#/admin-add-ons/attach_add_on_v2_admin_catalog_tour_types__tour_type_id__add_ons_post)  
Attach Add On

Attach a add-ons to a tour  
curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/tour-types/a6770336-748f-4259-a3b1-94ba1e6d6c95/add-ons' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "add\_on\_id": "1b3373ad-9f36-487a-bbac-b432237e5b4d",  
  "is\_required": false,  
  "is\_default": false,  
  "price\_override\_cents": 0,  
  "max\_quantity\_override": 1,  
  "lead\_time\_override\_minutes": 0,  
  "sort\_order": 0,  
  "status": "active"  
}' 

Response 

{  
  "id": "2fd90c2f-a3b6-44fb-afe7-ba7a6848b5bd",  
  "company\_id": "be-co-kokomo",  
  "tour\_type\_id": "a6770336-748f-4259-a3b1-94ba1e6d6c95",  
  "add\_on\_id": "1b3373ad-9f36-487a-bbac-b432237e5b4d",  
  "is\_required": false,  
  "is\_default": false,  
  "price\_override\_cents": 0,  
  "max\_quantity\_override": 1,  
  "lead\_time\_override\_minutes": 0,  
  "sort\_order": 0,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-09-28T09:45:34+00:00",  
  "updated\_at": "2026-09-28T09:45:34+00:00",  
  "add\_on": {  
    "name": "E-Foil Rental",  
    "slug": "e-foil-rental",  
    "description": "Rent an electric foil board during your yacht experience.",  
    "category": "water\_toys",  
    "price\_cents": 12000,  
    "currency": "usd",  
    "price\_basis": "flat",  
    "taxable": true,  
    "min\_quantity": 1,  
    "max\_quantity": 2,  
    "lead\_time\_minutes": 120,  
    "extends\_duration\_minutes": 0,  
    "resource\_id": "9c357d77-1ca6-4d60-98f0-a534936fa67c",  
    "status": "active",  
    "published\_at": "2026-09-28T09:40:19+00:00",  
    "id": "1b3373ad-9f36-487a-bbac-b432237e5b4d"  
  },  
  "effective": {  
    "price\_cents": 0,  
    "price\_basis": "flat",  
    "currency": "usd",  
    "max\_quantity": 1,  
    "min\_quantity": 1,  
    "lead\_time\_minutes": 0,  
    "extends\_duration\_minutes": 0,  
    "resource\_id": "9c357d77-1ca6-4d60-98f0-a534936fa67c"  
  }  
} 

**PATCH**  
[/v2/admin/catalog/tour-types/{tour\_type\_id}/add-ons/{add\_on\_id}](http://127.0.0.1:8000/docs#/admin-add-ons/update_tour_type_add_on_v2_admin_catalog_tour_types__tour_type_id__add_ons__add_on_id__patch)  
Update Tour Type Add On

**DELETE**  
[/v2/admin/catalog/tour-types/{tour\_type\_id}/add-ons/{add\_on\_id}](http://127.0.0.1:8000/docs#/admin-add-ons/detach_add_on_v2_admin_catalog_tour_types__tour_type_id__add_ons__add_on_id__delete)  
Detach Add On  
 