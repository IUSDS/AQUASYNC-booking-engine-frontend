## **Endpoint 75: `POST /v2/admin/discounts`**

Feature: Create a Promotional Discount

### **1\. What does this endpoint do?**

This endpoint allows Kokomo administrators to create discounts that customers may use when booking a yacht.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/discounts' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "Wanderlust 10 Percent Promotion",  
  "code": "WANDER10",  
  "discount\_type": "percent",  
  "percent": 10  
}  
'

Response   
{  
  "id": "d3b069f6-12b0-4f59-8a39-cc71cb725103",  
  "company\_id": "be-co-kokomo",  
  "name": "Wanderlust 10 Percent Promotion",  
  "code": "WANDER10",  
  "is\_automatic": false,  
  "calculation": "percent",  
  "amount\_cents": null,  
  "percent": "10.000",  
  "stackable": false,  
  "max\_redemptions": null,  
  "times\_redeemed": 0,  
  "max\_per\_customer": null,  
  "tour\_type\_ids": null,  
  "valid\_from": null,  
  "valid\_to": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:57:45+00:00",  
  "updated\_at": "2026-10-13T22:57:45+00:00"  
} 

**GET**  
[/v2/admin/discounts](http://127.0.0.1:8000/docs#/admin-pricing/list_discounts_v2_admin_discounts_get)  
List Discounts

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/discounts' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "discounts": \[  
    {  
      "id": "d3b069f6-12b0-4f59-8a39-cc71cb725103",  
      "company\_id": "be-co-kokomo",  
      "name": "Wanderlust 10 Percent Promotion",  
      "code": "WANDER10",  
      "is\_automatic": false,  
      "calculation": "percent",  
      "amount\_cents": null,  
      "percent": "10.000",  
      "stackable": false,  
      "max\_redemptions": null,  
      "times\_redeemed": 0,  
      "max\_per\_customer": null,  
      "tour\_type\_ids": null,  
      "valid\_from": null,  
      "valid\_to": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-13T22:57:45+00:00",  
      "updated\_at": "2026-10-13T22:57:45+00:00"  
    },  
    {  
      "id": "c2c6b9c0-8dcb-43b6-a9e2-0d22dfb91574",  
      "company\_id": "be-co-kokomo",  
      "name": "Early Bird",  
      "code": "EARLY10",  
      "is\_automatic": false,  
      "calculation": "percent",  
      "amount\_cents": null,  
      "percent": "10.000",  
      "stackable": false,  
      "max\_redemptions": null,  
      "times\_redeemed": 0,  
      "max\_per\_customer": null,  
      "tour\_type\_ids": null,  
      "valid\_from": null,  
      "valid\_to": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-06T21:45:51+00:00",  
      "updated\_at": "2026-09-06T21:45:51+00:00"  
    }  
  \]  
} 

**GET**  
[/v2/admin/discounts/{discount\_id}](http://127.0.0.1:8000/docs#/admin-pricing/get_discount_v2_admin_discounts__discount_id__get)  
Get Discount

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/discounts/d3b069f6-12b0-4f59-8a39-cc71cb725103' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

{  
  "id": "d3b069f6-12b0-4f59-8a39-cc71cb725103",  
  "company\_id": "be-co-kokomo",  
  "name": "Wanderlust 10 Percent Promotion",  
  "code": "WANDER10",  
  "is\_automatic": false,  
  "calculation": "percent",  
  "amount\_cents": null,  
  "percent": "10.000",  
  "stackable": false,  
  "max\_redemptions": null,  
  "times\_redeemed": 0,  
  "max\_per\_customer": null,  
  "tour\_type\_ids": null,  
  "valid\_from": null,  
  "valid\_to": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:57:45+00:00",  
  "updated\_at": "2026-10-13T22:57:45+00:00"  
} 

**PATCH**  
[/v2/admin/discounts/{discount\_id}](http://127.0.0.1:8000/docs#/admin-pricing/update_discount_v2_admin_discounts__discount_id__patch)  
Update Discount

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/discounts/d3b069f6-12b0-4f59-8a39-cc71cb725103' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "max\_redemptions": 100,  
  "max\_per\_customer": 1  
}  
' 

Response   
{  
  "id": "d3b069f6-12b0-4f59-8a39-cc71cb725103",  
  "company\_id": "be-co-kokomo",  
  "name": "Wanderlust 10 Percent Promotion",  
  "code": "WANDER10",  
  "is\_automatic": false,  
  "calculation": "percent",  
  "amount\_cents": null,  
  "percent": "10.000",  
  "stackable": false,  
  "max\_redemptions": 100,  
  "times\_redeemed": 0,  
  "max\_per\_customer": 1,  
  "tour\_type\_ids": null,  
  "valid\_from": null,  
  "valid\_to": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:57:45+00:00",  
  "updated\_at": "2026-10-15T11:18:20+00:00"  
}  